/* さがす箱をスマホでは「1本のバー＋下から出る条件の画面」にする（Nori 2026-12-27「airbnbのui/uxをとりいれたい」）。
   元は tools/sheet.js、tools/sheet.py が /sheet.js に写してページに読み込ませる。
   find.js（さがす箱のしくみ）の中身には手を入れず、箱の置き場所と開け閉めだけを変える。
   ・いちばん上に「どこで・どの子・条件」の1本のバー（押すと条件の画面が開く）
   ・条件の画面は下から出る全画面。いちばん下に「◯件を表示」の大きなボタン
   ・バーはスクロールしても上に残る
   PC（幅821px以上）では今までどおり箱をそのまま出す。 */
(function(){
  "use strict";
  var box = document.querySelector(".ux-find[data-ff]");
  if (!box || box._sheet || !window.matchMedia || !matchMedia("(max-width:820px)").matches) return;
  box._sheet = 1;
  var d = document, unit = box.getAttribute("data-unit") || "件";
  var noun = box.getAttribute("data-noun") || "ところ";
  function el(t, c, x){ var e = d.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }

  var css = el("style");
  css.textContent =
    ".sh-bar{position:sticky;z-index:30;display:flex;gap:8px;align-items:center;margin:0 0 12px;padding:8px 0;background:#fff}" +
    ".sh-pill{flex:1;min-width:0;display:flex;align-items:center;gap:10px;border:1px solid #e4ddd5;border-radius:999px;background:#fff;padding:9px 16px;box-shadow:0 3px 12px rgba(0,0,0,.10);text-align:left;font:inherit;color:#222;cursor:pointer}" +
    ".sh-pill svg{flex:none}" +
    ".sh-pill span{display:block;min-width:0}" +
    ".sh-pill b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".sh-pill small{display:block;font-size:12px;color:#6a6a6a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".sh-fil{position:relative;flex:none;width:46px;height:46px;border:1px solid #e4ddd5;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}" +
    ".sh-fil i{position:absolute;top:-3px;right:-3px;min-width:18px;height:18px;padding:0 4px;border-radius:9px;background:#222;color:#fff;font:700 11px/18px sans-serif;font-style:normal}" +
    ".sh-fil i:empty{display:none}" +
    ".sh-out .ux-foot{margin:0 0 8px}" +
    "html.sh-open,html.sh-open body{overflow:hidden}" +
    ".ux-find.sh-sheet{display:none}" +
    ".ux-find.sh-sheet.sh-on{display:block;position:fixed;inset:0;z-index:1000;margin:0;border:0;border-radius:0;background:#fff;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:0 18px 110px;animation:shUp .22s ease-out}" +
    "@keyframes shUp{from{transform:translateY(40px);opacity:.4}to{transform:none;opacity:1}}" +
    ".sh-head{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:center;margin:0 -18px 6px;padding:14px 18px;background:#fff;border-bottom:1px solid #eee;font-weight:700;font-size:16px}" +
    ".sh-x{position:absolute;left:10px;top:50%;transform:translateY(-50%);width:36px;height:36px;border:0;border-radius:50%;background:none;font-size:22px;line-height:1;cursor:pointer;color:#222}" +
    ".sh-foot{position:fixed;left:0;right:0;bottom:0;z-index:1001;display:none;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px calc(12px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid #eee}" +
    "html.sh-open .sh-foot{display:flex}" +
    ".sh-clr{border:0;background:none;font:inherit;font-weight:700;text-decoration:underline;color:#222;padding:8px 4px;cursor:pointer}" +
    ".sh-go{flex:1;max-width:260px;border:0;border-radius:10px;background:#222;color:#fff;font:inherit;font-weight:700;font-size:16px;padding:14px 16px;cursor:pointer}" +
    ".ux-find.sh-sheet #ffGo{display:none}";
  d.head.appendChild(css);

  // 1本のバー
  var bar = el("div", "sh-bar"), pill = el("button", "sh-pill"), fil = el("button", "sh-fil");
  pill.type = fil.type = "button";
  pill.setAttribute("aria-label", "条件をえらぶ");
  fil.setAttribute("aria-label", "絞り込み");
  pill.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#222" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
  var txt = el("span"), t1 = el("b"), t2 = el("small");
  txt.append(t1, t2); pill.append(txt);
  fil.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#222" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>';
  var badge = el("i"); fil.append(badge);
  bar.append(pill, fil);

  // 結果の件数・「外す」の案内は箱の外（バーの下）に出す
  var out = el("div", "sh-out");
  var foot = box.querySelector(".ux-foot"), alt = d.getElementById("ffAlt");
  box.before(bar);
  bar.after(out);
  if (foot) out.append(foot);
  if (alt) out.append(alt);

  // 条件の画面
  box.classList.add("sh-sheet");
  var head = el("div", "sh-head", "条件をえらぶ"), x = el("button", "sh-x", "×");
  x.type = "button"; x.setAttribute("aria-label", "閉じる");
  head.prepend(x); box.prepend(head);
  var sf = el("div", "sh-foot"), clr = el("button", "sh-clr", "条件をクリア"), go = el("button", "sh-go");
  clr.type = go.type = "button";
  sf.append(clr, go); d.body.append(sf);

  function top(){
    var h = d.querySelector("header.top");
    bar.style.top = (h && getComputedStyle(h).position === "sticky" ? h.offsetHeight : 0) + "px";
  }
  function n(){
    var s = d.getElementById("ffSum"), m = s && /([\d,]+)\s*件/.exec(s.textContent || "");
    return m ? m[1] : null;
  }
  function pressed(){ return box.querySelectorAll('button[data-k][aria-pressed="true"]').length; }
  function where(){
    var cs = [].map.call(box.querySelectorAll("#ffPlace .pp-chip"), function(c){ return (c.textContent || "").replace(/[×✕]/g, "").trim(); }).filter(Boolean);
    var q = box.querySelector("#ffPlace .pp-in");
    if (q && q.value.trim()) cs.push(q.value.trim());
    return cs.join("・");
  }
  function paint(){
    var w = where(), k = pressed(), c = n();
    t1.textContent = w || "どこで探しますか？";
    t2.textContent = (k ? "条件" + k + "つ" : "どの子・条件をえらぶ") + (c != null ? "・" + c + unit : "");
    badge.textContent = k ? String(k) : "";
    go.textContent = c != null ? c + unit + "の" + noun + "を表示" : noun + "を表示";
  }
  var y0 = 0;
  function open(){
    y0 = window.scrollY;
    box.classList.add("sh-on"); d.documentElement.classList.add("sh-open");
    paint(); box.scrollTop = 0;
    if (window.gtag) gtag("event", "sheet_open", {cat: box.getAttribute("data-ff")});
  }
  function close(toRes){
    box.classList.remove("sh-on"); d.documentElement.classList.remove("sh-open");
    window.scrollTo(0, y0);
    paint();
    if (!toRes) return;
    var t = [].find.call(d.querySelectorAll("[data-ffi]:not([hidden])"), function(card){ return card.getClientRects().length; });
    t = t || d.getElementById("ffRes") || out;
    var off = (parseInt(bar.style.top, 10) || 0) + bar.offsetHeight + 8;
    window.scrollTo({top: Math.max(0, t.getBoundingClientRect().top + window.scrollY - off), behavior: "smooth"});
  }
  pill.addEventListener("click", open);
  fil.addEventListener("click", function(){ open(); var dt = box.querySelector(".ux-det"); if (dt) dt.open = true; });
  x.addEventListener("click", function(){ close(false); });
  go.addEventListener("click", function(){ if (window.ffApply) window.ffApply(false); close(true); });
  clr.addEventListener("click", function(){
    var near = d.getElementById("ffNear");
    if (near && near.value) {
      near.value = "";
      near.dispatchEvent(new Event("change", {bubbles:true}));
    }
    var b = d.getElementById("ffClear"); if (b && !b.hidden) b.click(); else { [].forEach.call(box.querySelectorAll('button[data-k][aria-pressed="true"]'), function(b){ b.click(); }); } paint(); });
  d.addEventListener("keydown", function(e){ if (e.key === "Escape" && box.classList.contains("sh-on")) close(false); });

  // 箱の中が変わったら（件数・場所・条件）バーとボタンの文字を直す
  var mo = new MutationObserver(function(){ clearTimeout(mo._t); mo._t = setTimeout(paint, 60); });
  mo.observe(box, {subtree: true, childList: true, attributes: true, attributeFilter: ["aria-pressed"]});
  var s = d.getElementById("ffSum"); if (s) mo.observe(s, {subtree: true, childList: true, characterData: true});
  box.addEventListener("input", paint);
  window.addEventListener("resize", top);
  top(); paint();
})();
