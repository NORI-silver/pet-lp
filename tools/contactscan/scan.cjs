// 送り先がまだない会社・施設の公式サイトを開き、メールアドレスと問い合わせフォームをさがす。フォームは入力まで試す（送信はしない）。
// 2026-12-23 Nori「申し込みが受け付けられない状態を撲滅」。結果はメールをふくむので、公開せず age で暗号にしてから置く（鍵は運営側だけ）。
const {chromium}=require('playwright');const fs=require('fs');
const SH=+(process.env.SHARD||0),NS=+(process.env.NSHARD||1);
const list=JSON.parse(fs.readFileSync('tools/contactscan/list.json')).filter((x,i)=>i%NS===SH);
const V={name:'ペットのくらし窓口',kana:'ペットノクラシマドグチ',mail:'test@example.com',tel:'0300000000',zip:'1040061',addr:'東京都中央区銀座1丁目',msg:'お問い合わせのテストです（送信はしません）'};
const RE=/問い合わせ|問合せ|お問合|contact|inquiry|form|フォーム|予約|reserve|ご依頼|申し込み|申込|メール/i;
const BADM=/\.(png|jpe?g|gif|webp|svg|css|js)$|example\.|sentry|wixpress|@2x|u003e/i;
const out=[];const save=()=>fs.writeFileSync('/tmp/out/res'+SH+'.json',JSON.stringify(out));
async function look(p,url){await p.goto(url,{timeout:20000,waitUntil:'domcontentloaded'});await p.waitForTimeout(2000);
 return p.evaluate((src)=>{const RE=new RegExp(src,'i');const h=document.documentElement.innerHTML;
  const mails=[...document.querySelectorAll('a[href^="mailto:"]')].map(a=>{try{return decodeURIComponent(a.getAttribute('href').slice(7).split('?')[0])}catch(e){return ''}}).concat((document.body.innerText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/g)||[]));
  const frames=[...document.querySelectorAll('iframe')].map(f=>f.src||'');
  const n=[...document.querySelectorAll('input,textarea,select')].filter(e=>!['hidden','submit','button','search','image'].includes(e.type)&&e.offsetParent!==null).length;
  const links=[...document.querySelectorAll('a[href]')].filter(a=>RE.test((a.innerText||'')+' '+a.getAttribute('href'))).map(a=>a.href).filter(u=>/^https?:/.test(u)&&!/line\.me|instagram|facebook|twitter|x\.com|youtube/.test(u));
  return {mails,n,ta:document.querySelectorAll('textarea').length,frames,line:/line\.me\/(R\/)?ti|lin\.ee|page\.line\.me/.test(h),tel:/tel:|電話|TEL/i.test(h),links:[...new Set(links)].slice(0,10)}},RE.source)}
async function fillTest(p){
  let best=null;
  for(const f of p.frames()){try{const n=await f.evaluate(()=>[...document.querySelectorAll('input,textarea,select')].filter(e=>!['hidden','submit','button','search','image'].includes(e.type)&&e.offsetParent!==null).length);if(!best||n>best.n)best={f,n}}catch(e){}}
  if(!best||best.n<2)return {ok:false,why:'入力欄がない'};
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
  const ok=!!(res.got.msg&&(res.got.mail||res.got.name)&&res.sub&&!res.cap&&res.empty===0&&res.skip.length===0);
  return {ok,cap:res.cap,why:ok?'':[!res.got.msg&&'本文なし',!res.sub&&'送信ボタンなし',res.cap&&'画像の確認',res.empty&&'空の必須',res.skip.length&&'分からない必須'].filter(Boolean).join('・')};
}
async function one(b,x){const ctx=await b.newContext({locale:'ja-JP'});const p=await ctx.newPage();const r={cat:x.cat,id:x.id,name:x.name,url:x.url,emails:[],form:'',fill:null};
 try{const top=await look(p,x.url);const host=new URL(p.url()).host.replace(/^www\./,'');r.line=top.line;r.tel=top.tel;r.final=p.url();let mails=top.mails;let formUrl=(top.ta>0&&top.n>=3)?p.url():'';
  const C=/contact|inquiry|toiawase|otoiawase|form|問い合わせ/i;
  const cand=top.links.filter(u=>{try{const h=new URL(u).host.replace(/^www\./,'');return h===host||/form|contact|inquiry|google\.com\/forms|forms\.gle|formrun|form\.run|tayori|formmailer/.test(u)}catch(e){return false}}).sort((a,b)=>(C.test(b)?1:0)-(C.test(a)?1:0)).slice(0,5);
  for(const g of ['/contact/','/inquiry/','/otoiawase/','/contact.html'])if(cand.length<7)cand.push(new URL(g,p.url()).href);
  for(const u of cand){if(formUrl&&mails.length)break;try{const s=await look(p,u);mails=mails.concat(s.mails);if(!formUrl&&((s.ta>0&&s.n>=3)||s.frames.some(f=>/docs\.google\.com\/forms|formrun|form\.run|tayori/.test(f))))formUrl=p.url()}catch(e){}}
  r.emails=[...new Set(mails.map(m=>m.toLowerCase().replace(/^[^a-z0-9]+/,'')).filter(m=>m&&!BADM.test(m)))].slice(0,5);
  if(formUrl){r.form=formUrl;try{if(p.url()!==formUrl)await p.goto(formUrl,{timeout:20000,waitUntil:'domcontentloaded'});await p.waitForTimeout(2000);r.fill=await fillTest(p)}catch(e){r.fill={ok:false,why:'開けない'}}}
  r.ok=true}catch(e){r.ok=false;r.err=String(e).slice(0,60)}
 await ctx.close().catch(()=>{});return r}
(async()=>{const b=await chromium.launch();const q=[...list];
 await Promise.all(Array.from({length:6},async()=>{while(q.length){const x=q.shift();const r=await Promise.race([one(b,x),new Promise(res=>setTimeout(()=>res({cat:x.cat,id:x.id,name:x.name,url:x.url,ok:false,err:'時間切れ'}),90000))]);out.push(r);if(out.length%10===0)save()}}));
 save();console.log('done',out.length,out.filter(r=>r.emails&&r.emails.length).length,out.filter(r=>r.fill&&r.fill.ok).length);await b.close().catch(()=>{});process.exit(0)})();
