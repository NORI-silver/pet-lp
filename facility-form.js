var GAS = "https://script.google.com/macros/s/AKfycbyy-cTvD-t8DFGhEyA2IbFiXWoB50kl_2_97WiVdMlXec8sIbI2NVUkkyn-45VkIMc_5g/exec";
// Suggestions are optional; the text field is always the value that is sent.
var EDITABLE_FORMS = {trainer:1, rojin:1, trim:1, sitter:1, hotel:1, detective:1};
var FORM_SUGGESTIONS = {
breed: ["柴犬","トイプードル","チワワ","ミニチュアダックスフンド","ラブラドール・レトリーバー","ゴールデン・レトリーバー","セントバーナード","ミックス"],
age: ["1歳未満","1歳","3歳","5歳","8歳","10歳","13歳","15歳","不明"],
weight: ["3","5","10","15","20","30","40","50"],
worry: ["散歩で引っぱる","ほえる","かむ","トイレ","留守番","他の犬が苦手"],
state: ["自分で歩ける","歩くのに介助が必要","食事に介助が必要","夜鳴きがある","服薬中"],
when: ["平日の午前","平日の午後","土日の午前","土日の午後","日程は相談したい"],
start: ["今月中","来月から","時期は相談したい"],
dog: ["トイプードル","柴犬","チワワ","ミックス"],
animal: ["犬","猫","うさぎ","小鳥"],
days: ["日帰り","1泊2日","2泊3日","日程は相談したい"],
sitterDays: ["1日だけ","数日間","定期的に","日程は相談したい"],
care: ["ごはん","トイレのお世話","お散歩","投薬の相談"],
meet: ["平日の午前","平日の午後","土日の午前","土日の午後","日程は相談したい"],
menu: ["シャンプー","シャンプーとカット","爪切り","メニューは相談したい"],
date: ["今日の朝","今日の昼","今日の夜","昨日","日時は不明"],
feature: ["首輪あり","首輪なし","迷子札あり"],
lostState: ["玄関から外に出た","窓から外に出た","散歩中にはぐれた"]
};
var vals = {};
var dlg = null;
function fieldValue(cat, key){
var v = k => (vals[cat + "." + k] || "").trim();
if (key === "dog" && (cat === "trainer" || cat === "rojin")) {
var w = v("weight");
return [v("breed"), v("age"), w && (w + (/kg|㎏/i.test(w) ? "" : " kg"))].filter(Boolean).join("・");
}
return v(key);
}
function fieldLabel(cat, f){
if (f[0] === "dog" && (cat === "trainer" || cat === "rojin")) return "犬種・年齢・体重";
return cat === "rojin" && f[0] === "when" && fieldValue(cat, "stay") === "見学したい" ? "見学希望日" : f[1];
}
function buildText(cat, name){
var c = CONF[cat], lines = [name ? name + " 御中" : "", "", c.head, ""];
c.fields.forEach(function(f){ var v = fieldValue(cat, f[0]); if (v) lines.push("・" + fieldLabel(cat, f) + "：" + v); });
lines.push("", c.tail, "", "（pet.shiokonbu.com で見て、問い合わせました）");
return lines.join("\n").replace(/^\n+/, "");
}
function copy(t, done){
function fb(){ try { var ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); var ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e) { return false; } }
if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function(){ done(true); }, function(){ done(fb()); });
else done(fb());
}
export function openAsk(card, {CONF, NOSITE, extOk, canSend, track, siteUrl, hostOf, prefOf, el}){
var cat = card.getAttribute("data-cat"), c = CONF[cat]; if (!c) return;
var name = card.getAttribute("data-name") || "", href = card.getAttribute("data-site") || "";
if (!dlg) { dlg = el("dialog", "fac-dlg"); document.body.appendChild(dlg); }
var f = el("form"); f.method = "dialog";
var dogDetails=cat==="trainer"||cat==="rojin", split=!!EDITABLE_FORMS[cat], body=f, topClose;
if (split) {
dlg.classList.add("fac-compact");
f.className = "fac-layout";
var title=el("h3","",c.title); title.id="fac-title";
topClose = el("button", "fac-top-close", "閉じる"); topClose.type = "button";
topClose.addEventListener("click", () => dlg.close());
var bar = el("header", "fac-top"); bar.append(title, topClose); f.appendChild(bar);
body = el("div", "fac-scroll"); f.appendChild(body);
dlg.setAttribute("aria-labelledby", title.id);
} else { dlg.classList.remove("fac-compact"); dlg.removeAttribute("aria-labelledby"); f.appendChild(el("h3", "", c.title)); }
var partner = card.getAttribute("data-partner") === "1", ext = !partner && extOk(cat, card.getAttribute("data-fid") || ""), ns = NOSITE[cat];
body.appendChild(el("p", "", "宛先：" + name + "。" + (split ? "候補から選ぶか、直接入力できます。わかるところだけ入れてください。" : c.lead) + (partner || ext ? (split ? "" : "下から、このサイトを通して空き状況を問い合わせられます。") : "お名前・連絡先は入れていないので、公式サイトのお問い合わせ欄に貼ったあと、ご自分で書き足してください。当サイトからは何も送りません。")));
if (ext && split) body.appendChild(el("p", "", "未提携です。返信がなければ別の施設をご案内します。連絡先の共有は申込み後です。"));
else if (ext) body.appendChild(el("p", "", "当サイトと提携していない" + (cat === "detective" ? "会社" : "施設") + "のため、お返事が来ないことがあります。お返事がないときは、ほかの" + (cat === "detective" ? "会社" : "施設") + "をメールでご案内します。お名前と連絡先は、あなたが申し込むときだけお伝えします。"));
var ta = el("textarea"); ta.setAttribute("aria-label", "問い合わせ文");
var when, whenLab, whenChoices, closeChoices;
function sync(){
if (when) {
whenLab.textContent = fieldLabel(cat, ["when", "いつごろから"]);
var visit = whenLab.textContent === "見学希望日";
when.placeholder = visit ? "例：土曜の午前" : "例：来年1月から";
if (whenChoices) whenChoices(visit ? FORM_SUGGESTIONS.when : FORM_SUGGESTIONS.start);
}
ta.value = buildText(cat, name);
}
function addField(fd, parent){
var id = "fac_" + fd[0], lab = el("label", "", fd[1]); lab.htmlFor = id; parent.appendChild(lab);
var inp, options = split && (Array.isArray(fd[2]) ? fd[2].filter(Boolean) : FORM_SUGGESTIONS[cat === "detective" && fd[0] === "state" ? "lostState" : cat === "sitter" && fd[0] === "days" ? "sitterDays" : fd[0]]);
if (Array.isArray(fd[2]) && !options) { inp = el("select"); fd[2].forEach(function(o){ var op = el("option", "", o || "えらんでください"); op.value = o; inp.appendChild(op); }); }
else { inp = el("input"); inp.type = "text"; inp.placeholder = fd[3] || (options ? "候補を選ぶか入力" : ""); inp.maxLength = 80; inp.autocomplete = "off"; }
if (dogDetails && fd[0] === "weight") inp.inputMode = "decimal";
if (split && cat === "rojin" && fd[0] === "when") { when = inp; whenLab = lab; }
inp.id = id; inp.value = vals[cat + "." + fd[0]] || "";
function save(){ vals[cat + "." + fd[0]] = inp.value; sync(); }
inp.addEventListener("input", save); inp.addEventListener("change", save);
if (!options) { parent.appendChild(inp); return; }
lab.id = id + "_label";
var group = el("div", "fac-choice"), line = el("div", "fac-choice-line");
var toggle = el("button", "fac-choice-toggle"), caption = el("span", "", "候補 ▾"), list = el("div", "fac-choice-list");
caption.id = id + "_caption"; toggle.type = "button"; toggle.appendChild(caption);
list.id = id + "_choices"; list.hidden = true;
toggle.setAttribute("aria-labelledby", lab.id + " " + caption.id);
toggle.setAttribute("aria-controls", list.id);
toggle.setAttribute("aria-expanded", "false");
var current;
function hide(){
list.hidden = true;
toggle.setAttribute("aria-expanded", "false");
if (closeChoices === hide) closeChoices = null;
}
function render(values){
if (current === values) return;
current = values;
list.replaceChildren();
values.forEach(function(value){
var choice = el("button", "", value);
choice.type = "button";
choice.addEventListener("click", function(){ inp.value = value; save(); hide(); toggle.focus({preventScroll:true}); });
list.appendChild(choice);
});
}
render(options);
if (inp === when) whenChoices = render;
toggle.addEventListener("click", function(){
if (!list.hidden) { hide(); return; }
if (closeChoices) closeChoices();
list.hidden = false; closeChoices = hide;
toggle.setAttribute("aria-expanded", "true");
if (list.lastElementChild.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom) {
list.scrollIntoView({block:"nearest",inline:"nearest"});
}
});
inp.addEventListener("focus", hide);
group.addEventListener("focusout", function(e){ if (e.relatedTarget && !group.contains(e.relatedTarget)) hide(); });
group.addEventListener("keydown", function(e){
if (e.key === "Escape" && !list.hidden) { e.preventDefault(); e.stopPropagation(); hide(); toggle.focus({preventScroll:true}); }
});
line.append(inp, toggle); group.append(line, list); parent.appendChild(group);
}
c.fields.forEach(function(fd){
if (!dogDetails || fd[0] !== "dog") { addField(fd, body); return; }
addField(["breed", "犬種", "text", "例：セントバーナード"], body);
var row = el("div", "fac-pet-pair"), left = el("div"), right = el("div");
addField(["age", "年齢", "text", "例：8歳"], left);
addField(["weight", "体重（kg）", "text", "例：50"], right);
row.append(left, right); body.appendChild(row);
});
var lab2 = el("label", "", "できあがった文（直してもかまいません）"); if (!ns) { body.appendChild(lab2); body.appendChild(ta); } sync();
var btns = el("div", "fac-btns"), bc = el("button", "fac-copy", "文をコピーする"); bc.type = "button";
bc.addEventListener("click", function(){
track("copy_inquiry", {cat: cat, id: card.getAttribute("data-fid") || "", pref: prefOf(card)});
copy(ta.value, function(ok){ bc.textContent = ok ? "コピーしました。公式サイトに貼ってください" : "コピーできませんでした。文を長押しして選んでください"; setTimeout(function(){ bc.textContent = "文をコピーする"; }, 4000); });
});
if (!ns) btns.appendChild(bc);
if (partner || ext) {
var sb = el("div", "fac-send"), nm = el("input"), em = el("input"), ag = el("input"), ms = el("p", "fac-msg"), sd = el("button", "fac-copy", "空き状況を問い合わせる");
nm.placeholder = "お名前（必須）"; nm.maxLength = 60; em.type = "email"; em.placeholder = "メールアドレス（必須・お返事をお知らせします）"; em.maxLength = 120;
if (split) {
nm.id = "fac-contact-name"; nm.placeholder = ""; nm.autocomplete = "name";
em.id = "fac-contact-email"; em.placeholder = ""; em.autocomplete = "email";
} ag.type = "checkbox"; ag.id = "facAg"; sd.type = "button";
var al = el("label", "", " 上の条件を " + name + " に送ることに同意します（お名前・メールは申込みが決まるまで伝えません）"); al.htmlFor = "facAg"; al.prepend(ag); al.style.fontWeight = "400";
sb.appendChild(el("h3", "", "このサイトから問い合わせる（無料）"));
if (split) {
var nl = el("label", "", "お名前（必須）"), eml = el("label", "", "メールアドレス（必須）");
nl.htmlFor = nm.id; eml.htmlFor = em.id;
ms.setAttribute("role", "status");
sb.append(nl, nm, eml, em, al);
} else sb.append(nm, em, al, sd, ms);
sd.addEventListener("click", function(){
if (!nm.value.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.value.trim())) { ms.textContent = "お名前とメールアドレスを入れてください。"; if (split) (!nm.value.trim() ? nm : em).focus(); return; }
if (!ag.checked) { ms.textContent = "お送りしてよいかの印を付けてください。"; if (split) ag.focus(); return; }
sd.disabled = true; ms.textContent = "送っています…";
var mine = card.closest(".fr,.emg-pref,section") || document, alts = [];
[mine, document].forEach(function(root){ Array.prototype.forEach.call(root.querySelectorAll("[data-cat=" + cat + "][data-fid]"), function(x){ var id = x.getAttribute("data-fid"); if (x !== card && alts.length < 6 && alts.indexOf(id) < 0 && canSend(x)) alts.push(id); }); });
var b = new URLSearchParams({kind: partner ? "fac_ask" : "ext_ask", alts: alts.join(","), cat: cat, fid: card.getAttribute("data-fid") || "", fname: name, name: nm.value.trim(), email: em.value.trim(), text: ta.value, page: location.pathname, fields: JSON.stringify(c.fields.map(function(x){ return [x[0], fieldValue(cat, x[0])]; }))});
fetch(GAS, {method: "POST", body: b}).then(function(r){ return r.json(); }).then(function(j){
if (j && j.ok) { ms.textContent = (j.queued ? j.send_at + "にお送りします。" : "お送りしました。") + "お返事が届いたらメールでお知らせします。" + (j.due ? j.due + "ごろまでにお返事がなければ、ほかの施設をご案内します。" : "その内容で申し込むまで、確定しません。"); track("generate_lead", {cat: cat, id: card.getAttribute("data-fid") || "", pref: prefOf(card), from: "facility"}); }
else { sd.disabled = false; ms.textContent = "送れませんでした。時間をおいて、もう一度お試しください。"; }
}).catch(function(){ sd.disabled = false; ms.textContent = "送れませんでした。時間をおいて、もう一度お試しください。"; });
});
body.appendChild(sb);
}
if (href) { var go = el("a", "fac-go", "公式サイトを開く ↗"); go.setAttribute("data-ga", ""); go.href = siteUrl(href, cat); go.target = "_blank"; go.rel = "noopener"; go.addEventListener("click", function(){ track("official_site", {company_name: (card.getAttribute("data-name") || "").slice(0, 80), host: hostOf(href), cat: cat, id: card.getAttribute("data-fid") || "", pref: prefOf(card), from: "dialog"}); }); btns.appendChild(go); }
if (split) {
if (btns.childNodes.length) body.appendChild(btns);
if (sd) { var foot = el("footer", "fac-bottom"); foot.append(sd, ms); f.appendChild(foot); }
} else {
var bx = el("button", "fac-x", "閉じる"); bx.value = "close"; btns.appendChild(bx);
f.appendChild(btns);
}
dlg.replaceChildren(f);
if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
if (topClose) { topClose.focus({preventScroll:true}); body.scrollTop = 0; }
track("open_inquiry", {cat: cat, id: card.getAttribute("data-fid") || ""});
}
