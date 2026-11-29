// 受付中の会社のお迎え・回送の距離を Google の経路（Apps Script の Maps）で測る loadGmapKm_ のテスト。
// 本物と同じく setAvoid は Avoid の値を1つだけ受け付ける形にして、呼び出しが例外にならないことを確かめる（2026-11-29 @162 の「無効な引数: avoid」）。
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const store = {}, logs = [];
const cache = { get: k => (k in store ? store[k] : null), put: (k, v) => { store[k] = v; }, remove: k => { delete store[k]; } };
let mode = 'ok', calls = 0;
const Avoid = { HIGHWAYS: 'highways', TOLLS: 'tolls' };
function finder() {
  const f = { o: null, d: null };
  f.setOrigin = (lat, lng) => { assert.ok(isFinite(lat) && isFinite(lng)); f.o = [lat, lng]; return f; };
  f.setDestination = (lat, lng) => { assert.ok(isFinite(lat) && isFinite(lng)); f.d = [lat, lng]; return f; };
  f.setMode = m => { assert.equal(m, 'driving'); return f; };
  f.setAvoid = v => { if (!Object.values(Avoid).includes(v)) throw new Error('無効な引数: avoid'); return f; };
  f.setLanguage = () => f;
  f.getDirections = () => { calls++; if (mode === 'fail') throw new Error('Service invoked too many times'); return { status: 'OK', routes: [{ legs: [{ distance: { value: 28000 } }] }] }; };
  return f;
}
const ctx = vm.createContext({ console, Date, JSON, Math, Number, String, Object, Array, isFinite,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  CacheService: { getScriptCache: () => cache },
  Utilities: { formatDate: () => '20261129' },
  Maps: { newDirectionFinder: finder, DirectionFinder: { Mode: { DRIVING: 'driving' }, Avoid } } });
vm.runInContext(fs.readFileSync('booking/Code.gs', 'utf8'), ctx);
ctx.log_ = m => logs.push(m);
const shop = { lat: 35.582, lng: 139.351 }, at = { lat: 35.6205, lng: 139.5705 };
ctx.loadGmapKm_(shop, [at]);
assert.equal(calls, 2);                                  // 行き（お店→お迎え）と戻り
assert.equal(ctx.roadKm_(shop, at), 28);                 // OSRM より先に使う
assert.equal(store['gkm-n-20261129'], '2');
assert.equal(logs.length, 0);
// 失敗：回数を数えず、取れなかった道も覚え、ログは1日1回。距離は OSRM（なければ直線×1.3）に戻る
vm.runInContext('GMAP_KM = null', ctx); for (const k of Object.keys(store)) delete store[k];
mode = 'fail'; calls = 0;
ctx.loadGmapKm_(shop, [at]);
ctx.loadGmapKm_(shop, [{ lat: 35.61, lng: 139.6 }]);
assert.equal(store['gkm-n-20261129'], '0');
assert.equal(logs.length, 1);
const n = calls; vm.runInContext('GMAP_KM = null', ctx); ctx.loadGmapKm_(shop, [at]); assert.equal(calls, n); // 覚えた失敗は聞き直さない
assert.equal(ctx.roadKm_(shop, at), null);
