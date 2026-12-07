import json, sys, unittest
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
import gzip, refresh


class Data(unittest.TestCase):
    def test_manifest(self):
        path = root / "web/data"
        d = json.loads((path / "status.json").read_text())
        rows = []
        for name in d["parts"]:
            block = (path / name).read_bytes()
            self.assertIn(refresh.digest(block)[:16], name)
            rows.extend(json.loads(gzip.decompress(block)))
        self.assertEqual(len(rows), d["count"])
        self.assertTrue(
            all(
                len(r) == len(d["fields"]) and r[8] in refresh.STATES[r[0]]
                for r in rows
            )
        )
