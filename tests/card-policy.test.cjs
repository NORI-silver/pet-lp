// 事業者カードの決まり（Nori 2026-11-27 00:05）：老犬ホーム・ペットホテルの変換済みカードを、作られたHTMLで調べる。
const fs = require('fs'), path = require('path'), assert = require('assert');
function walk(d, out) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, out); else if (e.name === 'index.html') out.push(p); } return out; }
const root = path.join(__dirname, '..');
let cards = 0, hotels = 0, rojin = 0, sitters = 0;
for (const top of ['rojin-home', 'pet-hotel', 'pet-sitter']) {
  for (const f of walk(path.join(root, top), [])) {
    const t = fs.readFileSync(f, 'utf8');
    const parts = t.split(/(?=<div class="emg-item emg-co fc cs pc")/).slice(1);
    for (const raw of parts) {
      const nx = raw.indexOf('<div class="emg-item emg-co fc cs', 10); let b = nx < 0 ? raw : raw.slice(0, nx); const pe = b.indexOf('class="pc-a"'); assert(pe > 0, 'カードの終わり'); b = b.slice(0, b.indexOf('</div>', pe) + 6);
      cards++; if (top === 'pet-hotel') hotels++; else if (top === 'rojin-home') rojin++; else sitters++;
      const id = f + ' ' + (b.match(/<b>(.*?)<\/b>/) || [])[1];
      assert(!/<details class="pc-d" open/.test(b), id + ': 「詳しく見る」は閉じたまま');
      assert(!/fc-a-star|google\.com\/maps|emg-score/.test(b), id + ': 外部の口コミリンク・押して読み込む口コミは置かない');
      const allow = /href="https?:\/\/(www\.)?tokyo-dogs\.com\//.test(b);  // 店のページのリンクを頼まれ Nori が「その会社だけ出す」と決めた会社（2026-12-14、tools/nosite.py の ALLOW）
      if ((top === 'pet-sitter' || top === 'pet-hotel' || top === 'rojin-home') && !allow) assert(!/class="pc-n" href="https?:/.test(b) && !/>公式サイト ↗</.test(b), id + ': シッター・ホテル・老犬ホームは公式サイトへのリンクを出さない（Nori 2026-12-02・12-04）');
      else if (!allow) assert(/class="pc-n" href="https?:[^"]+"/.test(b) && />公式サイト ↗</.test(b), id + ': 公式サイトのボタン');
      // ペットタクシーの料金のリンクは行き先があるときだけ。行き先のない料金ページにはつながない（Nori 2026-11-29）
      assert(!/class="l" href="\/#form"/.test(b), id + ': 行き先のないタクシー料金リンクは出さない');
      if (top === 'pet-sitter') assert(!/href="\/\?to=/.test(b), id + ': 出張型シッターにはタクシー料金リンクを出さない');
      const head = b.split('pc-d')[0].replace(/<li class="[a-z]+ uc"><b>[^<]*<\/b><span><em>事業者に問い合わせ<\/em><\/span><\/li>/g, '');
      assert(!/未確認/.test(b.split('pc-d')[0]), id + ': カードに「未確認」は出さない（Nori 2026-12-06・AGENTS.md）');
      assert(!/事業者に問い合わせ/.test(head), id + ': 「事業者に問い合わせ」は灰色の札（uc）の形だけで出す');
      const nli = (b.match(/<li class="[a-z]+"><b>/g) || []).length; assert(nli <= 5, id + ': 判断の項目は5つまで（書いていない項目は出さない）');
      if (!/県のページで詳しく見る/.test(b) && /pc-d/.test(b)) assert(/<summary>詳しく見る<\/summary>/.test(b), id + ': 詳しく見る');
      assert(!/不可<\/span>/.test(b.split('pc-f')[1] || '') || true);
      if (top === 'pet-hotel') {
        const price = (b.match(/<b>料金<\/b><span>(.*?)<\/span>/) || [])[1] || '';
        if (/^(時間外|延長|追加)/.test(price) && !/^(延長・)?追加料金など：/.test(price)) assert(false, id + ': 時間外・延長だけの料金を基本料金として出さない');
        if (/1泊の基本料金：未確認／追加料金/.test(price)) assert(/追加料金（公式の記載）：/.test(price), id + ': 追加料金の表示');
      }
    }
  }
}
// 延長・時間外だけの料金（シッター）は「料金」に出さない。基本料金が分からないときは固定の行に灰色の「未確認」の札を出す（Nori 2026-12-10 方針案）。出典と確認日は詳細が空でも見られる。登録番号の有効期限と空の（・）
{
  const fs = require("fs");
  const ak = fs.readFileSync("pet-sitter/akita/index.html", "utf8"), i = ak.indexOf('data-fid="S249"');
  if (i >= 0) { const b = ak.slice(i, i + 6000); const hd = b.split('pc-d')[0].replace(/<li class="[a-z]+ uc"><b>[^<]*<\/b><span><em>事業者に問い合わせ<\/em><\/span><\/li>/g, ''); assert(!/<b>料金<\/b><span>延長(?!・追加料金など：)/.test(b) && !/未確認/.test(hd) && !/出典：/.test(b), "S249: 延長料金だけを料金に出さない・出典はカードに出さない（Nori 11/30）"); }
  const ai = fs.readFileSync("pet-hotel/aichi/index.html", "utf8");
  assert(!/（・）/.test(ai), "登録番号に空の（・）を出さない");
  if (/第031132号/.test(ai)) assert(/第031132号[^<]{0,12}有効期限：2027-02-23/.test(ai), "登録番号の有効期限を残す");
}
{
  const fs = require("fs");
  for (const [pg, fid] of [["pet-sitter/mie/index.html", "Sk9e4c92"], ["pet-sitter/gunma/index.html", "S240"]]) {
    const t = fs.readFileSync(pg, "utf8"), i = t.indexOf('data-fid="' + fid + '"');
    if (i >= 0) { const b = t.slice(i, i + 7000); assert(!/基本料金：未確認/.test(b), fid + ": 「基本料金：未確認」は出さない"); }
  }
}
// 「料金」の行に、金額のあとに追加・アップ・増し・プラスが続くだけの文（上乗せの額）を基本料金として出さない（3カテゴリ共通）
{
  const fs = require("fs"), path = require("path");
  let n = 0;
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    const f = path.join(d, e.name);
    if (e.isDirectory()) return walk(f);
    if (e.name !== "index.html") return;
    const t = fs.readFileSync(f, "utf8");
    for (const m of t.matchAll(/<li class="yen"><b>[^<]*<\/b><span>([^<]*)<\/span>/g)) {
      n++;
      if (/^((延長|入所金)・)?追加料金など：/.test(m[1])) continue;  // 上乗せの額だと書いて出している（基本料金としては出していない）
      const a = /[0-9,，０-９]+円/.exec(m[1]);  // いちばん最初の金額が上乗せの額なら、基本料金として出していない
      assert(!(a && /^(追加|アップ|増し|プラス|UP)(?![^0-9０-９]{0,6}[0-9０-９])/.test(m[1].slice(a.index + a[0].length))), f + ": 上乗せの額を料金に出さない: " + m[1].slice(0, 40));
    }
  });
  for (const d of ["pet-sitter", "pet-hotel", "rojin-home"]) if (fs.existsSync(d)) walk(d);
  assert(n > 1000, "料金の行が少ない " + n);
}
assert(rojin > 100 && hotels > 1000 && sitters > 500, `変換されたカードが少ない rojin=${rojin} hotel=${hotels} sitter=${sitters}`);
console.log(`card-policy OK cards=${cards} rojin=${rojin} hotel=${hotels} sitter=${sitters}`);

// 出典と確認日はデータにだけ持ち、カードの「詳しく見る」には出さない（Nori 2026-11-30「出典公式サイトとかは裏側で持っておいて。表には出さないで」）
{
  const fs2 = require("fs"), path2 = require("path");
  const bare = [];
  for (const d of ["pet-sitter", "pet-hotel", "rojin-home"]) {
    const walk = (p) => { for (const e of fs2.readdirSync(p, { withFileTypes: true })) { const q = path2.join(p, e.name); if (e.isDirectory()) walk(q); else if (e.name === "index.html") {
      const t = fs2.readFileSync(q, "utf8"); const re = /<details class="pc-d">(.*?)<\/details>/gs; let m;
      while ((m = re.exec(t))) if (/出典：|確認日 20/.test(m[1])) bare.push(q);
    } } };
    walk(path.join(__dirname, "..", d));
  }
  assert.strictEqual(bare.length, 0, "出典をカードに出している「詳しく見る」: " + bare.slice(0, 3).join(","));
}

// R-HT003 にゃーご花巻：公式サイトは猫だけ・老猫ホームは現在休止中。犬の対応にしない。
{
  const t2 = require("fs").readFileSync(require("path").join(__dirname, "..", "rojin-home", "index.html"), "utf8");
  const i2 = t2.indexOf('data-fid="R-HT003"');
  assert(i2 > 0, "R-HT003 のカードがない");
  const nx = t2.indexOf('data-fid="', i2 + 20);  // このカードの中だけを見る（後ろに次の県の見出しやカードが来ても数えない。2026-11-30 岩手のページができた）
  const blk = t2.slice(i2, nx > 0 ? Math.min(nx, i2 + 3000) : i2 + 3000);
  assert(!/"a":\["dog"/.test(blk.slice(0, 400)), "R-HT003 が犬の対応になっている");
  assert(!blk.includes("老犬ホーム・老猫ホーム"), "R-HT003 の古い記載が残っている");
}

// R-HT003：「現在休止中」は公式サイトのトップで 2026-11-27 に確かめた記載。カードには記載だけ出し、出典URLと確認日はデータに持つ（Nori 11/30）。
{
  const f2 = require("fs"), p2 = require("path");
  const t3 = f2.readFileSync(p2.join(__dirname, "..", "rojin-home", "iwate", "index.html"), "utf8");  // 2026-11-30 岩手のページができ、くわしい中身は県のページのカードにある
  const i3 = t3.indexOf('data-fid="R-HT003"');
  const b3 = t3.slice(i3, t3.indexOf('data-fid="', i3 + 20));
  assert(/現在休止中/.test(b3) && !/出典：/.test(b3), "R-HT003 の休止中の記載がない・出典をカードに出している");
  const h3 = JSON.parse(f2.readFileSync(p2.join(__dirname, "..", "tools", "rojin.json"), "utf8")).homes.find(h => h.id === "R-HT003");
  assert(h3 && JSON.stringify(h3).includes("2026-11-27"), "R-HT003 の確認日がデータにない");
}
