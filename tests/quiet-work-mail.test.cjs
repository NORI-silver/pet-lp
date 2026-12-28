// 作業の合図メールだけを受信箱から外す（Nori 2026-12-23）。ほかのメールは触らない。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../booking/Code.gs'), 'utf8');
const th = s => ({ getFirstMessageSubject: () => s, s });
const threads = [
  th('[送り先をさがして送る] かわい動物病院（X12230030181）'),
  th('[送り先をさがして送る・2通目（飼い主さまの連絡先）] A（X1）'),
  th('[フォームで送る] B（X2）'),
  th('[運営] [提携していない会社への問い合わせ] かわい動物病院'),
  th('[運営] [テスト] [提携していない会社への問い合わせ] C'),
  th('Re: 提携していない会社への問い合わせについて'),
  th('[運営] 新しい予約'),
  th('【お問い合わせ】フォームで送るには'),
];
let labeled = [], archived = [], created = 0, query = '';
const c = {
  GmailApp: {
    search(q) { query = q; return threads; },
    getUserLabelByName: () => null,
    createLabel(n) { created++; assert.equal(n, '運営の作業'); return { addToThreads(t) { labeled = t; } }; },
    moveThreadsToArchive(t) { archived = t; },
  },
};
vm.createContext(c);
vm.runInContext(source, c, { filename: 'Code.gs' });
assert.equal(c.quietWorkMail_(), 5);
assert.match(query, /in:inbox/);
assert.deepEqual(archived.map(t => t.s), threads.slice(0, 5).map(t => t.s));
assert.deepEqual(labeled.map(t => t.s), archived.map(t => t.s));
assert.equal(created, 1);
c.GmailApp.search = () => [threads[5]];
assert.equal(c.quietWorkMail_(), 0);
console.log('quiet-work-mail ok');
