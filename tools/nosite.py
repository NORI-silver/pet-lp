# [E][F] 公式サイトへの動線をなくす（Nori 2026-12-02「しつけもシッターも霊園も探偵もトリミングも全部そうして。公式サイトへの動線はなくして、裏側では持っておいて」）。
# しつけ・シッター・火葬／霊園・ペット探偵・トリミングの事業者の公式サイトへのリンク（カードの名前・「公式サイト ↗」のボタン・施設ページのボタン）を、
# サイトのどのページからも外す。URL はデータ（tools/*.json の url）にだけ残す（裏側で持つ）。かわりにカードには facility.js が
# 「このサイトから問い合わせる」を出す（送り先のメールがある事業者だけ。/ext-ids.json、booking/Code.gs の extAsk_）。
# 自治体・国のページ（lg.jp・go.jp など）、地図の経路、当サイトのリンクはそのまま。構造化データ（JSON-LD）の url もそのまま（人がたどる動線ではない）。
# gen_areas.py の cardtext のあと・find_data の前に動く。何度動かしても同じ結果になる。
import json, os, re
from urllib.parse import urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
# 分野 → そのデータ（事業者の url を集める）
DATA = {"sougi": "sougi_facilities.json", "trainer": "trainers.json", "sitter": "sitters.json", "trim": "grooming.json", "detective": "maigo_private.json", "rojin": "rojin.json", "hotel": "hotels.json"}  # 老犬ホーム・ペットホテルも（Nori 2026-12-04「全部出して」）
CATS = set(DATA)
GOV = re.compile(r"(\.lg\.jp|\.go\.jp|\.ed\.jp)$|^(www\.)?(city|town|vill|pref)\.")
KEEP = re.compile(r"(^|\.)(google\.[a-z.]+|goo\.gl|shiokonbu\.com)$")
# いろいろな人が使うブログ・ホームページのサービスは、ホスト名だけでなく最初のフォルダまでで見分ける（ほかの分野の事業者のリンクを消さないように）
SHARED = re.compile(r"^(ameblo\.jp|peraichi\.com|jimdofree\.com|jimdo\.com|wixsite\.com|goope\.jp|instagram\.com|facebook\.com|line\.me|lin\.ee|hotpepper\.jp|note\.com|fc2\.com|blogspot\.com|hatenablog\.com|ownd\.jp|studio\.site|wordpress\.com|crayonsite\.(net|com)|shopinfo\.jp|epark\.jp|x\.com|twitter\.com)$")


def key(u):
    s = urlsplit(u.replace("&amp;", "&"))
    h = (s.hostname or "").lower()
    h = h[4:] if h.startswith("www.") else h
    if h == "sites.google.com":  # Google サイトで作った公式サイト（/view/<名前>/ までで見分ける）
        seg = [x for x in s.path.split("/") if x]
        return h + "/" + "/".join(x.lower() for x in seg[:2])
    if SHARED.search(h):
        seg = [x for x in s.path.split("/") if x]
        return h + "/" + (seg[0].lower() if seg else "")
    return h


def _urls(x, out):
    if isinstance(x, dict):
        for k, v in x.items():
            if isinstance(v, str) and k in ("url", "u", "site", "official", "web", "home") and v.startswith("http"): out.add(v)
            else: _urls(v, out)
    elif isinstance(x, list):
        for v in x: _urls(v, out)


def hosts():
    us = set()
    for f in DATA.values():
        p = os.path.join(HERE, f)
        if os.path.exists(p): _urls(json.load(open(p, encoding="utf-8")), us)
    hs = set()
    for u in us:
        h = (urlsplit(u).hostname or "").lower()
        if h and not GOV.search(h) and (h == "sites.google.com" or not KEEP.search(h)): hs.add(key(u))
    return hs - ALLOW


# 事業者から店のページへのリンクを頼まれ、Nori さんが「その会社だけ出す」と決めた会社（例外。2026-12-14 東京DOGS、決定カード）
ALLOW = {"tokyo-dogs.com"}


# 公式サイトのリンクを残す分野のページ（同じ会社がほかの分野にも載っていても、ここでは外さない）
OTHER = {"hospital", "dogrun", "emergency", "hinan", "joto", "inu-yado", "pet-yado", "inu-cafe"}
_HS = None


def hosts_cached():
    global _HS
    if _HS is None: _HS = hosts()
    return _HS


_A = re.compile(r'<a ([^>]*?)href=(\\?")(https?://[^"\\]+)\2([^>]*)>(.*?)</a>', re.S)


def strip(h, hs):
    def rep(m):
        if key(m.group(3)) not in hs: return m.group(0)
        inner = m.group(5)
        txt = re.sub(r"<[^>]+>", "", inner).strip()
        if re.fullmatch(r"(公式サイト|公式ページ|ホームページ)(を見る|を開く|で問い合わせ)?\s*↗?", txt): return ""  # ボタンは消す
        cm = re.search(r'class=(\\?")([^"\\]*)\1', m.group(1) + m.group(4))
        return (f'<span class={cm.group(1)}{cm.group(2)}{cm.group(1)} style={cm.group(1)}text-decoration:none{cm.group(1)}>' if cm else "<span>") + inner + "</span>"  # 名前などは文字だけ残す
    return _A.sub(rep, h)


def build(root):
    hs = hosts()
    n = 0
    for dp, dn, fn in os.walk(root):
        rel = os.path.relpath(dp, root)
        top = rel.split(os.sep)[0]
        if rel != "." and (top.startswith(".") or top in ("tools", "booking", "docs", "tests", "node_modules", "img", "lib", "sns", "ai-kit") or top in OTHER): dn[:] = []; continue
        for f in fn:
            if not (f.endswith(".html") or (f.endswith(".json") and top in ("sougi", "dog-trainer", "pet-sitter", "trimming", "pet-detective", "jichitai", "rojin-home", "pet-hotel"))): continue
            p = os.path.join(dp, f)
            t = open(p, encoding="utf-8").read()
            if "http" not in t and "data-cat=" not in t: continue
            u = strip(t, hs)
            if f.endswith(".html") and "/facility.js" not in u and re.search(r'data-cat="(sougi|trainer|sitter|trim|detective|rojin|hotel)" data-fid=', u):
                u = u.replace("</body>", '<script src="/facility.js" defer></script>\n</body>', 1)  # 「このサイトから問い合わせる」を出す
            if u != t: open(p, "w", encoding="utf-8").write(u); n += 1
    return n


if __name__ == "__main__":
    import sys
    print("nosite", build(sys.argv[1] if len(sys.argv) > 1 else "."), "files")
