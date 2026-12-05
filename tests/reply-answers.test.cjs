// 会社から返事が来た確定料金（tools/reply_answers.json）を、候補カードと同じ式で計算して ±tol 円に入るかを見る。
// 入らない答えがあると止まる＝公開できない（Nori 2026-11-29「ずれる要因を特定して今後の試算でずれないようにしておいて」）。
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const ctx = vm.createContext({ console, Date, JSON, Math, Number, String, Object, Array, isFinite,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) } });
vm.runInContext(fs.readFileSync('booking/Code.gs', 'utf8'), ctx);
const A = JSON.parse(fs.readFileSync('tools/reply_answers.json', 'utf8')).answers;
const from = { lat: 35.6, lng: 139.6 }, to = { lat: 35.62, lng: 139.62 };
function price(a) {
  const c = ctx.DISPLAY_COMPANIES.find(x => x.id === a.id), shop = { lat: c.shop[0], lng: c.shop[1] };
  const g = {};
  g[ctx.roadKey_(shop, from)] = a.pick; g[ctx.roadKey_(to, shop)] = a.back || 0;
  if (a.trip === '往復') { g[ctx.roadKey_(shop, to)] = a.rpick != null ? a.rpick : a.pick; g[ctx.roadKey_(from, shop)] = a.rback != null ? a.rback : a.back || 0; }
  ctx.G = g; vm.runInContext('GMAP_KM = G', ctx);
  const round = a.trip === '往復';
  return ctx.displayPrice_(c, { pref: '', trip: a.trip, pickup: 'A', dropoff: 'B', datetime: a.at,
    return_pickup: round ? 'B' : '', return_dropoff: round ? 'A' : '', return_datetime: a.rat || '', return_way: round ? 'あとで迎え' : '',
    route_details: JSON.stringify({ km: a.ride, backKm: a.ride, from, to, backFrom: to, backTo: from }) });
}
let checked = 0;
// measured：候補カードと同じはかり方の距離（Google の道のり・ページの道）で計算したときのずれも見る
for (const a of A.filter(x => x.measured)) {
  const m = { ...a, pick: a.measured.pick, ride: a.measured.ride }, got = price(m).amount;
  const line = `${a.case} ${a.name}（候補カードの距離）：返事 ${a.yen}円・式 ${got}円（差 ${got - a.yen}円）`;
  if (a.measured.status === '内訳待ち') { console.log('内訳待ち ' + line); continue; }
  assert.ok(Math.abs(got - a.yen) <= a.measured.tol, line);
}
for (const a of A) {
  const r = price(a), got = r && r.amount;
  const line = `${a.case} ${a.name}：返事 ${a.yen}円・式 ${got}円（差 ${got - a.yen}円）`;
  if (a.status === '内訳待ち') { console.log('内訳待ち ' + line); continue; }
  assert.ok(r && isFinite(got) && Math.abs(got - a.yen) <= a.tol, line);
  checked++;
}
assert.ok(checked >= 1);
