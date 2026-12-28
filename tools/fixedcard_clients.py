"""Generate compatible V3 clients without changing unversioned client bytes.

The versioned finder reads a marked shard only from an explicit section
attribute. An older tab with the original HTML/script always reads the
unmarked endpoint. A stale V3 tab whose marked shard is no longer deployed
falls back to the current unmarked endpoint on 404.
"""
import json
import re

FIND = '/find-fixed-v3.js'
FACILITY = '/facility-fixed-v3.js'
LAZY = '/find-data-v3/'
HELPER = 'function qtext(c){if(!c.querySelector("[data-fcr]"))return c.textContent;var x=c.cloneNode(true);x.querySelectorAll("[data-fcr]").forEach(s=>s.textContent="未確認");return x.textContent}\n'
_OLD_FETCH = 'fetch("/find-data/" + cat + "/" + SLUG[p] + ".json")'
_NEW_FETCH = 'var old="/find-data/"+cat+"/"+SLUG[p]+".json",v=at(sec,"data-fcr-lazy");\nfetch(v||old).then(r=>v&&r.status===404?fetch(old):r)'


def _once(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f'fixed-card client contract drift: {old}')
    return text.replace(old, new, 1)


def _compact(script):
    # Remove a generated-only inline comment and compact only known function
    # lines below. The readable original source and original payload stay put.
    match = re.search(r'^(if \(!it\._area && it\.getAttribute\("data-ar"\)\) it\._area = it\.getAttribute\("data-ar"\);)  //[^\n]*$', script, re.M)
    if not match:
        raise ValueError('fixed-card finder inline budget contract drift')
    script = _once(script, match[0], match[1]); pairs = (
        ('var parts = location.pathname.split("/"), pfs = Object.keys(SLUG);', 'var parts=location.pathname.split("/"),pfs=Object.keys(SLUG);'),
        ('var routePf = pfs.find(function(p){ return parts[1] === cat && SLUG[p] === parts[2]; }) || "";', 'var routePf=pfs.find(function(p){return parts[1]===cat&&SLUG[p]===parts[2]})||"";'),
        ('var items = Array.from(qa("[data-ffi]"));', 'var items=Array.from(qa("[data-ffi]"));'),
        ('btns.forEach(function(b){ LBL[at(b,"data-k")] = at(b,"data-l") || b.textContent; });', 'btns.forEach(function(b){LBL[at(b,"data-k")]=at(b,"data-l")||b.textContent});'),
        ('if (it._idx === undefined) it._idx = idxCtr++;', 'if(it._idx===undefined)it._idx=idxCtr++;'),
        ('it._k = " " + (at(it,"data-k") || "") + " " + ex.join(" ") + " ";', 'it._k=" "+(at(it,"data-k")||"")+" "+ex.join(" ")+" ";'),
        ('it._no = " " + (at(it,"data-no") || "") + " ";', 'it._no=" "+(at(it,"data-no")||"")+" ";'),
        ('it._p = at(it,"data-pref") || (p ? at(p,"data-pref") : "") || routePf;', 'it._p=at(it,"data-pref")||(p?at(p,"data-pref"):"")||routePf;'),
        ('it._near = it.hasAttribute("data-near") || !!it.closest("[data-near]");', 'it._near=it.hasAttribute("data-near")||!!it.closest("[data-near]");'),
        ('it._yen = +(at(it,"data-yen") || 0) || null;', 'it._yen=+(at(it,"data-yen")||0)||null;'),
        ('it._ll = it.hasAttribute("data-lat") ? [+at(it,"data-lat"), +at(it,"data-lng")] : null;', 'it._ll=it.hasAttribute("data-lat")?[+at(it,"data-lat"),+at(it,"data-lng")]:null;'),
        ('each(it.querySelectorAll(".ux-c-l"), function(r){ var i = r.querySelector("i"); if (i && i.textContent.indexOf("🚗") >= 0) it._area = r.textContent.replace("🚗", "").trim(); });', 'each(it.querySelectorAll(".ux-c-l"),function(r){var i=r.querySelector("i");if(i&&i.textContent.indexOf("🚗")>=0)it._area=r.textContent.replace("🚗","").trim()});'),
        ('if (!sel || fullState[p]) return;', 'if(!sel||fullState[p])return;'),
        ('if (!sec || !sec.querySelector(".fr-more") || !SLUG[p]) return;', 'if(!sec||!sec.querySelector(".fr-more")||!SLUG[p])return;'),
        ('var html = (j.groups || []).map(function(g){', 'var html=(j.groups||[]).map(function(g){'),
        ('if (!html) { fullState[p] = 2; note.remove(); return; }', 'if(!html){fullState[p]=2;note.remove();return}'),
        ('var kids = Array.from(sec.children), first = null, drop = [];', 'var kids=Array.from(sec.children),first=null,drop=[];'),
        ('var isNear = ch.querySelector && ch.querySelector("[data-near]");', 'var isNear=ch.querySelector&&ch.querySelector("[data-near]");'),
        ('if ((ch.classList.contains("fr") && !isNear) || ch.classList.contains("fr-more")) { if (!first) first = ch; drop.push(ch); }', 'if((ch.classList.contains("fr")&&!isNear)||ch.classList.contains("fr-more")){if(!first)first=ch;drop.push(ch)}'),
        ('var note = el("p", "ff-load", "読み込んでいます…");', 'var note=el("p","ff-load","読み込んでいます…");'),
        ('var ex = [at(it,"data-ft"), at(it,"data-tags")].join("|").split("|").filter(Boolean).map(function(x){ return x.trim().replace(/ /g, "_"); });', 'var ex=[at(it,"data-ft"),at(it,"data-tags")].join("|").split("|").filter(Boolean).map(function(x){return x.trim().replace(/ /g,"_")});'),
        ('drop.forEach(function(ch){ each(ch.querySelectorAll("[data-ffi]"), function(it){ old.push(it); }); });', 'drop.forEach(function(ch){each(ch.querySelectorAll("[data-ffi]"),function(it){old.push(it)})});'),
        ('each(sec.querySelectorAll(".ff-full [data-ffi]"), function(it){ initItem(it); items.push(it); });', 'each(sec.querySelectorAll(".ff-full [data-ffi]"),function(it){initItem(it);items.push(it)});'),
    )
    for a,b in pairs:
        script = _once(script, a, b)
    return script


def make(root):
    find = (root/'find.js').read_text(encoding='utf-8')
    facility = (root/'facility.js').read_text(encoding='utf-8')
    slugs = re.findall(r'^var SLUG = (\{[^\n]*\});$', find, re.M)
    if len(slugs) != 1:
        raise ValueError('fixed-card finder prefecture map drift')
    slugs = json.loads(slugs[0]); prefectures = {v:k for k,v in slugs.items()}
    if len(prefectures) != len(slugs):
        raise ValueError('fixed-card finder prefecture map not unique')
    find = _once(find, 'function initItem(it){', HELPER + 'function initItem(it){')
    find = _once(find, 'at(it,"data-q") || it.textContent', 'at(it,"data-q")||qtext(it)')
    find = _once(find, _OLD_FETCH, _NEW_FETCH)
    find = _compact(find)
    facility = _once(facility, 'function norm(t){', HELPER + 'function norm(t){')
    facility = _once(facility, 'norm(c.textContent)', 'norm(qtext(c))')
    clients = {FIND:find, FACILITY:facility}
    for name,text in clients.items():
        if len(text.encode('utf-8')) > 24*1024:
            raise ValueError(f'fixed-card client budget: {name} {len(text.encode("utf-8"))}')
    return clients, prefectures
