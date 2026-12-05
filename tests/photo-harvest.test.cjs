// tools/photo_harvest.py の回帰テスト（python3 だけで動く。opencv/PIL は使わない）
const { spawnSync } = require('child_process'), assert = require('assert');
const py = `
import sys, os, json, re, threading, tempfile
sys.path.insert(0, 'tools')
import photo_harvest as ph
# 1) 「All rights reserved」だけの表記は禁止の明記ではない / 明記された禁止は no
page = lambda body: '<html><body><p>' + body + '</p></body></html>'
st = ph.judge(page('Copyright (c) Foo. All Rights Reserved.'), 'https://example.invalid/')[0]
assert st != 'no', st
assert ph.judge(page('画像の無断転載を禁じます。'), 'https://example.invalid/')[0] == 'no'
assert ph.judge(page('写真の無断で複製することを禁止'), 'https://example.invalid/')[0] == 'no'
# 2) 壊れた src / srcset でも imgs() が落ちない
h = '<img src="[template_url]"><img srcset="a.jpg ., b.jpg 800w" width="500"><img src="c.jpg" width="500">'
r = ph.imgs(h, 'https://example.invalid/x/', deep=False)
assert any(u.endswith('/c.jpg') for u in r), r
# 3) has_person が has_face を呼ぶ入れ子でもデッドロックしない（RLock）
ph._has_face = lambda im: False
ph._has_person = lambda im: ph.has_face(im)
out = []
t = threading.Thread(target=lambda: out.append(ph.has_person(object())), daemon=True)
t.start(); t.join(5)
assert not t.is_alive() and out == [False], 'deadlock'
# 4) photos.json は {"_説明","items"} の形。写真のある id だけ返す
ids = ph.photographed('dogrun')
assert ids and all(isinstance(i, str) for i in ids)
raw = json.load(open('tools/photos.json', encoding='utf-8'))
assert isinstance(raw, dict) and 'items' in raw
assert ids == {x['id'] for x in raw['items'] if x['cat'] == 'dogrun' and x.get('photos')}
# 5) one() が例外でも safe_one は失敗の行を返す
ph.one = lambda it, out: 1 / 0
row = ph.safe_one({'cat': 'x', 'id': 'X1', 'name': 'n', 'url': 'u'}, '/tmp')
assert row['status'] == 'fail' and 'ZeroDivisionError' in row['note'], row
print('photo-harvest ok')
`;
const r = spawnSync('python3', ['-c', py], { encoding: 'utf8' });
assert.strictEqual(r.status, 0, (r.stdout || '') + (r.stderr || ''));
process.stdout.write(r.stdout);
