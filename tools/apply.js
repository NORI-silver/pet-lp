// [E] さがす箱に「申込みに要る条件」を足す（共通。tools/uikit.py が /apply.js に書き出す）。
// Nori 2026-11-29「しつけ、シッター、ホテル、火葬葬儀、探偵、老犬ホーム、トリミングについては、タクシー同様、申込みができるようにしたいので、申込みに必要な情報はフィルターに追加したい」。
// ・うちの子（動物・体重・頭数）は、箱にある条件のボタン（どの動物・大型犬・2頭以上）と同じにして、合う施設だけにしぼる（find.js の判定のまま）。
// ・日程・犬種・年齢などは、しぼりこみのデータがないので、問い合わせのときにそのまま使う（facility.js の問い合わせの欄に先に入れる）。
//   問い合わせの画面がない一覧（facility.js を読まないページ）では、使い道のない欄は出さない。
// ・入れた値はこの端末だけに覚える（petApply）。解析には送らない（押した欄の名前だけ apply_field）。
(function(){
  var box = document.querySelector("[data-ff]");
  if (!box || box.querySelector(".ap-r")) return;
  var cat = box.getAttribute("data-ff");
  // 分野ごとの欄：[しぼる欄に合わせるもの, 問い合わせに使うもの（[欄, 見出し]）]
  var CONF = {
    "sougi": [["pet", "kg"], [["day1", "見送りたい日"]]],
    "pet-sitter": [["pet", "n"], [["range", "お世話の日"], ["times"]]],
    "dog-trainer": [["kg"], [["breed"], ["age"], ["week"]]],
    "rojin-home": [["kg"], [["breed"], ["age"], ["start"]]],
    "trimming": [["pet", "kg"], [["breed"], ["day1", "希望の日"]]],
    "pet-hotel": [["pet", "kg", "n"], [["range", "預ける日〜迎える日"]]]
  };
  var c = CONF[cat]; if (!c) return;
  var ASK = !!document.querySelector('script[src="/facility.js"], script[src="/facility-fixed-v3.js"]') && !!document.querySelector(".emg-item[data-cat]");
  var KEY = "petApply", st = {};
  try { st = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (x) { st = {}; }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (x) {} }
  function el(t, cl, tx){ var n = document.createElement(t); if (cl) n.className = cl; if (tx != null) n.textContent = tx; return n; }
  function btn(k){ return box.querySelector('button[data-k="' + k + '"]'); }
  function press(k, on){ var b = btn(k); if (b && (b.getAttribute("aria-pressed") === "true") !== on) b.click(); }
  var PETS = [["", "どの子？"], ["dog", "犬"], ["cat", "猫"], ["small", "うさぎ・小動物"], ["bird", "小鳥・インコ"]];
  var PET_TX = {dog: "犬", cat: "猫", small: "うさぎ・小動物", bird: "小鳥・インコ"};
  var SEL = {
    n: ["頭数", [["", "何頭？"], ["1", "1頭"], ["2", "2頭"], ["3", "3頭以上"]]],
    times: ["1日の訪問", [["", "1日に何回？"], ["1日1回", "1日1回"], ["1日2回", "1日2回"], ["相談したい", "相談したい"]]],
    week: ["希望の曜日", [["", "いつがいい？"], ["平日", "平日"], ["土日・祝日", "土日・祝日"], ["どちらでも", "どちらでも"]]],
    start: ["いつから", [["", "いつから？"], ["今月から", "今月から"], ["来月から", "来月から"], ["2〜3か月のうちに", "2〜3か月のうちに"], ["まだ決めていない", "まだ決めていない"]]]
  };
  // 1行に並べる（.ux-w の select・input は幅いっぱいなので、ここだけ中身の幅に）
  var css = ".ux-find .ap-r .ux-w{align-items:center}.ux-find .ap-r .ux-w select,.ux-find .ap-r .ux-w input{flex:0 1 auto;width:auto;padding:8px;font-size:.9rem}" +
    ".ux-find .ap-r .ux-w input[type=number]{width:4.6em}.ux-find .ap-r .ux-w input[type=text]{width:10em}.ux-find .ap-r .ux-w input[type=date]{width:9.4em}.ap-kg{display:inline-flex;align-items:center;gap:4px;font-size:.88rem}.ap-note{flex-basis:100%;margin:0;font-size:.78rem;color:#6b5d52}";
  var sty = el("style"); sty.textContent = css; document.head.appendChild(sty);
  function track(f){ if (window.gtag) gtag("event", "apply_field", {cat: cat, f: f}); }
  function bind(inp, k, after){
    inp.value = st[k] || "";
    inp.addEventListener("change", function(){ st[k] = inp.value.trim(); save(); track(k); if (after) after(); });
  }
  function sel(k, opts, lab){ var s = el("select"); s.setAttribute("aria-label", lab); opts.forEach(function(o){ var op = el("option", "", o[1]); op.value = o[0]; s.appendChild(op); }); return s; }
  function field(k, lab){
    if (k === "pet") { var s = sel(k, PETS, "どの動物"); bind(s, "pet", syncPet); return s; }
    if (k === "kg") {
      var w = el("label", "ap-kg"), i = el("input"); i.type = "number"; i.min = "0.1"; i.max = "99"; i.step = "0.1"; i.inputMode = "decimal"; i.placeholder = "体重"; i.setAttribute("aria-label", "体重（kg）");
      bind(i, "kg", syncKg); w.append(i, document.createTextNode("kg")); return w;
    }
    if (k === "age") { var a = el("input"); a.type = "text"; a.maxLength = 20; a.placeholder = "年齢（例：14歳）"; a.setAttribute("aria-label", "年齢"); bind(a, "age"); return a; }
    if (k === "breed") { var b = el("input"); b.type = "text"; b.maxLength = 30; b.placeholder = "犬種（例：柴犬）"; b.setAttribute("aria-label", "犬種"); bind(b, "breed"); return b; }
    if (k === "day1") { var d = el("input"); d.type = "date"; d.setAttribute("aria-label", lab); bind(d, cat + ".day1", syncDay); return d; }
    if (k === "range") {
      var f = el("span", "ap-kg"), d1 = el("input"), d2 = el("input"); d1.type = d2.type = "date"; d1.setAttribute("aria-label", "はじめの日"); d2.setAttribute("aria-label", "おわりの日");
      bind(d1, cat + ".from"); bind(d2, cat + ".to"); f.append(d1, document.createTextNode("〜"), d2); return f;
    }
    if (SEL[k]) { var x = sel(k, SEL[k][1], SEL[k][0]); bind(x, cat + "." + k, k === "n" ? syncN : null); return x; }
    return null;
  }
  function row(label, nodes, note){
    var r = el("div", "ux-r ap-r"), w = el("div", "ux-w"); r.append(el("span", "ux-l", label), w);
    nodes.forEach(function(n){ if (n) w.appendChild(n); });
    if (note) w.appendChild(el("p", "ap-note", note));
    return r;
  }
  // しぼる欄に合わせる（箱にそのボタンがあるときだけ。ないときは問い合わせに使うだけ）
  function syncPet(){ var p = st.pet || ""; if (p) press("a:" + p, true); else PETS.forEach(function(o){ if (o[0]) press("a:" + o[0], false); }); }
  function syncKg(){ var kg = parseFloat(st.kg); if (!(kg > 0)) return; press("big", kg >= 25); if (kg >= 25 && !st.pet) press("a:dog", true); }
  function syncN(){ var n = +(st[cat + ".n"] || 0); if (n) press("multi", n >= 2); }
  function syncDay(){ // 今日・明日なら「当日も相談できる」に合わせる（葬儀）
    var v = st[cat + ".day1"]; if (!v || !btn("today")) return;
    var d = new Date(v + "T00:00"), t = new Date(); t.setHours(0, 0, 0, 0);
    press("today", (d - t) / 864e5 <= 1);
  }
  var first = box.querySelector(".ux-r");
  var r1 = row("うちの子", c[0].map(function(k){ return field(k); }).filter(Boolean));
  var askNodes = ASK ? c[1].map(function(a){ return field(a[0], a[1]); }).filter(Boolean) : [];
  var lab = c[1][0][1] || "申込みに使う条件";
  var r2 = askNodes.length ? row(lab, askNodes, "入れた条件は、問い合わせのときにそのまま使います。") : null;
  if (first && first.nextSibling) { first.parentNode.insertBefore(r1, first.nextSibling); if (r2) r1.parentNode.insertBefore(r2, r1.nextSibling); }
  else { box.insertBefore(r1, box.firstChild); if (r2) box.insertBefore(r2, r1.nextSibling); }
  // 前に入れた値を、しぼる欄にも合わせる（find.js が読み込まれてから）
  setTimeout(function(){ if (st.pet) syncPet(); syncKg(); syncN(); syncDay(); }, 400);

  // ── 問い合わせの画面（facility.js）に先に入れる ──
  function md(v){ var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v || ""); return m ? (+m[2]) + "月" + (+m[3]) + "日" : ""; }
  function on(k){ var b = btn(k); return !!(b && b.getAttribute("aria-pressed") === "true"); }
  function city(){ try { var ps = JSON.parse(localStorage.getItem("petPlaces") || "[]") || []; var p = Array.isArray(ps) && ps.find(function(x){ return x && x.c; }); return p ? p.p + p.c : ""; } catch (x) { return ""; } }
  function kgT(){ return st.kg ? st.kg + "kg" : ""; }
  function join(a, s){ return a.filter(Boolean).join(s || "・"); }
  function pre(fc){
    var pet = PET_TX[st.pet] || "", cy = city();
    if (fc === "sougi") return {animal: join([pet, st.breed]), weight: kgT(), date: md(st["sougi.day1"]), city: cy,
      plan: on("合同火葬") ? "合同火葬" : on("立ち会い") ? "個別火葬（立ち会い）" : on("個別火葬") ? "個別火葬（おまかせ）" : "",
      pick: on("お迎えまたは訪問火葬") ? "家まで来てほしい" : ""};
    if (fc === "sitter") { var n = st["pet-sitter.n"]; return {animal: pet ? pet + (n ? (n === "3" ? "3頭以上" : n + "頭") : "") : "", city: cy, times: st["pet-sitter.times"] || "",
      days: join([md(st["pet-sitter.from"]), md(st["pet-sitter.to"])], "〜")}; }
    if (fc === "trainer") return {dog: join([st.breed, st.age, kgT()]), city: cy, when: st["dog-trainer.week"] || "",
      style: on("出張・訪問") ? "家に来てほしい（出張）" : on("教室・グループ") ? "教室・グループに通いたい" : on("預かり訓練") ? "預かりのトレーニング" : on("オンライン") ? "オンライン" : ""};
    if (fc === "rojin") return {dog: join([st.breed, st.age, kgT()]), city: cy, when: st["rojin-home.start"] || "",
      state: join([on("bed") ? "寝たきり" : "", on("night") ? "夜鳴き・認知症がある" : "", on("med") ? "薬・持病がある" : "", on("care") ? "介護が必要" : ""], "、"),
      stay: on("long") ? "ずっと預けたい（終生）" : on("tempstay") ? "短い期間だけ" : ""};
    if (fc === "trim") return {dog: join([st.breed || pet, kgT()]), when: md(st["trimming.day1"])};
    return {};
  }
  function fill(){
    var dlg = document.querySelector("dialog.fac-dlg[open]");
    if (!dlg || dlg.getAttribute("data-ap") === "1") return;
    dlg.setAttribute("data-ap", "1");
    var card = document.querySelector(".emg-item[data-cat]"), fc = card ? card.getAttribute("data-cat") : "", v = pre(fc);
    Object.keys(v).forEach(function(k){
      var inp = dlg.querySelector("#fac_" + k); if (!inp || !v[k] || inp.value) return;
      if (inp.tagName === "SELECT" && ![].some.call(inp.options, function(o){ return o.value === v[k]; })) return;
      inp.value = v[k]; inp.dispatchEvent(new Event("input")); inp.dispatchEvent(new Event("change"));
    });
  }
  if (ASK) document.addEventListener("click", function(){ setTimeout(fill, 0); });
  document.addEventListener("close", function(ev){ if (ev.target && ev.target.classList && ev.target.classList.contains("fac-dlg")) ev.target.removeAttribute("data-ap"); }, true);
})();
