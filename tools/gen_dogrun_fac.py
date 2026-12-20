# [B] SEO：ドッグランを施設1つずつのページにする（/dogrun/<県>/<id>/）。試しの30施設。型は docs/facility-page.md。
# 戦略担当 2026-11-09（Nori「倍のスピードで」）：火葬30の結果を待たずにドッグランも30。確かめた項目5つ以上は下げない。
# 書くのは tools/dogrun.json の値（公式ページの情報）と、そこから数えたことだけ。書いていない項目は行ごと出さない。
# 電話番号・順位・おすすめは書かない。各ページに「このドッグランまでのペットタクシー」（facility_taxi。高速道路のSA・PAは外からは入れないので付けない）。
import json, os, re
import gen_dogrun as G
import geodata  # 構造化データに座標（tools/geo.json、国土地理院で取得）を足す

PSLUG = G.PSLUG
CHECKED = G.CHECKED
MAX = 30


# [B] 11/14 Nori「内容が薄いページを全面的に強化」：施設ページだけに出す項目（一覧には出さない）。公式ページの文だけ。
MORE = [("apply", "申し込みのしかた"), ("rules", "利用のきまり"), ("equip", "設備"), ("around", "まわりの施設・注意")]


def facts(d):
    return [(lab, d[k]) for k, lab in G.FIELDS + MORE if d.get(k)]


def base(d):  # ページを選ぶ数え方は前のまま（選ばれる30施設が入れかわらないように）
    return [k for k, _ in G.FIELDS if d.get(k)]


def ck(d): return d.get("checked") or CHECKED


def pick():
    cand = {}
    for d in G.RUNS:
        if len(base(d)) >= 5 and d.get("addr"):  # 確かめた項目5つ以上・所在地あり（docs/facility-page.md）
            cand.setdefault(d["pref"], []).append(d)
    for v in cand.values(): v.sort(key=lambda d: -len(base(d)))
    order = sorted(cand, key=lambda p: -len(G.BY[p]))
    out, i = [], 0
    while len(out) < MAX and any(cand.values()):
        p = order[i % len(order)]
        if cand[p]: out.append(cand[p].pop(0))
        i += 1
    return out


# 11/14 時点の30施設を固定（データを足しても入れかわらないように）。広げるときはここに足す。
FIXED = ['D001', 'D190', 'D032', 'D166', 'D169', 'D017', 'D153', 'D152', 'D186', 'D065', 'D150', 'D096', 'D145', 'D036', 'D041', 'D044', 'D046', 'D089', 'D093', 'D038', 'D060', 'D092', 'D002', 'D022', 'D178', 'D078', 'D174', 'D026', 'D099', 'D095', 'D068', 'D075', 'D216', 'D155', 'D157', 'D159', 'D009', 'D160', 'D221', 'D200', 'D165', 'D176', 'D177', 'D199', 'D173', 'D187', 'D191', 'D209', 'D015', 'D031', 'D076', 'D224', 'D226', 'D230', 'D235', 'D238', 'D239', 'D144', 'D055', 'D077', 'D207', 'D156', 'D196', 'D240', 'D264', 'D286', 'D288', 'D294', 'D024', 'D088', 'D064', 'D268', 'D284', 'D308', 'D306', 'D010', 'D248', 'D307', 'D287', 'D272', 'D335', 'D208', 'D142', 'D182', 'D220', 'D005', 'D006', 'D007', 'D008', 'D011', 'D189', 'D211', 'D004', 'D212', 'D184', 'D061', 'D215', 'D154', 'D158', 'D167', 'D201', 'D219', 'D214', 'D309', 'D324', 'D014', 'D025', 'D059', 'D418', 'D063', 'D072', 'D071', 'D020', 'D074', 'D039', 'D054', 'D424', 'D302', 'D443', 'D435', 'D299', 'D439', 'D210', 'D202', 'D453', 'D455', 'D456', 'D457', 'D458', 'D459', 'D460', 'D461', 'D463', 'D464', 'D465', 'D468', 'D470', 'D476', 'D478', 'D479', 'D480', 'D481', 'D484', 'D485', 'D486', 'D487', 'D488', 'D489', 'D423', 'D490', 'D491', 'D492', 'D493', 'D494', 'D495', 'D496', 'D497', 'D498', 'D353', 'D499', 'D500', 'D501', 'D502', 'D503', 'D504', 'D505', 'D506', 'D507', 'D508', 'D509', 'D510', 'D511', 'D512', 'D513', 'D514', 'D515', 'D516', 'D517', 'D518']
# 12/5 そのページだけの字数が900字に足りず、まだページにしないラン（公式ページの項目を足して900字を超えたら FIXED に移す。新しい薄いページは作らない）
THIN_WAIT = ['D232', 'D183', 'D194', 'D168', 'D195', 'D243', 'D192', 'D206', 'D198', 'D027', 'D188', 'D090', 'D259', 'D163', 'D147', 'D151', 'D197', 'D003', 'D012', 'D019', 'D171', 'D213', 'D164', 'D217', 'D143', 'D162', 'D237', 'D081', 'D348', 'D266', 'D253', 'D058', 'D084', 'D056', 'D256', 'D345', 'D343', 'D325', 'D305', 'D304', 'D322', 'D312', 'D341', 'D415', 'D414', 'D413', 'D405', 'D356', 'D375', 'D370', 'D419', 'D394', 'D401', 'D420', 'D427', 'D431', 'D430', 'D421', 'D358', 'D360', 'D422', 'D425', 'D445', 'D433', 'D440', 'D437', 'D432', 'D434', 'D448']
_BYID = {d["id"]: d for d in G.RUNS}
PAGES = [_BYID[i] for i in FIXED if i in _BYID]
IDS = {d["id"] for d in PAGES}


def href(d): return f"/{G.SLUG}/{PSLUG[d['pref']]}/{d['id'].lower()}/"


def _iso(ck):
    import re
    m = re.match(r"(\d{4})年(\d{1,2})月(\d{1,2})日", ck)
    return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}" if m else ""


def _addr(d):
    a = d.get("addr", "")
    return a if a.startswith(d["pref"]) else d["pref"] + a


# [B] 2026-12-06 同じ県の施設ページが4つ以上あると、くらべる表（県の最初の10か所）が全部の施設ページと県のページに
# 同じ行で出て、thin_gate のひな形（5ページ以上）になり、そのページの名前・料金などまで数えられなくなっていた
# （北海道 D264 は1ページ足すと 895→700 字）。4つ以上の県だけ、表をそのページの近い順に選び、ほかの施設ページの表に
# 出るのは1か所につき2ページまでにする（実行のたびに同じ結果）。3つ以下の県は前のまま。
CMP_MAX, CMP_LOAD = 4, 2


def _km(a, b):
    import math
    if not a or not b: return 1e9
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742 * math.asin(min(1, math.sqrt(h)))


def _cmp_rows():
    ll = {d["id"]: geodata.facility_ll("dogrun.json", d)[0] for p in G.BY for d in G.BY[p]}
    bypref = {}
    for d in PAGES: bypref.setdefault(d["pref"], []).append(d)
    out = {}
    for pf, pgs in bypref.items():
        if len(pgs) < 4: continue
        load = {}
        for d in sorted(pgs, key=lambda x: x["id"]):
            cand = sorted((x for x in G.BY[pf] if x["id"] != d["id"]), key=lambda x: (round(_km(ll[d["id"]], ll[x["id"]]), 1), x["id"]))
            pick = []
            for x in cand:
                if load.get(x["id"], 0) >= CMP_LOAD: continue
                pick.append(x); load[x["id"]] = load.get(x["id"], 0) + 1
                if len(pick) >= CMP_MAX: break
            if len(pick) < 2:  # 近い施設がほかの表で使い切られたときは、出ている数の少ない順に2つまで足す
                for x in sorted((x for x in cand if x not in pick), key=lambda x: (load.get(x["id"], 0), cand.index(x)))[:2 - len(pick)]:
                    pick.append(x); load[x["id"]] = load.get(x["id"], 0) + 1
            out[d["id"]] = [d] + pick
    return out


CMP_ROWS = None


def _cmp(e, d):
    global CMP_ROWS
    if CMP_ROWS is None: CMP_ROWS = _cmp_rows()
    same = CMP_ROWS.get(d["id"]) or G.BY[d["pref"]][:10]
    if len(same) < 3: return ""
    body = ""
    for x in same:
        nm = e(x["name"])
        if x["id"] == d["id"]: nm = f"<b>{nm}</b>"
        elif x["id"] in IDS: nm = f'<a href="{href(x)}">{nm}</a>'
        reg = {"登録なしで使える": "いらない", "登録がいる": "いる"}.get(G.reg_tag(x), "")
        body += (f"<tr><td>{nm}</td><td>{e(x.get('city', ''))}</td><td>{e(G.KLAB[G.kind(x)])}</td><td>{e(G.fee_tag(x) or '')}</td>"
                 f"<td>{e(reg)}</td><td>{'○' if G.is_small(x) else ''}</td><td>{'○' if x.get('parking') else ''}</td></tr>")
    return (f'<div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">{e(d["pref"])}のほかのドッグランとくらべる</h2><div class="tbl"><table class="pp-tbl cmp"><thead><tr>'
            '<th>名前</th><th>市区町村</th><th>種類</th><th>料金</th><th>利用登録</th><th>小型犬エリア</th><th>駐車場の記載</th></tr></thead>'
            f'<tbody>{body}</tbody></table></div><p class="emg-tips-note">公式ページの情報をもとに作った表です。空欄は「ない」ではなく、書いていない・分からないという意味です。並びは順位ではありません。</p></div>')




# [B] 2026-12-03 内部リンク：施設ページへのリンクが県のページ発だけの施設が多かったので、
# 施設ページどうしで最大4つリンクする。同じ地方にほかの施設ページが2つ以上あれば同じ地方から、
# 2つ未満なら近い地方に合流する（今のデータでは四国と九州が近畿に合流）。順位ではなく、
# リンクの少ないページから順に機械的に選ぶ（実行のたびに同じ結果）。薄いページ（tools/thin_auto.json）は選ばない・載せない。
REGION = {"北海道":"北海道","青森県":"東北","岩手県":"東北","宮城県":"東北","秋田県":"東北","山形県":"東北","福島県":"東北",
          "茨城県":"関東","栃木県":"関東","群馬県":"関東","埼玉県":"関東","千葉県":"関東","東京都":"関東","神奈川県":"関東",
          "新潟県":"中部","富山県":"中部","石川県":"中部","福井県":"中部","山梨県":"中部","長野県":"中部","岐阜県":"中部","静岡県":"中部","愛知県":"中部",
          "三重県":"近畿","滋賀県":"近畿","京都府":"近畿","大阪府":"近畿","兵庫県":"近畿","奈良県":"近畿","和歌山県":"近畿",
          "鳥取県":"中国","島根県":"中国","岡山県":"中国","広島県":"中国","山口県":"中国",
          "徳島県":"四国","香川県":"四国","愛媛県":"四国","高知県":"四国",
          "福岡県":"九州","佐賀県":"九州","長崎県":"九州","熊本県":"九州","大分県":"九州","宮崎県":"九州","鹿児島県":"九州","沖縄県":"九州"}
RADJ = {"北海道":["東北"],"東北":["関東","中部","北海道"],"関東":["中部","東北","近畿"],"中部":["近畿","関東","中国","東北"],
        "近畿":["中国","四国","中部","関東"],"中国":["近畿","九州","四国","中部"],"四国":["近畿","中国","九州"],"九州":["中国","四国","近畿"]}


# 薄さの境目にあるページはリンク文言の追加で薄い判定と往復するので、固定で外す（s857664 と同じ手）
MORE_SKIP = {"/dogrun/chiba/d178/", "/dogrun/kanagawa/d078/", "/dogrun/kanagawa/d015/", "/dogrun/hokkaido/d064/"}


def _more_links():
    try:
        thin = set(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "thin_auto.json"), encoding="utf-8")).get("pages", {}))
    except Exception:
        thin = set()
    thin |= MORE_SKIP
    live = [d for d in PAGES if href(d) not in thin]
    byreg = {}
    for d in live:
        byreg.setdefault(REGION.get(d["pref"], ""), []).append(d)
    # 同じ地方のほかのページが2つ未満（その地方のページが3つ未満）なら、3つ以上ある近い地方に合流する
    moved = True
    while moved:
        moved = False
        for r in sorted(byreg):
            if len(byreg[r]) < 3:
                tgt = next((a for a in RADJ.get(r, []) if a in byreg and len(byreg[a]) >= 3), None)
                if tgt:
                    byreg[tgt] = sorted(byreg[tgt] + byreg.pop(r), key=lambda x: x["id"])
                    moved = True
    pool = {}
    for grp in byreg.values():
        for d in grp:
            pool[d["id"]] = [x for x in grp if x["id"] != d["id"]]
    load = {d["id"]: 0 for d in live}
    out = {}
    for d in sorted(live, key=lambda x: x["id"]):
        mine = sorted(pool[d["id"]], key=lambda x: (load[x["id"]], x["id"]))
        pick = mine[:4]
        for x in pick:
            load[x["id"]] += 1
        if pick:
            out[d["id"]] = sorted(pick, key=lambda x: x["id"])
    return out


M_LINKS = _more_links()


def _more(e, d):
    L = M_LINKS.get(d["id"])
    if not L: return ""
    return (f'<div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">ほかのドッグランの掲載ページ</h2><ul class="other">'
            + "".join(f'<li><a href="{href(x)}">{e(x["name"])}</a></li>' for x in L) + '</ul></div>')


def _faq(d):
    nm, q = d["name"], []
    if d.get("fee"): q.append((f"{nm}の料金はいくらですか？", f"{nm}の料金は、公式ページによると「{d['fee']}」です（{ck(d)}に確認）。"))
    if d.get("reg"): q.append((f"{nm}は利用登録がいりますか？", f"{nm}の利用登録は、公式ページによると「{d['reg']}」です。"))
    if d.get("hours"): q.append((f"{nm}は何時から使えますか？", f"{nm}の利用時間は、公式ページによると「{d['hours']}」です" + (f"。休みは「{d['closed']}」です。" if d.get("closed") else "。")))
    if d.get("size"): q.append((f"{nm}に小型犬のエリアはありますか？", f"{nm}のエリアは、公式ページによると「{d['size']}」です。"))
    if d.get("parking"): q.append((f"{nm}に駐車場はありますか？", f"公式ページによると「{d['parking']}」です。"))
    if d.get("need"): q.append((f"{nm}に持っていくものは？", f"公式ページによると「{d['need']}」です。"))
    # [B] 12/4：検索で多い「◯◯ ドッグラン 休み・何頭・行き方」にも公式ページの値で答える（値のある項目だけ）
    if d.get("closed") and not d.get("hours"): q.append((f"{nm}の休みはいつですか？", f"{nm}の休みは、公式ページによると「{d['closed']}」です。"))
    if d.get("season"): q.append((f"{nm}はいつ開いていますか？", f"{nm}の開いている期間は、公式ページによると「{d['season']}」です。"))
    if d.get("limit"): q.append((f"{nm}には何頭まで連れて入れますか？", f"{nm}に連れて入れる頭数は、公式ページによると「{d['limit']}」です。"))
    if d.get("ng"): q.append((f"{nm}に入れない犬は？", f"{nm}について、公式ページには「{d['ng']}」と書いてあります。"))
    if d.get("access"): q.append((f"{nm}への行き方は？", f"{nm}へは、公式ページによると「{d['access']}」です。"))
    if d.get("apply"): q.append((f"{nm}の申し込みのしかたは？", f"{nm}の申し込みは、公式ページによると「{d['apply']}」です。"))
    if d.get("equip"): q.append((f"{nm}にはどんな設備がありますか？", f"{nm}の設備は、公式ページによると「{d['equip']}」です。"))
    if d.get("rules"): q.append((f"{nm}の利用のきまりは？", f"{nm}の利用のきまりは、公式ページによると「{d['rules']}」です。"))
    return q[:12]


def render(ctx, d):
    e, SITE = ctx["e"], ctx["SITE"]
    pf, slug, url, nm = d["pref"], PSLUG[d["pref"]], SITE + href(d), d["name"]
    k = G.kind(d)
    kname = {"公営": "公営のドッグラン", "民間": "お店・施設のドッグラン", "高速道路": "高速道路のSA・PAのドッグラン"}[k]
    # [B] 2026-12-17 Nori「SEOつよくして」：題名は「{名前}（{市区}）｜利用時間・料金・登録」。名前がドッグランで終わらないときは「のドッグラン」を足す。
    # [B] 2026-12-20 GSC（12/9〜15 と 12/16〜19）：12/16 に「料金」を後ろへ回し「行き方」を外したあと、
    # 「◯◯ ドッグラン 料金」の検索で順位・表示が下がった（グラン・ドッグランド 1日37回→6回）。12/16 より前と同じ
    # 「料金・利用時間・登録・行き方」の順に戻し、公式ページの値が短く言い切れるときは言葉の代わりに値を出す。
    tparts = [w for w, f in (("料金", "fee"), ("利用時間", "hours"), ("登録", "reg"), ("行き方", "access"), ("駐車場", "parking")) if d.get(f)]  # 駐車場：2026-12-20「代々木公園ドッグラン 駐車場」（最後に足し、60字をこえたら先に落ちる）
    _nm_t = nm if "ドッグラン" in nm else f"{nm}のドッグラン"
    _city = f"（{d['city']}）" if d.get("city") else ""
    _fee = (d.get("fee") or "").split("。")[0]
    _seg = re.split(r"[、，／]", _fee)[0]
    if _fee.startswith("無料"): _fv = "無料"
    elif _fee.startswith("利用は無料"): _fv = "利用無料"
    elif len(_seg) <= 12 and re.search(r"\d[\d,]*円", _seg) and not re.search(r"約|から|〜|まで|ごと$", _seg): _fv = _seg
    else: _fv = "料金"
    _h = re.split(r"[。（(]", d.get("hours") or "")[0].strip()
    _tm = r"\d{1,2}(?::\d\d|時(?:\d+分|半)?)"
    _hv = _h if re.fullmatch(rf"{_tm}〜(?:{_tm}|日没)|24時間|日の出から日没まで", _h) else "利用時間"
    _vals = [{"料金": _fv, "利用時間": _hv}.get(w, w) for w in tparts]
    while len(_vals) > 1 and len(f"{_nm_t}{_city}｜{'・'.join(_vals)}") > 60: _vals.pop()
    title = f"{_nm_t}{_city}｜{'・'.join(_vals) or '利用のきまり'}"
    lead1 = f"{nm}は、{pf}{d.get('city', '')}にある{kname}です（{ck(d)}時点の公式ページの情報）。"
    # [B] 2026-12-20 GSC：施設名・「◯◯ 料金」で5〜10位なのに押されない（DOG PAL 表示254・1クリック）。
    # 最初の節は検索で知りたい答え（料金→利用時間→登録→エリア）を先に、どんなドッグランか（時点）は最後に。
    pts = []
    if d.get("fee"): pts.append(f"{nm}の料金は「{d['fee']}」です。")
    if d.get("hours"): pts.append(f"{nm}の利用時間は「{d['hours']}」です。")
    if d.get("reg"): pts.append(f"{nm}の利用登録は「{d['reg']}」です。")
    if d.get("size"): pts.append(f"{nm}のエリアは「{d['size']}」です。")
    pts = pts[:4] + [lead1]
    _pts_h = "・".join(w for w, f in (("料金", "fee"), ("利用時間", "hours"), ("登録", "reg")) if d.get(f))
    _pts_h = f"{nm}の{_pts_h}" if _pts_h else "要点"
    srcs = [d["url"]] + [u for u in d.get("src", []) if u != d["url"]]
    src_html = "、".join(f'<a href="{e(u)}" target="_blank" rel="noopener">公式ページ{"" if i == 0 else i + 1}</a>' for i, u in enumerate(srcs)) + f"（{e(ck(d))}に確認）"
    rows = "".join(f'<tr><th scope="row">{e(lab)}</th><td>{e(v)}</td></tr>' for lab, v in facts(d))
    _ll, _prec = geodata.facility_ll("dogrun.json", d)
    _geo = {"@type": "GeoCoordinates", "latitude": _ll[0], "longitude": _ll[1]} if _ll and _prec == "f" else None
    pt = "Park" if k == "公営" else "Place"
    ld = '<script type="application/ld+json">\n' + json.dumps([
      {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "ペットタクシー予約窓口", "item": SITE + "/"},
        {"@type": "ListItem", "position": 2, "name": "全国のドッグラン", "item": f"{SITE}/{G.SLUG}/"},
        {"@type": "ListItem", "position": 3, "name": f"{pf}のドッグラン", "item": f"{SITE}/{G.SLUG}/{slug}/"},
        {"@type": "ListItem", "position": 4, "name": nm, "item": url}]},
      {"@context": "https://schema.org", "@type": pt, "additionalType": "ドッグラン", "name": nm, "url": d["url"],
       "address": {"@type": "PostalAddress", "addressRegion": pf, "streetAddress": d.get("addr", ""), "addressCountry": "JP"},
       **({"geo": _geo} if _geo else {})},
      {"@context": "https://schema.org", "@type": "WebPage", "name": nm, "url": url, "dateModified": _iso(ck(d)), "isBasedOn": d["url"]}]
      # [B] 12/3：表示している「よくある質問」を FAQPage にも（火葬・ホテルの施設ページと同じ）
      + ([{"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
          {"@type": "Question", "name": a, "acceptedAnswer": {"@type": "Answer", "text": b}} for a, b in _faq(d)]}] if _faq(d) else []),
      ensure_ascii=False, indent=1) + "\n</script>"
    taxi = ""
    if k != "高速道路":
        taxi = (f'<p style="margin:10px 0"><a class="btn" data-taxi-fac="1" data-taxi-cta="dogrun-fac" href="/?pref={e(pf)}&amp;to={e(_addr(d))}#form" '
                f'onclick="if(window.gtag)gtag(\'event\',\'facility_taxi\',{{cat:\'dogrun\',id:\'{e(d["id"])}\',pref:\'{e(pf)}\'}})">このドッグランまでのペットタクシーの料金をくらべる →</a></p>'
                '<p class="emg-tips-note">大型犬や何頭もいっしょのときに。料金は各社の公式サイトの料金表をもとに計算した概算で、確定料金ではありません。</p>')
    # 高速道路のSA・PAは外から入れないのでボタンは付けず、県のペットタクシーの料金くらべへのリンクだけ（tests/info-light.test.cjs）
    area_li = "" if taxi else (f'<li><a href="{"/" + slug if slug in ("tokyo", "kanagawa", "saitama", "chiba") else "/area/" + slug}/#form" data-taxi-cta="dogrun-link">{e(pf)}のペットタクシーの料金をくらべる</a></li>')
    faq_html = "".join(f"<dt>{e(a)}</dt><dd>{e(b)}</dd>" for a, b in _faq(d))
    css = ("<style>.emg .tbl{overflow-x:auto;max-width:100%}.pp-tbl th,.pp-tbl td{font-size:13px;padding:5px 6px;text-align:left;vertical-align:top}"
           ".pp-tbl.cmp td,.pp-tbl.cmp th{white-space:nowrap}.pp-tbl.cmp td:first-child{white-space:normal;min-width:9em}.fac-pts{margin:6px 0 4px;padding-left:1.2em}.fac-pts li{margin:3px 0}</style>")
    # 説明文は検索で知りたいこと（料金→利用時間→登録→駐車場）を公式ページの値で先に（2026-12-17、12/20 料金を先頭・前置きを短く）
    _head = f"{nm}（{pf}{d.get('city', '')}）"
    _end = f"{ck(d)}時点の公式ページの情報。"
    _facts = [f"{lb}：{d[k_].split('。')[0]}" for lb, k_ in (("料金", "fee"), ("利用時間", "hours"), ("利用登録", "reg"), ("駐車場", "parking")) if d.get(k_)]
    while _facts and len(_head + "。" + "。".join(_facts) + "。" + _end) > 160: _facts.pop()
    if _facts: _dsc = _head + "。" + "。".join(_facts) + "。" + _end
    else: _dsc = lead1.replace(f"（{ck(d)}時点の公式ページの情報）", f"（{ck(d)}時点）") + "利用時間・料金・利用登録・エリアの大きさなどをまとめています。"
    return ctx["head"](title, _dsc, url, ld) + css + f"""
<main>
<section class="area-hero">
  <div class="wrap">
    <nav class="crumb" aria-label="パンくずリスト"><a href="/">ペットタクシー予約窓口</a> › <a href="/{G.SLUG}/">全国のドッグラン</a> › <a href="/{G.SLUG}/{slug}/">{e(pf)}</a> › {e(nm)}</nav>
    <h1>{e(nm)}</h1>
  </div>
</section>
<section style="padding-top:8px">
  <div class="wrap">
    <div class="emg">
      <div class="emg-tips" style="margin-top:0"><h2 style="font-size:1.05em;margin:0 0 4px">{e(_pts_h)}</h2><ul class="fac-pts">{"".join(f"<li>{e(x)}</li>" for x in pts)}</ul></div>
      <div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">基本の情報</h2><div class="tbl"><table class="pp-tbl"><thead><tr><th>項目</th><th>内容</th></tr></thead><tbody>{rows}</tbody></table></div>
      <p class="emg-tips-note">出どころ：{src_html}。書いていない項目は載せていません。変わることがあるので、出かける前に必ず公式ページでご確認ください。</p></div>
      {taxi}
      {_cmp(e, d)}
      {_more(e, d)}
      {f'<div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">よくある質問</h2><dl>{faq_html}</dl></div>' if faq_html else ''}
      <div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">関連するページ</h2><ul class="other"><li><a href="/{G.SLUG}/{slug}/">{e(pf)}のドッグラン</a></li><li><a href="/{G.SLUG}/">全国のドッグラン</a></li><li><a href="/guide/large-dog/">大型犬の移動ガイド</a></li><li><a href="/hospital/night/{slug}/">{e(pf)}の夜間・救急の動物病院</a></li>{area_li}</ul></div>
      <p class="emg-free">当サイトは{e(nm)}とは別の運営で、お金をもらっていません。おすすめや順位ではありません。</p>
      <p class="emg-note">掲載の内容の誤りや、掲載をやめたいご希望は、<a href="/contact/">お問い合わせ</a>からお知らせください。</p>
    </div>
  </div>
</section>
<section style="padding-top:0">
  <div class="wrap">
    <div class="sh"><h2>{"ドッグランへの移動は、ペットタクシーで" if k != "高速道路" else "ドッグランや動物病院への移動は、ペットタクシーで"}</h2><p>車がないとき、大型犬や何頭もいっしょのときに。当日の依頼もできます。</p></div>
  </div>
</section>
</main>
""" + ctx["foot_noband"]()


def urls(SITE): return [SITE + href(d) for d in PAGES]


def write_all(ROOT, ctx):
    for d in PAGES:
        p = os.path.join(ROOT, href(d).strip("/"))
        os.makedirs(p, exist_ok=True)
        open(os.path.join(p, "index.html"), "w", encoding="utf-8").write(render(ctx, d))
