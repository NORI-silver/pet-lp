// 送る前に、似た施設にも一緒に問い合わせる（Nori 2026-12-25「スーモみたいに、フォーマット入力後でサブミットする前におすすめ類似事業者をサジェストして、一括で問い合わせできるように」）
// 同じ分野・このサイトから届けられる施設を、近い順（同じ市区町村・同じ都道府県・同じ特長が多い・いまの条件で表示されているほど前）に最大4つ。
// トリミングは条件を確認して選ぶ。他の分野は最初からチェック済み。外せば送らない。送るのは1施設ずつ別のメール（会社にはほかの施設の名前は出さない。booking/Code.gs の extAsk_ の also）。
var MAX = 4, FAR_KM = 40;
function tags(c){ return (c.getAttribute("data-ft") || "").split("|").filter(Boolean); }
function prefOf(c){ var s = c.closest("[data-pref]"); return s ? s.getAttribute("data-pref") : ""; }
var DATA = {};
function load(cat){ return DATA[cat] || (DATA[cat] = fetch("/sim/" + cat + ".json").then(function(r){ return r.ok ? r.json() : {}; }).catch(function(){ return {}; })); }
function geo(c){ var a = +c.getAttribute("data-lat"), b = +c.getAttribute("data-lng"); return a && b ? [a, b] : null; }
function dist(a, b){ var r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) * r / 2), y = (b[0] - a[0]) * r; return Math.sqrt(x * x + y * y) * 6371; }
// 分野の全ページから集めた「届けられる施設」（/sim/<分野>.json、tools/gen_similar.py）から選ぶ。全国の一覧のように、同じ画面に近くの施設がなくても出す
var TRIM_MODES = ["トリミングカー", "家の中で", "お店で（サロン）"];
export function pickSimilar(card, cat, canSend, data){
  var me = card.getAttribute("data-fid"), mine = tags(card), city = card.getAttribute("data-city") || "", g0 = geo(card), self = data[me] || [];
  var loc = (card.querySelector(".pc-loc") || {}).textContent || "";
  var prefs = (self[1] || []).slice(); [prefOf(card)].concat(Object.keys(PREF_NAMES).filter(function(p){ return loc.indexOf(p) === 0; })).forEach(function(p){ if (p && prefs.indexOf(p) < 0) prefs.push(p); });
  if (!g0 && self[4]) g0 = self[4];
  var want = prefs.filter(function(p){ return p !== "全国"; });
  if (!want.length) try { want = JSON.parse(localStorage.getItem("petPlaces") || "[]").map(function(x){ return x && x.p; }).filter(Boolean); } catch (e) {}
  var modes = cat === "trim" ? TRIM_MODES.filter(function(t){ return mine.indexOf(t) >= 0; }) : [];
  var out = [];
  Object.keys(data).forEach(function(id){
    if (id === me) return;
    var v = data[id], stub = {getAttribute: function(k){ return k === "data-cat" ? cat : k === "data-fid" ? id : null; }};
    if (!canSend(stub)) return;
    var el = document.querySelector('[data-cat="' + cat + '"][data-fid="' + id + '"]');
    if (el && el.closest("[hidden]")) el = null;
    if (cat === "detective") { // 探偵は来てくれる地域で：同じ県を先に、全国対応の会社はその後。ほかの地域だけの会社は出さない
      var d2 = v[1].some(function(p){ return want.indexOf(p) >= 0; }) ? 10 : v[1].indexOf("全国") >= 0 ? 30 : 0;
      if (!d2) return;
      out.push({id: id, v: v, el: el, share: [], score: d2 - (el ? 3 : 0)}); return;
    }
    var sameCity = city && v[2] === city, sharePref = v[1].some(function(p){ return prefs.indexOf(p) >= 0; }), d;
    if (g0 && v[4]) { d = dist(g0, v[4]); if (d > FAR_KM && !sameCity) return; }
    else if (sameCity) d = 3; else if (sharePref) d = 25;
    else return;
    if (cat === "trim") {
      if (modes.length && !modes.some(function(t){ return v[5].indexOf(t) >= 0; })) return;
      if (mine.indexOf("大型犬OK") >= 0 && v[5].indexOf("大型犬OK") < 0) return;
    }
    var share = v[5].filter(function(t){ return mine.indexOf(t) >= 0; });
    out.push({id: id, v: v, el: el, share: share, score: d - share.length * 2 - (sameCity ? 5 : 0) - (el ? 3 : 0)});
  });
  return out.sort(function(a, b){ return a.score - b.score; }).slice(0, MAX);
}
var PREF_NAMES = {"北海道":1,"青森県":1,"岩手県":1,"宮城県":1,"秋田県":1,"山形県":1,"福島県":1,"茨城県":1,"栃木県":1,"群馬県":1,"埼玉県":1,"千葉県":1,"東京都":1,"神奈川県":1,"新潟県":1,"富山県":1,"石川県":1,"福井県":1,"山梨県":1,"長野県":1,"岐阜県":1,"静岡県":1,"愛知県":1,"三重県":1,"滋賀県":1,"京都府":1,"大阪府":1,"兵庫県":1,"奈良県":1,"和歌山県":1,"鳥取県":1,"島根県":1,"岡山県":1,"広島県":1,"山口県":1,"徳島県":1,"香川県":1,"愛媛県":1,"高知県":1,"福岡県":1,"佐賀県":1,"長崎県":1,"熊本県":1,"大分県":1,"宮崎県":1,"鹿児島県":1,"沖縄県":1};
// 箱はすぐ返し（まだ隠したまま）、データが来たら中身を入れて onChange を呼ぶ
export function similarBox(card, cat, canSend, el, track, onChange){
  var w = cat === "taxi" ? "会社" : "施設", box = el("div", "fac-sim"), boxes = [];
  box.hidden = true;
  load(cat).then(function(data){
    var list = pickSimilar(card, cat, canSend, data);
    if (!list.length) return;
    box.append(el("p", "fac-sim-h", "似た" + w + "にも一緒に問い合わせませんか？"),
      el("p", "fac-sim-s", (cat === "trim" ? "対応地域・施術場所・体重の条件を確認し、希望する施設を選んでください。" : "") + "同じ内容を、チェックした" + w + "にも1通ずつ送ります。お名前とメールは、申し込むまで伝えません。"));
    list.forEach(function(it, i){
      var lab = el("label", "fac-sim-i"), cb = el("input"), tx = el("span", "fac-sim-t"), name = String(it.v[0]).slice(0, 60);
      cb.type = "checkbox"; cb.checked = cat !== "trim"; boxes.push([cb, it.id, name]);
      if (it.v[6]) { var im = el("img"); im.src = it.v[6]; im.alt = ""; im.loading = "lazy"; lab.append(cb, im); } else lab.append(cb, el("span", "fac-sim-np"));
      tx.append(el("b", "", name), el("small", "", it.v[3] || it.v[2] || it.v[1].join("・")));
      var tg = (it.share.length ? it.share : it.v[5]).slice(0, 2);
      if (tg.length) { var t = el("span", "fac-sim-g"); tg.forEach(function(g){ t.appendChild(el("i", "", g)); }); tx.appendChild(t); }
      lab.appendChild(tx);
      cb.addEventListener("change", function(){ track("similar_toggle", {cat: cat, id: it.id, on: cb.checked ? 1 : 0, rank: i + 1}); onChange && onChange(); });
      box.appendChild(lab);
    });
    box.hidden = false;
    track("similar_show", {cat: cat, id: card.getAttribute("data-fid") || "", n: list.length});
    onChange && onChange();
  });
  return {node: box, picked: function(){ return boxes.filter(function(b){ return b[0].checked; }).map(function(b){ return [b[1], b[2]]; }); }};
}
// 送ったあとの「ありがとうございました」の画面（Nori 2026-12-27「サブミットしたら、有難うございましたとかのthankyouページにしたら？」）
export function thanks(dlg, el, track, o){
  var res = (o.j && o.j.results) || null, names = [o.name].concat(o.picked.map(function(x){ return x[1]; }));
  if (res && res.length) names = res.filter(function(r){ return r.ok; }).map(function(r){ var x = o.picked.filter(function(p){ return p[0] === r.fid; })[0]; return x ? x[1] : o.name; });
  var sent = o.j && (res && res.length ? res.every(function(r){ return !r.ok || r.status === "sent"; }) : o.j.status === "sent");
  var f = el("div", "fac-thx"), ic = el("div", "fac-thx-ic", "✓"), ul = el("ul", "fac-thx-l"), ol = el("ol", "fac-thx-n");
  names.forEach(function(n){ ul.appendChild(el("li", "", n)); });
  [sent ? "施設に、条件だけ（お名前・メールは伏せて）お送りしました。" : "施設への送信を確かめたら、メールでお知らせします。",
   "お返事は " + (o.email || "ご入力のメールアドレス") + " にお届けします。",
   "お返事を見くらべて、申し込む施設を1つ選んでください。お名前とご連絡先は、そのときだけお伝えします。",
   "まだ予約は確定していません。"].forEach(function(t){ ol.appendChild(el("li", "", t)); });
  var cl = el("button", "fac-copy", "閉じる"); cl.type = "button"; cl.addEventListener("click", function(){ dlg.close(); });
  f.append(ic, el("h3", "", "お問い合わせありがとうございました"), el("p", "fac-thx-s", names.length + "つの施設にお問い合わせしました"), ul, el("p", "fac-thx-h", "このあと"), ol, cl);
  if (res && res.length) {
    var failed = res.filter(function(r){ return !r.ok; });
    if (failed.length) {
      var missing = failed.map(function(r){
        var item = o.picked.find(function(p){ return p[0] === r.fid; });
        return item ? item[1] : o.name;
      });
      ul.after(el("p", "fac-thx-s", "受け付けられなかった施設：" + missing.join("、")));
    }
  }
  dlg.classList.remove("fac-compact"); dlg.replaceChildren(f);
  try { cl.focus({preventScroll: true}); } catch (e) {}
  track("inquiry_thanks", {cat: o.cat, n: names.length});
}
