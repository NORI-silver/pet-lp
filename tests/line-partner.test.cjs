// LINEだけの会社への自動のお知らせと、LINEで来た返事の自動の扱い（2026-12-01 Nori「自動で事業者のLINEに通知とか、返答とかも自動でできるの？」）
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync('booking/Code.gs', 'utf8');
const ctx = vm.createContext({Date, JSON, Math, String, Number, Object, Array, RegExp, encodeURIComponent});
vm.runInContext(source, ctx);

const calls = [], admin = [], cells = [], logs = [];
let pushOk = true, token = 'tok';
const partners = [
  {row: 2, id: 'P080', name: 'しっぽタクシー', email: '', lineId: 'U_shippo', lineCode: 'PT-1A2B-3C4D'},
  {row: 3, id: 'P081', name: 'メールの会社', email: 'a@example.com', lineId: '', lineCode: 'PT-9Z9Z-9Z9Z'},
];
Object.assign(ctx, {
  PropertiesService: {getScriptProperties: () => ({getProperty: k => (k === 'LINE_TOKEN' ? token : k === 'SECRET' ? 'secret' : '')})},
  Utilities: {
    computeHmacSha256Signature: (s, k) => Array.from(Buffer.from(require('node:crypto').createHmac('sha256', k).update(s).digest())),
    base64EncodeWebSafe: a => Buffer.from(a).toString('base64url'),
    getUuid: () => 'abcdef12-3456-7890-abcd-ef1234567890',
  },
  UrlFetchApp: {fetch: (url, o) => { calls.push({url, body: JSON.parse(o.payload)}); return {getResponseCode: () => (pushOk || /reply/.test(url) ? 200 : 429), getContentText: () => ''}; }},
  partners_: () => partners,
  sheet_: () => ({getRange: (r, c) => ({setValue: v => cells.push([r, c, v])})}),
  partnerCol_: n => (n === 'LINE userId' ? 12 : 11),
  notifyAdmin_: (s, t) => admin.push([s, t]),
  log_: t => logs.push(t),
  mail_: () => true,
  isTest_: () => false,
  findReq_: id => (id === '1201-0001' ? {rowIndex: 5, data: {'受付番号': id, '状態': ctx.ST.OPEN}} : null),
  setReq_: () => {},
  requestText_: () => 'しっぽタクシー ご担当者さま\n\n本文\n' + 'https://pet.shiokonbu.com/go/?a=accept' + '\n\nご返信でお答えいただく場合は、次のどちらかでお願いします。\n・受けられる：〇円\n・難しい\n\n※ご質問は決まったあとに。',
});
const r = {'受付番号': '1201-0001'};
const ev = (type, extra) => ({type, replyToken: 'rt', source: {userId: extra.uid}, ...extra});

// 1. 問い合わせ：LINEに本文とボタン（返事する・今回は難しい）を1回で送る
const opt = ctx.lineAsk_(r, partners[0]);
assert.doesNotMatch(opt.text, /ご返信でお答えいただく場合/);
assert.match(opt.text, /※ご質問/);
assert.equal(ctx.deliver_(partners[0], '件名', 'メール本文', r, '', opt), 'auto');
const push = calls.at(-1);
assert.match(push.url, /push$/);
assert.equal(push.body.to, 'U_shippo');
assert.equal(push.body.messages.length, 2);
assert.equal(push.body.messages[1].template.actions[0].uri, opt.accept);
assert.equal(push.body.messages[1].template.actions[1].data, opt.no);

// 2. 決定・取り消しなどはボタンなしの文だけ
ctx.deliver_(partners[0], '【決定】', '決定の本文', r, '');
assert.equal(calls.at(-1).body.messages.length, 1);

// 3. LINEで届かない（月の上限）＆メールなし → 運営者に文面を送り「手で伝える」
pushOk = false;
assert.equal(ctx.deliver_(partners[0], '件名', '本文X', r, '', opt), 'manual');
assert.match(admin.at(-1)[0], /LINEで届きませんでした/);
assert.match(admin.at(-1)[1], /本文X/);
pushOk = true;

// 4. 「今回は難しい」：署名とLINEが合うときだけ受け取る
calls.length = 0;
ctx.handleLine_({events: [ev('postback', {uid: 'U_shippo', postback: {data: opt.no}})]});
assert.match(calls[0].body.messages[0].text, /今回は難しい/);
assert.ok(logs.some(t => /LINEで「今回は難しい」: P080/.test(t)));
calls.length = 0;
ctx.handleLine_({events: [ev('postback', {uid: 'U_other', postback: {data: opt.no}})]}); // 別のLINE
ctx.handleLine_({events: [ev('postback', {uid: 'U_shippo', postback: {data: 'no|1201-0001|P080|bad'}})]}); // 署名ちがい
assert.equal(calls.length, 0);

// 5. 登録済みの会社が文を書いてきた → 受け取ったと自動で返し、運営者に知らせる
admin.length = 0;
ctx.handleLine_({events: [ev('message', {uid: 'U_shippo', message: {type: 'text', text: '明日の件、何時ごろですか'}})]});
assert.match(calls.at(-1).body.messages[0].text, /受け取りました/);
assert.match(admin.at(-1)[1], /明日の件/);

// 6. 登録コード：未登録の会社は登録、すでにほかのLINEで登録済みなら付けかえない
cells.length = 0;
ctx.handleLine_({events: [ev('message', {uid: 'U_mail', message: {type: 'text', text: 'pt-9z9z-9z9z'}})]});
assert.deepEqual(cells.at(-1), [3, 12, 'U_mail']);
cells.length = 0;
ctx.handleLine_({events: [ev('message', {uid: 'U_evil', message: {type: 'text', text: 'PT-1A2B-3C4D'}})]});
assert.equal(cells.length, 0);
assert.match(calls.at(-1).body.messages[0].text, /すでにほかのLINEで登録/);

// 7. ブロックされたら登録を外して運営者に知らせる
ctx.handleLine_({events: [{type: 'unfollow', source: {userId: 'U_shippo'}}]});
assert.deepEqual(cells.at(-1), [2, 12, '']);
assert.match(admin.at(-1)[0], /LINEの登録が外れました/);

// 8. トークンがなければLINEは使わない（メールだけ）
token = '';
assert.equal(ctx.lineOn_(), false);
assert.match(ctx.makeCode_(), /^PT-[0-9A-F]{4}-[0-9A-F]{4}$/);
console.log('PASS: LINE partner push with buttons, fallback, postback, ack, register, unfollow');
