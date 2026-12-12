// 写真の種類（外観・室内・部屋・遊び場）のチップ。押すと、その種類の最初の写真へ移る（写真は隠さない・並べかえない）。
(function(){
  function go(box){
    var t = 0, s = box.previousElementSibling && box.previousElementSibling.querySelector(".cs-ph-s"), b = box.querySelectorAll("button"), i;
    if (!s || box.dataset.k) return; box.dataset.k = 1; box.className += " on";
    function mark(c){ for (i = 0; i < b.length; i++) b[i].setAttribute("aria-pressed", b[i].getAttribute("data-c") === c ? "true" : "false"); }
    for (i = 0; i < b.length; i++) b[i].addEventListener("click", function(){
      var c = this.getAttribute("data-c"), k = 0, j;
      if (c) for (j = 0; j < s.children.length; j++) if (s.children[j].getAttribute("data-c") === c) { k = j; break; }
      t = Date.now(); mark(c); s.scrollTo({left: k * s.clientWidth, behavior: "smooth"});
    });
    s.addEventListener("scroll", function(){
      if (Date.now() - t < 800) return;
      var e = s.children[Math.round(s.scrollLeft / s.clientWidth)], c = e && e.getAttribute("data-c") || "", on = box.querySelector('[aria-pressed="true"]');
      if (!on || on.getAttribute("data-c") !== c) mark(box.querySelector('[data-c="' + c + '"]') ? c : "");
    }, {passive: true});
  }
  [].forEach.call(document.querySelectorAll(".cs-ck"), go);
})();
