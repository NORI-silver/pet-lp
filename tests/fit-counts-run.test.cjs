// fit.js を小さな偽のDOMで実際に動かして、数を確かめる（jsdom は使わない）。
// 守ること：①押したあとの「合う N件」「N件」＝そのボタンの data-n ②札の欄（.fc-fit）がないカードも数える
// ③前回「0件の地域」として隠した見出し（fr-empty）を戻してから数える。昔のfit.jsでは②③が0件になっていた。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class El{
  constructor(tag,attrs){this.tag=tag;this.attrs=Object.assign({},attrs);this.children=[];this.parentNode=null;this.listeners={};this._text='';this.hidden=!!(attrs&&attrs.hidden);this.cls=new Set((this.attrs.class||'').split(/\s+/).filter(Boolean));
    const self=this;this.classList={add:c=>self.cls.add(c),remove:c=>self.cls.delete(c),contains:c=>self.cls.has(c),toggle(c,on){const v=on===undefined?!self.cls.has(c):!!on;v?self.cls.add(c):self.cls.delete(c);return v;}};}
  get className(){return [...this.cls].join(' ');} set className(v){this.cls=new Set(String(v).split(/\s+/).filter(Boolean));}
  append(...k){k.forEach(x=>{if(typeof x==='string'){const t=new El('#text');t._text=x;x=t;}x.parentNode=this;this.children.push(x);});}
  appendChild(x){this.append(x);return x;}
  getAttribute(n){return n in this.attrs?this.attrs[n]:null;} setAttribute(n,v){this.attrs[n]=String(v);} hasAttribute(n){return n in this.attrs;}
  get textContent(){return this.tag==='#text'?this._text:(this._text+this.children.map(c=>c.textContent).join(''));}
  set textContent(v){this.children=[];this._text=String(v);}
  get nextSibling(){const p=this.parentNode;if(!p)return null;return p.children[p.children.indexOf(this)+1]||null;}
  insertBefore(n,ref){const p=this;const i0=p.children.indexOf(n);if(i0>=0)p.children.splice(i0,1);const i=ref?p.children.indexOf(ref):-1;if(i<0)p.children.push(n);else p.children.splice(i,0,n);n.parentNode=p;}
  closest(sel){let e=this;while(e){if(sel===".fp-btns button"&&e.tag==='button'&&e.parentNode&&e.parentNode.cls.has('fp-btns'))return e;if(sel===".emg-pref[hidden]"&&e.cls.has('emg-pref')&&e.hidden)return e;if(sel===".emg-pref"&&e.cls.has('emg-pref'))return e;e=e.parentNode;}return null;}
  get isConnected(){
    let root=this;
    while(root.parentNode)root=root.parentNode;
    return root.tag==='body';
  }
  get offsetParent(){let e=this;while(e){if(e.cls.has('fc-off')||e.cls.has('fc-hid')||e.cls.has('fr-empty')||e.hidden)return null;e=e.parentNode;}return {};}
  addEventListener(t,f){(this.listeners[t]=this.listeners[t]||[]).push(f);}
  click(){const ev={target:this};for(let e=this;e;e=e.parentNode)(e.listeners.click||[]).forEach(f=>f(ev));}
  walk(f){f(this);this.children.forEach(c=>c.walk&&c.walk(f));}
}
function build(cardsSpec,xButtons){
  const mk=(t,a)=>new El(t,a);
  const box=mk('div',{'data-fp':''}), doc=mk('body');
  const now=mk('p',{class:'fp-now'}); const fBtns=mk('div',{class:'fp-btns fp-ft','data-g':'f'}), xBtn=mk('div',{class:'fp-btns','data-g':'x'});
  const ft=[...new Set(cardsSpec.flatMap(c=>c.ft||[]))]; ft.forEach(v=>fBtns.append(mk('button',{'data-v':v,'aria-pressed':'false'})));
  xButtons.forEach(v=>xBtn.append(mk('button',{'data-v':v,'aria-pressed':'false'})));
  box.append(fBtns,xBtn,now); doc.append(box);
  const regions=[],cards=[];
  cardsSpec.forEach(c=>{let r=regions.find(x=>x.k===c.region);if(!r){const el=mk('div',{class:'fr'+(c.regionEmpty?' fr-empty':'')});r={k:c.region,el};regions.push(r);doc.append(el);}
    const card=mk('div',{class:'emg-item fc','data-ft':(c.ft||[]).join('|'),'data-fit':JSON.stringify(c.fit||{})});if(c.slot)card.append(mk('div',{class:'fc-fit'}));card.slotted=!!c.slot;r.el.append(card);cards.push(card);});
  const all=[];doc.walk(e=>all.push(e));
  const qa=(root,sel)=>{const out=[];root.walk(e=>{if(e===root)return;if(m(e,sel))out.push(e);});return out;};
  function m(e,sel){
    if(sel===".emg-item.fc")return e.cls.has('emg-item')&&e.cls.has('fc');
    if(sel===".fr")return e.cls.has('fr'); if(sel===".fr-empty")return e.cls.has('fr-empty');
    if(sel===".fp-btns button")return e.tag==='button'&&e.parentNode&&e.parentNode.cls.has('fp-btns');
    if(sel===".fp-btns[data-g=f] button")return e.tag==='button'&&e.parentNode&&e.parentNode.cls.has('fp-btns')&&e.parentNode.attrs['data-g']==='f';
    if(sel===".fc-fit")return e.cls.has('fc-fit'); if(sel===".fp-now")return e.cls.has('fp-now');
    if(sel==="SELECT")return false;
    return false;}
  function qs(root,sel){
    if(sel==='[data-fp]')return box;
    let g=sel.match(/^\[data-g="(\w)"\] \[data-v="([^"]*)"\]$/);if(g)return qa(root,'.fp-btns button').find(b=>b.parentNode.attrs['data-g']===g[1]&&b.attrs['data-v']===g[2])||null;
    if(sel==='#fp-size'||sel==='.fp-dog'||sel==='.fp-hide input')return null;
    return qa(root,sel)[0]||null;}
  const ln={querySelector:s=>qs(box,s),querySelectorAll:s=>qa(box,s)};
  Object.assign(box,{querySelector:s=>qs(box,s),querySelectorAll:s=>qa(box,s)});
  cards.forEach(c=>{c.querySelector=s=>qa(c,s)[0]||null;});
  regions.forEach(r=>{r.el.querySelectorAll=s=>qa(r.el,s);r.el.previousElementSibling=null;});
  const document={querySelector:s=>qs(doc,s),querySelectorAll:s=>qa(doc,s),createElement:t=>mk(t),head:mk('head'),addEventListener(){},};
  doc.querySelectorAll=document.querySelectorAll; box.querySelector=ln.querySelector;
  const win={gtag:null,innerWidth:1280,localStorage:{getItem:()=>null,setItem(){}}};
  const ctx=vm.createContext({document,window:win,localStorage:win.localStorage,setTimeout:()=>0,JSON,Object,Array,parseFloat,String});
  vm.runInContext(fs.readFileSync('fit.js','utf8'),ctx);
  const sumN=()=>{const t=now.textContent;const mm=t.match(/合う (\d+)件/)||t.match(/^(\d+)件/);return mm?+mm[1]:null;};
  const btn=v=>fBtns.children.find(b=>b.attrs['data-v']===v);
  return {box,now,btn,xb:v=>xBtn.children.find(b=>b.attrs['data-v']===v),fBtns,cards,sumN,regions};
}
const SPEC=[ // 3つの地域。札の欄がないカードも混ぜる。地域Cははじめから「0件の地域」として隠れている
  {region:'A',ft:['夜も','駐車場'],fit:{kg:200},slot:true},
  {region:'A',ft:['夜も'],fit:{kg:200}},
  {region:'B',ft:['駐車場'],fit:{kg:200}},
  {region:'B',ft:['夜も','駐車場'],fit:{kg:5}},
  {region:'C',ft:['夜も'],fit:{kg:200},regionEmpty:true},
];
test('label on each f button equals the count shown after clicking it (no pick, and with a size pick)', ()=>{
  for(const pick of [false,true]){
    const t=build(SPEC,['big']); if(pick)t.xb('big').click();
    for(const b of t.fBtns.children){
      const label=+b.getAttribute('data-n'); assert.ok(Number.isFinite(label),'data-n missing on '+b.attrs['data-v']);
      b.click(); assert.equal(t.sumN(),label,(pick?'with 大型犬 ':'')+b.attrs['data-v']+': label '+label+' but summary shows '+t.sumN()); b.click();
    }
  }
});
test('cards without a .fc-fit slot and cards in a region hidden last time are still counted', ()=>{
  const t=build(SPEC,['big']); t.xb('big').click();
  const n=+t.btn('夜も').getAttribute('data-n');
  assert.equal(n,3,'夜も should count A1(ok), A2, C1 (200kg307e3067OK) = 3, got '+n);
  t.btn('夜も').click(); assert.equal(t.sumN(),3,'summary after click');
});
test('a region emptied by an earlier click is un-hidden before counting (toggle on, off, then count)', ()=>{
  const t=build(SPEC,['big']); t.xb('big').click();
  t.btn('駐車場').click();                       // 地域C（夜もだけ）は0件になって隠れる
  assert.ok(t.regions.find(r=>r.k==='C').el.cls.has('fr-empty'),'region C should be hidden while 駐車場 is on');
  t.btn('駐車場').click();                       // もどす
  assert.equal(t.sumN(),4,'合う件数 after toggling back must count region C again (A1,A2,B1,C1 are ok; B2 is 5kg)');
  assert.equal(+t.btn('夜も').getAttribute('data-n'),3,'after toggling back, 夜も label must count region C again');
  t.btn('夜も').click(); assert.equal(t.sumN(),3,'summary after click');
});

test('受付対象外として取り除いたカードを再集計しない', ()=>{
  const t=build(SPEC,['big']);
  const removed=t.cards[0];
  const parent=removed.parentNode;
  parent.children.splice(parent.children.indexOf(removed),1);
  removed.parentNode=null;
  t.xb('big').click();
  assert.equal(t.sumN(),3);
  assert.equal(+t.btn('夜も').getAttribute('data-n'),2);
});
