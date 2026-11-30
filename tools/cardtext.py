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

# 書き方の決まり（Nori 2026-11-30「記載方法がバラバラなので揃えたい」の決まりの図）：値は変えず、書き方だけそろえる
_ZEN = str.maketrans("０１２３４５６７８９％", "0123456789%")
_BUL = "◆●■□◎◇○▼▽▲△★☆"
_WD = "月火水木金土日"


def _bracket(m, lab, start=False):
    x = m.group(2).strip()
    pre = "" if start else "／"
    if re.search(r"税", x) and len(x) <= 6:
        return f"（{x}）"
    if re.search(r"(営業|受付|時間|定休|休業|休日|料金|価格|エリア|地域)", x) and len(x) <= 8 and lab and (x[-2:] in lab or lab[-2:] in x or (re.search(r"休", x) and re.search(r"休", lab))):
        return pre
    return pre + x + "："

# です・ます の決まった言い方を、意味を変えずに短い形に（「お受けしておりません」→「不可」など）。言葉を足さない
_CJK = r"\u4e00-\u9fff\u30a0-\u30ff\u3005"
_END = r"(?=[。！!）)、]|$|\s|／)"
_PLAIN = [
    (r"(?:^|(?<=[。！!])|(?:ので|ため)、?)\s*(?:まずは|詳しくは|くわしくは|お気軽に|ご確認の上、?\s*お気軽に)?\s*(?:お問い?合わせ|お問合せ|ご相談|ご連絡)(?:ページをご利用)?\s*(?:ください|下さい)(?:ませ)?[。！!]?", ""),
    (r"(?:(?:ので|ため)、?)?\s*(?:予め|あらかじめ)?ご了承(?:のほど)?(?:ください|下さい|願います)(?:ませ)?", ""),
    (r"(?:何卒)?(?:どうぞ)?よろしくお願い(?:いた|致)?します", ""),
    (r"(?:お受け|対応|お預かり|お世話)(?:は)?(?:いた|致)?(?:して(?:おり|い)ません|できません|しかねます)|(?:承って|受け付けて)(?:おり|い)ません|お預かり(?:は)?できません", "不可"),
    (r"(?:ご|お)?相談(?:ください|下さい)(?:ませ)?", "相談可"),
    (r"(?:ご|お)?相談(?:いただけ|頂け)ます", "相談可"),
    (r"(?:ご)?利用(?:いただけ|頂け|でき)ます", "利用可"),
    (r"(?:承って(?:おり|い)ます|承ります)", "可"),
    (r"(?<=[円）)])(?:を|が)?\s*(?:別途)?(?:頂戴|ちょうだい)?(?:いただ|頂)(?:いて(?:おり|い)ます|きます)|(?<=[円）)])(?:を)?\s*(?:頂戴(?:いた|致|し)?(?:して(?:おり|い))?ます)", ""),
    (r"とさせて(?:いただ|頂)きます", ""),
    (r"(?:を|が)?\s*別途\s*(?:頂戴|いただ|頂)\S{0,8}?ます", "（別途）"),
    (r"(?<=[円）)])\s*(?:を)?\s*(?:頂戴|いただ|頂)\S{0,8}?ます", ""),
    (r"(?:を)?ご利用(?:ください|下さい)(?:ませ)?", "を利用"),
    (r"(?<=[台分に])(?:ございます|あります)", "あり"),
    (r"(?<!で)(?:は|が)(?:ありません|ございません)(?!が|ので|けど|から)", "なし"),
    (r"(?:は)?行って(?:おり|い)ません(?!が|ので|けど|から)", "なし"),
    (r"行って(?:おり|い)ます", "行う"),
    (r"まで(?:と|に)なります", "まで"),
    (r"ものです", "もの"),
    (r"(〜\s*[\d,]+円)まで", r"\1"),
    (r"(?:を)?ご用意(?:させて(?:いただ|頂)(?:いて(?:おり|い)|き)|して(?:おり|い)|いたし|し)ます", "あり"),
    (r"(お預かり|お世話|お受け|送迎|対応|ご案内|お迎え)(?:を)?(も)?(?:いた|致)?し(?:て(?:おり|い))?ます", r"\1\2"),
    (r"(お預かり|お世話|お受け|送迎|対応|ご案内|お迎え)(?:が)?(?:でき|出来)ます", r"\1可"),
    (r"(?<=[場合事こと実績駐車場])(?:が|も)?(?:ございます|あります)", "あり"),
    (r"(?:は|が)ございません(?!が|ので|けど|から)", "なし"),
    (r"(?:を)?お願い(?:いた|致)?(?:します|申し上げます)", ""),
    (r"と(?:なって|して)(?:おり|い)ます", ""),
    (r"(?<![致])(?<=[" + _CJK + r"])(?:を)?(?:させて(?:いただ|頂)き|いたし|致し|して(?:おり|い)|し)ます", ""),
    (r"(?<=[" + _CJK + r"])され?ます", ""),
    (r"(?<=[" + _CJK + r"])できます", "可"),
    (r"(?<=[" + _CJK + r"])(?:が)?かかります", "がかかる"),
]
_PLAIN = [(re.compile("(?:" + a + ")" + ("" if re.search(r"ください|了承|お願い|円|まで|もの|ご用意", a) else _END)), b) for a, b in _PLAIN]


def plain(s):
    import jplain
    for rx, b in _PLAIN:
        s = rx.sub(b, s)
    s = jplain.short(jplain.plain(s))
    s = re.sub(r"(?<![のん])\s*(?:です|でございます|で(?:ござい|あり)ます|となります|になります)" + _END, "", s)
    s = re.sub(r"\s*。\s*(?=。|$)", "。", s)
    s = re.sub(r"(^|[。／])\s*[。、]+", r"\1", s)
    return s.strip()


def fmt(s, lab=""):
    s = s.translate(_ZEN).replace("｡", "。").replace("､", "、")
    s = re.sub(r"[\x00-\x08\x0b-\x1f]", "", s)
    s = re.sub(r"(?<=[ぁ-ん])\s+(?=ます|です|ません|ました)", "", s)
    s = re.sub(r"(?<=\d)[，](?=\d{3})", ",", s)
    s = re.sub(r"(?<=\d)：(?=\d{2}(?!\d))", ":", s)
    # 円：¥1,000 → 1,000円
    s = re.sub(r"[¥￥]\s*([\d,]+(?:\.\d+)?)\s*円?", r"\1円", s)
    # 〜でつなぐ
    s = re.sub(r"\s*[~～]\s*", "〜", s)
    s = re.sub(r"(?<=\d)\s*[-－]\s*(?=\d{1,2}:\d{2})", "〜", s)
    # 【見出し】＜見出し＞［見出し］
    s = re.sub(r"(^|\s|／|。|)\s*[【＜〈《<\[［]([^】＞〉》>\]［］]{1,20})[】＞〉》>\]］]\s*[：:]?\s*", lambda m: (m.group(1) if m.group(1) in ("／", "。") else "") + _bracket(m, lab, m.start() == 0 or m.group(1) in ("／", "。") or (m.start() > 0 and s[m.start() - 1] in "／。（(：")), s)
    s = re.sub(r"[【＜〈《]([^】＞〉》]{1,80})[】＞〉》]", lambda m: f"（{m.group(1)}）", s)
    # かっこ・区切り
    s = re.sub(r"\(([^()]*[^\x00-\x7f][^()]*)\)", r"（\1）", s)
    s = re.sub(r"\s*/\s+|\s+/\s*(?!\d)", "／", s)
    s = re.sub(r"(?<!\d)\s+:\s+|(?<=[)）])\s*:\s*", "：", s)
    # 箇条書きの印：頭と「／」「：」のあとは取る、間の印は「／」
    s = re.sub(r"(^|[／：、（])\s*[" + _BUL + r"]+\s*", r"\1", s)
    s = re.sub(r"\s+[" + _BUL + r"]+\s*", "／", s)
    s = re.sub(r"[" + _BUL.replace("○", "") + r"]", "", s)
    if s.count("【") != s.count("】"): s = re.sub(r"[【】]", "", s)
    s = re.sub(r"(AM|PM|am|pm)\s*(\d{1,2}):(\d{2})", lambda m: f"{int(m.group(2)) + (12 if m.group(1).lower() == 'pm' and int(m.group(2)) < 12 else 0)}:{m.group(3)}", s)
    if re.search(r"時間|営業|受付", lab or ""):
        def hm(h, mi, pm):
            h = int(h) + (12 if pm and int(h) < 12 else 0)
            return f"{h}:{int(mi or 0):02d}"
        s = re.sub(r"(午前|午後|AM|PM|am|pm)?\s*(\d{1,2})時(?:(\d{1,2})分|半)?(?![\d間分])",
                   lambda m: hm(m.group(2), m.group(3) or (30 if "半" in m.group(0) else 0), m.group(1) in ("午後", "PM", "pm")) if int(m.group(2)) <= 24 else m.group(0), s)
        s = re.sub(r"(?<=〜)\s*(午前|午後)\s*(\d{1,2}:\d{2})", lambda m: (f"{int(m.group(2).split(':')[0]) + 12}:{m.group(2).split(':')[1]}" if m.group(1) == "午後" and int(m.group(2).split(':')[0]) < 12 else m.group(2)), s)
        s = re.sub(r"^(営業|受付)(時間)?\s*(は|：|:|/|／)?\s*(?=\d)", "", s)
        s = re.sub(r"(?<=[）)])\s+(?=\d{1,2}:\d{2})", "／", s)
    if re.search(r"休", lab or ""):
        s = re.sub(r"^(定休日|休業日|店休日|休日|定休|休み|CLOSE|Close|close)\s*[：:]?\s*", "", s)
        s = re.sub(r"毎週\s*(?=[" + _WD + r"])", "", s)
        s = re.sub(r"([" + _WD + r"])曜日", r"\1曜", s)
    # 名詞のあとの「です」「となります」、決まった です・ます の言い方は短い形に（言葉は変えない）
    s = plain(s)
    s = re.sub(r"^([^。]{1,60})。$", r"\1", s)
    s = re.sub(r"\s*[／/]?\s*／[\s／/]*", "／", s).strip("／ ")
    s = re.sub(r"：／|／：", "：", s)
    return s


def tidy(v, lab="", cat=""):
    if not v: return v
    s = _JUNK.sub("", str(v))
    s = s.replace("　", " ")
    s = re.sub(r"\s+", " ", s).strip()
    s = fmt(s, lab)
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
    # 上乗せの額だけの料金（「1泊の料金が1000円アップ」）は、基本料金に見えないよう「追加料金など：」をつける
    if "料金" in (lab or "") and not re.match(r"^((延長|入所金)・)?追加料金など：", s):
        a = re.search(r"[0-9,]+円", s)
        if a and re.match(r"^(追加|アップ|増し|プラス|UP)(?![^0-9]{0,6}[0-9])", s[a.end():]):
            s = "追加料金など：" + s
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
    # 書き方の決まり（2026-11-30 の図）
    ("¥の印", re.compile(r"[¥￥]\s*\d")),
    ("全角の数字", re.compile(r"[０-９]")),
    ("【】の見出し", re.compile(r"[【】]")),
    ("箇条書きの印", re.compile(r"[◆●■□◎◇▼★☆]")),
    ("〜でない区切り", re.compile(r"\d\s*[~～]\s*\d")),
    ("「です」で終わる", re.compile(r"(?:です|となります|になります)[。]?$")),
    ("お願いの文", re.compile(r"(?:ください|下さい)(?:ませ)?[。！!♪]*(?=$|／|。)")),
    ("文の形（「〜を行っている」「〜はない」）", re.compile(r"(?:を行っている|を行う|(?<!で)はない|がない|がある|はある|をお願いしている)(?=$|。|／)")),
    ("です・ます", re.compile(r"(?<![のん])(?:です|ます|ません|ました)(?=[。、（）()！!／\s]|$)")),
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


def dl_inner(x):
    """「詳しく見る」の中の <p>項目：値</p> をそろえる"""
    def p_(mm):
        inner = mm.group(1)
        k = re.match(r"([^：<]{1,12})：(.*)$", inner, re.S)
        if k and "<" not in k.group(2):
            v = _fix_span(k.group(2), k.group(1))
            return f"<p>{k.group(1)}：{v}</p>" if v else ""
        v = _fix_span(inner)
        return f"<p>{v}</p>" if v else ""
    return re.sub(r"<p>(.*?)</p>", p_, x, flags=re.S)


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
        return m.group(1) + dl_inner(m.group(2)) + m.group(3)
    return re.sub(r'(<div class="pc-dl">)(.*?)(</div></details>)', dl, h, flags=re.S)


def build(root):
    import os
    n = 0
    for dp, dn, fn in os.walk(root):
        rel = os.path.relpath(dp, root)
        if rel != "." and rel.split(os.sep)[0].startswith("."): dn[:] = []; continue
        if "more.json" in fn:
            import json
            mf = os.path.join(dp, "more.json")
            try:
                d = json.load(open(mf, encoding="utf-8"))
            except Exception:
                d = None
            if isinstance(d, dict):
                d2 = {k: (dl_inner(v) if k.startswith("pc:") and isinstance(v, str) else v) for k, v in d.items()}
                if d2 != d: open(mf, "w", encoding="utf-8").write(json.dumps(d2, ensure_ascii=False)); n += 1
        if "index.html" not in fn: continue
        f = os.path.join(dp, "index.html")
        t = open(f, encoding="utf-8").read()
        if "<span>" not in t or 'http-equiv="refresh"' in t: continue
        u = page(t)
        if u != t: open(f, "w", encoding="utf-8").write(u); n += 1
    return n
