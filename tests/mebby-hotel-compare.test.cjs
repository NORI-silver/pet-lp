const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('MeBBY lodging conditions do not become a numeric hotel comparison', () => {
  const id = 'PHt57353d3';
  const lookup = (text) => [...text.matchAll(/<div class="emg-item[^>]*>/g)]
    .filter((m) => m[0].includes(`data-fid="${id}"`));
  const hotel = JSON.parse(fs.readFileSync('tools/hotels.json', 'utf8')).hotels.find((x) => x.id === id);
  assert.equal(hotel.facts.find((x) => x.k === '料金').yen, null);
  // 2026-12-16：三鷹市のページができたので、MeBBY（三鷹市）のカードは東京都のページから三鷹市のページへ移った。
  // 市のページに載るホテルは県のさがす欄のデータ（find-data）には入らない（ほかの市のページと同じ）。
  const tokyo = fs.readFileSync('pet-hotel/tokyo/mitaka-shi/index.html', 'utf8');
  const groups = JSON.parse(fs.readFileSync('find-data/pet-hotel/tokyo.json', 'utf8')).groups;
  const search = groups.flatMap(([, cs]) => cs).find((x) => lookup(x).length);
  for (const t of [tokyo, search].filter(Boolean)) {
    const matches = lookup(t);
    assert.equal(matches.length, 1);
    assert.doesNotMatch(matches[0][0], /\bdata-yen=/);
    const card = t.slice(matches[0].index).split(/(?=<div class="emg-item)/)[0];
    assert.match(card, /3,300円加算/);
    assert.match(card, /2,200円加算/);
    assert.match(card, /料金（全文）/);
  }
  const bars = [...tokyo.matchAll(/<figure\b[^>]*class="[^"]*\bbars\b[^>]*>[\s\S]*?<\/figure>/g)].map((m) => m[0]);
  assert.ok(bars.some((b) => /料金（公式サイトの表示どおり）/.test(b)), 'Tokyo comparison chart exists');
  assert.ok(bars.every((b) => !b.includes(hotel.name)), 'no unlabeled species-specific rate in chart');
});
