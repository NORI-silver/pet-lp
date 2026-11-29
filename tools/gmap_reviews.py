"""全部の分野の施設カードに「口コミ」（地図サービスの星・件数・本文）を付けるための照合データ。

Nori 2026-11-29「グーグルの口コミがでるように全てのカードに設置して」。
- カードには <div class="emg-score" data-id="ID"></div> を置くだけ（/reviews.js が「口コミ」のボタンにし、押したときだけ取り寄せる）。
- 照合のための名前・住所は /rv/<0〜31>.json（公開のページに出ている名前・都道府県・市区町村・番地まで）に書く。
  booking/Code.gs の facRec_ がこのファイルを読み、地図の検索の結果を「名前」と「住所」で照らし合わせ、合ったときだけ場所のIDを覚える。
  番地まで分かる施設：名前が合い、地図の住所が番地までふくむとき。番地が分からない施設：名前がほぼ同じで、同じ市区町村に1件だけのとき。
  合わなければ何も出さない（推測で別の場所の口コミを出さない）。点数・件数・本文は保存しない（規約）。電話番号はここに入れない。
- 新しい分野・データを足したら SOURCES に足す。
"""
import json, os, re, unicodedata

T = os.path.dirname(os.path.abspath(__file__))
SHARDS = 32
PREF_RE = re.compile(r"^(北海道|東京都|京都府|大阪府|.{2,3}県)")

# (データのファイル, 一覧のキー（None は分野ごとの辞書）, 分野)
SOURCES = [
    ("vet_clinics.json", "clinics", "hospital"),
    ("hospitals.json", ("visit", "cat", "exotic", "large"), "hospital"),
    ("trainers.json", "trainers", "trainer"),
    ("sitters.json", "sitters", "sitter"),
    ("grooming.json", "groomers", "trim"),
    ("hotels.json", "hotels", "hotel"),
    # 老犬・老猫ホームは入れない：確かめ済みの場所ID＋住所・電話の照合だけで出す（tools/rojin_review.py、2026-11-29 の守り）
    ("sougi_facilities.json", "facilities", "sougi"),
    ("dogrun.json", "dogruns", "dogrun"),
]


def shard(i):
    """booking/Code.gs の facShard_ と同じ（id の文字コードの合計を SHARDS で割った余り）。"""
    return sum(ord(c) for c in str(i)) % SHARDS


def _street(a, pref, city):
    """住所を「都道府県＋市区町村＋番地」までにする（建物・階・説明は外す）。番地の数字がなければ空。"""
    a = unicodedata.normalize("NFKC", str(a or "")).strip()
    a = re.sub(r"(?<=[^\d\s])\s+(?=\D)", "", a)  # 「福岡市東区 名子3丁目7-20」のように市区町村と町名の間の空白はつなぐ（番地のあとの空白＝建物は残して下で切る）
    a = re.split(r"[（(。、,\s]", a, maxsplit=1)[0]
    a = re.sub(r"^〒?\d{3}-?\d{4}", "", a)
    if not a: return ""
    if not PREF_RE.match(a):
        if pref and city and a.startswith(city): a = pref + a
        elif pref and city: a = pref + city + a if not a.startswith(pref) else a
        elif pref: a = pref + a
    m = re.match(r"^(.*?\d+(?:(?:丁目|番地|番|号|の|[-‐－ー−])\d+)*)", a)
    if not m: return ""
    s = m.group(1)
    if city and city not in s: return ""  # 市区町村が住所に入っていない（別の書き方）ものは番地として使わない
    return s


def _rows(f, key):
    d = json.load(open(os.path.join(T, f), encoding="utf-8"))
    if isinstance(key, tuple):
        return [h for k in key for h in d.get(k, [])]
    return d.get(key, [])


_CACHE = None
_PF = os.path.join(T, "gmap_places.json")
PLACES = json.load(open(_PF, encoding="utf-8")) if os.path.exists(_PF) else {}  # {施設のID: 場所のID}（保存してよいのは場所のIDだけ）


def records():
    """{id: {"n": 名前, "rn": 地図での名前（あれば）, "p": 都道府県, "c": 市区町村, "a": 番地までの住所, "k": 分野}}"""
    global _CACHE
    if _CACHE is not None: return _CACHE
    out = {}
    for f, key, cat in SOURCES:
        for h in _rows(f, key):
            i, name = h.get("id"), h.get("name")
            if not i or not name or i in out: continue
            assert not str(i).startswith("R"), ("R で始まる id は老犬ホーム用（booking/Code.gs の facRec_ が読まない）", i)
            pref = h.get("pref") or (h.get("prefs") or [None])[0] or ""
            city = h.get("city") or ""
            ar = h.get("area") if isinstance(h.get("area"), str) else ""
            if not city and re.fullmatch(r"[^\s、,・／/（()]{1,10}?[市区町村]", ar or ""): city = ar  # 市区町村の欄がなく、対応地域が1つの市区町村だけのとき
            city = re.sub(r"[（(].*$", "", city).strip()
            if not pref or not city: continue  # 都道府県と市区町村が分からない施設は照合しない（推測しない）
            r = {"n": name, "p": pref, "c": city, "k": cat}
            a = _street(h.get("addr"), pref, city)
            if not a:
                for x in h.get("facts", []) or []:
                    if x.get("k") in ("所在地", "住所"): a = _street(x.get("v"), pref, city)
                    if a: break
            if a: r["a"] = a
            if h.get("review_name") and h["review_name"] != name: r["rn"] = h["review_name"]
            if PLACES.get(i): r["g"] = PLACES[i]  # 全件の照合で決まった場所のID（Code.gs の facAuditTick → tools/gmap_places_import.py）
            out[i] = r
    _CACHE = out
    return out


def has(i):
    return bool(i) and i in records()


def box(e, i, rg=False):
    """カードに置く口コミの枠（照合データがある施設だけ）。"""
    if not has(i): return ""
    return f'<div class="emg-score" data-id="{e(i)}"' + (' data-rg="1"' if rg else "") + "></div>"


def write(ROOT):
    """/rv/<n>.json を書く（Code.gs が読む）。"""
    d = os.path.join(ROOT, "rv")
    os.makedirs(d, exist_ok=True)
    parts = [dict() for _ in range(SHARDS)]
    for i, r in sorted(records().items()):
        parts[shard(i)][i] = r
    for n, p in enumerate(parts):
        s = json.dumps(p, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        fn = os.path.join(d, f"{n}.json")
        if not os.path.exists(fn) or open(fn, encoding="utf-8").read() != s:
            open(fn, "w", encoding="utf-8").write(s)
    return len(records())


_SCRIPT = '<script src="/reviews.js" defer></script>'


def ensure_scripts(ROOT):
    """口コミの枠があるのに /reviews.js を読んでいないページに読み込みを足す。"""
    n = 0
    for dp, dn, fs in os.walk(ROOT):
        if "/." in dp or dp.startswith(os.path.join(ROOT, "tools")) or "node_modules" in dp: continue
        for fn in fs:
            if fn != "index.html": continue
            p = os.path.join(dp, fn)
            s = open(p, encoding="utf-8").read()
            if 'class="emg-score" data-id=' not in s or "/reviews.js" in s or "</body>" not in s: continue
            open(p, "w", encoding="utf-8").write(s.replace("</body>", _SCRIPT + "\n</body>", 1))
            n += 1
    return n


if __name__ == "__main__":
    import collections
    rs = records()
    c = collections.Counter((r["k"], "a" in r) for r in rs.values())
    print(len(rs), sorted(c.items()))


_CARD = re.compile(r'<div class="emg-item[^"]*\bfc\b[^"]*"[^>]*\bdata-fid="([^"]+)"[^>]*>')


def slim(ROOT):
    """ページを軽くする：data-fid のあるカードは、枠を書かずに /reviews.js がその場で作る（同じ id の枠を消す）。
    照合データのないカードには data-norv を付けて、枠を作らないようにする。find-data の前に動かす。"""
    n = 0
    for dp, dn, fs in os.walk(ROOT):
        if "/." in dp or dp.startswith(os.path.join(ROOT, "tools")): continue
        for fn in fs:
            if fn != "index.html": continue
            p = os.path.join(dp, fn)
            s = open(p, encoding="utf-8").read()
            if 'data-fid="' not in s: continue
            out, pos = [], 0
            for m in _CARD.finditer(s):
                i = m.group(1)
                out.append(s[pos:m.start()])
                tag = m.group(0)
                if not has(i) and "data-norv" not in tag: tag = tag[:-1] + " data-norv>"
                out.append(tag); pos = m.end()
                # このカードの中（次のカードまで）の同じ id の枠を消す
                nxt = _CARD.search(s, pos)
                end = nxt.start() if nxt else len(s)
                seg = s[pos:end].replace(f'<div class="emg-score" data-id="{i}"></div>', "", 1)
                # 写真の枠の data-gph（口コミの枠の id を写したもの。どのプログラムも読まない）は、data-n（写真の足し方）のない枠では外して軽くする
                seg = re.sub(r'(<div class="cs-ph[^"]*") data-gph="%s"(?![^>]*data-n=)' % re.escape(i), r"\1", seg, count=1)
                out.append(seg); pos = end
            out.append(s[pos:])
            t = "".join(out)
            if t != s:
                open(p, "w", encoding="utf-8").write(t); n += 1
    return n
