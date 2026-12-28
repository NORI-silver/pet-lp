// 写真が2枚以上のカードに、ドット（いま何枚目か）と左右の矢印（横にスワイプできる合図）を付ける。写真は全体のまま、切らない。
(function(){
  function dec(s){
    if (s.dataset.cd || s.children.length < 2) return;
    s.dataset.cd = 1;
    var w = document.createElement("div"), d = document.createElement("div"), n = s.children.length, i;
    w.className = "cs-ph-w"; s.parentNode.insertBefore(w, s); w.appendChild(s);
    d.className = "cs-ph-d"; d.setAttribute("aria-hidden", "true");
    for (i = 0; i < n; i++) d.appendChild(document.createElement("i"));
    function b(c, l, t){ var e = document.createElement("button"); e.type = "button"; e.className = "cs-ph-a " + c; e.setAttribute("aria-label", l); e.textContent = t;
      e.addEventListener("click", function(){ s.scrollBy({left: (c === "r" ? 1 : -1) * s.clientWidth, behavior: "smooth"}); }); return e; }
    w.appendChild(b("l", "前の写真", "‹")); w.appendChild(b("r", "次の写真", "›")); w.appendChild(d);
    function u(){ var k = Math.round(s.scrollLeft / s.clientWidth), j; for (j = 0; j < n; j++) d.children[j].className = j === k ? "on" : "";
      w.className = "cs-ph-w" + (k <= 0 ? " f" : "") + (k >= n - 1 ? " e" : ""); }
    s.addEventListener("scroll", u, {passive: true}); u();
  }
  // 全国ページの写真（data-n="5" ＝ _1〜_5 の5枚。1枚目は HTML に書いてある）。ぼかしの背景・2枚目以降・枚数の札をここで足す（ドット・矢印は下の dec が付ける）。
  function im(u, a, b){ var e = document.createElement("img"); e.src = u; e.loading = "lazy"; e.decoding = "async"; e.alt = b ? "" : a;
    if (b) { e.className = "b"; e.setAttribute("aria-hidden", "true"); } return e; }
  function fill(p){
    var n = +p.getAttribute("data-n"), s = p.querySelector(".cs-ph-s"), f = s && s.querySelector("img"), m = f && /^(.*_)1\.webp$/.exec(f.getAttribute("src")), k, i, e;
    p.removeAttribute("data-n"); if (!m || !(n >= 1 && n <= 5)) return;
    f.parentNode.insertBefore(im(f.getAttribute("src"), "", 1), f);
    for (k = 2; k <= n; k++) { i = document.createElement("i"); i.className = "cs-ph-i";
      i.appendChild(im(m[1] + k + ".webp", "", 1)); i.appendChild(im(m[1] + k + ".webp", (f.alt || "").replace(/1$/, k))); s.appendChild(i); }
    if (n > 1) { e = document.createElement("span"); e.className = "cs-ph-n"; e.setAttribute("aria-hidden", "true"); e.textContent = "📷 " + n; s.parentNode.insertBefore(e, s.nextSibling); }
  }
  function all(){ [].forEach.call(document.querySelectorAll(".cs-ph[data-n]"), fill); [].forEach.call(document.querySelectorAll(".cs-ph-s"), dec); }
  all();
  try { new MutationObserver(all).observe(document.documentElement, {childList: true, subtree: true}); } catch (x) {}
})();
// アクセス解析：見られたページと、よく使われる操作の数を集計する（お名前・連絡先・場所などの入力内容は送らない）。
// ID が空のときと、本番の pet.shiokonbu.com 以外（手元での確認など）では何もしない。
(function(){
  // 運営者の端末の印（2026-11-10 戦略担当）：一度 ?staff=1 で開くとこの端末を運営者と覚え、?staff=0 で解除。
  // 解析のイベントに staff=1 を付け、検索は需要の記録で「運営者」と分ける（index.html）。手元の確認でも覚える
  try {
    var st = new URLSearchParams(location.search).get("staff");
    if (st === "1") localStorage.setItem("petStaff", "1"); else if (st === "0") localStorage.removeItem("petStaff");
    window.PET_STAFF = localStorage.getItem("petStaff") === "1";
  } catch (e) { window.PET_STAFF = new URLSearchParams(location.search).get("staff") === "1"; }
  // 2つに送る（Nori 2026-11-03）：shiokonbu.com 全体（pet・hinata などのサブドメインも全部入る総合）と、pet.shiokonbu.com だけの「pet」。
  var IDS = ["G-ZYX17VBTWB", "G-3KGJ9VY12G"]; // 1つ目＝shiokonbu.com 総合（消さない）、2つ目＝pet だけ
  IDS = IDS.filter(function(x){ return x; });
  if (!IDS.length || location.hostname !== "pet.shiokonbu.com") return;
  window.dataLayer = window.dataLayer || [];
  // 問い合わせ（generate_lead）は「1人1回」で数える（2026-12-20 デザイン係・票 20261217-pet-02）。同じ端末から最初の問い合わせのあと
  // 24時間以内に送られた分は generate_lead_repeat に名前を変えて送る（中身は同じ）。キーイベントの数が同じ人の連打でふくらまないように。
  // 端末に覚えるのは最初に送った時刻と回数だけ（petLeadAt・petLeadN。お名前・連絡先・入力内容は覚えない・送らない）。lead_n＝その24時間の中で何回目か
  // 数字を見る係へ：このコードが公開された日から generate_lead は「1台24時間で1回」。前と比べるときは人数（totalUsers）で比べる。
  // 分野別（cat）・会社別の件数は generate_lead＋generate_lead_repeat の合計で見る（24時間以内に2つ目の分野へ送った人は repeat に入るため）
  var LEAD_GAP = 864e5;
  function args(){ return arguments; }
  window.gtag = function(){
    var a = arguments;
    // 受付失敗の集計は登録済みのイベント名で原因を分ける。サーバーの自由文は解析へ送らない。
    if (a[0] === "event" && (a[1] === "inquiry_fail" || a[1] === "ext_fail")) {
      var failure = a[2] || {}, external = a[1] === "ext_fail";
      var reason = String(failure.reason || failure.why || ""), category = "other";
      if (reason.indexOf("selection_") === 0) category = "selection";
      else if (["missing", "area", "datetime", "network", "too_late", "unknown"].indexOf(reason) !== -1) category = reason;
      var failureInfo = {cat: failure.cat || "taxi", from: failure.from || (external ? "ext" : "partner"), reason: category};
      if (external) failureInfo.why = category;
      if (failure.id) failureInfo.id = failure.id;
      dataLayer.push(args("event", a[1] + "_" + category, failureInfo));
      a = args("event", a[1], failureInfo);
    }
    if (a[0] === "event" && (a[1] === "inquiry_submit" || a[1] === "generate_lead") && a[2] && !a[2].cat && typeof a[2].companies === "number") {
      var taxiInfo = {}, key;
      for (key in a[2]) taxiInfo[key] = a[2][key];
      taxiInfo.cat = "taxi";
      taxiInfo.from = "partner";
      a = args("event", a[1], taxiInfo);
    }
    if (a[0] === "event" && a[1] === "generate_lead") {
      var now = Date.now(), at = 0, n = 0, p = {}, k;
      try { at = +localStorage.getItem("petLeadAt") || 0; n = +localStorage.getItem("petLeadN") || 0; } catch (e) {}
      if (!at || now - at >= LEAD_GAP) { at = now; n = 0; }
      n++;
      try { localStorage.setItem("petLeadAt", String(at)); localStorage.setItem("petLeadN", String(n)); } catch (e) {}
      for (k in (a[2] || {})) p[k] = a[2][k];
      p.lead_n = n;
      a = args("event", n > 1 ? "generate_lead_repeat" : "generate_lead", p);
    }
    dataLayer.push(a);
  };
  gtag("js", new Date());
  // URL の受付番号・署名・見本のリンクなどは送らない。広告の印（utm_…・gclid）だけ残す（2026-11-08）
  function clean(u){
    try {
      var x = new URL(u), q = new URLSearchParams();
      x.searchParams.forEach(function(v, k){ if (/^utm_/.test(k) || k === "gclid") q.append(k, v); });
      var t = q.toString();
      return x.origin + x.pathname + (t ? "?" + t : "");
    } catch (e) { return ""; }
  }
  var opt = {page_location: clean(location.href)};
  if (document.referrer) opt.page_referrer = clean(document.referrer);
  if (window.PET_STAFF) { gtag("set", {staff: "1"}); gtag("set", "user_properties", {staff: "1"}); opt.traffic_type = "internal"; }
  IDS.forEach(function(id){ gtag("config", id, opt); });
  var s = document.createElement("script"); s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + IDS[0];
  document.head.appendChild(s);
  // リターゲティング広告のタグ（Nori 2026-11-30「リタゲできるタグ埋めておいて」「Metaとグーグル広告とヤフー広告」）。
  // ID を入れた広告だけが動く（空なら何もしない）。運営者の端末・メールのリンクのページ（/go/）・URLに受付番号などが付いたページでは動かさない。
  // お名前・連絡先・入力内容は送らない。ページの表示を遅くしないよう、読み込みが終わってから入れる。送り先は個人情報の取り扱いの「5.」に書いてある
  var ADS = {
    google: "",      // Google 広告のタグのID（AW-…）。GA4 と Google 広告をつなぐだけでもリタゲはできる
    yahooSearch: "", // Yahoo!広告 検索広告のサイトリターゲティングのID（yahoo_sstag_id）
    yahooDisplay: "",// Yahoo!広告 ディスプレイ広告のサイトリターゲティングのID（yahoo_retargeting_id）
    meta: ""         // Meta のピクセルID（数字）
  };
  var adOk = !window.PET_STAFF && !/^\/go\//.test(location.pathname) && clean(location.href) === location.origin + location.pathname + location.search;
  window.petAdLead = function(){}; // 問い合わせを送れたとき（index.html の generate_lead）に呼ぶ
  if (adOk && (ADS.google || ADS.yahooSearch || ADS.yahooDisplay || ADS.meta)) {
    var leads = [];
    window.petAdLead = function(){ if (window.fbq) fbq("track", "Lead"); else leads.push(1); };
    var loadAds = function(){
      if (ADS.google) gtag("config", ADS.google, {page_location: opt.page_location});
      if (ADS.yahooSearch || ADS.yahooDisplay) {
        window.yjDataLayer = window.yjDataLayer || [];
        window.ytag = function(){ yjDataLayer.push(arguments); };
        ytag({type: "ycl_cookie"});
        if (ADS.yahooSearch) ytag({type: "yss_retargeting", config: {yahoo_sstag_id: ADS.yahooSearch, yahoo_sstag_custom_params: {}}});
        if (ADS.yahooDisplay) ytag({type: "yjad_retargeting", config: {yahoo_retargeting_id: ADS.yahooDisplay, yahoo_sstag_custom_params: {}}});
        var y = document.createElement("script"); y.async = true; y.src = "https://s.yimg.jp/images/listing/tool/cv/ytag.js"; document.head.appendChild(y);
      }
      if (ADS.meta) {
        var f = window.fbq = function(){ f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
        if (!window._fbq) window._fbq = f; f.push = f; f.loaded = true; f.version = "2.0"; f.queue = [];
        fbq("init", ADS.meta); fbq("track", "PageView");
        while (leads.length) { leads.pop(); fbq("track", "Lead"); }
        var m = document.createElement("script"); m.async = true; m.src = "https://connect.facebook.net/en_US/fbevents.js"; document.head.appendChild(m);
      }
    };
    var later = function(){ (window.requestIdleCallback || function(fn){ setTimeout(fn, 1500); })(loadAds, {timeout: 4000}); };
    if (document.readyState === "complete") later(); else addEventListener("load", later);
  }
  // 情報ページ（病院・ドッグランなど）からペットタクシーのフォームへ進んだ回数（2026-11-08 Nori「1と2」）。
  // data-taxi-cta のボタン（tools/taxi_cta.py）と、フォームのないページにあるフォームへのリンクを数える。入力内容は送らない
  document.addEventListener("click", function(e){
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || a.hasAttribute("data-ga")) return; // data-ga＝hosp.js・facility.js が自分で数えるリンク（二重に数えない。2026-11-16）
    var cta = a.getAttribute("data-taxi-cta"), href = a.getAttribute("href") || "";
    if (!cta) { if (document.getElementById("petForm") || !/#form$/.test(href)) return; cta = "link"; }
    gtag("event", "taxi_cta", {cta: cta, from: location.pathname.split("/")[1] || "top", transport_type: "beacon"});
  }, true);
  // 押したリンクがどの会社・施設か（集計で会社ごとに分けるため。カードの見出しか、リンクの文字）
  // 新しいカード（.ux-c＝ドッグランなど、.jc-card＝迷子の窓口、.fc＝施設、.hc＝病院）も見る。いちばん近い枠の名前を使う（2026-11-16）
  function nameOf(a){ var c = a.closest(".hc, .ux-c, .jc-card, .fc, .emg-item, .card, li, tr, article"), h = c && c.querySelector(".hc-n, .ux-c-n, .fc-name, .jc-hd b, b, h3, h4, strong"); return String((h ? h.textContent : a.textContent) || "").replace(/\s+/g, " ").replace(/\s*↗$/, "").trim().slice(0, 80); }
  // 緊急の搬送の会社の電話を押した回数（Nori 2026-11-10「すすめて！両方」）。番号は送らず、会社の名前とページだけ。
  // トップ・エリアページの緊急タブから病院・搬送の会社の公式サイトへ出た回数も official_site（cat=emergency, from=emg_tab）で数える
  document.addEventListener("click", function(e){
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || a.hasAttribute("data-ga")) return;
    var item = a.closest(".emg-item"), name = nameOf(a);
    var from = location.pathname.split("/")[1] || "top";
    if (/^tel:/i.test(a.getAttribute("href") || "")) { gtag("event", "tel_click", {cat: INFO.test(location.pathname) ? from : "emergency", company_name: name, from: from, transport_type: "beacon"}); return; }
    if (item && !INFO.test(location.pathname) && /^https?:$/.test(a.protocol) && a.host !== location.host && !/(^|\.)google\.|goo\.gl$/.test(a.hostname))
      gtag("event", "official_site", {cat: "emergency", host: a.hostname, company_name: name, from: "emg_tab", transport_type: "beacon"});
  }, true);
  // 情報ページから施設の公式サイトへ出た回数（2026-11-08 戦略「訪問を導線に」）。facility.js・hosp.js が自分で数えるリンクには data-ga が付いているので、ここでは数えない。
  // 施設のサイトには当サイトから来た印（utm）を付ける。役所のページ（jichitai）と地図・口コミのリンクには付けない。押した先の場所（ホスト名）とカテゴリだけ送る
  // 2026-11-16 計測漏れの点検：犬と泊まれる宿・カフェ・譲渡（保護団体・譲渡の窓口）も施設の公式サイトとして数える。
  // それ以外のページ（ガイド・避難など）から外のサイトへ出たリンクは outbound_link（送客には数えない）で数える。
  var INFO = /^\/(hospital|dogrun|jichitai|sougi|pet-hotel|pet-sitter|trimming|dog-trainer|rojin-home|emergency|inu-yado|pet-yado|inu-cafe|joto)\//, UTM = {hospital: 1, dogrun: 1, "pet-hotel": 1, trimming: 1, "rojin-home": 1, emergency: 1, "inu-yado": 1, "pet-yado": 1, "inu-cafe": 1};
  document.addEventListener("click", function(e){
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || !/^https?:$/.test(a.protocol) || a.host === location.host || /(^|\.)google\.|goo\.gl$/.test(a.hostname)) return;
    var cat = location.pathname.split("/")[1];
    // 宿のカードのようにページに最初から utm が付いたリンクも数える（前は utm 付き＝facility.js が数える、として飛ばしていたため宿の送客が0だった。2026-11-16）
    if (UTM[cat] && INFO.test(location.pathname) && !/utm_source=pet\.shiokonbu\.com/.test(a.href)) { try { var x = new URL(a.href); x.searchParams.set("utm_source", "pet.shiokonbu.com"); x.searchParams.set("utm_medium", "referral"); x.searchParams.set("utm_campaign", cat.replace(/-/g, "_") + "_list"); a.href = x.toString(); } catch (y) {} }
    if (a.hasAttribute("data-ga")) return;
    if (INFO.test(location.pathname)) { gtag("event", "official_site", {cat: cat, host: a.hostname, company_name: nameOf(a), from: "page", transport_type: "beacon"}); return; }
    // フォームのあるページ（トップ・エリア・市区）は候補カード（app.js）と緊急タブ（上）で数えている
    if (document.getElementById("petForm") || a.closest(".emg-item")) return;
    gtag("event", "outbound_link", {cat: cat || "top", host: a.hostname, from: "page", transport_type: "beacon"});
  }, true);
  // 問い合わせ画面のどの項目で止まるか（2026-12-22 デザイン係・票 20261222-pet-01）。画面を開いた合図（open_inquiry）から送信（inquiry_submit）までを外から見るだけで、画面と送信のしくみは変えない。
  // ask_field＝その項目を人が最初に入れたとき／ask_error＝足りなくて止まった項目ごと（どちらも画面を1回開くごとに各項目1回）／
  // ask_abandon＝送らずに閉じた・ほかの会社を開いた・ページを離れたとき1回（field_name＝最後に入れた項目。prefilled＝先に入っていた内容のまま、none＝何も入っていない）／
  // ask_return＝ask_abandon のあと、同じ画面に戻って送ったとき（同一項目のイベント数で ask_abandon−ask_return を集計。ユーザー数の差ではない）。
  // 送るのは項目の名前（field_name）・分野（cat）・施設のID だけ。入力した中身は送らない。ask_error は inquiry_invalid・ext_invalid の内訳なので足し合わせない
  /*ASK*/(function(){
    var ask = null, sessions = [], base = window.gtag, MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    function send(ev, name){ base("event", ev, {field_name: name, cat: ask.cat, id: ask.id, from: ask.from, transport_type: "beacon"}); }
    function inputs(){ return [].slice.call(ask.root.querySelectorAll("input,select,textarea")).filter(function(x){ return !isChoiceCheckbox(x); }); }
    function isChoiceCheckbox(el){ return el.type === "checkbox" && (ask.from === "ext" || !el.id); }
    function key(el){
      if (isChoiceCheckbox(el)) return "";
      var m = /^fac_(.+?)(_choices)?$/.exec(el.id || "");
      return m ? m[1] : el.type === "email" ? "email" : el.tagName === "TEXTAREA" ? "text" : el.tagName === "INPUT" ? "name" : "";
    }
    function once(ev, name){ if (name && !ask.done[ev + name]) { ask.done[ev + name] = 1; send(ev, name); } }
    function leave(){
      if (!ask || ask.left) return;
      ask.left = true;
      ask.abandonedField = ask.last || (inputs().some(function(x){ return x.tagName !== "TEXTAREA" && x.value; }) ? "prefilled" : "none");
      send("ask_abandon", ask.abandonedField);
    }
    function closed(s){ return !s.root.isConnected || (s.root.tagName === "DIALOG" ? !s.root.open : s.root.hidden); }
    function check(){ if (ask && closed(ask)) { leave(); ask = null; } sessions = sessions.filter(function(s){ return !closed(s); }); }
    function activate(s){ if (s === ask) return; leave(); ask = s; }
    function select(e){ var s = sessions.find(function(s){ return !closed(s) && s.root.contains(e.target); }); if (s) activate(s); }
    function touched(name){ if (name) { ask.last = name; once("ask_field", name); } }
    function open(p){
      leave(); ask = null;
      var root = null;
      if (p.from === "ext") [].forEach.call(document.querySelectorAll("[data-ext-id]"), function(c){ var b = c.querySelector(".ext-box"); if (!root && b && !b.hidden && c.getAttribute("data-ext-id") === p.id) root = b; });
      else root = document.querySelector("dialog.fac-dlg[open]");
      if (root && (p.from === "ext" || root.querySelector(".fac-send"))) {
        sessions = sessions.filter(function(s){ return s.root !== root; });
        ask = {root: root, cat: p.cat || "", id: p.id || "", from: p.from || "facility", done: {}, last: "", left: false};
        sessions.push(ask);
      }
    }
    function stopped(why){
      if (why === "contact") inputs().forEach(function(x){
        var k = key(x), v = x.value.trim();
        if (k === "name" && !v) once("ask_error", k);
        if (k === "email" && !MAIL.test(v)) once("ask_error", v ? "email_format" : k);
      });
      else if (why === "step1") [].forEach.call(ask.root.querySelectorAll(".fac-err"), function(x){ var q = x.closest("[data-question]"); once("ask_error", q ? q.getAttribute("data-question") : ""); });
      else if (why === "when") {
        var f = document.getElementById("petForm");
        if (!f || !f.elements) return;
        function missing(n){ return !f.elements[n] || !String(f.elements[n].value || "").trim(); }
        if (missing("pickup")) once("ask_error", "pickup");
        if (missing("date") || missing("hour")) once("ask_error", "date");
      }
    }
    window.gtag = function(){
      base.apply(this, arguments);
      if (arguments[0] !== "event") return;
      try {
        var ev = arguments[1], p = arguments[2] || {};
        if (ev === "open_inquiry") open(p);
        else if (ask && (ev === "inquiry_invalid" || ev === "ext_invalid")) stopped(p.why);
        else if (ev === "inquiry_submit") {
          var s = sessions.find(function(s){ return p.id === s.id && (p.from || "facility") === s.from && p.cat === s.cat; });
          if (s) { activate(s); if (ask.left) send("ask_return", ask.abandonedField); sessions = sessions.filter(function(x){ return x !== s; }); ask = null; }
        }
      } catch (x) {} // 計測の失敗で問い合わせを止めない
    };
    // 人が入れたときだけ（さがす欄の内容を apply.js が写した分は isTrusted が false なので数えない）
    function typed(e){ if (!e.isTrusted) return; select(e); if (ask && ask.root.contains(e.target) && e.target.value) touched(key(e.target)); }
    document.addEventListener("input", typed, true);
    document.addEventListener("change", typed, true);
    document.addEventListener("click", select, true);
    document.addEventListener("click", function(e){
      var c = ask && e.isTrusted && e.target.closest && e.target.closest("[data-choice]"), l = c && ask.root.contains(c) && c.closest(".fac-choice-list");
      if (l) touched(key(l));
      check();
    });
    document.addEventListener("close", check, true); // 画面を Esc・戻るで閉じたとき
    document.addEventListener("visibilitychange", function(){ if (document.visibilityState === "hidden") leave(); });
    window.addEventListener("pagehide", leave);
  })();/*ASK-END*/
})();

// AIエージェント向けの道具（WebMCP、webmcp.js）。対応したブラウザのときだけ読み込む。見るだけで、どこにも送らない。
(function(){
  if (!(document.modelContext || navigator.modelContext) || /^\/go\//.test(location.pathname)) return;
  var s = document.createElement("script"); s.defer = true; s.src = "/webmcp.js";
  document.head.appendChild(s);
})();
// 分野のメニュー（tools/portal.py の catbar）：いま見ている分野が画面の外なら、見える位置まで横に送る（2026-11-14）
(function(){
  function go(){var n=document.querySelector('.catbar .wrap'),a=n&&n.querySelector('[aria-current]');if(a&&a.offsetLeft+a.offsetWidth>n.clientWidth)n.scrollLeft=a.offsetLeft-20;}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
