// おさんぽ（Dcb3b5a2）のお迎え料金：20kmまで1,800円、超えた距離には乗車と同じ料金表をかけて足す
// （三浦さまの返事 2026-11-24 受付1123-7845：お迎え28km・乗車6kmで合計7,920円、税込・高速なし）
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ctx = vm.createContext({PropertiesService:{getScriptProperties:()=>({getProperty:()=>null})}});
vm.runInContext(fs.readFileSync('booking/Code.gs','utf8'), ctx);
const c = ctx.DISPLAY_COMPANIES.find(x => x.id === 'Dcb3b5a2');
const a = {lat:35.62, lng:139.57}, b = {lat:35.60, lng:139.60};
const price = (pickKm, rideKm) => {
  ctx.roadKm_ = () => pickKm;
  return ctx.displayPrice_(c, {pref:'神奈川県', pickup:'神奈川県川崎市多摩区登戸', dropoff:'神奈川県川崎市', datetime:'2026-11-27T08:20',
    trip:'片道', weight:'5', riders:'1人', species:'猫', pet_count:'1', cage:'持ち込む', care:'不要',
    pets_json:JSON.stringify([{species:'猫', weight:'5', cage:'持ち込む', care:'不要'}]),
    route_details:JSON.stringify({km:rideKm, backKm:rideKm, from:a, to:b})});
};
const r = price(28, 6);
assert.equal(r.amount, 7920, JSON.stringify(r));
assert.ok(!r.unknown && !r.pickUnknown, JSON.stringify(r));
assert.equal(price(15, 6).amount, 1800 + 2730);   // 20kmまでは1,800円
