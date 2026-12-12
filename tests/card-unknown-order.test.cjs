const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const vm = require('node:vm');

test('generated ordering is stable within each heading and ignores optional details', () => {
  const r = spawnSync('python3', ['-c', `
from card_unknown import page
import re
m = '<li class="yen uc"><b>料金</b><span><em>未確認</em></span></li>'
v = '<li class="yen"><b>料金</b><span>1泊5,500円</span></li>'
def c(id, rows):
    return f'<div class="emg-item pc" data-fid="{id}"><div><ul class="pc-f">{rows}</ul><details>参考料金5,000円</details></div></div>'
a, b, c1, d, e = c('a',m+m), c('b',m+v), c('c',v+m), c('d',m+m), c('e',v)
html = '<h3>市1</h3><div class="fr-s">'+a+' '+b+c1+'</div><h3>市2</h3><div class="fr-s">'+d+e+'</div>'
out = page(html)
assert re.findall(r'data-fid="([a-z])"',out)==list('bcaed')
assert out.count('data-pc-unknown="1"')==2
assert 'data-fid="a" data-pc-unknown="1"' in out
assert 'data-fid="b" data-pc-unknown="1"' not in out
assert page(out)==out
assert page('<h3>no fixed rows</h3>')=='<h3>no fixed rows</h3>'
`], {encoding:'utf8',env:{...process.env,PYTHONPATH:['tools',process.env.PYTHONPATH].filter(Boolean).join(require('node:path').delimiter)}});
  assert.equal(r.status, 0, r.stderr || String(r.error || ''));
});

test('search only reorders contiguous cards and preserves a heading in the same DOM parent', () => {
  const source = fs.readFileSync('tools/find.js','utf8');
  const sorter = source.match(/(function doSort\(\)\{[\s\S]*?)(?=  if \(sortSel\))/)?.[1];
  assert.ok(sorter);
  const parent = {children:[], insertBefore(it, before) {
    this.children.splice(this.children.indexOf(it),1);
    this.children.splice(before ? this.children.indexOf(before) : this.children.length,0,it);
  }};
  const mk = (name, unknown, i) => ({name, parentNode:parent, _idx:i,
    hasAttribute:()=>unknown, querySelector:()=>null});
  const h = {name:'heading'}, a=mk('unknown A',true,0), b=mk('verified B',false,1),
    c=mk('unknown C',true,2), d=mk('verified D',false,3);
  parent.children=[a,b,h,c,d];
  vm.runInNewContext(sorter+'; doSort()', {items:[a,b,c,d],sortSel:{value:''}});
  assert.deepEqual(parent.children,[b,a,h,d,c]);
});

test('every search sort and both review sorts keep the all-unknown bucket last', () => {
  const source = fs.readFileSync('tools/find.js','utf8');
  const start = source.indexOf('arr.sort(function(a, b){');
  const end = source.indexOf('});', start);
  assert.ok(start >= 0 && end > start);
  const compare = mode => vm.runInNewContext(`(${source.slice(start+9,end+1)})`, {mode,at:(it,k)=>it[k]});
  const card = (u, n, y, i, photo) => ({hasAttribute: k=>k==='data-pc-unknown' && u, _yen:y, _idx:i, dataset:{name:n}, querySelector:()=>photo});
  const a = card(true,'A',500,0,true), b=card(false,'B',2000,1,false);
  for(const mode of ['', 'photo','name','priceAsc','priceDesc']) assert.ok(compare(mode)(a,b)>0,mode);
  const reviews = fs.readFileSync('tools/gen_areas.py','utf8');
  const review = reviews.match(/arr\.sort\((function\(a, b\)\{ var missing = a\.c\.hasAttribute\("data-pc-unknown"\).*?\})\);/)?.[1];
  assert.ok(review);
  for (const mode of ['ratingDesc','ratingAsc']) {
    const cmp = vm.runInNewContext(`(${review})`, {mode,MODE:{ratingDesc:1,ratingAsc:1}});
    assert.ok(cmp({c:a,r:5,i:0},{c:b,r:3,i:1})>0,mode);
  }
});
