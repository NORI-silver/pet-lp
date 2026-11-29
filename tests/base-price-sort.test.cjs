const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const py=`
import sys,json,html
sys.path.insert(0,'tools')
import price_sort as p,cardpolicy,faccard,ownerfit,ast
assert ownerfit._find("介護に対応します","care")==1
assert ownerfit._find("爪切りに対応します","care")==0
for n in ast.walk(ast.parse(open("tools/ownerfit.py").read())):
 if isinstance(n,ast.Dict):
  keys=[k.value for k in n.keys if isinstance(k,ast.Constant)]
  assert len(keys)==len(set(keys)), keys
for cat,id,expected in [('sitter','Snk001',2750),('sitter','S175',4700),('rojin','R092',118500)]:
 r=cardpolicy._load(cat)[id]
 assert p.base_yen(r,cat)==expected,(id,p.base_yen(r,cat))
 assert faccard._yen_of(r)==expected
 out=cardpolicy.card('<div class="emg-item emg-co fc cs" data-yen="550"><div class="fc-body"></div></div>',r,cat)
 assert 'data-yen="'+str(expected)+'"' in out.split('>',1)[0]
rows=[r for rr in cardpolicy._load('hotel').values() for r in rr if r.get('id')=='PH-HT202']
assert rows and p.base_yen(rows[0],'hotel')==3300
assert p.base_yen({'facts':[{'k':'料金','v':'月額55,000円','yen':None}]},'rojin') is None
assert p.amount('時間外加算550円') is None
assert p.amount('超大型犬（40kg以上）は1泊1,000円追加') is None
assert p.amount('1日につき1,000円の追加料金が発生します') is None
assert p.amount('通常3,000円、追加500円')==3000
assert p.amount('基本料金：未確認／延長500円') is None
assert p.amount('入所金33,000円／月額55,000円','rojin')==55000
assert p.amount('入所金・月額は各22万円','rojin') is None
assert p.amount('基本料金無料')==0
assert p.amount('通常料金3,000円、時間外550円')==3000
print('ok')
`;
assert.equal(execFileSync(process.env.PYTHON||'python3',['-c',py],{encoding:'utf8'}).trim(),'ok');
console.log('PASS: 基本料金だけを比較し、送迎・時間外・併用割引を使わない');
// DOMの属性なし(null)、空欄、無料(0円)を区別する。
{
 const vm=require('node:vm'),fs=require('node:fs'),source=fs.readFileSync('tools/find.js','utf8');let ordered=[];
 const parent={appendChild:n=>ordered.push(n.name)};
 const item=(name,value)=>({name,textContent:name,parentNode:parent,getAttribute:k=>k==='data-yen'?value:null,hasAttribute:k=>k==='data-yen'&&value!==null,closest:()=>null,querySelectorAll:()=>[]});
 const ctx={idxCtr:0,routePf:'',at:(n,k)=>n.getAttribute(k),each:(a,f)=>a.forEach(f),sortSel:{value:'priceAsc'}};
 vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('  function initItem('),source.indexOf('  items.forEach(initItem)')),ctx);
 ctx.items=[item('missing',null),item('free','0'),item('paid','1000'),item('blank',' '),item('invalid','wrong')];ctx.items.forEach(n=>ctx.initItem(n));
 assert.equal(ctx.items[0]._yen,null);assert.equal(ctx.items[1]._yen,0);assert.equal(ctx.items[3]._yen,null);
 vm.runInContext(source.slice(source.indexOf('  function doSort('),source.indexOf('  if (sortSel)')),ctx);
 ctx.doSort();assert.deepEqual(ordered,['free','paid','missing','blank','invalid']);ordered=[];ctx.sortSel.value='priceDesc';ctx.doSort();assert.deepEqual(ordered,['paid','free','missing','blank','invalid']);
}
console.log('PASS: 無料は0円、未取得は安い順・高い順のどちらも最後');
