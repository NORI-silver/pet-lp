// node tests/facility-form.browser.mjs .  (Playwright + Chromium required)
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const req=createRequire(import.meta.url);
const {chromium:pw}=req('playwright');
const root=resolve(process.argv[2] || '.');
const b=await pw.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox'],headless:true});
try {
for(const [cat,uri,fid] of [['trainer','/dog-trainer/chiba/','T021'],['rojin','/rojin-home/','R166']]){
 for(const width of [360,412,1100]){
  const ctx=await b.newContext({viewport:{width,height:width===1100?850:720},locale:'ja-JP',isMobile:width<500,hasTouch:width<500}); const posts=[];
  await ctx.route('**/*',async r=>{
   const req=r.request(), u=new URL(req.url()), p=u.pathname;
   if(req.method()==='POST' && u.hostname==='script.google.com'){posts.push(new URLSearchParams(req.postData()));return r.fulfill({json:{ok:true},headers:{'access-control-allow-origin':'*'}});}
   if(req.method()!=='GET'||u.hostname!=='pet-form.invalid')return r.abort();
   if(p==='/ext-ids.json')return r.fulfill({json:{on:true,ids:{[cat]:[fid]}}});
   const file=join(root,p.endsWith('/')?p+'index.html':p);
   if(['document','script','stylesheet'].includes(req.resourceType())&&existsSync(file))return r.fulfill({path:file});
   return r.abort();
  });
  const page=await ctx.newPage();
  await page.goto('https://pet-form.invalid'+uri);
  const open=page.locator('[data-fid="'+fid+'"] .fac-ask').first();
  await open.click({timeout:9000,force:true});
  const d=page.locator('dialog[open]'), body=d.locator('.fac-scroll');
  await d.getByRole('button',{name:'閉じる',exact:true}).waitFor();
  assert.equal(await body.evaluate(el=>el.scrollTop),0);
  const bounds=async()=>{const vp=page.viewportSize();for(const seek of ['.fac-top-close','.fac-bottom button']){const a=await d.locator(seek).boundingBox();assert(a&&a.y>=0&&a.y+a.height<=vp.height+1,JSON.stringify([seek,a,vp]));}assert.equal(await body.evaluate(x=>x.scrollWidth>x.clientWidth),false)};
  await bounds();
  assert.equal(await d.getByLabel('犬種',{exact:true}).count(),1);
  assert.equal(await d.getByLabel('年齢',{exact:true}).count(),1);
  await d.getByLabel('犬種',{exact:true}).fill('大型犬');
  await d.getByLabel('年齢',{exact:true}).fill('8歳');
  await d.getByLabel('体重（kg）',{exact:true}).fill(width===360?'50':'50kg');
  if(cat==='rojin'){
    await d.getByLabel('希望の預け方').selectOption('見学したい');
    await d.getByLabel('見学希望日').fill('土曜の午前');
    assert.equal(await d.getByLabel('いつごろから').count(),0);
  } else await d.getByLabel('希望の曜日・時間').fill('土日・祝日');
  await bounds();
  const send=d.locator('.fac-bottom button');
  await send.click();assert.equal(posts.length,0);assert.equal(await page.evaluate(()=>document.activeElement.id),'fac-contact-name');
  await d.getByLabel('お名前（必須）').fill('テスト表示');
  await d.getByLabel('メールアドレス（必須）').fill('test@example.invalid');
  await send.click();assert.equal(posts.length,0);assert.equal(await page.evaluate(()=>document.activeElement.id),'facAg');
  await d.locator('#facAg').check();
  await bounds();
  await send.click();
  await d.getByRole('status').filter({hasText:'お送りしました'}).waitFor();
  assert.equal(posts.length,1);assert.equal(posts[0].get('kind'),'ext_ask');assert.equal(posts[0].get('fid'),fid);
  const fv=Object.fromEntries(JSON.parse(posts[0].get('fields')));
  assert.match(fv.dog,/^大型犬・8歳・50 ?kg$/);assert.equal(fv.when,cat==='rojin'?'土曜の午前':'土日・祝日');
  if(cat==='rojin')assert.match(posts[0].get('text'),/見学希望日：土曜の午前/);
  await d.getByRole('button',{name:'閉じる',exact:true}).click();assert.equal(await d.count(),0);
  await open.click({force:true});assert.equal(await body.evaluate(el=>el.scrollTop),0);
  console.log('PASS',cat,width); await ctx.close();
 }
}
} finally { await b.close(); }
