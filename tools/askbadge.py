"""カードの空いている項目の灰色の札を「事業者に問い合わせ」で見せる（Nori 2026-12-06「1」・AGENTS.md：「未確認」「不明」とは書かない）。

中の決まり（cardpolicy・fixedcard_rows の固定行の証明）は前のまま <em>未確認</em> を目印に使う。
gen_areas.py の最後で apply() が見える文だけを置きかえ、fixedcard_rows の前に restore() で目印に戻す（何度動かしても同じ）。
"""
import os, re

_RX = {w: re.compile(r'(<li class=\\?"[a-z]+ uc\\?"><b>[^<]*<\\?/b><span><em>)' + w + r'(<\\?/em><\\?/span>)') for w in ("未確認", "事業者に問い合わせ")}
SKIP = {".git", "node_modules", "lib", "img", "tools", "tests", "docs"}


def _files(root):
    for d, ds, fs in os.walk(root):
        ds[:] = [x for x in ds if x not in SKIP]
        for f in fs:
            if f.endswith((".html", ".json")):
                yield os.path.join(d, f)


def _run(root, old, new):
    n = 0
    for p in _files(root):
        try:
            t = open(p, encoding="utf-8").read()
        except Exception:
            continue
        if old not in t:
            continue
        g = _RX[old].sub(lambda m: m.group(1) + new + m.group(2), t)
        if g != t:
            open(p, "w", encoding="utf-8").write(g)
            n += 1
    return n


def apply(root):
    return _run(root, "未確認", "事業者に問い合わせ")


def restore(root):
    return _run(root, "事業者に問い合わせ", "未確認")
