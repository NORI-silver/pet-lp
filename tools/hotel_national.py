"""[B] ペットホテルの全国のページ（/pet-hotel/）のカードを軽い形にする（2026-12-19）。

全国のページは県ごとに数件だけ載せ（tools/faccard.py の _HOTEL_NATIONAL_KEEP で固定した施設と、固定のない県の1件）、
施設に公式サイトの事実を足すたびに重さの上限（tests/info-light.test.cjs の gzip 61,440）に近づいていた。
全国のページのカードは「名前・場所・1泊◯円から・くわしいページへのリンク」だけにし、写真・行・詳しく見るは
県のページと施設のページにまかせる。カードの外側の div（data-fid・data-flags・data-k など、さがす箱が使う印）はそのまま残す。
県を選んだときに出る全部のカードは /find-data/ の県のページのカードなので、形は変わらない。
呼び出しは gen_areas.py の cardtext のあと（cardpolicy がカードを作ったあと、find_data の前）。何度かけても同じ結果になる。
"""
import html as _html, os, re

_OPEN = re.compile(r'<div class="emg-item[^"]*"[^>]*\bdata-fid="([^"]+)"[^>]*>')
_ATTR = lambda t, a: (re.search(r'\b%s="([^"]*)"' % a, t) or [None, ""])[1]


def _end(h, i):
    depth = 0
    for m in re.finditer(r"<(/?)div\b[^>]*>", h[i:]):
        depth += -1 if m.group(1) else 1
        if depth == 0:
            return i + m.end()
    return len(h)


def _card(open_tag, body):
    if 'class="hn-b"' in body:  # もう軽い形
        return open_tag + body
    name = _html.unescape(_ATTR(open_tag, "data-name"))
    loc = re.search(r'<p class="pc-loc[^"]*"><span>([^<]+)</span>', body)
    loc = loc.group(1) if loc else _html.unescape(_ATTR(open_tag, "data-city"))
    yen = _ATTR(open_tag, "data-yen")
    dt = re.search(r'<p class="pc-dt"><a href="([^"]+)"', body)
    pm = re.search(r'<p class="pc-m"><a href="([^"]+)"', body)
    href = dt.group(1) if dt else (pm.group(1) if pm else "")
    E = _html.escape
    out = '<div class="fc-body hn-b"><div class="pc-top">'
    out += (f'<a class="pc-n" href="{E(href)}"><b>{E(name)}</b></a>' if href else f'<span class="pc-n"><b>{E(name)}</b></span>')
    if loc:
        out += f'<p class="pc-loc pin"><span>{E(loc)}</span></p>'
    out += "</div>"
    if yen.isdigit():
        out += f'<p class="hn-y">1泊 {int(yen):,}円から</p>'
    if href:
        out += f'<p class="pc-m"><a href="{E(href)}">{"くわしく見る（料金・条件・写真）" if dt else "県のページで見る（料金・条件・写真）"} →</a></p>'
    out += '<div class="pc-a"></div></div></div>'
    cls = _ATTR(open_tag, "class")
    new_cls = cls + (" hn" if "hn" not in cls.split() else "")  # 共通のカード（cs）の形はそのまま（rules_check の [card]）
    return open_tag.replace(f'class="{cls}"', f'class="{new_cls}"', 1) + out


CSS = ('<style id="hn-css">.emg-item.hn{min-height:0}'
       '.hn .pc-n{color:var(--ink,#2b2622);text-decoration:none;font-size:1.02rem;line-height:1.45}'
       '.hn .hn-y{margin:6px 0 0;font-weight:800;font-size:.92rem;color:var(--ink,#2b2622)}'
       '.hn .pc-m{margin:8px 0 0;font-size:.85rem}.hn .pc-m a{color:#a8410a;font-weight:700;text-decoration:none}</style>')


def build(root):
    f = os.path.join(root, "pet-hotel", "index.html")
    if not os.path.exists(f):
        return 0
    h = open(f, encoding="utf-8").read()
    out, i, n = [], 0, 0
    for m in _OPEN.finditer(h):
        if m.start() < i:
            continue
        e = _end(h, m.start())
        out.append(h[i:m.start()])
        out.append(_card(m.group(0), h[m.end():e]))
        i, n = e, n + 1
    out.append(h[i:])
    h2 = "".join(out)
    if 'id="hn-css"' not in h2:
        h2 = h2.replace("</head>", CSS + "\n</head>", 1)
    if h2 != h:
        open(f, "w", encoding="utf-8").write(h2)
    return n
