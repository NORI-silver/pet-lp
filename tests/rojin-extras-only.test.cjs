// 老犬ホーム：追加分だけを載せた施設（R039）は、基本の料金があるように見せない。
//  1. 価格順の目印 data-yen を付けない（認知症対応の別途300円などを基本の金額として拾わない）。
//  2. しぼりこみの「料金を公開」を付けない（基本の料金は載っていない）。
//  3. 追加分の事実は消さない。カードに「追加でかかるお金」として出典つきで残る。
//  4. 基本の料金がある施設（R148）は、これまでどおり data-yen と「料金を公開」を持つ。
const fs = require("fs"), assert = require("assert");
const root = __dirname + "/..";
const J = JSON.parse(fs.readFileSync(root + "/tools/rojin.json", "utf8"));
const pages = [["", fs.readFileSync(root + "/rojin-home/index.html", "utf8")]];
for (const d of fs.readdirSync(root + "/rojin-home", { withFileTypes: true }))
  if (d.isDirectory() && fs.existsSync(root + "/rojin-home/" + d.name + "/index.html")) pages.push([d.name, fs.readFileSync(root + "/rojin-home/" + d.name + "/index.html", "utf8")]);
function instances(h, fid) {
  const out = [], rx = new RegExp('<div[^>]*data-fid="' + fid + '"[^>]*>', "g"); let m;
  while ((m = rx.exec(h))) { const nx = h.indexOf('<div class="emg-item', m.index + 10); out.push({ tag: m[0], body: h.slice(m.index, nx < 0 ? h.length : nx) }); }
  return out;
}
const extras = J.homes.filter(h => (h.facts || []).some(f => f.extra));
assert(extras.length >= 1, "追加分だけの事実（extra: true）を持つ施設がない");
let n = 0;
for (const h of extras) {
  assert(!(h.facts || []).some(f => f.k === "料金"), h.id + " は基本の料金の事実を持たない施設だけに extra を使う");
  for (const f of h.facts.filter(f => f.extra)) assert(f.src && f.checked, h.id + " 追加分の事実に出典・確認日がない");
  for (const [name, p] of pages) for (const c of instances(p, h.id)) {
    n++;
    assert(!/data-yen=/.test(c.tag), h.id + " " + (name || "national") + " に data-yen がある");
    assert(!/data-ft='?"?[^>]*料金を公開/.test(c.tag), h.id + " " + (name || "national") + " に「料金を公開」がある");
    assert(c.body.includes("追加でかかるお金"), h.id + " " + (name || "national") + " に追加分の行がない");
  }
}
assert(n >= 2, "カードが見つからない");
const base = J.homes.find(h => h.id === "R148");
if (base && base.facts.some(f => f.k === "料金" && f.yen)) for (const [name, p] of pages) for (const c of instances(p, "R148")) {
  assert(/data-yen="\d+"/.test(c.tag) && /料金を公開/.test(c.tag), "R148 " + (name || "national") + " は基本の料金の目印を保つ");
}
console.log("rojin-extras-only ok", n);
