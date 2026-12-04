'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
function publiclyReadable(s){
  assert.doesNotMatch(s, /<meta name="robots" content="[^"]*(?:noindex|nosnippet)/);
}
function block(page,id){
  const s=read(page);
  publiclyReadable(s);
  const start=s.indexOf('id="'+id+'"');
  assert.ok(start>=0,id);
  const body=s.slice(start,start+12000);
  assert.match(body,/<h3>[^<]+<\/h3><p>/);
  return body;
}
test('千葉：静的本文で同じ体重の一任料金を比べ、出典と追加費用が読める',()=>{
  const s=block('sougi/chiba/index.html','chiba-cremation-cost');
  for (const x of ['21,500円','23,650円','25,000円','31,350円','骨つぼの大きさにより追加費用']) assert.ok(s.includes(x),x);
  // 2026-12-02 Nori「公式サイトへの動線はなくして、裏側では持っておいて」：火葬・霊園の事業者のURLはデータにだけ持ち、本文にリンクを出さない（tools/nosite.py）
  for (const x of ['https://ichikawa-pet.co.jp/price','https://www.pet594.com/plan/pet-kobetsuso/']) assert.ok(!s.includes('href="'+x),x);
});
test('大阪：夜間の人・施設カメラ、税込と税抜、上限と料金区分を混同しない',()=>{
  const s=block('pet-hotel/osaka/index.html','osaka-large-stay');
  for (const x of ['24時間11,000円（税込）','大型犬24時間11,000円（税抜）','スタッフは不在','犬の体重上限']) assert.ok(s.includes(x),x);
  // 2026-12-04 Nori「全部出して」：ペットホテル・老犬ホームの事業者のURLもデータにだけ持ち、本文にリンクを出さない（tools/nosite.py）
  for (const x of ['https://dogfirst-osaka.com/hotel/','https://blissdog.jp/?page_id=81']) assert.ok(!s.includes('href="'+x),x);
});
test('千葉の老犬ホーム：初月と月額・夜の介助・大型犬の個別相談を区別',()=>{
  const path='rojin-home/chiba/index.html';
  const s=read(path);
  publiclyReadable(s);
  assert.match(s, /href="#chiba-large-dog-care"/);
  const answer=s.match(/<section[^>]+id="chiba-large-dog-care"[\s\S]*?<\/section>/)?.[0]||'';
  for (const x of ['25kg','35kg','合計44万円','合計66万円','検査・治療・特別食','自力で食事や水分補給ができない','大型犬の老犬介護は個別相談']) assert.ok(answer.includes(x),x);
  // 2026-12-04 Nori「全部出して」：ペットホテル・老犬ホームの事業者のURLもデータにだけ持ち、本文にリンクを出さない（tools/nosite.py）
  for (const x of ['https://lulurh.com/menu','https://wannyanhouse-orange.com/faq.html','https://dog-fumichanti.com/menu/']) assert.ok(!answer.includes('href="'+x),x);
  assert.doesNotMatch(read('rojin-home/tokyo/index.html'),/id="chiba-large-dog-care"/);
});
