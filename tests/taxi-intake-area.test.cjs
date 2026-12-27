const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const ctx = vm.createContext({ Date, JSON, Math, Number, String, Object, Array, isFinite });
vm.runInContext(fs.readFileSync('booking/Code.gs', 'utf8'), ctx);
// 提携先の受付地域と候補表示を照合する。実際の送信・外部通信は行わない。
const partner = {id:'P061', name:'確認用事業者', active:true, areas:['東京','大阪']};
const kyoto = {id:'P067', name:'COCOタク京都', active:true, areas:['京都'], petOnly:false, email:'test@example.invalid'};
const binding = {id:kyoto.id, email:kyoto.email, enabled:true};
ctx.partners_ = () => [partner, kyoto];
ctx.fitsCar_ = ctx.fitsCage_ = ctx.inTime_ = ctx.reachable_ = ctx.openNear_ = () => true;
ctx.checks_ = () => ({ng:[], ask:[]});
ctx.kyotoIntakeBinding_ = () => null;
ctx.kasukabeIntakeMailbox_ = () => null;
ctx.extMutedIds_ = () => [];
ctx.loadRoadKm_ = ctx.loadGmapKm_ = () => {};
ctx.sign_ = () => 'mock';
ctx.selectionPrice_ = () => ({amount:1000});

function cards(pref) {
  const date = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  return ctx.quoteCards_({pref, trip:'片道', pickup:pref, dropoff:pref,
    datetime:date + 'T12:00', species:'犬', weight:'5', riders:'1人', pet_count:'1', care:'不要', cage:'あり'});
}

assert.ok(cards('東京都').some(c => c.id === partner.id && c.token));
const outside = cards('大阪府');
assert.ok(!outside.some(c => c.token));
const ext = JSON.parse(fs.readFileSync('tools/ext_ids.json', 'utf8'));
const publicIds = JSON.parse(fs.readFileSync('ext-ids.json', 'utf8'));
const targets = ext.mail_only ? ext.mail.taxi : ext.ids.taxi;
assert.ok(publicIds.on && outside.some(c => c.display_only && !c.token &&
  publicIds.ids.taxi.includes(c.id) && targets.includes(c.id)));
ctx.kyotoIntakeBinding_ = () => binding;
assert.ok(!cards('大阪府').some(c => c.token));
assert.ok(cards('京都府').some(c => c.id === kyoto.id && c.token));
binding.enabled = false;
assert.ok(!cards('京都府').some(c => c.token));
console.log('PASS: regional intake limits and display-only alternatives');
