const {chromium}=require('playwright');const fs=require('fs');
const all=JSON.parse(fs.readFileSync('tools/formcheck/forms.json')).filter(x=>['taxi','sougi','trainer','sitter','trim','detective'].includes(x.cat));
(async()=>{const b=await chromium.launch();const out=[];let k=0;
async function one(x){const p=await b.newPage();let r={...x};try{
 await p.goto(x.form,{timeout:25000,waitUntil:'domcontentloaded'});await p.waitForTimeout(2500);
 const info=await p.evaluate(()=>{const h=document.documentElement.innerHTML.toLowerCase();
  const frames=[...document.querySelectorAll('iframe')].map(f=>f.src||'');
  const forms=document.querySelectorAll('form');const inputs=[...document.querySelectorAll('input,textarea,select')].filter(e=>!['hidden','submit','button'].includes(e.type));
  const req=inputs.filter(e=>e.required||e.getAttribute('aria-required')==='true'||/必須/.test((e.closest('tr,dl,p,div,label')||{}).innerText||'')).map(e=>{const l=(e.closest('tr,dl,p,label,div')||{}).innerText||e.name||'';return l.replace(/\s+/g,' ').slice(0,30)});
  return {recaptcha_v2:/g-recaptcha"|recaptcha\/api2\/anchor|class="g-recaptcha/.test(h)||frames.some(s=>/recaptcha\/api2\/anchor|hcaptcha|turnstile/.test(s)),
   recaptcha_v3:/recaptcha\/api\.js\?render=|grecaptcha\.execute/.test(h),hcaptcha:/hcaptcha/.test(h),turnstile:/turnstile/.test(h),
   imgcap:/captcha|画像認証|表示されている文字/.test(h)&&!/recaptcha/.test(h),
   gform:frames.some(s=>/docs\.google\.com\/forms/.test(s))||/docs\.google\.com\/forms/.test(location.href),
   formcount:forms.length,inputs:inputs.length,
   addr:/住所/.test(req.join(' ')),tel:/電話|tel/i.test(req.join(' ')),
   yoyaku:/予約フォーム|ご予約フォーム|予約日|ご希望日/.test(document.body.innerText.slice(0,5000)),req:req.slice(0,8)}});
 r={...r,...info,ok:true};}catch(e){r.ok=false;r.err=String(e).slice(0,80)}await p.close();out.push(r);}
const q=[...all];await Promise.all(Array.from({length:8},async()=>{while(q.length){await one(q.shift())}}));
fs.writeFileSync('/tmp/out/res.json',JSON.stringify(out,null,1));await b.close();console.log('done',out.length)})();
