# [B] 同じ市区町村のほかの分野のページへのリンク（Nori 2026-12-17「SEO」、coordinator の内部リンクの作業）。
# 動物病院・ペットホテル・ペットと避難の市区町村のページ（動物病院は区のページも）の結果のあと（</main> の前）に、
# 「◯◯市のほかの情報」として、同じ市のほかの分野のページ・市のペットタクシーのページ・県のドッグランの一覧への
# 文字のリンクを入れる。リンクするのは、ページがあって検索に出しているもの（noindex・移した案内のページは除く）だけ。
# ほかのスレッドの分野（葬儀・しつけ・シッター・老犬ホーム・トリミング・ペット探偵）は、置く側にもリンク先にも入れない。
# <nav> の中なので、薄いページの字数（tools/thin_gate.py）には数えない。何度動かしても同じ結果になる（べき等）。
import os, re, json, glob

MARK = re.compile(r"<!--xcity-->.*?<!--/xcity-->", re.S)
# (フォルダ, ラベルの後ろの言葉)
CATS = [("hospital", "動物病院"), ("pet-hotel", "ペットホテル"), ("hinan", "ペットと避難")]
SKIP_HOSP = {"night", "data", "cat", "exotic", "large", "visit"}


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


def _block(name, links):
    lis = "".join(f'<li><a href="{u}">{t}</a></li>' for t, u in links)
    return (f'<!--xcity--><section style="padding-top:0"><div class="wrap"><nav class="ux-nav xcity" aria-label="{name}のほかの情報">'
            f'<h2 class="ux-nav-h">{name}のほかの情報</h2><ul class="other">{lis}</ul></nav></div></section><!--/xcity-->')


def build(root, taxi_cities=(), noindex=()):
    noindex = set(noindex)
    city, wards = _pages(root)
    prefs = _pref_names(root, city.keys())
    names = {(m["pref"], m["slug"]): m["name"] for m in _muni(root)}
    taxi = {(c["pref"], c["city"]): c["path"] for c in taxi_cities}
    n = 0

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

    def put(path, nm, links):
        f = os.path.join(root, path.strip("/"), "index.html")
        h = open(f, encoding="utf-8").read()
        h2 = MARK.sub("", h)
        if nm and links and "</main>" in h2:
            i = h2.rfind("</main>")
            h2 = h2[:i] + _block(nm, links) + h2[i:]
        if h2 != h:
            open(f, "w", encoding="utf-8").write(h2)
        return 1 if (nm and links) else 0

    for (p, c), by in city.items():
        for cat, u in by.items():
            if not _is_page(root, u, noindex): continue
            nm, ls = links_for(p, c, cat)
            n += put(u, nm, ls)
    for (p, c, w), u in wards.items():
        if not _is_page(root, u, noindex): continue
        nm, ls = links_for(p, c, "hospital")
        n += put(u, nm, ls)
    return n
