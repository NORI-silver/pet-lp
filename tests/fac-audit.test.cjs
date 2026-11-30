// 全部の施設カードの照合（booking/Code.gs の facAuditTick）：本物の /rv/ と偽の地図・偽のシートで、
// 力を入れる順に照合し、月の検索の上限（無料の範囲）で止まり、結果と理由をタブに書き、押したときにその場所のIDを使うかを確かめる（外には何も送らない）
const fs = require("fs"), vm = require("vm"), assert = require("assert"), path = require("path");
const ROOT = path.join(__dirname, "..");
const ctx = vm.createContext({ console, Date, JSON, Math, Number, String, Object, Array, isFinite });
vm.runInContext(fs.readFileSync(path.join(ROOT, "booking/Code.gs"), "utf8"), ctx);
const noG = t => JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(t)).map(([k, v]) => { const { g, ...r } = v || {}; return [k, v && typeof v === "object" ? r : v]; }))); // 取りこんだ場所のID（g）は外して、検索の流れを試す
const shards = []; for (let n = 0; n < 32; n++) shards.push(noG(fs.readFileSync(path.join(ROOT, "rv", n + ".json"), "utf8")));
const recs = Object.assign({}, ...shards.map(s => JSON.parse(s)));
let props, rows, searches, logs, triggers, cache;
function setup() {
  props = { PLACES_API_KEY: "k" }; rows = [["施設のID", "分野", "結果", "場所のID", "照合データの署名", "日時"]]; searches = []; logs = []; triggers = ["facAuditTick"]; cache = {};
  const sh = {
    getLastRow: () => rows.length,
    getRange: (r, c, nr, nc) => ({
      getValues: () => rows.slice(r - 1, r - 1 + nr).map(x => x.slice(c - 1, c - 1 + nc)),
      setValues: v => { v.forEach((x, i) => { rows[r - 1 + i] = x; }); },
    }),
  };
  ctx.sheet_ = name => (name === "口コミの照合" ? sh : null);
  ctx.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) };
  ctx.CacheService = { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
  ctx.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
  ctx.ScriptApp = { getProjectTriggers: () => triggers.map(h => ({ getHandlerFunction: () => h })), deleteTrigger: t => { triggers = triggers.filter(h => h !== t.getHandlerFunction()); } };
  ctx.Utilities = { formatDate: () => "202611", computeDigest: (a, s) => [...s].map(ch => ch.charCodeAt(0) & 255), base64EncodeWebSafe: b => Buffer.from(b.slice(0, 40)).toString("base64"), DigestAlgorithm: { MD5: 0 }, Charset: { UTF_8: 0 } };
  ctx.log_ = m => logs.push(m);
  ctx.Utilities.sleep = () => {};
  const reply = (code, body) => ({ getResponseCode: () => code, getContentText: () => body });
  // 地図：名前と住所が合う場所を1件返す。名前の最後が「X」の施設だけ合わない名前（理由の数え方の確認）
  const byQ = {}; for (const [i, r] of Object.entries(recs)) byQ[r.n + " " + (r.a || r.p + r.c)] = i;
  const place = q => { const id = byQ[q]; const r = recs[id];
    return { id: "ChIJ-" + id, displayName: { text: r.n }, formattedAddress: "日本、" + (r.a || r.p + r.c) }; };
  ctx.UrlFetchApp = {
    fetchAll: reqs => reqs.map(q => { const m = q.url.match(/\/rv\/(\d+)\.json$/); if (m) return reply(200, shards[m[1]]);
      const t = JSON.parse(q.payload).textQuery; searches.push(t); return reply(200, JSON.stringify({ places: [place(t)] })); }),
    fetch: (url, q) => { const t = JSON.parse(q.payload).textQuery; searches.push(t); return reply(200, JSON.stringify({ places: [place(t)] })); },
  };
}
setup();
let clock = 0; const realNow = Date.now; Date.now = () => (clock += 1000); // 1回の動きの時間の上限（4分半）を早く進める
ctx.CONFIG.PLACES_TEXT_DAY = 1e9; ctx.CONFIG.FAC_SEARCH_TOTAL = 150; props.REVIEW_SEARCH_COUNT_202611 = "20"; // 押したときの検索と合わせて上限
ctx.facAuditTick();
assert.strictEqual(searches.length, 130, "上限（押したときの20回と合わせて150）で止まる");
assert.ok(logs.some(m => /今月の検索の上限/.test(m)));
assert.strictEqual(recs[rows[1][0]].k, "sougi", "葬儀から");
assert.ok(rows.slice(1).every(r => /^ok/.test(r[2]) && r[3] === "ChIJ-" + r[0]));
// 次の動き：同じ施設をもう一度さがさない
// 上限に届いた月は、そのあと何もしない（ログも増やさない）
const nl = logs.length, ns = searches.length; clock = 0; ctx.facAuditTick(); assert.strictEqual(searches.length, ns); assert.strictEqual(logs.length, nl, "上限のあとはログも増やさない");
const before = searches.length; ctx.CONFIG.FAC_SEARCH_TOTAL = 300; delete props.FAC_AUDIT_CAP_202611; clock = 0; ctx.facAuditTick();
assert.strictEqual(new Set(searches).size, searches.length, "同じ施設を2回さがさない"); assert.ok(searches.length > before);
// ルールを変えたら、合わなかった施設（ok 以外）だけもう一度さがす。合った施設はさがさない
rows[2][2] = "name"; rows[2][3] = ""; rows[2][6] = "r2"; rows[3][6] = "r2";
const again = rows[2][0], kept = rows[3][0], nb = searches.length; ctx.CONFIG.FAC_SEARCH_TOTAL = 301 + 20; delete props.FAC_AUDIT_CAP_202611; clock = 0; ctx.facAuditTick();
assert.ok(searches.slice(nb).some(q => q.startsWith(recs[again].n + " ")), "合わなかった施設をさがし直す");
assert.ok(!searches.slice(nb).some(q => q === recs[kept].n + " " + (recs[kept].a || recs[kept].p + recs[kept].c)), "合った施設はさがし直さない");
assert.strictEqual(rows[2][2].slice(0, 2), "ok"); assert.strictEqual(rows[2][6], vm.runInContext("FAC_RULE", ctx));
// 混みあい（429）は数えず、書かず、続けば休む
{ const save = ctx.UrlFetchApp.fetchAll, rowsN = rows.length, cnt = props.FAC_AUDIT_N_202611;
  ctx.UrlFetchApp.fetchAll = reqs => reqs.map(q => (q.url.includes("/rv/") ? save([q])[0] : { getResponseCode: () => 429, getContentText: () => "{}" }));
  ctx.CONFIG.FAC_SEARCH_TOTAL = 5000; delete props.FAC_AUDIT_CAP_202611; clock = 0; ctx.facAuditTick();
  assert.strictEqual(rows.length, rowsN, "429 は書かない"); assert.strictEqual(props.FAC_AUDIT_N_202611, cnt, "429 は数えない");
  assert.ok(Number(props.FAC_AUDIT_PAUSE_UNTIL) > 0, "続けば休む"); ctx.UrlFetchApp.fetchAll = save; delete props.FAC_AUDIT_PAUSE_UNTIL; }
// 1日の割り当て（429の本文に PerDay）：理由をログに出し、次の日本時間17時すぎまで休む
{ const save = ctx.UrlFetchApp.fetchAll, body = JSON.stringify({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "Quota exceeded for quota metric 'SearchTextRequest' and limit 'SearchTextRequestPerDayPerProject'", details: [{ metadata: { quota_limit: "SearchTextRequestPerDayPerProject" } }] } });
  ctx.UrlFetchApp.fetchAll = reqs => reqs.map(q => (q.url.includes("/rv/") ? save([q])[0] : { getResponseCode: () => 429, getContentText: () => body }));
  const nl = logs.length; clock = 0; ctx.facAuditTick();
  const until = Number(props.FAC_AUDIT_PAUSE_UNTIL), h = (until - realNow()) / 3600000;
  assert.ok(h > 0 && h <= 24.1, "次の17時すぎまで"); assert.strictEqual(new Date(until).getUTCHours(), 8);
  assert.ok(logs.slice(nl).some(m => /1日の割り当て.*SearchTextRequestPerDayPerProject/.test(m)), "理由をログに");
  ctx.UrlFetchApp.fetchAll = save; delete props.FAC_AUDIT_PAUSE_UNTIL; }
// 1日の割り当て（150）：照合は 150−25 回で止め、押したときの分を残す。使い切った日は何もしない
{ ctx.CONFIG.PLACES_TEXT_DAY = 150; ctx.CONFIG.FAC_SEARCH_TOTAL = 1e9; delete props.FAC_AUDIT_CAP_202611; delete props.FAC_AUDIT_PAUSE_UNTIL;
  props.PLACES_TEXT_D_202611 = "100"; const n0 = searches.length; clock = 0; ctx.facAuditTick();
  assert.strictEqual(searches.length - n0, 25, "今日のこり25回だけ"); assert.strictEqual(props.PLACES_TEXT_D_202611, "125");
  const n1 = searches.length, nl = logs.length; clock = 0; ctx.facAuditTick();
  assert.strictEqual(searches.length, n1, "使い切った日は検索しない"); assert.strictEqual(logs.length, nl, "ログも増やさない");
  // 押したときは 148 回まで
  const t = { fac: ctx.facRec_(rows[1][0]), idKey: "G_daytest", query: "x" }; props.PLACES_TEXT_D_202611 = "148"; const n2 = searches.length;
  assert.strictEqual(ctx.facSearch_("daytest", t, "k", ctx.PropertiesService.getScriptProperties()), null); assert.strictEqual(searches.length, n2);
  assert.ok(!props.G_daytest, "割り当てで断ったときは覚えない");
  ctx.CONFIG.PLACES_TEXT_DAY = 1e9; delete props.PLACES_TEXT_D_202611; }
// 押したとき：タブで決まった場所のIDを使い、検索しない
const id = rows[1][0], n0 = searches.length;
assert.strictEqual(ctx.facPlaceId_(id, { fac: ctx.facRec_(id), idKey: "G_" + id }, "k", ctx.PropertiesService.getScriptProperties()), "ChIJ-" + id);
assert.strictEqual(searches.length, n0, "押したときに検索しない");
// 照合データの g（取りこんだ場所のID）があればそれを使う
assert.strictEqual(ctx.facPlaceId_("x", { fac: { n: "a", p: "b", c: "c", g: "ChIJ-g" }, idKey: "G_x" }, "k", null), "ChIJ-g");
// 件数のまとめ・書き出し
const sum = JSON.parse(JSON.stringify(ctx.facAuditDump_({})));
assert.strictEqual(sum.checked, rows.length - 1); assert.strictEqual(sum.total, Object.keys(recs).length);
const dump = JSON.parse(JSON.stringify(ctx.facAuditDump_({ rows: "1", from: "0" })));
assert.strictEqual(dump.rows.length, rows.length - 1); assert.deepStrictEqual(Object.keys(dump.rows[0]).length, 3);
// 押したときの検索も、照合と合わせて無料の範囲（4,900）を超えない
props.FAC_AUDIT_N_202611 = "4880"; props.REVIEW_SEARCH_COUNT_202611 = "20"; const n1 = searches.length;
const other = Object.keys(recs).find(i => !rows.some(r => r[0] === i));
assert.strictEqual(ctx.facSearch_(other, { fac: recs[other], query: "q", idKey: "G_" + other }, "k", ctx.PropertiesService.getScriptProperties()), null);
assert.strictEqual(searches.length, n1);
Date.now = realNow;
console.log("fac-audit ok", rows.length - 1 + "件");
