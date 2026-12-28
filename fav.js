/* 施設カードの ♡（お気に入り）。Nori 2026-12-27「airbnbのui/uxをとりいれたい」。
   元は tools/fav.js、tools/sheet.py が /fav.js に写してさがす箱のあるページに読み込ませる。
   ・カードの写真の右上（写真がなければ名前の右）に ♡。押すと赤くなって保存
   ・保存はこの端末の中だけ（localStorage の petFavs:v1。施設のID・名前・分野・市区町村・ページだけ。どこにも送らない）
   ・1件以上あると、画面の右下に「♡ 保存 N」。押すと保存した施設の一覧（分野ごと）が開き、そのカードへ飛べる */
(function(){
  "use strict";
  if (window._fav) return; window._fav = 1;
  var d = document, KEY = "petFavs:v1", LIMIT = 200;
  var CAT = {hotel: "ペットホテル", sitter: "シッター", trim: "トリミング", trainer: "しつけ", rojin: "老犬ホーム", sougi: "葬儀・火葬", detective: "ペット探偵", dogrun: "ドッグラン", hosp: "動物病院"};
  function el(t, c, x){ var e = d.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function read(){ try { var a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a.filter(function(x){ return x && typeof x.id === "string"; }) : []; } catch (e) { return []; } }
  function write(a){
    if (a.length > LIMIT) { window.alert("保存は200件までです。保存した施設を外してからお試しください。"); return false; }
    try { localStorage.setItem(KEY, JSON.stringify(a)); }
    catch (e) { window.alert("この端末に保存できませんでした。"); return false; }
    list = a;
    return true;
  }
  var list = read();
  function has(id){ return list.some(function(x){ return x.id === id; }); }

  var css = el("style");
  css.textContent =
    ".fv-h{position:absolute;top:8px;right:8px;z-index:3;width:38px;height:38px;border:0;border-radius:50%;background:rgba(255,255,255,.92);box-shadow:0 1px 4px rgba(0,0,0,.18);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}" +
    ".fv-h svg{display:block}" +
    ".fv-h[aria-pressed=true] path{fill:#ff385c;stroke:#ff385c}" +
    ".fv-h.fv-np{top:10px;right:10px}" +
    ".cs-ph.fv-on .cs-ph-n{right:auto;left:8px}" +
    ".fv-pop{animation:fvPop .3s ease}@keyframes fvPop{50%{transform:scale(1.25)}}" +
    ".fv-fab{position:fixed;right:14px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:900;display:flex;align-items:center;gap:6px;border:0;border-radius:999px;background:#222;color:#fff;font:inherit;font-weight:700;font-size:14px;padding:11px 16px;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer}" +
    ".fv-fab[hidden]{display:none}" +
    "html.sh-open .fv-fab{display:none}" +
    ".fv-ov{position:fixed;inset:0;z-index:1100;background:rgba(0,0,0,.4);display:flex;align-items:flex-end;justify-content:center}" +
    ".fv-pn{width:100%;max-width:560px;max-height:80vh;overflow-y:auto;background:#fff;border-radius:16px 16px 0 0;padding:0 18px calc(18px + env(safe-area-inset-bottom));animation:fvUp .22s ease-out}" +
    "@keyframes fvUp{from{transform:translateY(40px)}to{transform:none}}" +
    ".fv-hd{position:sticky;top:0;background:#fff;display:flex;align-items:center;justify-content:center;padding:14px 0;border-bottom:1px solid #eee;font-weight:700;font-size:16px;margin:0 -18px 6px}" +
    ".fv-x{position:absolute;left:10px;width:36px;height:36px;border:0;background:none;font-size:22px;cursor:pointer;color:#222}" +
    ".fv-g{margin:12px 0 4px;font-size:13px;font-weight:700;color:#6a6a6a}" +
    ".fv-i{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #f2f2f2}" +
    ".fv-i a{flex:1;min-width:0;color:#222;text-decoration:none}.fv-i a b{display:block;font-size:15px}.fv-i a small{display:block;font-size:12px;color:#6a6a6a}" +
    ".fv-rm{flex:none;border:1px solid #ddd;background:#fff;border-radius:999px;padding:6px 10px;font:inherit;font-size:12px;color:#444;cursor:pointer}" +
    ".fv-note{font-size:12px;color:#6a6a6a;margin:12px 0 0}";
  d.head.appendChild(css);

  var HEART = '<svg width="20" height="20" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 28c7-4.7 14-10 14-17 0-3.9-3.1-7-7-7-2.9 0-5.2 1.6-7 4-1.8-2.4-4.1-4-7-4-3.9 0-7 3.1-7 7 0 7 7 12.3 14 17z" fill="rgba(0,0,0,.45)" stroke="#fff" stroke-width="2.4"/></svg>';
  function info(it){
    var id = it.getAttribute("data-fid") || it.id;
    var nm = it.getAttribute("data-name") || "";
    var b = it.querySelector(".pc-n b, .pc-n, h3, b");
    if (b && b.textContent.trim()) nm = b.textContent.trim();
    return {id: id, n: nm.slice(0, 60), c: it.getAttribute("data-cat") || "", t: (it.getAttribute("data-city") || "").slice(0, 20),
      u: location.pathname + "#" + (it.id || "")};
  }
  function paintBtn(btn, on){ btn.setAttribute("aria-pressed", on ? "true" : "false"); btn.setAttribute("aria-label", on ? "保存をやめる" : "保存する"); }
  function add(it){
    if (it._fv) return;
    var id = it.getAttribute("data-fid");
    if (!id) return;
    it._fv = 1;
    var host = it.querySelector(".cs-ph") || it.querySelector(".ux-img"), btn = el("button", "fv-h");
    btn.type = "button"; btn.innerHTML = HEART;
    if (!host) { host = it; btn.classList.add("fv-np"); }
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    if (btn.classList.contains("fv-np")) { var top = it.querySelector(".pc-top"); if (top) top.style.paddingRight = "44px"; }
    paintBtn(btn, has(id));
    btn.addEventListener("click", function(e){
      e.preventDefault(); e.stopPropagation();
      list = read();
      var on = has(id);
      var next = on ? list.filter(function(x){ return x.id !== id; }) : [info(it)].concat(list);
      if (!write(next)) return;
      paintBtn(btn, !on);
      btn.classList.remove("fv-pop"); void btn.offsetWidth; if (!on) btn.classList.add("fv-pop");
      fab();
    });
    host.appendChild(btn); host.classList.add("fv-on");
  }
  function scan(root){ [].forEach.call((root || d).querySelectorAll("[data-ffi][data-fid]"), add); }

  var fb = el("button", "fv-fab"); fb.type = "button"; fb.hidden = true; d.body.appendChild(fb);
  function fab(){ var n = list.length; fb.hidden = !n; fb.innerHTML = '<svg width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 28c7-4.7 14-10 14-17 0-3.9-3.1-7-7-7-2.9 0-5.2 1.6-7 4-1.8-2.4-4.1-4-7-4-3.9 0-7 3.1-7 7 0 7 7 12.3 14 17z" fill="#ff385c"/></svg>'; fb.append("保存 " + n); }
  function panel(){
    list = read();
    var ov = el("div", "fv-ov"), pn = el("div", "fv-pn"), hd = el("div", "fv-hd", "保存した施設"), x = el("button", "fv-x", "×");
    x.type = "button"; x.setAttribute("aria-label", "閉じる"); hd.prepend(x); pn.append(hd);
    var groups = {};
    list.forEach(function(f){ (groups[f.c] = groups[f.c] || []).push(f); });
    Object.keys(groups).forEach(function(c){
      pn.append(el("p", "fv-g", CAT[c] || "そのほか"));
      groups[c].forEach(function(f){
        var row = el("div", "fv-i"), a = el("a"), rm = el("button", "fv-rm", "はずす");
        a.href = f.u || "#"; a.append(el("b", "", f.n || "施設"), el("small", "", f.t || ""));
        a.addEventListener("click", function(){ close(); });
        rm.type = "button";
        rm.addEventListener("click", function(){
          if (!write(read().filter(function(y){ return y.id !== f.id; }))) return;
          row.remove(); fab();
          [].forEach.call(d.querySelectorAll('[data-fid="' + f.id.replace(/"/g, "") + '"] .fv-h'), function(b){ paintBtn(b, false); });
          if (!list.length) close();
        });
        row.append(a, rm); pn.append(row);
      });
    });
    pn.append(el("p", "fv-note", "保存はこの端末の中だけです。ほかの人には見えません。"));
    ov.append(pn); d.body.append(ov);
    function close(){ ov.remove(); d.removeEventListener("keydown", esc); }
    function esc(e){ if (e.key === "Escape") close(); }
    x.addEventListener("click", close);
    ov.addEventListener("click", function(e){ if (e.target === ov) close(); });
    d.addEventListener("keydown", esc);
  }
  fb.addEventListener("click", panel);
  scan(); fab();
  new MutationObserver(function(ms){ ms.forEach(function(m){ [].forEach.call(m.addedNodes, function(n){ if (n.nodeType === 1) { if (n.matches && n.matches("[data-ffi][data-fid]")) add(n); else scan(n); } }); }); })
    .observe(d.body, {childList: true, subtree: true});
  window.addEventListener("storage", function(e){ if (e.key === KEY) { list = read(); fab(); [].forEach.call(d.querySelectorAll(".fv-h"), function(b){ var it = b.closest("[data-fid]"); if (it) paintBtn(b, has(it.getAttribute("data-fid"))); }); } });
})();
