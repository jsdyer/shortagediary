"""Extract factual fields from the original HPSC snapshot archived by SORCShortages."""

import argparse, gzip, hashlib, json, re
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

OUT = Path(__file__).resolve().parents[1] / "web/data"
BASE = "https://sorc.ca/data/"
FIELDS = "kind id din brand ingredient strength form maker status reported updated anticipated start estimate end planned stopped tier3".split()
STATES = {
    "shortage": {
        "resolved",
        "active_confirmed",
        "anticipated_shortage",
        "avoided_shortage",
    },
    "discontinuation": {"discontinued", "to_be_discontinued", "reversed"},
}
DATES = "created_date updated_date anticipated_start_date actual_start_date estimated_end_date actual_end_date anticipated_discontinuation_date discontinuation_date".split()


def read(url, limit):
    with urlopen(
        Request(
            url,
            headers={
                "User-Agent": "CoolCode.ca Shortage Diary (+https://coolcode.ca/shortagediary/)"
            },
        ),
        timeout=150,
    ) as r:
        raw = r.read(limit + 1)
    if len(raw) > limit:
        raise ValueError("Source exceeds reviewed size")
    return raw


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def extract(d):
    seen = set()
    for kind in STATES:
        for r in d[kind + "s"]:
            key = (kind, str(r["id"]))
            if (
                key in seen
                or not key[1].isdigit()
                or r["status"] not in STATES[kind]
                or r.get("draft")
            ):
                raise ValueError("Check report key, status and publication")
            seen.add(key)
            din = str(r.get("din") or "")
            if din and not re.fullmatch("[0-9]{8}", din):
                raise ValueError("Unexpected DIN")
            dates = [
                date.fromisoformat(r[k][:10]).isoformat() if r.get(k) else ""
                for k in DATES
            ]

            def clean(k):
                return " ".join((r.get(k) or "").split())

            yield [
                *key,
                din,
                clean("en_drug_brand_name"),
                clean("en_ingredients"),
                clean("drug_strength"),
                clean("drug_dosage_form"),
                clean("company_name"),
                r["status"],
                *dates,
                bool(r.get("tier_3")),
            ]


def encode(rows):
    return gzip.compress(
        json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode(),
        compresslevel=9,
        mtime=0,
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--index", type=Path)
    parser.add_argument("--archive", type=Path)
    args = parser.parse_args()
    idx = json.loads(
        args.index.read_bytes()
        if args.index
        else read(BASE + "consolidated.json", 160000000)
    )
    prov = idx["provenance"]
    path = prov["raw_snapshot_path"]
    if (
        not re.fullmatch(r"snapshots/[0-9a-f-]+\.json\.gz", path)
        or not idx["source_audit"]["passed"]
    ):
        raise ValueError("Unexpected archive or failed upstream audit")
    blob = args.archive.read_bytes() if args.archive else read(BASE + path, 35000000)
    raw = gzip.decompress(blob)
    if digest(raw) != prov["raw_snapshot_sha256"]:
        raise ValueError("Original snapshot checksum mismatch")
    d = json.loads(raw)
    day = date.fromisoformat(d["snapshot_date"])
    age = (datetime.now(timezone.utc).date() - day).days
    if (
        d["snapshot_date"] != idx["latest_snapshot"]
        or age < 0
        or (not args.archive and age > 43)
    ):
        raise ValueError("Unexpected or stale edition")
    rows = list(extract(d))
    if len(rows) != prov["source_report_count"] or not all(
        any(r[0] == k for r in rows) for k in STATES
    ):
        raise ValueError("Incomplete report set")
    status = OUT / "status.json"
    if status.exists():
        prior = json.loads(status.read_text())
        if str(day) < prior["edition"] or len(rows) < prior["count"] * 0.9:
            raise ValueError("Earlier or incomplete snapshot")
    parts = {}
    for i in range(0, len(rows), 3200):
        block = encode(rows[i : i + 3200])
        parts["reports-" + digest(block)[:16] + ".json.gz"] = block
    for name, block in parts.items():
        (OUT / name).write_bytes(block)
    meta = dict(
        checked_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        edition=str(day),
        count=len(rows),
        source=BASE + path,
        sha256=digest(raw),
        fields=FIELDS,
        parts=list(parts),
    )
    status.write_text(json.dumps(meta, indent=2) + "\n")
    for file in OUT.glob("reports-*.json.gz"):
        if file.name not in parts:
            file.unlink()
    print(day, len(rows), "reports")


if __name__ == "__main__":
    main()
