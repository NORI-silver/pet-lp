# [B] SEO：施設1つずつのページ（docs/facility-page.md の型）。試しの30施設ずつ。
#  - 夜間・救急の動物病院：/hospital/night/<県>/<id>/（データ tools/night_hospital_facts.json。病院の一覧は tools/emergency.json）
#  - 犬と泊まれる宿（新しい分野）：/inu-yado/ と /inu-yado/<県>/<id>/（データ tools/inns.json）
# 戦略担当 2026-11-09（Nori「倍のスピードで」）：検索数を測り終えるのを待たずに、宿と夜間病院の30施設ずつを並行で施設ページに。判定は公開から2週間後。
# 守ること：公式サイトに書いてある項目が5つ以上の施設だけ。書くのはデータの facts（k・v・src・checked）と、そこから数えたことだけ。
# 電話番号・個人名・順位・「おすすめ」は書かない。書いていない項目は行ごと出さない（「不明」と書かない）。
# 宿は予約・申し込みの受付をしない（公式サイトへのリンクだけ）。「手配」「代理」などの言葉は使わない。
import geodata  # 構造化データに座標（tools/geo.json、国土地理院で取得）を足す
import json, os, re
from urllib.parse import quote
import gen_dogrun
import facility_cards as FC
import gen_yado as Y
import paused

PSLUG = gen_dogrun.PSLUG
_D = os.path.dirname(os.path.abspath(__file__))
MIN_FACTS = 5
NEW_INN_MIN_CHARS = 1200  # まだページのない宿の基準（サイト全体の数え方とのずれに余裕）
INN_MIN_CHARS = 1000  # 宿1軒のページを作る「そのページだけの字数」（thin_gate の 900 に余裕をもたせる）


def _load(fn):
    p = os.path.join(_D, fn)
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {}


EMG = _load("emergency.json")
HF = _load("night_hospital_facts.json")
INN = _load("inns.json")
CAFE = _load("cafes.json")
HOTELJ = _load("hotels.json")
_HOTEL_FAQ_CONFIG = _load("hotel_faq_evidence_dates.json")
HOTEL_FAQ_EVIDENCE_DATES = _HOTEL_FAQ_CONFIG.get("facilities", {})
_HOTEL_REQUIREMENTS_QUESTION_IDS = frozenset(_HOTEL_FAQ_CONFIG.get("requirements_question_ids", ()))


def _ok(x): return x.get("ok", True) and not x.get("closed") and len(x.get("facts", [])) >= MIN_FACTS


# [C] 2026-11-14 Nori「そもそも薄い記事作らないで」：そのページだけの字数が900字に満たない病院（tools/thin_hosp.py が tools/hosp_fold.json に書く）は
# 1院のページを作らず、都道府県のページの表とカードにだけ載せる（前にページがあった病院は、県のページへ移す案内だけ残す：FOLD）。
_FOLD_IDS = set(_load("hosp_fold.json").get("ids", [])) if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), "hosp_fold.json")) else set()
HOSPS = [x for x in HF.get("items", []) if _ok(x) and x["id"] not in _FOLD_IDS]
FOLD = [x for x in HF.get("items", []) if x not in HOSPS and x.get("pref") in PSLUG]
INNS = Y.INNS  # 動物・大きさ（animals・sizes）は gen_yado が足す
HIDS = {x["id"] for x in HOSPS}


def fact(x, k):
    for f in x.get("facts", []):
        if f["k"] == k: return f["v"]
    return ""


CAFES = [x for x in CAFE.get("cafes", []) if _ok(x) and fact(x, "犬と入れる席")]


# ---- ペットホテル（/pet-hotel/<県>/<id>/。AI検索対策の第1弾 2026-11-28） ----
# hotels.json のレコードは pref でなく prefs（県のリスト。複数県は1件だけ）を持つので、先頭の県を pref にした写しで扱う。
def _hotel_rec(h):
    x = dict(h)
    x["pref"] = h["prefs"][0]
    x["page"] = True  # write_all が薄さの判定後に直す（宿の x["page"] と同じ扱い）
    return x


HOTELS = [_hotel_rec(h) for h in HOTELJ.get("hotels", []) if _ok(h)]


_CMP_RANK = None


def _cmp_rank():
    """比較表に出す近くのホテルの順（tools/hotel_cmp_order.json。標準の並びが変わっても顔ぶれを変えない）"""
    global _CMP_RANK
    if _CMP_RANK is None:
        try:
            _o = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "hotel_cmp_order.json"), encoding="utf-8"))["order"]
        except Exception:
            _o = []
        _CMP_RANK = {i: n for n, i in enumerate(_o)}
    return _CMP_RANK
HOTEL_IDS = {x["id"] for x in HOTELS}
HOTEL_PAGE_IDS = None  # write_all が薄さの判定を終えたら、実際にページがある施設の id が入る
HOTEL_MIN_CHARS = 1050  # サイト全体で数えると県・市のページの表と重なって減る（実測で最大160字ほど）ので、宿の INN_MIN_CHARS(1000) より少し余裕をもたせる


def hthref(x): return f"/pet-hotel/{PSLUG[x['pref']]}/{x['id'].lower()}/"


_HOTEL_PREF_PAGES = None


def _hotel_pref_pages():
    """県のページ（/pet-hotel/<県>/）がある県。gen_prefpages.by_pref が正（no_page の県・件数の足りない県はページがない）。"""
    global _HOTEL_PREF_PAGES
    if _HOTEL_PREF_PAGES is None:
        import gen_hotels, gen_prefpages
        _HOTEL_PREF_PAGES = set(gen_prefpages.by_pref(gen_hotels.CAT))
    return _HOTEL_PREF_PAGES


def _jdate(iso):
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", iso or "")
    return f"{m.group(1)}年{int(m.group(2))}月{int(m.group(3))}日" if m else iso


def _latest(x): return max((f.get("checked", "") for f in x["facts"]), default="")


# ---- 夜間・救急の動物病院 ----
H_KEYS = ["所在地", "受付時間", "休診日", "対象の動物", "来院前の連絡", "夜間の料金", "診療の内容", "設備", "支払い方法", "駐車場", "最寄り駅"]
I_KEYS = ["所在地", "泊まれる犬の大きさ", "犬の頭数", "犬の宿泊料金", "犬と一緒にいられる場所", "必要なもの", "ドッグラン", "猫など犬以外",
          "チェックイン・チェックアウト", "アクセス", "部屋数・部屋の種類"]


def hhref(x): return f"/hospital/night/{PSLUG[x['pref']]}/{x['id'].lower()}/"


C_KEYS = ["所在地", "犬と入れる席", "犬の大きさ", "犬の頭数", "犬のルール", "犬用メニュー", "営業時間", "定休日", "予約", "アクセス"]


def chref(x): return f"/inu-cafe/{PSLUG[x['pref']]}/{x['id'].lower()}/"


def ihref(x): return Y.href(x)


def _rows(e, x, keys):
    fs = sorted(x["facts"], key=lambda f: keys.index(f["k"]) if f["k"] in keys else 99)
    return "".join(f'<tr><th scope="row">{e(f["k"])}</th><td>{e(f["v"])}</td><td><a href="{e(f["src"])}" target="_blank" rel="noopener">公式サイト（{e(_jdate(f["checked"]))}に確認）</a></td></tr>' for f in fs)


def _sent(nm, k, v, ck):
    """事実の1行を、施設名を主語にした1文にする（AIに引用されやすい形。docs/facility-page.md）。"""
    v = v.rstrip("。")
    return f"{nm}の公式サイトには、{k}について「{v}」と書いてあります。"


CSS = ("<style>.emg .tbl{overflow-x:auto;max-width:100%}.pp-tbl th,.pp-tbl td{font-size:13px;padding:5px 6px;text-align:left;vertical-align:top}"
       ".pp-tbl.cmp td,.pp-tbl.cmp th{white-space:nowrap}.pp-tbl.cmp td:first-child{white-space:normal;min-width:9em}.fac-pts{margin:6px 0 4px;padding-left:1.2em}.fac-pts li{margin:3px 0}</style>")



def _geo(fname, x):
    ll, _p = geodata.facility_ll(fname, x)
    return {"@type": "GeoCoordinates", "latitude": ll[0], "longitude": ll[1]} if ll else None
def _page(ctx, *, title, desc, url, crumbs, nm, pts, rows, card, cmp, faq, related, note, cta, ld_main, src_url, ck_iso, quick_src="", first_call_src=""):
    e, SITE = ctx["e"], ctx["SITE"]
    _lds = [
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": n, "item": SITE + h} for i, (n, h) in enumerate(crumbs + [(nm, url[len(SITE):])])]},
        dict({"@context": "https://schema.org"}, **ld_main),
        {"@context": "https://schema.org", "@type": "WebPage", "name": nm, "url": url, "dateModified": ck_iso, "isBasedOn": src_url}]
    if faq:  # 表示している「よくある質問」を FAQPage 構造化データとしても出す（2026-11-26 SEO強化 第2弾）
        _lds.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": a, "acceptedAnswer": {"@type": "Answer", "text": b}} for a, b in faq]})
    ld = '<script type="application/ld+json">\n' + json.dumps(_lds, ensure_ascii=False, indent=1) + "\n</script>"
    crumb = " › ".join(f'<a href="{h}">{e(n)}</a>' for n, h in crumbs) + f" › {e(nm)}"
    faq_html = "".join(f"<dt>{e(a)}</dt><dd>{e(b)}</dd>" for a, b in faq)
    rel = "".join(f'<li><a href="{h}">{e(n)}</a></li>' for n, h in related)
    return ctx["head"](title, desc, url, ld) + CSS + f"""
<main>
<section class="area-hero">
  <div class="wrap">
    <nav class="crumb" aria-label="パンくずリスト">{crumb}</nav>
    <h1>{e(nm)}</h1>{f'<p class="emg-note"><a href="{e(first_call_src)}">夜間救急の連絡先を公式サイトで確認</a></p>' if first_call_src else ""}
  </div>
</section>
<section style="padding-top:8px">
  <div class="wrap">
    <div class="emg">
      <div class="emg-tips" style="margin-top:0"><h2 style="font-size:1.05em;margin:0 0 4px">要点</h2><ul class="fac-pts">{"".join(f"<li>{e(p)}</li>" for p in pts)}</ul></div>{f'<p class="emg-note"><a href="{e(quick_src)}">来院前の電話・受付を病院の公式案内で確認</a></p>' if quick_src else ""}
      <div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">基本の情報</h2><div class="tbl"><table class="pp-tbl"><thead><tr><th>項目</th><th>内容</th><th>出どころ</th></tr></thead><tbody>{rows}</tbody></table></div><p class="emg-tips-note">書いていない項目は、公式サイトに見つからなかったものです（「しない」という意味ではありません）。</p></div>
      {card}
      {cmp}
      <div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">よくある質問</h2><dl>{faq_html}</dl></div>
      <div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">関連するページ</h2><ul class="other">{rel}</ul></div>
      <p class="emg-free">{note}</p>
      <p class="emg-note">掲載の内容の誤りや、掲載をやめたいご希望は、<a href="/contact/">お問い合わせ</a>からお知らせください。</p>
    </div>
  </div>
</section>
<section style="padding-top:0">
  <div class="wrap">
    <div class="sh">{cta}</div>
  </div>
</section>
</main>
<script src="/reviews.js" defer></script>
{FC.SCRIPT}
""" + ctx["foot_noband"]()


def _addr(x): return fact(x, "所在地") or f"{x['pref']}{x.get('city', '')}"


def _taxi_btn(e, x, label):
    a = _addr(x)
    return f'<a class="emg-taxi" href="/?to={quote(a[:80])}#form">この{label}までのペットタクシーの料金をくらべる →</a>'


def _card(e, cat, x, label, review_id=""):
    to = _addr(x)
    return (f'<div class="emg-item emg-co" data-pref="{e(x["pref"])}"{FC.attrs(e, cat, x, [], x["name"], to, "この" + label)}>'
            f'<a href="{e(x["url"])}" target="_blank" rel="noopener"><b>{e(x["name"])}の公式サイト</b></a><small>{e(x["pref"])}{e(x.get("city", ""))}</small>'
            + (f'<div class="emg-score" data-id="{e(review_id)}"></div>' if review_id else "") + _taxi_btn(e, x, label) + '</div>')


def _emg_row(x):
    for v in EMG.get("hospitals", {}).values():
        for h in v:
            if h.get("id") == x["id"]: return h
    return {}


# 検索で名前から来る人向け。受付と費用を受付保証・確定料金として読めない短い要点にする。
_NIGHT_QUICK = {
    # [B] 2026-12-22 GSC（11/22〜12/19）：「大阪夜間ペットクリニック」229表示・7.0位・1.3%。名前で来る人が知りたい受付・料金・費用の目安・行き方を、公式サイトの文のまま先に。
    "H077": {
        "title": "大阪夜間ペットクリニック（東成区）｜20時〜翌3時受付・夜間診察料1万円（税込）・費用の目安",
        "desc": "大阪夜間ペットクリニック（大阪市東成区・新深江駅から徒歩1分）の受付は「20:00〜3:00（最終受付3:00）」で「年中無休」。夜間診察料は「10,000円（税込・一律）」で、重症度対応料0〜5,000円と検査・処置は別。向かう前に電話で受け入れを確かめてください。犬・猫が対象です。",
        "points": [
            "受付時間：「20:00〜3:00（最終受付3:00）」。休診日は「年中無休」。対象の動物は「犬・猫」（2026年11月9日時点の公式サイトの案内）。",
            "夜間の料金：「夜間診察料（20:00〜3:00／最終受付3:00）：10,000円（税込・一律）」。緊急度に応じた重症度対応料0〜5,000円に加え、検査・処置・点滴・お薬代がかかる場合があり、「処置を始める前に、費用の目安を必ずご説明してから進めます」と案内しています（2026年12月22日時点）。",
            "費用の目安（診察・検査・処置を合わせて）：「軽症1万〜3万円、中等度2万〜7万円、重症7万円以上、緊急手術20万〜25万円以上」。",
            "行き方：「千日前線 新深江駅から徒歩1分」。駐車場は「病院の横に駐車場あり（満車のときは近くのコインパーキング）」。",
            "来院の前は「迷うときはまず電話で相談」。夜間の病院は手術中などで受け入れられないこともあるので、向かう前に電話で確かめてください。保険は「保険の窓口精算はなし」と案内しています。",
        ],
        "src": "https://osaka-pet911.com/",
    },
    # [B] 2026-12-22 GSC（11/22〜12/19）：「芝アニマルクリニック 料金」170表示・4.8位なのにクリック率0.6%、「芝アニマルクリニック 高い」21表示。
    # 題名の先に「料金」と金額、要点の先に料金を出す（鏡・関レビュー #1513：ほかの病院とは料金の種類・時間帯がそろわないので、くらべは出さない）。
    "H033": {
        "title": "芝アニマルクリニック（港区）の料金｜救急診察料15,000円（税抜）・年中無休・カード払い",
        "desc": "港区動物救急医療センター 芝アニマルクリニックの料金は「救急診察料 15,000円（税抜）」（税込16,500円）。休診日は「年中無休（臨時休診の場合あり）」、支払いは「クレジットカードまたは現金」。検査・入院の費用は来院前の電話で確かめてください。",
        "points": [
            "料金：「救急診察料 15,000円（税抜）」。税込にすると16,500円です（2026年11月9日時点の公式サイトの案内）。血液検査・X線・入院などの費用は、来院前の電話で確かめてください。",
            "来院の前は「まず電話で診療できるか確認してから来院」。夜間・救急の病院は手術中などで受け入れられないこともあるので、向かう前に電話で確かめてください。",
            "休診日は「年中無休（臨時休診の場合あり）」。臨時休診の日もあるので、公式サイトのお知らせも見てください。",
            "支払い：「クレジットカードまたは現金。飼い主の身分証明書が必要」。",
            "対象の動物：「犬・猫・ウサギ・ハムスター・フェレット・インコ・カメ・ヘビなど」。行き方は「都営三田線 芝公園駅から徒歩3分」。",
        ],
        "src": "https://shiba-animalclinic.com/guide/",
    },
    "H059": {
        "title": "長野夜間どうぶつ病院（千曲市）｜平日19時半〜翌0時半・診察料9,000円（税別）",
        "desc": "長野夜間どうぶつ病院（千曲市）の受付は平日19:30〜翌0:30、土日は休診と案内。基本診察料9,000円（税別）と、診察料込みの公表例は別。来院前に病院へ電話してください。",
        "points": [
            "受付：平日19:30〜翌0:30。土曜・日曜は休診。臨時休診や受け入れは来院前に公式の連絡先で確認してください。",
            "基本の夜間診察料は9,000円（税別）。対症療法のみ20,000円などの公式例には診察料が含まれます。",
            "現金・クレジットカード・QR決済を案内。保険の窓口精算は対象の保険会社を公式案内で確認してください。",
        ],
        "src": "https://naganoyakan-ah.com/about.html",
    },
}


# 正式名とちがう呼び名で検索されている夜間の病院（GSC で5回以上の検索がある呼び名だけ）
_NIGHT_ALIAS = {"H080": "りんくうの夜間動物病院", "H059": "稲荷山どうぶつ病院内"}  # H059：所在地の facts「稲荷山どうぶつ病院内」。「稲荷山 動物病院 夜間」13表示


def render_hosp(ctx, x):
    e, SITE = ctx["e"], ctx["SITE"]
    pf, slug, nm = x["pref"], PSLUG[x["pref"]], x["name"]
    ck_iso = _latest(x); ck = _jdate(ck_iso)
    url = SITE + hhref(x)
    hours = fact(x, "受付時間")
    tparts = [w for w, k in (("受付時間", "受付時間"), ("休診日", "休診日"), ("料金", "夜間の料金"), ("行き方", "最寄り駅")) if fact(x, k)]
    title = f"{nm}（{x.get('city', '')}）｜夜間・救急の{'・'.join(tparts)}｜ペットタクシー予約窓口"
    # [B] 11/14 Nori「ユーザが何を求めていて、それにたいするアンサーがあるのか」：「病院名 料金」の検索が多いので、
    # 公式サイトの夜間の料金が短く書けるときは題名と説明文に入れる（数字は公式サイトのまま）。
    fee = fact(x, "夜間の料金").rstrip("。") if fact(x, "夜間の料金") else ""
    if fee and len(fee) > 22:
        # [B] SEO 11/24：「病院名」で4〜5位なのに押されにくい（大阪夜間ペットクリニック 表示163・1クリック）。
        # 料金の文が長い病院も、最初の金額（診察料など）だけを題名に出す。説明文と本文は今までどおり全文。
        # 「＋時間外加算・割増」のように診察料そのものが変わる病院は短くしない。
        s1 = re.sub(r"（[^）]*(記載なし|目安|最低)[^）]*）", "", fee).split("。")[0]
        head, _, rest = s1.partition("＋")
        head = head.strip()
        ok = (len(head) <= 22 and re.match(r"(夜間|診察|初診|診療|救急|直接)", head) and re.search(r"\d円", head)
              and "、" not in head and not re.search(r"加算|割増", rest))
        fee = head if ok else fee
    if fee and len(fee) <= 22 and re.search(r"\d", fee):
        t2 = f"{nm}（{x.get('city', '')}）｜{fee if fee.startswith('夜間') else '夜間の' + fee}・{'・'.join(w for w in tparts if w != '料金')}｜ペットタクシー予約窓口"
        if len(t2) <= 68: title = t2
    # [B] 11/30 Nori「CTRを倍にして」：題名の決まり文句（受付時間・休診日・行き方）より、答え（何時から何時まで）を前に。
    # 名前の後ろの長い（…）は題名だけ外す（検索結果で名前だけで切れていた。h080 は表示140・2.8%）。
    nm_t = re.sub(r"（[^）]*）$", "", nm) if len(nm) > 18 else nm
    if "円" not in title.split("｜")[1]:
        m = re.search(r"(\d{1,2}(?:時|:\d\d)(?:半|\d{1,2}分)?)\s*[〜～-]\s*((?:翌|翌日)?\d{1,2}(?:時|:\d\d)(?:半|\d{1,2}分)?)", hours or "")
        if m:
            rng = f"{m.group(1)}〜{m.group(2)}"
            day = "24時間" if "24時間" in (hours or "") else ""
            t3 = f"{nm_t}（{x.get('city', '')}）｜夜間{day or rng}受付・{'・'.join(w for w in tparts if w not in ('受付時間',))}｜ペットタクシー予約窓口"
            if len(t3) <= 64: title = t3
    elif nm_t != nm:
        title = title.replace(nm, nm_t, 1)
    lead = f"{nm}は、{pf}{x.get('city', '')}の夜間・救急の動物病院です" + (f"。受付時間は「{hours.rstrip('。')}」です（{ck}時点の公式サイトの情報）。" if hours else f"（{ck}時点の公式サイトの情報）。")
    pts = [lead] + [_sent(nm, k, fact(x, k), ck) for k in ("休診日", "対象の動物", "来院前の連絡", "夜間の料金", "費用の目安") if fact(x, k)]
    pts = pts[:5]
    emg = _emg_row(x)
    same = [h for h in EMG["hospitals"].get(pf, []) if h.get("url")][:10]
    cmp = ""
    if len(same) >= 3:
        body = ""
        for h in same:
            n = e(h["name"])
            if h.get("id") == x["id"]: n = f"<b>{n}</b>"
            elif h.get("id") in HIDS: n = f'<a href="{hhref(next(y for y in HOSPS if y["id"] == h["id"]))}">{n}</a>'
            body += f"<tr><td>{n}</td><td>{e(h.get('city', ''))}</td><td>{e(h.get('hours', ''))}</td></tr>"
        cmp = (f'<div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">{e(pf)}のほかの夜間・救急の動物病院とくらべる</h2><div class="tbl"><table class="pp-tbl cmp">'
               f'<thead><tr><th>名前</th><th>市区町村</th><th>受付時間</th></tr></thead><tbody>{body}</tbody></table></div>'
               f'<p class="emg-tips-note">受付時間は各病院の公式サイトに書いてある時間です。並びは順位ではありません。全部の病院は<a href="/hospital/night/{slug}/">{e(pf)}の夜間・救急の動物病院</a>にあります。</p></div>')
    faq = []
    # 「病院名 料金」「病院名 夜間 何時まで」の検索に先に答える（公式サイトの文のまま）
    if fact(x, "夜間の料金") or fact(x, "費用の目安"):
        a = "".join(f"「{fact(x, k).rstrip('。')}」" for k in ("夜間の料金", "費用の目安") if fact(x, k))
        faq.append((f"{nm}の夜間の料金はいくらですか？", f"{nm}の公式サイトには{a}と書いてあります（{ck}に確認）。検査・処置・入院で変わるので、くわしくは電話で確かめてください。"))
    if fact(x, "支払い方法"): faq.append((f"{nm}ではカードで払えますか？", f"{nm}の公式サイトには「{fact(x, '支払い方法').rstrip('。')}」と書いてあります。"))
    if hours: faq.append((f"{nm}は何時に受け付けていますか？", f"{nm}の公式サイトには「{hours.rstrip('。')}」と書いてあります（{ck}に確認）。"))
    if fact(x, "来院前の連絡"): faq.append((f"{nm}に行く前に電話は必要ですか？", f"{nm}の公式サイトには「{fact(x, '来院前の連絡').rstrip('。')}」と書いてあります。夜間の病院は手術中などで受け入れられないこともあるので、行く前に電話で確かめてください。"))
    # [B] SEO 11/22：「夜間救急 持ち物」「病院名 行き方」「病院名 保険」の検索にも答える（公式サイトの文のまま。書いてある病院だけ）
    if fact(x, "持ち物"): faq.append((f"{nm}に行くとき、何を持っていけばいいですか？", f"{nm}の公式サイトには「{fact(x, '持ち物').rstrip('。')}」と書いてあります（{ck}に確認）。"))
    if fact(x, "動物保険"): faq.append((f"{nm}でペット保険は使えますか？", f"{nm}の公式サイトには「{fact(x, '動物保険').rstrip('。')}」と書いてあります。"))
    if fact(x, "診療のあと"): faq.append((f"{nm}で診てもらったあとは、どうすればいいですか？", f"{nm}の公式サイトには「{fact(x, '診療のあと').rstrip('。')}」と書いてあります。"))
    if fact(x, "対象の動物"): faq.append((f"{nm}では犬と猫以外も診てもらえますか？", f"{nm}の公式サイトには「{fact(x, '対象の動物').rstrip('。')}」と書いてあります（{ck}に確認）。"))
    if fact(x, "駐車場"): faq.append((f"{nm}に駐車場はありますか？", f"{nm}の公式サイトには「{fact(x, '駐車場').rstrip('。')}」と書いてあります。"))
    if fact(x, "最寄り駅"): faq.append((f"{nm}へは電車で行けますか？", f"{nm}の公式サイトには「{fact(x, '最寄り駅').rstrip('。')}」と書いてあります。"))
    if fact(x, "行き方"): faq.append((f"{nm}へはどう行けばいいですか？", f"{nm}の公式サイトには「{fact(x, '行き方').rstrip('。')}」と書いてあります。"))
    faq = faq[:10]
    ld_main = {"@type": "VeterinaryCare", "name": nm, "url": x["url"],
               "address": dict({"@type": "PostalAddress", "addressRegion": pf, "addressCountry": "JP"},
                               **({"addressLocality": x["city"]} if x.get("city") else {}), **({"streetAddress": fact(x, "所在地")} if fact(x, "所在地") else {}))}
    _g = _geo("night_hospital_facts.json", x)
    if _g: ld_main["geo"] = _g
    rid = emg.get("id") if emg.get("review_query") else ""
    hdesc = lead + (f"夜間の料金は「{fee}」。" if fee else "") + (f"{fact(x, '来院前の連絡').rstrip('。')}。" if fact(x, "来院前の連絡") else "")
    if len(hdesc) > 160: hdesc = lead
    quick = _NIGHT_QUICK.get(x["id"], {})
    if quick:
        hdesc = quick["desc"]
        pts = quick["points"]
    # [B] 2026-12-16 Nori「SEOつよくして」：病院名で来る人に、このページで分かること（受付時間・料金・アクセス）を題名で示す。
    # 書いてある項目だけを並べる。説明文は受付時間を先に。
    _has = [w for w, ks in (("料金", ("夜間の料金", "費用の目安")), ("受付時間", ("受付時間",)), ("休診日", ("休診日",)),
                            ("アクセス", ("最寄り駅", "行き方", "所在地", "駐車場"))) if any(fact(x, k) for k in ks)]
    if pf == "静岡県":  # 静岡県の夜間の一覧は止めているので、題名は 12/16 の形のまま変えない
        _has = [w for w in ("受付時間", "料金", "アクセス") if w in _has]
    if _has:
        _city = f"（{x['city']}）" if x.get("city") and x["city"] not in nm_t else ""
        title = f"{nm_t}{_city}｜夜間の{'・'.join(_has)}"
        # [B] 2026-12-19 GSC（12/3〜12/16）：「病院名 料金」で5位・表示87・1クリック（芝アニマルクリニック）など。
        # 「料金」「受付時間」の言葉だけでなく、公式サイトに書いてある答え（受付の時間帯・診察料の金額）を題名に出す。
        # 金額は上で短くした fee（22字まで・数字あり）、時間は受付時間の最初の「◯時〜◯時」。長すぎるときは後ろから落とす。
        _m = re.search(r"(\d{1,2}(?:時|:\d\d)(?:半|\d{1,2}分)?)\s*[〜～-]\s*((?:翌|翌日)?\d{1,2}(?:時|:\d\d)(?:半|\d{1,2}分)?)", hours or "")
        _ans = []
        if pf == "静岡県": _ans = ["静岡"]  # 下の数字の判定で外れて、もとの題名のまま
        elif "24時間" in (hours or ""): _ans.append("24時間受付")
        elif _m: _ans.append(f"夜間{_m.group(1)}〜{_m.group(2)}受付")
        _fm = re.match(r"(.*?\d[\d,]*万?円(?:（税[^）]*）)?)(.*)$", fee or "")
        # 金額だけで言い切れる料金（「夜間診察料8,000円（税別）」など）だけ。「◯◯に加算」「合計」「＋」「◯時まで」のような条件つきは出さない。
        # 静岡県の夜間の一覧は止めているので、題名も変えない。
        if (_fm and pf != "静岡県" and len(_fm.group(1)) <= 22 and "約" not in fee and re.search(r"(料|費)\s*\d", _fm.group(1))
                and not re.search(r"に|＋|\+|合計|まで|処置|加算|のみ|一般|夜間・", _fm.group(1))
                and not re.search(r"加え|別に|加算|割増|〜|から", _fm.group(2))):
            _fe = re.sub(r"\s+(?=\d)", "", _fm.group(1))
            _ans.insert(0, _fe if re.match(r"(夜間|救急|時間外)", _fe) else "夜間の" + _fe)
        # [B] 2026-12-20 GSC（12/9〜15 と 12/16〜19）：「病院名 料金」の検索（1日22回→13回）が、題名から料金の金額・「休診日」が
        # 消えたあと減った。12/16 より前の題名のように、料金（金額か「料金」の言葉）を先に、休診日も戻す。アクセスは最後（長いときは落とす）。
        elif "料金" in _has and _ans and _ans != ["静岡"]: _ans.insert(0, "夜間の料金")
        if fact(x, "休診日") and _ans and _ans != ["静岡"]: _ans.append("休診日")
        if "アクセス" in _has: _ans.append("アクセス")
        while _ans and len(f"{nm_t}{_city}｜{'・'.join(_ans)}") > 60: _ans.pop()
        if any(re.search(r"\d", w) for w in _ans): title = f"{nm_t}{_city}｜{'・'.join(_ans)}"
    if quick.get("title"): title = quick["title"]  # 手で書いた題名（_NIGHT_QUICK）を優先する
    # [B] 2026-12-21 GSC（12/7〜20）：「りんくう 夜間動物病院」47表示・4.3位、「りんくう動物病院 夜間」28表示、「りんくう夜間動物病院」15表示。
    # 正式名（りんくう動物救急医療協会）と検索される呼び名がちがう病院は、呼び名を題名の答えの先頭に足す（正式名と、前からの言葉は残す）。
    _alias = _NIGHT_ALIAS.get(x["id"])
    if _alias and _alias not in title and pf != "静岡県": title = title.replace("｜", f"｜{_alias}・", 1)
    if hours:
        _fee_all = fact(x, "夜間の料金").rstrip("。") if fact(x, "夜間の料金") else ""
        # [B] 2026-12-20 title_guard：12/16 の書きかえで説明文から「動物病院」が消え、「◯◯ 動物病院 夜間」の検索の言葉が落ちた。名前にないときは先に書く。
        _kind = "" if "動物病院" in nm else "夜間・救急の動物病院。"
        _parts = [f"{nm}（{pf}{x.get('city', '')}）は{_kind}夜間の受付時間は「{hours.rstrip('。')}」。" if _kind else f"{nm}（{pf}{x.get('city', '')}）の夜間の受付時間は「{hours.rstrip('。')}」。",
                  (f"夜間の料金は「{fee}」。" if fee else ""),
                  (f"{fact(x, '来院前の連絡').rstrip('。')}。" if fact(x, "来院前の連絡") else ""),
                  f"{ck}時点の公式サイトの情報です。"]
        for _drop in ((), (2,), (1, 2)):
            _d = "".join(v for i, v in enumerate(_parts) if i not in _drop)
            if len(_d) <= 160:
                hdesc = _d
                break
    first_call_src = x["url"] if x["id"] == "H080" and fact(x, "来院前の連絡") else ""
    if first_call_src and hours:
        hdesc = f"{pf}{x.get('city', '')}・{nm_t}の夜間救急の動物病院。{hours.rstrip('。')}。受診前の連絡先は公式サイトで確認してください。時間は{ck}時点。"
    return _page(ctx, title=title, desc=hdesc, url=url,
                 crumbs=[("ペットタクシー予約窓口", "/"), ("条件でさがす動物病院", "/hospital/"), ("夜間・救急", "/hospital/night/"), (pf, f"/hospital/night/{slug}/")],
                 nm=nm, pts=pts, rows=_rows(e, x, H_KEYS), card=_card(e, "hosp", x, "病院", rid), cmp=cmp, faq=faq,
                 related=[(f"{pf}の夜間・救急の動物病院", f"/hospital/night/{slug}/"), ("夜間・救急の動物病院（全国）", "/hospital/night/"),
                          ("緊急の連絡先・搬送の会社", "/emergency/"), ("ペットを病院へ連れて行くときの移動", "/guide/hospital/")]
                          + ([("夜間の動物病院の診察料と支払い総額の違い", "/guide/night-vet-fee/")] if quick else []),
                 note=f"当サイトは{e(nm)}とは別の運営で、病院からお金をもらっていません。おすすめや順位ではありません。受付時間や受け入れは変わることがあるので、行く前に必ず病院に電話で確かめてください。",
                 cta="<h2>急ぎでない通院は、ペットタクシーで</h2><p>再診や検査など急ぎでない通院は、ペットタクシーを前もって頼めます。夜間の急病で移動の手段がないときは、下の「緊急の連絡先・搬送の会社」から搬送の会社に直接ご連絡ください。</p>",
                 ld_main=ld_main, src_url=x["url"], ck_iso=ck_iso, quick_src=quick.get("src", ""), first_call_src=first_call_src)


# ---- 犬と泊まれる宿 ----
REGIONS = None


def _region(ctx, pf):
    for lab, prefs in ctx["emg_regions"]:
        if pf in prefs: return lab
    return ""


def render_inn(ctx, x):
    e, SITE = ctx["e"], ctx["SITE"]
    pf, slug, nm = x["pref"], PSLUG[x["pref"]], x["name"]
    ck_iso = _latest(x); ck = _jdate(ck_iso)
    url = SITE + ihref(x)
    kind = x.get("kind") or "宿"
    dog = Y.has_dog(x)
    oth = [Y.AN_NAME[k] for k in x["animals"] if k in Y.AN_NAME]
    with_ = "犬" if dog else (oth[0] if oth else "ペット")
    tparts = [w for w, k in (("犬の大きさ", "泊まれる犬の大きさ"), ("頭数", "犬の頭数"), ("料金", "犬の宿泊料金"), ("ドッグラン", "ドッグラン")) if fact(x, k)]
    title = f"{nm}（{pf}{x.get('city', '')}）｜{with_}と泊まれる{kind}の{'・'.join(tparts) or '条件'}｜ペットのくらし窓口"
    if len(title) > 60: title = f"{nm}（{x.get('city', '') or pf}）｜{with_}と泊まれる{kind}｜ペットのくらし窓口"
    lead = f"{nm}は、{pf}{x.get('city', '')}にある、{with_}と泊まれる{kind}です（{ck}時点の公式サイトの情報）。" + (f"{'・'.join(oth)}も泊まれると書いています。" if dog and oth else "")
    pts = [lead] + [_sent(nm, k, fact(x, k), ck) for k in ("泊まれる犬の大きさ", "犬の頭数", "犬の宿泊料金", "猫など犬以外", "必要なもの") if fact(x, k)]
    pts = pts[:5]
    same = [y for y in INNS if y["pref"] == pf and Y.has_dog(y) == dog]
    if len(same) < 3:
        reg = _region(ctx, pf); same = [y for y in INNS if _region(ctx, y["pref"]) == reg]
    same = [x] + [y for y in same if y is not x][:9]
    cmp = (f'<div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">{e(pf if same[-1]["pref"] == pf else "近く")}の宿とくらべる</h2>' + Y.table(e, same)
           + f'<p class="emg-tips-note"><a href="{Y.pref_href(pf) if dog else "/pet-yado/"}">{e(pf + "の犬と泊まれる宿" if dog else "犬以外のペットと泊まれる宿")}をもっと見る</a></p></div>')
    faq = []
    if fact(x, "泊まれる犬の大きさ"): faq.append((f"{nm}には大型犬も泊まれますか？", f"{nm}の公式サイトには「{fact(x, '泊まれる犬の大きさ').rstrip('。')}」と書いてあります（{ck}に確認）。"))
    if fact(x, "犬の頭数"): faq.append((f"{nm}には犬を何頭まで連れて行けますか？", f"{nm}の公式サイトには「{fact(x, '犬の頭数').rstrip('。')}」と書いてあります。"))
    if fact(x, "犬の宿泊料金"): faq.append((f"{nm}の犬の宿泊料金はいくらですか？", f"{nm}の公式サイトには「{fact(x, '犬の宿泊料金').rstrip('。')}」と書いてあります（{ck}に確認）。"))
    if fact(x, "猫など犬以外"): faq.append((f"{nm}には猫など犬以外のペットも泊まれますか？", f"{nm}の公式サイトには「{fact(x, '猫など犬以外').rstrip('。')}」と書いてあります。"))
    if fact(x, "必要なもの"): faq.append((f"{nm}に泊まるときに必要なものは？", f"{nm}の公式サイトには「{fact(x, '必要なもの').rstrip('。')}」と書いてあります。"))
    faq = faq[:4]
    ld_main = {"@type": "LodgingBusiness", "additionalType": f"{with_}と泊まれる宿", "name": nm, "url": x["url"], "petsAllowed": True,
               "address": dict({"@type": "PostalAddress", "addressRegion": pf, "addressCountry": "JP"},
                               **({"addressLocality": x["city"]} if x.get("city") else {}), **({"streetAddress": fact(x, "所在地")} if fact(x, "所在地") else {}))}
    _g = _geo("inns.json", x)
    if _g: ld_main["geo"] = _g
    desc = lead + (pts[1] if len(pts) > 1 else "")
    if len(desc) > 150: desc = lead
    crumbs = ([("ペットのくらし窓口", "/"), ("犬と泊まれる宿", "/inu-yado/")] + ([(pf, Y.pref_href(pf))] if pf in Y.PREFS else [])) if dog else \
             [("ペットのくらし窓口", "/"), ("犬以外のペットと泊まれる宿", "/pet-yado/")]
    rel = ([(f"{pf}の犬と泊まれる宿", Y.pref_href(pf))] if dog and pf in Y.PREFS else []) + [("犬と泊まれる宿の一覧", "/inu-yado/")]
    rel += [(f"{a}と泊まれる宿", Y.animal_href(k)) for k, a, _ in Y.AN if k in x["animals"]]
    rel += [(n, h) for n, h in ((f"{pf}のドッグラン", f"/dogrun/{slug}/"), (f"{pf}の夜間・救急の動物病院", f"/hospital/night/{slug}/"))
            if os.path.exists(os.path.join(_D, "..", h.strip("/"), "index.html"))] + [("長い距離のペットの移動", "/guide/long-distance/")]
    return _page(ctx, title=title, desc=desc, url=url, crumbs=crumbs,
                 nm=nm, pts=pts, rows=_rows(e, x, I_KEYS), card=_card(e, "inn", x, "宿"), cmp=Y.CSS + cmp, faq=faq, related=rel,
                 note=f"当サイトは{e(nm)}とは別の運営で、宿からお金をもらっていません。おすすめや順位ではありません。当サイトでは宿の予約は受け付けていません。ペットの条件や料金は変わることがあるので、予約の前に必ず公式サイトか宿でご確認ください。",
                 cta="<h2>宿までの移動は、ペットタクシーで</h2><p>車がないとき、大きな犬や何頭もいるときは、家の前から宿の前までペットタクシーで移動できます。遠い宿は、会社によって長い距離に対応していないことがあります。</p>",
                 ld_main=ld_main, src_url=x["url"], ck_iso=ck_iso)


def _med(v):
    v = sorted(v); return v[(len(v) - 1) // 2] if v else None


def _yen(s):
    m = re.search(r"([\d,]{3,})\s*円", s or "")
    return int(m.group(1).replace(",", "")) if m else None


# ---- 犬と一緒に入れるカフェ・ランチ（同伴できるお店。犬と触れ合うカフェではない） ----
def render_cafe(ctx, x):
    e, SITE = ctx["e"], ctx["SITE"]
    pf, slug, nm = x["pref"], PSLUG[x["pref"]], x["name"]
    ck_iso = _latest(x); ck = _jdate(ck_iso)
    url = SITE + chref(x)
    kind = x.get("kind") or "お店"
    seat = fact(x, "犬と入れる席")
    tparts = [w for w, k in (("入れる席", "犬と入れる席"), ("犬の大きさ", "犬の大きさ"), ("ルール", "犬のルール"), ("犬用メニュー", "犬用メニュー")) if fact(x, k)]
    title = f"{nm}（{pf}{x.get('city', '')}）｜犬と一緒に入れる{kind}の{'・'.join(tparts)}｜ペットタクシー予約窓口"
    if len(title) > 60: title = f"{nm}（{x.get('city', '') or pf}）｜犬と入れる{kind}の条件｜ペットタクシー予約窓口"
    lead = f"{nm}は、{pf}{x.get('city', '')}にある、犬と一緒に入れる（同伴できる）{kind}です。犬と入れる席は「{seat.rstrip('。')}」と公式サイトに書いてあります（{ck}に確認）。"
    pts = [lead] + [_sent(nm, k, fact(x, k), ck) for k in ("犬の大きさ", "犬の頭数", "犬のルール", "犬用メニュー") if fact(x, k)]
    pts = pts[:5]
    same = [y for y in CAFES if y["pref"] == pf]
    if len(same) < 3: same = [y for y in CAFES if _region(ctx, y["pref"]) == _region(ctx, pf)]
    if len(same) < 3: same = CAFES
    body = ""
    for y in same[:10]:
        n = e(y["name"])
        n = f"<b>{n}</b>" if y is x else f'<a href="{chref(y)}">{n}</a>'
        body += (f"<tr><td>{n}</td><td>{e(y['pref'])}{e(y.get('city', ''))}</td><td>{e(fact(y, '犬と入れる席'))}</td><td>{e(fact(y, '犬の大きさ'))}</td>"
                 f"<td>{'○' if fact(y, '犬用メニュー') and not re.search('なし|ない|ありません', fact(y, '犬用メニュー')) else ''}</td></tr>")
    cmp = (f'<div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">近くの犬と入れるお店とくらべる</h2><div class="tbl"><table class="pp-tbl cmp">'
           f'<thead><tr><th>名前</th><th>場所</th><th>犬と入れる席</th><th>犬の大きさ</th><th>犬用メニュー</th></tr></thead><tbody>{body}</tbody></table></div>'
           '<p class="emg-tips-note">各店の公式サイトの情報です。空欄は公式サイトに見つからなかったもの。並びは順位ではありません。<a href="/inu-cafe/">全部のお店の一覧</a></p></div>')
    faq = [(f"{nm}は店内に犬と入れますか？", f"{nm}の公式サイトには、犬と入れる席について「{seat.rstrip('。')}」と書いてあります（{ck}に確認）。")]
    if fact(x, "犬の大きさ"): faq.append((f"{nm}に大型犬は入れますか？", f"{nm}の公式サイトには「{fact(x, '犬の大きさ').rstrip('。')}」と書いてあります。"))
    if fact(x, "犬のルール"): faq.append((f"{nm}で犬について決まりはありますか？", f"{nm}の公式サイトには「{fact(x, '犬のルール').rstrip('。')}」と書いてあります。"))
    if fact(x, "犬用メニュー"): faq.append((f"{nm}に犬用のメニューはありますか？", f"{nm}の公式サイトには「{fact(x, '犬用メニュー').rstrip('。')}」と書いてあります。"))
    ld_main = {"@type": "Restaurant" if kind == "レストラン" else "CafeOrCoffeeShop", "name": nm, "url": x["url"],
               "address": dict({"@type": "PostalAddress", "addressRegion": pf, "addressCountry": "JP"},
                               **({"addressLocality": x["city"]} if x.get("city") else {}), **({"streetAddress": fact(x, "所在地")} if fact(x, "所在地") else {}))}
    _g = _geo("cafes.json", x)
    if _g: ld_main["geo"] = _g
    desc = lead if len(lead) <= 150 else lead[:148] + "…"
    return _page(ctx, title=title, desc=desc, url=url,
                 crumbs=[("ペットタクシー予約窓口", "/"), ("犬と一緒に入れるカフェ・ランチ", "/inu-cafe/")],
                 nm=nm, pts=pts, rows=_rows(e, x, C_KEYS), card=_card(e, "cafe", x, "お店"), cmp=cmp, faq=faq[:4],
                 related=[("犬と一緒に入れるカフェ・ランチの一覧", "/inu-cafe/")] + [(n, h) for n, h in ((f"{pf}のドッグラン", f"/dogrun/{slug}/"),)
                          if os.path.exists(os.path.join(_D, "..", h.strip("/"), "index.html"))] + [("犬と泊まれる宿", "/inu-yado/")],
                 note=f"当サイトは{e(nm)}とは別の運営で、お店からお金をもらっていません。おすすめや順位ではありません。当サイトでは予約は受け付けていません。犬の条件や営業時間は変わることがあるので、行く前に必ず公式サイトかお店でご確認ください。",
                 cta="<h2>お店までの移動は、ペットタクシーで</h2><p>車がないとき、大きな犬や何頭もいるときは、家の前からお店の前までペットタクシーで移動できます。</p>",
                 ld_main=ld_main, src_url=x["url"], ck_iso=ck_iso)


P_KEYS = ["所在地", "料金", "営業・受付時間", "定休日", "対象の動物", "送迎", "駐車場", "予約のしかた", "お支払い", "用意するもの", "受け入れの注意", "受け入れ条件", "預かり期間", "対応エリア", "予約"]


# These records opt into answer-specific evidence dates; parent answers are retained
# only when the full question, exact text and cited evidence still match.
def _hotel_faq_date(x, question, body, tail, keys, legacy):
    scope = HOTEL_FAQ_EVIDENCE_DATES
    if x["id"] not in scope:
        return legacy
    facts = []
    for key in keys:
        f = next((v for v in x.get("facts", []) if v.get("k") == key), None)
        if f and f.get("v"):
            facts.append([key, f["v"], f.get("src", ""), f.get("checked", "")])
    if not facts or any(not v[2] or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v[3]) for v in facts):
        return ""
    dates = {v[3] for v in facts}
    if len(dates) != 1:  # a single date would wrongly attest more than one check
        return ""
    only, = dates
    import hashlib
    signature = json.dumps([x["id"], question, body, tail, facts], ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    prior = scope[x["id"]].get(hashlib.sha256(signature.encode()).hexdigest())
    return _jdate(prior if prior and prior <= only else only)


def render_hotel(ctx, x):
    e, SITE = ctx["e"], ctx["SITE"]
    pf, slug, nm = x["pref"], PSLUG[x["pref"]], x["name"]
    ck_iso = _latest(x); ck = _jdate(ck_iso)
    url = SITE + hthref(x)
    tparts = [w for w, k in (("料金", "料金"), ("受付時間", "営業・受付時間"), ("送迎", "送迎"), ("駐車場", "駐車場")) if fact(x, k)]
    title = f"{nm}（{x.get('city', '')}）｜ペットホテルの{'・'.join(tparts) or '条件'}｜ペットタクシー予約窓口"
    if len(title) > 60: title = f"{nm}（{x.get('city', '') or pf}）｜ペットホテル｜ペットタクシー予約窓口"
    # [B] 2026-12-19 GSC（12/3〜12/16）：ホテルの名前の検索で7〜10位・クリック0（ビアンカナイツ・ドッグダイヤモンドなど）。
    # 県・市のページ（gen_hotels._meta）と同じ決まりで読める1泊の基本料金が公式サイトにあるときは、題名に「1泊◯円から」を出す。
    import gen_hotels as _GH
    _ys = _GH._stay_yens([x])
    if _ys:
        _rest = [w for w in tparts if w != "料金"]
        for _k in range(len(_rest), -1, -1):
            _t = f"{nm}（{x.get('city', '') or pf}）｜ペットホテル1泊{_ys[0]:,}円から" + ("・" + "・".join(_rest[:_k]) if _k else "")
            if len(_t) <= 48:
                title = _t
                break
    lead = f"{nm}は、{pf}{x.get('city', '')}のペットホテルです（{ck}時点の公式サイトの情報）。"
    pts = [lead]
    # 公式サイトに書いてある条件（データの印。全国の一覧のカードと同じ条件）を、名前を主語にした1文で要点にも出す
    cond = []
    if x.get("large"): cond.append("大型犬も泊められます" + (f"（{x['max_kg']}kgまで）" if x.get("max_kg") else ""))
    if x.get("cat_only"): cond.append("猫専用のホテルです")
    elif x.get("separate"): cond.append("猫は犬とは別の場所で預かります")
    elif x.get("cat"): cond.append("猫も泊められます")
    if x.get("vet"): cond.append("動物病院が併設・運営しています")
    if x.get("pickup"): cond.append("送迎があります")
    if x.get("senior"): cond.append("シニア・介護・投薬の子も受けます")
    if x.get("night_staff"): cond.append("夜もスタッフがいます")
    if x.get("camera"): cond.append("カメラで様子を見られます")
    if x.get("run"): cond.append("ドッグランがあります")
    if x.get("private_room"): cond.append("個室があります")
    if cond: pts.append(f"{nm}は、" + "。".join(cond) + "。")
    pts += [_sent(nm, k, fact(x, k), ck) for k in ("料金", "営業・受付時間", "対象の動物", "送迎", "用意するもの", "受け入れの注意", "受け入れ条件") if fact(x, k)]
    pts = pts[:6]
    # 同じ県のホテルとくらべる（個別ページがあるホテルだけ。列は全国の一覧と同じ gen_hotels.CAT["table"]）
    import gen_hotels as GH
    same = [x] + sorted([y for y in HOTELS if y["pref"] == pf and y["page"] and y is not x], key=lambda y: (_cmp_rank().get(y["id"], 10**9), y["id"]))[:9]
    cols = GH.CAT["table"]
    head = "".join(f"<th>{e(h)}</th>" for h, _ in cols)
    body = ""
    for y in same:
        n = e(y["name"])
        if y is x: n = f"<b>{n}</b>"
        elif y["page"]: n = f'<a href="{hthref(y)}">{n}</a>'
        body += f"<tr><td>{n}</td><td>{e(y.get('city', ''))}</td>" + "".join(f"<td>{e(f(y))}</td>" for _, f in cols) + "</tr>"
    cmp = (f'<div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">{e(pf)}のほかのペットホテルとくらべる</h2><div class="tbl"><table class="pp-tbl cmp">'
           f'<thead><tr><th>名前</th><th>市区町村</th>{head}</tr></thead><tbody>{body}</tbody></table></div>'
           f'<p class="emg-tips-note">条件は各ホテルの公式サイトの情報です。空欄は公式サイトに載っていないもの（「しない」という意味ではありません）。並びは順位ではありません。</p></div>') if len(same) >= 2 else ""
    faq = []

    def add_dated(question, keys, tail="。"):
        quoted = "".join(f"「{fact(x, k).rstrip('。')}」" for k in keys if fact(x, k))
        if not quoted:
            return
        shown = f"{nm}の公式サイトには{quoted}と書いてあります"
        d = _hotel_faq_date(x, question, shown, tail, keys, ck)
        faq.append((question, shown + (f"（{d}に確認）" if d else "") + tail))

    add_dated(f"{nm}の料金はいくらですか？", ("料金",), "。体の大きさ・泊まる日数・季節で変わるので、預ける前に公式サイトで確かめてください。")
    add_dated(f"{nm}の受付時間は？", ("営業・受付時間",))
    add_dated(f"{nm}に預けるときに必要なものは？", ("用意するもの",))
    # 条件を案内する新しい回答は、お断りの有無を尋ねる形にしない。
    acceptance_q = f"{nm}に預けるときの条件は？" if x["id"] in _HOTEL_REQUIREMENTS_QUESTION_IDS else f"{nm}に預けられない子はいますか？"
    add_dated(acceptance_q, ("受け入れの注意", "受け入れ条件"))
    add_dated(f"{nm}に送迎はありますか？", ("送迎",))
    if fact(x, "お支払い"): faq.append((f"{nm}の支払い方法は？", f"{nm}の公式サイトには「{fact(x, 'お支払い').rstrip('。')}」と書いてあります。"))
    # [B] 12/3 まとめての直し：公式サイトの印（大型犬・猫・送迎・シニア・夜のスタッフ・カメラ）も「◯◯は△△できますか？」の形で答える
    # （「◯◯ ペットホテル 猫」のような検索に答え、FAQPage にも入る）。印があるものだけ。ないことは書かない。
    _fl = []
    if x.get("large"): _fl.append((f"{nm}は大型犬も預けられますか？", f"{nm}の公式サイトの情報では、大型犬も泊められます" + (f"（{x['max_kg']}kgまで）。" if x.get("max_kg") else "。") + "体重や犬種で条件があることがあるので、予約のときに伝えてください。"))
    if x.get("cat_only"):
        q = f"{nm}は猫を預けられますか？"
        answer = f"{nm}は猫専用のペットホテルです"
        d = _hotel_faq_date(x, q, answer, "。", (), ck)
        _fl.append((q, answer + (f"（{d}時点の公式サイトの情報）" if d else "") + "。"))
    elif x.get("separate"): _fl.append((f"{nm}は猫も預けられますか？", f"{nm}の公式サイトの情報では、猫は犬とは別の場所で預かります。"))
    elif x.get("cat"): _fl.append((f"{nm}は猫も預けられますか？", f"{nm}の公式サイトの情報では、猫も泊められます。"))
    if x.get("pickup") and not fact(x, "送迎"): _fl.append((f"{nm}に送迎はありますか？", f"{nm}の公式サイトの情報では、送迎があります。地域と料金は予約のときに確かめてください。"))
    if x.get("senior"): _fl.append((f"{nm}はシニア犬や薬が必要な子も預けられますか？", f"{nm}の公式サイトの情報では、シニア・介護・投薬の子も受けます。持病や薬は予約のときに伝えてください。"))
    if x.get("night_staff"): _fl.append((f"{nm}は夜もスタッフがいますか？", f"{nm}の公式サイトの情報では、夜もスタッフがいます。"))
    if x.get("camera"): _fl.append((f"{nm}は預けている間の様子を見られますか？", f"{nm}の公式サイトの情報では、カメラで様子を見られます。"))
    faq = faq[:6] + _fl[:max(0, 8 - len(faq[:6]))]
    ld_main = {"@type": "LocalBusiness", "additionalType": "ペットホテル", "name": nm, "url": x["url"],
               "address": dict({"@type": "PostalAddress", "addressRegion": pf, "addressCountry": "JP"},
                               **({"addressLocality": x["city"]} if x.get("city") else {}), **({"streetAddress": fact(x, "所在地")} if fact(x, "所在地") else {}))}
    ll, prec = geodata.facility_ll("hotels.json", x)  # 座標は住所の地点が取れた施設だけ（市区町村の中心は入れない。docs/facility-page.md）
    if ll and prec == "f": ld_main["geo"] = {"@type": "GeoCoordinates", "latitude": ll[0], "longitude": ll[1]}
    desc = lead + (pts[1] if len(pts) > 1 else "")
    if len(desc) > 150: desc = lead
    if desc == lead:  # 2026-12-04 SEO 13時：要点の文が長くて説明文が1文だけになるホテルに、料金と載せている項目を短く足す
        _pf = next((f for f in x.get("facts", []) if isinstance(f, dict) and f.get("k") == "料金" and isinstance(f.get("yen"), int)), None)
        _add = (f"公式サイトの料金は{_pf['yen']:,}円から" + {"込": "（税込）", "抜": "（税抜）"}.get(_pf.get("tax"), "") + "。") if _pf else ""
        if tparts: _add += f"{'・'.join(tparts)}を公式サイトの情報からまとめています。"
        if len(desc + _add) <= 150: desc += _add
    has_pref = pf in _hotel_pref_pages()
    crumbs = [("ペットタクシー予約窓口", "/"), ("ペットホテル", "/pet-hotel/")] + ([(pf, f"/pet-hotel/{slug}/")] if has_pref else [])
    rel = ([(f"{pf}のペットホテル", f"/pet-hotel/{slug}/")] if has_pref else []) + [("全国のペットホテル", "/pet-hotel/"),
           ("ペットホテルのえらび方（登録・見学・預ける前の準備）", "/guide/choose-pet-hotel/")]
    if x.get("large"): rel.append(("大型犬を預けられるペットホテルの探し方", "/guide/large-dog-hotel/"))
    if x.get("cat") or x.get("cat_only"): rel.append(("猫をペットホテルに預けるとき", "/guide/cat-hotel/"))
    rel.append(("全国のペットシッター", "/pet-sitter/"))
    return _page(ctx, title=title, desc=desc, url=url, crumbs=crumbs,
                 nm=nm, pts=pts, rows=_rows(e, x, P_KEYS), card=_card(e, "hotel", x, "ホテル"), cmp=cmp, faq=faq, related=rel,
                 note=f"当サイトは{e(nm)}とは別の運営で、ホテルからお金をもらっていません。おすすめや順位ではありません。当サイトでは予約は受け付けていません。受け入れの条件や料金は変わることがあるので、預ける前に必ず公式サイトかホテルでご確認ください。",
                 cta="<h2>ホテルまでの送り迎えは、ペットタクシーで</h2><p>大型犬やキャリーの猫も、飼い主さまと一緒に家の前からホテルの前まで移動できます。送迎をしていないホテルや、送迎の範囲の外のときの行き帰りに使えます。</p>",
                 ld_main=ld_main, src_url=x["url"], ck_iso=ck_iso)


def _write_hotels(ROOT, ctx, w):
    """ホテルの個別ページを書く。そのページだけの字数（tools/thin_gate.py と同じ数え方）が足りないホテルは作らない（宿と同じ扱い）。"""
    global HOTEL_PAGE_IDS
    import thin_gate as TG
    from collections import Counter
    for _ in range(3):
        pages = {x["id"]: render_hotel(ctx, x) for x in HOTELS if x["page"]}
        segs = {k: set(TG._segments(v)) for k, v in pages.items()}
        df = Counter(t for v in segs.values() for t in v)
        short = {k for k, v in segs.items() if sum(len(t) for t in v if df[t] < TG.TEMPLATE_DF) < HOTEL_MIN_CHARS}
        if not short: break
        for x in HOTELS:
            if x["id"] in short: x["page"] = False
    HOTEL_PAGE_IDS = {x["id"] for x in HOTELS if x["page"]}
    for x in HOTELS:
        f = os.path.join(ROOT, hthref(x).strip("/"), "index.html")
        if x["page"]: w(hthref(x), render_hotel(ctx, x))
        elif os.path.exists(f):
            os.remove(f)
            try: os.rmdir(os.path.dirname(f))
            except OSError: pass
    # 過去に作ったあと、いまは施設ページの対象でなくなった施設のページ（ph…/index.html だけのフォルダ）を消す（404にする）
    valid = {os.path.normpath(hthref(x).strip("/")) for x in HOTELS if x["page"]}
    top = os.path.join(ROOT, "pet-hotel")
    for pref in (sorted(os.listdir(top)) if os.path.isdir(top) else []):
        if not os.path.isdir(os.path.join(top, pref)): continue
        for d in sorted(os.listdir(os.path.join(top, pref))):
            if not os.path.isdir(os.path.join(top, pref, d)): continue
            rel = os.path.normpath(os.path.join("pet-hotel", pref, d))
            full = os.path.join(ROOT, rel)
            if re.match(r"^ph[-0-9a-z]*$", d) and rel not in valid and os.listdir(full) == ["index.html"]:
                os.remove(os.path.join(full, "index.html")); os.rmdir(full)


def render_cafe_hub(ctx):
    e, SITE = ctx["e"], ctx["SITE"]
    url = SITE + "/inu-cafe/"
    n = len(CAFES)
    inside = sum(1 for x in CAFES if re.search("店内", fact(x, "犬と入れる席")) and not re.search("テラス(席)?のみ|テラスだけ", fact(x, "犬と入れる席")))
    terrace = sum(1 for x in CAFES if re.search("テラス(席)?のみ|テラスだけ", fact(x, "犬と入れる席")))
    big = sum(1 for x in CAFES if re.search("大型", fact(x, "犬の大きさ")) and not re.search("不可|NG|お断り|小型犬のみ", fact(x, "犬の大きさ")))
    menu = sum(1 for x in CAFES if fact(x, "犬用メニュー") and not re.search("なし|ない|ありません", fact(x, "犬用メニュー")))
    belt = sum(1 for x in CAFES if re.search("マナーベルト|マナーパンツ|おむつ|オムツ", fact(x, "犬のルール")))
    sm = [f"載せている{n}店のうち、公式サイトに店内で犬と一緒に座れると書いているのは{inside}店、テラス席だけと書いているのは{terrace}店です。",
          f"大型犬も入れると書いているのは{big}店です。",
          f"犬用メニューがあると書いているのは{menu}店、マナーベルトやおむつを求めると書いているのは{belt}店です。"]
    by = {}
    for x in CAFES: by.setdefault(_region(ctx, x["pref"]), []).append(x)
    sec = ""
    for lab, prefs in ctx["emg_regions"]:
        if lab not in by: continue
        rows = "".join(f'<tr><td><a href="{chref(x)}">{e(x["name"])}</a></td><td>{e(x["pref"])}{e(x.get("city", ""))}</td><td>{e(fact(x, "犬と入れる席"))}</td>'
                       f'<td>{e(fact(x, "犬の大きさ"))}</td></tr>' for x in by[lab])
        sec += (f'<div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">{e(lab)}（{len(by[lab])}店）</h2><div class="tbl"><table class="pp-tbl cmp">'
                f'<thead><tr><th>名前</th><th>場所</th><th>犬と入れる席</th><th>犬の大きさ</th></tr></thead><tbody>{rows}</tbody></table></div></div>')
    title = f"犬と一緒に入れるカフェ・ランチ {n}店｜店内OK・テラス・大型犬の条件をくらべる一覧｜ペットタクシー予約窓口"
    desc = f"愛犬と一緒に入れる（同伴できる）カフェ・レストランを、公式サイトに書いてある条件（店内かテラスか・犬の大きさ・決まり・犬用メニュー）と一緒にまとめた無料の一覧です（{n}店、出どころと確認日つき）。"
    ld = '<script type="application/ld+json">\n' + json.dumps([
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "ペットタクシー予約窓口", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "犬と一緒に入れるカフェ・ランチ", "item": url}]},
        {"@context": "https://schema.org", "@type": "ItemList", "name": "犬と一緒に入れるカフェ・ランチ", "numberOfItems": n,
         "itemListElement": [{"@type": "ListItem", "position": i + 1, "url": SITE + chref(x), "name": x["name"]} for i, x in enumerate(CAFES)]}],
        ensure_ascii=False, indent=1) + "\n</script>"
    tips = [("行く前に確かめること", "犬と入れるのが店内か、テラス席だけか。犬の大きさや頭数の決まり、混む時間の入店の制限、予約がいるか。季節や天気でテラスが使えない日もあります。"),
            ("よくある決まり", "リードを短く持つ、椅子やテーブルに乗せない、マナーベルトやおむつ、トイレをすませてから入る、など。お店ごとに違うので公式サイトで確かめてください。")]
    tip_html = "".join(f"<h4>{e(a)}</h4><p style=\"font-size:.9rem;margin:4px 0 10px\">{b}</p>" for a, b in tips)
    return ctx["head"](title, desc, url, ld) + CSS + f"""
<main>
<section class="area-hero">
  <div class="wrap">
    <nav class="crumb" aria-label="パンくずリスト"><a href="/">ペットタクシー予約窓口</a> › 犬と一緒に入れるカフェ・ランチ</nav>
    <h1>犬と一緒に入れるカフェ・ランチ</h1>
    <p class="lede">愛犬と一緒に入れる（同伴できる）カフェとレストランを、各店の公式サイトに書いてある条件と一緒にまとめました。犬と触れ合えるカフェ（お店の犬がいるカフェ）の一覧ではありません。いまは{n}店で、情報がそろったお店から順に増やしています。</p>
  </div>
</section>
<section style="padding-top:8px">
  <div class="wrap">
    <div class="emg">
      <div class="emg-tips" style="margin-top:0"><h2 style="font-size:1.05em;margin:0 0 4px">数えて分かったこと</h2><ul class="fac-pts">{"".join(f"<li>{e(t)}</li>" for t in sm)}</ul></div>
      {sec}
      <div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">犬と入れるお店のえらび方</h2>{tip_html}</div>
      <p class="emg-free">当サイトはお店とは別の運営で、お店からお金をもらっていません。並びは地方ごとで、順位やおすすめではありません。当サイトでは予約は受け付けていません。行く前に必ず各店の公式サイトでご確認ください。</p>
      <p class="emg-note">掲載の内容の誤りや、掲載をやめたいご希望は、<a href="/contact/">お問い合わせ</a>からお知らせください。</p>
    </div>
  </div>
</section>
<section style="padding-top:0">
  <div class="wrap">
    <div class="sh"><h2>お店までの移動は、ペットタクシーで</h2><p>車がないとき、大きな犬や何頭もいるときは、家の前からお店の前までペットタクシーで移動できます。</p></div>
  </div>
</section>
</main>
""" + ctx["foot_noband"]()


def urls(SITE):
    hotel_urls = [SITE + hthref(x) for x in HOTELS if HOTEL_PAGE_IDS is None or x["id"] in HOTEL_PAGE_IDS]
    if paused.TRAVEL_PAUSED: return [SITE + hhref(x) for x in HOSPS] + hotel_urls  # 宿・カフェはいったん外した（tools/paused.py）
    return ([SITE + hhref(x) for x in HOSPS] + Y.urls(SITE) + [SITE + ihref(x) for x in INNS if x.get("page", True)]
            + ([SITE + "/inu-cafe/"] if CAFES else []) + [SITE + chref(x) for x in CAFES] + hotel_urls)


def write_all(ROOT, ctx):
    def w(path, html):
        d = os.path.join(ROOT, path.strip("/")); os.makedirs(d, exist_ok=True)
        open(os.path.join(d, "index.html"), "w", encoding="utf-8").write(html)
    for x in HOSPS: w(hhref(x), render_hosp(ctx, x))
    for x in FOLD:
        # 前に1院のページがあった病院は、県のページへ移す（検索から来た人が迷わないように。noindex・サイトマップに入れない）
        if not os.path.exists(os.path.join(ROOT, hhref(x).strip("/"), "index.html")): continue
        to = f"/hospital/night/{PSLUG[x['pref']]}/"
        w(hhref(x), f'<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow">'
                    f'<link rel="canonical" href="{ctx["SITE"]}{to}"><meta http-equiv="refresh" content="0; url={to}">'
                    f'<title>{x["pref"]}の夜間・救急の動物病院</title></head><body><p><a href="{to}">{x["pref"]}の夜間・救急の動物病院</a>に移しました。</p></body></html>\n')
    _write_hotels(ROOT, ctx, w)  # ペットホテルの施設ページ（宿・カフェの一時停止とは別の分野）
    if paused.TRAVEL_PAUSED:
        # 宿・カフェはいったんサイトから外した（Nori 2026-11-16）。前のページは消して 404 にし、検索から外す
        import shutil
        for d in paused.TRAVEL_PAUSED: shutil.rmtree(os.path.join(ROOT, d), ignore_errors=True)
        return
    # 宿1軒のページは、そのページだけの字数（tools/thin_gate.py と同じ数え方）が足りるときだけ作る（Nori 2026-11-14「そもそも薄い記事作らないで」）。
    # 足りない宿は県・全国の一覧のカードに入れ、名前は公式サイトへ。サイト全体ではひな形の文がもっと多いので、余裕をみて INN_MIN_CHARS で切る。
    import thin_gate as TG
    from collections import Counter
    for _ in range(3):
        pages = {x["id"]: render_inn(ctx, x) for x in INNS if x["page"]}
        segs = {k: set(TG._segments(v)) for k, v in pages.items()}
        df = Counter(t for v in segs.values() for t in v)
        # まだページのない宿は、サイト全体で数えたときに足りなくならないよう NEW_INN_MIN_CHARS で切る
        isnew = {x["id"]: not os.path.exists(os.path.join(ROOT, ihref(x).strip("/"), "index.html")) for x in INNS}
        short = {k for k, v in segs.items()
                 if sum(len(t) for t in v if df[t] < TG.TEMPLATE_DF) < (NEW_INN_MIN_CHARS if isnew[k] else INN_MIN_CHARS)}
        if not short: break
        for x in INNS:
            if x["id"] in short: x["page"] = False
    Y.write_all(ROOT, ctx)
    for x in INNS:
        f = os.path.join(ROOT, ihref(x).strip("/"), "index.html")
        if x["page"]: w(ihref(x), render_inn(ctx, x))
        elif os.path.exists(f):
            os.remove(f)
            try: os.rmdir(os.path.dirname(f))
            except OSError: pass
    if CAFES:
        w("/inu-cafe/", render_cafe_hub(ctx))
        for x in CAFES: w(chref(x), render_cafe(ctx, x))
