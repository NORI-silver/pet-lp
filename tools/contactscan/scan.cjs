// メールもフォームも見つからなかったタクシー会社の公式サイトを、もう一度だけ開いて問い合わせのフォームをさがす（送信はしない。メールアドレスは公開リポジトリに残さないので、見つかったかどうかだけ）。2026-12-03 Nori「まだ申し込みできないけどなんで？」
const {chromium}=require('playwright');const fs=require('fs');
const list=JSON.parse(fs.readFileSync('tools/contactscan/list.json'));
const RE=/問い合わせ|問合せ|お問合|contact|inquiry|form|フォーム|予約|reserve|reservation|ご依頼|申し込み|申込/i;
(async()=>{const b=await chromium.launch();const out=[];
async function look(p,url){await p.goto(url,{timeout:25000,waitUntil:'domcontentloaded'});await p.waitForTimeout(2500);
 return p.evaluate((src)=>{const RE=new RegExp(src,'i');const h=document.documentElement.innerHTML.toLowerCase();
  const frames=[...document.querySelectorAll('iframe')].map(f=>f.src||'');
  const inputs=[...document.querySelectorAll('input,textarea,select')].filter(e=>!['hidden','submit','button','search'].includes(e.type));
  const ta=document.querySelectorAll('textarea').length;
  const links=[...document.querySelectorAll('a[href]')].filter(a=>RE.test((a.innerText||'')+' '+a.getAttribute('href'))).map(a=>a.href).filter(u=>/^https?:/.test(u)&&!/line\.me|instagram|facebook|twitter|x\.com|tel:|mailto:/.test(u));
  return {form:(ta>0&&inputs.length>=3)||inputs.length>=5,gform:frames.concat([location.href]).some(s=>/docs\.google\.com\/forms|forms\.gle/.test(s)),
   frameForm:frames.filter(s=>/form|contact|inquiry/i.test(s)).slice(0,2),
   mail:/mailto:|[\w.+-]+@[\w-]+\.[\w.]+/.test(document.body.innerText+[...document.querySelectorAll('a[href^="mailto:"]')].length),
   captcha:/g-recaptcha"|class="g-recaptcha|hcaptcha|turnstile|画像認証/.test(h)||frames.some(s=>/recaptcha\/api2\/anchor|hcaptcha|turnstile/.test(s)),
   line:/line\.me/.test(h),links:[...new Set(links)].slice(0,8)}},RE.source)}
for(const x of list){const p=await b.newPage();const r={id:x.id,name:x.name,url:x.url,pages:[]};
 try{const top=await look(p,x.url);r.pages.push({u:x.url,...top,links:undefined});r.line=top.line;
  const host=new URL(x.url).host;
  for(const u of top.links.filter(u=>{try{return new URL(u).host===host||/google\.com\/forms|forms\.gle/.test(u)}catch(e){return false}}).slice(0,5)){
   try{const s=await look(p,u);r.pages.push({u,...s,links:undefined})}catch(e){r.pages.push({u,err:String(e).slice(0,60)})}}
  r.ok=true}catch(e){r.ok=false;r.err=String(e).slice(0,80)}
 const f=r.pages.find(q=>q.form||q.gform||(q.frameForm&&q.frameForm.length));r.form=f?(f.frameForm&&f.frameForm[0]&&!f.form?f.frameForm[0]:f.u):'';
 r.captcha=!!(f&&f.captcha);r.mail=r.pages.some(q=>q.mail);await p.close();out.push(r);console.log(r.id,r.ok,r.form,r.mail?'mail':'',r.captcha?'captcha':'')}
fs.writeFileSync('/tmp/out/res.json',JSON.stringify(out,null,1));await b.close()})();
