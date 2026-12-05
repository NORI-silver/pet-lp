// 「送迎あり」の絞り込み：送迎を止めていると書いてあるときは「ある」にしない（書いていない＝0、止めている＝2、ある＝1）。
// 2026-11-29 老犬ホーム セタは「送迎は2025.11より一時中止」。ほかのサービスの休止（ロングステイ）は送迎の有無に関係しない。
const {test}=require('node:test'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const py=(code)=>execFileSync('python3',['-c',"import sys\nsys.path.insert(0,'tools')\nimport ownerfit as o\n"+code],{encoding:'utf8'}).trim();
test('pickup: a paused pickup is "no" (2), not a match', ()=>{
  const out=py(`
for t in ['料金プラン。送迎は2025.11より一時中止','送迎は現在休止しています','送迎は行っておりません']:
    assert o._find(t,'pickup')==2,(t,o._find(t,'pickup'))
print('ok')`);
  assert.equal(out,'ok');
});
test('pickup: affirmative wording still matches (1)', ()=>{
  const out=py(`
for t in ['送迎あり。送迎は無料です','札幌市内は送迎無料','送迎は市内無料。ロングステイは一時休止し要相談']:
    assert o._find(t,'pickup')==1,(t,o._find(t,'pickup'))
print('ok')`);
  assert.equal(out,'ok');
});
test('pickup: another service stopped, or no pickup wording, is not a false "no" (stays 1 / 0)', ()=>{
  const out=py(`
assert o._find('デイケアは一時休止。送迎は無料','pickup')==1
assert o._find('ロングステイは一時休止し要相談','pickup')==0
assert o._find('年末年始の送迎中止のお知らせ','pickup')==1
print('ok')`);
  assert.equal(out,'ok');
});
test('pickup: real record 老犬ホーム セタ is not a pickup match (it is in the 合わない list)', ()=>{
  const out=py(`
w=o.keys('rojin-home','https://roukenhome-seta.jimdofree.com/')
assert 'pickup' not in w[0] and 'pickup' in w[1],w
print('ok')`);
  assert.equal(out,'ok');
});
