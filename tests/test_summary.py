import gzip,json,sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from build import din_summary

class Summary(unittest.TestCase):
 def test_exact_din_and_simultaneous_reports(self):
  with tempfile.TemporaryDirectory() as d:
   folder=Path(d)
   fields='kind din id status reported updated estimate end maker'.split()
   rows=[[kind,'00001234',str(i),s,'2026-01-01','','','','Maker'] for i,(kind,s) in enumerate([
    ('shortage','resolved'),('shortage','active_confirmed'),('shortage','anticipated_shortage'),('discontinuation','discontinued')])]
   (folder/'status.json').write_text(json.dumps(dict(parts=['test.gz'],count=4,edition='2026-12-01',fields=fields)))
   (folder/'test.gz').write_bytes(gzip.compress(json.dumps(rows).encode()))
   din_summary(folder)
   group=json.loads((folder/'din-summary.json').read_text())['records']['00001234']
   self.assertEqual(group['count'],3)
   self.assertEqual({r['id'] for r in group['reports']},{'1','2'})
