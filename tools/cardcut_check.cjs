// カードの文が途中で切れていないかを、スマホの幅で開いて確かめる（Nori 2026-11-30「カードの中の文章途中で切れてますけど」「ほとんどそうだよ。意味ない。全部直して」）。
// 切れている＝①文字が「…」で終わる ②画面で行数・幅を決めて隠している（line-clamp・text-overflow で中身がはみ出している）。
// 使い方：node tools/cardcut_check.cjs [ページのパス…]（なければ7分野の入口と県のページの見本）。1つでも切れていれば終わりのコードは 1。何も送らない。
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DEF = ['/pet-hotel/', '/pet-hotel/tokyo/', '/pet-sitter/', '/pet-sitter/kanagawa/', '/rojin-home/', '/rojin-home/chiba/',
  '/dog-trainer/', '/dog-trainer/aichi/', '/trimming/', '/trimming/saitama/', '/pet-detective/', '/dogrun/', '/dogrun/chiba/', '/dogrun/tokyo/',
  '/sougi/', '/sougi/tokyo/', '/hospital/tokyo/'];
const CARD = '.emg-item, .pc, .fc, .dr-card, .pd-card, .ux-c';
function serve() {
  const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' };
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0].split('#')[0]);
      let f = path.join(ROOT, p);
      if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(r);
    }).listen(0, () => res(s));
  });
}
(async () => {
  const pages = process.argv.slice(2).length ? process.argv.slice(2) : DEF;
  const srv = await serve(), port = srv.address().port;
  const b = await chromium.launch();
  let bad = 0;
  for (const u of pages) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.goto(`http://127.0.0.1:${port}${u}`, { waitUntil: 'load' }).catch(() => {});
    await p.waitForTimeout(600);
    const found = await p.evaluate((CARD) => {
      const out = [];
      for (const c of document.querySelectorAll(CARD)) {
        if (c.parentElement && c.parentElement.closest(CARD)) continue;
        for (const el of c.querySelectorAll('*')) {
          if (el.closest('details:not([open])') || el.closest('[hidden]')) continue;
          const st = getComputedStyle(el);
          if (st.display === 'none' || st.visibility === 'hidden') continue;
          if (/^(BUTTON|SUMMARY|IMG|SVG|svg|path|I)$/.test(el.tagName) || el.closest('summary, button, .fc-ph, .pc-ph, .ph, figure, .fc-src')) continue;
          const t = (el.innerText || '').trim();
          if (!t) continue;
          const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
          const clamp = st.webkitLineClamp && st.webkitLineClamp !== 'none';
          const cut = (clamp && el.scrollHeight > el.clientHeight + 2) || (st.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1);
          if (cut || (own && /…$/.test(t))) out.push((c.querySelector('a, b, h3, strong') || c).innerText.trim().slice(0, 20) + '｜' + t.replace(/\s+/g, ' ').slice(0, 60));
        }
      }
      return out;
    }, CARD);
    if (found.length) { bad += found.length; console.log(`${u} 切れている ${found.length}件`); for (const x of found.slice(0, 5)) console.log('   ' + x); }
    else console.log(`${u} OK`);
    await p.close();
  }
  await b.close(); srv.close();
  console.log(bad ? `切れている行 ${bad}件` : '切れている行 0件');
  process.exit(bad ? 1 : 0);
})();
