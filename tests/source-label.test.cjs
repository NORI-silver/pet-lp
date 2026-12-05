const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs');
test('sources stay in the data only: the card shows no 出典 line; a fact keeps its srclabel in the data',()=>{
const nat=fs.existsSync('rojin-home/yamanashi/index.html')&&fs.readFileSync('rojin-home/yamanashi/index.html','utf8').includes('data-fid="R045"')?fs.readFileSync('rojin-home/yamanashi/index.html','utf8'):fs.readFileSync('rojin-home/index.html','utf8');
const i=nat.indexOf('data-fid="R045"');
assert.ok(i>0);
const card=nat.slice(i, nat.indexOf('</details>', i));
assert.ok(!card.includes('出典：') && !card.includes('県の公表名簿</a>'));
const d=JSON.parse(fs.readFileSync('tools/rojin.json','utf8')).homes.find(h=>h.id==='R045');
assert.ok(d.facts.some(f=>f.srclabel==='県の公表名簿' && f.src && f.checked));
});
test('guide counts keep official-site coverage separate from a prefecture registry number',()=>{
const g=fs.readFileSync('guide/rojin-home/index.html','utf8').replace(/<[^>]+>/g,'|');
assert.ok(/公式サイトで登録番号を見つけられた\|+\d+施設/.test(g));
assert.ok(g.includes('公式サイトには書いていないが、県の公表名簿に番号がある'));
assert.ok(/県の公表名簿には番号があります/.test(g));
});
