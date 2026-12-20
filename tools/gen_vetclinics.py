# [B] ふつうの動物病院（かかりつけ）を都道府県・市区町村ごとに。gen_hospitals.py から呼ぶ。
# Nori 2026-11-15「タクシーはやっぱり動物病院行きが結構多いかも。動物病院のページは強化したほうがいいんじゃない。もっと動物病院あるでしょ」。
# データ：tools/vet_clinics.json（各地の獣医師会が公開している会員の病院の一覧で確かめた項目だけ）。
# 守ること：電話番号・順位・おすすめなし。薄いページは作らない：病院が CITY_MIN 院以上ある市区町村だけ1ページにし、
# 足りない市区町村は県のページの中に載せる。県のページは病院が PREF_MIN 院以上の県だけ作る。
import json, os, re
from urllib.parse import quote

_D = os.path.dirname(os.path.abspath(__file__))
VC = json.load(open(os.path.join(_D, "vet_clinics.json"), encoding="utf-8"))
MUNI = {(m["pref"], m["name"]): m for m in json.load(open(os.path.join(_D, "municipalities.json"), encoding="utf-8"))}
CITY_MIN = 10
PREF_MIN = 15

ANIMAL_WORD = {"イヌ": "犬", "ネコ": "猫", "トリ": "鳥", "ウサギ": "うさぎ"}
SMALL = ("ウサギ", "ハムスター", "モルモット", "フェレット")


def _pslug():
    import gen_dogrun
    return gen_dogrun.PSLUG


def _w(v):
    """カードに出る中身の量（診療時間・休診日・診る動物など）。名前と住所だけの病院が多い地域は薄いページになるので、量が足りるときだけページにする（2026-11-22）。"""
    return sum(len(c.get(k) or "") for c in v for k in ("hours", "closed", "animals", "services", "pay"))


def _page_ok(v, n):
    return len(v) >= n and (_w(v) >= 500 or len(v) >= (26 if n == CITY_MIN else 35))


# [B] 2026-12-05：名前と住所だけの病院が多く、そのページだけの字数が thin_gate の基準に届かない市（tools/vetclinic_fold.json）は
# ページを作らず、県のページの中に載せる。前にあったURLは県のページへ移す案内だけにする（gen_joto の市のページと同じ）。
_FOLD_F = os.path.join(os.path.dirname(os.path.abspath(__file__)), "vetclinic_fold.json")
FOLD = {tuple(x) for x in (json.load(open(_FOLD_F, encoding="utf-8")).get("cities", []) if os.path.exists(_FOLD_F) else [])}


def _city_ok(pf, ct, v):
    return _page_ok(v, CITY_MIN) and bool(cslug(pf, ct)) and (pf, ct) not in FOLD


# [B] 2026-12-06 政令市の区のページ（/hospital/<県>/<市>/<区>/）。市のページがある市だけ、区の病院が CITY_MIN 院以上で
# 中身（_w）が 500 字以上ある区だけを1ページにする（院数だけでは作らない：名前と住所だけの区は薄いので）。区は住所から読む。
WARD_SLUG = {
    "中央区": "chuo-ku", "北区": "kita-ku", "南区": "minami-ku", "西区": "nishi-ku", "東区": "higashi-ku",
    "葵区": "aoi-ku", "清水区": "shimizu-ku", "駿河区": "suruga-ku", "浜名区": "hamana-ku", "天竜区": "tenryu-ku",
    "左京区": "sakyo-ku", "右京区": "ukyo-ku", "伏見区": "fushimi-ku", "西京区": "nishikyo-ku", "上京区": "kamigyo-ku",
    "中京区": "nakagyo-ku", "下京区": "shimogyo-ku", "山科区": "yamashina-ku",
    "堺区": "sakai-ku", "中区": "naka-ku", "美原区": "mihara-ku",
    "天王寺区": "tennoji-ku", "城東区": "joto-ku", "住吉区": "sumiyoshi-ku", "阿倍野区": "abeno-ku", "東住吉区": "higashisumiyoshi-ku",
    "垂水区": "tarumi-ku", "須磨区": "suma-ku", "東灘区": "higashinada-ku", "灘区": "nada-ku",
    "佐伯区": "saeki-ku", "安佐南区": "asaminami-ku", "安佐北区": "asakita-ku",
    "見沼区": "minuma-ku", "浦和区": "urawa-ku", "大宮区": "omiya-ku", "緑区": "midori-ku",
    "江南区": "konan-ku", "秋葉区": "akiha-ku", "西蒲区": "nishikan-ku",
    "青葉区": "aoba-ku", "港南区": "konan-ku", "都筑区": "tsuzuki-ku", "神奈川区": "kanagawa-ku", "港北区": "kohoku-ku",
    "金沢区": "kanazawa-ku", "戸塚区": "totsuka-ku", "磯子区": "isogo-ku", "鶴見区": "tsurumi-ku", "旭区": "asahi-ku",
    "中川区": "nakagawa-ku", "千種区": "chikusa-ku",
    "清田区": "kiyota-ku", "豊平区": "toyohira-ku", "手稲区": "teine-ku", "厚別区": "atsubetsu-ku", "白石区": "shiroishi-ku",
    "早良区": "sawara-ku", "博多区": "hakata-ku", "城南区": "jonan-ku",
    "宮城野区": "miyagino-ku", "若林区": "wakabayashi-ku", "太白区": "taihaku-ku", "泉区": "izumi-ku",
    "多摩区": "tama-ku", "高津区": "takatsu-ku", "麻生区": "asao-ku", "川崎区": "kawasaki-ku", "幸区": "saiwai-ku", "中原区": "nakahara-ku", "宮前区": "miyamae-ku",
    "小倉南区": "kokuraminami-ku", "小倉北区": "kokurakita-ku", "八幡西区": "yahatanishi-ku",
    "稲毛区": "inage-ku", "名東区": "meito-ku",
}

def ward_of(c):
    import unicodedata
    a = unicodedata.normalize("NFKC", c.get("addr") or "")
    m = re.search(re.escape(c["city"]) + r"(.{1,4}?区)", a)
    return m.group(1) if m else None

def wards(pf, ct, v):
    """{区: [病院]}（ページにできる区だけ）。市のページがある市だけ。"""
    if not ct.endswith("市") or not _city_ok(pf, ct, v): return {}
    out = {}
    for c in v:
        w = ward_of(c)
        if w and w in WARD_SLUG: out.setdefault(w, []).append(c)
    return {w: x for w, x in out.items() if len(x) >= CITY_MIN and _w(x) >= 500 and len(x) < len(v)}


def by_pref():
    out = {}
    for c in VC["clinics"]:
        out.setdefault(c["pref"], []).append(c)
    return out


def cslug(pf, city):
    m = MUNI.get((pf, city))
    return m["slug"] if m else None


def animals_txt(s):
    return "・".join(ANIMAL_WORD.get(a, a) for a in s.split("・") if a) if s else ""


_TM = re.compile(r"(午前|午後)?\s*(\d{1,2}):(\d{2})\s*[〜～~]\s*(翌|午前|午後)?\s*(\d{1,2}):(\d{2})")


def end_min(h):
    """診療時間の文字から、いちばん遅い終わりの時刻（分）。「午後4:00〜7:00」「【午後】4:00～7:00」の 7:00 は 19:00 と読む（2026-12-02 直し：前は 7:00 と読み、19時以降の病院を0院としていた）。"""
    h = (h or "").split("（")[0].split("(")[0]
    ts = []
    for m in _TM.finditer(h):
        a, b = int(m.group(2)), int(m.group(5))
        pm = m.group(1) == "午後" or "午後" in h[max(0, m.start() - 4):m.start()]
        if m.group(4) == "翌":
            b += 24
        elif b < 12 and (m.group(4) == "午後" or (m.group(4) is None and (pm or b < a or a < 8))):
            b += 12
        ts.append(b * 60 + int(m.group(6)))
    return max(ts) if ts else None


def parking(c):
    m = re.search(r"駐車場(\d+)台", c["services"])
    if m: return f"{m.group(1)}台"
    x = next((x for x in c["services"].split("・") if "駐車場" in x or "パーキング" in x), "")
    return x


def svc(c):
    return "・".join(x for x in c["services"].split("・") if x and "駐車場" not in x and "パーキング" not in x)


def _site(srcname):
    """出どころが各病院の公式サイトのとき（獣医師会・市の一覧ではないとき）。"""
    return srcname == "病院の公式サイト"


def _how(srcname):
    return "に書いてある" if "公式サイト" in srcname else "に病院が登録した"


import gmap_reviews as _GR


def card(e, c, srcname):
    href = c["url"] or c["src"]
    rows = [("所在地", c["addr"]), ("診療時間", c["hours"]), ("休診日", c["closed"] or ("なし（年中無休）" if "年中無休" in c["hours"] else "")),
            ("診る動物", animals_txt(c["animals"])), ("診療科目", "・".join(c.get("depts") or [])), ("駐車場", parking(c)), ("ほかにしていること", svc(c)), ("お支払い", c["pay"]), ("予約", c.get("note", ""))]
    sm = "".join(f"<small>{e(k)}：{e(v)}</small>" for k, v in rows if v)
    ck = c["checked"]
    import faccard
    at = animals_txt(c["animals"])
    fit = faccard.fit_attr(animals=faccard._kinds_in(at), only=bool(at) and "その他" not in at, animals_text=at) if at else ""
    return (f'<div class="emg-item emg-co"{fit}><a href="{e(href)}" target="_blank" rel="noopener"><b>{e(c["name"])}</b></a>{sm}'
            f'<a class="emg-taxi" href="/?to={quote(c["addr"])}#form">この病院までのペットタクシーの料金をくらべる →</a>' + _GR.box(e, c.get("id")) + '</div>')  # 口コミ（tools/gmap_reviews.py）


def _closed_on(c, d):
    if d == "祝":
        return "祝" in c["closed"]
    w = d + "曜"
    cl = re.sub(rf"{w}(日)?(の)?午後", "", c["closed"])  # 「日曜午後」だけの休みは数えない
    return w in cl or bool(re.search(rf"(^|[・、]){d}($|[・、])", cl))


def _sun_open(c):
    """日曜も診療している（診療時間に日曜の時間が書いてある、または休診日を書いていて日曜が入っていない）。"""
    if re.search(r"(日曜|日祝|[（(、・]日)[^休）)]{0,8}\d{1,2}:\d{2}", c["hours"]):
        return True
    return bool(c["closed"]) and bool(c["hours"]) and not _closed_on(c, "日")


def _small(c):
    return any(a in c["animals"] for a in SMALL) or "小動物" in c["animals"]


def _facts(cs):
    late = sorted([c for c in cs if (end_min(c["hours"]) or 0) >= 19 * 60], key=lambda c: -end_min(c["hours"]))
    return dict(
        n=len(cs), late=late,
        small=[c for c in cs if _small(c)],
        bird=[c for c in cs if "トリ" in c["animals"] or "鳥" in c["animals"]],
        park=[c for c in cs if re.search(r"駐車場\d+台", c["services"])],
        hotel=[c for c in cs if "ホテル" in c["services"]],
        trim=[c for c in cs if "トリミング" in c["services"]],
        sun=[c for c in cs if _sun_open(c)],
        visit=[c for c in cs if "往診あり" in c["services"]],
        night=[c for c in cs if "夜間対応あり" in c["services"]])


def _week_bars(cs):
    import visual as _V
    days = ["月", "火", "水", "木", "金", "土", "日", "祝"]
    cnt = [(d + ("日" if d == "祝" else "曜日"), sum(1 for c in cs if _closed_on(c, d))) for d in days]
    rows = [(lab, k, f"{k}院") for lab, k in cnt]
    if sum(k for _, k, _ in rows) < 3: return ""
    return _V.bars(dict(title="休診日の曜日ごとの病院の数", rows=rows, max=len(cs),
                        note="休診日を書いている病院の数です。午後だけ休みの日は数えていません。休みの日は変わることがあるので、行く前に公式サイトで確かめてください。"))


def _names(lst, many, extra=None, k=5):
    """病院の名前を最大 k 院。県のページでは市区町村をそえる。"""
    out = []
    for c in lst[:k]:
        tail = [x for x in ((c["city"] if many else ""), (extra(c) if extra else "")) if x]
        out.append(c["name"] + (f"（{'・'.join(tail)}）" if tail else ""))
    return "・".join(out) + ("など" if len(lst) > k else "")


def _hm(m):
    return f"{m // 60}:{m % 60:02d}" if m < 1440 else f"翌{(m - 1440) // 60}:{m % 60:02d}"


def _qa(place, cs, srcname, many, pf=None):
    """よくある質問（見えている答えと構造化データの両方に使う）。名前で答え、当てはまる病院がない問いは出さない（2026-12-02）。"""
    f = _facts(cs)
    kv = [(f"{place}の動物病院の一覧は？", f"{srcname}{'に書いてある' if _site(srcname) else 'に載っている'}病院を、診療時間・休診日・診てもらえる動物と一緒に、町の名前の順に並べています（おすすめ順ではありません）。")]
    if f["late"]:
        kv.append((f"{place}で夜7時以降も診てもらえる動物病院は？", _names(f["late"], many, lambda c: _hm(end_min(c["hours"])) + "まで") + "が、19時かそれより遅くまで診ると書いています。"))
    ng = _EMG.get(pf or place) or []
    if ng:
        lst = "・".join(f'{h["name"]}（{"・".join(x for x in (h.get("city"), h.get("hours")) if x)}）' for h in ng[:5])
        kv.append((f"{place}で夜中に具合が悪くなったら？", f"{pf or place}の夜間・救急の動物病院は、{lst}{'など' if len(ng) > 5 else ''}です。行く前に電話で、いま受け入れられるかを確かめてください。"))
    if f["sun"]:
        kv.append((f"{place}で日曜日も診てもらえる動物病院は？", _names(f["sun"], many) + "が、日曜日も診療していると書いています（午前だけの病院もあります）。"))
    if f["small"]:
        kv.append((f"{place}でうさぎ・ハムスターなどを診てもらえる動物病院は？", _names(f["small"], many) + "が、うさぎ・ハムスター・モルモット・フェレットなどの小動物も診ると書いています。"))
    if f["bird"]:
        kv.append((f"{place}で小鳥を診てもらえる動物病院は？", _names(f["bird"], many) + "が、鳥も診ると書いています。"))
    if f["visit"]:
        kv.append((f"{place}で家に来てくれる（往診の）動物病院は？", _names(f["visit"], many) + "が、往診ありと書いています。予約が要る・通っている患者だけなどの条件は、病院ごとのカードで確かめてください。"))
    if f["night"]:
        kv.append(("診療時間のあとも診てもらえる？", _names(f["night"], many) + "が、夜間の対応ありと書いています。「再診の方のみ」などの条件がある病院もあります。"))
    if f["park"]:
        kv.append(("車で行ける病院は？", _names(f["park"], many, parking) + "が、駐車場の台数を書いています。"))
    if f["hotel"] or f["trim"]:
        both = [c for c in cs if c in f["hotel"] or c in f["trim"]]
        kv.append(("ペットホテルやトリミングもしている病院は？", _names(both, many, lambda c: "・".join(x for x, ok in (("ホテル", c in f["hotel"]), ("トリミング", c in f["trim"])) if ok)) + "です。"))
    return kv


_EMG = json.load(open(os.path.join(_D, "emergency.json"), encoding="utf-8"))["hospitals"]


def _faq_ld(kv):
    return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in kv]}


def _answer(e, place, cs, srcname, many=False, pf=None, ps=None):
    kv = _qa(place, cs, srcname, many, pf)
    nl = f'/hospital/night/{ps}/' if ps else '/hospital/night/'
    li = "".join(f'<li><b class="k">{e(q)}</b>{e(a)}' + (f' <a href="{nl}">夜間・救急の動物病院の一覧</a>' if "夜中に具合" in q else "") + '</li>' for q, a in kv)
    return (f'<div class="art pp-ans"><div class="answer"><h2 id="answer">{e(place)}の動物病院のよくある質問</h2><ul class="kv">{li}</ul></div>{_week_bars(cs)}</div>')


def _taxi_box(e, pf, pslug):
    return (f'<div class="emg-tips" data-taxi-cta="hosp-pref"><h4><span aria-hidden="true">🚕</span> 動物病院まで、ペットタクシーで行く</h4>'
            f'<p>通院・入院のお迎え・手術の日など、前もって決まっている移動は、ペットタクシーの料金をくらべて問い合わせできます（無料）。当日の依頼もできます。下の病院のカードの「この病院までの料金をくらべる」を押すと、病院の所在地が行き先に入ります。</p>'
            f'<p><a class="btn" href="/?pref={quote(pf)}#form">{e(pf)}のペットタクシーの料金をくらべる →</a></p>'
            f'<p class="emg-tips-note">表示されるのは概算で、確定料金ではありません。</p></div>')


def _sort(cs):
    return sorted(cs, key=lambda c: (re.sub(r"^.*?[区市町村]", "", c["addr"]), c["name"]))


def _ld(SITE, crumbs, url, cs, name, kv=None):
    items = [{"@type": "ListItem", "position": i + 1, "name": n, "item": SITE + u} for i, (n, u) in enumerate(crumbs)]
    cs = cs[:LD_MAX]  # 構造化データは先頭の LD_MAX 院まで（ページのスクリプトを 24KB 以内に。tests/info-light.test.cjs）
    lst = {"@context": "https://schema.org", "@type": "ItemList", "name": name, "numberOfItems": len(cs),
           "itemListElement": [{"@type": "ListItem", "position": i + 1, "item": {"@type": "VeterinaryCare", "name": c["name"], "address": c["addr"], **({"url": c["url"]} if c["url"] else {})}} for i, c in enumerate(cs)]}
    return ('<script type="application/ld+json">\n' + json.dumps({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": items}, ensure_ascii=False, indent=1)
            + '\n</script>\n<script type="application/ld+json">\n' + json.dumps(lst, ensure_ascii=False, separators=(",", ":")) + '\n</script>'
            + ('\n<script type="application/ld+json">\n' + json.dumps(_faq_ld(kv), ensure_ascii=False, separators=(",", ":")) + '\n</script>' if kv else ''))


LD_MAX = 120


def _page(ctx, title, desc, url, ld, crumb, h1small, h1, lede, inner):
    return ctx["head"](title, desc, url, ld) + f"""
<main>
<section class="area-hero" style="padding-bottom:4px;min-height:0">
  <div class="wrap">
    <nav class="crumb" aria-label="パンくずリスト">{crumb}</nav>
    <h1>{h1}</h1>
  </div>
</section>
<section style="padding-top:8px">
  <div class="wrap">
{inner}
  </div>
</section>
<section style="padding-top:0">
  <div class="wrap">
    <ul class="other"><li><a href="/guide/hospital/">動物病院への通院の送迎ガイド</a></li><li><a href="/hospital/night/">夜間・救急の動物病院</a></li><li><a href="/hospital/visit/">往診の動物病院</a></li><li><a href="/hospital/cat/">猫専門の動物病院</a></li><li><a href="/hospital/exotic/">エキゾチックアニマルの動物病院</a></li></ul>
  </div>
</section>
</main>
<script src="/reviews.js" defer></script>
<script src="/hosp.js" defer></script>
""" + ctx["foot_noband"]()


NOTE = ('<p class="emg-note">当サイトとは別の病院です。{src}{how}情報を、確認日の時点で写したものです。診療時間・休診日は変わることがあるので、'
        '行く前に必ず病院の公式サイトでご確認ください。この一覧は無料の情報で、病院からお金をもらっていません。掲載の内容の誤りや、掲載をやめたいご希望は、<a href="/contact/">お問い合わせ</a>からお知らせください。</p>')


def _srcs(pf, cs):
    """県の病院の出どころの名前（多い順に2つまで）。獣医師会の一覧と市の一覧などを合わせた県があるため（2026-12-04）。
    [B] 2026-12-20：3つ並べると下の注意書きが長くなり、スマホで文字だけの画面になる（phone_check textonly、多摩市）ので2つまでにした。"""
    import collections
    base = (VC["sources"].get(pf) or {}).get("name")
    ns = collections.Counter(c.get("src_name") or base for c in cs)
    ns.pop(None, None)
    top = [n for n, _ in ns.most_common(2)]
    return "・".join(top) + ("など" if len(ns) > 2 else "")


def pages(ctx):
    """[(相対パス, html)] と URL の一覧。"""
    e, SITE = ctx["e"], ctx["SITE"]
    PS = _pslug()
    out, urls = [], []
    lede_c = lambda ct: f"かかりつけの病院さがし、引っ越してきたばかりのとき、いつもの病院がお休みの日に。{e(ct)}の動物病院を、診療時間・休診日・診てもらえる動物と一緒にまとめました。"
    for pf, cs in by_pref().items():
        if not _page_ok(cs, PREF_MIN): continue
        srcname = _srcs(pf, cs)
        ps = PS[pf]
        cities = {}
        for c in cs: cities.setdefault(c["city"], []).append(c)
        big = {ct: v for ct, v in cities.items() if _city_ok(pf, ct, v)}
        # 市区町村のページ
        for ct, v in big.items():
            v = _sort(v)
            sn = {c.get("src_name") for c in v}
            csrc = sn.pop() if len(sn) == 1 and None not in sn else srcname  # その市の病院がみな同じ出どころなら、その名前
            url = f"{SITE}/hospital/{ps}/{cslug(pf, ct)}/"
            crumbs = [("ペットタクシー予約窓口", "/"), ("条件でさがす動物病院", "/hospital/"), (f"{pf}の動物病院", f"/hospital/{ps}/"), (f"{ct}の動物病院", f"/hospital/{ps}/{cslug(pf, ct)}/")]
            crumb = ' › '.join(f'<a href="{u}">{e(n)}</a>' for n, u in crumbs[:-1]) + f' › {e(ct)}'
            import gen_hospitals
            inner = (gen_hospitals.finder(ctx, "", pf, ct)
                     + f'<div class="emg hf-static"><h2 class="emg-region">{e(ct)}の動物病院 {len(v)}院（町の名前の順）</h2>'
                     + "".join(card(e, c, srcname) for c in v) + '</div>'
                     + f'<p class="lede" style="margin-top:22px">{lede_c(ct)}</p>' + _answer(e, ct, v, csrc, False, pf, ps) + _taxi_box(e, pf, ps) + NOTE.format(src=e(csrc), how=_how(csrc))
                     + f'<p class="emg-note"><a href="/hospital/{ps}/">{e(pf)}のほかの市区町村の動物病院</a>・<a href="/hospital/night/{ps}/">{e(pf)}の夜間・救急の動物病院</a></p>')
            wd = wards(pf, ct, v)
            if wd:
                inner += _fold("区でえらぶ", [f'<li><a href="/hospital/{ps}/{cslug(pf, ct)}/{WARD_SLUG[w]}/">{e(ct)}{e(w)}<small>{len(x)}院</small></a></li>' for w, x in wd.items()], "区の一覧を開く")
            for w, x in wd.items():
                x = _sort(x); place = f"{ct}{w}"
                wurl = f"{SITE}/hospital/{ps}/{cslug(pf, ct)}/{WARD_SLUG[w]}/"
                wcr = crumbs + [(f"{place}の動物病院", f"/hospital/{ps}/{cslug(pf, ct)}/{WARD_SLUG[w]}/")]
                wcrumb = ' › '.join(f'<a href="{u}">{e(n)}</a>' for n, u in wcr[:-1]) + f' › {e(w)}'
                sn2 = {c.get("src_name") for c in x}
                wsrc = sn2.pop() if len(sn2) == 1 and None not in sn2 else srcname
                winner = (gen_hospitals.finder(ctx, "", pf, ct)
                          + f'<div class="emg hf-static"><h2 class="emg-region">{e(place)}の動物病院 {len(x)}院（町の名前の順）</h2>'
                          + "".join(card(e, c, srcname) for c in x) + '</div>'
                          + f'<p class="lede" style="margin-top:22px">{lede_c(place)}</p>' + _answer(e, place, x, wsrc, False, pf, ps) + _taxi_box(e, pf, ps) + NOTE.format(src=e(wsrc), how=_how(wsrc))
                          + f'<p class="emg-note"><a href="/hospital/{ps}/{cslug(pf, ct)}/">{e(ct)}のほかの区の動物病院</a>・<a href="/hospital/night/{ps}/">{e(pf)}の夜間・救急の動物病院</a></p>')
                out.append((f"hospital/{ps}/{cslug(pf, ct)}/{WARD_SLUG[w]}/index.html", _page(ctx,
                    f"{place}の動物病院 {len(x)}院｜診療時間・休診日・うさぎや鳥を診るか・駐車場",
                    f"{pf}{place}の動物病院{len(x)}院を、診療時間・休診日・診てもらえる動物（犬・猫・うさぎ・鳥など）・駐車場と公式サイトへのリンクで一覧にしました。19時以降も診る病院や、日曜日に開いている病院もわかります。",
                    wurl, _ld(SITE, wcr, wurl, x, f"{place}の動物病院", _qa(place, x, wsrc, False, pf)), wcrumb, f"{e(pf)}{e(ct)}・{len(x)}院・無料の一覧", f"{e(place)}の動物病院",
                    f"かかりつけの病院さがし、引っ越してきたばかりのとき、いつもの病院がお休みの日に。{e(place)}の動物病院を、診療時間・休診日・診てもらえる動物と一緒にまとめました。", winner)))
                urls.append(wurl)
            out.append((f"hospital/{ps}/{cslug(pf, ct)}/index.html", _page(ctx,
                f"{ct}の動物病院 {len(v)}院｜診療時間・休診日・うさぎや鳥を診るか・駐車場",
                f"{pf}{ct}の動物病院{len(v)}院を、診療時間・休診日・診てもらえる動物（犬・猫・うさぎ・鳥など）・駐車場と公式サイトへのリンクで一覧にしました。19時以降も診る病院や、日曜日に開いている病院もわかります。",
                url, _ld(SITE, crumbs, url, v, f"{ct}の動物病院", _qa(ct, v, csrc, False, pf)), crumb, f"{e(pf)}・{len(v)}院・無料の一覧", f"{e(ct)}の動物病院",
                f"かかりつけの病院さがし、引っ越してきたばかりのとき、いつもの病院がお休みの日に。{e(ct)}の動物病院を、診療時間・休診日・診てもらえる動物と一緒にまとめました。", inner)))
            urls.append(url)
        # 県のページ
        url = f"{SITE}/hospital/{ps}/"
        crumbs = [("ペットタクシー予約窓口", "/"), ("条件でさがす動物病院", "/hospital/"), (f"{pf}の動物病院", f"/hospital/{ps}/")]
        crumb = ' › '.join(f'<a href="{u}">{e(n)}</a>' for n, u in crumbs[:-1]) + f' › {e(pf)}'
        order = sorted(cities, key=lambda ct: (MUNI.get((pf, ct), {}).get("code", "999999"), ct))
        links = [f'<li><a href="/hospital/{ps}/{cslug(pf, ct)}/">{e(ct)}<small>{len(cities[ct])}院</small></a></li>' for ct in order if ct in big]
        small_secs = ""
        for ct in order:
            if ct in big: continue
            small_secs += f'<h3 class="emg-region">{e(ct)}（{len(cities[ct])}院）</h3>' + "".join(card(e, c, srcname) for c in _sort(cities[ct]))
        def scope(c):
            a = c["animals"]
            return "犬・猫・小動物・鳥など" if "トリ" in a and any(x in a for x in SMALL) else "犬・猫・小動物" if any(x in a for x in SMALL) else animals_txt(a)
        big_lists = "".join(
            f'<h3 class="emg-region"><a href="/hospital/{ps}/{cslug(pf, ct)}/">{e(ct)}の動物病院（{len(cities[ct])}院）</a></h3>'
            '<table><thead><tr><th>病院</th><th>休診日</th><th>診る動物</th></tr></thead><tbody>'
            + "".join(f'<tr><th scope="row">{e(c["name"])}<small style="display:block">{e(re.sub(r"^.*?[区市町村]", "", c["addr"].replace(pf, "", 1)).split(" ")[0])}</small></th><td>{e(c["closed"]) or "—"}</td><td>{e(scope(c))}</td></tr>' for c in _sort(cities[ct]))
            + '</tbody></table>' for ct in order if ct in big)
        rows_t = "".join(f'<tr><th scope="row">{e(ct)}</th><td>{len(cities[ct])}院</td><td>{sum(1 for c in cities[ct] if (end_min(c["hours"]) or 0) >= 1140)}院</td>'
                         f'<td>{sum(1 for c in cities[ct] if any(a in c["animals"] for a in SMALL))}院</td></tr>' for ct in order)
        import gen_hospitals
        inner = (gen_hospitals.finder(ctx, "", pf)
                 + (f'<div class="emg hf-static">{small_secs}</div>' if small_secs else '')
                 + f'<p class="lede" style="margin-top:22px">近くのかかりつけの病院をさがすときに。{e(pf)}の動物病院を、市区町村ごとに診療時間・休診日・診てもらえる動物と一緒にまとめました。</p>'
                 + _answer(e, pf, cs, srcname, True, pf, ps) + _taxi_box(e, pf, ps)
                 + (_fold("市区町村でえらぶ", links, "市区町村の一覧を開く") if links else '')
                 + f'<div class="emg-tips"><h4>市区町村ごとの病院の数</h4><table><thead><tr><th>市区町村</th><th>病院</th><th>19時以降も</th><th>小動物も</th></tr></thead><tbody>{rows_t}</tbody></table>'
                 + '<p>まだ全部の市区町村を載せられていません。しらべたところから順に足しています。</p></div>'
                 + (f'<div class="emg-tips"><h4>市区町村ごとの病院の名前・休診日・診る動物</h4><p>診療時間・駐車場などは、それぞれの市区町村のページのカードにあります。「—」は休診日を書いていない病院です。</p>{big_lists}</div>' if big_lists else '')
                 + NOTE.format(src=e(srcname), how=_how(srcname))
                 + f'<p class="emg-note">夜中・休日に具合が悪くなったら：<a href="/hospital/night/{ps}/">{e(pf)}の夜間・救急の動物病院</a></p>')
        out.append((f"hospital/{ps}/index.html", _page(ctx,
            f"{pf}の動物病院 {len(cs)}院｜市区町村ごとに診療時間・休診日・診る動物を一覧で",
            f"{pf}の動物病院{len(cs)}院を市区町村ごとにまとめた無料の一覧です。診療時間・休診日・診てもらえる動物（犬・猫・うさぎ・鳥など）・駐車場と公式サイトへのリンクがわかります。",
            url, _ld(SITE, crumbs, url, [c for c in cs if c["city"] not in big], f"{pf}の動物病院", _qa(pf, cs, srcname, True)), crumb, f"{len(cs)}院・市区町村ごと・無料の一覧", f"{e(pf)}の動物病院",
            f"近くのかかりつけの病院をさがすときに。{e(pf)}の動物病院を、市区町村ごとに診療時間・休診日・診てもらえる動物と一緒にまとめました。", inner)))
        urls.append(url)
    return out, urls


def _fold(title, items, summary):
    """20個以上のリンクは折りたたむ（品質の決まり B5）。"""
    ul = f'<ul class="other" style="justify-content:flex-start">{"".join(items)}</ul>'
    if len(items) < 20:
        return f'<div class="sh"><h2>{title}</h2></div>{ul}'
    return (f'<div class="sh"><h2>{title}</h2></div><details class="pp-fold"><summary style="cursor:pointer;font-weight:700;color:#a8410a;padding:6px 0">'
            f'{summary}</summary>{ul}</details>')


def hub_links(e):
    """/hospital/ のいちばん上に出す「地域でさがす」。"""
    PS = _pslug()
    bp = {pf: cs for pf, cs in by_pref().items() if _page_ok(cs, PREF_MIN)}
    if not bp: return ""
    li = [f'<li><a href="/hospital/{PS[pf]}/">{e(pf)}の動物病院<small>{len(cs)}院</small></a></li>' for pf, cs in bp.items()]
    ul = f'<ul class="other" style="justify-content:flex-start">{"".join(li)}</ul>'
    if len(li) >= 20:
        ul = f'<details class="pp-fold"><summary style="cursor:pointer;font-weight:700;color:#a8410a;padding:6px 0">都道府県の一覧を開く</summary>{ul}</details>'
    return (f'<div class="sh" style="margin-top:8px"><h2>地域でさがす（ふつうの動物病院）</h2><p>診療時間・休診日・診てもらえる動物を、市区町村ごとにまとめています。順に地域を足しています。</p></div>' + ul)


def urls(SITE):
    PS = _pslug()
    out = []
    for pf, cs in by_pref().items():
        if not _page_ok(cs, PREF_MIN): continue
        cities = {}
        for c in cs: cities.setdefault(c["city"], []).append(c)
        out += [f"{SITE}/hospital/{PS[pf]}/{cslug(pf, ct)}/" for ct, v in cities.items() if _city_ok(pf, ct, v)]
        out += [f"{SITE}/hospital/{PS[pf]}/{cslug(pf, ct)}/{WARD_SLUG[w]}/" for ct, v in cities.items() for w in wards(pf, ct, v)]
        out.append(f"{SITE}/hospital/{PS[pf]}/")
    return out


def write_all(ROOT, ctx):
    for rel, html in pages(ctx)[0]:
        p = os.path.join(ROOT, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, "w", encoding="utf-8").write(html)
    PS = _pslug()
    for pf, ct in sorted(FOLD):
        sl = cslug(pf, ct)
        f = os.path.join(ROOT, "hospital", PS.get(pf, ""), sl or "", "index.html")
        if not sl or not os.path.exists(f): continue
        to = f"/hospital/{PS[pf]}/"
        open(f, "w", encoding="utf-8").write(
            f'<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow">'
            f'<link rel="canonical" href="{ctx["SITE"]}{to}"><meta http-equiv="refresh" content="0; url={to}">'
            f'<title>{pf}の動物病院</title></head><body><p><a href="{to}">{pf}の動物病院</a>に移しました（{ct}の動物病院も載っています）。</p></body></html>\n')
