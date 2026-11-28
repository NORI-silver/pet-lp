// 動物病院のさがす欄：どのボタンにも「いま押したら出る院の数」を付ける（data-n）。数は押したあとの「合う病院 N院」と同じ。
// 画面でのクリック確認は別。ここでは、数を付けるコードと見せるCSSが外れていないことを守る。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('hosp.js sets data-n on every filter button and stays within the size budget', ()=>{
  const js=fs.readFileSync('hosp.js','utf8');
  assert.ok(/setAttribute\("data-n"/.test(js),'hosp.js does not set data-n');
  assert.ok(/button\[data-v\],button\[data-need\]/.test(js),'data-n is not set for both data-v and data-need buttons');
  assert.ok(Buffer.byteLength(js)<=24576,'hosp.js is '+Buffer.byteLength(js)+' bytes (limit 24576)');
});
test('hospital pages show data-n as （N院）', ()=>{
  const h=fs.readFileSync('hospital/tokyo/index.html','utf8');
  assert.ok(h.includes('button[data-n]::after'),'hospital/tokyo has no data-n count CSS');
});
