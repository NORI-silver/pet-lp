const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const out=[];
for(const u of ['/pet-sitter/tokyo/','/dog-trainer/tokyo/','/sougi/tokyo/','/trimming/tokyo/','/pet-detective/','/pet-sitter/','/sougi/kanagawa/','/pet-sitter/osaka/']){
 const p=await b.newPage({viewport:{width:390,height:800}});const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,100)));
 await p.goto('https://pet.shiokonbu.com'+u,{waitUntil:'networkidle'}).catch(e=>errs.push('nav'));await p.waitForTimeout(1500);
 const r=await p.evaluate(()=>({cards:document.querySelectorAll('.emg-item[data-cat], .pd-card[data-cat]').length,ask:document.querySelectorAll('.fac-ask').length,vis:[...document.querySelectorAll('.fac-ask')].filter(e=>e.offsetParent).length}));
 out.push([u,r,errs]);console.log(u,JSON.stringify(r),errs.join('|'));await p.close()}
require('fs').writeFileSync('/tmp/out/res.json',JSON.stringify(out));await b.close()})();
