// 「しぼる」ボタン（夜間病院・ペットホテルの市区町村ページ）：押したあとに出る件数を data-n に入れ、（N件）と見せる。
// 数え方は押したあとの「合う N件」「N件」と同じ。画面でのクリック確認は別。ここでは外れたら気づけるように形を守る。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const js=fs.readFileSync('fit.js','utf8');
test('fit.js labels every しぼる button with the count after its click', ()=>{
  assert.ok(js.includes('.fp-btns[data-g=f] button'),'f-group buttons are not labelled');
  assert.ok(js.includes('setAttribute("data-n"'),'data-n is not set');
  // Nori 2026-11-30「選択すると件数がかわるのはなぜ？」：押してあるボタンは、いまの結果の数（外したときの数を出さない）
  assert.ok(js.includes('ftOn.indexOf(v) >= 0 ? ftOn : ftOn.concat(v)'),'a pressed button must show the current result count, not the count after un-pressing');
  assert.ok(js.includes('(!any || c._s === "ok")'),'with an animal/size pick the label must count only 合う（ok） cards, like 合う N件');
  assert.ok(js.includes('（" attr(data-n) "件）'),'the （N件） display rule is missing');
});
test('fit.js counts cards even when a card has no .fc-fit slot, and un-hides emptied regions before counting', ()=>{
  const i=js.indexOf('cnt[s]++'), j=js.indexOf('if (!p) return;');
  assert.ok(i>0&&j>0&&i<j,'cnt[s]++ must run before the "no .fc-fit" early return (else hotel pages show 合う 0件)');
  assert.equal(js.split('cnt[s]++').length-1,1,'cards must be counted exactly once');
  assert.ok(js.includes('classList.remove("fr-empty")'),'fr-empty must be cleared before counting');
});
