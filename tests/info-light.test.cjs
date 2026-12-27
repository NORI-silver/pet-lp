// 情報ページ（病院・ドッグラン・火葬・ホテルなど）の軽い型を守る（2026-11-08 戦略「施設ページは共通の重い部分を読み込まない軽い型に」）
// ・トップの重いJS（app.js）やフォームを読み込まない ・読み込むJSは決まった小さいものだけ ・ページ1枚の大きさに上限
// ・ペットタクシーへの案内（data-taxi-cta）を必ず持つ（tools/taxi_cta.py）
// 上限を超えたら、全国のページに全部の施設を並べず、県のページへのリンクにする（施設が増えたとき用）
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const DIRS=['hospital','dogrun','jichitai','sougi','pet-hotel','pet-sitter','trimming','dog-trainer','rojin-home','inu-yado','pet-yado','inu-cafe','hinan','joto'];
const ALLOW=new Set(['/ga.js','/cut.js','/reviews.js','/facility.js','/fit.js','/hosp.js','/find.js','/apply.js','/place.js','/jichitai/jc.js','/sheet.js','/fav.js']);  // sheet.js＝スマホのさがす箱を1本のバー＋条件の画面に（tools/sheet.js）  // jichitai/jc.js＝迷子・登録・飼えなくなったときの手順（tools/jichitai.js、tools/gen_maigo.py）  // place.js＝どこでの入力（県をいくつでも・市区町村の候補。tools/place.js）  // find.js＝共通のさがす箱（tools/uikit.py）  // hosp.js＝動物病院を自分の条件でさがす（tools/hosp_find.py）  // fit.js＝うちの子に合うところをさがす（tools/faccard.py）
const FIXED_JS=new Set(['/find-fixed-v3.js','/facility-fixed-v3.js']); // The isolated fixed-card clients use the same size and page limits.
const MAX_GZ=60*1024, MAX_INLINE=24*1024, MAX_JS=24*1024;
let pages=0, big=[0,''];
function walk(d){ for(const f of fs.readdirSync(d,{withFileTypes:true})){ const p=path.join(d,f.name); if(f.isDirectory()) walk(p); else if(f.name==='index.html') check(p); } }
function check(p){
  const h=fs.readFileSync(p,'utf8');
  if(/http-equiv="refresh"/.test(h)) return;  // 県のページへ移した病院の案内（tools/thin_hosp.py）
  if (p.startsWith('dog-trainer/')) assert.ok(!/id="first-lesson"|\/dog-trainer\/first-lesson[.-]/.test(h), p+' restores the removed first-lesson comparison');
  pages++;
  const gz=zlib.gzipSync(h,{level:9}).length; if(gz>big[0]) big=[gz,p];
  assert.ok(gz<=MAX_GZ, p+' is '+gz+' bytes gzipped (limit '+MAX_GZ+'): link to prefecture pages instead of listing everything');
  for(const m of h.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) assert.ok((ALLOW.has(m[1]) || (FIXED_JS.has(m[1]) && fs.existsSync('.'+m[1]))), p+' loads '+m[1]+' (info pages must not load the top page scripts)');
  for(const m of h.matchAll(/<script(?![^>]*\ssrc)[^>]*>([\s\S]*?)<\/script>/g)) assert.ok(Buffer.byteLength(m[1])<=MAX_INLINE, p+' has an inline script of '+Buffer.byteLength(m[1])+' bytes');
  assert.ok(!/id="petForm"/.test(h), p+' contains the booking form');
  assert.ok(/data-taxi-cta="/.test(h) || p==='sougi/index.html', p+' has no pet taxi button (tools/taxi_cta.py)');
}
DIRS.forEach(d=>{ if(fs.existsSync(d)) walk(d); });
for(const f of [...ALLOW,'/facility-form.js','/facility-similar.js',...[...FIXED_JS].filter(f=>fs.existsSync('.'+f))]){ const n=fs.statSync('.'+f).size; assert.ok(n<=MAX_JS, f+' is '+n+' bytes (limit '+MAX_JS+')'); }
assert.ok(pages>100, 'only '+pages+' info pages found');
console.log('PASS: '+pages+' info pages stay light (largest '+big[1]+' '+Math.round(big[0]/1024)+'KB gz)');
