const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = p => fs.readFileSync(p, 'utf8');
const json = p => JSON.parse(read(p));
const cards = p => json(p).groups.flatMap(([, group]) => group);
const find = (items, id) => {
  const card = items.find(x => x.includes(`data-fid="${id}"`));
  assert.ok(card, `missing ${id}`);
  return card;
};
{
  const items = cards('find-data/trimming/hokkaido.json');
  const popo = find(items, 'G-HT181');
  assert.match(popo, /data-no="[^"]*\bbig\b/);
  assert.match(popo, /大型犬のトリミングは不可/);
  assert.doesNotMatch(popo, /大型犬もOK|大型犬に対応|data-k="[^"]*\bbig\b/);
  const paused = find(items, 'G-HT196');
  assert.match(paused, /data-closed="1"/);
  assert.match(paused, /2025年9月末から当面休止/);
  assert.doesNotMatch(paused, /data-flags="[^"]*\bshop\b/);
  const api = json('webmcp/data.json').items.mobile_grooming.find(r => r.name === 'ドッグサロンPU-PU-PU-');
  assert.equal(api.service_paused, true);
  assert.match(api.note, /2025年9月末から当面休止/);
}
for (const p of ['ext-ids.json', 'tools/ext_ids.json']) {
  const x = json(p);
  assert.equal(x.no.filter(i => i === 'G-HT196').length, 1);
}
