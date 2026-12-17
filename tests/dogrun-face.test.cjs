// D033（国営ひたち海浜公園の冬だけの特設ドッグラン）は、カードの面に今年度の期間を書く（2026年12月7日の公式の発表）
const fs = require('fs'), assert = require('assert');
for (const f of ['dogrun/index.html', 'dogrun/ibaraki/index.html']) {
  const h = fs.readFileSync(f, 'utf8');
  const i = h.search(/<(?:a|h3) class="ux-c-n"[^>]*>国営ひたち海浜公園 冬の特設ドッグラン/), a = h.lastIndexOf('<div class="ux-c', i), b = h.indexOf('くわしく見る', i);
  if (i < 0 && f === 'dogrun/index.html') continue; // 全国のページは県ごとに5か所まで（軽いページの上限）。D033 が出ないときは県のページだけを見る
  const blk = h.slice(a, b + 20);
  assert.ok(i > 0 && /2026年12月12日〜2027年3月7日/.test(blk) && !/未確認/.test(blk), f + ': D033 の面に今年度の期間を書く');
  assert.ok(!/class="ok">無料/.test(blk) && !/data-k="[^"]*(free|areadiv|bigonly)/.test(blk), f + ': D033 に無料・エリア分けの印は付けない');
}
console.log('dogrun-face ok');
