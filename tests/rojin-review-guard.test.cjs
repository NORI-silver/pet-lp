// 老犬・老猫ホームの口コミは、確かめ済みの場所ID＋取り寄せた地図の住所・電話の照合が通ったときだけ出す。名前だけの検索では出さない。
// 本物の地図サービスは呼ばない（偽の返事で、booking/Code.gs の判定だけを確かめる）。
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const ctx = vm.createContext({ console, Date, JSON, Math, Number, String, Object, Array, isFinite });
vm.runInContext(fs.readFileSync('booking/Code.gs', 'utf8'), ctx);
let props, calls, reply;
function reset(places, r) {
  props = { PLACES_API_KEY: 'k' }; calls = []; reply = r;
  ctx.ROJIN_REVIEW_PLACES = places;
  ctx.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) };
  ctx.Utilities = { formatDate: () => '202611' };
  ctx.log_ = () => {};
  ctx.UrlFetchApp = { fetch: (url, o) => { calls.push({ url, mask: (o.headers || {})['X-Goog-FieldMask'] }); const x = reply(url); return { getResponseCode: () => x.code || 200, getContentText: () => JSON.stringify(x.body || {}) }; } };
}
const EGAO = { R105: { place: 'ChIJ81wI9zmHImARhtAOqSSG7xo', name: 'ペットケアサロンえがお', addr: '千葉県佐倉市井野1327-2', tel: '080-1351-9457' } };
const MARU = { R048: { place: 'ChIJHXNDl1lhGGAROzTX8FtPFKk', name: 'まるねこ', addr: '東京都大田区羽田3-16-10', tel: '' } };
const good = (id, addr, tel) => () => ({ body: { id, formattedAddress: addr, nationalPhoneNumber: tel, rating: 4.5, userRatingCount: 7, reviews: [{ rating: 5, text: { text: '合成データ' }, authorAttribution: {} }] } });
const J = x => JSON.parse(JSON.stringify(x));

// 0 いまの設定（全社準備中：SHOW_ALL_CANDIDATES）では、受け付け中でも見本でもない施設の口コミ本文は、そもそも返さない。地図サービスも呼ばない
reset(EGAO, () => { throw new Error('no call'); });
assert.deepEqual(J(ctx.selectionReviews_('R105')), { ok: false, error: 'unknown' }); assert.equal(calls.length, 0);
// 以降は「見本の指定（第2引数）」で、その門を通したあとの、場所の照合だけを確かめる
// 1 確かめ済み＋住所・電話が合う → 出る。取り寄せ先は場所IDで、名前の検索はしない
reset(EGAO, good('ChIJ81wI9zmHImARhtAOqSSG7xo', '日本、〒285-0814 千葉県佐倉市井野１３２７−２', '080-1351-9457'));
let r = J(ctx.selectionReviews_('R105', 'R105'));
assert.equal(r.ok, true); assert.equal(r.count, 7);
assert.equal(calls.length, 1); assert.ok(calls[0].url.includes('/places/ChIJ81wI9zmHImARhtAOqSSG7xo'), 'details by place id'); assert.ok(!calls[0].url.includes('searchText'));
assert.ok(calls[0].mask.includes('formattedAddress') && calls[0].mask.includes('nationalPhoneNumber'));
// 1b 返事に守りの印（guard・verified）が付く。古い名前だけの覚え（PLACE_ID_...）があっても使わない・取り寄せの項目は場所IDと住所・電話を含む
assert.equal(r.guard, 'rojin-place-v1'); assert.equal(r.verified, 'R105');
reset(EGAO, good('ChIJ81wI9zmHImARhtAOqSSG7xo', '千葉県佐倉市井野1327-2', '080-1351-9457'));
props['PLACE_ID_R105_ペットケアサロンえがお 佐倉市井野'] = 'ChIJ-OLD-WRONG'; props['PLACE_ID_RJ_R105_ChIJ81wI9zmHImARhtAOqSSG7xo'] = 'ChIJ-OLD-WRONG';
r = J(ctx.selectionReviews_('R105', 'R105')); assert.equal(r.ok, true);
assert.ok(calls.every(c => c.url.includes('/places/ChIJ81wI9zmHImARhtAOqSSG7xo') && !c.url.includes('OLD-WRONG')), 'old cached place id is never used');
assert.equal(calls[0].mask, 'rating,userRatingCount,reviews,id,formattedAddress,nationalPhoneNumber');
// 1c 番地の続き・前に数字が付く住所は別の住所（前方一致のまちがい）
for (const a of ['千葉県佐倉市井野1327-20', '千葉県佐倉市井野1327-2-5', '千葉県佐倉市井野11327-2']) {
  reset(EGAO, good('ChIJ81wI9zmHImARhtAOqSSG7xo', a, '080-1351-9457')); assert.equal(J(ctx.selectionReviews_('R105', 'R105')).ok, false, a);
}
// 2 丁目・番の書き方がちがっても同じ番地は通る。電話がデータに無い施設は住所だけ
reset(MARU, good('ChIJHXNDl1lhGGAROzTX8FtPFKk', '日本、〒144-0043 東京都大田区羽田３丁目１６−１０', undefined));
assert.equal(J(ctx.selectionReviews_('R048', 'R048')).ok, true);
// 3 同じ名前の別の市（住所がちがう）→ 出さない・覚えて二度と取り寄せない
reset(EGAO, good('ChIJ81wI9zmHImARhtAOqSSG7xo', '日本、〒284-0003 千葉県四街道市鹿渡１３２７−２', '080-1351-9457'));
assert.equal(J(ctx.selectionReviews_('R105', 'R105')).ok, false); assert.equal(calls.length, 1);
assert.equal(J(ctx.selectionReviews_('R105', 'R105')).ok, false); assert.equal(calls.length, 1, 'no second fetch after mismatch');
// 4 番地がちがう（同じ市）→ 出さない
reset(EGAO, good('ChIJ81wI9zmHImARhtAOqSSG7xo', '千葉県佐倉市井野１３２７−３', '080-1351-9457'));
assert.equal(J(ctx.selectionReviews_('R105', 'R105')).ok, false);
// 5 別の場所IDが返る（あいまい・候補ちがい）→ 出さない
reset(EGAO, good('ChIJ-someone-else', '千葉県佐倉市井野1327-2', '080-1351-9457'));
assert.equal(J(ctx.selectionReviews_('R105', 'R105')).ok, false);
// 6 電話：ちがう／地図に電話が無い → 出さない
reset(EGAO, good('ChIJ81wI9zmHImARhtAOqSSG7xo', '千葉県佐倉市井野1327-2', '043-000-0000'));
assert.equal(J(ctx.selectionReviews_('R105', 'R105')).ok, false);
reset(EGAO, good('ChIJ81wI9zmHImARhtAOqSSG7xo', '千葉県佐倉市井野1327-2', undefined));
assert.equal(J(ctx.selectionReviews_('R105', 'R105')).ok, false);
// 7 データに住所が無い（照合できない）→ 出さない
reset({ R105: { place: 'ChIJ81wI9zmHImARhtAOqSSG7xo', name: 'ペットケアサロンえがお', addr: '', tel: '' } }, good('ChIJ81wI9zmHImARhtAOqSSG7xo', '千葉県佐倉市井野1327-2', ''));
assert.equal(J(ctx.selectionReviews_('R105', 'R105')).ok, false);
// 8 取り寄せの失敗 → 出さない。失敗は「住所ちがい」として覚えない（次はまた試せる）
reset(EGAO, () => ({ code: 500 }));
assert.equal(J(ctx.selectionReviews_('R105', 'R105')).ok, false); assert.ok(!Object.keys(props).some(k => k.startsWith('RJ_BAD_')));
// 9 場所IDが決まっていない施設（名前が短い・「老犬ホーム」だけ・同名の別施設・同名で別の市）→ 検索も取り寄せもしない
reset(EGAO, () => { throw new Error('must not call the map service'); });
for (const id of ['R108', 'R131', 'R147', 'R136', 'R004', 'R097', 'R068358e2e', 'R-unknown']) {
  assert.equal(J(ctx.selectionReviews_(id, id)).ok, false, id);
  assert.equal(J(ctx.selectionReview_({ id })), null, id);
}
assert.equal(calls.length, 0, 'unverified rojin ids never reach the map service');
// 8 まとめての点数（kind=scores の selectionScores_／kind=emg_scores の emgScores_／selectionReview_）に、老犬ホームを出さない：
//   場所IDの照合も守りの印もない直接のPOSTでも、確かめ済みの2件の点数・件数は返らず、地図サービスも呼ばない・覚えた古い場所IDも使わない
reset(Object.assign({}, EGAO, MARU), good('ChIJ81wI9zmHImARhtAOqSSG7xo', '千葉県佐倉市井野1327-2', '080-1351-9457'));
ctx.UrlFetchApp.fetchAll = rs => { calls.push({ url: 'fetchAll', n: rs.length }); throw new Error('fetchAll must not run for rojin'); };
props['PLACE_ID_R105_ペットケアサロンえがお 佐倉市井野'] = 'ChIJ-OLD-WRONG';
let sc = J(ctx.selectionScores_('R105,R048', 'R105'));  // 見本の指定（門を通す）でも、まとめての点数には出ない
const sc2 = J(ctx.selectionScores_('R048', 'R048')); assert.deepEqual(sc2, { ok: true, scores: {} });
ctx.isAnon_ = () => false; assert.deepEqual(J(ctx.selectionScores_('R105,R048', undefined)), { ok: true, scores: {} }, 'even if production state treats every id as open'); assert.deepEqual(sc, { ok: true, scores: {} }); assert.equal(calls.length, 0, 'no map call from the bulk path');
assert.deepEqual(J(ctx.emgScores_('R105,R048')), { ok: true, scores: {} }); assert.equal(calls.length, 0);
assert.equal(ctx.selectionReview_({ id: 'R105' }), null); assert.equal(calls.length, 0);
assert.ok(!('R105' in sc.scores) && !('R048' in sc.scores));
// 老犬ホーム以外の道筋は変えない：探すことばがある別の分野のIDは、これまで通り照合の対象（expect なし）で、点数の取り寄せに進む
const other = Object.keys(ctx.EMG_REVIEWS).find(k => !/^R/.test(k)); assert.ok(other, 'a non-rojin review target exists');
assert.ok(ctx.reviewTarget_(other) && !ctx.reviewTarget_(other).expect, 'non-rojin target has no expect');
reset({}, () => ({ body: { rating: 4.1, userRatingCount: 3 } })); ctx.placeFromSearch_ = () => 'ChIJ-x';
props['PLACE_ID_' + other] = 'x';
const nr = ctx.selectionReview_({ id: other }); assert.ok(nr === null || nr.rating === 4.1, 'non-rojin bulk path still runs');
// 返事の守りの印は、老犬ホーム以外には付かない
assert.equal(J(ctx.selectionReviews_(other, other)).guard, undefined);
// 非老犬ホーム（緊急タブ等）の返事には守りの印を付けない（挙動を変えない）
reset({}, good('X', 'x', ''));
assert.equal(J(ctx.selectionReviews_('E04', 'E04')).guard, undefined);
// 10 写真は出さない（老犬ホーム）
reset(EGAO, () => { throw new Error('no call'); });
assert.deepEqual(J(ctx.facilityPhotos_('R105', 'R105')), { ok: true, photos: [] }); assert.equal(calls.length, 0);
// 11 生成された Code.gs：場所ID一覧は tools/rojin_review_places.json と同じ。名前の検索の一覧（EMG_REVIEWS）に老犬ホームは入れない
const src = fs.readFileSync('booking/Code.gs', 'utf8');
const rows = JSON.parse(fs.readFileSync('tools/rojin_review_places.json', 'utf8')).places;
const gen = JSON.parse(src.match(/\/\*ROJIN_REVIEWS\*\/var ROJIN_REVIEW_PLACES = (.*?);\/\*\/ROJIN_REVIEWS\*\//s)[1]);
assert.deepEqual(Object.keys(gen).sort(), rows.map(x => x.id).sort());
for (const x of rows) { assert.ok(x.addr && x.evidence.length && x.checked && x.place.startsWith('ChIJ'), x.id); assert.deepEqual(gen[x.id], { place: x.place, name: x.name, addr: x.addr, tel: x.tel || '' }); }
const emg = JSON.parse(src.match(/var EMG_REVIEWS = (\{.*?\});\/\*\/EMG_REVIEWS\*\//s)[1]);
const homes = JSON.parse(fs.readFileSync('tools/rojin.json', 'utf8')).homes;
assert.deepEqual(homes.filter(h => emg[h.id]).map(h => h.id), [], 'no rojin id in the name-search list');
console.log('PASS: rojin reviews need a verified place id and a matching map address/phone; unverified, mismatched, ambiguous, failed all stay empty');
