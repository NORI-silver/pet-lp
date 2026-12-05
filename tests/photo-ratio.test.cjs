// 縦横比（photos.json の ratio）の検査：全項目に入っていて、写真の枚数と同じで、画像の実際の幅÷高さと合う。
// Pillow が無くても同じ結果になる読み方（webp の頭の読み取り）で確かめる。無いと作り直しの環境で hospital/data などの値が変わる。
const cp = require('child_process'), path = require('path');
const root = path.join(__dirname, '..');
const py = `
import sys, json
sys.path.insert(0, 'tools')
try:
    import PIL; print('PIL_PRESENT', file=sys.stderr)
except ImportError:
    pass
import photo_import as p
items = json.load(open('tools/photos.json', encoding='utf8'))['items']
bad = []
for x in items:
    r = x.get('ratio')
    if not r or len(r) != len(x['photos']):
        bad.append(['missing/len', x['cat'], x['id']]); continue
    for ph, v in zip(x['photos'], r):
        if p.webp_ratio('.' + ph) != v: bad.append(['value', x['cat'], x['id'], ph, v])
print(json.dumps({'n': len(items), 'bad': bad[:10], 'nbad': len(bad)}))
`;
const res = cp.spawnSync('python3', ['-c', py], { cwd: root, encoding: 'utf8' });
if (res.status !== 0) { console.error(res.stderr); process.exit(1); }
const o = JSON.parse(res.stdout);
if (o.nbad) { console.error('FAIL ratio: ' + JSON.stringify(o)); process.exit(1); }
console.log('photo-ratio ok ' + o.n + ' items');
