# [B] SEO：分野の入口ページを「名前の一覧だけ」にしない（Nori 2026-12-04「もっと記事とか足して…リッチにしたほうがいいんじゃないの？」「どういう見立てでやってるの？」）。
# gen_areas.py の後処理（uikit などのあと）で、入口ページに次をする。何度動かしても同じ結果になる。
#  1) 運営側の集計の箱（「全国の◯◯のデータ」＝掲載数・記載のある件数）を外し、かわりに「◯◯の料金の目安」（tools/hub_price.py）を h2 で入れる。
#  2) 「頼む前に確かめること」「よくある質問」を h4 から h2 にして、検索に分かる見出しにする。
#  3) よくある質問の「料金はいくら？」に、料金の目安の数字で答える（見える文と構造化データの両方）。ない分野は足す。
import json, os, re
import hub_price

HUBS = {
 "pet-sitter": dict(name="ペットシッター", q="ペットシッターの料金はいくらですか？",
   note="このほかに、交通費（距離ごと）・初回の打ち合わせの費用・年末年始やお盆の割増がかかる店があります。2頭目からは1頭ごとに足す店が多いです。"),
 "dog-trainer": dict(name="ドッグトレーナー・しつけ教室", q="犬のしつけ教室の料金はいくらですか？",
   note="何回かまとめたコースにすると1回あたりが安くなる教室が多く、出張のときは交通費が別のことがあります。はじめにカウンセリングの費用がかかる教室もあります。"),
 "rojin-home": dict(name="老犬ホーム・老猫ホーム", q="老犬ホームの料金はいくらですか？",
   note="中型犬・大型犬は小型犬より高く、入所のときの費用（入所金・保証金）や、医療費・おむつなどの消耗品が別の施設が多いです。一生預ける「終生預かり」は、まとめて払う形の施設もあります。"),
 "trimming": dict(name="トリミング", q="出張トリミングの料金はいくらですか？",
   note="犬種・体重・毛の長さで変わります。いちばん安いのはシャンプーだけのコースのことが多く、カットをふくむコースはこれより高くなります。出張・訪問は出張費や駐車の費用が別のことがあります。"),
 "sougi": dict(name="ペット火葬", q="ペット火葬の料金はいくらですか？",
   note="ハムスター・小鳥などの小さな子の区分のいちばん安い料金です。体重が重いほど高くなります。自宅に来る訪問火葬や、骨壺・納骨は別の料金のことがあります。"),
}
WHEN = "2026年11月時点"
GUIDE = {'pet-sitter': ('ペットシッターの料金の相場', '/guide/pet-sitter-cost/'), 'dog-trainer': ('しつけ教室・ドッグトレーナーの料金の相場', '/guide/dog-training-cost/'), 'rojin-home': ('老犬ホームの費用（月額・入所金・医療費）', '/guide/rojin-home-cost/'), 'trimming': ('トリミングの料金の相場（犬種ごと）', '/guide/trimming-cost/'), 'sougi': ('ペットの火葬の種類と料金', '/guide/pet-cremation-types/')}

def _yen(v): return f"{v:,}円"

def price_html(slug):
    rs = [(lab, s) for lab, s in hub_price.rows().get(slug, []) if s]
    if not rs: return "", ""
    h = HUBS[slug]
    trs = "".join(f"<tr><td>{lab}</td><td>{_yen(s['lo'])}〜{_yen(s['hi'])}</td><td>{_yen(s['mid'])}</td></tr>" for lab, s in rs)
    sec = (f'<!--hub-price--><div class="emg-tips hub-price" id="soba"><h2>{h["name"]}の料金の目安</h2>'
           f'<p>{WHEN}に各事業者が公表している料金から、それぞれのいちばん安い基本の料金を並べ、多い幅（安いほうから4分の1〜4分の3）とまん中の金額を出しました。</p>'
           f'<div class="tbl"><table class="hp-tbl"><thead><tr><th>頼むこと</th><th>多い幅</th><th>まん中</th></tr></thead><tbody>{trs}</tbody></table></div>'
           f'<p>{h["note"]}</p><p>くわしくは記事「<a href="{GUIDE[slug][1]}">{GUIDE[slug][0]}</a>」へ。</p><p class="emg-tips-note">確定の料金は、問い合わせのときに事業者からの答えでご確認ください。</p></div><!--/hub-price-->')
    ans = "各事業者が公表している料金では、" + "、".join(f"{lab}は{_yen(s['lo'])}〜{_yen(s['hi'])}が多く、まん中は{_yen(s['mid'])}" for lab, s in rs) + "です。" + h["note"]
    return sec, ans

def _esc(s): return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

# [B] 2026-12-21 票 20261221-pet-02（「出張トリミング」20.7位）：全国の /trimming/ の料金の目安に、
# トリミングカーと家の中での施術のちがい・出張費・駐車場を足す。数字は grooming.json の公式サイトの文だけから数える（hub_price と同じ読み方）。
def trim_extra():
    G = hub_price._all()["G"]
    b = hub_price.BAD_COMMON + r'|爪|耳|肛門|歯|パック|オプション|ハーブ|炭酸|部分|顔|足裏|ホテル|1泊|出張料|出張費'
    w = r'シャンプー|カット|トリミング|コース|小型|トイ|チワワ|プードル'
    hub_price.MIN_N = 12
    car = hub_price._stat(hub_price._pick([g for g in G if g.get("car")], w, b, 3000, 25000))
    home = hub_price._stat(hub_price._pick([g for g in G if g.get("in_home")], w, b, 3000, 25000))
    if not (car and home): return "", ""
    visit = [g for g in G if not g.get("shop") or g.get("car") or g.get("in_home")]
    fee = [f["v"] for g in visit for f in g.get("facts", []) if f.get("k") == "出張費" and f.get("v")]
    km = r'km|ｋｍ|㎞|㌔|キロ|距離|\d+\s*分|時間'
    fr = r'無料|込み|込の|こみ|含まれ|(?<![\d,])0円|かからない'
    n_free = sum(1 for v in fee if re.search(fr, v))
    n_km = sum(1 for v in fee if re.search(km, v))
    pk = [f["v"] for g in visit for f in g.get("facts", []) if f.get("k") == "駐車場" and f.get("v")]
    n_pay = sum(1 for v in pk if re.search(r'自己負担|お客様.{0,8}負担|別途|実費|ご負担', v) and not re.search(r'当店負担|無料', v))
    n_shop_pay = sum(1 for v in pk if re.search(r'当店負担|駐車料金は無料', v))
    r = lambda s: f"{_yen(s['mid'])}（{_yen(s['lo'])}〜{_yen(s['hi'])}）"
    # 出張費・駐車場は件数を見せず、答えの形で書く（批判係 12/21 must1・A2）。決まった金額だけの文は12件に足りないので、金額のまん中は出さない。
    # 駐車場の費用は、飼い主負担と店負担の記載を区別する。
    fee_li = fee_ans = ""
    if fee and n_free and n_km:
        fee_li = ('<li><b>出張費</b>：近い範囲は無料（料金にこみ）とする店や、距離（1kmごと・5kmごとなど）・地域で数百円〜数千円を足す店があります。はじめから決まった金額を足す店もあります。'
                  '地域ごとに金額が変わる店や、夜は割増の店もあるので、住所と時間を伝えて先に聞きます</li>')
        fee_ans = "出張費は、近い範囲は無料（料金にこみ）とする店や、距離・地域で数百円〜数千円を足す店があります。"
    park_li = ""
    if n_pay:
        shop_note = '店が費用を負担するところもあります。' if n_shop_pay else ''
        park_li = '<li><b>駐車場</b>：車を停める場所がないとき、コインパーキング代が別にかかる店があります。' + shop_note + '車の高さもあるので、家の前や駐車場に停められるかを先に伝えます</li>'
    return fee_ans, (f'<h3>トリミングカーと、家の中での施術のちがい</h3>'
            f'<div class="tbl"><table class="hp-tbl"><thead><tr><th>形</th><th>どこで</th><th>いちばん安いコースのまん中（多い幅）</th><th>家で用意すること</th></tr></thead><tbody>'
            f'<tr><td>トリミングカー</td><td>家の前に停めた車の中（台・浴槽・ドライヤーつき）</td><td>{r(car)}</td><td>車を停める場所（車の高さも）</td></tr>'
            f'<tr><td>家の中での施術</td><td>トリマーさんが道具を持って来て、浴室などで</td><td>{r(home)}</td><td>浴室の広さ・水回り</td></tr></tbody></table></div>'
            f'<p>金額は、2026年11〜12月時点の公式サイトの情報をもとにした、それぞれのいちばん安いコース（小型犬のシャンプーなど）です。水・電気を家から借りるかも店ごとにちがいます。'
            f'中型犬・大型犬、毛の長い犬種、毛玉が多いときはこれより上がります。大型犬の料金を書いている出張の店は少ないので、体重と犬種を伝えて見積もりをもらいます。</p>'
            f'<h3>出張費と駐車場</h3><ul>{fee_li}{park_li}'
            f'<li>トリミングカーは家の前に停められるか、家の中での施術は浴室を使えるかで選ぶと、当日あわてずにすみます</li></ul>')

# 全国のトリミングのページだけ：h1 の下に料金の目安への1行（批判係 12/21 must2。題名で料金を約束しているので、上から行けるように）。
TRIM_JUMP = '<p class="hub-jump" style="margin:6px 0 0;font-size:14px"><a href="#soba">料金の目安・出張費・トリミングカーと家の中のちがい ↓</a></p>'
# 「頼む前に確かめること」の同じ説明は、料金の目安の表にまとめたので外す（批判係 12/21 should2）。
TRIM_DUP = re.compile(r'<dt>トリミングカーと家の中での施術</dt><dd>.*?</dd>', re.S)

def apply(ROOT):
    n = 0
    for slug, h in HUBS.items():
        f = os.path.join(ROOT, slug, "index.html")
        if not os.path.exists(f): continue
        t0 = t = open(f, encoding="utf-8").read()
        sec, ans = price_html(slug)
        if not sec: continue
        if slug == "trimming":
            # 固定ヘッダーの下に料金表の見出しが見える位置まで移動する。
            sec = sec.replace('<!--hub-price-->', '<!--hub-price--><style>#soba{scroll-margin-top:90px}@media(max-width:820px){#soba{scroll-margin-top:170px}}</style>', 1)
            fee_ans, extra = trim_extra()
            sec = sec.replace('<p class="emg-tips-note">確定の料金は', extra + '<p class="emg-tips-note">確定の料金は', 1)
            ans += fee_ans  # よくある質問の答え（見える文と構造化データ）にも出張費を（批判係 consider）
            if 'class="hub-jump"' not in t:
                t = re.sub(r'(<h1>[^<]*</h1>)', lambda m: m.group(1) + TRIM_JUMP, t, count=1)
            if extra: t = TRIM_DUP.sub("", t)
        t, k = re.subn(r'<!--hub-price-->.*?<!--/hub-price-->', lambda m: sec, t, count=1, flags=re.S)  # 前の回の分はその場で置きかえる
        # 1) 集計の箱 → 料金の目安
        if not k: t, k = re.subn(r'<div class="emg-tips"><h4>全国の[^<]*のデータ</h4><dl>.*?</dl>(?:<p class="emg-tips-note">.*?</p>)?</div>', lambda m: sec, t, count=1, flags=re.S)
        if not k:
            t = re.sub(r'(<div class="emg-tips"[^>]*><h[24]>よくある質問</h[24]>)', lambda m: sec + m.group(1), t, count=1)
        # 2) 見出し
        t = re.sub(r'(<div class="emg-tips"[^>]*>)<h4>([^<]*(?:確かめること|よくある質問))</h4>', r'\1<h2>\2</h2>', t)
        # 3) よくある質問の料金
        q = h["q"]
        dl = re.compile(r'(<dt>' + re.escape(q) + r'</dt><dd>).*?(</dd>)', re.S)
        if dl.search(t): t = dl.sub(lambda m: m.group(1) + _esc(ans) + m.group(2), t, count=1)
        else: t = re.sub(r'(<h2>よくある質問</h2><dl>)', lambda m: m.group(1) + f"<dt>{_esc(q)}</dt><dd>{_esc(ans)}</dd>", t, count=1)
        def _ld(m):
            try: d = json.loads(m.group(1))
            except Exception: return m.group(0)
            before = json.dumps(d, ensure_ascii=False)
            arr = d if isinstance(d, list) else [d]
            for o in arr:
                if isinstance(o, dict) and o.get("@type") == "ItemList":  # 公式サイトへのURLはデータにだけ持つ（2026-12-02 の決まり）。ページも軽くなる
                    for li in o.get("itemListElement", []): li.pop("url", None)
                if isinstance(o, dict) and o.get("@type") == "FAQPage":
                    me = o.setdefault("mainEntity", [])
                    hit = [x for x in me if x.get("name") == q]
                    if hit: hit[0]["acceptedAnswer"] = {"@type": "Answer", "text": ans}
                    else: me.insert(0, {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": ans}})
            if json.dumps(d, ensure_ascii=False) == before: return m.group(0)
            return "<script type=\"application/ld+json\">\n" + (json.dumps(d, ensure_ascii=False, indent=1) if "\n " in m.group(1) else json.dumps(d, ensure_ascii=False, separators=(",", ":"))) + "\n</script>"
        t = re.sub(r'<script type="application/ld\+json">\s*(.*?)\s*</script>', _ld, t, flags=re.S)
        if t != t0:
            open(f, "w", encoding="utf-8").write(t); n += 1
    return n + detective(ROOT)

def detective(ROOT):
    """/pet-detective/ に料金の相場の節（tools/guides_cost.py と同じ数字）と記事へのリンクを足す"""
    import guides_cost as GC
    f = os.path.join(ROOT, "pet-detective", "index.html")
    md, m3 = GC._mm(GC.DET["day"]), GC._mm(GC.DET["three"])
    if not (os.path.exists(f) and md and m3): return 0
    t0 = t = open(f, encoding="utf-8").read()
    sec = (f'<!--hub-price--><section style="padding-top:0"><div class="wrap"><div class="emg-tips hub-price" id="soba"><h2>ペット探偵の料金の目安</h2>'
           f'<div class="tbl"><table class="hp-tbl"><thead><tr><th>プランの形</th><th>いちばん安い〜高い</th><th>まん中</th></tr></thead><tbody>'
           f'<tr><td>1日（6〜8時間）</td><td>{md[0]:,}円〜{md[2]:,}円</td><td>{md[1]:,}円</td></tr>'
           f'<tr><td>3日間</td><td>{m3[0]:,}円〜{m3[2]:,}円</td><td>{m3[1]:,}円</td></tr></tbody></table></div>'
           f'<p>{WHEN}に各社が公表しているプランのいちばん安い金額です。交通費・チラシ代・成功報酬が別にかかる会社があります。'
           f'くわしくは記事「<a href="/guide/pet-detective-cost/">ペット探偵の料金の相場</a>」と「<a href="/guide/cat-detective/">猫探偵とは</a>」へ。</p></div></div></section><!--/hub-price-->')
    t, k = re.subn(r'<!--hub-price-->.*?<!--/hub-price-->', lambda m: sec, t, count=1, flags=re.S)
    if not k: t = t.replace("</main>", sec + "\n</main>", 1)
    if t != t0: open(f, "w", encoding="utf-8").write(t); return 1
    return 0

if __name__ == "__main__":
    import sys; print(apply(sys.argv[1] if len(sys.argv) > 1 else "."))
