// 地域の再取り込みがホテルの非掲載を取り消さない。すべて一時ディレクトリで実行し、元データには書かない。
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const source = path.join(__dirname, '..', 'tools');
const files = { hotels: 'hotels.json', trainers: 'trainers.json', sitters: 'sitters.json', groomers: 'grooming.json', homes: 'rojin.json' };
const row = (id, host) => ({ id, name: id, url: `https://${host}.example/` });
const existing = row('active', 'active');
const archived = { ...row('archive', 'archive'), unpublished_status: { state: 'not_lodging_at_this_location' } };
const duplicate = row('archive', 'old-address');
const newHotel = row('new-hotel', 'new-hotel');
const sitter = row('archive', 'sitter'); // 別分野はホテルの非掲載で止めない。
for (const importer of ['chubu', 'kanto', 'kinki', 'tama']) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'pet-hotel-import-archive-'));
  try {
    const script = `${importer}_add.py`;
    for (const name of [script, 'hotel_archive.py']) fs.copyFileSync(path.join(source, name), path.join(scratch, name));
    const write = (name, value) => fs.writeFileSync(path.join(scratch, name), JSON.stringify(value));
    const read = (name) => JSON.parse(fs.readFileSync(path.join(scratch, name), 'utf8'));
    for (const [key, name] of Object.entries(files)) write(name, { [key]: [] });
    write(files.hotels, { hotels: [existing], unpublished_hotels: [archived] });
    write(`${importer}_add.json`, { hotels: [duplicate, newHotel, newHotel, existing], sitters: [sitter] });
    write('delisted.json', { removed: [] });
    fs.writeFileSync(path.join(scratch, 'gen_grooming.py'), '');
    const run = () => execFileSync('python3', [path.join(scratch, script)], { encoding: 'utf8' });
    run();
    assert.deepEqual(read(files.hotels), { hotels: [existing, newHotel], unpublished_hotels: [archived] }, importer);
    assert.deepEqual(read(files.sitters), { sitters: [sitter] }, importer);
    const before = Object.values(files).map(name => fs.readFileSync(path.join(scratch, name), 'utf8'));
    run();
    assert.deepEqual(Object.values(files).map(name => fs.readFileSync(path.join(scratch, name), 'utf8')), before, importer);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
console.log('hotel archive import guard ok');
