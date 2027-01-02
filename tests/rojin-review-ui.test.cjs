// 老犬・老猫ホームのカード：口コミの枠は「場所IDを確かめた施設」だけ。ほかは何も出さない（Nori 2026-11-29：口コミの未確認は出さない）。点数・件数は作らない。外のページへのリンクは出さない。カードの項目の灰色の「未確認」の札（Nori 2026-12-10 方針案）は口コミとは別なので許す。
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs');
const ok=new Set(JSON.parse(fs.readFileSync('tools/rojin_review_places.json','utf8')).places.map(x=>x.id));
const byId=Object.fromEntries(JSON.parse(fs.readFileSync('tools/rojin.json','utf8')).homes.map(h=>[h.id,h]));
function pages(){const out=['rojin-home/index.html'];for(const d of fs.readdirSync('rojin-home',{withFileTypes:true}))if(d.isDirectory()&&fs.existsSync(`rojin-home/${d.name}/index.html`))out.push(`rojin-home/${d.name}/index.html`);return out;}
test('rojin cards: review box only for verified place ids, explicit unknown otherwise',()=>{
 let cards=0,boxes=0,unk=0;
 for(const f of pages()){
  const s=fs.readFileSync(f,'utf8');
  const re=/data-cat="rojin" data-fid="([^"]+)"/g;let m,idx=[];
  while((m=re.exec(s)))idx.push([m[1],m.index]);
  let had=false;
  idx.forEach(([id,at],i)=>{
   assert.ok(byId[id],'unknown rojin id '+id);
   if(!/class="[^"]*\bpc"[^>]*$/.test(s.slice(Math.max(0,at-400),at)))return;
   const seg=s.slice(at,i+1<idx.length?idx[i+1][1]:s.length);
   cards++;had=true;
   const box=seg.includes(`<div class="emg-score" data-id="${id}" data-rg="1"></div>`);
   if(ok.has(id)){assert.ok(box,`${f} ${id} verified: needs box`);boxes++;}
   else{assert.ok(!box,`${f} ${id} not verified: no box`);assert.ok(!seg.replace(/<li class="[a-z]+ uc"><b>[^<]*<\/b><span><em>事業者に問い合わせ<\/em><\/span><\/li>/g,'').includes('未確認'),`${f} ${id} must not say 未確認 outside the field chips`);unk++;}
   assert.ok(!/google\.com\/maps/.test(seg),`${f} ${id} has no outside map link`);
  });
  if(had&&boxes)assert.ok(/<script src="\/reviews\.js"/.test(s)||!seg_has_box(s),f+' loads reviews.js');
 }
 assert.ok(cards>=100&&unk>=100,JSON.stringify({cards,boxes,unk}));
 assert.ok(boxes>=1,'verified homes show a box somewhere');
});
function seg_has_box(s){return /class="emg-score" data-id="R/.test(s);}

test('reviews.js: rojin boxes (data-rg) show nothing unless the response carries the guard attestation; never use the bulk score path',()=>{
 const js=fs.readFileSync('reviews.js','utf8');
 assert.ok(js.includes('box.dataset.rg && j && j.ok && !(j.guard === "rojin-place-v1" && j.verified === id)'),'attestation check');
 assert.ok(js.includes('if (e === "unk") { box.remove();'),'unknown fallback removes the box (no 未確認)');
 assert.ok(js.includes('cc.querySelectorAll(".rs-unk").forEach(function(u){ u.remove(); }); return; }'),'unknown fallback drops the sort mark (no duplicate 未確認/未取得)');
 assert.ok(js.includes('if (box.dataset.rg) return;'),'no emg_scores for rg boxes');
 assert.ok(js.indexOf('throw "unk"')<js.indexOf('memo[id] = {rating'),'attestation before any paint/memo');
});

test('reviews.js: never paints a 「口コミ未取得」 or 「口コミ：未確認」 status (Nori 2026-11-29)',()=>{
 const js=fs.readFileSync('reviews.js','utf8');
 const code=js.split('\n').map(l=>l.replace(/\s\/\/ .*$/,'')).join('\n');
 assert.ok(!/口コミ未取得|口コミ：未確認/.test(code));
});
