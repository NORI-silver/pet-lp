const test = require('node:test'), fs = require('node:fs'), assert = require('node:assert/strict');
const h = p => fs.readFileSync(p+'/index.html','utf8');
const title = x => x.match(/<title>([^<]+)<\/title>/)[1];
const desc = x => x.match(/<meta name="description" content="([^"]+)"/)[1];
test('senior-care search titles and descriptions match each page geographic scope', () => {
 const national=h('rojin-home'), chiba=h('rojin-home/chiba');
 for(const [text,url] of [[national,'rojin-home/'],[chiba,'rojin-home/chiba/']]){
  assert.doesNotMatch(title(text),/タクシー/);
  assert.ok(text.includes('rel="canonical" href="https://pet.shiokonbu.com/'+url+'"'));
 }
 assert.match(title(national),/^全国の老犬ホーム・老猫ホーム一覧/);
 assert.match(desc(national),/^全国の老犬ホーム・老猫ホームを都道府県別に探せます。.+大型犬.+費用/);
 assert.doesNotMatch(desc(national),/北海道|千葉/);
 assert.match(national,/<div class="emg-tips" id="rojin-overview"><h2>老犬ホームとは<\/h2><p>シニア犬を預かり/);
 assert.match(national,/<p [^>]+id="rojin-cost-link"><a href="\/guide\/rojin-home-cost\/">費用の目安と初月の支払い例<\/a><\/p>/);
 assert.match(national,/<section class="emg-pref"[^>]*data-pref="北海道"[^>]*data-nosnippet>/);
 assert.match(national,/href="\/rojin-home\/chiba\/"/);
 assert.match(title(chiba),/^千葉県の老犬ホーム・老猫ホーム/);
 assert.match(desc(chiba),/^千葉県で.+入所金・月額、見学/);
 assert.doesNotMatch(desc(chiba),/北海道|タクシー/);
 assert.doesNotMatch(chiba,/<section class="emg-pref"[^>]*data-nosnippet/);
});

test('the pricing guide and local lists answer different search intents', () => {
 const guide = h('guide/rojin-home-cost');
 assert.match(title(guide), /^老犬ホームの費用はいくら？/);
 assert.match(desc(guide), /施設の公表料金では、小型犬1か月の中央値は[0-9,]+円（入所金・医療費・介護加算など別）/);
 const lede = guide.match(/<p class="lede[^"]*">(.+?)<\/p>/)?.[1] || '';
 assert.match(lede, /小型犬1か月の基本料金の中央値は[0-9,]+円/);
 for (const [slug,pref,city] of [['saitama','埼玉県','さいたま市'],['shizuoka','静岡県','浜松市'],['fukuoka','福岡県','福岡市']]) {
  const page = h('rojin-home/'+slug);
  assert.ok(title(page).startsWith(pref+'の老犬ホーム・老猫ホーム一覧'));
  assert.ok(desc(page).includes(city));
  assert.match(desc(page), /公表料金の例、見学、犬の体重や介護の受け入れ条件/);
  assert.ok(page.includes('rel="canonical" href="https://pet.shiokonbu.com/rojin-home/'+slug+'/"'));
 }
});
