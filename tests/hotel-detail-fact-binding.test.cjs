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
