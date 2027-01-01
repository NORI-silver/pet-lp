var GAS = "https://script.google.com/macros/s/AKfycbyy-cTvD-t8DFGhEyA2IbFiXWoB50kl_2_97WiVdMlXec8sIbI2NVUkkyn-45VkIMc_5g/exec";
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
sitterDays: ["明日から","今週末","来週"],
care: ["ごはん","トイレのお世話","お散歩","投薬の相談"],
meet: ["平日の午前","平日の午後","土日の午前","土日の午後","日程は相談したい"],
menu: ["シャンプー","シャンプーとカット","爪切り","メニューは相談したい"],
date: ["今日の朝","今日の昼","今日の夜","昨日","日時は不明"],
feature: ["首輪あり","首輪なし","迷子札あり"],
lostState: ["玄関から外に出た","窓から外に出た","散歩中にはぐれた"]
};
var FIRST = {
trainer: ["worry","style","city"],
rojin: ["stay","when","state"],
trim: ["menu","dog","when"],
sitter: ["days","city","care"],
hotel: ["days","animal","memo"],
detective: ["date","city","animal"]
};
var QUESTIONS = {
trainer: {worry:["どんな場面で困っていますか？","例：散歩中、ほかの犬にほえる"],style:["どんな形で相談したいですか？","例：公園で個別に相談"],city:["訪問先の市区町村","例：千葉県佐倉市"]},
rojin: {stay:["何を相談したいですか？","例：週末だけ預けたい"],state:["どんな介助が必要ですか？","例：自力で歩けるが、食事と排泄は介助が必要"]},
trim: {menu:["希望するメニュー","例：シャンプーと足先だけ整えたい"],dog:["犬種と体重","例：トイプードル・4kg"],when:["希望の日時","例：来週の土曜午前"]},
sitter: {days:["いつ来てほしいですか？","例：明日から3日間、毎朝"],city:["訪問先の市区町村","例：千葉県佐倉市"],care:["何を頼みたいですか？","例：猫2匹のごはんとトイレ"]},
hotel: {days:["預ける日・お迎えの日","例：明日18時〜明後日10時"],animal:["犬種・体重・頭数","例：柴犬・10kg・1匹"],memo:["投薬・介助など（あれば）","例：夕食後に薬を1回"]},
detective: {date:["いついなくなりましたか？","例：12月5日 18時ごろ"],city:["どこでいなくなりましたか？","例：佐倉市上座（町名まで）"],animal:["どんな子ですか？","例：茶トラのオス・5歳"] }
};
var PRIORITY_CHOICES = {
trainer: {worry:["散歩で引っぱる","ほえる","かむ","トイレ","留守番"]},
rojin: {state:["歩行に介助が必要","食事に介助が必要","排泄に介助が必要"]},
sitter: {care:["ごはん","トイレのお世話","お散歩","投薬"],days:["明日から","今週末","来週"]},
trim: {dog:["トイプードル","柴犬","ミックス"],when:["平日の午前","平日の午後","土日の午前","土日の午後","未定"]},
hotel: {days:["今週末","来週末"],animal:["小型犬","中型犬","大型犬","猫"],memo:["投薬あり","介助あり"]},
detective: {date:["日時は不明"],animal:["犬","猫","小鳥"]}
};
var SHORT_CHOICES = {
"家に来てほしい（出張）":"訪問","教室・グループに通いたい":"教室に通う","預かりのトレーニング":"預かり",
"ずっと預けたい（終生）":"終生で預ける","短い期間だけ":"短期で預ける",
"見学したい":"見学したい","まだ決めていない":"未定"
};
var STEP_HELP = {trainer:"困っていることを入力してください。まだうまく言えなければ「相談したい」でも進めます。",rojin:"相談したいことを入力してください。預け方が決まっていなければ「未定」でも進めます。",trim:"メニューと犬種・体重を入力してください。メニューは「相談したい」、わからない情報は「不明」と書けます。",sitter:"希望日とペットの種類を入力してください。",hotel:"預ける日・お迎えの日と、ペットの情報を入力してください。体重は「不明」と書けます。",detective:"いなくなった日時とペットの情報を入力してください。わからないことは「不明」と書けます。"};
function validCalendarDate(raw) {
  var match = raw.match(/^(?:(\d{4})[年/.-])?(\d{1,2})[月/.-](\d{1,2})/);
  if (!match) return true;
  var month = Number(match[2]), day = Number(match[3]);
  // 年が未指定なら、うるう年の2月29日も候補に残す。
  var last = new Date(Date.UTC(Number(match[1] || 2000), month, 0)).getUTCDate();
  return month >= 1 && month <= 12 && day >= 1 && day <= last;
}
var DATE_ERR = "希望日を入れてください（例：明日、来週の土曜）", DATE_OK = /(?:\d{1,2}[月/.-]\d{1,2}|(?:^|[^\d泊])\d{1,2}日(?!間)|[月火水木金土日]曜|今日|本日|明日|あす|明後日|今週|来週)/;
var REQUIRED = {
hotel: {days:DATE_ERR, animal:"種類と体重を入れてください（わからなければ「不明」）"},
trim: {dog:"犬種と体重を入れてください（わからなければ「不明」）", when:DATE_ERR},
sitter: {days:DATE_ERR},
detective: {date:"いなくなった日時を入れてください（わからなければ「不明」）", animal:"種類を入れてください（わからなければ「不明」）"}
};
var MULTI = {trainer:"worry",rojin:"state",sitter:"care",hotel:"memo"};
function isVisit(){ return /^(見学したい|見学希望|見学のみ|見学)$/.test(fieldValue("rojin","stay")); }
var vals = {};
var dlg = null;
function fieldValue(cat, key){
var v = k => (vals[cat + "." + k] || "").trim();
if (key === "dog" && (cat === "trainer" || cat === "rojin")) {
var w = v("weight");
return [v("breed"), v("age"), w && (w + (/kg|㎏/i.test(w) ? "" : " kg"))].filter(Boolean).join("・");
}
return v(cat === "rojin" && key === "when" ? (isVisit() ? "visitWhen" : "stayWhen") : key);
}
function fieldLabel(cat, f){
if (f[0] === "dog" && (cat === "trainer" || cat === "rojin")) return "犬種・年齢・体重";
return cat === "rojin" && f[0] === "when" && isVisit() ? "見学希望日" : f[1];
}
function buildText(cat, name, c){
var lines = [name ? name + " 御中" : "", "", c.head, ""];
c.fields.forEach(function(f){ var v = fieldValue(cat, f[0]); if (v) lines.push("・" + fieldLabel(cat, f) + "：" + v); });
lines.push("", c.tail, "", "（pet.shiokonbu.com で見て、問い合わせました）");
return lines.join("\n").replace(/^\n+/, "");
}
function copy(t, done){
function fb(){ try { var ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); var ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e) { return false; } }
if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function(){ done(true); }, function(){ done(fb()); });
else done(fb());
}
export function openAsk(card, {CONF, NOSITE, extOk, canSend, track, siteUrl, hostOf, prefOf, el, askChain}){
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
var main, second, mainFields, optionalFields, secondBody, firstTitle, secondTitle, details, steps;
var blocks = {}, conditionKey, review;
if (split) {
main = el("section", "fac-step"); second = el("section", "fac-step");
firstTitle = el("h4", "fac-step-title", "相談の内容"); firstTitle.id="fac-step-one"; firstTitle.tabIndex=-1;
secondTitle = el("h4", "fac-step-title", "連絡先と送信"); secondTitle.id="fac-step-two"; secondTitle.tabIndex=-1;
main.setAttribute("aria-labelledby", firstTitle.id);
second.setAttribute("aria-labelledby", secondTitle.id);
steps = el("p", "fac-step-count", "1 / 2");
mainFields = el("div", "fac-main-fields"); secondBody = el("div");
details = el("details", "fac-extra");
optionalFields = el("div", "fac-extra-fields");
details.append(el("summary", "", "ペットの詳細・補足を入力（任意）"), optionalFields);
main.append(steps, firstTitle, el("p", "fac-recipient", "宛先：" + name), el("p", "fac-step-help", STEP_HELP[cat]), mainFields);
var preview = el("details", "fac-extra");
review = el("ul", "fac-review-list");
preview.append(el("summary", "", "施設に送る内容を確認"), review);
second.append(el("p", "fac-step-count", "2 / 2"), secondTitle, el("p", "fac-recipient", "宛先：" + name), details, preview, secondBody);
body.append(main, second);
if (ext) secondBody.appendChild(el("p", "", "この施設は当サイトと提携していません。返事がないときは、ほかの施設をご案内します。お名前とメールは、あなたが申し込むまで施設には伝えません。"));
} else {
body.appendChild(el("p", "", "宛先：" + name + "。" + c.lead + (partner || ext ? "下から、このサイトを通して空き状況を問い合わせられます。" : "お名前・連絡先は入れていないので、公式サイトのお問い合わせ欄に貼ったあと、ご自分で書き足してください。当サイトからは何も送りません。")));
if (ext) body.appendChild(el("p", "", "この施設は当サイトと提携していません。返事がないときは、ほかの施設をご案内します。お名前とメールは、あなたが申し込むまで施設には伝えません。"));
}
var ta = el("textarea"); ta.setAttribute("aria-label", "問い合わせ文");
var when, whenLab, whenChoices, whenMode, closeChoices;
function relocate(){
if (!split) return;
var cityFirst = cat === "trainer" && /出張|訪問|家に/.test(fieldValue(cat,"style"));
var stateFirst = cat === "rojin" && !isVisit();
var mode = String(cityFirst) + String(stateFirst);
if (conditionKey === mode) return;
conditionKey = mode;
var order = (cat === "sitter" ? ["days","animal","city","care"] : FIRST[cat]).filter(k => (cat !== "trainer" || k !== "city" || cityFirst) && (cat !== "rojin" || k !== "state" || stateFirst));
order.forEach(k => { if (blocks[k].parentNode !== mainFields) mainFields.appendChild(blocks[k]); });
c.fields.forEach(fd => {
if (order.includes(fd[0])) return;
if (cat === "sitter" && fd[0] === "animal") { second.insertBefore(blocks[fd[0]],details); }
else if (blocks[fd[0]].parentNode !== optionalFields) optionalFields.appendChild(blocks[fd[0]]);
});
}
function sync(){
if (when) {
whenLab.textContent = fieldLabel(cat, ["when", "いつごろから"]);
var visit = isVisit();
if (whenMode !== visit) { whenMode = visit; when.value = fieldValue(cat, "when"); }
when.placeholder = visit ? "例：土曜の午前" : "例：来年1月から";
if (whenChoices) whenChoices(visit ? FORM_SUGGESTIONS.when : FORM_SUGGESTIONS.start);
}
relocate();
ta.value = buildText(cat, name, c);
if (review) {
review.replaceChildren();
c.fields.forEach(fd => { var answer = fieldValue(cat,fd[0]); if (answer) review.appendChild(el("li","",fieldLabel(cat,fd) + "：" + answer)); });
if (!review.children.length) review.appendChild(el("li","","相談内容はまだ入力されていません。"));
}
}
function addField(fd, parent, primary){
var qa = split && QUESTIONS[cat][fd[0]];
var id = "fac_" + fd[0], lab = el("label", "", qa ? qa[0] : fd[1]); lab.htmlFor = id; parent.appendChild(lab);
var inp, own = primary && PRIORITY_CHOICES[cat] && PRIORITY_CHOICES[cat][fd[0]];
var options = own || (split && (Array.isArray(fd[2]) ? fd[2].filter(Boolean) : FORM_SUGGESTIONS[cat === "detective" && fd[0] === "state" ? "lostState" : cat === "sitter" && fd[0] === "days" ? "sitterDays" : fd[0]]));
if (Array.isArray(fd[2]) && !options) { inp = el("select"); fd[2].forEach(function(o){ var op = el("option", "", o || "えらんでください"); op.value = o; inp.appendChild(op); }); }
else { inp = el("input"); inp.type = "text"; inp.placeholder = (qa && qa[1]) || fd[3] || (options ? "または直接入力" : ""); inp.maxLength = 80; inp.autocomplete = "off"; }
if (dogDetails && fd[0] === "weight") inp.inputMode = "decimal";
if (split && cat === "rojin" && fd[0] === "when") { when = inp; whenLab = lab; }
inp.id = id; inp.value = vals[cat + "." + fd[0]] || "";
function save(){
var key = inp === when ? (isVisit() ? "visitWhen" : "stayWhen") : fd[0];
vals[cat + "." + key] = inp.value;
sync(); if (primary && options) markChoice();
}
inp.addEventListener("input", save); inp.addEventListener("change", save);
if (!options) { parent.appendChild(inp); return; }
lab.id = id + "_label";
var group = el("div", "fac-choice"), line = el("div", "fac-choice-line");
var toggle = el("button", "fac-choice-toggle"), caption = el("span", "", "候補 ▾"), list = el("div", "fac-choice-list");
caption.id = id + "_caption"; toggle.type = "button"; toggle.appendChild(caption);
list.id = id + "_choices"; list.hidden = !primary;
toggle.setAttribute("aria-labelledby", lab.id + " " + caption.id);
toggle.setAttribute("aria-controls", list.id);
toggle.setAttribute("aria-expanded", "false");
var current, multi = primary && MULTI[cat] === fd[0];
function parts(){ return inp.value.split("、").map(x => x.trim()).filter(Boolean); }
function markChoice(){
Array.from(list.children).forEach(btn => btn.setAttribute("aria-pressed", String(multi ? parts().includes(btn.dataset.choice) : inp.value === btn.dataset.choice)));
}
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
var choice = el("button", "", primary ? SHORT_CHOICES[value] || value : value);
choice.type = "button"; choice.dataset.choice = value;
choice.addEventListener("click", function(){
if (multi) {
var answers = parts(), nextValue = (answers.includes(value) ? answers.filter(v => v !== value) : answers.concat(value)).join("、");
if (nextValue.length > inp.maxLength) return;
inp.value = nextValue;
} else inp.value = value;
save();
if (!primary) { hide(); toggle.focus({preventScroll:true}); }
});
list.appendChild(choice);
});
if (primary) markChoice();
}
render(options);
if (inp === when) whenChoices = render;
if (primary) { list.classList.add("fac-inline-choices"); list.setAttribute("role","group"); list.setAttribute("aria-labelledby",lab.id); group.append(list, inp); parent.appendChild(group); return; }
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
var parent = split ? el("div", "fac-question") : body;
if (split) { parent.dataset.question = fd[0]; blocks[fd[0]] = parent; }
if (!dogDetails || fd[0] !== "dog") { addField(fd, parent, split && FIRST[cat].includes(fd[0])); return; }
addField(["breed", "犬種", "text", "例：セントバーナード"], parent);
var row = el("div", "fac-pet-pair"), left = el("div"), right = el("div");
addField(["age", "年齢", "text", "例：8歳"], left);
addField(["weight", "体重（kg）", "text", "例：50"], right);
row.append(left, right); parent.appendChild(row);
});
var need = split && REQUIRED[cat] || {};
if (split) {
var AN = "種類と体重を入れてください（わからなければ「不明」）", ONE = "ひとこと入れてください（わからなければ「相談したい」）";
need = {hotel:{days:DATE_ERR, animal:AN}, trim:{menu:ONE, dog:AN}, sitter:{days:DATE_ERR, animal:"ペットの種類を入れてください"}, detective:REQUIRED.detective}[cat] || (function(o){ o[FIRST[cat][0]] = ONE; return o; })({});
}
Object.keys(need).forEach(function(k){ var lb = blocks[k] && blocks[k].querySelector("label"); if (lb) lb.appendChild(el("span", "", "（必須）")); });
var output = split ? secondBody : body;
var lab2 = el("label", "", "できあがった文（直してもかまいません）"); if (!ns) { output.appendChild(lab2); output.appendChild(ta); } sync();
var btns = el("div", "fac-btns"), bc = el("button", "fac-copy", "文をコピーする"); bc.type = "button";
bc.addEventListener("click", function(){
track("copy_inquiry", {cat: cat, id: card.getAttribute("data-fid") || "", pref: prefOf(card)});
copy(ta.value, function(ok){ bc.textContent = ok ? "コピーしました。公式サイトに貼ってください" : "コピーできませんでした。文を長押しして選んでください"; setTimeout(function(){ bc.textContent = "文をコピーする"; }, 4000); });
});
if (!ns) btns.appendChild(bc);
if (partner || ext) {
var sb = el("div", "fac-send"), nm = el("input"), em = el("input"), ms = el("p", "fac-msg"), sd = el("button", "fac-copy", "同意して問い合わせる（無料）");
nm.placeholder = "お名前（必須）"; nm.maxLength = 60; em.type = "email"; em.placeholder = "メールアドレス（必須・お返事をお知らせします）"; em.maxLength = 120;
if (split) {
nm.id = "fac-contact-name"; nm.placeholder = ""; nm.autocomplete = "name";
em.id = "fac-contact-email"; em.placeholder = ""; em.autocomplete = "email";
} sd.type = "button";
var al = el("p", "fac-step-help"), SL = sd.textContent, sim = null, SM = null, up = function(){ var n = sim ? sim.picked().length : 0; al.textContent = "下のボタンで、上の条件を " + name + (n ? " ほか" + n + "施設" : "") + " に送ります（お名前・メールは申込みが決まるまで伝えません）。"; sd.textContent = n ? "同意して" + (n + 1) + "施設に問い合わせる（無料）" : SL; };
up(); import("/facility-similar.js?v=3").then(function(m){ SM = m; sim = m.similarBox(card, cat, canSend, el, track, up); if (sim) { al.before(sim.node); up(); } }, function(){});
sb.appendChild(el("h3", "", "このサイトから問い合わせる（無料）"));
if (split) {
var nl = el("label", "", "お名前（必須）"), eml = el("label", "", "メールアドレス（必須）");
nl.htmlFor = nm.id; eml.htmlFor = em.id;
ms.setAttribute("role", "status");
sb.append(nl, nm, eml, em, al);
} else sb.append(nm, em, al, sd, ms);
var sendError = "送れませんでした。通信をたしかめて、もう一度押してください。";
sd.addEventListener("click", function(){
if (!nm.value.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.value.trim())) { track("inquiry_invalid", {cat: cat, why: "contact"}); ms.textContent = "お名前とメールアドレスを入れてください。"; if (split) (!nm.value.trim() ? nm : em).focus(); return; }
sd.disabled = true; ms.textContent = "送っています…";
var mine = card.closest(".fr,.emg-pref,section") || document, alts = [], names = {};
[mine, document].forEach(function(root){ Array.prototype.forEach.call(root.querySelectorAll("[data-cat=" + cat + "][data-fid]"), function(x){ var id = x.getAttribute("data-fid"); if (x !== card && alts.length < 6 && alts.indexOf(id) < 0 && canSend(x)) { alts.push(id); names[id] = (x.getAttribute("data-name") || "").slice(0, 60); } }); });
var pk = sim ? sim.picked() : []; alts = alts.filter(function(a){ return !pk.some(function(x){ return x[0] === a; }); });
var alt = el("button", "fac-copy"); alt.type = "button"; alt.hidden = true; sb.appendChild(alt);
askChain({done: function(j, f2){ if (SM) SM.thanks(dlg, el, track, {j: j, name: f2 || name, picked: f2 ? [] : pk, email: em.value.trim(), cat: cat}); }, GAS: GAS, card: card, cat: cat, name: name, partner: partner, alts: alts, names: names, ms: ms, sd: sd, alt: alt, err: sendError, body: function(fid, fname, o){ return {kind: partner && !o && !pk.length ? "fac_ask" : "ext_ask", also: o || !pk.length ? "" : JSON.stringify(pk), alts: alts.filter(function(a){ return a !== fid; }).join(","), cat: cat, fid: fid, fname: fname, name: nm.value.trim(), email: em.value.trim(), text: ta.value.split(name).join(fname), page: location.pathname, fields: JSON.stringify(c.fields.map(function(x){ return [x[0], fieldValue(cat, x[0])]; }))}; }});
});
output.appendChild(sb);
}
if (href) { var go = el("a", "fac-go", "公式サイトを開く ↗"); go.setAttribute("data-ga", ""); go.href = siteUrl(href, cat); go.target = "_blank"; go.rel = "noopener"; go.addEventListener("click", function(){ track("official_site", {company_name: (card.getAttribute("data-name") || "").slice(0, 80), host: hostOf(href), cat: cat, id: card.getAttribute("data-fid") || "", pref: prefOf(card), from: "dialog"}); }); btns.appendChild(go); }
if (split) {
if (btns.childNodes.length) output.appendChild(btns);
var foot = el("footer", "fac-bottom fac-steps-bottom");
var next = el("button", "fac-copy fac-next", "次へ：連絡先"), back = el("button", "fac-back", "戻る");
next.type = back.type = "button";
var actions = el("div", "fac-step-actions");
actions.append(back);
if (sd) actions.appendChild(sd);
foot.append(next, actions);
if (ms) foot.appendChild(ms);
f.appendChild(foot);
function showStep(to, focus){
if (closeChoices) closeChoices();
main.hidden = to === 2; second.hidden = to === 1;
next.hidden = to === 2; actions.hidden = to === 1;
if (focus) (to === 2 ? secondTitle : firstTitle).focus({preventScroll:true});
body.scrollTop = 0;
}
next.addEventListener("click", () => {
var first = null;
Object.keys(need).forEach(function(k){
var blk = blocks[k], old = blk.querySelector(".fac-err"); if (old) old.remove();
var fv = fieldValue(cat, k); if (fv && !(k === "days" && (cat === "hotel" || cat === "sitter") && (!DATE_OK.test(fv.normalize("NFKC")) || !validCalendarDate(fv.normalize("NFKC"))))) return;
var m = el("p", "fac-err", need[k]); m.setAttribute("role", "alert"); m.style.cssText = "color:#b3261e;font-size:.85rem;margin:4px 0"; blk.appendChild(m);
if (!first) first = blk.querySelector("input,select");
});
if (first) { track("inquiry_invalid", {cat: cat, why: "step1"}); first.focus(); return; }
track("inquiry_step2", {cat: cat}); showStep(2, true);
});
back.addEventListener("click", () => { if (!sd || !sd.disabled) showStep(1, true); });
showStep(1, false);
} else {
var bx = el("button", "fac-x", "閉じる"); bx.value = "close"; btns.appendChild(bx);
f.appendChild(btns);
}
dlg.replaceChildren(f);
if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
if (topClose) { topClose.focus({preventScroll:true}); body.scrollTop = 0; }
track("open_inquiry", {cat: cat, id: card.getAttribute("data-fid") || ""});
}
