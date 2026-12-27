// 押した条件のボタンの（N件）＝そのとき出ている結果の数、を全部の分野のページで実際にブラウザで押して確かめる。
// Nori 2026-11-30「選択すると件数がかわるのはなぜ？」「他のカテゴリも全部確認して」。前は押したボタンだけ「外したときの数」を出していた。
// 使い方：node tests/chip-count.browser.cjs（playwright と chromium が要る。CI では seo-check.yml が入れて動かす）
const http = require('http'), fs = require('fs'), path = require('path');
let chromium; try { ({chromium} = require('playwright')); } catch (e) { console.log('skip: playwright がない'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const PAGES = ['/dogrun/chiba/', '/dogrun/tokyo/', '/pet-hotel/tokyo/', '/dog-trainer/tokyo/', '/pet-sitter/tokyo/', '/rojin-home/tokyo/',
  '/sougi/tokyo/', '/trimming/tokyo/', '/hospital/tokyo/', '/hospital/chiba/', '/hospital/night/chiba/'];
const MAX = +process.env.CHIP_MAX || 8;
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png'};
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split(/[?#]/)[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'content-type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
// ページの中で：ボタンを集める・結果の数を読む
const SCAN = () => {
  const box = document.querySelector('.ux-box, [data-ffbox], #hfBox, .hf, [data-fp]') || document;
  const num = b => { const d = b.getAttribute('data-n'); if (d != null && d !== '') return +d; const m = (b.textContent || '').match(/（(\d+)[^）]*）\s*$/); return m ? +m[1] : null; };
  const vis = e => !!(e.offsetParent || e.getClientRects().length);
  const bs = [...document.querySelectorAll('button[aria-pressed]')].filter(b => vis(b) && num(b) != null);
  return bs.map((b, i) => { b.setAttribute('data-cc', i); return {i, t: (b.textContent || '').trim().slice(0, 40)}; });
};
const STATE = i => {
  const b = document.querySelector('[data-cc="' + i + '"]'); if (!b) return null;
  const d = b.getAttribute('data-n'), m = (b.textContent || '').match(/（(\d+)[^）]*）\s*$/);
  const n = d != null && d !== '' ? +d : (m ? +m[1] : null);
  let res = null, how = '';
  const hs = document.querySelector('#hfSum'), fn = document.querySelector('.fp-now');
  if (hs && /院/.test(hs.textContent)) { const x = hs.textContent.match(/合う病院\s*(\d+)院/); res = x ? +x[1] : null; how = 'hfSum'; }
  else if (fn && fn.textContent.trim()) { const x = fn.textContent.match(/合う\s*(\d+)件/) || fn.textContent.match(/(\d+)件/); res = x ? +x[1] : null; how = 'fp-now'; }
  else { res = [...document.querySelectorAll('[data-ffi]')].filter(e => !e.hidden && !e.closest('[hidden]') && !e.classList.contains('ux-unk')).length; how = 'data-ffi'; }
  return {pressed: b.getAttribute('aria-pressed'), n, res, how};
};
// 390px ではさがす箱が「1本のバー＋下から出るシート」になっている（sheet.js）。
// バーが無い・押しても開かない、は飛ばさず失敗にする（開かないと中の行も数も見えない）。
async function openSheet(p) {
  // さがす箱そのものが無いページ（病院の3ページ）にはバーもシートも無い。
  // 箱があるページではバーが必ず出て、押せば開くこと。無い・開かないは失敗。
  if (!(await p.locator('.ux-find[data-ff]').count())) return;
  const pill = p.locator('.sh-pill').first();
  await pill.waitFor({state: 'visible'});
  await pill.click();
  await p.locator('.ux-find[data-ff].sh-on').waitFor({state: 'visible'});
}
// カードのボタンはシートの下に隠れるので、条件を見たら閉じてから押す。
async function closeSheet(p) {
  await p.locator('.ux-find[data-ff].sh-on .sh-x').first().click();
  await p.locator('.ux-find[data-ff].sh-on').waitFor({state: 'detached'});
}
// The finder needs the same application row and native prefill with both inquiry clients.
async function askPrefill(base, b) {
  const assert = require('node:assert/strict');
  for (const [pg, client, checkDialog] of [
    ['/dog-trainer/nagano/', '/facility-fixed-v3.js', false],
    ['/trimming/osaka/', '/facility.js', true],
    ['/trimming/chiba/', '/facility-fixed-v3.js', true],
  ]) {
    const ctx = await b.newContext({viewport: {width: 390, height: 844}});
    try {
      let attemptedWrites = 0;
      ctx.setDefaultTimeout(5500);
      await ctx.route('**/*', r => {
        const q = r.request();
        if (q.method() !== 'GET') { attemptedWrites++; return r.abort(); }
        return new URL(q.url()).origin === base ? r.continue() : r.abort();
      });
      const p = await ctx.newPage();
      await p.goto(base + pg);
      await openSheet(p);
      assert.equal(await p.locator(`script[src="${client}"]`).count(), 1, `${pg} selected inquiry client`);
      assert.equal(await p.locator('script[src="/facility.js"], script[src="/facility-fixed-v3.js"]').count(), 1, `${pg} only one inquiry client`);
      const conditions = p.locator('[data-ff] .ap-r').filter({hasText: '申込みに使う条件'});
      await conditions.waitFor({state: 'visible'});
      assert.match(await conditions.locator('.ap-note').textContent(), /問い合わせのときにそのまま使います/);
      if (checkDialog) {
        const kg = p.locator('[data-ff]').getByRole('spinbutton', {name: '体重（kg）'});
        await kg.fill('8');
        await kg.press('Tab');
        await closeSheet(p);
        const open = p.locator('.fac-ask:visible').first();
        await open.waitFor({state: 'visible'});
        const dialog = p.locator('dialog.fac-dlg[open]');
        // Only the first open loads the native form module. Test the ordinary warm reopen.
        const close = dialog.getByRole('button', {name: '閉じる', exact: true});
        for (let i = 0; i < 2; i++) {
          await open.click();
          await dialog.waitFor({state: 'visible'});
          if (i === 1) await p.waitForFunction(() => document.querySelector('dialog.fac-dlg[open] #fac_dog')?.value === '8kg', {}, {timeout: 5500});
          await close.click();
          assert.equal(await dialog.count(), 0);
        }
      }
      assert.equal(attemptedWrites, 0, `${pg} no form requests`);
      console.log(pg, client, checkDialog ? 'application row and warmed dialog prefill passed (no send)' : 'application row passed');
    } finally { await ctx.close(); }
  }
}
(async () => {
  await new Promise(ok => srv.listen(0, ok));
  const base = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch(), bad = [];
  try { await askPrefill(base, b); }
  catch (err) { console.error(err); await b.close(); srv.close(); process.exit(1); }
  if (process.env.APPLY_PREFILL_ONLY === '1') { await b.close(); srv.close(); return; }
  let checked = 0;
  for (const pg of PAGES) {
    if (!fs.existsSync(path.join(ROOT, pg, 'index.html'))) { console.log('なし', pg); continue; }
    const ctx = await b.newContext({viewport: {width: 390, height: 844}}), p = await ctx.newPage();
    await p.route(u => !u.href.startsWith(base), r => r.abort());
    await p.goto(base + pg); await p.waitForTimeout(800); await openSheet(p);
    const list = (await p.evaluate(SCAN)).slice(0, MAX);
    for (const c of list) {
      await p.goto(base + pg); await p.waitForTimeout(600); await openSheet(p); await p.evaluate(SCAN);
      const btn = p.locator('[data-cc="' + c.i + '"]');
      if (!(await btn.count())) continue;
      const was = await btn.getAttribute('aria-pressed');
      if (was === 'true') continue; // はじめから押してあるもの（「指定なし」など）は見ない
      await p.evaluate(i => document.querySelector('[data-cc="' + i + '"]').click(), c.i); await p.waitForTimeout(400);
      const s = await p.evaluate(STATE, c.i);
      if (!s || s.pressed !== 'true' || s.n == null) continue;
      checked++;
      if (s.n !== s.res) bad.push(`${pg} 「${c.t}」：ボタン ${s.n} ／ 結果 ${s.res}（${s.how}）`);
    }
    console.log(pg, '見たボタン', list.length);
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log('押して確かめたボタン', checked, '件・食い違い', bad.length, '件');
  bad.forEach(x => console.log('NG', x));
  if (!checked) { console.log('NG ひとつも確かめられなかった'); process.exit(1); }
  process.exit(bad.length ? 1 : 0);
})();
