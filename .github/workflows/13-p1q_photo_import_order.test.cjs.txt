// 写真の取り込み（tools/photo_import.py）が今の並びと値を変えない検査：置きかえは元の場所、新しい事業者は最後、owner は触らない
const cp = require('child_process'), path = require('path');
const root = path.join(__dirname, '..');
const py = `
import sys, json
sys.path.insert(0, 'tools')
import photo_import as p
orig = [
  {"cat":"trainer","id":"T2","by":"owner","photos":["o"]},
  {"cat":"hotel","id":"H9","by":"permit","photos":["a"]},
  {"cat":"dogrun","id":"D1","by":"license","photos":["b"]},
  {"cat":"hotel","id":"H1","by":"permit","photos":["c"]},
]
old = {(x["cat"], x["id"]): x for x in orig if x["by"] != "owner"}
old[("dogrun","D1")] = {"cat":"dogrun","id":"D1","by":"permit","photos":["b2"]}
old[("night","N1")] = {"cat":"night","id":"N1","by":"permit","photos":["n"]}
out = p.merge_in_place(orig, old)
print(json.dumps([[x["cat"], x["id"], x["photos"][0]] for x in out]))
`;
const res = cp.spawnSync('python3', ['-c', py], { cwd: root, encoding: 'utf8' });
if (res.status !== 0) { console.error(res.stderr); process.exit(1); }
const out = JSON.parse(res.stdout);
const want = [["trainer","T2","o"],["hotel","H9","a"],["dogrun","D1","b2"],["hotel","H1","c"],["night","N1","n"]];
if (JSON.stringify(out) !== JSON.stringify(want)) { console.error('FAIL order/values: ' + JSON.stringify(out)); process.exit(1); }
console.log('photo-import-order ok');
