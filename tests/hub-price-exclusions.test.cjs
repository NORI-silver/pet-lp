const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
test('non-comparable official rates stay out of guide statistics', () => {
  const p = spawnSync('python3', ['-c', `
import json,sys
sys.path.insert(0,'tools')
from hub_price import _texts, _pick
for fn,key,fid,keys in [('trainers','trainers','T-ST1286',('料金',)),('sitters','sitters','S-HT017',('料金','交通費・出張費')),('rojin','homes','R066',('料金',))]:
 r=next(r for r in json.load(open('tools/'+fn+'.json'))[key] if r['id']==fid)
 assert all(any(f['k']==k and f.get('v') for f in r['facts']) for k in keys)
 assert list(_texts(r,keys))==[]
 assert _pick([r],r'.',None,1,300000,keys)==[]
assert _pick([{'facts':[{'k':'料金','v':'1回2,500円'}]}],r'1回',None,1,300000)==[2500]
`], {encoding:'utf8'});
  assert.equal(p.status,0,p.stderr);
});
