# [B] SEO：検索の多い「ペット火葬 ◯◯県」（全国 月40,500・霊園12,100）と「夜間 動物病院 ◯◯県」（全国 月22,200）の都道府県ごとのページ。
# キーワードプランナー 2026-11-02（docs/seo-agents.md）で、情報ページのカテゴリの中で検索がとくに多かったため。
# 生成は tools/gen_prefpages.py（/sougi/<県>/、/hospital/night/<県>/）。データは全国のページと同じ（sougi.json・sougi_facilities.json・emergency.json）。
# 守ること：順位・おすすめなし。電話番号なし。病院の料金なし。火葬の料金は公式サイトに書いてある例だけ（全国のページと同じ）。
import json, os
import gen_sougi, gen_hospitals

_D = os.path.dirname(os.path.abspath(__file__))
EMG = json.load(open(os.path.join(_D, "emergency.json"), encoding="utf-8"))

# ── ペットが亡くなったら（火葬・霊園）──
_FAC = [dict(f, prefs=[f["pref"]], url=f["u"]) for f in gen_sougi.F["facilities"]]
_CITIES = {}
for c in gen_sougi.J["cities"]:
    _CITIES.setdefault(c["pref"], []).append(c)

def _has(f, w): return w in f.get("kinds", []) or w in f.get("services", [])

# [B] 2026-11-03：県ごとの料金の幅（公式サイトに書いてある、いちばん小さい区分の料金）と全国の真ん中。数え方は guides_sougi と同じ。
import guides_sougi as _gs
_TYPES = [("kobetsu", "個別火葬（おまかせ）", _gs.SK), ("tachiai", "立ち会い火葬", _gs.ST), ("goudou", "合同火葬", _gs.SG)]
def _price_lines(rs):
    out = []
    for k, lab, nat in _TYPES:
        v = sorted(g[k] for g in (_gs._prices(f.get("price")) for f in rs if not f.get("budget_example_only")) if k in g)
        if len(v) >= 2:
            out.append((lab, len(v), f"{v[0]:,}円〜{v[-1]:,}円", nat["med"]))
    return out

def _sougi_facts(rs):
    n = len(rs)
    pl = [f"{lab}の料金の例（猫や小型犬など小さい区分）：{rng}（全国の真ん中は{med}）" for lab, k, rng, med in _price_lines(rs)]
    return pl  # 「個別火葬：3／5」のような運営側の集計は出さない（2026-11-16 スマホ点検）

def _sougi_extra(e, pf):
    cs = _CITIES.get(pf, [])
    if not cs: return ""
    return (f'<section class="emg-pref" data-pref="{e(pf)}"><h2 style="font-size:1.15em">{e(pf)}の自治体の受け付け（{len(cs)}市区）</h2>'
            '<p class="emg-free" style="margin-top:0">市や区でも、ペットの火葬や引き取りを受け付けていることがあります。料金が安いかわりに、ほかの動物と一緒に火葬してお骨が返らないことが多いので、お骨の扱いを確かめてください。</p>'
            + "".join(gen_sougi._card(e, c) for c in cs) + "</section>")

def _sougi_chiba_cost(e, pf):
    """Compare the same example weights, not providers' smallest advertised tiers."""
    if pf != "千葉県":
        return ""
    # Each price is the tier containing the exact example weight, not a range estimate.
    # 「税込」は明記された市川・動物苑だけ。八千代は料金表の表記のまま。
    rows = (
        ("市川ペット霊園（市川市）", "一任個別／立ち会い個別", (23650, 29150), (31350, 36850),
         "一任はスタッフが収骨。立ち会いは家族が収骨。返骨を選べ、骨つぼ・カバー込み。お迎えは別料金、共同墓地への埋葬は11,000円追加。",
         "https://ichikawa-pet.co.jp/price", "https://ichikawa-pet.co.jp/qa"),
        ("動物苑（柏市）", "一任個別／家族が収骨", (21500, 27000), (25000, 30500),
         "骨つぼ・カバー込み。骨つぼの大きさにより1,000円追加の場合あり。家族葬は家族が収骨します（火葬中の同席とは別）。",
         "https://www.pet594.com/plan/pet-kobetsuso/", "https://www.pet594.com/plan/pet-kazokusou/"),
        ("八千代ペット霊園（八千代市）", "合同・返骨なし／一任個別・後日返骨", (22000, 27500), (25300, 30800),
         "一任個別は出棺まで立ち会え、収骨はスタッフに任せます。お迎え・お骨のお届けは30分以内5,500円の案内。16:30以降の時間外料金は5,500円から。税区分は要確認。",
         "https://ypet.info/price", ""),
    )

    def item(row, weight_i):
        name, plans, a, b, terms, price_url, detail_url = row
        p0, p1 = (a, b)[weight_i]
        plan0, plan1 = plans.split("／", 1)
        return (
            f'<h4>{e(name)}</h4><p>{e(plan0)} <b>{p0:,}円</b> ／ {e(plan1)} <b>{p1:,}円</b></p>'
            f'<p>{e(terms)} '
            f'<a href="{e(price_url)}" aria-label="{e(name)}の料金表を見る">料金表</a>'
            + (f'・<a href="{e(detail_url)}" aria-label="{e(name)}のプラン詳細を見る">プラン詳細</a>' if detail_url else "")
            + "</p>"
        )

    def group(weight_i, weight):
        return (
            f'<details class="pp-fold"{" open" if weight_i == 0 else ""}>'
            f'<summary><b>{weight}kgの犬・猫の料金例を見る</b></summary>'
            + "".join(item(row, weight_i) for row in rows) + "</details>"
        )

    return (
        '<section class="emg-tips" id="chiba-cremation-cost">'
        '<h2 style="font-size:1.15em">千葉県のペット火葬料金：4kg・8kgでくらべる</h2>'
        '<p>同じ体重で、返骨と立ち会い・収骨の違いをくらべます。料金は持ち込み・追加サービスなしでの例です。'
        '市川と動物苑の表示は税込（2026年11月27日確認）。</p>'
        '<h3>4kg・8kgで、お骨を持ち帰れる個別火葬はいくら？</h3>'
        '<p>持ち込みで収骨をスタッフに任せる場合、4kgなら動物苑（柏市）で21,500円、市川ペット霊園で23,650円。'
        '8kgなら順に25,000円、31,350円です。いずれも税込で骨つぼ・カバー込みですが、動物苑では骨つぼの大きさにより追加費用がかかる場合があります。'
        '下の料金例では、持ち帰りと家族による収骨の条件も施設ごとに確認できます。</p>'
        + group(0, 4) + group(1, 8)
        + '<p>頼む前に、火葬料に骨つぼ・カバーが入るか、お迎えや時間外料金を足した総額、いつお骨を受け取れるかを確認してください。</p></section>'
    )


def _sougi_faq(pf, rs, n):
    cs = _CITIES.get(pf, [])
    back = sum(c.get("k") == "back" for c in cs)
    return [
     (f"{pf}でペットの火葬ができるところは？", f"この一覧では、{pf}の民間のペット火葬場・霊園・納骨堂を{n}か所と、{len(cs)}の市区の受け付けを、公式サイトに書いてある内容で載せています。"),
     # 11/14 GSC：県のページに「ペット火葬 無料」「市役所 ペット火葬」「クリーンセンター ペット火葬」の検索。市区の料金とお骨をそのまま答える。
     *([(f"{pf}で無料や安い料金でペットを火葬できる市はありますか？（市役所・クリーンセンター）",
         "この一覧に載せている市区では、" + "。".join(f"{c['city']}は{c['fee'].rstrip('。')}（{c['bone'].split('。')[0].rstrip('。')}）" for c in cs if re.search(r"\d|無料", c.get("fee", "")))
         + "。市区の受け付けは料金が安いかわりに、お骨が返らないことが多いです。住んでいる市区のページで、受け付けの日時と持ちこみ方を確かめてください。")]
       if any(re.search(r"\d|無料", c.get("fee", "")) for c in cs) else []),
     (f"{pf}で家まで来てくれるペット火葬はありますか？", f"公式サイトに「お迎え」や訪問の火葬を書いているところは、この一覧の{pf}では{sum(_has(f, 'お迎え') for f in rs)}か所です。"),
     ("市や区に頼むと、お骨は返ってきますか？", (f"{pf}で載せている{len(cs)}の市区のうち、お骨を返してもらえると案内しているのは{back}か所です。" if cs else "") + "多くの市区では、ほかの動物と一緒に火葬するためお骨は返りません。お骨を手元に残したいときは、民間の個別火葬をえらびます。"),
     *([(f"{pf}のペット火葬の料金は？", "公式サイトに書いてある、猫や小型犬など小さい区分の料金の例では、" + "、".join(f"{lab}が{rng}（{k}か所）" for lab, k, rng, med in _price_lines(rs)) + f"でした。全国の施設で数えた真ん中は、個別火葬（おまかせ）が{_gs.SK['med']}（{_gs.SK['n']}か所）、立ち会い火葬が{_gs.ST['med']}（{_gs.ST['n']}か所）です。体重やお迎えの有無で変わるので、見積もりで確かめてください。")] if _price_lines(rs) else []),
     ("亡くなってから火葬までに、まずすることは？", "体をきれいにして、保冷剤などで体を冷やし、涼しい部屋で安置します。くわしくは全国のページ「ペットが亡くなったら」にまとめました。"),
    ]

SOUGI = dict(slug="sougi", name="ペット葬儀・火葬・霊園", unit="か所", h1="ペットが亡くなったら", items=_FAC, card=gen_sougi._fcard,
  checked=gen_sougi.F.get("checked", gen_sougi.J["checked"]), reviews=True, min=1, css=gen_sougi.CSS,
  free="この一覧は無料の情報です。火葬場・霊園や自治体からお金をもらっていません。おすすめ順や点数順ではありません。料金は公式サイトに書いてある例だけで、体重や内容で変わります。", list_h="民間のペット火葬場・霊園・納骨堂",
  title_word="ペット火葬・ペット霊園", title_tail="個別火葬・立ち会い・お迎え・自治体の受け付け",
  desc_tail="個別火葬・立ち会い火葬・お迎え・霊園・納骨堂のどれをしているか、公式サイトに書いてある料金の例、市区の受け付け（料金・お骨が返るか）を載せています。順位やおすすめはつけていません。",
  lede=lambda pf, n: f"大切な家族が亡くなったとき、{pf}でどこに頼めばいいか。民間のペット火葬場・霊園・納骨堂{n}か所と、市や区の受け付けを、公式サイトの情報をもとにまとめました。お骨を返してもらえるか、家まで来てくれるかも書いています。",
  facts=_sougi_facts, faq=_sougi_faq, extra=_sougi_extra, extra_after=_sougi_chiba_cost, before_title="火葬の種類と、えらぶときに確かめること",
  before=[("合同火葬", "ほかの子と一緒に火葬します。費用はおさえられますが、お骨は返らないことが多いです。"),
          ("個別火葬", "1頭ずつ火葬します。お骨を返してもらえます。スタッフにまかせる形と、家族が立ち会ってお骨を拾う「立ち会い火葬」があります。"),
          ("訪問火葬・お迎え", "火葬炉のある車で家の近くまで来る形や、家まで迎えに来て火葬場へ運ぶ形があります。近所への配慮や駐車の場所を確かめてください。"),
          ("料金の見方", "体重や大きさで料金が変わります。骨つぼ・お迎え・夜間の追加の費用が別になることもあるので、見積もりでたずねてください。"),
          ("市や区に頼むとき", "安い料金で受け付けている市区もありますが、お骨が返らない・立ち会えないことが多いです。受け付けの日時と持ちこみ方を、市区のページで確かめてください。")],
  taxi_h="火葬場や霊園への移動は、ペットタクシーで", taxi_p="車がないとき、家族と一緒に、家の前から火葬場や霊園の前まで移動できます。",
  links=[("ペットが亡くなったら（全国）", "/sougi/"), ("お別れの日の移動", "/guide/farewell/")])

# ── 夜間・救急の動物病院 ──
_NIGHT = gen_hospitals.CONDS[0]
_HOS = [dict(h, prefs=[pf]) for pf, lst in EMG["hospitals"].items() for h in lst]

import re
def _far(h): return bool(re.search(r"（[^）]+[都道府県]）$", h.get("city", "")))
def _night_facts(rs):
    far = sum(_far(h) for h in rs)
    out = [f"県の中にある夜間動物病院・救急の病院：{len(rs) - far}院"]
    if far: out.append(f"県の中に見つからないため、近くの県の病院も載せています：{far}院（所在地の県をカードに書いています）")
    return out

# [B] 2026-11-03「中身の薄いページを充実させる」：県ごとに、うちのデータで数えたことを足す。
# ①受付時間の書き方から数えた「深夜・朝まで」の病院の数 ②その県の緊急の搬送の会社（emergency.json の taxis、名前と公式サイトだけ・電話番号なし）
# ③その県に来てくれるペットタクシー会社の受付時間と夜の割増（display_companies.json の公式の料金表。社名は出さない）
# ④その県のほかの条件の病院（hospitals.json）の数。
_DC = json.load(open(os.path.join(_D, "display_companies.json"), encoding="utf-8"))["companies"]
_HJ = gen_hospitals.HOSP
_HOURS_RE = re.compile(r"(\d+)時(?:(\d+)分)?〜(翌)?(\d+)時(?:(\d+)分)?")
_ALL_DAY = 48 * 60
def _late(h):
    """最初の受付枠の終了を分で返す。翌日の0時30分は24時30分。24時間は専用値。"""
    t = h.get("hours", "")
    if "24時間" in t: return _ALL_DAY
    m = _HOURS_RE.search(t)
    if not m: return None
    h1, m1, nxt, h2, m2 = m.groups()
    start = int(h1) * 60 + int(m1 or 0)
    end = int(h2) * 60 + int(m2 or 0)
    return end + 24 * 60 if (nxt or end < start) and int(h2) < 24 else end

def _hours_counts(rs):
    ls = [_late(h) for h in rs]
    return dict(all=sum(x == _ALL_DAY for x in ls), past0=sum(x is not None and x > 24 * 60 for x in ls),
                till5=sum(x is not None and x >= 29 * 60 for x in ls), unknown=sum(x is None for x in ls))
def _key(pf): return pf if pf == "北海道" else pf[:-1]
def _taxi_cos(pf): return [c for c in _DC if _key(pf) in c.get("areas", [])]
def _emg_cos(pf): return [t for t in EMG["taxis"] if pf in t.get("prefs", [])]
def _night_add(F, base, hour=23):
    """夜の割増（料金表の書き方どおり）。読めないときは None。"""
    n = (F or {}).get("night")
    if not n or n.get("unknown"): return None
    if "flat" in n: return n["flat"]
    if "rate" in n: return int(base * n["rate"])
    if "bands" in n:
        for b in n["bands"]:
            if b[0] <= hour < (b[1] or 24): return b[2]
    return None
def _taxi_night(pf):
    cs = _taxi_cos(pf)
    fs = [c["fare"] for c in cs if c.get("fare") and c["fare"].get("kind", "dist") == "dist" and c["fare"].get("base")]
    day, night = [], []
    for F in fs:
        b = _fare_ride(F, 10); day.append(b)
        a = _night_add(F, b)
        if a is not None: night.append(b + a)
    starts = sorted({(c["fare"].get("night") or {}).get("from") for c in cs if c.get("fare") and (c["fare"].get("night") or {}).get("from")})
    return dict(n=len(cs), h24=sum(c.get("hours") == "0-24" for c in cs), fares=len(fs),
                withnight=sum(1 for c in cs if c.get("fare") and c["fare"].get("night")),
                day=sorted(day), night=sorted(night), starts=starts)
def _fare_ride(F, km):
    a, bk = F["base"]
    for t in F["tiers"]:
        lo = max(t[0], bk + 1); hi = min(km, t[1] if t[1] is not None else 10**9)
        if hi >= lo: a += -(-(hi - lo + 1) // (t[3] if len(t) > 3 else 1)) * t[2]
    if re.search("税抜|税別", F.get("tax") or "") and "税込" not in (F.get("tax") or ""): a = -(-a * 11 // 10)
    return a
def _mid(v): return v[(len(v) - 1) // 2]
def _r100(y): return f"{int(round(y / 100.0)) * 100:,}円"
_OTHER = [("visit", "往診専門（家に来てくれる）の"), ("cat", "猫専門の"), ("exotic", "エキゾチックアニマル専門の"), ("large", "大型犬の設備がある")]
# [B] 2026-11-14 Nori「薄い記事は撲滅させてね。全部濃い記事にして」：検索は「夜間 動物病院 料金」「24時間」「近く」が多い。
# 病院ごとに公式サイトに書いてある項目（night_hospital_facts.json、出どころ・確認日つき）を県のページにも表で出す。書いていない項目は「—」。
_HF = {x["id"]: x for x in json.load(open(os.path.join(_D, "night_hospital_facts.json"), encoding="utf-8"))["items"] if x.get("ok", True) and not x.get("closed")}
def _hf(h, k):
    x = _HF.get(h.get("id"))
    for f in (x or {}).get("facts", []):
        if f["k"] == k: return f
    return None
_FCOLS = [("夜間の料金", ("夜間の料金", "費用の目安")), ("対象の動物", ("対象の動物",)), ("CT・MRI・ICU", ("設備",)), ("お支払い", ("支払い方法",)),
          ("休み", ("休診日",)), ("車・電車", ("駐車場", "最寄り駅"))]
def _night_fact_table(e, pf, rs):
    hs = [h for h in rs if h.get("id") in _HF]
    if not hs: return ""
    def cell(h, ks):
        vs = [f["v"] for f in (_hf(h, k) for k in ks) if f]
        return e("／".join(vs)) if vs else "—"
    rows = "".join(f'<tr><th scope="row">{e(h["name"])}</th>' + "".join(f"<td>{cell(h, ks)}</td>" for _, ks in _FCOLS) + "</tr>" for h in hs)
    fee = sum(1 for h in hs if _hf(h, "夜間の料金") or _hf(h, "費用の目安"))
    card = sum(1 for h in hs if re.search("カード", (_hf(h, "支払い方法") or {}).get("v", "")) and not re.search("使えない|不可|原則現金|現金のみ", _hf(h, "支払い方法")["v"]))
    eq = sum(1 for h in hs if re.search("CT|MRI|ICU|集中治療", (_hf(h, "設備") or {}).get("v", "")))
    dates = sorted({f["checked"] for h in hs for f in _HF[h["id"]]["facts"] if f.get("checked")})
    d = dates[-1] if dates else ""
    jd = f"{int(d[:4])}年{int(d[5:7])}月{int(d[8:10])}日" if len(d) == 10 else d
    srcs = "".join(f'<li><a href="{e(h["url"])}" target="_blank" rel="noopener">{e(h["name"])}の公式サイト</a></li>' for h in hs)
    return (f'<div class="emg-tips" style="margin-top:0"><h4>{e(pf)}の夜間の病院の料金・受け入れをくらべる</h4>'
            f'<p>載せている{len(rs)}院のうち{len(hs)}院について、公式サイトに書いてある夜間の料金・診てもらえる動物・お支払い・休み・行き方をまとめました。'
            f'夜間の料金を書いているのは{fee}院、クレジットカードが使えると書いているのは{card}院'
            + (f'、CT・MRI・ICU（集中治療室）のどれかがあると書いているのは{eq}院です。' if eq else 'です。') +
            '夜間は、診察料のほかに検査・処置・お薬の料金が加わります。金額は税込・税抜が病院ごとに違うので、そのまま写しています。'
            '<a href="/guide/night-vet-fee/">夜間の動物病院の料金の相場と、夜に受診したほうがいい症状</a>もあわせてどうぞ。</p>'
            f'<table><thead><tr><th>病院</th>' + "".join(f"<th>{lab}</th>" for lab, _ in _FCOLS) + f'</tr></thead><tbody>{rows}</tbody></table>'
            f'<p class="emg-tips-note">「—」は分からなかった項目です（「しない」という意味ではありません）。{jd}時点の情報です。料金や受け入れは変わることがあるので、行く前に電話でたずねてください。</p>'
            f'<details><summary>出どころの公式サイト</summary><ul>{srcs}</ul></details></div>')


# [B] 2026-12-21 薄い県のページを濃くする（coordinator 経由の Nori の方針）：病院ごとに、公式サイトの事実のうち
# 受付時間・来院前の連絡・持ち物・行き方・診療の内容をカードで出す（データにある文だけ。出典・確認日は出さない）
_HOW = [("受付時間", "clock"), ("来院前の連絡", "phone"), ("持ち物", "bag"), ("行き方", "pin"), ("診療の内容", "plus")]
_HOW_SVG = {"clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', "phone": '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
            "bag": '<path d="M6 7h12l-1 13H7z"/><path d="M9 7a3 3 0 0 1 6 0"/>', "pin": '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
            "plus": '<path d="M12 5v14M5 12h14"/>'}
_HOW_CSS = ('<style>.nh-list{display:grid;gap:10px;margin:10px 0 0}.nh-c{background:var(--bg,#fff);border:1px solid var(--line,#efe9e3);border-radius:14px;padding:12px 14px}'
            '.nh-c>b{display:block;font-size:15px;margin-bottom:6px}.nh-c dl{display:grid;grid-template-columns:auto 1fr;gap:6px 8px;margin:0;font-size:13.5px;line-height:1.6}'
            '.nh-c dt{display:flex;align-items:flex-start;gap:4px;color:var(--ink-2,#5b5650);white-space:nowrap}.nh-c dt svg{width:16px;height:16px;flex:none;margin-top:3px;fill:none;stroke:var(--o-d,#e2560a);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}'
            '.nh-c dd{margin:0;color:var(--ink,#1c1a18)}</style>')
def _night_how(e, pf, rs):
    cards = []
    for h in rs:
        # 近くの県の病院は出さない（同じ文が何県ものページに出て、1院のページの字数が減るため）
        if _far(h): continue
        rows = [(k, ic, f["v"]) for k, ic in _HOW for f in [_hf(h, k)] if f and f.get("v")]
        if not rows: continue
        cards.append(f'<div class="nh-c"><b>{e(h["name"])}</b><dl>' + "".join(
            f'<dt><svg viewBox="0 0 24 24" aria-hidden="true">{_HOW_SVG[ic]}</svg>{e(k)}</dt><dd>{e(v)}</dd>' for k, ic, v in rows) + '</dl></div>')
    if not cards: return ""
    return (f'{_HOW_CSS}<div class="emg-tips"><h4>{e(pf)}の夜間の病院に行く前に（病院ごと）</h4>'
            f'<div class="nh-list">{"".join(cards)}</div></div>')

# [B] 2026-11-14 薄いページをなくす：県の中に夜間の病院がない県は、県庁所在地からいちばん近い夜間の病院までの直線の距離を出す
import math as _m
_JIS47 = ("北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 "
          "滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県").split()
def _pref_ll():
    src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "index.html"), encoding="utf-8").read()
    m = re.search(r"PREF_LL = (\[\[.*?\]\]);", src)
    return dict(zip(_JIS47, json.loads(m.group(1)))) if m else {}
_PLL = _pref_ll()
_CAP = {"青森県": "青森市", "岩手県": "盛岡市", "秋田県": "秋田市", "山形県": "山形市", "福井県": "福井市", "三重県": "津市", "和歌山県": "和歌山市",
        "鳥取県": "鳥取市", "島根県": "松江市", "佐賀県": "佐賀市", "長崎県": "長崎市"}
def _km(a, b):
    r = _m.radians
    d = _m.sin(r(b[0] - a[0]) / 2) ** 2 + _m.cos(r(a[0])) * _m.cos(r(b[0])) * _m.sin(r(b[1] - a[1]) / 2) ** 2
    return 6371 * 2 * _m.asin(_m.sqrt(d))
def _far_box(e, pf, rs):
    if any("（" not in (h.get("city") or "") for h in rs) or pf not in _PLL: return ""
    hs = sorted([(h, _km(_PLL[pf], h["ll"])) for h in rs if h.get("ll")], key=lambda x: x[1])
    if not hs: return ""
    cap = _CAP.get(pf, "県庁所在地")
    li = "".join(f'<li><b>{e(h["name"])}</b>（{e(h["city"])}）：{e(cap)}から直線で約{round(d / 10) * 10}km。受付 {e(h.get("hours", "公式サイトでご確認ください"))}</li>' for h, d in hs)
    return (f'<div class="emg-tips" style="margin-top:0"><h4>{e(pf)}から行ける夜間・救急の動物病院まで（{e(cap)}から）</h4>'
            f'<p>{e(pf)}の中には、夜に受け付けると公式サイトに書いている動物病院をまだ見つけられていません（2026年11月14日時点）。いちばん近いのは次の病院です。道のりは直線より長く、車で数時間かかることもあります。</p>'
            f'<ul class="pp-facts">{li}</ul><p class="emg-tips-note">距離は県庁所在地と病院の所在地の直線の距離を10km単位でまるめた目安です。夜に具合が悪くなったら、まず、かかりつけの病院の時間外の案内（留守番電話・ホームページ）を確かめ、遠くの病院へ向かうときは出る前に電話してください。</p></div>')

def _night_extra(e, pf):
    from urllib.parse import quote
    rs = [h for h in _HOS if pf in h["prefs"]]
    hc = _hours_counts(rs)
    out = _far_box(e, pf, rs) + _night_fact_table(e, pf, rs) + _night_how(e, pf, rs)
    # ① 受付時間
    out += (f'<div class="emg-tips" style="margin-top:0"><h4>{e(pf)}の病院の受付時間を数えると</h4><ul class="pp-facts">'
            f'<li>24時間受け付けると書いている病院：{hc["all"]}院</li>'
            f'<li>夜中の0時をこえて受け付ける病院（24時間をふくむ）：{hc["past0"]}院</li>'
            f'<li>朝5時以降まで受け付ける病院（24時間をふくむ）：{hc["till5"]}院</li>'
            + (f'<li>受付時間を時刻で書いていない病院：{hc["unknown"]}院</li>' if hc["unknown"] else '') +
            '</ul><p class="emg-tips-note">各病院の公式サイトの受付時間（平日のいちばん主な時間帯）の書き方から数えました。曜日・祝日で変わる病院が多いので、行く前にカードの受付時間と公式サイトを見てください。'
            + ('夜中の2時・3時に開いている病院が少ない県では、0時より前に電話で相談しておくと安心です。' if hc["till5"] == 0 else '') + '</p></div>')
    # ② 搬送の会社
    ec = _emg_cos(pf)
    if ec:
        items = "".join(f'<li><a href="{e(t["url"])}" target="_blank" rel="noopener">{e(t["name"])}</a>：{e(t.get("note", ""))}（{e(t.get("area", ""))}）</li>' for t in ec)
        out += (f'<div class="emg-tips"><h4>{e(pf)}で、夜中の病院への搬送をしている会社（{len(ec)}社）</h4><ul class="pp-facts">{items}</ul>'
                '<p class="emg-tips-note">公式サイトに緊急・夜間の搬送を書いている会社です。当サイトとは別の会社で、提携はしていません。連絡先と受付時間は各社の公式サイトでご確認ください。</p></div>')
    else:
        out += (f'<div class="emg-tips"><h4>{e(pf)}で、夜中の病院への搬送をしている会社</h4><p>{e(pf)}をはっきり対応エリアに書いている緊急の搬送の会社は、まだ見つけられていません。'
                '車がないときは、病院に電話するときに「車がない」ことも伝えて、近くの移動手段を相談してください。見つけしだい足します。</p></div>')
    # ④ ほかの条件
    oth = [(lab, slug, sum(1 for h in _HJ[slug] if pf in h["prefs"])) for slug, lab in _OTHER]
    out += (f'<div class="emg-tips"><h4>{e(pf)}のほかの条件の動物病院</h4><ul class="pp-facts">'
            + "".join(f'<li><a href="/hospital/{slug}/#pref={quote(pf)}">{e(lab)}動物病院</a>：{n}院</li>' if n else f'<li>{e(lab)}動物病院：まだ載せていません</li>' for lab, slug, n in oth)
            + '</ul><p class="emg-tips-note">夜の救急のあとは、かかりつけの病院か、症状に合った病院に引きつぐことが多いです。</p></div>')
    return out

def _fee_answer(pf, rs):
    fs = [(h["name"], (_hf(h, "夜間の料金") or _hf(h, "費用の目安"))["v"]) for h in rs if _hf(h, "夜間の料金") or _hf(h, "費用の目安")]
    if not fs: return "載せている病院の公式サイトには、夜間の料金が見つかりませんでした。夜間は時間外の料金が加わることが多いので、電話のときにたずねてください。"
    return ("公式サイトに書いてある夜間の料金は、" + "。".join(f"{n}：{v}" for n, v in fs[:4]) + "。"
            "診察料のほかに検査・処置・お薬の料金が加わります。変わることがあるので、電話のときにたずねてください。")

def _night_faq(pf, rs, n):
    names = "、".join(h["name"] for h in rs[:3])
    hc = _hours_counts(rs); tx = _taxi_night(pf); ec = _emg_cos(pf)
    return [
     (f"{pf}で夜間に診てもらえる動物病院は？", f"この一覧では、{pf}で夜間・救急に診てもらえる動物病院を{n}院載せています（{names}{'など' if n > 3 else ''}）。受付時間は病院ごとに違うので、各カードでご確認ください。"),
     (f"{pf}に24時間や朝まで診てくれる動物病院はありますか？", f"公式サイトの受付時間の書き方で数えると、{pf}で載せている{n}院のうち、24時間と書いているのは{hc['all']}院、朝5時以降まで受け付けるのは{hc['till5']}院、夜中の0時をこえて受け付けるのは{hc['past0']}院です。曜日で変わる病院が多いので、公式サイトでご確認ください。"),
     (f"{pf}で、夜中に病院まで運んでくれる会社は？", (f"公式サイトに緊急・夜間の搬送を書いている会社が{len(ec)}社あります（" + "、".join(t["name"] for t in ec) + "）。連絡先は各社の公式サイトでご確認ください。") if ec else f"{pf}を対応エリアに書いている緊急の搬送の会社は、まだ見つけられていません。病院に電話するときに、車がないことも相談してください。"),
     ("夜間の病院に行く前にすることは？", "まず電話で、症状・いつからか・動物の種類と体重を伝えて、受け入れてもらえるかを確かめてください。手術中や混雑で受けられないことがあります。"),
     ("夜間の診察の料金は？", _fee_answer(pf, rs)),
     ("夜中に病院まで行く車がないときは？", "緊急の搬送をしている会社に直接連絡できます。くわしくは「緊急のときの連絡先」のページをご覧ください。"),
    ]

NIGHT = dict(slug="hospital/night", name="夜間・救急の動物病院", unit="院", h1=_NIGHT["h1"], items=_HOS,
  card=lambda e, h: gen_hospitals.item_html(e, _NIGHT, h), checked=EMG["checked"], reviews=True, min=1,
  free="この一覧は無料の情報です。病院からお金をもらっていません。おすすめ順や点数順ではありません。料金や受け入れは、それぞれの病院に直接おたずねください。",
  title_word="夜間・救急の動物病院", title_tail="受付時間・所在地つき",
  desc_tail="病院の名前・受付時間・どんな病院か・所在地と公式サイトへのリンク、口コミの星を載せています。順位はつけていません。行く前に必ず電話で受け入れを確かめてください。",
  lede=lambda pf, n: f"夜中に具合が悪くなったとき、{pf}ではどこに行けばいいのか。夜間・救急に診てもらえる動物病院を{n}院、受付時間と一緒にまとめました。行く前に必ず電話で受け入れを確かめてください。",
  facts=_night_facts, faq=_night_faq, extra_after=_night_extra, before_title="夜間の病院にかかるときに",
  before=[(t, d.replace('<a href="/emergency/">', "").replace('<a href="/#form">', "").replace('</a>', "")) for t, d in _NIGHT["tips"]],
  taxi_h="前もって決まっている通院は、ペットタクシーで", taxi_p="再診や退院のお迎えなど、前もって決まっている移動はペットタクシーを予約できます。",
  links=[("緊急のときの連絡先", "/emergency/"), ("条件でさがす動物病院", "/hospital/"), ("動物病院への通院の送迎ガイド", "/guide/hospital/")])

# [B] SEO 11/8：表示は多いのにクリックが少ない（大阪 12表示・0クリック）。県のページの題名と説明文に、
# 答え（朝まで受け付ける病院の数・市の名前）を先に出す。数はすべて公式サイトの受付時間から数える。
def _night_cities(rs):
    # 県の中の病院の市を先に。近くの県の病院は「宮城県仙台市」のように県を付けて出す（県の中にあるように読めないように）
    cs = []
    for h in sorted(rs, key=_far):
        c = re.sub(r"^(.+?市).+区$", r"\1", re.sub(r"（.*?）", "", h["city"]))
        if _far(h):
            fp = re.search(r"（([^）]+)）$", h["city"]).group(1)
            c = c if c.startswith(fp) else fp + c
        if not c.endswith("など") and not c.endswith("県内") and c not in cs: cs.append(c)  # 「高知県内（当番制）」は市の名前ではないので出さない
    return cs
# [B] SEO 11/10：県の中に夜間の病院がない（または少ない）県は、題名で「近くの県の病院」とはっきり書く（青森・鳥取など16県）。
def _night_mid(hc, rs=(), h24=True):
    # [B] SEO 12/17：県のページに「24時間 動物病院」「24時間やってる動物病院」で8〜12位（GSC 11/17〜12/14）。24時間受付の病院がある県は数を先に（公式サイトの受付時間から数える）
    if h24 and hc["all"]: return f"24時間受付{hc['all']}院" + (f"・朝まで受付{hc['till5']}院" if hc["till5"] > hc["all"] else "")
    if hc["till5"]: return f"朝まで受付{hc['till5']}院"
    if hc["past0"]: return f"深夜0時すぎまで受付{hc['past0']}院"
    # [B] SEO 11/11：「受付時間つき」だけだと答えにならない（高知 26表示・0クリック）。いちばん遅い受付の時刻を出す（公式サイトの受付時間から）
    ends = [int(m.group(2) or m.group(3)) for h in rs for m in [re.search(r"〜(翌)?(\d+)時|(\d+)時まで", h.get("hours", ""))] if m]
    return ("深夜0時まで受付" if max(ends) == 24 else f"夜{max(ends)}時まで受付") if ends else "受付時間つき"
def _night_title(pf, rs, n, h24=True):
    hc = _hours_counts(rs); cs = _night_cities(rs); far = sum(_far(h) for h in rs); mid = _night_mid(hc, rs, h24)
    cl = f"（{'・'.join(cs[:3])}）" if cs else ""
    if far == n:
        return f"{pf}から行ける夜間・救急動物病院｜近くの県の{n}院{cl}・{mid}"
    if far:
        return f"{pf}の夜間動物病院・救急動物病院{n - far}院と近くの県の{far}院｜{mid}{cl}"
    return f"{pf}の夜間動物病院・救急動物病院{n}院｜{mid}{cl}"
def _night_desc(pf, rs, n):
    hc = _hours_counts(rs); cs = _night_cities(rs); far = sum(_far(h) for h in rs)
    if far == n:
        head = f"{pf}の中では夜間・救急の動物病院が見つからなかったため、近くの県で夜間・休日に診てもらえる{n}院の受付時間と所在地を載せています"
    elif far:
        head = f"{pf}で夜間・休日に診てもらえる動物病院{n - far}院と、近くの県の{far}院の受付時間と所在地"
    else:
        head = f"{pf}で夜間・休日に診てもらえる動物病院{n}院の受付時間と所在地"
    return (head + (f"（{'・'.join(cs[:4])}など）" if cs else "") + "。"
            + ((f"24時間受付は{hc['all']}院、" if hc["all"] else "") + f"朝5時以降まで受け付けるのは{hc['till5']}院です。" if hc["till5"] else "")
            + "順位をつけずに載せています。行く前に必ず電話で受け入れを確かめてください。")

# [B] 2026-11-15 GSC：県のページに「ペット火葬 無料」「市役所 ペット火葬」で3〜8位に出るのにクリックがない。説明文で、市の受け付けの安い例を先に答える。
def _fee_min(c):
    f = c.get("fee", "")
    if f.startswith("持ち込み無料") or f.startswith("無料"): return 0
    m = re.search(r"(\d[\d,]*)円", f)
    return int(m.group(1).replace(",", "")) if m else None
def _sougi_desc(pf, rs, n):
    cs = [(v, c) for c in _CITIES.get(pf, []) for v in [_fee_min(c)] if v is not None]
    cs.sort(key=lambda x: x[0])
    head = f"{pf}のペット葬儀・火葬・霊園{n}か所と、市の受け付けを公式サイトの情報をもとにまとめた無料の一覧です。"
    if cs:
        ex = "、".join(f"{c['city']}は" + ("無料の受け付けあり" if v == 0 else f"{v:,}円から") for v, c in cs[:3])
        head += f"市の火葬・引き取りは{ex}（お骨が返るかも記載）。"
    return head + "個別火葬・立ち会い・お迎え・納骨堂の有無と公式サイトの料金の例。順位やおすすめはつけていません。"
def _sougi_title(pf, rs, n):
    # 大分市と別府市の自治体の受付を実際に掲載している場合にだけ、検索結果で案内する。
    cities = {c["city"] for c in _CITIES.get(pf, []) if c.get("fee")}
    if pf == "大分県" and {"大分市", "別府市"} <= cities:
        return "大分県のペット葬儀・ペット火葬・霊園｜大分市・別府市の受付と料金｜ペットタクシー予約窓口"
    return f"{pf}のペット葬儀・ペット火葬・ペット霊園｜{n}か所の一覧（個別火葬・立ち会い・お迎え・自治体の受け付け）｜ペットタクシー予約窓口"
SOUGI["pref_overrides"] = {"千葉県": {"section": '<p class="emg-tips-note"><a href="#chiba-cremation-cost">4kg・8kgの料金と立ち会い・返骨を比較する</a></p>'}}
SOUGI["title_fn"] = _sougi_title
SOUGI["desc_fn"] = _sougi_desc
NIGHT["title_fn"] = _night_title
NIGHT["desc_fn"] = _night_desc
# Nori 2026-11-26: the current Shizuoka night listing stays as published while paused.
NIGHT["pref_overrides"] = {
    "静岡県": {
        "title": _night_title("静岡県", [h for h in _HOS if "静岡県" in h.get("prefs", [])],
                              len([h for h in _HOS if "静岡県" in h.get("prefs", [])]), h24=False).replace(
                                  "夜間動物病院・救急動物病院", "夜間・救急動物病院"),
        "facts_fn": lambda rs: [v.replace("夜間動物病院・救急の病院", "夜間・救急の病院") for v in _night_facts(rs)],
        "crumb_h1": "夜間・救急の動物病院",
    },
}
SOUGI["table"] = [("個別火葬", lambda f: "○" if _has(f, "個別火葬") else ""), ("立ち会い", lambda f: "○" if _has(f, "立ち会い火葬") else ""), ("お迎え", lambda f: "○" if _has(f, "お迎え") or _has(f, "訪問火葬") else ""), ("霊園", lambda f: "○" if _has(f, "霊園") else ""), ("納骨堂", lambda f: "○" if _has(f, "納骨堂") else ""), ("料金の例", lambda f: "○" if f.get("price") else "")]
NIGHT["table"] = [("受付時間", lambda h: h.get("hours", "")), ("所在地", lambda h: h.get("city", ""))]
import facility_cards as _FC
SOUGI["fac_chips"] = lambda e, pf: _FC.chips(e, _FC.SOUGI_CHIPS, pf)
SOUGI["fac_biz"] = lambda e: _FC.biz(e, "ペット葬儀・火葬・霊園")
