// フォームだけの会社に、AIが手なしで入力できるかを試す（入力まで。送信ボタンは押さない）。2026-12-03 Nori「フォームは僕が介在しなくても送れるのなら追加して。検証してね」
const {chromium}=require('playwright');const fs=require('fs');
const SH=+(process.env.SHARD||0),NS=+(process.env.NSHARD||1);const list=JSON.parse(fs.readFileSync('tools/formfill/forms.json')).filter((x,i)=>i%NS===SH);
const V={name:'ペットのくらし窓口',kana:'ペットノクラシマドグチ',mail:'test@example.com',tel:'0300000000',zip:'1040061',addr:'東京都中央区銀座1丁目',msg:'お問い合わせのテストです（送信はしません）'};
(async()=>{const b=await chromium.launch();const out=[];
const save=()=>fs.writeFileSync('/tmp/out/res'+SH+'.json',JSON.stringify(out,null,1));
async function one(x){const ctx=await b.newContext({locale:'ja-JP'});const p=await ctx.newPage();const r={cat:x.cat,id:x.id,form:x.form};
 try{await p.goto(x.form,{timeout:25000,waitUntil:'domcontentloaded'});await p.waitForTimeout(3000);
  let best=null;
  for(const f of p.frames()){try{const n=await f.evaluate(()=>[...document.querySelectorAll('input,textarea,select')].filter(e=>!['hidden','submit','button','search','image'].includes(e.type)&&e.offsetParent!==null).length);if(!best||n>best.n)best={f,n}}catch(e){}}
  if(!best||best.n<2){r.ok=false;r.why='入力欄がない';throw 0}
  const res=await best.f.evaluate((V)=>{
   const lab=e=>{let t=(e.name||'')+' '+(e.id||'')+' '+(e.placeholder||'')+' '+(e.getAttribute('aria-label')||'');if(e.id){const l=document.querySelector('label[for="'+CSS.escape(e.id)+'"]');if(l)t+=' '+l.innerText}const c=e.closest('tr,dl,dd,li,p,.form-group,.field,label,div');if(c)t+=' '+c.innerText.slice(0,80);return t};
   const vis=e=>e.offsetParent!==null;
   const els=[...document.querySelectorAll('input,textarea,select')].filter(e=>!['hidden','submit','button','search','image','file'].includes(e.type)&&vis(e)&&!e.disabled&&!e.readOnly);
   const set=(e,v)=>{const pr=Object.getPrototypeOf(e);const d=Object.getOwnPropertyDescriptor(pr,'value');d&&d.set?d.set.call(e,v):e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};
   const got={name:0,mail:0,msg:0};let skip=[];
   const radios={};
   for(const e of els){const t=lab(e);const req=e.required||e.getAttribute('aria-required')==='true'||/必須|\*|※/.test(t);
    if(e.tagName==='TEXTAREA'){set(e,V.msg);got.msg=1;continue}
    if(e.tagName==='SELECT'){const o=[...e.options].find((o,i)=>i>0&&o.value);if(req&&o){e.value=o.value;e.dispatchEvent(new Event('change',{bubbles:true}))}else if(req)skip.push('選択:'+t.slice(0,20));continue}
    if(e.type==='checkbox'){if(req||/同意|プライバシー|個人情報|承諾/.test(t)){e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}))}continue}
    if(e.type==='radio'){if(!radios[e.name]){radios[e.name]=1;if(req){e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}))}}continue}
    if(e.type==='email'||/mail|メール/i.test(t)){set(e,V.mail);got.mail=1;continue}
    if(e.type==='tel'||/tel|電話|phone/i.test(t)){set(e,V.tel);continue}
    if(/郵便|zip|postal/i.test(t)){set(e,V.zip);continue}
    if(/住所|address/i.test(t)){set(e,V.addr);continue}
    if(/カナ|かな|フリガナ|ふりがな|kana/i.test(t)){set(e,V.kana);continue}
    if(/名前|氏名|name|会社|貴社|担当/i.test(t)){set(e,V.name);got.name=1;continue}
    if(e.type==='date'||e.type==='time'||e.type==='number'){if(req)skip.push('日時など:'+t.slice(0,20));continue}
    if(/件名|subject|タイトル|用件/i.test(t)){set(e,'お問い合わせ');continue}
    if(req){skip.push('不明:'+t.replace(/\s+/g,' ').slice(0,24))}}
   const empty=[...document.querySelectorAll('input,textarea,select')].filter(e=>vis(e)&&e.required&&!['checkbox','radio','hidden'].includes(e.type)&&!e.value).length;
   const sub=[...document.querySelectorAll('button,input[type=submit],input[type=image],a')].some(e=>vis(e)&&(e.type==='submit'||/送信|確認|submit|送る|次へ/i.test((e.innerText||e.value||e.alt||''))));
   const cap=/g-recaptcha"|class="g-recaptcha|hcaptcha|turnstile|画像認証/.test(document.documentElement.innerHTML.toLowerCase())||[...document.querySelectorAll('iframe')].some(f=>/recaptcha\/api2\/anchor|hcaptcha|turnstile/.test(f.src||''));
   return {got,skip,empty,sub,cap,n:els.length}},V);
  Object.assign(r,res);
  r.ok=!!(res.got.msg&&(res.got.mail||res.got.name)&&res.sub&&!res.cap&&res.empty===0&&res.skip.length===0);
  if(!r.ok)r.why=[!res.got.msg&&'本文の欄がない',!(res.got.mail||res.got.name)&&'名前・メールの欄が分からない',!res.sub&&'送信ボタンがない',res.cap&&'画像の確認',res.empty&&('空の必須'+res.empty),res.skip.length&&('分からない必須:'+res.skip.join('／'))].filter(Boolean).join('・');
 }catch(e){if(e!==0){r.ok=false;r.why='開けない:'+String(e).slice(0,60)}}
 await ctx.close().catch(()=>{});out.push(r);save();}
async function guard(x){await Promise.race([one(x),new Promise(res=>setTimeout(()=>{out.push({cat:x.cat,id:x.id,form:x.form,ok:false,why:'時間切れ'});save();res()},70000))])}
const q=[...list];await Promise.all(Array.from({length:8},async()=>{while(q.length){await guard(q.shift())}}));
save();
console.log('ok',out.filter(x=>x.ok).length,'/',out.length);await b.close().catch(()=>{});process.exit(0)})();
