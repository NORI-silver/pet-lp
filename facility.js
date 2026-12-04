// 情報ページのカードの動き（手書き）。説明は tools/facility_cards.py の先頭。
(function(){
function track(n, p){ if (window.gtag) gtag("event", n, p || {}); }
var GAS = "https://script.google.com/macros/s/AKfycbyy-cTvD-t8DFGhEyA2IbFiXWoB50kl_2_97WiVdMlXec8sIbI2NVUkkyn-45VkIMc_5g/exec";
var CAMP = {sougi: "sougi_cards", sitter: "sitter_cards", trainer: "trainer_cards", rojin: "rojin_cards", trim: "trim_cards", hosp: "hospital_pages", inn: "inn_pages", cafe: "cafe_pages"};
var CONF = {
sougi: {
title: "火葬・霊園に問い合わせる",
lead: "わかるところだけ入れてください。",
fields: [
["animal", "動物の種類", "text", "例：犬（トイプードル）、猫"],
["weight", "体重", "text", "例：4kg"],
["plan", "希望の火葬", ["", "個別火葬（立ち会い）", "個別火葬（おまかせ）", "合同火葬", "まだ決めていない"]],
["pick", "お迎え", ["", "家まで来てほしい", "自分で連れて行く", "まだ決めていない"]],
["date", "希望の日にち", "text", "例：11月10日の午前"],
["city", "お住まいの市区町村", "text", "例：さいたま市浦和区"],
["memo", "そのほか", "text", "例：お骨は持ち帰りたい"]
],
head: "ペットの火葬について教えてください。",
tail: "料金と、ご都合のよい日時を教えていただけますか。"
},
sitter: {
title: "ペットシッターに問い合わせる",
lead: "わかるところだけ入れてください。",
fields: [
["animal", "動物の種類と頭数", "text", "例：猫2匹"],
["days", "お世話をしてほしい日", "text", "例：12月28日〜1月3日"],
["times", "1日の訪問", ["", "1日1回", "1日2回", "相談したい"]],
["care", "お世話の内容", "text", "例：ごはん・トイレ・薬"],
["city", "お住まいの市区町村", "text", "例：世田谷区"],
["meet", "打ち合わせの希望日", "text", "例：12月中旬の土日"],
["memo", "そのほか", "text", "例：鍵は手渡ししたい"]
],
head: "ペットシッターをお願いしたいです。",
tail: "対応していただけるかと、料金を教えていただけますか。"
},
trainer: {
title: "ドッグトレーナーに問い合わせる",
lead: "わかるところだけ入れてください。",
fields: [
["dog", "犬種と年齢", "text", "例：柴犬・1歳"],
["worry", "困っていること", "text", "例：散歩で引っぱる、来客にほえる"],
["style", "希望の形", ["", "家に来てほしい（出張）", "教室・グループに通いたい", "預かりのトレーニング", "オンライン", "まだ決めていない"]],
["city", "お住まいの市区町村", "text", "例：名古屋市千種区"],
["when", "希望の曜日・時間", "text", "例：土日の午前"],
["memo", "そのほか", "text", ""]
],
head: "犬のトレーニングについて相談したいです。",
tail: "受けていただけるかと、料金を教えていただけますか。"
},
rojin: {
title: "老犬ホームへの問い合わせ文をつくる", lead: "入れたところだけ文に入ります。空のままでもかまいません。",
fields: [["dog", "犬種・年齢・体重", "text", "例：柴犬・15歳・9kg"], ["state", "いまの様子", "text", "例：歩けるが夜鳴きがある"], ["stay", "希望の預け方", ["", "ずっと預けたい（終生）", "短い期間だけ", "見学したい", "まだ決めていない"]], ["when", "いつごろから", "text", "例：来年1月から"], ["city", "お住まいの市区町村", "text", "例：横浜市港北区"], ["memo", "そのほか", "text", ""]],
head: "老犬ホームについて相談したいです。", tail: "受け入れていただけるかと、料金・見学の日程を教えていただけますか。"
},
detective: {
title: "ペット探偵に問い合わせる", lead: "わかるところだけ入れてください。",
fields: [["animal", "いなくなった子", "text", "例：猫（茶トラ・オス・5歳）"], ["feature", "目印", "text", "例：赤い首輪・しっぽが短い"], ["city", "いなくなった場所（市区町村・町名まで）", "text", "例：世田谷区上野毛"], ["date", "いついなくなったか", "text", "例：12月1日の夜"], ["state", "そのときの様子", "text", "例：玄関から外に出た"], ["memo", "そのほか", "text", ""]],
head: "迷子になったペットをさがしてほしいです。", tail: "お受けいただけるかと、料金・いつから動けるかを教えていただけますか。"
},
trim: {
title: "トリミングサロンに問い合わせる", lead: "わかるところだけ入れてください。",
fields: [["dog", "犬種・体重", "text", "例：トイプードル・3kg"], ["menu", "希望のメニュー", "text", "例：シャンプーとカット"], ["when", "希望の日時", "text", "例：12月の土曜の午前"], ["memo", "そのほか", "text", "例：シニアで長く立てない"]],
head: "トリミングの予約について教えてください。", tail: "空いている日時と料金を教えていただけますか。"
}
};
var ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M6.5 12.5l3.6 3.6 7.4-7.6" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var css = ".fac-act{display:flex;flex-wrap:wrap;gap:6px 8px;margin-top:8px;align-items:center}" +
".fac-act a.fac-site,.fac-act button{display:inline-block;border:1px solid var(--o,#e67e22);background:#fff;color:var(--o-d,#a84300);border-radius:999px;padding:6px 12px;font-size:.8rem;font-weight:700;text-decoration:none;cursor:pointer;font-family:inherit;line-height:1.3}" +
".fac-act a.fac-site{background:var(--o,#e67e22);color:#fff}" +
".fac-act a.fac-taxi{font-size:.8rem;font-weight:600}" +
".emg-item.fac-off{display:none}.fac-ic{display:inline-flex;vertical-align:-4px;margin-right:6px;color:var(--o,#e67e22)}" +
".fac-chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 4px}.fac-chips button{border:1px solid #d9cfc4;background:#fff;border-radius:999px;padding:6px 12px;font-size:.82rem;cursor:pointer;font-family:inherit;color:inherit}" +
".fac-chips button[aria-pressed=true]{background:var(--o-l,#fff1e3);border-color:var(--o,#e67e22);color:var(--o-d,#a84300);font-weight:700}" +
".fac-count{font-size:.82rem;color:var(--ink-2,#666);margin:2px 0 6px}" +
".fac-dlg{border:0;border-radius:16px;padding:0;max-width:min(520px,calc(100vw - 32px));width:100%;box-shadow:0 10px 40px rgba(0,0,0,.25)}" +
".fac-dlg::backdrop{background:rgba(0,0,0,.4)}.fac-dlg form{padding:18px 16px 16px}.fac-dlg h3{font-size:1rem;margin:0 0 4px}" +
".fac-dlg p{font-size:.82rem;margin:4px 0 10px;color:var(--ink-2,#555)}.fac-dlg label{display:block;font-size:.82rem;font-weight:700;margin:8px 0 2px}" +
".fac-dlg input,.fac-dlg select,.fac-dlg textarea{width:100%;box-sizing:border-box;font-size:16px;padding:7px 9px;border:1px solid #ccc;border-radius:8px;font-family:inherit}" +
".fac-dlg textarea{height:9em;font-size:14px;margin-top:4px}.fac-dlg .fac-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}" +
".fac-dlg .fac-btns button,.fac-dlg .fac-btns a{flex:1 1 auto;text-align:center;border:0;border-radius:999px;padding:10px 14px;font-weight:700;font-size:.9rem;cursor:pointer;font-family:inherit;text-decoration:none}" +
".fac-send{margin-top:14px;padding-top:10px;border-top:1px solid #eee}.fac-send input{margin-top:6px}.fac-send input[type=checkbox]{width:auto;margin-right:6px}.fac-msg{font-weight:700}.fac-send .fac-copy{width:100%;margin-top:8px;border:0;border-radius:999px;padding:10px;font-weight:700;color:#fff;background:var(--o,#e67e22)}" +
".fac-dlg .fac-copy{background:var(--o,#e67e22);color:#fff}.fac-dlg .fac-go{background:#fff;border:1px solid var(--o,#e67e22)!important;color:var(--o-d,#a84300)}.fac-dlg .fac-x{background:#eee;color:#333}";
var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

function siteUrl(u, cat){
try { var x = new URL(u); x.searchParams.set("utm_source", "pet.shiokonbu.com"); x.searchParams.set("utm_medium", "referral"); x.searchParams.set("utm_campaign", CAMP[cat] || "info_cards"); return x.toString(); } catch (e) { return u; }
}
function prefOf(card){ var s = card.closest("[data-pref]"); return s ? s.getAttribute("data-pref") : ""; }
function el(tag, cls, text){ var x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; }
var NOSITE = {sougi: 1, trainer: 1, sitter: 1, trim: 1, detective: 1};
var EXT = {on: false, ids: {}};
function staff(){ try { return localStorage.getItem("petStaff") === "1"; } catch (e) { return false; } }
function extOk(cat, fid){ return !!fid && (EXT.on || staff()) && (EXT.no || []).indexOf(fid) < 0 && (EXT.all || (EXT.ids[cat] || []).indexOf(fid) >= 0); }
function canSend(card){ return card.getAttribute("data-partner") === "1" || extOk(card.getAttribute("data-cat"), card.getAttribute("data-fid")); }

var vals = {};
var dlg = null, cur = null;
function buildText(cat, name){
var c = CONF[cat], lines = [name ? name + " 御中" : "", "", c.head, ""];
c.fields.forEach(function(f){ var v = (vals[cat + "." + f[0]] || "").trim(); if (v) lines.push("・" + f[1] + "：" + v); });
lines.push("", c.tail, "", "（pet.shiokonbu.com で見て、問い合わせました）");
return lines.join("\n").replace(/^\n+/, "");
}
function copy(t, done){
function fb(){ try { var ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); var ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e) { return false; } }
if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function(){ done(true); }, function(){ done(fb()); });
else done(fb());
}
function openAsk(card){
var cat = card.getAttribute("data-cat"), c = CONF[cat]; if (!c) return;
var name = card.getAttribute("data-name") || "", href = card.getAttribute("data-site") || "";
cur = {card: card, cat: cat};
if (!dlg) { dlg = el("dialog", "fac-dlg"); document.body.appendChild(dlg); }
var f = el("form"); f.method = "dialog";
f.appendChild(el("h3", "", c.title));
var partner = card.getAttribute("data-partner") === "1", ext = !partner && extOk(cat, card.getAttribute("data-fid") || ""), ns = NOSITE[cat];
f.appendChild(el("p", "", "あて先：" + name + "。" + c.lead + (partner || ext ? "下から、このサイトを通して空き状況を問い合わせられます。" : "お名前・連絡先は入れていないので、公式サイトのお問い合わせ欄に貼ったあと、ご自分で書き足してください。当サイトからは何も送りません。")));
if (ext) f.appendChild(el("p", "", "当サイトと提携していない" + (cat === "detective" ? "会社" : "施設") + "のため、お返事が来ないことがあります。お返事がないときは、ほかの" + (cat === "detective" ? "会社" : "施設") + "をメールでご案内します。お名前と連絡先は、あなたが申し込むときだけお伝えします。"));
var ta = el("textarea"); ta.setAttribute("aria-label", "問い合わせ文");
function sync(){ ta.value = buildText(cat, name); }
c.fields.forEach(function(fd){
var id = "fac_" + fd[0], lab = el("label", "", fd[1]); lab.htmlFor = id; f.appendChild(lab);
var inp;
if (Array.isArray(fd[2])) { inp = el("select"); fd[2].forEach(function(o){ var op = el("option", "", o || "えらんでください"); op.value = o; inp.appendChild(op); }); }
else { inp = el("input"); inp.type = "text"; inp.placeholder = fd[3] || ""; inp.maxLength = 80; inp.autocomplete = "off"; }
inp.id = id; inp.value = vals[cat + "." + fd[0]] || "";
inp.addEventListener("input", function(){ vals[cat + "." + fd[0]] = inp.value; sync(); });
inp.addEventListener("change", function(){ vals[cat + "." + fd[0]] = inp.value; sync(); });
f.appendChild(inp);
});
var lab2 = el("label", "", "できあがった文（直してもかまいません）"); if (!ns) { f.appendChild(lab2); f.appendChild(ta); } sync();
var btns = el("div", "fac-btns"), bc = el("button", "fac-copy", "文をコピーする"); bc.type = "button";
bc.addEventListener("click", function(){
track("copy_inquiry", {cat: cat, id: card.getAttribute("data-fid") || "", pref: prefOf(card)});
copy(ta.value, function(ok){ bc.textContent = ok ? "コピーしました。公式サイトに貼ってください" : "コピーできませんでした。文を長押しして選んでください"; setTimeout(function(){ bc.textContent = "文をコピーする"; }, 4000); });
});
if (!ns) btns.appendChild(bc);
if (partner || ext) {
var sb = el("div", "fac-send"), nm = el("input"), em = el("input"), ag = el("input"), ms = el("p", "fac-msg"), sd = el("button", "fac-copy", "空き状況を問い合わせる");
nm.placeholder = "お名前（必須）"; nm.maxLength = 60; em.type = "email"; em.placeholder = "メールアドレス（必須・お返事をお知らせします）"; em.maxLength = 120; ag.type = "checkbox"; ag.id = "facAg"; sd.type = "button";
var al = el("label", "", " 上の条件を " + name + " に送ることに同意します（お名前・メールは申込みが決まるまで伝えません）"); al.htmlFor = "facAg"; al.prepend(ag); al.style.fontWeight = "400";
sb.append(el("h3", "", "このサイトから問い合わせる（無料）"), nm, em, al, sd, ms);
sd.addEventListener("click", function(){
if (!nm.value.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.value.trim())) { ms.textContent = "お名前とメールアドレスを入れてください。"; return; }
if (!ag.checked) { ms.textContent = "お送りしてよいかの印を付けてください。"; return; }
sd.disabled = true; ms.textContent = "送っています…";
var mine = card.closest(".fr,.emg-pref,section") || document, alts = [];
[mine, document].forEach(function(root){ Array.prototype.forEach.call(root.querySelectorAll("[data-cat=" + cat + "][data-fid]"), function(x){ var id = x.getAttribute("data-fid"); if (x !== card && alts.length < 6 && alts.indexOf(id) < 0 && canSend(x)) alts.push(id); }); });
var b = new URLSearchParams({kind: partner ? "fac_ask" : "ext_ask", alts: alts.join(","), cat: cat, fid: card.getAttribute("data-fid") || "", fname: name, name: nm.value.trim(), email: em.value.trim(), text: ta.value, page: location.pathname, fields: JSON.stringify(c.fields.map(function(x){ return [x[0], (vals[cat + "." + x[0]] || "").trim()]; }))});
fetch(GAS, {method: "POST", body: b}).then(function(r){ return r.json(); }).then(function(j){
if (j && j.ok) { ms.textContent = (j.queued ? j.send_at + "にお送りします。" : "お送りしました。") + "お返事が届いたらメールでお知らせします。" + (j.due ? j.due + "ごろまでにお返事がなければ、ほかの施設をご案内します。" : "その内容で申し込むまで、確定しません。"); track("generate_lead", {cat: cat, id: card.getAttribute("data-fid") || "", pref: prefOf(card), from: "facility"}); }
else { sd.disabled = false; ms.textContent = "送れませんでした。時間をおいて、もう一度お試しください。"; }
}).catch(function(){ sd.disabled = false; ms.textContent = "送れませんでした。時間をおいて、もう一度お試しください。"; });
});
f.appendChild(sb);
}
if (href) { var go = el("a", "fac-go", "公式サイトを開く ↗"); go.setAttribute("data-ga", ""); go.href = siteUrl(href, cat); go.target = "_blank"; go.rel = "noopener"; go.addEventListener("click", function(){ track("official_site", {company_name: (card.getAttribute("data-name") || "").slice(0, 80), host: hostOf(href), cat: cat, id: card.getAttribute("data-fid") || "", pref: prefOf(card), from: "dialog"}); }); btns.appendChild(go); }
var bx = el("button", "fac-x", "閉じる"); bx.value = "close"; btns.appendChild(bx);
f.appendChild(btns);
dlg.replaceChildren(f);
if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
track("open_inquiry", {cat: cat, id: card.getAttribute("data-fid") || ""});
}

function hostOf(u){ try { return new URL(u, location.href).hostname; } catch (e) { return ""; } }
var cards = Array.prototype.slice.call(document.querySelectorAll(".emg-item[data-cat], .pd-card[data-cat]"));
if (!cards.length) return;
function askBtns(){
cards.forEach(function(card){
var cat = card.getAttribute("data-cat");
if (!NOSITE[cat] || !CONF[cat] || card.querySelector(".fac-ask") || !canSend(card)) return;
var slot = card.querySelector(".ux-c-a"), q = el("button", "fac-ask", "このサイトから問い合わせる"); q.type = "button";
q.style.cssText = "border:0;border-radius:999px;background:var(--o,#e67e22);color:#fff;font-weight:800;padding:10px 8px;font-size:.88rem;font-family:inherit;cursor:pointer;width:100%";
q.addEventListener("click", function(){ openAsk(card); });
if (slot) { slot.insertBefore(q, slot.firstChild); if (slot.children.length === 1) slot.style.gridTemplateColumns = "1fr"; }
else { var r = el("div", "fac-act"); r.appendChild(q); card.appendChild(r); }
});
}
// 作り直したカードにもボタン
function has(c){ return !!c.querySelector(".fac-ask"); }
function askDone(){ askBtns(); var ps = []; cards.forEach(function(c){ if (ps.indexOf(c.parentNode) < 0) ps.push(c.parentNode); }); ps.forEach(function(p){ var cs = cards.filter(function(c){ return c.parentNode === p; }), e = cs[cs.length - 1].nextSibling; cs.filter(has).concat(cs.filter(function(c){ return !has(c); })).forEach(function(c){ p.insertBefore(c, e); }); }); }
try { fetch("/ext-ids.json", {cache: "no-cache"}).then(function(r){ return r.json(); }).then(function(j){ if (j && j.ids) EXT = j; askDone(); }).catch(askDone); } catch (e) { askDone(); }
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
if (CONF[cat] && !NOSITE[cat]) { var pq = el("button", "pc-ask", "問い合わせ文"); pq.setAttribute("aria-label", "問い合わせ文をつくる"); pq.type = "button"; pq.addEventListener("click", function(){ openAsk(card); }); pca.appendChild(pq); }
return;
}
if (href) { var s = el("a", "fac-site", acts ? "公式サイト ↗" : "公式サイトを見る ↗"); s.setAttribute("data-ga", ""); s.href = siteUrl(href, cat); s.target = "_blank"; s.rel = "noopener"; s.addEventListener("click", function(){ track("official_site", {company_name: (card.getAttribute("data-name") || "").slice(0, 80), host: hostOf(href), cat: cat, id: fid, pref: prefOf(card), from: "button"}); }); row.appendChild(s); }
if (CONF[cat] && !NOSITE[cat]) { var q = el("button", acts ? "fc-a fc-a-note" : "", acts ? "問い合わせ文" : "問い合わせ文をつくる"); if (acts) q.setAttribute("aria-label", "問い合わせ文をつくる"); q.type = "button"; q.addEventListener("click", function(){ openAsk(card); }); row.appendChild(q); }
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
var ok = keys.every(function(k){ return tagsOf(c).indexOf("|" + k + "|") >= 0; }) && (!qv || norm(c.textContent).indexOf(qv) >= 0);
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
