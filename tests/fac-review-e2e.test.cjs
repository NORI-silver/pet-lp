// 施設カードの口コミ：いまの設定（全社準備中：CONFIG.SHOW_ALL_CANDIDATES）のままで、全部の分野のカードに本文を返すか（2026-11-29、isAnon_ で全部弾かれ星が出なかった）
// 照合データは本物の /rv/<n>.json、地図サービスは偽の返事（外には何も送らない）
const fs = require("fs"), vm = require("vm"), assert = require("assert"), path = require("path");
const ROOT = path.join(__dirname, "..");
const noG = t => JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(t)).map(([k, v]) => { const { g, ...r } = v || {}; return [k, v && typeof v === "object" ? r : v]; }))); // 取りこんだ場所のID（g）は外して、検索の流れを試す
const src = fs.readFileSync(path.join(ROOT, "booking/Code.gs"), "utf8");
const ctx = vm.createContext({ console, Date, JSON, Math, Number, String, Object, Array, isFinite });
vm.runInContext(src, ctx);
assert.strictEqual(vm.runInContext("CONFIG.SHOW_ALL_CANDIDATES", ctx), true, "このテストは全社準備中の設定のときの確認");
let props, calls, logs, place;
function reset(p) {
  props = { PLACES_API_KEY: "k" }; calls = []; logs = []; place = p;
  ctx.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) };
  ctx.CacheService = { getScriptCache: () => ({ get: () => null, put() {} }) };
  ctx.Utilities = { formatDate: () => "202611", computeDigest: () => [1, 2, 3, 4, 5, 6], base64Encode: () => "abcdefgh", base64EncodeWebSafe: () => "abcdefgh", newBlob: s => ({ getBytes: () => [] }), DigestAlgorithm: { MD5: 0 }, Charset: { UTF_8: 0 } };
  ctx.log_ = m => logs.push(m);
  vm.runInContext("for (var k in FAC_REC_MEMO_) delete FAC_REC_MEMO_[k];", ctx);
  ctx.UrlFetchApp = { fetch: (url) => {
    calls.push(url); let code = 200, body;
    const m = url.match(/\/rv\/(\d+)\.json$/);
    if (m) body = noG(fs.readFileSync(path.join(ROOT, "rv", m[1] + ".json"), "utf8"));
    else if (url.includes("searchText")) body = JSON.stringify({ places: [place] });
    else if (url.includes("/places/")) body = JSON.stringify(Object.assign({ rating: 4.2, userRatingCount: 9, reviews: [{ rating: 4, text: { text: "合成データ" }, authorAttribution: {} }] }, place));
    else throw new Error("unexpected " + url);
    return { getResponseCode: () => code, getContentText: () => body };
  } };
}
const rv = {}; for (let n = 0; n < 32; n++) Object.assign(rv, JSON.parse(fs.readFileSync(path.join(ROOT, "rv", n + ".json"), "utf8")));
const J = x => JSON.parse(JSON.stringify(x));
const kinds = {};
for (const [id, r] of Object.entries(rv).sort()) if (r.a && !kinds[r.k]) kinds[r.k] = id;
assert.deepStrictEqual(Object.keys(kinds).sort(), ["dogrun", "hospital", "hotel", "sougi", "trainer", "trim"].sort());
for (const [k, id] of Object.entries(kinds)) {
  const r = rv[id];
  // 1 名前と住所が合う → 本文が出る（全社準備中の設定でも）
  reset({ id: "ChIJ-" + id, displayName: { text: r.n }, formattedAddress: "日本、〒000-0000 " + r.a });
  let j = J(ctx.selectionReviews_(id));
  assert.strictEqual(j.ok, true, k + " " + id + " " + JSON.stringify(j) + logs.join("\n"));
  assert.strictEqual(j.guard, "place-addr-v1"); assert.strictEqual(j.verified, id); assert.strictEqual(j.count, 9);
  // 2 住所がちがう → 何も出さない（ok だが点数0：ページは枠を消す）
  reset({ id: "ChIJ-x", displayName: { text: r.n }, formattedAddress: "日本、沖縄県那覇市泉崎1-1" });
  j = J(ctx.selectionReviews_(id));
  assert.strictEqual(j.ok, true); assert.strictEqual(j.rating, 0, k);
  assert.ok(!calls.some(u => u.includes("/places/ChIJ")), k + ": 合わない場所の口コミは取り寄せない");
}
// 番地が分からない施設（シッターなど）も同じ門を通る
const noA = Object.entries(rv).find(([id, r]) => !r.a);
reset({ id: "ChIJ-s", displayName: { text: noA[1].n }, formattedAddress: "日本、" + noA[1].p + noA[1].c });
assert.strictEqual(J(ctx.selectionReviews_(noA[0])).ok, true, "番地なし " + noA[0]);
// タクシー会社（表示だけ）は今までどおり名前を伏せる門で止める
const dc = JSON.parse(fs.readFileSync(path.join(ROOT, "tools/display_companies.json"), "utf8"));
const taxi = (Array.isArray(dc) ? dc : dc.companies).find(c => c.review_q && c.review_name && !vm.runInContext("isOpen_(" + JSON.stringify(c.id) + ")||isListed_(" + JSON.stringify(c.id) + ")", ctx));
if (taxi) { reset({}); assert.deepStrictEqual(J(ctx.selectionReviews_(taxi.id)), { ok: false, error: "unknown" }); }
// 写真も施設カードは門を通す
reset({ id: "ChIJ-" + kinds.sougi, displayName: { text: rv[kinds.sougi].n }, formattedAddress: rv[kinds.sougi].a });
assert.notStrictEqual(J(ctx.facilityPhotos_(kinds.sougi)).error, "unknown");
// 空のIDは「EMG_REVIEWS にないID」と記録しない
reset({}); ctx.emgScores_(""); ctx.emgScores_(" ,");
assert.ok(!logs.some(m => /EMG_REVIEWS にないID/.test(m)), logs.join("\n"));
console.log("fac-review-e2e ok", Object.keys(kinds).length + "分野");
