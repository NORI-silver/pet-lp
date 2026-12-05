// 施設もタクシーと同じ形（Nori 2026-11-29 決定カード）：問い合わせでは施設にお名前・メールを伝えず、施設の返事 → 飼い主さまが申し込んだ時点で確定して伝える
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sheets={};
function sheet(name,head){ if(!sheets[name]) sheets[name]={rows:[head]}; const S=sheets[name];
  return {getLastRow:()=>S.rows.length,getLastColumn:()=>S.rows[0].length,appendRow:r=>S.rows.push(r),
    getRange:(r,c,nr,nc)=>({getValues:()=>S.rows.slice(r-1,r-1+(nr||1)).map(x=>x.slice(c-1,c-1+(nc||1))),setValue:v=>{S.rows[r-1][c-1]=v;}})};}
const mails=[];
const ctx=vm.createContext({Date,JSON,Math,Number,String,Object,Array,isFinite,isNaN,RegExp,
  PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'secret'})},
  Utilities:{computeHmacSha256Signature:(s,k)=>[...crypto.createHmac('sha256',k).update(s).digest()],base64EncodeWebSafe:(b)=>Buffer.from(b).toString('base64').replace(/\+/g,'-').replace(/\//g,'_'),formatDate:()=> '1129101010'},
  SpreadsheetApp:{getActive:()=>({})},MailApp:{sendEmail:m=>mails.push(m)},
  HtmlService:{createHtmlOutput:h=>({setTitle(){return this;},addMetaTag(){return this;},h})}});
vm.runInContext(fs.readFileSync('booking/Code.gs','utf8'),ctx);
ctx.ensureSheet_=(ss,name,head)=>sheet(name,head);
ctx.adminEmail_=()=> 'admin@example.com'; ctx.notifyAdmin_=()=>{};
sheet('施設の提携先',['分野','ID','名前','メール','受付中','メモ']).appendRow(['sougi','S1','テスト霊園','fac@example.com','○','']);
const text='テスト霊園 御中\n\nペットの火葬について教えてください。\n\n・動物の種類：犬\n・体重：8kg\n\n（pet.shiokonbu.com で見て、問い合わせました）';
assert.equal(ctx.facAsk_({cat:'sougi',fid:'NO',name:'山田',email:'o@example.com',text}).ok,false);  // 提携していない施設には送らない
const r=ctx.facAsk_({cat:'sougi',fid:'S1',name:'山田',email:'o@example.com',text});
assert.ok(r.ok);
const toFac=mails.find(m=>m.to==='fac@example.com');
assert.ok(toFac && !/山田|o@example\.com/.test(toFac.body) && !toFac.replyTo);        // 施設へはお名前・メールを伏せる・直接返信させない
assert.ok(/a=freply/.test(toFac.body) && /体重：8kg/.test(toFac.body));
const k=ctx.sign_(r.id+':freply');
assert.ok(/リンクが正しくありません/.test(ctx.facReplyPage_({id:r.id,k:'x'}).h));
const F={f_plan:'個別火葬（立ち会い）',f_price:'28000',f_pick:'料金に含みます',f_date:'2026-12-01',f_time:'14:00',f_bone:'お返しします',f_inc_0:'1'};
assert.ok(/次を入れてください/.test(ctx.facReplyPage_({id:r.id,k,go:'1',ok:'yes',f_plan:'合同火葬'}).h));   // 足りない項目を知らせる
assert.ok(/電話番号/.test(ctx.facReplyPage_(Object.assign({id:r.id,k,go:'1',ok:'yes',msg:'090-1234-5678 まで'},F)).h)); // 連絡先は書かせない
assert.ok(/f_inc_0/.test(ctx.facReplyPage_({id:r.id,k}).h) && /えらんでください/.test(ctx.facReplyPage_({id:r.id,k}).h)); // 選ぶ形
assert.ok(/まだ申し込めません/.test(ctx.facChoosePage_({id:r.id,k:ctx.sign_(r.id+':fchoose')}).h));
mails.length=0;
ctx.facReplyPage_(Object.assign({id:r.id,k,go:'1',ok:'yes'},F));
const toOwn=mails.find(m=>m.to==='o@example.com');
assert.ok(toOwn && /a=fchoose/.test(toOwn.body) && /28,000円/.test(toOwn.body) && /12月1日（火）/.test(toOwn.body) && /骨つぼ/.test(toOwn.body));
mails.length=0;
const kc=ctx.sign_(r.id+':fchoose');
assert.ok(/申し込みますか/.test(ctx.facChoosePage_({id:r.id,k:kc}).h) && !mails.length);            // 開いただけでは確定しない
assert.ok(/確定しました/.test(ctx.facChoosePage_({id:r.id,k:kc,go:'1'}).h));
const conf=mails.find(m=>m.to==='fac@example.com');
assert.ok(conf && /山田/.test(conf.body) && /o@example\.com/.test(conf.body));                    // 確定してはじめて連絡先を伝える
assert.ok(/確定しています/.test(ctx.facChoosePage_({id:r.id,k:kc,go:'1'}).h));
console.log('PASS: facility requests go through the site; contact is shared only after the owner applies');
