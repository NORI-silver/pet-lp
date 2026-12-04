const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const out=[];
for(const [u,pl] of [['/sougi/',[{p:'千葉県',c:'柏市'}]],['/sougi/',null],['/pet-sitter/',[{p:'東京都'}]],['/pet-sitter/',null],['/dog-trainer/',[{p:'神奈川県'}]],['/dog-trainer/tokyo/',null],['/trimming/',[{p:'大阪府'}]],['/trimming/',null],['/pet-detective/',null],['/sougi/hokkaido/',null]]){
 const ctx=await b.newContext({viewport:{width:390,height:800},deviceScaleFactor:2});const p=await ctx.newPage();
 if(pl) await p.addInitScript(v=>{localStorage.setItem('petPlaces',v)},JSON.stringify(pl));
 const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,100)));
 await p.goto('https://pet.shiokonbu.com'+u+'?v='+Date.now(),{waitUntil:'networkidle'}).catch(()=>errs.push('nav'));await p.waitForTimeout(3000);
 const r=await p.evaluate(()=>{const v=[...document.querySelectorAll('.emg-item[data-cat], .pd-card[data-cat]')].filter(e=>e.offsetParent);return {vis:v.length,ask:v.filter(e=>e.querySelector('.fac-ask')).length}});
 if(pl&&pl[0].c==='柏市'){const el=await p.$('[data-name="柏インターペット霊園"]');r.kashiwa=!!(el&&await el.$('.fac-ask'));if(el){await el.scrollIntoViewIfNeeded();await p.waitForTimeout(500);await p.screenshot({path:'/tmp/out/kashiwa.png'});}}
 out.push([u,pl,r,errs]);console.log(u,JSON.stringify(pl),JSON.stringify(r),errs.join('|'));await ctx.close()}
require('fs').writeFileSync('/tmp/out/res.json',JSON.stringify(out));await b.close()})();
