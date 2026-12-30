// Preserve the original client/shard contract for old open tabs. Each new
// mount must point to a real versioned shard that differs only in marked rows.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const dirs=['pet-hotel','dog-trainer','trimming','pet-sitter','rojin-home'];
const find='/find-fixed-v3.js',fac='/facility-fixed-v3.js',ns='/find-data-v3/';
const read=f=>fs.readFileSync(f,'utf8'), load=f=>JSON.parse(read(f));
const active=fs.existsSync('.'+find);assert.equal(fs.existsSync('.'+fac),active,'versioned clients ship together');
const original=read('find.js');assert.ok(!original.includes('data-fcr-lazy'));assert.ok(!read('facility.js').includes('[data-fcr]'));
const expect=new Map();
if(fs.existsSync('tools/fixedcard_rows.json')) for(const r of load('tools/fixedcard_rows.json').rows) for(const [f] of r.appearances) if(f.startsWith('find-data/')) expect.set(f.replace('find-data/','find-data-v3/'),1+(expect.get(f.replace('find-data/','find-data-v3/'))||0));
const slugs=JSON.parse(original.match(/^var SLUG = (\{[^\n]*\});$/m)[1]);
const got=new Set();
const reverse=m=>m.replace(/<li class="([a-z]+)"><b>([^<]*)<\/b><span data-fcr="1">[^<]*<\/span><\/li>/g, '<li class="$1 uc"><b>$2</b><span><em>事業者に問い合わせ</em></span></li>');  // 見える札の文（tools/askbadge.py）
for(const cat of dirs){
  const national=read(cat+'/index.html');
  for(const m of national.matchAll(/<section class="emg-pref" data-pref="([^"]+)" data-fcr-lazy="([^"]+)"[^>]*>/g)){
    const uri=m[2];assert.equal(uri,ns+cat+'/'+slugs[m[1]]+'.json');assert.ok(!got.has(uri.slice(1)));got.add(uri.slice(1));
    const section=national.slice(m.index,national.indexOf('</section>',m.index));assert.match(section,/class="fr-more"/);
    assert.ok(national.includes('src="'+find+'"'));assert.ok(national.includes('src="'+fac+'"'));
  }
  const d='.'+ns+cat;if(!fs.existsSync(d))continue;
  for(const f of fs.readdirSync(d)){
    const file=path.join(d,f);assert.ok(got.has(file),'no unmounted shard: '+file);
    const old=read('find-data/'+cat+'/'+f), raw=read(file), obj=JSON.parse(raw);let n=0;
    for(const pair of obj.groups) pair[1]=pair[1].map(s=>{n+=(s.match(/data-fcr="1"/g)||[]).length; return reverse(s);});
    assert.equal(n,expect.get(file),file+' inventory');assert.equal(JSON.stringify(obj),old,file+' reverses byte-exactly to unversioned shard');
  }
}
assert.deepEqual([...got].sort(),[...expect.keys()].sort(),'each expected versioned shard has one national mount');
for(const f of got)assert.ok(fs.existsSync(f),'no missing marked shard: '+f);
console.log('PASS fixed-card versioned mounts and exact fallback assets:',got.size);
