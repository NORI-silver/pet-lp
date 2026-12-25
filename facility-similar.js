// 送る前に、似た施設にも一緒に問い合わせる（Nori 2026-12-25「スーモみたいに、フォーマット入力後でサブミットする前におすすめ類似事業者をサジェストして、一括で問い合わせできるように」）
// 同じ分野・このサイトから届けられる・いまの条件で表示されている施設を、近い順（同じ市区町村・同じ特長が多いほど前）に最大4つ。
// 最初からチェック済み。外せば送らない。送るのは1施設ずつ別のメール（会社にはほかの施設の名前は出さない。booking/Code.gs の extAsk_ の also）。
var MAX = 4, FAR_KM = 40;
function km(a, b){
  var la1 = +a.getAttribute("data-lat"), lo1 = +a.getAttribute("data-lng"), la2 = +b.getAttribute("data-lat"), lo2 = +b.getAttribute("data-lng");
  if (!la1 || !lo1 || !la2 || !lo2) return null;
  var r = Math.PI / 180, x = (lo2 - lo1) * r * Math.cos((la1 + la2) * r / 2), y = (la2 - la1) * r;
  return Math.sqrt(x * x + y * y) * 6371;
}
function tags(c){ return (c.getAttribute("data-ft") || "").split("|").filter(Boolean); }
function prefOf(c){ var s = c.closest("[data-pref]"); return s ? s.getAttribute("data-pref") : ""; }
export function pickSimilar(card, cat, canSend){
  var me = card.getAttribute("data-fid"), mine = tags(card), city = card.getAttribute("data-city") || "", pf = prefOf(card), seen = {}, out = [];
  seen[me] = 1;
  Array.prototype.forEach.call(document.querySelectorAll('[data-cat="' + cat + '"][data-fid]'), function(x){
    var id = x.getAttribute("data-fid");
    if (seen[id] || !x.isConnected || x.closest("[hidden]") || !canSend(x)) return;
    seen[id] = 1;
    var d = km(card, x), sameCity = city && x.getAttribute("data-city") === city;
    if (d == null) d = sameCity ? 3 : pf && prefOf(x) === pf ? 25 : 60;
    if (d > FAR_KM && !sameCity) return;
    var share = tags(x).filter(function(t){ return mine.indexOf(t) >= 0; });
    out.push({el: x, id: id, name: (x.getAttribute("data-name") || "").slice(0, 60), d: d, share: share, score: d - share.length * 2 - (sameCity ? 5 : 0)});
  });
  return out.sort(function(a, b){ return a.score - b.score; }).slice(0, MAX);
}
export function similarBox(card, cat, canSend, el, track, onChange){
  var list = pickSimilar(card, cat, canSend);
  if (!list.length) return null;
  var w = cat === "taxi" ? "会社" : "施設";
  var box = el("div", "fac-sim");
  box.append(el("p", "fac-sim-h", "似た" + w + "にも一緒に問い合わせませんか？"),
    el("p", "fac-sim-s", "同じ内容を、チェックした" + w + "にも1通ずつ送ります。お名前とメールは、申し込むまで伝えません。"));
  var boxes = [];
  list.forEach(function(it, i){
    var lab = el("label", "fac-sim-i"), cb = el("input"), tx = el("span", "fac-sim-t");
    cb.type = "checkbox"; cb.checked = true; cb.value = it.id; boxes.push([cb, it]);
    var ph = it.el.querySelector(".cs-ph img:not(.b)");
    if (ph) { var im = el("img"); im.src = ph.currentSrc || ph.src; im.alt = ""; im.loading = "lazy"; lab.append(cb, im); } else lab.append(cb, el("span", "fac-sim-np"));
    var loc = it.el.querySelector(".pc-loc");
    tx.append(el("b", "", it.name), el("small", "", (loc ? loc.textContent.trim() : it.el.getAttribute("data-city") || "")));
    var tg = (it.share.length ? it.share : tags(it.el)).slice(0, 2);
    if (tg.length) { var t = el("span", "fac-sim-g"); tg.forEach(function(g){ t.appendChild(el("i", "", g)); }); tx.appendChild(t); }
    lab.appendChild(tx);
    cb.addEventListener("change", function(){ track("similar_toggle", {cat: cat, id: it.id, on: cb.checked ? 1 : 0, rank: i + 1}); onChange && onChange(); });
    box.appendChild(lab);
  });
  track("similar_show", {cat: cat, id: card.getAttribute("data-fid") || "", n: list.length});
  return {node: box, picked: function(){ return boxes.filter(function(b){ return b[0].checked; }).map(function(b){ return [b[1].id, b[1].name]; }); }};
}
