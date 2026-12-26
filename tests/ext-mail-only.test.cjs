// 店に届く先が分からないのに、問い合わせを受け付けて「送りました」と案内しないための点検（2026-12-23）
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const src = JSON.parse(fs.readFileSync(path.join(root, 'tools/ext_ids.json'), 'utf8'));
const out = JSON.parse(fs.readFileSync(path.join(root, 'ext-ids.json'), 'utf8'));
for (const [cat, ids] of Object.entries(src.mail || {})) for (const id of ids) assert(src.ids[cat].includes(id), cat + ':' + id);
if (src.mail_only) {
  assert.equal(out.all, false, '届け先のない店にもボタンが出る');
  assert.deepEqual(out.ids, src.mail);
}
// 画面と同じ判定（facility.js の extOk）で、登録のない店・フォームだけの店が送れないこと
const js = fs.readFileSync(path.join(root, 'facility.js'), 'utf8').match(/function extOk\(cat, fid\)\{.*\}/)[0];
const c = {EXT: out, staff: () => false};
vm.createContext(c); vm.runInContext(js, c);
if (src.mail_only) {
  for (const id of ['PH-HT303', 'PHdeccfa6b', 'PHtd245c94']) assert.equal(c.extOk('hotel', id), false, id);
  const formOnly = src.ids.hotel.filter(x => !src.mail.hotel.includes(x));
  assert(formOnly.length > 0); for (const id of formOnly) assert.equal(c.extOk('hotel', id), false, id);
}
assert.equal(c.extOk('hotel', src.mail.hotel.find(x => !out.no.includes(x))), true);
console.log('ext-mail-only OK');
