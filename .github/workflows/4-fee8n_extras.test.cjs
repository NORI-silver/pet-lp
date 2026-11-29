// 老犬ホーム：追加分だけを載せた施設（R039）は、基本の料金があるように見せない。
//  1. 価格順の目印 data-yen を付けない（認知症対応の別途300円などを基本の金額として拾わない）。
//  2. しぼりこみの「料金を公開」を付けない（基本の料金は載っていない）。
//  3. 追加分の事実は消さない。カードに出典つきで残る。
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
    for (const f of h.facts.filter(f => f.extra)) assert(c.body.includes(f.v.slice(0, 12)), h.id + " " + (name || "national") + " に追加分の事実が残っていない");
  }
}
assert(n >= 2, "カードが見つからない");
const base = J.homes.find(h => h.id === "R148");
if (base && base.facts.some(f => f.k === "料金" && f.yen)) for (const [name, p] of pages) for (const c of instances(p, "R148")) {
  assert(/data-yen="\d+"/.test(c.tag) && /料金を公開/.test(c.tag), "R148 " + (name || "national") + " は基本の料金の目印を保つ");
}
console.log("rojin-extras-only ok", n);
// _yen_of の単体確認（合成データ。実在の施設ではない）：基本の金額（yen 整数）は、追加分の事実と並べても、順番に関係なく勝つ。
//  追加分（extra: true／料金以外の yen: null）だけの記録は基準なし。印のない事実は、これまでどおり文中の最小の円を拾う。
const cp = require("child_process");
const py = `
import sys, json
sys.path.insert(0, ${JSON.stringify(root + "/tools")})
import faccard
base = {"k": "料金", "v": "1か月 66,000円", "yen": 66000}
ext = {"k": "別料金", "v": "延長1時間200円、送迎300円", "extra": True}
nul = {"k": "受け入れ", "v": "認知症対応(別途300円)", "yen": None}
plain = {"k": "別料金", "v": "延長1時間500円"}
out = [
  faccard._yen_of({"facts": [ext, base]}), faccard._yen_of({"facts": [base, ext, nul]}), faccard._yen_of({"facts": [nul, ext, base]}),
  faccard._yen_of({"facts": [ext, nul]}), faccard._yen_of({"facts": [plain]}), faccard._yen_of({"facts": [plain, ext]}),
]
print(json.dumps(out))
`;
const got = JSON.parse(cp.execFileSync("python3", ["-c", py], { encoding: "utf8" }));
assert.deepStrictEqual(got, [66000, 66000, 66000, null, 500, 500], "_yen_of の合成確認: " + JSON.stringify(got));
console.log("rojin-extras-only _yen_of ok");
