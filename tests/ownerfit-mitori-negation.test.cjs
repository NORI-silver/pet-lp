// 「看取りまで対応」の絞り込み：書いていないこと・打ち消しの文・ボランティア募集の文で「合う」にしない。
// 2026-11-29 WILL（長野）は「看取りの預かりではない」、メゾンドファミーユは「看取りボランティアを募集」。どちらも施設のサービスではない。
const {test}=require('node:test'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const py=(code)=>execFileSync('python3',['-c',"import sys\nsys.path.insert(0,'tools')\nimport ownerfit as o\n"+code],{encoding:'utf8'}).trim();
test('mitori: negated or volunteer wording is not a match', ()=>{
  const out=py(`
for t in ['（看取りの預かりではない）','亡くなるまでの預かりとは書いていない。看取りとは書いていない','老犬、老猫の看取りボランティアを募集しています','看取りのボランティア募集']:
    assert o._find(t,'mitori')==0,(t,o._find(t,'mitori'))
print('ok')`);
  assert.equal(out,'ok');
});
test('mitori: affirmative wording still matches', ()=>{
  const out=py(`
for t in ['看取りまで対応します','終生・看取りのお預かりができます','最期の看取りも行っています。','看取り対応']:
    assert o._find(t,'mitori')==1,(t,o._find(t,'mitori'))
print('ok')`);
  assert.equal(out,'ok');
});
test('mitori: real records WILL and メゾンドファミーユ are not tagged, a true 看取り home still is', ()=>{
  const out=py(`
w=o.keys('rojin-home','https://www.willdogcarehouse.com/')
m=o.keys('rojin-home','https://www.maison-de-famille.org/')
assert 'mitori' not in w[0] and 'mitori' not in w[1],w
assert 'mitori' not in m[0] and 'mitori' not in m[1],m
n=sum(1 for u in o._load('rojin-home') if 'mitori' in o.keys('rojin-home','https://'+u)[0])
assert n>=10,n
print('ok')`);
  assert.equal(out,'ok');
});
