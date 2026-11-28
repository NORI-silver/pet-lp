// 老犬・老猫ホームのカードに、口コミの枠（reviews.js・押したときだけ取り寄せ）を付けたことを確かめる。
// 口コミの場所を決めてある施設（review_query あり）は枠、決めていない施設は「口コミ：未確認」。点数や件数は作らない。外のページへのリンクは出さない。
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs'),path=require('path');
const homes=JSON.parse(fs.readFileSync('tools/rojin.json','utf8')).homes;
const byId=Object.fromEntries(homes.map(h=>[h.id,h]));
const gs=fs.readFileSync('booking/Code.gs','utf8');
function pages(){const out=['rojin-home/index.html'];for(const d of fs.readdirSync('rojin-home',{withFileTypes:true}))if(d.isDirectory()&&fs.existsSync(`rojin-home/${d.name}/index.html`))out.push(`rojin-home/${d.name}/index.html`);return out;}
test('rojin cards: review box only where the review place is decided, explicit unknown otherwise',()=>{
 let cards=0,boxes=0,unk=0;
 for(const f of pages()){
  const s=fs.readFileSync(f,'utf8');
  const re=/data-cat="rojin" data-fid="([^"]+)"/g;let m,idx=[];
  while((m=re.exec(s)))idx.push([m[1],m.index]);
  let had=false;
  idx.forEach(([id,at],i)=>{
   const h=byId[id];assert.ok(h,'unknown rojin id '+id);
   if(!/class="[^"]*\bpc"[^>]*$/.test(s.slice(Math.max(0,at-400),at)))return; // 一覧の旧型カード（pc でない）は対象外
   const seg=s.slice(at,i+1<idx.length?idx[i+1][1]:s.length);
   cards++;had=true;
   const box=seg.includes(`<div class="emg-score" data-id="${id}"></div>`);
   if(h.review_query){assert.ok(box,`${f} ${id} needs review box`);boxes++;
    assert.ok(gs.includes(`"${id}": {"query"`),`${id} must be in EMG_REVIEWS (existing backend list)`);}
   else{assert.ok(!box,`${f} ${id} must have no box`);assert.ok(seg.includes('口コミ：未確認'),`${f} ${id} must say 未確認`);unk++;}
   assert.ok(!/google\.com\/maps/.test(seg),`${f} ${id} has no outside map link`);
  });
  if(had)assert.ok(/<script src="\/reviews\.js"/.test(s),f+' loads reviews.js');
 }
 assert.ok(cards>=100&&boxes>0&&unk>0,JSON.stringify({cards,boxes,unk}));
});
