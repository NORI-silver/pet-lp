# -*- coding: utf-8 -*-
"""カードの行の文を、公式サイトから写したままの形から読みやすい短い文にそろえる（Nori 2026-11-30 のスクショ：
「出張：※出張エリア:松戸市、市川市、」・トレーナーのカードにホテルの受付時間・かっこで囲んだだけの資格・「年齢 ワクチン…」）。

- 意味は変えない。言葉を足さない。写したときに付いた印・区切り・かっこ・同じ項目名のくり返しだけを取る。
- 途中で終わる文（「…をもとに、」）は、前の文の切れ目（。）まで。切れ目がなければ出さない（空を返す）。
- ほかの分野の話（トレーナー・トリミング・シッターのカードの「ホテルの受付時間」など）の文は取る。
tools/rules_check.py の [cardtext] が同じ形をページで止める（BAD）。
"""
import re

# 写したときに残る印
_JUNK = re.compile(r"<!--|-->|&lt;!--|--&gt;")
# 時間・料金・地域などの項目名（値の頭に付いていたら、カードの項目名と重なるので取る）
_LABEL_TAIL = r"(?:時間|エリア|地域|範囲|料金|資格|名|日|もの|方法|内容)"
# 文が終わっていない形
_OPEN_END = re.compile(r"(?:て|で|に|が|は|を|と|も|ず|し|り|ので|けど|ため|場合|より|から|ながら)[、，,]$|[、，,・／/:：（(「]$")
# ほかの分野の話（カードの分野 → その分野のカードに出さない言葉）
_OTHER = {
    "trainer": re.compile(r"(?:ペット)?ホテル|トリミング|シャンプー"),
    "trim": re.compile(r"(?:ペット)?ホテル|しつけ教室|訓練"),
    "sitter": re.compile(r"(?:ペット)?ホテルの?(?:受付|お預かり|お迎え)"),
}
_TIME_LAB = re.compile(r"受付|営業|時間|休")


def _seg_drop_other(v, cat):
    rx = _OTHER.get(cat)
    if not rx or not rx.search(v): return v
    segs = re.split(r"(?<=。)|\s*※\s*", v)
    keep = [s for s in segs if s.strip() and not rx.search(s)]
    return "".join(keep).strip()


def tidy(v, lab="", cat=""):
    if not v: return v
    s = _JUNK.sub("", str(v))
    s = s.replace("　", " ")
    s = re.sub(r"\s+", " ", s).strip()
    if cat and _TIME_LAB.search(lab or ""):
        s = _seg_drop_other(s, cat)
    # ※ は区切り：頭なら取り、途中なら文の切れ目にする
    s = re.sub(r"(^|[：:「（(])\s*[※＊*]+\s*", r"\1", s)
    s = re.sub(r"\s*[※＊]\s*", "。", s)
    # 日本語の項目名のあとの半角の「:」は「：」（時刻の 9:00 はそのまま）
    s = re.sub(r"(?<=[^\x00-\x7f]) ?: ?(?=\D)", "：", s)
    s = re.sub(r"(?<=[^\x00-\x7f]):(?=\d)", "：", s)
    # 頭の区切り
    s = re.sub(r"^[、。，,・：:）)\-－―\s]+", "", s)
    # 値の頭のくり返しの項目名（カードの項目名と同じもの：受付時間の行の「受付時間：」、地域の行の「出張エリア：」など）
    for _ in range(2):
        m = re.match(r"^([^：。、\s]{1,10})\s*：\s*(?=\S)", s)
        if not m or not lab or m.group(1).endswith("など"): break
        t_ = m.group(1)
        if not (t_ in lab or lab.split("・")[0] in t_ or (len(t_) >= 2 and t_[-2:] in lab) or re.search(r"(エリア|地域|範囲)$", t_) and re.search(r"地域|場所|エリア", lab)): break
        s = s[m.end():]
    # 中の「出張：出張エリア：」の重なり
    s = re.sub(r"(^|：)\s*[^：。、\s]{1,8}(?:エリア|地域|範囲)\s*：\s*", r"\1", s)
    # 全体をかっこで囲んだだけの値
    m = re.match(r"^[（(]\s*([^（()）]+?)\s*[)）]$", s)
    if m: s = m.group(1)
    # かっこの内側のすき間
    s = re.sub(r"([（(])\s+", r"\1", s)
    s = re.sub(r"\s+([)）])", r"\1", s)
    s = re.sub(r"、\s+", "、", s)
    s = re.sub(r"。{2,}", "。", s)
    s = s.strip()
    # 出どころの言い方（「公式サイトの◯◯より。」）は取る。出典はデータにだけ（Nori 2026-11-30）
    s = re.sub(r"(^|(?<=。))\s*公式サイト(?:の[^。]{0,40}?)?より[。、：:]?\s*", "", s)
    # 料金：基本の料金を先に、時間外・延長・超過などの上乗せはあとに（「時間外…1,650円+1泊…4,400円」→「1泊…4,400円／時間外…1,650円」）
    if "料金" in (lab or "") and not re.match(r"^[^：]{1,12}など：", s):
        segs = [x.strip() for x in re.split(r"(?<=円)\s*[+＋]\s*|\s*／\s*", s) if x.strip()]
        _add = re.compile(r"^(時間外|延長|追加|超過|オプション)|超過")
        if len(segs) > 1 and _add.search(segs[0]) and any(not _add.search(x) and re.search(r"円", x) for x in segs):
            s = "／".join([x for x in segs if not _add.search(x)] + [x for x in segs if _add.search(x)])
    # 終わっていない文：前の文の切れ目まで。なければ区切りの記号だけ取る。それでも途中の形なら出さない
    if _OPEN_END.search(s):
        cut = s.rfind("。")
        if cut >= 8:
            s = s[:cut + 1]
        else:
            s = re.sub(r"[、，,・／/:：（(「\s]+$", "", s)
            if _OPEN_END.search(s + "、") and re.search(r"(?:て|で|に|が|は|を|と|も|ず|し|り|ので|けど|ため|場合|より|から|ながら)$", s):
                return ""
    return s.strip()


# ページに残っていたら止める形（rules_check.py の [cardtext]）
BAD = [
    ("※の印", re.compile(r"※")),
    ("写したときの印", re.compile(r"-->|<!--")),
    ("区切りで終わる", re.compile(r"[、，,・／/:：（(「]$")),
    ("区切りで始まる", re.compile(r"^[、。，,・：:）)]")),
    ("かっこで囲んだだけ", re.compile(r"^[（(][^（()）]*[)）]$")),
    ("項目名のくり返し", re.compile(r"^[^：]{1,8}：\s*[^：。、\s]{1,8}(?:エリア|地域|範囲)\s*[:：]")),
    ("出どころの言葉", re.compile(r"公式サイト[^。]{0,20}より|出典[：:]")),
]


def bad(t):
    return [n for n, rx in BAD if rx.search(t)]


def _fix_span(inner, lab=""):
    import html as H
    if "<" not in inner:
        t = tidy(H.unescape(inner), lab)
        return H.escape(t, quote=False) if t else None
    # リンクなどをふくむ行：文の部分だけ、印と区切りを取る
    parts = re.split(r"(<[^>]+>)", inner)
    for i, p in enumerate(parts):
        if p and not p.startswith("<"):
            p = _JUNK.sub("", p)
            p = re.sub(r"(^|[：:「（(])\s*[※＊]+\s*", r"\1", p)
            p = re.sub(r"\s*[※＊]\s*", "。", p)
            parts[i] = p
    return "".join(parts)


_ROWS = [
    re.compile(r'(<li class="[^"]*"><b>([^<]*)</b><span>)(.*?)(</span></li>)'),
    re.compile(r'(<p class="fc-line"[^>]*><span[^>]*>)()(.*?)(</span></p>)', re.S),
    re.compile(r'(<p class="ux-c-l[^"]*">(?:<i[^>]*>[^<]*</i>)?<span>)()(.*?)(</span></p>)', re.S),
]


def page(h):
    """どの分野のカードの行も、最後に同じ決まりでそろえる（cardskin.build から）。行が空になったら行ごと取る。"""
    if "<span>" not in h: return h
    for rx in _ROWS:
        def rep(m):
            new = _fix_span(m.group(3), m.group(2))
            if new is None or not re.sub(r"<[^>]+>", "", new).strip():
                return ""
            return m.group(1) + new + m.group(4)
        h = rx.sub(rep, h)
    def dl(m):
        def p_(mm):
            inner = mm.group(1)
            k = re.match(r"([^：<]{1,12})：(.*)$", inner, re.S)
            if k and "<" not in k.group(2):
                v = _fix_span(k.group(2), k.group(1))
                return f"<p>{k.group(1)}：{v}</p>" if v else ""
            v = _fix_span(inner)
            return f"<p>{v}</p>" if v else ""
        return m.group(1) + re.sub(r"<p>(.*?)</p>", p_, m.group(2), flags=re.S) + m.group(3)
    return re.sub(r'(<div class="pc-dl">)(.*?)(</div></details>)', dl, h, flags=re.S)


def build(root):
    import os
    n = 0
    for dp, dn, fn in os.walk(root):
        rel = os.path.relpath(dp, root)
        if rel != "." and rel.split(os.sep)[0].startswith("."): dn[:] = []; continue
        if "index.html" not in fn: continue
        f = os.path.join(dp, "index.html")
        t = open(f, encoding="utf-8").read()
        if "<span>" not in t or 'http-equiv="refresh"' in t: continue
        u = page(t)
        if u != t: open(f, "w", encoding="utf-8").write(u); n += 1
    return n
