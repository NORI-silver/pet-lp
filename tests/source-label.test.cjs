const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs');
test('a fact with srclabel shows that label for its own source link; other sources keep the default label',()=>{
const nat=fs.readFileSync('rojin-home/yamanashi/index.html','utf8');  // 2026-11-30 山梨のページができ、全国のページのカードは短い形になった
const i=nat.indexOf('data-fid="R045"');
assert.ok(i>0);
const card=nat.slice(i, nat.indexOf('</details>', i));
assert.ok(card.includes('<a href="https://www.pref.yamanashi.jp/documents/38220/r80930center.pdf" target="_blank" rel="noopener">県の公表名簿</a>（確認日 2026-11-30）'));
assert.ok(!/公式サイト<\/a>（確認日 2026-11-30）/.test(card));
const j=i+1; const ok_=fs.readFileSync('rojin-home/okayama/index.html','utf8'); const k=ok_.indexOf('data-fid="R034"');
const c2=ok_.slice(k, ok_.indexOf('</details>', k));
assert.ok(c2.includes('出典：') && !c2.includes('県の公表名簿'));
});
test('guide counts keep official-site coverage separate from a prefecture registry number',()=>{
const g=fs.readFileSync('guide/rojin-home/index.html','utf8').replace(/<[^>]+>/g,'|');
assert.ok(/公式サイトで登録番号を見つけられた\|+\d+施設/.test(g));
assert.ok(g.includes('公式サイトには書いていないが、県の公表名簿に番号がある'));
assert.ok(/県の公表名簿には番号があります/.test(g));
});
