# [B] 同じ市区町村のほかの分野のページへのリンク（Nori 2026-12-17「SEO」、coordinator の内部リンクの作業）。
# 動物病院・ペットホテル・ペットと避難の市区町村のページ（動物病院は区のページも）の結果のあと（</main> の前）に、
# 「◯◯市のほかの情報」として、同じ市のほかの分野のページ・市のペットタクシーのページ・県のドッグランの一覧への
# 文字のリンクを入れる。リンクするのは、ページがあって検索に出しているもの（noindex・移した案内のページは除く）だけ。
# ほかのスレッドの分野（葬儀・しつけ・シッター・老犬ホーム・トリミング・ペット探偵）は、置く側にもリンク先にも入れない。
# [B] 12/17 coordinator：動物病院・ペットホテルの市区町村のページには「近くの市区町村の◯◯」も足す。同じ県・同じ分野の
# 検索に出しているページのうち、市区町村の中心（tools/geo.json）が近い順に5つまで。動物病院の区のページは、同じ市のほかの区
# （区の中心は、その区の病院の地点（geo.json の F:vet_clinics.json:id）のまんなか。地点がない区は区の一覧の並びで近いもの）。
# <nav> の中なので、薄いページの字数（tools/thin_gate.py）には数えない。何度動かしても同じ結果になる（べき等）。
import os, re, json, glob, math

MARK = re.compile(r"<!--xcity-->.*?<!--/xcity-->", re.S)
# (フォルダ, ラベルの後ろの言葉)
CATS = [("hospital", "動物病院"), ("pet-hotel", "ペットホテル"), ("hinan", "ペットと避難")]
SKIP_HOSP = {"night", "data", "cat", "exotic", "large", "visit"}
NEAR = {"hospital", "pet-hotel"}  # 「近くの市区町村」を出す分野
NEAR_N = 5


def _km(a, b):
    la = math.radians((a[0] + b[0]) / 2)
    return math.hypot((a[0] - b[0]) * 111.0, (a[1] - b[1]) * 111.0 * math.cos(la))


def _geo(root):
    p = os.path.join(root, "tools", "geo.json")
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {}


def _ward_ll(root, geo):
    """{(県の名前, 市の名前, 区の名前): [lat, lng]}（その区の病院の地点のまんなか）"""
    import sys
    sys.path.insert(0, os.path.join(root, "tools"))
    import gen_vetclinics as V
    pts = {}
    for c in V.VC["clinics"]:
        w = V.ward_of(c); ll = geo.get(f"F:vet_clinics.json:{c.get('id')}")
        if w and ll: pts.setdefault((c["pref"], c["city"], w), []).append(ll)
    return {k: [sum(x[0] for x in v) / len(v), sum(x[1] for x in v) / len(v)] for k, v in pts.items()}, {v: k for k, v in V.WARD_SLUG.items()}


def _muni(root):
    return json.load(open(os.path.join(root, "tools", "municipalities.json"), encoding="utf-8"))


def _is_page(root, path, noindex):
    f = os.path.join(root, path.strip("/"), "index.html")
    if path in noindex or not os.path.exists(f): return False
    h = open(f, encoding="utf-8").read(4000)
    return 'http-equiv="refresh"' not in h and "noindex" not in h


def _pages(root):
    """{(県のフォルダ, 市のフォルダ): {分野: パス}} と、区のページ {(県, 市, 区): パス}"""
    city, wards = {}, {}
    for cat, _ in CATS:
        for f in glob.glob(os.path.join(root, cat, "*", "*", "index.html")):
            p, c = os.path.relpath(os.path.dirname(f), os.path.join(root, cat)).split(os.sep)
            if cat == "hospital" and p in SKIP_HOSP: continue
            if cat == "pet-hotel" and c.startswith("ph"): continue  # 施設1つずつのページ
            city.setdefault((p, c), {})[cat] = f"/{cat}/{p}/{c}/"
        if cat == "hospital":
            for f in glob.glob(os.path.join(root, cat, "*", "*", "*", "index.html")):
                p, c, w = os.path.relpath(os.path.dirname(f), os.path.join(root, cat)).split(os.sep)
                if p in SKIP_HOSP: continue
                wards[(p, c, w)] = f"/{cat}/{p}/{c}/{w}/"
    return city, wards


def _pref_names(root, keys):
    """県のフォルダ → 県の名前（そのフォルダにある市の slug がいちばん多く当たる県）"""
    by = {}
    for m in _muni(root): by.setdefault(m["slug"], set()).add(m["pref"])
    out = {}
    for pf in {p for p, _ in keys}:
        cnt = {}
        for p, c in keys:
            if p == pf:
                for n in by.get(c, ()): cnt[n] = cnt.get(n, 0) + 1
        if cnt: out[pf] = max(cnt, key=cnt.get)
    return out


def _ul(links):
    return '<ul class="other">' + "".join(f'<li><a href="{u}">{t}</a></li>' for t, u in links) + '</ul>'


def _block(name, links, near=(), near_h=""):
    h = f'<h2 class="ux-nav-h">{name}のほかの情報</h2>{_ul(links)}' if links else ""
    if near: h += f'<h2 class="ux-nav-h">{near_h}</h2>{_ul(near)}'
    return (f'<!--xcity--><section style="padding-top:0"><div class="wrap"><nav class="ux-nav xcity" aria-label="{name}のほかの情報">'
            f'{h}</nav></div></section><!--/xcity-->')


def build(root, taxi_cities=(), noindex=()):
    noindex = set(noindex)
    city, wards = _pages(root)
    prefs = _pref_names(root, city.keys())
    names = {(m["pref"], m["slug"]): m["name"] for m in _muni(root)}
    taxi = {(c["pref"], c["city"]): c["path"] for c in taxi_cities}
    geo = _geo(root)
    wll, wname = _ward_ll(root, geo) if wards else ({}, {})
    labs = dict(CATS)
    n = 0

    def near_for(p, c, cat):
        """同じ県・同じ分野の、検索に出している市区町村のページを近い順に"""
        pf = prefs.get(p); here = geo.get(f"C:{pf}{names.get((pf, c))}")
        if not here or cat not in NEAR: return []
        cand = []
        for (p2, c2), by in city.items():
            u = by.get(cat)
            if p2 != p or c2 == c or not u: continue
            nm2 = names.get((pf, c2)); ll = geo.get(f"C:{pf}{nm2}")
            if nm2 and ll and _is_page(root, u, noindex): cand.append((_km(here, ll), nm2, u))
        return [(f"{nm2}の{labs[cat]}", u) for _, nm2, u in sorted(cand)[:NEAR_N]]

    order = list(wname)  # 区の地点が分からないときは、区の一覧（gen_vetclinics.WARD_SLUG）の並びで近いもの

    def near_wards(p, c, w):
        pf = prefs.get(p); ct = names.get((pf, c))
        here = wll.get((pf, ct, wname.get(w)))
        cand = []
        for (p2, c2, w2), u in wards.items():
            if (p2, c2) != (p, c) or w2 == w or w2 not in wname or not _is_page(root, u, noindex): continue
            ll = wll.get((pf, ct, wname[w2]))
            d = _km(here, ll) if here and ll else 1000 + abs(order.index(w2) - order.index(w)) if w in wname else 2000
            cand.append((d, f"{ct}{wname[w2]}", u))
        return [(f"{t}の動物病院", u) for _, t, u in sorted(cand)[:NEAR_N]]

    def links_for(p, c, here):
        pf = prefs.get(p); nm = names.get((pf, c))
        if not nm: return None, []
        out = []
        for cat, lab in CATS:
            u = city.get((p, c), {}).get(cat)
            if cat != here and u and _is_page(root, u, noindex): out.append((f"{nm}の{lab}", u))
        t = taxi.get((pf, nm))
        if t and _is_page(root, t, noindex): out.append((f"{nm}のペットタクシー", t))
        d = f"/dogrun/{p}/"
        if _is_page(root, d, noindex): out.append((f"{pf}のドッグラン", d))
        return nm, out

    def put(path, nm, links, near=(), near_h=""):
        f = os.path.join(root, path.strip("/"), "index.html")
        h = open(f, encoding="utf-8").read()
        h2 = MARK.sub("", h)
        ok = bool(nm and (links or near))
        if ok and "</main>" in h2:
            i = h2.rfind("</main>")
            h2 = h2[:i] + _block(nm, links, near, near_h) + h2[i:]
        if h2 != h:
            open(f, "w", encoding="utf-8").write(h2)
        return 1 if ok else 0

    for (p, c), by in city.items():
        for cat, u in by.items():
            if not _is_page(root, u, noindex): continue
            nm, ls = links_for(p, c, cat)
            n += put(u, nm, ls, near_for(p, c, cat), f"近くの市区町村の{labs[cat]}")
    for (p, c, w), u in wards.items():
        if not _is_page(root, u, noindex): continue
        nm, ls = links_for(p, c, "hospital")
        n += put(u, nm, ls, near_wards(p, c, w), f"{nm}のほかの区の動物病院")
    return n
