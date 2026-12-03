// サイト名の決まり（Nori 2026-12-04「ペットシッターで検索してるのにタイトルにペットタクシーってなんで記載するの？以前も同様のしてきしてますよ」）
// タクシーの話でないページ（題名に「タクシー」がないページ）は、題名・og:title・og:site_name・構造化データのサイト名・下の名前に
// 「ペットタクシー」「ペットタクシー予約窓口」を出さない。どのページも「SHIOKONBU」をサイト名に使わない。
// 検索エンジンはサイト名をページの名前の出し方から読むので、タクシー以外のページでタクシーの名前を名乗らない（tools/portal.py）。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const SKIP=new Set(['.git','node_modules','tools','tests','docs','lib','img','sns','booking','go','print','ai-kit','find-data','rv']);
let n=0,bad=[];
function walk(d){ for(const f of fs.readdirSync(d,{withFileTypes:true})){ if(SKIP.has(f.name)) continue; const p=path.join(d,f.name);
  if(f.isDirectory()) walk(p); else if(f.name.endsWith('.html')) check(p); } }
function check(p){
  const h=fs.readFileSync(p,'utf8'); const t=(h.match(/<title>([^<]*)<\/title>/)||[])[1];
  if(!t || /http-equiv="refresh"/.test(h)) return; n++;
  const og=(h.match(/<meta property="og:site_name" content="([^"]*)"/)||[])[1]||'';
  const ogt=(h.match(/<meta property="og:title" content="([^"]*)"/)||[])[1]||'';
  const ws=[...h.matchAll(/"@type":\s*"WebSite"[^}]*?"name":\s*"([^"]*)"/g)].map(m=>m[1]).join(' ');
  const alt=[...h.matchAll(/"alternateName":\s*("[^"]*"|\[[^\]]*\])/g)].map(m=>m[1]).join(' ');
  if(/タクシー|SHIOKONBU/i.test(alt) && !/タクシー/.test(t)) bad.push(p+' alternateName names taxi/SHIOKONBU: '+alt);
  if(p==='index.html' && !/"@id":"https:\/\/pet\.shiokonbu\.com\/#website","name":"ペットのくらし窓口","alternateName":"くらし窓口"/.test(h)) bad.push('index.html WebSite name/alternateName missing');
  if(og!=='ペットのくらし窓口') bad.push(p+' og:site_name is '+og);
  const foot=(h.match(/<p>ペットのくらし窓口[^<]*<\/p>\s*<!--TRUST-->/)||[''])[0];
  if(/SHIOKONBU/i.test(t+og+ogt+ws)) bad.push(p+' uses SHIOKONBU as a name');
  if(/タクシー/.test(og+ws)) bad.push(p+' site name has タクシー: '+og+' '+ws);
  if(!/タクシー/.test(t) && /タクシー/.test(ogt+foot)) bad.push(p+' (not a taxi page) names the taxi service: '+(/タクシー/.test(ogt)?ogt:foot));
}
walk('.');
assert.ok(n>1000,'only '+n+' pages');
assert.deepEqual(bad.slice(0,20),[], bad.length+' pages break the site-name rule');
console.log('PASS: '+n+' pages use ペットのくらし窓口 as the site name; non-taxi pages do not name the taxi service');
