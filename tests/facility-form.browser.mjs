// node tests/facility-form.browser.mjs .  (Playwright + Chromium required)
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const req=createRequire(import.meta.url);
const {chromium:pw}=req('playwright');
const root=resolve(process.argv[2] || '.');
const b=await pw.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox'],headless:true});
const cases = [
 ['trainer','/dog-trainer/chiba/','T021',['worry','style'],'style','オンライン','公園で個別に相談',['dog','worry','style','city','when','memo']],
 ['rojin','/rojin-home/','R166',['stay','when','state'],'stay','見学したい','週末だけ預かりの相談',['dog','state','stay','when','city','memo']],
 ['trim','/trimming/','G003',['menu','dog','when'],'menu','シャンプー','シャンプーと足先だけ整えたい',['dog','menu','when','memo']],
 ['sitter','/pet-sitter/','S320',['days','animal','city','care'],'care','ごはん','朝のごはんとトイレ',['animal','days','times','care','city','meet','memo']],
 ['hotel','/pet-hotel/','PH110',['days','animal','memo'],'days','今週末','金曜18時から土曜の午後まで',['animal','days','memo']],
 ['detective','/pet-detective/','PDbcfce1',['date','city','animal'],'animal','猫','茶トラのオス・5歳',['animal','feature','city','date','state','memo']],
];
// Exercise the examples before contact and the stubbed submit path.
const stepHelp = {
 trainer: [/困っていること.*相談したい/, {worry:'相談したい'}],
 rojin: [/相談したいこと.*未定/, {stay:'未定'}],
 trim: [/メニュー.*犬種・体重.*不明/, {menu:'相談したい',dog:'犬種・体重不明'}],
 sitter: [/希望日.*ペットの種類/, {days:'明日から',animal:'猫2匹'}],
 hotel: [/預ける日.*ペットの情報.*体重.*不明/, {days:'1月5日〜6日',animal:'犬・体重不明'}],
 detective: [/いなくなった日時.*ペットの情報.*不明/, {date:'不明',animal:'猫・年齢不明'}],
};
try {
 for(const [cat,uri,fid,first,key,preset,custom,keys] of cases){
  for(const width of [360,412,1100]){
   const ctx=await b.newContext({viewport:{width,height:width===1100?850:720},locale:'ja-JP',isMobile:width<500,hasTouch:width<500});
   const posts=[];let moduleLoads=0;
   // 受付だけの応答と施設への送信済み応答を、別々のケースで検証する。
   const sent = cat !== 'hotel';
   await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url()),p=u.pathname;
    if(req.method()==='POST'&&u.hostname==='script.google.com'){ posts.push(new URLSearchParams(req.postData()));return r.fulfill({json:sent ? {ok:true,status:'sent'} : {ok:true},headers:{'access-control-allow-origin':'*'}}); }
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
   await open.waitFor({timeout:9000});
   assert.equal(moduleLoads,0);
   await open.click({force:true});
   const d=page.locator('dialog[open]'),body=d.locator('.fac-scroll'),next=d.getByRole('button',{name:'次へ：連絡先'});
   const close=d.getByRole('button',{name:'閉じる',exact:true});
   const send=d.getByRole('button',{name:'同意して問い合わせる（無料）',exact:true});
   const names=()=>d.locator('.fac-main-fields > [data-question]').evaluateAll(es=>es.map(e=>e.dataset.question));
   const box=k=>d.locator('#fac_'+k);
   const chapter=k=>d.locator('[data-question="'+k+'"]');
   const pick=(k,v)=>chapter(k).locator('button[data-choice='+JSON.stringify(v)+']');
   const bounds=async button=>{
    const vp=page.viewportSize();
    for(const target of [close,button]){
     const a=await target.boundingBox();assert(a&&a.y>=0&&a.y+a.height<=vp.height+1,JSON.stringify([a,vp]));
    }
    assert.equal(await body.evaluate(x=>x.scrollWidth>x.clientWidth),false);
   };
   await next.waitFor();
   assert.equal(moduleLoads,1);assert.equal(await body.evaluate(el=>el.scrollTop),0);
   assert.deepEqual(await names(),first);assert.equal(await send.count(),0);
   assert.equal(await d.locator('#fac-contact-name').isVisible(),false);
   await bounds(next);
   if(process.env.PET_SHOTS&&width===360)await page.screenshot({path:join(process.env.PET_SHOTS,cat+'.png')});
   const [help, answers]=stepHelp[cat], required=Object.entries(answers);
   const contact=d.getByRole('heading',{name:'連絡先と送信'});
   assert.match(await d.locator('.fac-step-help:visible').textContent(),help);
   assert.equal(await d.locator('.fac-main-fields label span').filter({hasText:'（必須）'}).count(),required.length);
   await next.click();assert.equal(await contact.isVisible(),false);
   assert.equal(await d.locator('.fac-err').count(),required.length);
   for(const [i,[field,value]] of required.entries()){
    await box(field).fill(value);await next.click();
    assert.equal(await contact.isVisible(),i===required.length-1);
   }
   assert.equal(posts.length,0);
   await d.getByRole('button',{name:'戻る',exact:true}).click();
   for(const [field] of required)await box(field).fill('');

   const chosen=pick(key,preset);
   if(width===1100){ await chosen.focus();await page.keyboard.press('Space'); } else await chosen.tap();
   assert.equal(await box(key).inputValue(),preset);assert.equal(await chosen.getAttribute('aria-pressed'),'true');
   if(cat==='trainer'){
    const visit=pick('style','家に来てほしい（出張）');
    await visit.click();assert.deepEqual(await names(),['worry','style','city']);
    assert.equal(await visit.evaluate(el=>document.activeElement===el),true);
    await box('city').fill('佐倉市');
   }
   if(cat==='rojin'){
    assert.deepEqual(await names(),['stay','when']);
    assert.equal(await d.getByRole('textbox',{name:'見学希望日',exact:true}).isVisible(),true);
    await pick('when','土日の午前').click();assert.equal(await box('when').inputValue(),'土日の午前');
   }
   if(cat==='sitter'){
    await pick('care','投薬').click();assert.equal(await box('care').inputValue(),'ごはん、投薬');
    await pick('care',preset).click();assert.equal(await box('care').inputValue(),'投薬');
   }
   await box(key).fill(custom);
   assert.equal(await box(key).evaluate(el=>document.activeElement===el),true);
   if(cat==='rojin'){
    assert.deepEqual(await names(),first);assert.equal(await d.getByRole('textbox',{name:'いつごろから',exact:true}).isVisible(),true);
    assert.equal(await box('when').inputValue(),'');
    await pick('stay','見学したい').click();
    assert.equal(await box('when').inputValue(),'土日の午前');
    await box(key).fill(custom);
    await pick('state','歩行に介助が必要').click();await pick('state','排泄に介助が必要').click();
    assert.equal(await box('state').inputValue(),'歩行に介助が必要、排泄に介助が必要');
    await box('when').fill('土曜の午前');
   }
   if(cat==='trainer')assert.deepEqual(await names(),first);
   const more={trainer:{worry:'しつけ'},trim:{dog:'トイプードル・4kg'},sitter:{days:'来週末',animal:'犬'},hotel:{animal:'犬・5kg'},detective:{date:'昨日の夕方'}}[cat]||{};
   for(const [k,v] of Object.entries(more))await box(k).fill(v);  // 必須欄（事業者が答えるのに要る欄）
   assert.equal(posts.length,0);
   await next.click();await bounds(send);
   assert.equal(await next.count(),0);assert.equal(await d.getByRole('heading',{name:'連絡先と送信'}).isVisible(),true);
   const back=d.getByRole('button',{name:'戻る',exact:true});
   await back.click();assert.equal(await box(key).inputValue(),custom);
   await next.click();
   await d.getByText('施設に送る内容を確認',{exact:true}).click();
   assert((await d.locator('.fac-review-list').innerText()).includes(custom));
   if(cat==='rojin'||cat==='trainer'){
    await d.getByText('ペットの詳細・補足を入力（任意）',{exact:true}).click();
    const breed=box('breed');
    await d.getByRole('button',{name:'犬種 候補 ▾',exact:true}).click();
    await pick('dog','セントバーナード').click();
    assert.equal(await breed.inputValue(),'セントバーナード');
    await breed.fill('大型犬');await box('age').fill('8歳');await box('weight').fill(width===360?'50':'50kg');
   }
   await send.click();assert.equal(posts.length,0);assert.equal(await page.evaluate(()=>document.activeElement.id),'fac-contact-name');
   await d.getByLabel('お名前（必須）').fill('テスト表示');await d.getByLabel('メールアドレス（必須）').fill('test@example.invalid');
   await bounds(send);await send.click();
   const thanks=d.locator('.fac-thx');
   await thanks.waitFor();
   const message=await thanks.innerText();
   assert.match(message, /まだ予約は確定していません/);
   if (sent) {
    assert.match(message, /お送りしました/);
   } else {
    assert.match(message, /施設への送信を確かめたら/);
    assert.doesNotMatch(message, /お送りしました/);
   }
   assert.equal(posts.length,1);assert.equal(posts[0].get('kind'),'ext_ask');assert.equal(posts[0].get('fid'),fid);
   const fv=Object.fromEntries(JSON.parse(posts[0].get('fields')));
   assert.deepEqual(Object.keys(fv),keys);assert.equal(fv[key],custom);assert(posts[0].get('text').includes(custom));
   if(cat==='rojin'||cat==='trainer')assert.match(fv.dog,/^大型犬・8歳・50 ?kg$/);
   if(cat==='trainer')assert.equal(fv.city,'佐倉市');
   if(cat==='rojin')assert.match(posts[0].get('text'),/いつごろから：土曜の午前/);
   await close.click();assert.equal(await d.count(),0);
   await open.click({force:true});await next.waitFor();assert.equal(await body.evaluate(el=>el.scrollTop),0);
   assert.equal(await box(key).inputValue(),custom);assert.equal(posts.length,1);
   console.log('PASS',cat,width);await ctx.close();
  }
 }
} finally { await b.close(); }
