# [Shortage Diary](https://coolcode.ca/shortagediary/)

Look up a Canadian drug by name, ingredient or DIN. See when manufacturers reported shortages, resolutions and discontinuations.

<!-- coolcode:guide -->
Search a Canadian medicine by name or DIN and open a report on its timeline. Filter by status or filing year, then follow the report to the publisher. The snapshot date matters because local pharmacy supply can differ. Compare histories across DINs whose latest filings use the same ingredient wording. A match does not establish interchangeability.
DIN Compare now reads a compact summary from the same edition.
<!-- /coolcode:guide -->

## Sources and interpretation

Manufacturer reports from [Health Product Shortages Canada](https://healthproductshortages.ca/) come via the original dated API archive preserved by [SORCShortages](https://sorc.ca/sorcshortages.html). The page credits the research project. We extract selected facts from the verified original snapshot. Keep leading zeros. Group by DIN and keep reports without a DIN separate. Bar lengths use actual dates or run to the snapshot for ongoing reports. Estimated and avoided events do not contribute durations. Check the current official record and consult a pharmacist for supply questions.

## Expand or customize

Edit examples and pageSize in web/data/settings.json. Run `python3 scripts/refresh.py` or provide `--index consolidated.json --archive ORIGINAL.json.gz`. Checks on the 5th and 12th allow for publication lag. Verify upstream audit, checksum, edition date, report count and both kinds of record before accepting schema changes. The manifest lists the compressed parts and retained fields. Git preserves earlier editions.

## Build, test and publish

Use Python 3.12 and Node 24. The ordinary build requires no network. Install browser test support once with `python3 -m pip install -r tests/browser-requirements.txt` and `python3 -m playwright install chromium`.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Commit the reviewed inputs, source, tests, tool.json and this guide. Push main with GitHub Pages set to GitHub Actions. Verify the published link and source dates. In the CoolCode hub follow docs/tool-lifecycle.md, import the guide with `python3 scripts/sync_guides.py --with-manifests --tool shortagediary`, regenerate README and check the catalogue, Worker and watchdog registrations. Assets stay project-relative. The final build adds the shared search navigation.

## Privacy

The browser downloads the same records for every search. The shared counter receives aggregate tool events. Following a link opens its destination. Review the selections in any link you choose to share.

The offline build regenerates data/din-summary.json from every validated part. It preserves eight-digit keys, counts shortage filings separately from discontinuations, and lists active or anticipated reports where present. Otherwise it shows the most recently updated historical report. Run python3 scripts/build.py after refreshing the archive. Publish Shortage Diary before testing the cross-tool lookup.
