(function(){
function track(n, p){ if (window.gtag) gtag("event", n, p || {}); }
var CAMP = {sougi: "sougi_cards", sitter: "sitter_cards", trainer: "trainer_cards", rojin: "rojin_cards", trim: "trim_cards", hosp: "hospital_pages", inn: "inn_pages", cafe: "cafe_pages"};
var L = "わかるところだけ入れてください。";
var CONF = {
sougi: {
title: "火葬・霊園に問い合わせる",
lead: L,
fields: [["animal","動物の種類","text","例：犬（トイプードル）、猫"],["weight","体重","text","例：4kg"],["plan","希望の火葬", ["","個別火葬（立ち会い）","個別火葬（おまかせ）","合同火葬","まだ決めていない"]],["pick","お迎え", ["","家まで来てほしい","自分で連れて行く","まだ決めていない"]],["date","希望の日にち","text","例：11月10日の午前"],["city","お住まいの市区町村","text","例：さいたま市浦和区"],["memo","そのほか","text","例：お骨は持ち帰りたい"]],
head: "ペットの火葬について教えてください。",
tail: "料金と、ご都合のよい日時を教えていただけますか。"
},
sitter: {
title: "ペットシッターに問い合わせる",
lead: L,
fields: [["animal","動物の種類と頭数","text","例：猫2匹"],["days","お世話をしてほしい日","text","例：12月28日〜1月3日"],["times","1日の訪問", ["","1日1回","1日2回","相談したい"]],["care","お世話の内容","text","例：ごはん・トイレ・薬"],["city","お住まいの市区町村","text","例：世田谷区"],["meet","打ち合わせの希望日","text","例：12月中旬の土日"],["memo","そのほか","text","例：鍵は手渡ししたい"]],
head: "ペットシッターをお願いしたいです。",
tail: "対応していただけるかと、料金を教えていただけますか。"
},
trainer: {
title: "しつけ教室に問い合わせる",
lead: L,
fields: [["dog","犬種と年齢","text","例：柴犬・1歳"],["worry","困っていること","text","例：散歩で引っぱる、来客にほえる"],["style","希望の形", ["","家に来てほしい（出張）","教室・グループに通いたい","預かりのトレーニング","オンライン","まだ決めていない"]],["city","お住まいの市区町村","text","例：名古屋市千種区"],["when","希望の曜日・時間","text","例：土日の午前"],["memo","そのほか","text",""]],
head: "犬のトレーニングについて相談したいです。",
tail: "受けていただけるかと、料金を教えていただけますか。"
},
rojin: {
title: "老犬ホームに問い合わせる", lead: L,
fields: [["dog","犬種・年齢・体重","text","例：柴犬・15歳・9kg"],["state","いまの様子","text","例：歩けるが夜鳴きがある"],["stay","希望の預け方", ["","ずっと預けたい（終生）","短い期間だけ","見学したい","まだ決めていない"]],["when","いつごろから","text","例：来年1月から"],["city","お住まいの市区町村","text","例：横浜市港北区"],["memo","そのほか","text",""]],
head: "老犬ホームについて相談したいです。", tail: "受け入れていただけるかと、料金・見学の日程を教えていただけますか。"
},
detective: {
title: "ペット探偵に問い合わせる", lead: L,
fields: [["animal","いなくなった子","text","例：猫（茶トラ・オス・5歳）"],["feature","目印","text","例：赤い首輪・しっぽが短い"],["city","いなくなった場所（市区町村・町名まで）","text","例：世田谷区上野毛"],["date","いついなくなったか","text","例：12月1日の夜"],["state","そのときの様子","text","例：玄関から外に出た"],["memo","そのほか","text",""]],
head: "迷子になったペットをさがしてほしいです。", tail: "お受けいただけるかと、料金・いつから動けるかを教えていただけますか。"
},
hotel: {
title: "ペットホテルに問い合わせる", lead: L,
fields: [["animal","動物・体重・頭数","text","例：柴犬・10kg・1匹"],["days","預けたい日","text","例：12月28日〜1月3日"],["memo","そのほか","text","例：薬を飲んでいる"]],
head: "ペットホテルに預けたいです。", tail: "空きと料金を教えていただけますか。"
},
trim: {
title: "トリミングサロンに問い合わせる", lead: L,
fields: [["dog","犬種・体重","text","例：トイプードル・3kg"],["menu","希望のメニュー","text","例：シャンプーとカット"],["when","希望の日時","text","例：12月の土曜の午前"],["memo","そのほか","text","例：シニアで長く立てない"]],
head: "トリミングの予約について教えてください。", tail: "空いている日時と料金を教えていただけますか。"
}
};
var ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M6.5 12.5l3.6 3.6 7.4-7.6" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var st = document.createElement("link"); st.rel = "stylesheet"; st.href = "/facility.css?v=5"; document.head.appendChild(st);

function siteUrl(u, cat){
try { var x = new URL(u); x.searchParams.set("utm_source", "pet.shiokonbu.com"); x.searchParams.set("utm_medium", "referral"); x.searchParams.set("utm_campaign", CAMP[cat] || "info_cards"); return x.toString(); } catch (e) { return u; }
}
function prefOf(card){ var s = card.closest("[data-pref]"); return s ? s.getAttribute("data-pref") : ""; }
function el(tag, cls, text){ var x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; }
var NOSITE = {sougi: 1, trainer: 1, sitter: 1, trim: 1, detective: 1, rojin: 1, hotel: 1};
var EXT = {on: false, ids: {}};
function staff(){ try { return localStorage.getItem("petStaff") === "1"; } catch (e) { return false; } }
function extOk(cat, fid){ return !!fid && (EXT.on || staff()) && (EXT.no || []).indexOf(fid) < 0 && (EXT.off || []).indexOf(fid) < 0 && (EXT.all || (EXT.ids[cat] || []).indexOf(fid) >= 0); }
function canSend(card){ return card.getAttribute("data-partner") === "1" || extOk(card.getAttribute("data-cat"), card.getAttribute("data-fid")); }

// 申し込みを行き止まりにしない（Nori 2026-12-23「申し込みが受け付けられない状態を撲滅」）：この施設に届けられないときは、同じ内容でほかの施設に1タップで聞ける
function askChain(x){
var me = x.card.getAttribute("data-fid") || "", tried = [me], ms = x.ms, sd = x.sd, alt = x.alt;
var send = function(fid, fname){
var o = fid !== me, tp = {cat: x.cat, id: fid, pref: prefOf(x.card), from: o ? "facility_alt" : "facility"};
track("inquiry_submit", tp);
fetch(x.GAS, {method: "POST", body: new URLSearchParams(x.body(fid, fname, o))}).then(function(r){ return r.json(); }).then(function(j){
if (j && j.ok) { alt.hidden = true; ms.textContent = j.results ? j.count + "施設にお問い合わせしました。お返事はメールでお知らせします。予約は未確定です。" : x.partner && !o ? "送信しました。お返事はメールでお知らせします。申込みまでは確定しません。" : j.status === "sent" ? (o ? fname : "施設") + "へ送信しました。予約は未確定です。" : (o ? fname + "への問い合わせを" : "") + "受け付けました。施設への送信は未確認です。予約は未確定です。" + (x.cat === "hotel" ? "お急ぎならほかの施設もご検討ください。" : ""); track("generate_lead", tp); if (x.done) x.done(j, o ? fname : ""); return; }
var why = String(j && j.error || "unknown").slice(0, 40), nx = x.alts.filter(function(a){ return tried.indexOf(a) < 0; })[0];
track("inquiry_fail", {cat: x.cat, id: fid, from: tp.from, reason: why});
if (why === "too_late") { sd.disabled = false; ms.textContent = "希望日時までにお返事が間に合わないため送れません。日時を先にしてお試しください。"; return; }
if (/^(missing|busy|unknown)$/.test(why)) { sd.disabled = false; ms.textContent = x.err; return; }
if (!nx) { sd.disabled = false; ms.textContent = "このページに、ほかにお届けできる施設がありません。地域や条件を変えてさがしてください。"; return; }
ms.textContent = fname + "には、いまお届けできません。同じ内容のまま、ほかの施設に聞けます。";
alt.textContent = "同じ内容で「" + x.names[nx] + "」に問い合わせる（無料）"; alt.hidden = false;
alt.onclick = function(){ alt.hidden = true; tried.push(nx); ms.textContent = "送っています…"; send(nx, x.names[nx]); };
}).catch(function(){ track("inquiry_fail", {cat: x.cat, id: fid, from: tp.from, reason: "network"}); sd.disabled = false; ms.textContent = x.err; });
};
send(me, x.name);
}

var formModule;
function openAsk(card, button){
if (button.disabled) return;
button.disabled = true;
if (!formModule) formModule = import("/facility-form.js?v=8");
formModule.then(function(m){
m.openAsk(card, {CONF: CONF, NOSITE: NOSITE, extOk: extOk, canSend: canSend,
  track: track, siteUrl: siteUrl, hostOf: hostOf, prefOf: prefOf, el: el, askChain: askChain});
button.disabled = false;
}).catch(function(){
formModule = null;
button.disabled = false;
var note = button.nextElementSibling;
if (!note || !note.classList.contains("fac-form-error")) {
note = el("span", "fac-form-error", "フォームを開けませんでした。ページを読み直してください。");
note.setAttribute("role", "status");
button.after(note);
}
});
}
function hostOf(u){ try { return new URL(u, location.href).hostname; } catch (e) { return ""; } }
var cards = Array.prototype.slice.call(document.querySelectorAll(".emg-item[data-cat], .pd-card[data-cat]"));
if (!cards.length) return;
var extReady = false;
function askBtns(){
cards.forEach(function(card){
var cat = card.getAttribute("data-cat");
// このサイトから申し込めないカードは出さない（Nori 2026-12-23「申し込みが受け付けられない状態を撲滅」）。送り先の一覧を読めたときだけ
if (extReady && NOSITE[cat] && CONF[cat] && !canSend(card)) { var g = card.closest(".fr"); card.remove(); if (g) { var n = g.querySelectorAll("[data-cat]").length, sm = g.querySelector(".fr-h small"); if (!n) g.remove(); else if (sm) sm.textContent = n + "件"; } return; }
if (!NOSITE[cat] || !CONF[cat] || card.querySelector(".fac-ask") || !canSend(card)) return;
var slot = card.querySelector(".ux-c-a"), q = el("button", "fac-ask", "このサイトから問い合わせる"); q.type = "button"; { var sm = el("small", "", "1分・無料・電話不要"); sm.style.cssText = "display:block;font-weight:600;font-size:.74rem;opacity:.95;margin-top:2px"; q.appendChild(sm); }
q.style.cssText = "border:0;border-radius:999px;background:var(--o,#e67e22);color:#fff;font-weight:800;padding:10px 8px;font-size:.88rem;font-family:inherit;cursor:pointer;width:100%";
q.addEventListener("click", function(){ openAsk(card, this); });
if (slot) { slot.insertBefore(q, slot.firstChild); if (slot.children.length === 1) slot.style.gridTemplateColumns = "1fr"; }
else { var r = el("div", "fac-act"); r.appendChild(q); card.appendChild(r); }
});
}
function has(c){ return !!c.querySelector(".fac-ask"); }
function showHotelAvailability(){
if (!extReady || !location.pathname.startsWith("/pet-hotel/")) return;
document.querySelectorAll(".emg-pref").forEach(function(section){
var heading = section.querySelector("h2, h4");
if (!heading) return;
var count = section.querySelectorAll('.emg-item[data-cat="hotel"] .fac-ask').length;
var info = section.querySelector(".hotel-ask-count");
if (!info && section.previousElementSibling && section.previousElementSibling.matches(".hotel-ask-count")) info = section.previousElementSibling;
if (!info) {
info = el("p", "hotel-ask-count");
}
if (count || heading.tagName === "H4") heading.after(info);
else section.before(info);
info.textContent = (count ? "見出しは掲載総数です。" : "") + "このサイトから問い合わせできるホテルは " + count + " 件です。";
if (!count && heading.tagName !== "H4") {
// 市区町村と都道府県の両方で受付が0件でも、全国一覧へ直接進める。
var regions = document.querySelectorAll('.crumb a[href^="/pet-hotel/"]');
Array.from(regions).reverse().forEach(function(region){
var link = el("a", "", region.textContent + (region.pathname === "/pet-hotel/" ? "を探す" : "のホテルを探す"));
link.href = region.href;
info.append(" ", link);
});
}
});
}
function askDone(){ var n0 = cards.length; askBtns(); showHotelAvailability(); cards = cards.filter(function(c){ return c.isConnected; }); if (cards.length < n0 && window.ffApply) try { ffApply(false); } catch (e) {} var ps = []; cards.forEach(function(c){ if (ps.indexOf(c.parentNode) < 0) ps.push(c.parentNode); }); ps.forEach(function(p){ var cs = cards.filter(function(c){ return c.parentNode === p; }), e = cs[cs.length - 1].nextSibling; cs.filter(has).concat(cs.filter(function(c){ return !has(c); })).forEach(function(c){ p.insertBefore(c, e); }); }); }
try { fetch("/ext-ids.json", {cache: "no-cache"}).then(function(r){ return r.json(); }).then(function(j){ if (j && j.ids) { EXT = j; extReady = !!j.on; } askDone(); }).catch(askDone); } catch (e) { askDone(); }
var mt; new MutationObserver(function(){ clearTimeout(mt); mt = setTimeout(function(){ var n = Array.prototype.slice.call(document.querySelectorAll(".emg-item[data-cat], .pd-card[data-cat]")); if (n.some(function(c){ return cards.indexOf(c) < 0; })) { cards = n; askDone(); } }, 60); }).observe(document.body, {childList: true, subtree: true});
cards.forEach(function(card){
var cat = card.getAttribute("data-cat"), fid = card.getAttribute("data-fid") || "";
var a = card.querySelector("a[href^='http']"), href = a ? a.getAttribute("href") : "";
if (href) { card.setAttribute("data-site", href); a.setAttribute("data-ga", ""); a.href = siteUrl(href, cat); a.addEventListener("click", function(){ track("official_site", {company_name: (card.getAttribute("data-name") || "").slice(0, 80), host: hostOf(href), cat: cat, id: fid, pref: prefOf(card), from: "name"}); }); }
if (!card.getAttribute("data-name") && a) card.setAttribute("data-name", (a.textContent || "").trim());
if (card.getAttribute("data-partner") === "1" && a) {
var ic = el("span", "fac-ic"); ic.setAttribute("role", "img"); ic.setAttribute("aria-label", "このサイトから問い合わせできる事業者"); ic.title = "このサイトから問い合わせできる事業者"; ic.innerHTML = ICON;
var b = a.querySelector("b") || a; b.insertBefore(ic, b.firstChild);
}
var acts = card.querySelector(".fc-acts"), row = el("div", "fac-act"), pca = card.querySelector(".pc-a");
if (pca) {
var pb = pca.querySelector("a[href^='http']"), pt = card.querySelector(".pc-go a"), nm = (card.getAttribute("data-name") || "").slice(0, 80);
if (pb && href) { pb.setAttribute("data-ga", ""); pb.href = siteUrl(href, cat); pb.addEventListener("click", function(){ track("official_site", {company_name: nm, host: hostOf(href), cat: cat, id: fid, pref: prefOf(card), from: "button"}); }); }
if (pt) { pt.setAttribute("data-ga", ""); pt.addEventListener("click", function(){ track("facility_taxi", {cat: cat, id: fid, pref: prefOf(card)}); }); }
if (CONF[cat] && !NOSITE[cat]) { var pq = el("button", "pc-ask", "問い合わせ文"); pq.setAttribute("aria-label", "問い合わせ文をつくる"); pq.type = "button"; pq.addEventListener("click", function(){ openAsk(card, this); }); pca.appendChild(pq); }
return;
}
if (href) { var s = el("a", "fac-site", acts ? "公式サイト ↗" : "公式サイトを見る ↗"); s.setAttribute("data-ga", ""); s.href = siteUrl(href, cat); s.target = "_blank"; s.rel = "noopener"; s.addEventListener("click", function(){ track("official_site", {company_name: (card.getAttribute("data-name") || "").slice(0, 80), host: hostOf(href), cat: cat, id: fid, pref: prefOf(card), from: "button"}); }); row.appendChild(s); }
if (CONF[cat] && !NOSITE[cat]) { var q = el("button", acts ? "fc-a fc-a-note" : "", acts ? "問い合わせ文" : "問い合わせ文をつくる"); if (acts) q.setAttribute("aria-label", "問い合わせ文をつくる"); q.type = "button"; q.addEventListener("click", function(){ openAsk(card, this); }); row.appendChild(q); }
var to = card.getAttribute("data-to");
if (to && !card.querySelector(".emg-taxi:not(.fc-a-info)")) {
var tl = (card.getAttribute("data-to-label") || "ここ") + "までのペットタクシーの料金をくらべる";
var t = el("a", acts ? "fac-taxi fc-a fc-a-car" : "fac-taxi", acts ? "ここまでペットタクシーで行く（料金の目安）" : tl + " →"); if (acts) t.setAttribute("aria-label", tl);
var pf = prefOf(card);
t.href = "/?" + (pf ? "pref=" + encodeURIComponent(pf) + "&" : "") + "to=" + encodeURIComponent(to) + "#form";
t.setAttribute("data-ga", "");
t.addEventListener("click", function(){ track("facility_taxi", {cat: cat, id: fid, pref: pf}); });
row.appendChild(t);
}
if (acts) acts.insertBefore(row, acts.firstChild); else card.appendChild(row);
});

var box = document.querySelector("[data-fac-chips]");
if (!box) return;
var cat0 = cards[0].getAttribute("data-cat"), on = {};
var labels = (box.getAttribute("data-fac-chips") || "").split("|").filter(Boolean);
var chips = el("div", "fac-chips"), cnt = el("p", "fac-count");
chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "条件でしぼりこむ");
function tagsOf(c){ return "|" + (c.getAttribute("data-tags") || "") + "|"; }
var qbox = null, qv = "";
function qtext(c){if(!c.querySelector("[data-fcr]"))return c.textContent;var x=c.cloneNode(true);x.querySelectorAll("[data-fcr]").forEach(s=>s.textContent="未確認");return x.textContent}
function norm(t){ return String(t || "").replace(/[\s　]/g, "").replace(/[ヶヵ]/g, "ケ"); }
if (cards.length >= 15) {
qbox = el("div", "fac-q"); qbox.style.cssText = "margin:0 0 10px";
var ql = el("label", "", "市区町村の名前でさがす"); ql.setAttribute("for", "facQ"); ql.style.cssText = "display:block;font-weight:700;font-size:.86rem;margin-bottom:4px";
var qi = document.createElement("input"); qi.type = "search"; qi.id = "facQ"; qi.placeholder = "例：世田谷区、横浜市"; qi.setAttribute("enterkeyhint", "search");
qi.style.cssText = "width:100%;max-width:360px;padding:10px 12px;border:1.5px solid #e2d6cc;border-radius:10px;font-size:16px";
qi.addEventListener("input", function(){ qv = norm(qi.value).replace(/[都道府県市区町村]$/, ""); apply(); });
qi.addEventListener("change", function(){ if (qv) track("facility_search", {cat: cat0, n: cards.filter(function(c){ return !c.classList.contains("fac-off"); }).length}); });
qbox.append(ql, qi);
}
function apply(){
var keys = Object.keys(on).filter(function(k){ return on[k]; }), n = 0;
cards.forEach(function(c){
var ok = keys.every(function(k){ return tagsOf(c).indexOf("|" + k + "|") >= 0; }) && (!qv || norm(qtext(c)).indexOf(qv) >= 0);
c.classList.toggle("fac-off", !ok);
var sec = c.closest(".emg-pref");
if (ok && (!sec || !sec.hidden)) n++;
});
cnt.textContent = keys.length || qv ? "条件に合うのは " + n + " 件です（公式サイトに書いてあることだけで判定。書いていない所は外れます）。" : "";
}
labels.forEach(function(lab){
var b = el("button", "", lab); b.type = "button"; b.setAttribute("aria-pressed", "false");
b.addEventListener("click", function(){
on[lab] = !on[lab]; b.setAttribute("aria-pressed", on[lab] ? "true" : "false"); apply();
if (on[lab]) { var sel = document.getElementById("hospPref"); track("facility_filter", {cat: cat0, tag: lab, pref: box.getAttribute("data-pref") || (sel ? sel.value : "")}); }
});
chips.appendChild(b);
});
if (qbox) box.appendChild(qbox);
box.appendChild(chips); box.appendChild(cnt);
var sel = document.getElementById("hospPref"); if (sel) sel.addEventListener("change", function(){ setTimeout(apply, 0); });
})();
