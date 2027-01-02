const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = process.env.EXT_TEST_SOURCE === 'stdin' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(require('node:path').join(__dirname, '../booking/Code.gs'), 'utf8');
const NativeDate = Date;
let millis, quota, sends, rows, routes, failsProvider, adminEvents;
const address = 'operator@example.test', owner = 'owner@example.test', provider = 'provider@example.test';
const c = { Date: class extends Date { constructor(...a) { super(...(a.length ? a : [millis])); } static now() { return millis; } },
  PropertiesService: {getScriptProperties: () => ({getProperty: () => 'fixture-secret'})},
  Utilities: {computeHmacSha256Signature: (msg,key) => require('node:crypto').createHmac('sha256',key).update(msg).digest(),
    base64EncodeWebSafe: bytes => Buffer.from(bytes).toString('base64url'), getUuid: () => 'fake-uid-123', formatDate: (d, tz, fmt) => {
    assert.equal(tz, 'Asia/Tokyo'); const f = new NativeDate(+d + 9 * 3600e3).toISOString();
    const [y,m,day,h,min,sec] = f.match(/\d+/g);
    if (fmt === 'yyyyMMdd') return y+m+day;
    if (fmt === 'MMddHHmmss') return m+day+h+min+sec;
    if (fmt === 'H') return '' + Number(h);
    if (fmt === 'M月d日 H:mm') return Number(m)+'月'+Number(day)+'日 '+Number(h)+':'+min;
    if (fmt === 'yyyy-MM-dd') return y+'-'+m+'-'+day;
    if (fmt === "yyyy-MM-dd'T'10:00:00+09:00") return y+'-'+m+'-'+day+'T10:00:00+09:00';
    throw Error(fmt);
  }},
  SpreadsheetApp: {flush() {}, getActive() {return {};}},
  LockService: {getScriptLock: () => ({waitLock(){}, releaseLock(){}})},
  MailApp: {
    sendEmail(e) { if (e.to === provider && failsProvider) throw Error('fake send error'); sends.push(e); },
    getRemainingDailyQuota() {return quota;}
  }
};
vm.createContext(c);
vm.runInContext(source, c, {filename: 'Code.gs'});
const req = {
  appendRow(values) { rows.push(Object.fromEntries(c.XREQ_COLS.map((h,i)=>[h,values[i]]))); rows.at(-1)._row = rows.length+1; },
  getLastRow() {return rows.length+1;},
  getRange(row,col) { return {setValue(v){ rows[row-2][c.XREQ_COLS[col-1]]=v; }}; }
};
const routeSheet = {};
Object.assign(c, {
  adminEmail_: () => address, notifyAdmin_: (...a) => adminEvents.push(a), json_: x=>x, log_: e => { throw Error(e); },
  extIsPartner_: () => false, linkBase_: () => 'https://example.test/',
  page_: (title,html) => ({title,html}), xlistSheet_ : () => routeSheet, xreqSheet_: () => req,
  xrows_: sh => sh === req ? {head:c.XREQ_COLS,rows:rows.map(r=>({...r}))} : {head:c.XLIST_COLS,rows:routes.map(r=>({...r}))}
});
const ok = (fid='PHtest') => ({'分野':'hotel','ID':fid,'名前':'試験施設','メール':provider,'受け取り':'受け取る'});
const form = () => ({...ok(), 'メール':'', 'フォーム':'https://provider.example.test/request'});
const ownerMail = () => sends.filter(m=>m.to===owner);
const providerMail = () => sends.filter(m=>m.to===provider);
function reset(nextRoutes) {
  millis = NativeDate.parse('2026-12-21T05:33:00Z'); quota=100; sends=[]; rows=[]; routes=nextRoutes; failsProvider=false; adminEvents=[]; c.EXT_LIVE=true; c.extIsPartner_=()=>false;
}
function post({fid='PHtest', days='12月21日 18時〜12月22日', cat='hotel', pickup_at='', name='飼い主'}={}) {
  return c.doPost({parameter:{kind:'ext_ask',cat,fid,fname:'試験施設',name,email:owner,fields:JSON.stringify([['days',days]]),page:'/pet-hotel/aichi/facility/anything/',pickup_at}});
}
function page(action, row, extras={}) {
  const q = {a:action,id:row['受付番号'],go:'1',...extras};
  if (action === 'xformsent' || action === 'xformdone' || action === 'xformng') {
    const pattern = new RegExp('a=' + action + '&id=' + q.id + '&r=([^&]+)&k=');
    const handoff = sends.map(e=>e.body.match(pattern)).find(Boolean);
    if (handoff) q.r = decodeURIComponent(handoff[1]);
  }
  q.k = c.sign_(q.id+':'+action+(action==='xans'?'&v='+q.v:q.r?'&r='+encodeURIComponent(q.r):''));
  return c.doGet({parameter:q});
}
function advance(minutes){ millis += minutes * 60e3; }
function checkNoReply() { assert.ok(!ownerMail().some(m=>/から、お返事がありません|からお返事がありません/.test(m.subject+'\n'+m.body))); }

reset([]);
let res=post(), r=rows[0];
assert.equal(res.status,'manual');
assert.equal(r['結果'],c.XREQ_ST.MANUAL);
assert.equal(r['送信日時'],'');
assert.equal(res.due,null);
assert.equal(ownerMail().length,1);
assert.match(ownerMail()[0].subject,/受け付けました/);
assert.match(ownerMail()[0].body,/https:\/\/pet\.shiokonbu\.com\/pet-hotel\/\s*$/m);
assert.doesNotMatch(ownerMail()[0].body,/facility\/anything|をお送りしました/);
assert.equal(providerMail().length,0);
assert.equal(sends.filter(m=>m.to===address).length,1);
assert.match(sends.find(m=>m.to===address).body,/xformsent/);
advance(125); c.extTick();
assert.equal(r['結果'],c.XREQ_ST.SKIP);
assert.match(ownerMail().at(-1).subject,/送信を確認できません/);
checkNoReply();

reset([form()]);
res=post(); r=rows[0]; advance(20);
assert.match(c.doGet({parameter:{a:'xformsent',id:r['受付番号'],k:'false',go:'1'}}).title,/正しくありません/);
assert.equal(r['送信日時'],'');
assert.match(c.doGet({parameter:{a:'xformsent',id:r['受付番号'],k:c.sign_(r['受付番号']+':xformsent'),go:'1'}}).title,/正しくありません/);
assert.match(page('xformsent', r,{go:''}).title,/送信を記録/);
assert.equal(r['送信日時'],'');
assert.match(page('xformsent', r).title,/記録しました/);
assert.equal(r['送信確認'],'manual');
assert.equal(+r['送信日時'],millis);
assert.match(page('xformsent', r).title,/変更していません/);
assert.equal(ownerMail().length,2);
advance(120); c.extTick(); c.extTick();
assert.equal(r['結果'],c.XREQ_ST.NONE);
assert.equal(ownerMail().filter(m=>/からお返事がありません/.test(m.subject)).length,1);

reset([]); post(); r=rows[0];
assert.match(page('xformsent',r,{go:''}).html,/送り先は未登録/);
assert.match(page('xformsent',r).title,/記録しました/);
assert.equal(r['送信確認'],'manual');

reset([{...ok(), '受け取り':'×'}]);
assert.equal(post().error,'no_route'); assert.equal(sends.length,0);
reset([{...form(), '受け取り':'×'}]);
assert.equal(post().error,'no_route'); assert.equal(sends.length,0);
for (const change of [x => x['受け取り']='止める', x => x['受け取り']='×', x => x['フォーム']='https://provider.example.test/changed']) {
  reset([form()]); post(); r=rows[0];
  assert.doesNotMatch(sends.find(m=>m.to===address).body,/https:\/\/provider\.example\.test\/request/);
  assert.match(page('xformsent',r,{go:''}).html,/provider\.example\.test\/request/);
  change(routes[0]);
  assert.doesNotMatch(page('xformsent',r,{go:''}).html,/provider\.example\.test/);
  assert.match(page('xformsent',r).title,/変更していません/);
  assert.equal(r['送信日時'],''); assert.equal(r['結果'],c.XREQ_ST.MANUAL);
  assert.equal(ownerMail().length,1);
}
for (const change of [() => advance(122), () => { c.extIsPartner_=()=>true; }, () => { rows[0]['テスト']='○'; }]) {
  reset([form()]); post(); r=rows[0];
  change();
  assert.match(page('xformng',r).title,/変更していません/);
  assert.equal(routes[0]['受け取り'],'受け取る');
  assert.equal(r['結果'],c.XREQ_ST.MANUAL);
}
reset([form()]); post(); r=rows[0]; page('xans',r,{v:'yes'}); page('xchoose',r);
routes[0]['受け取り']='止める';
assert.match(page('xformdone',r).title,/変更していません/);
assert.equal(r['結果'],c.XREQ_ST.CHOICE_PENDING);
assert.ok(!ownerMail().some(m=>/ご連絡先をお伝えしました/.test(m.subject)));

reset([ok()]);
res=post(); r=rows[0];
assert.equal(res.status,'sent'); assert.equal(r['送信確認'],'email'); assert.equal(providerMail().length,1);
assert.match(ownerMail()[0].subject,/お送りしました/);
assert.equal(+r['返事の期限'],millis+2*3600e3);
assert.equal(page('xans',r,{v:'yes'}).title,'お返事をお送りしました');
assert.match(page('xchoose',r).title,/お伝えしました/);
assert.equal(r['結果'],c.XREQ_ST.DONE);
assert.equal(r['連絡先送信確認'],'email');
assert.match(page('xchoose',r).html,/ご連絡先をお伝えしています/);
r['連絡先送信確認']='';
assert.match(page('xchoose',r).html,/この画面では確認できません/);
assert.equal(providerMail().length,2);
assert.match(ownerMail().at(-1).body,/予約の確定はまだ/);

reset([form()]); post(); r=rows[0];
page('xans',r,{v:'yes'});
assert.match(page('xchoose',r).title,/受け付けました/);
const manualCount=sends.filter(m=>m.to===address).length;
assert.match(page('xchoose',r).title,/受け付け済み/);
assert.equal(sends.filter(m=>m.to===address).length,manualCount);
assert.equal(r['結果'],c.XREQ_ST.CHOICE_PENDING);
assert.ok(!ownerMail().some(m=>/ご連絡先をお伝えしました/.test(m.subject)));
assert.match(page('xformdone',r).title,/記録しました/);
assert.equal(r['結果'],c.XREQ_ST.DONE);
assert.equal(r['連絡先送信確認'],'manual');
assert.match(ownerMail().at(-1).subject,/ご連絡先をお伝えしました/);

reset([ok()]); post(); r=rows[0]; page('xans',r,{v:'yes'}); failsProvider=true;
assert.match(page('xchoose',r).html,/送信は確認できていません/);
assert.equal(r['結果'],c.XREQ_ST.CHOICE_UNKNOWN);
assert.ok(!ownerMail().some(m=>/ご連絡先をお伝えしました/.test(m.subject)));
assert.match(ownerMail().at(-1).subject,/連絡先の送信を確認できません/);

reset([form()]); post(); r=rows[0]; page('xans',r,{v:'yes'}); page('xchoose',r);
assert.match(page('xformng',r).title,/変更していません/);
assert.match(page('xformfail',r,{go:''}).title,/送信未確認を記録/);
assert.match(page('xformfail',r).title,/記録しました/);
assert.equal(r['結果'],c.XREQ_ST.CHOICE_UNKNOWN);
assert.notEqual(routes[0]['受け取り'],'フォーム不可');
assert.match(ownerMail().at(-1).body,/最初のお問い合わせへのお返事は受け取っています/);
assert.match(page('xformfail',r).title,/変更していません/);

reset([ok()]);
failsProvider=true; res=post(); r=rows[0];
assert.equal(res.status,'unknown'); assert.equal(r['結果'],c.XREQ_ST.UNKNOWN);
advance(130); c.extTick(); checkNoReply();
assert.equal(r['送信日時'],'');
reset([ok()]); c.EXT_LIVE=false; res=post();
assert.equal(res.status,'preview'); assert.equal(providerMail().length,0); assert.equal(rows[0]['送信日時'],'');
assert.equal(sends.find(m=>m.to===address).subject.includes('まだ送っていません'), true);

reset([ok()]); quota=0; res=post(); assert.equal(res.status,'queued'); assert.equal(providerMail().length,0);
assert.equal(ownerMail().length,1);
quota=100; advance(20); c.extTick();
assert.equal(providerMail().length,1); assert.equal(rows[0]['送信確認'],'email');
assert.equal(ownerMail().length,2);

reset([ok()]); quota=0; post(); quota=100;
advance(125); c.extTick();
assert.equal(providerMail().length,0); assert.equal(rows[0]['結果'],c.XREQ_ST.SKIP); checkNoReply();

reset([ok()]); quota=0; post(); r=rows[0]; quota=100;
r['送信日時']=new c.Date(); r['結果']=c.XREQ_ST.WAIT; advance(125); c.extTick();
assert.equal(r['結果'],c.XREQ_ST.UNKNOWN); assert.equal(ownerMail().length,1); checkNoReply();

reset([{...ok(), '分野':'taxi','ID':'Dtest'}]);
res=post({cat:'taxi',fid:'Dtest',pickup_at:String(millis+6*3600e3)});
assert.equal(res.status,'sent'); assert.equal(rows[0]['送信確認'],'email');
assert.equal(+rows[0]['返事の期限'],millis+5*3600e3); // お迎えの1時間前まで待つ（2026-12-30）

for(const fid of ['PHccea927','PHce14fb8','PHcfc42e2','PHd1e7fdf7','PHta952280','PHt70cf5c2','PHt0efd859','PHt56123ee','PHt8ae2b58','PHC205','PHt59996aa','PHt5c5c0f2','PH-HT194','PHdef64e94','PH-ST0282','PH-ST0918','PHC040','PHC100','PHk9f7ffa','PHtc7dce6a','PHtf279a4f','PHt8ec1c3b','PH-HT031','PH-HT276','PHnk067','PHke6d40d','PHnk099','PHk8160b0','PHkbbf1db']) {
  reset([ok(fid)]); res=post({fid});
  assert.equal(res.error,'no_route'); assert.equal(rows.length,0); assert.equal(sends.length,0);
  res=post({fid:fid.toLowerCase()});
  assert.equal(res.error,'no_route'); assert.equal(rows.length,0);
}
reset([{...ok('PHcfc42e2'), '分野':'sitter'}]);
assert.equal(post({cat:'sitter',fid:'PHcfc42e2'}).status,'sent');
reset([{...ok('Scfc42e2'), '分野':'sitter'}]);
assert.equal(post({cat:'sitter',fid:'Scfc42e2'}).status,'sent');
reset([ok()]); res=post({days:'12月21日（月） 15:00〜'}); assert.equal(res.error,'too_late');
reset([ok()]); res=post({days:'今日15時'}); assert.equal(res.error,'too_late'); assert.equal(rows.length,0);
reset([ok()]); res=post({days:'日程は未定'}); assert.equal(res.error,'missing'); assert.equal(rows.length,0); // 日にち未定は送らない（2026-12-30）
for (const cat of ['hotel', 'sitter']) {
  for (const days of ['明日から32日ほど', '明日から32日程度', '明日から32日くらい']) {
    reset([ok()]);
    assert.equal(post({cat, days}).ok, true, cat + ' ' + days);
  }
  for (const days of ['32日ほど', '32日程度', '1泊2日', '18時から', '3日間', '日程未定・２泊', '1月32日', '１３/４０', '2027年2月29日', '4/31', '1月5日〜1月32日', '希望は1月32日', '1月5日〜32日', '０日', '99日']) {
    reset([ok()]);
    const result = post({cat, days});
    assert.equal(result.error, 'missing', cat + ' ' + days);
    assert.equal(rows.length, 0);
    assert.equal(providerMail().length, 0);
  }
}
reset([ok()]);
const ids = Array.from({length: 10}, () => post().id);
assert.equal(new Set(ids).size,10);
assert.ok(ids.every(id=>/^X\d{11}$/.test(id)));
const cycleMail=sends.length;
assert.equal(post().error,'busy');
assert.equal(rows.length,10);
assert.equal(sends.length,cycleMail);
advance(1);
assert.match(post().id,/^X\d{11}$/);
assert.equal(c.extBackUrl_('sougi'), 'https://pet.shiokonbu.com/sougi/');
console.log('Nonpartner dispatch, cutoff, legacy and choice regression checks passed.');

// 送り先をまだ確認中の施設：受付の時点で、ほかの候補を出す。候補のリンクは開いただけでは送らない（2026-12-22 鏡・関）
reset([ok('PHother')]);
res=c.doPost({parameter:{kind:'ext_ask',cat:'hotel',fid:'PHnew',fname:'送り先なし施設',name:'飼い主',email:owner,fields:JSON.stringify([['days','12月21日 18時〜12月22日']]),page:'/pet-hotel/aichi/x/',alts:'PHother'}});
assert.equal(res.status,'manual'); assert.equal(res.slow,true); assert.equal(res.alts,1);
assert.match(ownerMail()[0].body,/送り先を確認しているため/);
assert.match(ownerMail()[0].body,/a=xmore/);
assert.match(ownerMail()[0].body,/確認の画面が開き/);
assert.equal(providerMail().length,0);
{
  const id=rows[0]['受付番号'], f='PHother', k=c.sign_(id+':xmore&f='+encodeURIComponent(f));
  let n=rows.length, pm=providerMail().length;
  let pg=c.doGet({parameter:{a:'xmore',id,f,k}});
  assert.match(pg.html,/問い合わせる<\/button>/);
  assert.equal(rows.length,n); assert.equal(providerMail().length,pm);
  c.doGet({parameter:{a:'xmore',id,f,k,go:'1'}});
  assert.equal(rows.length,n+1); assert.equal(providerMail().length,pm+1);
  c.doGet({parameter:{a:'xmore',id,f,k,go:'1'}});
  assert.equal(rows.length,n+1); assert.equal(providerMail().length,pm+1);
}
// 送り先の分からない候補（行はあるが宛先が空）はすすめない。混ざっていれば宛先のある候補だけ（2026-12-28 鏡・関）
const noAddr=fid=>({...ok(fid),'メール':'','フォーム':''});
const askNew=alts=>c.doPost({parameter:{kind:'ext_ask',cat:'hotel',fid:'PHnew',fname:'送り先なし施設',name:'飼い主',email:owner,fields:JSON.stringify([['days','12月21日 18時〜12月22日']]),page:'/pet-hotel/aichi/x/',alts}});
reset([noAddr('PHother')]); res=askNew('PHother');
assert.equal(res.status,'manual'); assert.equal(res.alts,0);
assert.doesNotMatch(ownerMail()[0].body,/a=xmore/);
assert.match(ownerMail()[0].body,/pet\.shiokonbu\.com\/pet-hotel\//);
reset([noAddr('PHother'),ok('PHgood')]); res=askNew('PHother,PHgood');
assert.equal(res.alts,1);
assert.match(ownerMail()[0].body,/f=PHgood/);
assert.doesNotMatch(ownerMail()[0].body,/f=PHother/);
assert.equal(providerMail().length,0);
// 送り先がある施設では、候補のリンクを出さない文のまま（slow ではない）
reset([ok(),ok('PHother')]); res=post(); assert.equal(res.slow,false);
{
  const r0=rows[0]; r0['ほかの候補']='PHother'; const count=providerMail().length;
  const f='PHother', id=r0['受付番号'], k=c.sign_(id+':xmore&f='+f);
  c.doGet({parameter:{a:'xmore',id,f,k}});
  assert.equal(providerMail().length,count);
}
console.log('Nonpartner find-route alternatives and xmore confirmation checks passed.');

// 受付メールが送れなかった場合、別候補をメールで案内したと表示しない。
reset([ok('PHother')]);
{
  const sendEmail = c.MailApp.sendEmail;
  c.MailApp.sendEmail = e => { if (e.to === owner) throw Error('fake receipt failure'); sendEmail(e); };
  try {
    res = c.doPost({parameter:{kind:'ext_ask',cat:'hotel',fid:'PHnew',fname:'送り先なし施設',name:'飼い主',email:owner,fields:JSON.stringify([['days','12月21日 18時〜12月22日']]),page:'/pet-hotel/aichi/x/',alts:'PHother'}});
    assert.equal(res.status,'manual'); assert.equal(ownerMail().length,0); assert.equal(res.alts,0);
  } finally { c.MailApp.sendEmail = sendEmail; }
}

// 宿泊一覧から外した訪問・送迎事業者は他分野で受付を続ける。
reset([{...ok('PHt0efd859'), '分野':'sitter'}]);
assert.equal(post({cat:'sitter',fid:'PHt0efd859'}).status,'sent');
reset([{...ok('PHta952280'), '分野':'taxi'}]);
assert.equal(post({cat:'taxi',fid:'PHta952280',pickup_at:String(millis+6*3600e3)}).status,'sent');

// 似た施設にもまとめて問い合わせる（Nori 2026-12-25「スーモみたいに…一括で問い合わせ」）：会社には1通ずつ・名前を差しかえ、飼い主さまへの受付は1通
{
  const p2 = 'p2@example.test', p3 = 'p3@example.test';
  reset([ok('PHa'), {...ok('PHb'), '名前':'二つ目', 'メール':p2}, {...ok('PHc'), '名前':'三つ目', 'メール':p3}]);
  const r = c.doPost({parameter:{kind:'ext_ask',cat:'hotel',fid:'PHa',fname:'試験施設',name:'飼い主',email:owner,text:'試験施設 御中\n預けたい',
    also:JSON.stringify([['PHb','二つ目'],['PHc','三つ目'],['PHa','重なり']]),alts:'PHb,PHc,PHd',fields:JSON.stringify([['days','12月21日 18時〜12月22日']]),page:'/pet-hotel/'}});
  assert.equal(r.ok, true); assert.equal(r.count, 3); assert.equal(r.sent, 3);
  assert.equal(rows.length, 3);
  assert.deepEqual([provider,p2,p3].map(t=>sends.filter(m=>m.to===t).length), [1,1,1]);
  assert.ok(!sends.filter(m=>m.to===p2)[0].body.includes('試験施設'));
  assert.equal(rows[1]['内容'], '二つ目 御中\n預けたい');
  assert.equal(rows[1]['もとの受付番号'], rows[0]['受付番号']); assert.equal(rows[2]['もとの受付番号'], rows[0]['受付番号']);
  assert.equal(ownerMail().length, 1); assert.match(ownerMail()[0].subject, /3つの施設/);
  // ほかの候補のご案内には、まとめて聞いた施設を出さない
  routes.push({...ok('PHd'), '名前':'四つ目', 'メール':'p4@example.test'});
  const alt = c.extAltText_({...rows[0], _row:2});
  assert.ok(alt.includes('四つ目') && !alt.includes('二つ目') && !alt.includes('三つ目'));
  // 1つも送れないときは今までどおり失敗
  reset([]);
  const n = c.doPost({parameter:{kind:'ext_ask',cat:'hotel',fid:'PHx',name:'飼い主',email:owner,also:JSON.stringify([['PHy','']]),fields:'[]'}});
  assert.equal(n.ok, false); assert.equal(ownerMail().length, 0);
  console.log('Group (similar facilities) ask checks passed.');
}

// 文字だけのメールと、メールの返信の読み取り（2026-12-30 Nori「事業所に送ってるメールは、htmlじゃないほうがいいかもな」→ 決定カード「A〜D全部やる」）
{
  reset([ok()]); post(); const r = rows[0], m = providerMail()[0];
  assert.equal(m.htmlBody, undefined, '会社あては文字だけ');
  assert.ok(!/a=xans/.test(m.body), 'ボタンのリンクなし');
  assert.match(m.body, /このメールにそのままご返信ください/);
  assert.match(m.subject, new RegExp('受付 ' + r['受付番号']));
  assert.ok(m.body.split('\n').length <= 24, '短く');
  let threads = [], seq = 0; const store = {};
  c.PropertiesService = {getScriptProperties: () => ({getProperty: k => k.startsWith('xrep:') ? store[k] : 'fixture-secret', setProperty: (k, v) => { store[k] = v; }, deleteProperty: k => { delete store[k]; }})};
  const msg = (from, subject, body) => { const id = 'm' + (++seq); return {getId: () => id, getFrom: () => from, getSubject: () => subject, getPlainBody: () => body}; };
  const thread = (...ms) => { const id = 't' + (++seq); return {getId: () => id, getMessages: () => ms}; };
  c.GmailApp = {search: () => threads};
  const sent = msg('operator@example.test', m.subject, m.body);
  // 飼い主さまの返信は会社の答えにしない
  threads = [thread(sent, msg(owner, 'Re: ' + m.subject, '○ お願いします\n\n> ' + r['受付番号']))];
  c.extReadReplies_(); assert.equal(rows[0]['結果'], c.XREQ_ST.WAIT);
  // 表示名や別のアドレスに登録先が含まれても、事業所の回答にはしない。
  for (const from of [provider + ' <other@example.test>', 'other-' + provider]) {
    threads = [thread(sent, msg(from, 'Re: ' + m.subject, '○ 4500円'))];
    c.extReadReplies_();
    assert.equal(rows[0]['結果'], c.XREQ_ST.WAIT);
  }
  // 会社の「○ 4,500円」
  threads = [thread(sent, msg('試験施設 <' + provider + '>', 'Re: ' + m.subject, '○ 4500円です。ケージはこちらで用意します。\n090-1234-5678\n\n2026年12月21日 14:33 ペットのくらし窓口 <x@y>:\n> 試験施設 ご担当者さま\n> × 難しい'))];
  c.extReadReplies_();
  assert.equal(rows[0]['結果'], c.XREQ_ST.YES);
  const rp = JSON.parse(rows[0]['返事JSON']); assert.equal(rp.fee, '4,500円'); assert.equal(rp.by, 'mail'); assert.ok(!/090/.test(rp.msg), '電話番号は伏せる');
  c.extReadReplies_(); assert.equal(adminEvents.filter(a => /返事\]/.test(a[0])).length, 1, '二度読まない');
  // 「×」
  reset([ok()]); post(); const m2 = providerMail()[0];
  threads = [thread(msg(provider, 'Re: ' + m2.subject, '申し訳ありませんが、その日は満室です。'))];
  c.extReadReplies_(); assert.equal(rows[0]['結果'], c.XREQ_ST.NO);
  // どちらとも読めない → 運営者に確かめてもらう
  reset([ok()]); post(); const m3 = providerMail()[0];
  threads = [thread(msg(provider, 'Re: ' + m3.subject, '詳しく教えてください。'))];
  c.extReadReplies_(); assert.equal(rows[0]['結果'], c.XREQ_ST.WAIT); assert.ok(adminEvents.some(a => /確かめてください/.test(a[0]) && /a=xans/.test(a[1])));
  // 確認中や条件付きの回答を受諾と確定しない。
  for (const body of ['対応できるか確認中です。', '○ 時間変更なら可能です。', '対応可能でしょうか？', '対応できないです', '対応できそうにありません', '対応可能ではありません']) {
    reset([ok()]); post();
    const inquiry = providerMail()[0];
    threads = [thread(msg(provider, 'Re: ' + inquiry.subject, body))];
    c.extReadReplies_();
    assert.equal(rows[0]['結果'], c.XREQ_ST.WAIT);
    assert.ok(adminEvents.some(a => /確かめてください/.test(a[0])));
  }
  // 期限切れの返信は受諾に変えず、飼い主に案内を送らない。
  for (const state of [c.XREQ_ST.WAIT, c.XREQ_ST.NONE]) {
    reset([ok()]); post();
    const inquiry = providerMail()[0];
    rows[0]['結果'] = state;
    advance(180);
    const before = ownerMail().length;
    threads = [thread(msg(provider, 'Re: ' + inquiry.subject, '○ 4500円'))];
    c.extReadReplies_();
    assert.equal(rows[0]['結果'], state);
    assert.equal(ownerMail().length, before);
    assert.ok(adminEvents.some(a => /期限後/.test(a[0])));
  }
  // 複数の金額や下限を単一料金として表示しない。
  for (const body of ['○ 4,500円＋送迎1,000円', '○ 4,500円から', '○ 4,500〜6,000円', '○ 4,500円（税別）']) {
    reset([ok()]); post();
    const inquiry = providerMail()[0];
    threads = [thread(msg(provider, 'Re: ' + inquiry.subject, body))];
    c.extReadReplies_();
    assert.equal(rows[0]['結果'], c.XREQ_ST.YES);
    assert.equal(JSON.parse(rows[0]['返事JSON']).fee, '');
    assert.ok(ownerMail().at(-1).body.includes(body));
  }
  // 自動返信は読まない
  reset([ok()]); post(); const m4 = providerMail()[0];
  threads = [thread(msg(provider, '【自動返信】' + m4.subject, '○ 受け付けました'))];
  c.extReadReplies_(); assert.equal(rows[0]['結果'], c.XREQ_ST.WAIT);
  // 同じスレッドにあとから本当の返事が来たら読む
  threads[0] = ((t0, later) => ({getId: t0.getId, getMessages: () => t0.getMessages().concat([later])}))(threads[0], msg(provider, 'Re: ' + m4.subject, '○ お受けできます'));
  c.extReadReplies_(); assert.equal(rows[0]['結果'], c.XREQ_ST.YES);
  console.log('Plain-text company mail and mail-reply reading checks passed.');

  // 同じ事業所の別依頼が一つのスレッドに混ざっても誤って受諾しない。
  for (const withNumber of [true, false]) {
    reset([ok()]); post(); post();
    const [first, second] = providerMail();
    threads = [thread(msg('operator@example.test', first.subject, first.body),
      msg(provider, withNumber ? 'Re: ' + second.subject : 'Re: ご相談', '○ 4500円'))];
    c.extReadReplies_(); c.extReadReplies_();
    assert.ok(rows.every(row => row['結果'] === c.XREQ_ST.WAIT));
    assert.equal(ownerMail().length, 2);
    assert.equal(adminEvents.filter(a => /返信の受付番号/.test(a[0])).length, 1);
  }
}
