// node tests/facility-form.browser.mjs .  (Playwright + Chromium required)
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const req=createRequire(import.meta.url);
const {chromium:pw}=req('playwright');
const root=resolve(process.argv[2] || '.');
const b=await pw.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox'],headless:true});
try {
const cases = [
 ['trainer','/dog-trainer/chiba/','T021','style','希望の形','オンライン','公園で個別に相談'],
 ['rojin','/rojin-home/','R166','stay','希望の預け方','見学したい','週末だけ預かりの相談'],
 ['trim','/trimming/','G003','menu','希望のメニュー','シャンプー','シャンプーと足先だけ整えたい'],
 ['sitter','/pet-sitter/','S320','times','1日の訪問','1日2回','朝1回、最終日だけ2回'],
 ['hotel','/pet-hotel/','PH110','days','預けたい日','1泊2日','金曜18時から土曜の午後まで'],
 ['detective','/pet-detective/','PDbcfce1','state','そのときの様子','玄関から外に出た','玄関を出て北側の公園に向かった'],
];
for(const [cat,uri,fid,key,label,preset,custom] of cases){
 for(const width of [360,412,1100]){
  const ctx=await b.newContext({viewport:{width,height:width===1100?850:720},locale:'ja-JP',isMobile:width<500,hasTouch:width<500}); const posts=[]; let moduleLoads=0;
  await ctx.route('**/*',async r=>{
   const req=r.request(), u=new URL(req.url()), p=u.pathname;
   if(req.method()==='POST' && u.hostname==='script.google.com'){posts.push(new URLSearchParams(req.postData()));return r.fulfill({json:{ok:true},headers:{'access-control-allow-origin':'*'}});}
   if(req.method()!=='GET'||u.hostname!=='pet-form.invalid')return r.abort();
   if(p==='/facility-form.js')moduleLoads++;
   if(p==='/ext-ids.json')return r.fulfill({json:{on:true,ids:{[cat]:[fid]}}});
   const file=join(root,p.endsWith('/')?p+'index.html':p);
   if(['document','script','stylesheet'].includes(req.resourceType())&&existsSync(file))return r.fulfill({path:file});
   return r.abort();
  });
  const page=await ctx.newPage();
  await page.goto('https://pet-form.invalid'+uri);
  const open=page.locator('[data-fid="'+fid+'"] .fac-ask').first();
  await open.waitFor({timeout:9000}); assert.equal(moduleLoads,0);
  await open.click({timeout:9000,force:true});
  const d=page.locator('dialog[open]'), body=d.locator('.fac-scroll');
  await d.getByRole('button',{name:'閉じる',exact:true}).waitFor();
  assert.equal(moduleLoads,1);
  assert.equal(await body.evaluate(el=>el.scrollTop),0);
  const bounds=async()=>{const vp=page.viewportSize();for(const seek of ['.fac-top-close','.fac-bottom button']){const a=await d.locator(seek).boundingBox();assert(a&&a.y>=0&&a.y+a.height<=vp.height+1,JSON.stringify([seek,a,vp]));}assert.equal(await body.evaluate(x=>x.scrollWidth>x.clientWidth),false)};
  await bounds();
  const pick = (label) => d.getByRole('button',{name:label+' 候補 ▾',exact:true});
  const field = (label) => d.getByRole('textbox',{name:label,exact:true});
  if(cat==='trainer'||cat==='rojin'){
    await pick('犬種').click(); await d.getByRole('button',{name:'セントバーナード',exact:true}).click();
    assert.equal(await field('犬種').inputValue(),'セントバーナード');
    await field('犬種').fill('大型犬');
    await pick('年齢').click(); await d.getByRole('button',{name:'8歳',exact:true}).click();
    assert.equal(await field('年齢').inputValue(),'8歳');
    await pick('体重（kg）').click(); await d.getByRole('button',{name:'50',exact:true}).click();
    if(width>360)await field('体重（kg）').fill('50kg');
  }
  const toggle=pick(label);
  if(width===1100){
    await toggle.focus(); await page.keyboard.press('Space');
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    await page.keyboard.press('Tab');
    assert.equal(await d.locator('.fac-choice-list button:focus').count(),1);
    await page.keyboard.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    assert.equal(await d.count(),1);
  }
  await toggle.click(); assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await d.getByRole('button',{name:preset,exact:true}).click();
  assert.equal(await field(label).inputValue(),preset);
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  if(cat==='rojin'){
    assert.equal(await field('見学希望日').count(),1);
    await pick('見学希望日').click();
    await d.getByRole('button',{name:'土日の午前',exact:true}).click();
    assert.equal(await field('見学希望日').inputValue(),'土日の午前');
  }
  await field(label).fill(custom);
  if(cat==='rojin'){
    assert.equal(await field('見学希望日').count(),0);
    await field('いつごろから').fill('土曜の午前');
  }
  if(cat==='trainer')await field('希望の曜日・時間').fill('土日・祝日');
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
  assert.equal(fv[key],custom);assert(posts[0].get('text').includes(custom));
  if(cat==='rojin'||cat==='trainer'){
    assert.match(fv.dog,/^大型犬・8歳・50 ?kg$/);assert.equal(fv.when,cat==='rojin'?'土曜の午前':'土日・祝日');
  }
  if(cat==='rojin')assert.match(posts[0].get('text'),/いつごろから：土曜の午前/);
  await d.getByRole('button',{name:'閉じる',exact:true}).click();assert.equal(await d.count(),0);
  await open.click({force:true});assert.equal(await body.evaluate(el=>el.scrollTop),0);
  assert.equal(await field(label).inputValue(),custom);
  console.log('PASS',cat,width); await ctx.close();
 }
}
} finally { await b.close(); }
