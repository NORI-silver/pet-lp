const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
test('prefixed-city hotel detail card uses only its exact source record, not other branches on a shared URL', () => {
  const r=spawnSync('python3',['-c',`
from cardpolicy import _hotel_detail_record, _convert
from unittest.mock import patch
A={'id':'a','name':'ホテル A店','prefs':['東京都'],'city':'調布市','url':'https://example.invalid/','facts':[{'k':'料金','v':'1泊5,500円'}]}
B=dict(A,id='b',name='ホテル B店',facts=[{'k':'料金','v':'1泊9,000円'}])
t='<div class="emg-item emg-co fc cs" data-pref="東京都" data-fid="a" data-name="ホテル A店" data-city="東京都調布市">'
assert _hotel_detail_record(t,[B,A]) is A
for changed in (t.replace('"a"','"b"'),t.replace('A店','C店'),t.replace('東京都調布市','東京都府中市'),t.replace('東京都','神奈川県')):
    assert _hotel_detail_record(changed,[B,A]) is None
assert _hotel_detail_record(t,[A,A]) is None
body=t+'<a class="ux-c-n" href="https://example.invalid/"><b>ホテル A店の公式サイト</b></a></div>'
with patch('cardpolicy.card',side_effect=lambda html,h,*args: h['facts'][0]['v'] if h['facts'] else 'unknown'):
    assert _convert(body,'hotel',{'https://example.invalid/':[B,A]},False)==('1泊5,500円',1)
    assert _convert(body,'hotel',{'https://example.invalid/':[B]},False)==('unknown',1)
`],{encoding:'utf8',env:{...process.env,PYTHONPATH:['tools',process.env.PYTHONPATH].filter(Boolean).join(require('node:path').delimiter)}});
  assert.equal(r.status,0,r.stderr || String(r.error||''));
});

test('withdrawn Toyohashi listing cannot return from stale data or accept an inquiry from a cached card', () => {
  const r = spawnSync('python3', ['-c', `
import json
from pathlib import Path
from gen_hotels import BLOCKED_INQUIRIES, _DELISTED, check_delisted
id = 'PHccea927'
withdrawn = {id, 'PHce14fb8', 'PHcfc42e2'}
assert withdrawn <= set(BLOCKED_INQUIRIES)
assert withdrawn <= set(json.loads(Path('ext-ids.json').read_text())['no'])
from gen_hotels import CAT, WITHDRAWN_DETAIL_REPLACEMENTS
from gen_prefpages import by_pref, split_pref
legacy = '/pet-hotel/aichi/phccea927/'
destination = '/pet-hotel/aichi/toyohashi-shi/'
assert WITHDRAWN_DETAIL_REPLACEMENTS[legacy] == destination
cities, _ = split_pref(CAT, '愛知県', by_pref(CAT)['愛知県'])
assert {'PHd33ba001', 'PHd2524ce9'} <= {x['id'] for x in cities['豊橋市']}
assert not withdrawn & {x['id'] for x in cities['豊橋市']}
old_page = Path(legacy.strip('/'), 'index.html').read_text()
city_page = Path(destination.strip('/'), 'index.html').read_text()
assert 'noindex,follow' in old_page and f'content="0; url={destination}"' in old_page
assert not any(x in city_page for x in withdrawn) and 'furu-furu.net' not in city_page
assert '<loc>https://pet.shiokonbu.com' + legacy + '</loc>' not in Path('sitemap.xml').read_text()
assert not any(x in Path('find-data/pet-hotel/aichi.json').read_text() for x in withdrawn)
assert id not in Path('rv/6.json').read_text()
for path, group in (('hotels.json', 'hotels'), ('chubu_add.json', 'hotels'),
                    ('photos.json', 'items'), ('photo_permits.json', 'permits')):
    rows = json.loads((Path('tools') / path).read_text())[group]
    assert all(row['id'].casefold() != id.casefold() for row in rows), path
try:
    check_delisted([{'id': id.lower()}], _DELISTED['removed'])
except ValueError as exc:
    assert id.lower() in str(exc)
else:
    raise AssertionError('delisted hotel accepted')
`], {encoding:'utf8', env:{...process.env,PYTHONPATH:['tools',process.env.PYTHONPATH].filter(Boolean).join(require('node:path').delimiter)}});
  assert.equal(r.status, 0, r.stderr || String(r.error||''));
});
