#!/usr/bin/env python3
"""[B] 題名・説明文の書きかえで、検索の言葉を消さないための見張り（2026-12-20）。

12/16 の題名の書きかえで「料金」「休診日」「大型犬」などの言葉が題名から消え、
「病院名 料金」「犬 預（ける）」の表示が減った（#1434・#1441 で戻した）。同じことをくり返さないために、
検索の言葉の控え（tools/gsc_title_terms.json）を持っておき、題名・説明文からその言葉が消えたら
seo_check.py が「注意」を出す。CI では検索の数字は取りに行かず、リポジトリに置いた控えだけを見る。

控えの作り方（運営側。検索の数字は公開してよい言葉だけ＝5回以上表示された検索の言葉）：
  python3 tools/title_guard.py build <GSCの書き出し.json ...> --ref <題名が良かったころのコミット> --period 2026-12-01〜2026-12-15
  - 書き出しは {"rows":[{"keys":[検索の言葉, URL], "impressions":…}, …]} の形（query と page の2軸）。
  - その時点（--ref）の題名・説明文に入っていた言葉だけを「守る言葉」にする（もとから入っていない言葉は出さない）。
見る：python3 tools/title_guard.py check .   （seo_check.py からも呼ぶ）
"""
import json, os, re, subprocess, sys, unicodedata

ROOT = os.path.dirname(os.path.abspath(__file__))
SNAP = os.path.join(ROOT, "gsc_title_terms.json")
SITE = "https://pet.shiokonbu.com"
MIN_IMP = 5
# 題名に入れる言葉ではないもの（場所・気持ち・まとめサイトの言葉）。守る言葉にしない。
SKIP = {"レビュー", "口コミ", "クチコミ", "評判", "近く", "近くの", "周辺", "おすすめ", "安い", "格安", "高い", "閉店",
        "どこ", "とは", "は", "の", "で", "に", "を", "現在", "営業", "中", "2025", "2026", "何", "ある", "？", "?"}


def norm(s):
    s = unicodedata.normalize("NFKC", s or "").lower()
    return re.sub(r"[\s・･,，、。「」『』（）()\[\]【】｜|/／〜~\-ー]+", "", s)


def terms_of(q):
    out = []
    for w in re.split(r"\s+", unicodedata.normalize("NFKC", q).strip()):
        w2 = norm(w)
        if not w2 or w in SKIP or w2 in SKIP: continue
        if re.fullmatch(r"[a-z0-9]{1,2}", w2): continue
        out.append(w2)
    return out


def head_of(html):
    t = re.search(r"<title>([^<]*)</title>", html)
    d = re.search(r'<meta name="description" content="([^"]*)"', html)
    h = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.S)
    return " ".join(x.group(1) for x in (t, d, h) if x)


def _file(path):
    rel = path.lstrip("/")
    return rel + "index.html" if (rel == "" or rel.endswith("/")) else rel


def build(exports, ref, period):
    imp = {}
    for f in exports:
        for r in json.load(open(f, encoding="utf-8")).get("rows", []):
            q, u = r["keys"][:2]
            if not u.startswith(SITE): continue
            k = (u[len(SITE):], q)
            imp[k] = max(imp.get(k, 0), r["impressions"])
    pages = {}
    for (p, q), n in imp.items():
        if n < MIN_IMP: continue
        pages.setdefault(p, {})[q] = n
    out = {}
    for p, qs in sorted(pages.items()):
        try:
            html = subprocess.run(["git", "show", f"{ref}:{_file(p)}"], capture_output=True, text=True, check=True).stdout
        except subprocess.CalledProcessError:
            continue
        have = norm(head_of(html))
        keep = sorted({w for q in qs for w in terms_of(q) if w in have})
        if keep:
            out[p] = {"terms": keep, "q": sorted(([q, n] for q, n in qs.items()), key=lambda x: -x[1])[:8]}
    snap = {"_説明": "題名・説明文・h1 から消さない検索の言葉（tools/title_guard.py）。GSC の" + period + "に5回以上表示された検索の言葉のうち、"
                    + ref + " の時点の題名・説明文に入っていた言葉。",
            "period": period, "ref": ref, "pages": out}
    json.dump(snap, open(SNAP, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("title_guard:", len(out), "pages")


def check(root):
    """消えた言葉の一覧 [(path, 言葉, いちばん多い検索)]。ページがない（消した・移した）ものは見ない。"""
    if not os.path.exists(SNAP): return []
    snap = json.load(open(SNAP, encoding="utf-8"))
    lost = []
    for p, v in snap.get("pages", {}).items():
        f = os.path.join(root, _file(p))
        if not os.path.exists(f): continue
        html = open(f, encoding="utf-8").read()
        if 'name="robots" content="noindex' in html: continue
        have = norm(head_of(html))
        for w in v["terms"]:
            if w not in have:
                q = next((q for q, _ in v["q"] if w in [norm(t) for t in terms_of(q)]), "")
                lost.append((p, w, q))
    return lost


if __name__ == "__main__":
    a = sys.argv[1:]
    if a and a[0] == "build":
        ref = a[a.index("--ref") + 1]; per = a[a.index("--period") + 1]
        build([x for x in a[1:] if x.endswith(".json") or x.endswith(".txt")], ref, per)
    else:
        L = check(a[1] if len(a) > 1 else ".")
        for p, w, q in L: print(f"注意: {SITE}{p}: 題名・説明文から検索の言葉「{w}」が消えた（検索「{q}」）")
        print(f"title_guard: 消えた言葉 {len(L)}件")
