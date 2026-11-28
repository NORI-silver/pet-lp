const assert = require('node:assert/strict');
const fs = require('node:fs');
const {select} = require('../dog-trainer/first-lesson.js');
const menus = require('../tools/trainer_compare.json');
const defaults = {city:'千葉市',mode:'school',issue:'',age:'',weight:'',breed:''};
const m = req => select(menus,{...defaults,...req});
assert.deepEqual(m({age:'5'}).filter(e=>e.m.id.startsWith('TC044-')).map(e=>e.m.id),['TC044-puppy']);
assert.deepEqual(m({age:'7'}).filter(e=>e.m.id.startsWith('TC044-')).map(e=>e.m.id),['TC044-private']);
assert.equal(m({age:'6'}).filter(e=>e.m.id.startsWith('TC044-')).length,0);
assert.ok(m({}).filter(e=>e.m.id.startsWith('TC044-')).every(e=>e.unknown.includes('対象月齢')));
assert.equal(m({city:'other'}).length,0);
assert.deepEqual(m({city:'市原市'}).map(e=>e.m.price),['5,500円（税込）']);
assert.ok(m({city:'市原市',mode:'visit'}).some(e=>e.m.id==='TC040-visit-trial'));
assert.ok(m({city:'佐倉市',mode:'visit'}).some(e=>e.m.id==='TC033-trial'));
assert.ok(m({city:'佐倉市',mode:'visit',weight:'50',issue:'bite',breed:'セントバーナード'}).every(e=>e.unknown.includes('噛みつきの状況と受け入れ可否')));
assert.ok(m({city:'東金市',mode:'day'}).every(e=>e.m.contact.startsWith('https://') && !e.m.contact.includes('select-type')));
assert.ok(m({city:'東金市',mode:'day'}).some(e=>e.m.kind==='check'));
for (const path of ['dog-trainer/index.html','dog-trainer/chiba/index.html']) {
  const html=fs.readFileSync(path,'utf8');
  assert.equal((html.match(/id="first-lesson"/g)||[]).length,1);
  assert.ok(html.includes('id="ffRes"'));
  assert.ok(html.indexOf('/dog-trainer/first-lesson-data.js') < html.indexOf('/dog-trainer/first-lesson.js'));
}
assert.ok(!fs.readFileSync('dog-trainer/tokyo/index.html','utf8').includes('id="first-lesson"'));
console.log('初回料金・地域・月齢・確認が必要な条件・既存の一覧: OK');

// Exercise submit, render, adjustment and empty states without contacting any external endpoint.
const vm = require('node:vm');
const generated={window:{}};
vm.runInNewContext(fs.readFileSync('dog-trainer/first-lesson-data.js','utf8'),generated);
assert.deepEqual(JSON.parse(JSON.stringify(generated.window.trainerFirstLessonMenus)),menus);
const element = () => ({textContent:'', children:[], href:'', append(...x){this.children.push(...x);}, replaceChildren(...x){this.children=x;}, focus(){this.focused=true;}});
const events={}, status=element(), results=element(), button={disabled:true};
let request = {...defaults,city:'市原市'};
const form={addEventListener(n,fn){events[n]=fn;},reportValidity:()=>true,querySelector:()=>button};
const panel={querySelector(sel){return ({form,'.tc-status':status,'.tc-results':results,'.tc-data':{textContent:JSON.stringify(menus)}})[sel];}};
vm.runInNewContext(fs.readFileSync('dog-trainer/first-lesson.js','utf8'),{
  window:generated.window, document:{querySelector:()=>panel,createElement:element},
  FormData:class{[Symbol.iterator](){return Object.entries(request)[Symbol.iterator]();}}
});
assert.equal(button.disabled,false);
let prevented=false;
events.submit({preventDefault(){prevented=true;}});
assert.ok(prevented && status.focused);
assert.equal(results.children.length,1);
assert.ok(results.children[0].children.some(e=>e.textContent==='5,500円（税込）'));
assert.ok(results.children[0].children.some(e=>e.href==='https://i-onlywan.com/contact'));
events.input();
assert.equal(results.children.length,0);
request={...request,city:'other'};
events.submit({preventDefault(){}});
assert.match(status.textContent,/受け入れ不可という意味ではありません/);
console.log('フォームの比較・結果の表示・入力変更・結果なし: OK');

const sakura = m({city:'佐倉市',mode:'visit',weight:'50',issue:'bark'});
assert.ok(sakura.some(e=>e.m.id==='TC071-trial' && e.m.kind==='trial' && e.m.priceType==='base' && !e.unknown.includes('大型犬の受け入れ')));
assert.ok(sakura.some(e=>e.m.id==='TC090-counsel' && e.m.kind==='counsel' && e.unknown.includes('大型犬の受け入れ')));
assert.deepEqual(m({city:'船橋市',mode:'school'}).filter(e=>e.m.id.startsWith('T132-')).map(e=>e.m.price),['0円','3,300円']);
assert.ok(!m({city:'市原市',mode:'visit'}).some(e=>e.m.id==='TC071-trial'));

for (const city of ['木更津市','袖ケ浦市','君津市']) {
  const matched = m({city,mode:'visit'});
  assert.ok(matched.some(e=>e.m.id==='TC040-visit-trial' && e.m.priceType==='base'));
  assert.ok(!m({city,mode:'school'}).some(e=>e.m.id==='TC040-visit-trial'));
  for (const file of ['dog-trainer/index.html','dog-trainer/chiba/index.html'])
    assert.ok(fs.readFileSync(file,'utf8').includes('<option>'+city+'</option>'));
}
const move = age=>m({city:'船橋市',mode:'school',age}).filter(e=>e.m.name==='MoveOn').map(e=>e.m.price);
assert.deepEqual(move('5'),['18,800円（税込）']);
assert.deepEqual(move('6'),['29,800円（税込）']);
assert.ok(m({city:'千葉市',mode:'visit'}).some(e=>e.m.id==='T138-intro' && e.m.kind==='counsel' && e.m.checkAvailability));

const active = (req,id)=>m(req).find(e=>e.m.id===id);
assert.equal(active({city:'佐倉市',mode:'day'},'TC034-day-counsel').m.price,'0円（初回相談）');
assert.equal(active({city:'船橋市',mode:'school',age:'5'},'TC069-counsel-under6').m.price,'5,000円（税別）');
assert.ok(!active({city:'船橋市',mode:'school',age:'6'},'TC069-counsel-under6'));
assert.equal(active({city:'船橋市',mode:'school',age:'6'},'TC069-counsel-6plus').m.price,'7,500円（税別）');
assert.ok(active({city:'野田市',mode:'visit'},'TC003-visit-counsel'));
assert.ok(active({city:'成田市',mode:'visit'},'T022-visit-counsel').unknown.includes('現在の初回受付'));
assert.ok(active({city:'鎌ケ谷市',mode:'day'},'TC085-day-trial').m.first.includes('面談'));

assert.ok(active({city:'茂原市',mode:'visit'},'mobara-intro'));
assert.ok(!active({city:'茂原市',mode:'school'},'mobara-intro'));
assert.equal(active({city:'千葉市',mode:'school',age:'10'},'kaihin-puppy').m.price,'7,150円（税込）');
assert.ok(!active({city:'千葉市',mode:'school',age:'11'},'kaihin-puppy'));
assert.match(active({city:'千葉市',mode:'day'},'kaihin-day').m.first,/犬を預けるわけではありません/);
assert.equal(active({city:'松戸市',mode:'visit'},'T130-intro').m.introDetailsUnconfirmed,true);
assert.match(active({city:'成田市',mode:'visit'},'T130-intro').m.feeNote,/2027年1月1日/);
assert.equal(active({city:'船橋市',mode:'school'},'TC070-intro').m.introDetailsUnconfirmed,true);
assert.equal(active({city:'千葉市',mode:'school'},'TC030-gym-trial').m.price,'0円');
assert.equal(active({city:'市原市',mode:'visit'},'TC030-visit-intro').m.price,'6,600円（税込）');
for (const file of ['dog-trainer/index.html','dog-trainer/chiba/index.html'])
  assert.ok(fs.readFileSync(file,'utf8').includes('<option>茂原市</option>'));
request = {...defaults,city:'松戸市',mode:'visit'};
events.submit({preventDefault(){}});
assert.ok(results.children.some(c=>c.children.some(e=>e.textContent==='初回の内容は要確認')));
request = {...defaults,city:'千葉市',mode:'day'};
events.submit({preventDefault(){}});
assert.ok(results.children.some(c=>c.children.some(e=>e.textContent==='預かりの前に来院・千葉市')));
