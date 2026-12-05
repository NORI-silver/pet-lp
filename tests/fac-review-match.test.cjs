// 施設カードの口コミ：地図の検索の結果を名前と住所で照らし合わせる booking/Code.gs の facPick_ の確認（外には何も送らない）
const fs = require("fs"), vm = require("vm"), assert = require("assert"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../booking/Code.gs"), "utf8");
const ctx = { Utilities: {}, PropertiesService: {}, CacheService: {}, UrlFetchApp: {}, Logger: { log() {} }, console };
vm.createContext(ctx); vm.runInContext(src, ctx);
const { facPick_, facNameOk_, facAddrOk_, facShard_, facReason_ } = ctx;
const P = (id, name, addr) => ({ id, displayName: { text: name }, formattedAddress: addr });
// 番地まで分かる施設
const a = { n: "伊奈獣医科", p: "東京都", c: "あきる野市", a: "東京都あきる野市伊奈487-10" };
assert.strictEqual(facPick_(a, [P("x1", "伊奈獣医科", "日本、〒190-0142 東京都あきる野市伊奈４８７−１０")]), "x1");
assert.strictEqual(facPick_(a, [P("x2", "伊奈獣医科", "日本、〒190-0142 東京都あきる野市伊奈４８７−１００")]), null, "番地の数字が違う");
assert.strictEqual(facPick_(a, [P("x3", "あきる野動物病院", "日本、〒190-0142 東京都あきる野市伊奈４８７−１０")]), null, "同じ建物の別の施設");
const b = { n: "ハミング動物病院", p: "静岡県", c: "浜松市", a: "静岡県浜松市中央区志都呂町1-36-64" };
assert.strictEqual(facPick_(b, [P("y", "ハミング動物病院", "日本、〒432-8066 静岡県浜松市中央区志都呂町１丁目３６−６４")]), "y", "丁目の書き方");
const c = { n: "城東動物霊園", p: "東京都", c: "江戸川区", a: "東京都江戸川区春江町4-23" };
assert.strictEqual(facPick_(c, [P("z", "城東動物霊園 光西寺", "日本、〒134-0003 東京都江戸川区春江町４丁目２３−１")]), "z", "地図の名前が長い");
// 地図の住所が丁目まで（番地なし）：名前が合い、都道府県・市区町村・丁目まで合い、1件だけなら選ぶ（城東動物霊園 2026-11-29）
assert.strictEqual(facPick_(c, [P("j1", "城東動物霊園 ペット火葬場", "日本、〒134-0003 東京都江戸川区春江町４丁目")]), "j1", "丁目まで");
assert.strictEqual(facPick_(c, [P("j2", "城東動物霊園 ペット火葬場", "日本、〒134-0003 東京都江戸川区春江町５丁目")]), null, "丁目ちがい");
assert.strictEqual(facPick_(c, [P("j3", "城東動物霊園", "日本、東京都江戸川区春江町４丁目"), P("j4", "城東動物霊園 別館", "日本、東京都江戸川区春江町４丁目")]), "j3", "丁目までで2件：名前がまったく同じ方");
assert.strictEqual(facPick_(c, [P("j3", "城東動物霊園", "日本、東京都江戸川区春江町４丁目"), P("j4", "城東動物霊園", "日本、東京都江戸川区春江町４丁目")]), null, "同じ名前が2件なら決めない");
assert.strictEqual(facPick_(c, [P("j5", "城東動物霊園", "日本、東京都江戸川区春江町４丁目"), P("j6", "城東動物霊園", "日本、〒134-0003 東京都江戸川区春江町４丁目２３−１")]), "j6", "番地まで合う方");
assert.strictEqual(facPick_(c, [P("j7", "城東動物霊園", "日本、東京都江戸川区春江町１４丁目")]), null, "14丁目は4丁目ではない");
assert.strictEqual(facPick_(c, [P("j8", "ほかの霊園", "日本、東京都江戸川区春江町４丁目")]), null, "名前ちがい");
assert.strictEqual(facPick_({ n: "あいう動物病院", p: "東京都", c: "江戸川区", a: "東京都江戸川区春江町4" }, [P("j9", "あいう動物病院", "日本、東京都江戸川区春江町４丁目")]), "j9", "データも丁目まで（ふつうの一致）");
// 番地が分からない施設：名前がほぼ同じで、同じ市区町村に1件だけ
const d = { n: "ペットシッターるる", p: "埼玉県", c: "深谷市" };
assert.strictEqual(facPick_(d, [P("s1", "ペットシッター るる", "日本、埼玉県深谷市")]), "s1");
assert.strictEqual(facPick_(d, [P("s2", "ペットシッターるる", "日本、埼玉県熊谷市")]), null, "ほかの市");
assert.strictEqual(facPick_(d, [P("s3", "ペットシッターるる", "日本、埼玉県深谷市上柴町"), P("s4", "ペットシッターるる 本店", "日本、埼玉県深谷市西島町")]), null, "2件あれば決めない");
const e = { n: "PET-SPA 調布仙川店", p: "東京都", c: "調布市", a: "東京都調布市仙川町3-4-1" };
assert.strictEqual(facPick_(e, [P("h1", "PET-SPA 調布店", "日本、〒182-0002 東京都調布市仙川町３丁目４−１")]), "h1", "支店名が少しちがっても番地まで同じ場所なら");
assert.strictEqual(facPick_(e, [P("h1", "PET-SPA 調布店", "日本、〒182-0002 東京都調布市仙川町３丁目５−１")]), null, "支店名がちがい番地もちがう");
assert.strictEqual(facPick_(e, [P("h3", "わんわんクリニック", "日本、〒182-0002 東京都調布市仙川町３丁目４−１")]), null, "同じ番地の別の施設（名前が似ていない）");
// 名前の書き方のちがい：かっこの中・ひらがな／カタカナ・支店（番地まで合うとき）
const f = { n: "ペットメモリアル デイジー(豊田市)", p: "愛知県", c: "豊田市", a: "愛知県豊田市元城町1-2" };
assert.strictEqual(facPick_(f, [P("f1", "デイジー ペット葬儀", "日本、愛知県豊田市元城町１丁目２")]), null, "共通の並びが短い");
assert.strictEqual(facPick_(f, [P("f2", "ペットメモリアルデイジー 豊田", "日本、愛知県豊田市元城町１丁目２")]), "f2");
const g2 = { n: "どうぶつ病院さくら", p: "東京都", c: "練馬区" };
assert.strictEqual(facPick_(g2, [P("g1", "ドウブツ病院サクラ", "日本、東京都練馬区")]), "g1", "ひらがなとカタカナ");
assert.strictEqual(facPick_(e, [P("h2", "PET-SPA 調布仙川店", "日本、〒182-0002 東京都調布市仙川町３丁目４−１ 2F")]), "h2");
// 短い名前どうしは同じときだけ
assert.strictEqual(facNameOk_({ n: "わん" }, "わんわん"), false);
assert.strictEqual(facNameOk_({ n: "SUNSHINE", rn: "SUNSHINE" }, "SUNSHINE"), true);
// tools/gmap_reviews.py の shard と同じ計算
assert.strictEqual(facShard_("G13101"), [..."G13101"].reduce((s, ch) => s + ch.charCodeAt(0), 0) % 32);
// 2026-11-29 の照合で名前が合わなかった葬儀の例（地図の名前は Mac の照合のログから）
const sg = (n, c, a) => Object.assign({ n, p: "x県", c, k: "sougi" }, a ? { a } : {});
assert.strictEqual(facPick_(sg("ペット火葬ピースフルページ神奈川", "横須賀市"), [P("k1", "訪問ペット葬儀・火葬 ピースフルページ神奈川", "日本、x県横須賀市")]), "k1", "よくある言葉のちがい");
assert.strictEqual(facPick_(sg("ペットのお葬式やさん。", "高知市"), [P("k2", "ペットのお葬式やさん 高知のペット葬儀", "日本、x県高知市")]), "k2", "句点");
assert.strictEqual(facPick_(sg("訪問ペット葬儀 あきのそら", "玉村町"), [P("k3", "ペット火葬 あきのそら 玉村", "日本、x県玉村町")]), "k3");
assert.strictEqual(facPick_(sg("北陸ペット葬儀社 魚津営業所", "魚津市"), [P("k4", "ペット火葬 魚津営業所【北陸ペット葬儀社】", "日本、x県魚津市")]), "k4", "言葉の組");
assert.strictEqual(facPick_(sg("日本動物霊園 天理霊園", "天理市"), [P("k5", "日本動物天理霊園", "日本、x県天理市")]), "k5");
assert.strictEqual(facPick_(sg("ペットセレモニーねむの木", "見沼区", "x県見沼区大谷973-2"), [P("k6", "ペット花葬ねむの木", "日本、x県見沼区大谷９７３−２")]), "k6");
assert.strictEqual(facPick_(sg("訪問ペット火葬 ペットメモリアル山形", "米沢市"), [P("k7", "動物の園グループ 米沢", "日本、x県米沢市")]), null, "名前がまったくちがう");
assert.strictEqual(facPick_(sg("さくらペット霊園", "八千代市"), [P("k8", "ひまわりペット霊園", "日本、x県八千代市")]), null, "よくある言葉だけが同じ");
// 同じ住所に2つ（地図の重なり）：名前が近い方
assert.strictEqual(facPick_(sg("八千代ペット霊園", "八千代市"), [P("m1", "八千代ペット霊園 受付", "日本、x県八千代市島田台1"), P("m2", "八千代ペット霊園 八千代ペット霊園", "日本、x県八千代市島田台1")]) !== null, true);
assert.strictEqual(facPick_(sg("エスケイペット葬儀社", "亀岡市"), [P("m3", "エスケイペット葬儀社", "日本、x県亀岡市篠町"), P("m4", "エスケイペット葬儀社", "日本、x県亀岡市畑野町")]), null, "同じ名前が別の町に2つ");
// 合わなかった理由（全件の照合で数える）
const R = (r, ps) => facReason_(r, ps).code;
assert.strictEqual(R(c, []), "none");
assert.strictEqual(R(c, [P("q1", "ほかの霊園", "東京都江戸川区春江町４丁目２３")]), "name");
assert.strictEqual(R(c, [P("q2", "城東動物霊園", "東京都江戸川区春江町５丁目１")]), "addr");
assert.strictEqual(R(d, [P("q3", "ペットシッターるる", "日本、埼玉県深谷市上柴町"), P("q4", "ペットシッターるる", "日本、埼玉県深谷市西島町")]), "multi");
assert.strictEqual(R(d, [P("q5", "ペットシッターるる", "日本、埼玉県深谷市")]), "ok_city");
assert.strictEqual(R(c, [P("q6", "城東動物霊園", "日本、東京都江戸川区春江町４丁目")]), "ok_chome");
assert.strictEqual(R(c, [P("q7", "城東動物霊園", "日本、東京都江戸川区春江町４丁目２３−１")]), "ok");
// Mac のログ 2026-11-30：書き方のゆれ・言葉の順・重なった登録・空白
{ const S = (n, a) => ({ n, k: "sougi", p: "福岡県", c: "宗像市", a });
  assert.strictEqual(facPick_(S("ペット霊園附属火葬場 みどり", "福岡県宗像市田熊1-2-3"), [P("v1", "ペット霊園付属火葬場みどり", "日本、福岡県宗像市田熊１丁目２−３")]), "v1", "附と付");
  assert.strictEqual(facPick_(S("動物靈園 さくら", "福岡県宗像市田熊1-2-3"), [P("v2", "動物霊園さくら", "日本、福岡県宗像市田熊１丁目２−３")]), "v2", "靈と霊");
  assert.strictEqual(facPick_(S("やすらぎの森 ペット霊園むなかた", "福岡県宗像市田熊1-2-3"), [P("v3", "ペット霊園むなかた やすらぎの森", "日本、福岡県宗像市田熊１丁目２−３")]), "v3", "言葉の順");
  assert.strictEqual(facPick_(S("ペット葬儀VIP", "福岡県宗像市田熊1-2-3"), [P("v4", "ペット葬儀ＶＩＰ", "日本、福岡県宗像市田熊１丁目２−３"), P("v5", "ペット葬儀VIP", "日本、福岡県宗像市田熊１丁目２−３")]), "v4", "重なった登録");
  assert.strictEqual(facPick_(S("ペット葬儀VIP", "福岡県宗像市田熊1-2-3"), [P("v6", "ペット葬儀VIP", "日本、福岡県宗像市田熊１丁目２−３"), P("v7", "ペット葬儀VIP", "日本、福岡県宗像市田熊１丁目９")]), "v6", "住所の合う方");
  assert.strictEqual(facPick_(S("ペット霊園みどり", "福岡県宗像市字 田熊 1-2-3"), [P("v8", "ペット霊園みどり", "日本、福岡県宗像市田熊1-2-3")]), "v8", "字と空白");
  assert.strictEqual(facPick_(S("ペット霊園みどり", "福岡県宗像市田熊1-2-3"), [P("v9", "ペット霊園みどり", "日本、福岡県宗像市田熊1-2-34")]), null, "番地ちがいは別");
}
console.log("fac-review-match ok");
