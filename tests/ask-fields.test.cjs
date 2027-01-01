// 問い合わせ画面の「どの項目で止まるか」の計測（ga.js の ASK の節、2026-12-22 デザイン係・票 20261222-pet-01）。
// 小さなにせの画面で動かし、数え方と「入力した中身を送らない」ことを確かめる。何も送らない。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ga = fs.readFileSync('ga.js', 'utf8');
const a = ga.indexOf('/*ASK*/'), b = ga.indexOf('/*ASK-END*/');
assert.ok(a > 0 && b > a, 'ASK block not found in ga.js');
const SECRET = 'himitsu@example.invalid';

function run() {
  const log = [], on = {}, winOn = {}, state = { dialog: null, cards: [], form: null };
  const document = {
    visibilityState: 'visible',
    addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); },
    querySelector: s => { assert.equal(s, 'dialog.fac-dlg[open]'); return state.dialog && state.dialog.open ? state.dialog : null; },
    querySelectorAll: s => { assert.equal(s, '[data-ext-id]'); return state.cards; },
    getElementById: id => { assert.equal(id, 'petForm'); return state.form; }
  };
  const window = { gtag: function () { log.push(arguments); }, addEventListener: (t, f) => { winOn[t] = f; } };
  new Function('window', 'document', ga.slice(a, b))(window, document);
  const fire = (t, e) => on[t].forEach(f => f(Object.assign({ isTrusted: true }, e)));
  return {
    log, state, track: (n, p) => window.gtag('event', n, p), fire,
    hide: () => { document.visibilityState = 'hidden'; fire('visibilitychange'); document.visibilityState = 'visible'; },
    pagehide: () => winOn.pagehide(),
    ask: () => log.filter(x => /^ask_/.test(x[1])).map(x => x[1] + ':' + x[2].field_name)
  };
}
const input = (id, value = '', type = 'text', tagName = 'INPUT') => ({ id, value, type, tagName, closest: () => null });
function dialog(els, errs = [], sendable = true) {
  return { tagName: 'DIALOG', open: true, isConnected: true, contains: x => els.includes(x) || !!(x && x.inside),
    querySelector: s => s === '.fac-send' && sendable ? {} : null,
    querySelectorAll: s => s === '.fac-err' ? errs.map(k => ({ closest: () => ({ getAttribute: () => k }) })) : els };
}
const OPEN = { cat: 'hotel', id: 'PH1' };

{ // 入れた項目は1回ずつ。写しただけの内容は数えない。閉じたら最後の項目で1回
  const t = run(), days = input('fac_days'), animal = input('fac_animal');
  t.state.dialog = dialog([days, animal]); t.track('open_inquiry', OPEN);
  animal.value = SECRET; t.fire('input', { target: animal, isTrusted: false });
  assert.deepEqual(t.ask(), []);
  days.value = SECRET; t.fire('input', { target: days }); t.fire('input', { target: days }); t.fire('change', { target: days });
  const choice = { inside: 1 }; choice.closest = s => s === '[data-choice]' ? choice : { id: 'fac_memo_choices' };
  t.fire('click', { target: choice });
  t.state.dialog.open = false; t.fire('close', { target: t.state.dialog }); t.pagehide();
  assert.deepEqual(t.ask(), ['ask_field:days', 'ask_field:memo', 'ask_abandon:memo']);
  assert.ok(!JSON.stringify(t.log.map(x => x[2])).includes(SECRET), 'typed text must never be sent');
  assert.deepEqual(Object.keys(t.log[1][2]).sort(), ['cat', 'field_name', 'from', 'id', 'transport_type']);
  for (const x of t.log) assert.equal(Object.prototype.toString.call(x), '[object Arguments]');
}
{ // 何もせず閉じた（none）と、先に入っていた内容のまま閉じた（prefilled）
  for (const [v, want] of [['', 'none'], ['犬', 'prefilled']]) {
    const t = run(); t.state.dialog = dialog([input('fac_animal', v), input('', 'できあがった文', 'textarea', 'TEXTAREA')]);
    t.track('open_inquiry', OPEN); t.pagehide();
    assert.deepEqual(t.ask(), ['ask_abandon:' + want]);
  }
}
{ // 足りない項目ごとに1回。もとの inquiry_invalid は残す
  const t = run(), nm = input('fac-contact-name'), em = input('fac-contact-email', 'abc', 'email');
  t.state.dialog = dialog([nm, em], ['days', 'animal']); t.track('open_inquiry', OPEN);
  t.track('inquiry_invalid', { cat: 'hotel', why: 'step1' }); t.track('inquiry_invalid', { cat: 'hotel', why: 'step1' });
  t.track('inquiry_invalid', { cat: 'hotel', why: 'contact' });
  assert.deepEqual(t.ask(), ['ask_error:days', 'ask_error:animal', 'ask_error:name', 'ask_error:email_format']);
  assert.equal(t.log.filter(x => x[1] === 'inquiry_invalid').length, 3);
}
{ // 送ったあとは「やめた」にしない。ほかの画面を見て戻って送ったら ask_return
  const t = run(), days = input('fac_days', '未定'); t.state.dialog = dialog([days]);
  t.track('open_inquiry', OPEN); t.fire('input', { target: days }); t.track('inquiry_submit', OPEN); t.pagehide();
  assert.deepEqual(t.ask(), ['ask_field:days']);
  t.track('open_inquiry', OPEN); t.hide(); t.hide(); t.track('inquiry_submit', OPEN); t.pagehide();
  assert.deepEqual(t.ask().slice(1), ['ask_abandon:prefilled', 'ask_return:prefilled']);
}
{ // 提携していないタクシー会社の箱
  const t = run(), nm = input('', ''), em = input('', '', 'email');
  const box = { tagName: 'DIV', hidden: false, isConnected: true, contains: x => x === nm || x === em, querySelectorAll: () => [nm, em] };
  const other = Object.assign({}, box, { hidden: true });
  const card = (id, x) => ({ getAttribute: () => id, querySelector: () => x });
  t.state.cards = [card('D0', other), card('D1', box)];
  t.state.form = { elements: { pickup: { value: '' }, date: { value: '' }, hour: { value: '' } } };
  t.track('open_inquiry', { cat: 'taxi', id: 'D1', from: 'ext' });
  t.track('ext_invalid', { why: 'contact' });
  nm.value = SECRET; t.fire('input', { target: nm }); em.value = SECRET; t.fire('input', { target: em });
  t.track('ext_invalid', { why: 'when' });
  box.hidden = true; t.fire('click', { target: { closest: () => null } });
  assert.deepEqual(t.ask(), ['ask_error:name', 'ask_error:email', 'ask_field:name', 'ask_field:email', 'ask_error:pickup', 'ask_error:date', 'ask_abandon:email']);
  assert.ok(!JSON.stringify(t.log.map(x => x[2])).includes(SECRET));
}
{ // 画面を開いていないときは何も数えない。計測が失敗しても元のイベントは送られる
  const t = run(); t.pagehide(); t.track('open_inquiry', OPEN); t.pagehide(); t.track('inquiry_submit', OPEN);
  assert.deepEqual(t.ask(), []); assert.equal(t.log.length, 2);
}
{ // 別の問い合わせを送っても、この画面の計測を完了させない。
  const t = run(); t.state.dialog = dialog([input('fac_days', '未定')]);
  t.track('open_inquiry', OPEN); t.hide();
  t.track('inquiry_submit', {cat:'taxi', id:'D2', from:'ext'});
  t.track('inquiry_submit', OPEN);
  assert.deepEqual(t.ask(), ['ask_abandon:prefilled', 'ask_return:prefilled']);
}
{ // 日時は日付と時刻の両方が必要。迎え先だけ足りない場合は日付エラーにしない。
  const t = run(), box = {tagName:'DIV',hidden:false,isConnected:true,querySelectorAll:()=>[]};
  t.state.cards = [{ getAttribute:()=> 'D1', querySelector:()=>box }];
  t.state.form = {elements:{pickup:{value:''},date:{value:'2026-12-23'},hour:{value:'10'}}};
  t.track('open_inquiry',{cat:'taxi',id:'D1',from:'ext'}); t.track('ext_invalid',{why:'when'});
  assert.deepEqual(t.ask(), ['ask_error:pickup']);
  t.state.form.elements.hour.value=''; t.track('ext_invalid',{why:'when'});
  assert.deepEqual(t.ask(), ['ask_error:pickup','ask_error:date']);
}
{ // 同時に開いている2つの未提携タクシー箱を識別。
  const t = run(), a = input('', 'A'), b = input('', 'B');
  const box = x => ({tagName:'DIV',hidden:false,isConnected:true,contains:y=>x===y,querySelectorAll:()=>[x]});
  const A=box(a), B=box(b);
  t.state.cards=[{getAttribute:()=> 'D1',querySelector:()=>A},{getAttribute:()=> 'D2',querySelector:()=>B}];
  const p1={cat:'taxi',id:'D1',from:'ext'},p2={cat:'taxi',id:'D2',from:'ext'};
  t.track('open_inquiry',p1); t.track('open_inquiry',p2);
  t.fire('input',{target:a}); a.value=''; t.fire('click',{target:a}); t.track('ext_invalid',{why:'contact'});
  t.track('inquiry_submit',p1);
  assert.deepEqual(t.log.filter(x=>/^ask_/.test(x[1])).map(x=>[x[1],x[2].id,x[2].field_name]), [
    ['ask_abandon','D1','prefilled'],['ask_abandon','D2','prefilled'],
    ['ask_field','D1','name'],['ask_error','D1','name'],['ask_return','D1','prefilled']
  ]);
}
{ // 公式サイトに文をコピーするだけの画面は送信フォームの離脱に数えない。
  const t=run(); t.state.dialog=dialog([input('fac_days','未定')],[],false);
  t.track('open_inquiry',OPEN); t.track('copy_inquiry',OPEN); t.pagehide();
  assert.deepEqual(t.ask(), []);
}
{ // タクシーの同意・追加会社の選択は名前の入力でも事前入力でもない。
  const t = run(), consent = input('extAg_D1', 'on', 'checkbox');
  const similar = input('', 'on', 'checkbox');
  similar.checked = true;
  const box = {tagName:'DIV',hidden:false,isConnected:true,contains:x=>x===consent || x===similar,querySelectorAll:()=>[consent, similar]};
  t.state.cards = [{getAttribute:()=> 'D1',querySelector:()=>box}];
  t.track('open_inquiry',{cat:'taxi',id:'D1',from:'ext'});
  t.fire('change',{target:consent});
  similar.checked = false;
  t.fire('change',{target:similar});
  t.track('ext_invalid',{why:'contact'});
  t.pagehide();
  assert.deepEqual(t.ask(), ['ask_abandon:none']);
}
console.log('Inquiry field tracking: field, error, abandon and return are counted once; typed text is never sent.');

{ // 追加施設の選択は、名前の入力にも事前入力にも数えない。
  const t = run(), choice = input('', 'on', 'checkbox');
  t.state.dialog = dialog([choice]);
  t.track('open_inquiry', OPEN);
  t.fire('change', {target: choice});
  t.pagehide();
  assert.deepEqual(t.ask(), ['ask_abandon:none']);
}
