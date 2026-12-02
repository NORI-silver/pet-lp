// 飼い主として申し込んでみる（名前「テスト 森」＝テスト扱い：会社には届かず運営者に届く）。Nori 2026-12-03「ユーザとして一度申し込みしてみて」
const {chromium}=require('playwright');const fs=require('fs');const O='/tmp/out';fs.mkdirSync(O,{recursive:true});
const log=[];const L=s=>{log.push(s);console.log(s)};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'ja-JP',timezoneId:'Asia/Tokyo'});
const p=await ctx.newPage();let n=0;const shot=async t=>{await p.screenshot({path:`${O}/${String(++n).padStart(2,'0')}-${t}.png`,fullPage:false});};
p.on('response',async r=>{if(/script\.google/.test(r.url())&&r.request().method()==='POST'){try{L('POST '+r.status()+' '+(await r.text()).slice(0,300))}catch(e){}}});
try{
await p.goto('https://pet.shiokonbu.com/?staff=1',{waitUntil:'domcontentloaded'});await p.waitForTimeout(1500);
await p.goto('https://pet.shiokonbu.com/chiba/#form',{waitUntil:'domcontentloaded'});await p.waitForTimeout(3000);await shot('form');
await p.fill('#pickup','千葉県千葉市中央区中央');await p.waitForTimeout(1500);await p.keyboard.press('Escape');
await p.fill('#dropoff','千葉県千葉市稲毛区稲毛東');await p.waitForTimeout(1500);await p.keyboard.press('Escape');
await p.evaluate(()=>{const s=document.getElementById('pref');s.value='千葉県';s.dispatchEvent(new Event('change',{bubbles:true}));});
const d=new Date(Date.now()+9*3600e3+864e5);const ds=d.toISOString().slice(0,10);
await p.evaluate(ds=>{const e=document.getElementById('date');e.value=ds;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));},ds);
await p.selectOption('#hour','10');await p.selectOption('#minute','00');await shot('filled');
await p.click('#seeBtn');await p.waitForTimeout(20000);await shot('cards');
const names=await p.$$eval('[data-ext-id]',a=>a.map(x=>((x.querySelector('h3,h4,.co-name,strong')||{}).textContent||'')+' '+x.getAttribute('data-ext-id')));L('names '+JSON.stringify(names));
if(!names.length){L('問い合わせボタンのある会社なし');}
else{
 const a=p.locator('[data-ext-id]').first();await a.scrollIntoViewIfNeeded();
 await a.locator('button:has-text("この会社に問い合わせる")').click();await p.waitForTimeout(800);
 const box=a.locator('.ext-box');
 // いまの本番は入力のたびに箱が閉じる（PR #1086 で直す）ので、イベントを出さずに値を入れる
 await box.evaluate(b=>{const i=b.querySelectorAll('input');i[0].value='テスト 森';i[1].value='mori.test@example.com';b.querySelector('input[type=checkbox]').checked=true;});
 await box.scrollIntoViewIfNeeded();await shot('ext-form');
 await box.locator('button:has-text("空き状況を問い合わせる")').click();await p.waitForTimeout(12000);
 L('msg '+await box.locator('p.partner-later-note').last().textContent());await box.scrollIntoViewIfNeeded();await shot('sent');
}
}catch(e){L('ERR '+e);await shot('error');}
fs.writeFileSync(O+'/log.txt',log.join('\n'));await b.close();})();
