# [B] SEO：ペット火葬場・霊園を施設1つずつのページにする（/sougi/<県>/<id>/）。試しの30施設。
# 戦略担当 2026-11-08「月間100万PVを最短で」の打ち手1（公式サイトに書いてある施設を施設ページに）。品質の関門：
#  確かめた項目が3つ以上（市区町村・できること・料金の例）・出どころ（公式サイト）と確認日を書く・週200ページまで・4週後の登録率6割を見てから広げる。
# 書くのは tools/sougi_facilities.json の値（公式サイトに書いてある名前・市区町村・できること・料金の例）と、そこから数えたことだけ。
# 電話番号・番地・順位・おすすめは書かない。書いていないこと＝「しない」ではなく「公式サイトに書いていない」。言い方はやさしく。
# 各ページに「ここまでのペットタクシー」（facility.js の facility_taxi）・問い合わせ文（copy_inquiry）・口コミの星（reviews.js）。
import json, os, re
import gen_dogrun, gen_sougi
import facility_cards as FC
import faccard as _FCARD
import guides_sougi as GS

PSLUG = gen_dogrun.PSLUG
F = gen_sougi.F["facilities"]
CHECKED = gen_sougi.F["checked"]

MAX = 30  # 試しの数（4週後の登録率を見てから広げる）。12/1 に170施設を足した（下の FIXED）
SVC = [("合同火葬", "合同火葬", "ほかの子と一緒に火葬。お骨は返らないことが多い"),
       ("個別火葬", "個別火葬", "1体ずつ火葬して、お骨を返してもらえる"),
       ("立ち会い火葬", "立ち会い火葬", "家族が火葬に立ち会い、お骨を拾える"),
       ("お迎え", "お迎え", "家まで迎えに来てくれる"),
       ("訪問火葬", "訪問火葬", "火葬の車で家の近くまで来て火葬する"),
       ("霊園", "霊園", "お墓・埋葬の場所がある"),
       ("納骨堂", "納骨堂", "建物の中にお骨を納める場所がある"),
       ("納骨", "納骨", "お骨を納める・合同の供養ができる")]
TYP = [("kobetsu", "個別火葬（おまかせ）", GS.SK), ("tachiai", "立ち会い火葬", GS.ST), ("goudou", "合同火葬", GS.SG)]


def _has(f, w): return w in f.get("kinds", []) or w in f.get("services", [])


def checked(f): return f.get("checked", CHECKED)


def facts(f):
    """事実の表（項目・内容）。公式サイトの情報だけ。書いていない項目は行ごと出さない。docs/facility-page.md の型。"""
    out = [("所在地", f"{f['pref']}{f['city']}")] if f.get("city") else []
    for k, lab, note in SVC:
        if _has(f, k): out.append((lab, f"あり（{note}）"))
    if f.get("price"): out.append(("料金の例", f["price"]))
    # [B] 11/14 Nori「めちゃめちゃ濃くして」：施設ページだけに出す、公式サイトに書いてある項目（{"k","v"}）
    out += [(x["k"], x["v"]) for x in f.get("more", [])]
    return out


def _n_items(f): return len(facts(f))


def pick():
    """料金の例があり、確かめた項目が多い施設を、県が偏らないように順に選ぶ。県のページがある県だけ。"""
    import gen_prefcats, gen_prefpages
    rows = gen_prefpages.by_pref(gen_prefcats.SOUGI)
    cand = {}
    for f in F:
        if f["pref"] in rows and f.get("price") and GS._prices(f["price"]) and _n_items(f) >= 5:  # 確かめた項目5つ以上（docs/facility-page.md）
            cand.setdefault(f["pref"], []).append(f)
    for v in cand.values(): v.sort(key=lambda f: -_n_items(f))
    order = sorted(cand, key=lambda p: -len(rows[p]))
    out, i = [], 0
    while len(out) < MAX and any(cand.values()):
        p = order[i % len(order)]
        if cand[p]: out.append(cand[p].pop(0))
        i += 1
    return out


# 11/14 時点の30施設を固定（項目を足しても入れかわらないように）。広げるときはここに足す。
FIXED = ['Scd0216', 'S1a0483', 'S220475', 'Sfd6400', 'S606eea', 'S48f666', 'S5299d7', 'Se1d99a', 'Se1bf8d', 'S523e5a', 'Sdcb9a8', 'S33db8a', 'S50a5de', 'S136c61', 'S57a0db', 'S0b9ae7', 'S7edcb4', 'S56057f', 'Sdbddec', 'S78a99f', 'Sa4611d', 'Sd0edb1', 'S70883b', 'See9362', 'Sf408b4', 'S495b9e', 'Saf555c', 'S11b65d', 'Sc158a2', 'S61877c']
# [B] 12/1 Nori「SEOの強化をがんばって」：試しの30施設は2週で22施設が検索に出た（1施設あたり週27回の表示、施設名で検索されている）。
# 確かめた項目12以上・料金の例のある施設を、県が偏らないように足す（週200ページまで）。900字に足りないページは作らない（thin_gate）。
FIXED += ['S34fdcf', 'S89f28b', 'Se69d5f', 'S1be423', 'S5d4383', 'Sa2fae7', 'Sd7f2f3', 'S117853', 'S995aaf', 'S3f4b87', 'S5996ec', 'S44855a', 'S23af41', 'Sfc97b7', 'S9b3e03', 'S6f81f1', 'S2d16e6', 'S4d5fdf', 'Sa2a9dd', 'S4dcc23', 'S0393e3', 'S5222d0', 'S31424d', 'S25c721', 'S80f803', 'S1942f6', 'S247ce1', 'S41c14a', 'Sa0476d', 'S5175e2', 'S1a4699', 'S53b034', 'S2358f8', 'Sf8a5f2', 'S78992c', 'S91417c', 'S137aa1', 'S971a58', 'Sfff2f8', 'S090c53', 'S1fe8eb', 'S299355', 'S9f2ab8', 'S385e19', 'Sf208a6', 'Sb7908a', 'Sb22bec', 'S2f12b6', 'S942ea0', 'S62d2dd', 'Se470c1', 'Sebe6ac', 'S58fbfc', 'S075055', 'Se8926c', 'Sf9fc1e', 'S6b801c', 'S31388f', 'S864ca0', 'S183a39', 'S26fbb0', 'S50afb3', 'S89cb0a', 'S919b1f', 'S5a689d', 'S156773', 'Sd7890a', 'Se533e2', 'Sef3e12', 'S870697', 'S3f334a', 'Sf79f9f', 'S6ebae2', 'S42be43', 'S6f727b', 'S5efb8e', 'S4508d6', 'S084b60', 'S12ff30', 'S0780b0', 'S06fda3', 'Sbd2aea', 'S3e759e', 'S9388b0', 'S234769', 'S8a84cf', 'S660df2', 'S1ec0ba', 'Sfcb931', 'S72f557', 'S005cd8', 'S6658ce', 'Sa0c6c7', 'S19beac', 'Sd1994a', 'Scf063f', 'S82ace8', 'Sfb3759', 'S31d2f0', 'S7d5cd7', 'Se2b0db', 'Se879c7', 'Sb80b66', 'Sa1ae09', 'S19e890', 'Sd4841b', 'S0413e5', 'S4307f6', 'Sa7146b', 'S700006', 'S100226', 'S62bd74', 'S331e2b', 'S1ba768', 'S2102e1', 'S6a140b', 'S959b61', 'S086402', 'S857664', 'Sc7467a', 'S5db1e2', 'S8343f7', 'S66259b', 'Sf7c705', 'Se085b1', 'Sda6a91', 'Sd4d4ab', 'S371e0a', 'Sfb31d7', 'S588777', 'Sddb66f', 'S727b48', 'S14aff8', 'S6b092a', 'Sbdecef', 'S501778', 'S618ebc', 'Sfae8b9', 'S9998b0', 'Sc288e2']
_BYID = {f["id"]: f for f in F}
PAGES = [_BYID[i] for i in FIXED if i in _BYID]
IDS = {f["id"] for f in PAGES}


def href(f): return f"/sougi/{PSLUG[f['pref']]}/{f['id'].lower()}/"


# [B] 2026-12-03 内部リンク：上の比較表は県の先頭10施設だけ。表に入らない施設のページは県のページからしかリンクされていなかったので、
# 同じ県のほかのページ（表に出ていないもの）へ最大4つリンクする。順位ではなく、リンクの少ないページから順に機械的に選ぶ（実行のたびに同じ結果）。
# 薄くて検索に出していないページ（tools/thin_auto.json）は選ばない。
# 899字の境界ページ /sougi/shizuoka/s857664/ は選ばない。MOREのリンクで施設名が5ページ以上の共有文扱いになり、
# 薄い判定と往復して生成が実行ごとに揺れる（sg3/sg4の実行で確かめた）。リンクを足さない現状のままにする。
# 2026-12-17 同じ揺れが /sougi/ibaraki/s70883b/・/sougi/shizuoka/s8a84cf/ でも出た（SEOスレッドの知らせ。2回目の生成で差分が残る）ので足す。
MORE_SKIP = {"/sougi/shizuoka/s857664/", "/sougi/ibaraki/s70883b/", "/sougi/shizuoka/s8a84cf/"}
def _more_links():
    try:
        thin = set(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "thin_auto.json"), encoding="utf-8")).get("pages", {}))
    except Exception:
        thin = set()
    thin |= MORE_SKIP
    out, by = {}, {}
    for f in PAGES:
        if href(f) not in thin: by.setdefault(f["pref"], []).append(f)
    for pf, grp in by.items():
        grp = sorted(grp, key=lambda x: x["id"])
        top = {x["id"] for x in [y for y in F if y["pref"] == pf][:10]}
        cands = [x for x in grp if x["id"] not in top]
        if not cands: continue
        load = {x["id"]: 0 for x in cands}
        for f in grp:
            mine = [x for x in cands if x["id"] != f["id"]]
            mine.sort(key=lambda x: (load[x["id"]], x["id"]))
            pick = mine[:4]
            for x in pick: load[x["id"]] += 1
            if pick: out[f["id"]] = sorted(pick, key=lambda x: x["id"])
    return out
MORE = _more_links()


def _more(e, f):
    L = MORE.get(f["id"])
    if not L: return ""
    return (f'<div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">{e(f["pref"])}のほかの掲載ページ</h2><ul class="other">'
            + "".join(f'<li><a href="{href(x)}">{e(x["name"])}</a></li>' for x in L) + '</ul></div>')


def _faq(f):
    nm, ck = f["name"], checked(f)
    q = [(f"{nm}では立ち会いの火葬ができますか？",
          f"{nm}は、公式サイトに立ち会いの火葬を書いています（{ck}に確認）。" if _has(f, "立ち会い火葬") else f"{nm}の公式サイトには、立ち会いの火葬の記載が見つかりませんでした（{ck}に確認）。"),
         (f"{nm}は家まで迎えに来てくれますか？",
          (f"{nm}は、公式サイトにお迎えを書いています（{ck}に確認）。" if _has(f, "お迎え") else "") + (f"{nm}は、火葬の車で家の近くまで来る訪問火葬も書いています。" if _has(f, "訪問火葬") else "") or
          f"{nm}の公式サイトには、お迎えの記載が見つかりませんでした（{ck}に確認）。")]
    if f.get("price"):
        q.append((f"{nm}の料金はいくらですか？", f"{nm}の公式サイトには「{f['price']}」と書いてあります（{ck}に確認）。"))
    return q


def _cmp(e, f):
    """同じ県の施設を同じ列でくらべる（順位なし・データの順）。"""
    same = [x for x in F if x["pref"] == f["pref"]][:10]
    if len(same) < 3: return ""
    def yen(x, k):
        g = GS._prices(x.get("price")); return f"{g[k]:,}円" if k in g else ""
    def mark(x, k): return "○" if _has(x, k) else ""
    body = ""
    for x in same:
        nm = e(x["name"]) if x["id"] == f["id"] else (f'<a href="{href(x)}">{e(x["name"])}</a>' if x["id"] in IDS else e(x["name"]))
        if x["id"] == f["id"]: nm = f"<b>{nm}</b>"
        body += (f"<tr><td>{nm}</td><td>{e(x['city'])}</td><td>{yen(x, 'kobetsu')}</td><td>{yen(x, 'tachiai')}</td><td>{yen(x, 'goudou')}</td>"
                 f"<td>{mark(x, '立ち会い火葬')}</td><td>{'○' if _has(x, 'お迎え') or _has(x, '訪問火葬') else ''}</td><td>{'○' if _has(x, '霊園') or _has(x, '納骨堂') else ''}</td></tr>")
    nat = "、".join(f"{lab}{n['med']}（{n['n']}か所）" for k, lab, n in TYP)
    cmp_price_note = (
        "料金は各施設が公開している掲載例です。どうぶつの森霊園の個別火葬欄は8kg以下の例で、最安値ではありません。"
        if any(x["id"] == "S50a5de" for x in same)
        else f"料金は公式サイトに書いてある、猫や小型犬など「いちばん小さい区分」の金額です（全国の真ん中は {e(nat)}）。"
    )
    return (f'<div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">{e(f["pref"])}のほかのペット火葬・霊園とくらべる</h2><div class="tbl"><table class="pp-tbl cmp"><thead><tr>'
            '<th>名前</th><th>市区町村</th><th>個別（おまかせ）</th><th>立ち会い火葬</th><th>合同火葬</th><th>立ち会い</th><th>お迎え</th><th>霊園・納骨堂</th></tr></thead>'
            f'<tbody>{body}</tbody></table></div><p class="emg-tips-note">{cmp_price_note}'
            '体重の区分・税込かどうか・お迎えの料金の含み方は施設ごとに違います。○は公式サイトの情報、空欄は書いていない・見つからないという意味です。並びは順位ではありません。</p></div>')


def render(ctx, f):
    e, SITE = ctx["e"], ctx["SITE"]
    pf, slug, url = f["pref"], PSLUG[f["pref"]], SITE + href(f)
    nm, ck = f["name"], checked(f)
    kind = "ペット霊園" if _has(f, "霊園") else "ペット火葬場"
    can = [lab for k, lab, _ in SVC if _has(f, k)]
    tparts = [w for w, ok in (("料金", f.get("price")), ("立ち会い", _has(f, "立ち会い火葬")), ("お迎え", _has(f, "お迎え") or _has(f, "訪問火葬")), ("納骨", _has(f, "納骨") or _has(f, "納骨堂"))) if ok]
    title = f"{nm}（{f['city']}）｜{'・'.join(tparts)}｜ペットタクシー予約窓口"
    # [B] 11/30 Nori「CTRを倍にして」：決まり文句の「料金」より、公式サイトの火葬料金の例（最初の金額）を題名に（葬儀の施設ページは CTR 0.8%）。
    _m = re.match(r"([^。、]*?火葬[^。、]*?)(\d[\d,]*円)", f.get("price") or "")
    if _m:
        _t = f"{nm}（{f['city']}）｜火葬料金の例{_m.group(2)}・{'・'.join(w for w in tparts if w != '料金') or '返骨'}｜ペットタクシー予約窓口"
        if len(_t) <= 66: title = _t
    lead1 = f"{nm}は、{pf}{f['city']}の{kind}で、公式サイトに{'・'.join(can)}を書いています（{ck}に確認）。"
    desc = lead1
    # 指名検索の表示があり、火葬と納骨の両方を明記する施設。料金は本文と同じ掲載例を使う。
    if f["id"] in {"S220475", "S70883b", "S50a5de"} and f.get("price") and _has(f, "個別火葬") and (_has(f, "納骨") or _has(f, "納骨堂")):
        title = f"{nm}（{f['city']}）｜ペット火葬の料金・納骨｜ペットタクシー予約窓口"
        desc = f"{pf}{f['city']}の{nm}。火葬料金の例：{f['price'].rstrip('。')}。立ち会い・お迎えの可否、納骨、所在地をまとめています。"
    choice = ""
    if f["id"] == "S0b9ae7":
        title = f"{nm}（香川・多度津）｜火葬料金・納骨｜ペットタクシー予約窓口"
        desc = f"{nm}の火葬料金。猫と1.5〜4kgの犬は合同15,400円・個別23,100円（税込）。25kg以上は合同料金の掲載なし。大型犬・超大型犬の個別葬と、予約前に確認したいことを紹介します。"
        choice = (
            '<section class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">体重と見送り方で火葬を選ぶ</h2>'
            '<ul class="fac-pts"><li>猫・1.5〜4kgの小型犬では、合同葬が15,400円、個別葬が23,100円（税込）。'
            '費用だけでなく、自分たちで見送りたいか、お骨を持ち帰りたいかも分けて考えます。</li>'
            '<li>25〜34kgは個別葬52,800円、50kgでは個別葬74,800円（税込）。料金表に25kg以上の合同葬はありません。'
            '50kgを超えると加算があるため、予約時に体重を伝えて確認しましょう。</li>'
            '<li>お骨を家に持ち帰るか、霊園に納めるかが決まっていない場合は、火葬方法と返骨の可否を先に確認し、'
            '立ち会い、お迎え、骨つぼ、納骨を頼む場合は、別々の金額も聞いておくと選びやすくなります。</li></ul>'
            '<p class="emg-note"><a href="https://kagawa-pet.com/pages/26/" target="_blank" rel="noopener">海岸寺ペット霊園の料金表</a>'
            '（2026年11月25日確認）</p></section>'
        )
    if f["id"] == "S50a5de":
        title = f"{nm}（静岡市）｜ペット火葬料金・返骨・納骨｜ペットタクシー予約窓口"
        desc = "静岡市葵区のどうぶつの森霊園。8kg以下の個別火葬36,300円（税込）の掲載例と体重別料金、合同との返骨・立ち会いの違い、納骨とお迎えを確認できます。"
        choice = (
            '<section class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">返骨や立ち会いを希望する場合</h2>'
            '<p>お骨を持ち帰りたい場合は個別火葬。合同火葬ではお骨は返りません。'
            '体重別料金で区分を確認し、家族で収骨するか、霊園に納めるか、お迎えを頼むかを分けて相談すると費用を比べやすくなります。</p>'
            '<p><a href="/sougi/shizuoka/">静岡県のほかの火葬場・霊園を比較</a> · '
            '<a href="/guide/pet-memorial/">納骨・手元供養の選び方</a></p></section>'
        )
    pts = [lead1]
    g = GS._prices(f.get("price"))
    for k, lab, nat in TYP:
        if k in g and f["id"] == "S50a5de":
            pts.append(f"料金の掲載例：{f['price']}。最安値ではありません。体重別料金は下の表で確認できます。")
        elif k in g:
            pts.append(f"{nm}の{lab}は、公式サイトの料金の例で{g[k]:,}円からです（いちばん小さい区分。ほかの施設の真ん中は{nat['med']}）。")
    if _has(f, "お迎え") or _has(f, "訪問火葬"):
        pts.append(f"{nm}は、{'家までのお迎え' if _has(f, 'お迎え') else ''}{'・' if _has(f, 'お迎え') and _has(f, '訪問火葬') else ''}{'家の近くでの訪問火葬' if _has(f, '訪問火葬') else ''}を公式サイトに書いています。")
    pts = pts[:5]
    fq = _faq(f)
    _lds = [
      {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "ペットタクシー予約窓口", "item": SITE + "/"},
        {"@type": "ListItem", "position": 2, "name": "ペットが亡くなったら", "item": SITE + "/sougi/"},
        {"@type": "ListItem", "position": 3, "name": f"{pf}のペット火葬・霊園", "item": f"{SITE}/sougi/{slug}/"},
        {"@type": "ListItem", "position": 4, "name": nm, "item": url}]},
      dict({"@context": "https://schema.org", "@type": "LocalBusiness", "additionalType": kind, "name": nm, "url": f["u"],
            "address": {"@type": "PostalAddress", "addressRegion": pf, "addressLocality": f["city"], "addressCountry": "JP"}},
           **({"priceRange": f["price"]} if f.get("price") else {})),
      {"@context": "https://schema.org", "@type": "WebPage", "name": nm, "url": url, "dateModified": _iso(ck), "isBasedOn": f["u"]}]
    if fq:  # 表示している「よくある質問」を FAQPage 構造化データとしても出す（2026-11-26 SEO強化 第2弾）
        _lds.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": a, "acceptedAnswer": {"@type": "Answer", "text": b}} for a, b in fq]})
    ld = '<script type="application/ld+json">\n' + json.dumps(_lds, ensure_ascii=False, indent=1) + "\n</script>"
    src = f'<a href="{e(f["u"])}" target="_blank" rel="noopener">公式サイト（{e(ck)}に確認）</a>'
    rows = "".join(f"<tr><th scope=\"row\">{e(k)}</th><td>{e(v)}</td><td>{src}</td></tr>" for k, v in facts(f))
    to = (f["addr"] if f.get("addr") else f'{nm} {pf}{f["city"]}') if f.get("visit", "public") == "public" else ""
    card = (f'<div class="emg-item emg-co sg-pv" data-pref="{e(pf)}"{FC.attrs(e, "sougi", f, FC.sougi_tags(f), nm, to, "この施設")}>'
            f'<a href="{e(f["u"])}" target="_blank" rel="noopener"><b>{e(nm)}の公式サイト</b></a><small>{e(pf)}{e(f["city"])}</small>'
            + (f'<div class="emg-score" data-id="{e(f["id"])}"></div>' if f.get("review_query") else "") + '</div>')
    _vis = f.get("visit", "public")
    _nt = f.get("notice") or (_FCARD._VISIT_TXT.get(_vis, "") if _vis != "public" else "")
    vis_html = f'<p class="emg-note" data-visit="{e(_vis)}">{e(_nt)}</p>' if _nt else ""
    if _vis == "public":
        move_h, move_p = "火葬場や霊園への移動は、ペットタクシーで", "車がないとき、家族と一緒に、家の前から施設の前まで移動できます。当日の依頼もできます。"
    else:
        move_h, move_p = "来館先が分かったら、ペットタクシーで", "施設の公式サイトで来館する場所を見たら、その場所まで、家族と一緒にペットタクシーで移動できます。"
    faq_html = "".join(f"<dt>{e(a)}</dt><dd>{e(b)}</dd>" for a, b in _faq(f))
    css = "<style>.emg .tbl{overflow-x:auto;max-width:100%}.pp-tbl th,.pp-tbl td{font-size:13px;padding:5px 6px;text-align:left;vertical-align:top}.pp-tbl.cmp td,.pp-tbl.cmp th{white-space:nowrap}.pp-tbl.cmp td:first-child{white-space:normal;min-width:9em}.fac-pts{margin:6px 0 4px;padding-left:1.2em}.fac-pts li{margin:3px 0}</style>"
    return ctx["head"](title, desc, url, ld) + css + f"""
<main>
<section class="area-hero">
  <div class="wrap">
    <nav class="crumb" aria-label="パンくずリスト"><a href="/">ペットタクシー予約窓口</a> › <a href="/sougi/">ペットが亡くなったら</a> › <a href="/sougi/{slug}/">{e(pf)}</a> › {e(nm)}</nav>
    <h1>{e(nm)}</h1>
  </div>
</section>
<section style="padding-top:8px">
  <div class="wrap">
    <div class="emg">
      <div class="emg-tips" style="margin-top:0"><h2 style="font-size:1.05em;margin:0 0 4px">要点</h2><ul class="fac-pts">{"".join(f"<li>{e(x)}</li>" for x in pts)}</ul></div>
      <div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">基本の情報</h2><div class="tbl"><table class="pp-tbl"><thead><tr><th>項目</th><th>内容</th><th>出どころ</th></tr></thead><tbody>{rows}</tbody></table></div></div>
      {choice + chr(10) + "      " if choice else ""}{card}
      {vis_html}
      {_cmp(e, f)}
      {_more(e, f)}
      <div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">よくある質問</h2><dl>{faq_html}</dl></div>
      <div class="emg-tips"><h2 style="font-size:1.05em;margin:0 0 6px">関連するページ</h2><ul class="other"><li><a href="/sougi/{slug}/">{e(pf)}のペット火葬・霊園と市区の受け付け</a></li><li><a href="/guide/pet-cremation-types/">ペットの火葬の種類と料金</a></li><li><a href="/guide/pet-died-first/">ペットが亡くなったら、すぐにすること</a></li><li><a href="/guide/pet-memorial/">お骨の供養と、ペット霊園・納骨堂の選び方</a></li><li><a href="/guide/farewell/">お別れの日の移動</a></li></ul></div>
      <p class="emg-free">当サイトは{e(nm)}とは別の運営で、施設からお金をもらっていません。おすすめや順位ではありません。内容は変わることがあるので、頼む前に必ず公式サイトでご確認ください。</p>
      {FC.biz(e, "ペット葬儀・火葬・霊園")}
      <p class="emg-note">掲載の内容の誤りや、掲載をやめたいご希望は、<a href="/contact/">お問い合わせ</a>からお知らせください。</p>
    </div>
  </div>
</section>
<section style="padding-top:0">
  <div class="wrap">
    <div class="sh"><h2>{move_h}</h2><p>{move_p}</p></div>
  </div>
</section>
</main>
<script src="/reviews.js" defer></script>
{FC.SCRIPT}
""" + ctx["foot_noband"]()


def _iso(ck):
    import re
    m = re.match(r"(\d{4})年(\d{1,2})月(\d{1,2})日", ck)
    return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}" if m else ""


def urls(SITE): return [SITE + href(f) for f in PAGES]


def write_all(ROOT, ctx):
    for f in PAGES:
        d = os.path.join(ROOT, href(f).strip("/"))
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, "index.html"), "w", encoding="utf-8").write(render(ctx, f))
