// 問い合わせ（generate_lead）を「1人1回」で数える（ga.js、2026-12-20 デザイン係・票 20261217-pet-02）。
// 同じ端末の24時間以内の2回目からは generate_lead_repeat になり、ほかのイベントはそのまま送られることを確かめる。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ga = fs.readFileSync('ga.js', 'utf8');
const a = ga.indexOf('  var LEAD_GAP'), b = ga.indexOf('    dataLayer.push(a);\n  };\n');
assert.ok(a > 0 && b > a, 'lead block not found in ga.js');
const block = ga.slice(a, b) + '    dataLayer.push(a);\n  };\n';
function run(now0) {
  const store = {}; let now = now0; const dataLayer = [];
  const localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const window = {};
  const Date = { now: () => now };
  new Function('window', 'localStorage', 'dataLayer', 'Date', block)(window, localStorage, dataLayer, Date);
  return { gtag: window.gtag, dataLayer, store, tick: ms => { now += ms; } };
}
const t = run(1_000_000);
t.gtag('event', 'page_view', { x: 1 });
t.gtag('event', 'generate_lead', { cat: 'taxi', pref: '東京都' });
t.tick(60_000); t.gtag('event', 'generate_lead', { cat: 'taxi' });
t.tick(60_000); t.gtag('event', 'generate_lead');
t.tick(864e5); t.gtag('event', 'generate_lead', { cat: 'trainer' });
const ev = t.dataLayer.map(x => [x[1], x[2] && x[2].lead_n]);
assert.deepEqual(ev, [['page_view', undefined], ['generate_lead', 1], ['generate_lead_repeat', 2], ['generate_lead_repeat', 3], ['generate_lead', 1]]);
// gtag.js が読むのは arguments の形だけ（配列は読まない）
for (const x of t.dataLayer) assert.equal(Object.prototype.toString.call(x), '[object Arguments]');
assert.equal(t.dataLayer[1][2].pref, '東京都');                 // 元の中身はそのまま
assert.deepEqual(Object.keys(t.store).sort(), ['petLeadAt', 'petLeadN']); // 端末に覚えるのは時刻と回数だけ
console.log('generate_lead is counted once per device per 24h; repeats go to generate_lead_repeat.');
