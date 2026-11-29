# お金を取らない情報ページ「ペットが亡くなったら（火葬・葬儀・霊園）」（/sougi/）。gen_areas.py が読み込んで使う。
# Nori 2026-11-02「葬儀・霊園のページを作る」→ 同日「びっくりするくらい薄い」で本文を充実。
# 守ること：順位・おすすめなし。電話番号なし。民間の火葬場・霊園・納骨堂は Nori 2026-11-02「供養場？火葬場？この辺りも紹介できた方がいい」で
# 載せる（tools/sougi_facilities.json、公式サイトに書いてある名前・市区町村・できること・公式サイトに書いてある料金だけ。並びは市区町村順）。
# 言い方はやさしく（「死体」などのことばは自分の文では使わない。ペットは家族）。
# 料金の数字は、自治体（tools/sougi.json）と民間の施設（tools/sougi_facilities.json）の公式ページに書いてある数字だけを使う。
# データ：tools/sougi.json（県庁所在地（東京都は新宿区、見つからない県はほかの市）と政令指定都市。how/fee/bone/k）。
import json, os, re
import prefkeep
import facility_cards as FC
import facility_review_links as RL
from guides_sougi import SOUGI_GUIDES
from gen_dogrun import PSLUG as _PS

J = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sougi.json"), encoding="utf-8"))
F = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sougi_facilities.json"), encoding="utf-8"))

SLUG = "sougi"
TITLE = "ペット葬儀・ペット火葬・霊園を探す｜火葬の料金・自治体の受付・亡くなったときの手順｜ペットタクシー予約窓口"
DESC = "ペットが亡くなったときに、まずすること（安置・保冷）、合同・個別・立ち会い・訪問火葬のちがい、自治体の引き取りの料金とお骨が返るか、犬の死亡届とマイクロチップの手続き、納骨・手元供養、ペットロスの相談先と、全国52の市区の受け付け・民間のペット葬儀・火葬場や霊園" + str(len(F["facilities"])) + "か所をまとめました。"
PUBLISHED = "2026-11-02"
MODIFIED = "2026-11-02"

KIND = {"back": "お骨を返してもらえる", "no": "お骨は返らない", "unk": "お骨はリンク先で確認", "none": "市では火葬をしていない"}


def _card(e, c):
    lines = ""
    if c.get("how"):
        lines += f'<small><b class="sg-k">受け付け</b>{e(c["how"])}</small>'
    if c.get("fee") and c["fee"] != "—":
        lines += f'<small><b class="sg-k">料金</b>{e(c["fee"])}</small>'
    if c.get("bone") and c["bone"] != "—":
        lines += f'<small><b class="sg-k">お骨</b>{e(c["bone"])}</small>'
    tag = f'<span class="sg-tag sg-{e(c.get("k", "unk"))}">{e(KIND.get(c.get("k"), ""))}</span>' if c.get("k") else ""
    return (f'<div class="emg-item emg-co"><a href="{e(c["u"])}" target="_blank" rel="noopener"><b>{e(c["city"])}：{e(c["t"])}</b></a>'
            f'{tag}{lines}<small class="sg-src">{e(c["city"])}の公式ページ（{e(J["checked"])}に確認）</small></div>')


def _fcard(e, f):
    tags = "".join(f'<span class="sg-tag">{e(x)}</span>' for x in f.get("kinds", []) + [y for y in f.get("services", []) if y not in f.get("kinds", [])])
    price = f'<small><b class="sg-k">料金の例</b>{e(f["price"])}（公式サイトの記載）</small>' if f.get("price") else ""
    hours = f'<small>受付時間：{e(f["reception"])}</small>' if f.get("reception") else ""
    # 来館できる場所が確認できていない施設（visit が public 以外）には、経路・タクシーの行き先を付けない
    to = (f["addr"] if f.get("addr") else f'{f["name"]} {f["pref"]}{f["city"]}') if f.get("city") and f.get("visit", "public") == "public" else ""
    import gen_sougi_fac  # 施設ページ（試しの30施設）があれば、カードからつなぐ
    more = f'<a class="emg-taxi" href="{gen_sougi_fac.href(f)}">{e(f["name"])}のくわしい情報（できること・料金の比較）→</a>' if f["id"] in gen_sougi_fac.IDS else ""
    # 施設ページのない施設も、公式サイトに書いてあるくわしい項目（more）をカードの中に出す（県のページを濃くする。2026-11-15）
    # 来てくれる地域・受付・受ける動物は、カードの行（🚗・🕒・🐾）に出して、さがす欄の「どこで」「いつ」で使う（Nori 2026-11-22「マッチング精度を上げられるように」）
    rows, rest = "", []
    for x in f.get("more", []):
        k = x["k"]
        if re.search(r"来てくれる|対応エリア|訪問エリア|お迎えの地域|出張エリア", k): lab = "来てくれる地域"
        elif re.fullmatch(r"受付(時間)?|受付・(営業|休み)|営業(時間)?|いつ", k): lab = "受付"
        elif re.fullmatch(r"対応する動物|受ける動物", k): lab = "受ける動物"
        else: rest.append(x); continue
        rows += f'<small><b class="sg-k">{lab}</b>{e(x["v"])}</small>'
    if rest and f["id"] not in gen_sougi_fac.IDS:
        more = ('<dl class="sg-more">' + "".join(f'<dt>{e(x["k"])}</dt><dd>{e(x["v"])}</dd>' for x in rest)
                + f'</dl><small class="sg-src">{e(f.get("checked", ""))}時点の公式サイト</small>')
    if "受付</b>" in rows: hours = ""  # more の「受付」を行に出したときは重ねない
    review = RL.link("sougi", f)
    if not review and f.get("review_query"):
        review = f'<div class="emg-score" data-id="{e(f["id"])}"></div>'
    return (f'<div class="emg-item emg-co sg-pv"{FC.attrs(e, "sougi", f, FC.sougi_tags(f), f["name"], to, "この施設")}><a href="{e(f["u"])}" target="_blank" rel="noopener"><b>{e(f["name"])}</b></a>'
            f'<small>{e(f["city"])}</small><div class="sg-tags">{tags}</div>{rows}{price}{hours}'
            + review + more + '</div>')


def _tbl(e, head, rows):
    return ('<div class="tbl"><table><thead><tr>' + "".join(f"<th>{e(h)}</th>" for h in head) + "</tr></thead><tbody>" +
            "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows) + "</tbody></table></div>")


FAQ = [
 ("ペットが亡くなったら、まず何をすればいいですか？",
  "まぶたや口をそっと閉じ、手足をやさしく曲げて、体をふいてあげます。そのあと、箱やかごにタオルやペットシーツを敷いて寝かせ、タオルでくるんだ保冷剤でおなかや首のまわりを冷やします。部屋はできるだけ涼しくします。見送りの方法は、そのあと家族で落ち着いて決めて大丈夫です。"),
 ("見送りまで、家にどれくらい寝かせておけますか？",
  "季節や部屋の温度、体の大きさで大きく変わります。暑い時期は傷みが早いので、冷やしながら早めに見送りの日を決めます。決まった日数はないので、体の様子を見ながら、自治体や頼む先に相談してください。"),
 ("ペットが亡くなったら、どこに連絡すればいいですか？",
  "自治体に頼むときは、お住まいの市区町村（清掃の担当、斎場、動物愛護センターなど。市によって違います）です。民間のペット葬儀・霊園に頼むときは、その会社です。犬は30日以内に市区町村へ死亡届を出します。"),
 ("自治体に頼むと、お骨は返ってきますか？",
  "多くの市では、ほかの子と一緒に火葬（または焼却）するため、お骨は返ってきません。ただし、仙台市・山形市・福島市・横浜市・岡山市・高松市・宮崎市・青森市のように、市の斎場や施設で、お骨を返してもらえる方法を選べる市もあります。このページの一覧で、お住まいの市の案内をご確認ください。"),
 ("自治体の料金はいくらですか？",
  "市ごとに大きく違います。このページに載せている市区では、無料（山口市、奈良市の持ち込み）から、1体数百円〜数千円のところが多く、お骨を返してもらう火葬では1万円台（岡山市・高松市）、横浜市の個別火葬は重さで10,000〜30,000円でした。家まで引き取りに来てもらうと、持ち込みより高くなる市がほとんどです。"),
 ("合同火葬と個別火葬は何がちがいますか？",
  "合同火葬は、ほかの子と一緒に火葬する方法で、お骨は返ってこないのがふつうです。個別火葬は、1頭（1匹）だけで火葬する方法で、お骨を返してもらえます。家族が立ち会ってお骨を拾う方法（立ち会い火葬）を選べるところもあります。"),
 ("家まで来る火葬の車（訪問火葬・移動火葬車）は使えますか？",
  "民間のペット葬儀には、火葬炉を積んだ車が家の近くまで来てくれるところがあります。どこで火葬するか（家の前、近くの決まった場所など）、煙やにおいで近所に迷惑がかからないかを確かめてください。堺市のように、移動火葬車について決まりを設けている自治体もあります。"),
 ("犬の死亡届は必要ですか？",
  "はい。狂犬病予防法で、犬が亡くなったら30日以内に、登録している市区町村へ届け出ることになっています。鑑札と注射済票を返すように言われることがあります。窓口のほか、郵送や電子申請で届け出られる市もあります（水戸市・熊本市など）。"),
 ("マイクロチップが入っている子は、何か手続きがいりますか？",
  "はい。環境省の「犬と猫のマイクロチップ情報登録」に登録している子は、指定登録機関（日本獣医師会）に死亡の届け出をします。オンラインか紙ででき、手数料は無料です。届け出には登録証明書を使います。犬の場合、市区町村によっては、この届け出で狂犬病予防法の死亡届も済むところがあるので、お住まいの市区町村でご確認ください。"),
 ("猫や小さな動物も、自治体で受け付けてもらえますか？",
  "多くの市区町村で、犬・猫のほか、うさぎや小鳥などの小さな動物も受け付けています。受け付ける大きさ（20kgまで、25kg未満など）や種類は自治体ごとに違います。岡山市のように、お骨を拾えるのは犬・猫だけ、という市もあります。"),
 ("自宅の庭に埋めてもいいですか？",
  "自分の土地であれば埋めることができます。深めに掘り、においが出たり、ほかの動物に掘り返されたりしないようにします。公園・河川敷・山など、自分の土地ではない場所に埋めてはいけません。借りている家や、将来手放すかもしれない土地では、火葬してお骨にしてからのほうが安心です。"),
 ("お骨はどうすればいいですか？",
  "ペット霊園や納骨堂に納める、家に置いて手元で供養する、一部を小さな入れ物に分けて身につける、などの方法があります。急いで決める必要はありません。家族が納得できる方法を、ゆっくり選んでください。"),
 ("つらい気持ちが続いています。どこに相談できますか？",
  "家族や友人、同じようにペットを見送った人に気持ちを話すことが、助けになることがあります。かかりつけの動物病院に話を聞いてもらうのもひとつです。眠れない・食べられない日が続くなど、つらさが強いときは、厚生労働省の「まもろうよ こころ」で紹介されている電話・SNSの相談窓口も使えます。"),
]


CSS = """<style>
.sg-k{display:inline-block;min-width:4.5em;font-size:.72rem;color:#c0392b;font-weight:700;text-decoration:none!important}
.emg-item small b.sg-k{display:inline-block}
.sg-tag{display:inline-block;margin-top:6px;font-size:.74rem;font-weight:700;border-radius:999px;padding:2px 10px;background:#fff;color:var(--ink-2)}
.art .tbl td:first-child a{white-space:nowrap}
.sg-back{color:#1e7d4f}.sg-none{color:var(--ink-3)}
.sg-pvh{font-size:.84rem;font-weight:700;margin:14px 0 2px;color:var(--ink-2)}
.emg-item.sg-pv{background:var(--cream)}
.sg-tags{margin-top:4px}.sg-tags .sg-tag{margin:4px 4px 0 0}
.emg-item small.sg-src{color:var(--ink-3);font-size:.72rem;margin-top:6px}
.sg-more{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;margin:8px 0 0;font-size:.8rem}
.sg-more dt{color:var(--ink-3);font-weight:400}
.sg-more dd{margin:0;color:var(--ink)}
</style>"""

def render(ctx):
    import guides_sougi as _gs
    e, SITE = ctx["e"], ctx["SITE"]
    url = f"{SITE}/{SLUG}/"
    cities = J["cities"]
    by_fac = {}
    for f in F["facilities"]:
        by_fac.setdefault(f["pref"], []).append(f)
    by_pref = {}
    for c in cities:
        by_pref.setdefault(c["pref"], []).append(c)

    # 一覧（都道府県ごと）
    body = ""
    for lab, prefs in ctx["emg_regions"]:
        body += f'<h3 class="emg-region">{e(lab)}</h3>\n'
        for pf in prefs:
            cs = by_pref.get(pf, [])
            fs = sorted(by_fac.get(pf, []), key=lambda f: f["city"])
            # 全国のページは軽く保つ（tests/info-light の60KB）。施設は県のページに全部、ここは3か所と県のページへのリンクだけ（2026-11-22 全国の網羅で件数が増えるため）
            more_link = (f'<a class="emg-taxi" href="/{SLUG}/{_PS[pf]}/">{e(pf)}のペット火葬・霊園をすべて見る（{len(fs)}か所）→</a>' if len(fs) > 3 and pf in _PS else "")
            pv = (f'<p class="sg-pvh">民間のペット火葬場・霊園・納骨堂（{len(fs)}か所・公式サイトの情報）</p>' + "".join(_fcard(e, f) for f in fs[:3]) + more_link) if fs else ""
            inner = ("".join(_card(e, c) for c in cs) + pv) if cs else f'<p class="emg-none">{e(pf)}の案内は、まだ載せていません。お住まいの市町村のサイトで「ペット 亡くなった」と検索すると見つかることがあります。</p>'
            body += f'<section class="emg-pref" data-pref="{e(pf)}"><h4>{e(pf)}</h4>{inner}</section>\n'

    # お骨を返してもらえる市（公営）
    back = [c for c in cities if c.get("k") == "back"]
    back_rows = [[f'<a href="{e(c["u"])}" target="_blank" rel="noopener">{e(c["city"])}</a>', e(c["how"]), e(c["fee"])] for c in back]
    none = [c["city"] for c in cities if c.get("k") == "none" and "火葬" in c["how"]]
    n_city = len(cities)

    ways_tbl = _tbl(e, ["見送りの方法", "費用", "お骨", "立ち会い"], [
        ["自治体に引き取ってもらう・持ち込む", "無料〜数千円の市が多い", "返らない市が多い", "できない市が多い"],
        ["市の斎場などの動物炉（一部の市）", "数千円〜3万円（市・重さで違う）", "返してもらえる方法を選べる", "市による"],
        ["民間の合同火葬", f"会社ごとに違う（小さい子の例の真ん中 {_gs.SG['med']}）", "返らないのがふつう", "できないのがふつう"],
        ["民間の個別火葬（おまかせ）", f"会社ごとに違う（小さい子の例の真ん中 {_gs.SK['med']}）", "返ってくる", "できないことが多い"],
        ["民間の立ち会い火葬", f"会社ごとに違う（小さい子の例の真ん中 {_gs.ST['med']}）", "家族で拾える", "できる"],
        ["訪問火葬（火葬の車が来る）", "会社ごとに違う", "選べることが多い", "できることが多い"],
        ["自宅の庭に埋める", "かからない", "—", "—"],
    ])
    kind_tbl = _tbl(e, ["", "合同火葬", "個別火葬（おまかせ）", "立ち会い火葬"], [
        ["どんな方法", "ほかの子と一緒に火葬", "1頭だけで火葬し、お骨拾いはスタッフ", "1頭だけで火葬し、家族でお骨を拾う"],
        ["お骨", "返らない（霊園の合同のお墓に納めることが多い）", "骨つぼに入れて返ってくる", "家族で拾って持ち帰る"],
        ["お別れの時間", "受け付けのときまで", "受け付けのときまで", "火葬の前後にとれる"],
        ["費用", "低め", "中くらい", "高め"],
    ])
    diff_tbl = _tbl(e, ["", "自治体", "民間のペット葬儀・霊園"], [
        ["受け付けの日時", "平日の昼だけ、の市が多い", "土日・夜も受けるところが多い"],
        ["お迎え", "引き取りがある市と、持ち込みだけの市がある", "家まで迎えに来るところが多い"],
        ["火葬のしかた", "合同（ごみの焼却炉の市も、動物専用の炉の市もある）", "合同・個別・立ち会い・訪問から選べる"],
        ["お骨", "返らない市が多い（返してもらえる市もある）", "個別なら返ってくる"],
        ["お別れ・供養", "ほとんどない", "お別れの時間・納骨・法要などを選べる"],
        ["費用", "安い（無料〜数千円が多い）", "自治体より高い。体重と方法で決まることが多い"],
    ])

    S = []  # (id, 見出し, 本文)
    S.append(("first", "亡くなった直後にすること（安置・保冷）", f"""
<p>あわてなくて大丈夫です。まずは、いつものように声をかけながら、体をととのえて、涼しい場所に寝かせてあげます。</p>
<ol>
<li><b>体をととのえる</b>：まぶたや口をそっと閉じます。体がかたくなる前に、手足をやさしく胸のほうへ曲げて、眠っているような姿にしてあげると、箱にも入りやすくなります。体をふいて、毛をブラシでととのえます。</li>
<li><b>寝かせる場所をつくる</b>：段ボール箱やかごに、タオルとペットシーツを敷きます。口やおしりから体液が出ることがあるので、下に吸い取るものを敷いておくと安心です。</li>
<li><b>冷やす</b>：保冷剤やドライアイスをタオルでくるみ、おなかと首のまわり（頭の近く）に当てます。直接当てると、毛や皮ふが傷むことがあります。保冷剤はとけたら取りかえます。</li>
<li><b>部屋を涼しくする</b>：直射日光の当たらない、いちばん涼しい部屋に寝かせます。暑い時期はエアコンで部屋を冷やします。</li>
<li><b>お別れをする</b>：家族がそろうまで、そばにいてあげてください。好きだったおもちゃやおやつ、お花をそえる方も多いです（火葬のときに一緒に入れられないものもあるので、頼む先に確かめます）。</li>
</ol>
<p class="tip">暑い時期は特に傷みが早くなります。冷やしながら、見送りの方法と日にちを早めに決めましょう。決まった日数はないので、体の様子を見ながら、自治体や頼む先に相談してください。</p>
<p>動物病院で亡くなったときは、病院で体をきれいにしてもらえることもあります。病院から火葬をする会社を紹介されることもありますが、頼む先は家族で決めてかまいません。</p>"""))
    S.append(("ways", "見送りの方法と、それぞれのちがい", f"""
<p>見送りの方法は、大きく分けて「自治体に頼む」「民間のペット葬儀・霊園に頼む」「自宅の庭に埋める」の3つです。自治体の中にも、ほかの子と一緒に焼却する市と、市の斎場の動物炉でお骨を返してもらえる市があります。</p>
{ways_tbl}
<p>費用は目安です。自治体の数字は、このページの一覧にある市区の公式ページの料金です。民間の「真ん中」は、下の一覧の施設のうち公式サイトに料金を書いていたところの、猫や小型犬など小さい区分の料金を並べた真ん中の値です（<a href="/guide/pet-cremation-types/">火葬の種類と料金</a>でくわしく）。民間の料金は会社・体重・方法でまったく違います。下の一覧に、公式サイトに書いてある料金の例を載せていますが、かならず見積もりをとってください。</p>"""))
    S.append(("kinds", "火葬の種類（合同・個別・立ち会い・訪問火葬）", f"""
<p>民間のペット葬儀では、ふつう次の中から選べます。会社によって呼び方がちがうことがあります（「一任個別火葬」「家族立ち会い火葬」など）。</p>
{kind_tbl}
<p><b>訪問火葬（移動火葬車）</b>は、火葬炉を積んだ車が家の近くまで来て火葬する方法です。家から離れずにお別れができる一方で、どこで火葬するか、煙やにおいで近所に迷惑がかからないかを確かめる必要があります。<a href="https://www.city.sakai.lg.jp/kenko/kankyoeisei/shinsei/idokaso.html" target="_blank" rel="noopener">堺市</a>のように、移動火葬車についての決まりを設けている自治体もあります。</p>
<p>ハムスターや小鳥などの小さな子は、火葬するとお骨がほとんど残らないことがあります（福島市・山形市の案内にも書かれています）。お骨を残したいときは、頼む先に相談してください。</p>"""))
    S.append(("jichitai", "自治体に頼む場合と民間に頼む場合のちがい", f"""
{diff_tbl}
<p>自治体の受け付けは、清掃（ごみ）の担当、斎場、動物愛護センターなど、市によって担当が違います。ごみの焼却炉で一緒に焼却する市もあり、気持ちの面で選びにくいと感じる方もいます。一方で、仙台市・横浜市・岡山市・高松市のように、市の斎場で1頭ずつ火葬し、お骨を返してもらえる市もあります。</p>
<p>秋田市・富山市・金沢市・熊本市・鹿児島市などのように、市では火葬をしておらず、民間のペット霊園などを案内している市もあります。</p>"""))
    S.append(("price", "自治体の料金とお骨（全国の市の例）", f"""
<p>このページに載せている{n_city}の市区では、無料（山口市、奈良市の持ち込み）から、1体数百円〜数千円のところが多くありました。家まで引き取りに来てもらうと、持ち込みより高くなる市がほとんどです（例：千葉市は引き取り1,000円・持ち込み500円（税別））。</p>
<p>市の施設でお骨を返してもらえる市の料金は次のとおりです（{e(J["checked"])}時点）。</p>
{_tbl(e, ["市", "受け付け", "料金"], back_rows)}
<p>ほかの市の料金とお骨の扱いは、<a href="#list">下の都道府県ごとの一覧</a>でご確認ください。料金は変わることがあるので、必ずリンク先の公式ページで確かめてください。</p>"""))
    S.append(("todoke", "手続き（犬の死亡届・マイクロチップ）", """
<ul>
<li><b>犬の死亡届（30日以内）</b>：狂犬病予防法で、犬が亡くなったら30日以内に、登録している市区町村へ届け出ることになっています。届け出ると、犬の登録がなくなります。鑑札と注射済票を返すように言われることがあります。窓口のほか、郵送や電子申請で届け出られる市もあります（水戸市・熊本市など）。</li>
<li><b>マイクロチップの死亡の届け出</b>：環境省の「犬と猫のマイクロチップ情報登録」に登録している犬・猫は、指定登録機関（日本獣医師会）に死亡の届け出をします。オンラインか紙ででき、手数料は無料です。届け出には登録証明書を使います。届け出は法律で決められています。</li>
<li><b>猫</b>：猫には、犬のような市区町村への登録・死亡届はありません。マイクロチップを登録している子は、上の届け出をします。</li>
<li><b>そのほか</b>：ペット保険に入っていた場合は保険会社へ、血統書の登録団体やかかりつけの動物病院にも、必要に応じて知らせます。</li>
</ul>
<p>市区町村によっては、マイクロチップの届け出をすると、犬の死亡届も済むところがあります。お住まいの市区町村でご確認ください。</p>
<p>環境省の案内：<a href="https://www.env.go.jp/nature/dobutsu/aigo/pickup/chip_qa.html" target="_blank" rel="noopener">犬と猫のマイクロチップ情報登録に関するQ&A</a>。市区町村の窓口は<a href="/jichitai/">ペットの迷子・犬の登録・引取りの窓口</a>にもまとめています。</p>"""))
    S.append(("kuyou", "お骨の供養（納骨・霊園・手元供養）", """
<ul>
<li><b>ペット霊園・納骨堂に納める</b>：個別のお墓、ほかの子と一緒の合同のお墓、ロッカーのような納骨堂などがあります。年ごとの管理料がかかるか、やめるときにどうなるかを確かめます。</li>
<li><b>手元供養</b>：骨つぼを家に置いて、写真やお花と一緒に供養します。一部を小さな入れ物やペンダントに分ける方もいます。</li>
<li><b>自宅の庭に埋める</b>：お骨にしてから埋めると、においの心配が少なくなります。自分の土地だけにします。</li>
<li><b>人のお墓に一緒に納める</b>：霊園や寺院の決まりによって、できるところとできないところがあります。お墓の管理者に確かめてください。</li>
</ul>
<p>納骨は、四十九日や一周忌などの区切りに合わせる方もいれば、しばらく手元に置く方もいます。決まりはないので、家族が納得できるときに決めて大丈夫です。</p>"""))
    S.append(("check", "民間のペット葬儀・霊園に頼むときに確かめること", """
<ul>
<li>料金に何が含まれるか（火葬・骨つぼ・お迎え・休日や夜の料金など）。あとから足される料金がないか。見積もりは書いたもの（メールなど）でもらう</li>
<li>料金が体重で決まるとき、どの重さの区切りになるか</li>
<li>火葬の方法（合同／個別／立ち会い）と、お骨が返ってくるか</li>
<li>一緒に入れられるもの（お花・手紙・おやつなど）と、入れられないもの（プラスチック・金属・厚い布など）</li>
<li>霊園・納骨堂に納めるときの年ごとの管理料と、やめるときの扱い</li>
<li>家まで来る火葬の車のときは、どこで火葬するか（近所への配慮）</li>
<li>ペット霊園の設置に市の許可がいる地域もあります（京都市・新潟市・秋田市・佐賀市・相模原市・堺市などに決まりがあります）</li>
</ul>
<p class="emg-tips-note">下の都道府県ごとの一覧には、民間のペット火葬場・霊園・納骨堂の一部も載せています（公式サイトに書いてある情報です。おすすめや順位ではありません）。</p>"""))
    S.append(("loss", "ペットロスのつらさと相談先", """
<p>家族として暮らしてきた子を亡くした悲しみは、とても大きなものです。涙が止まらない、もっとできることがあったのではと自分を責めてしまう、何も手につかない。どれも、多くの飼い主さんが経験する自然な気持ちです。</p>
<ul>
<li>家族や友人、同じようにペットを見送った人に、思い出や気持ちを話してみる</li>
<li>写真を整理したり、手紙を書いたりして、気持ちを形にする</li>
<li>かかりつけの動物病院に、最後のころの様子を聞いてもらう</li>
<li>無理に忘れようとしたり、すぐに次の子を迎えようとしたりしなくて大丈夫です</li>
</ul>
<p>眠れない・食べられない日が続くなど、つらさが強いときは、ひとりで抱えこまずに相談してください。厚生労働省の<a href="https://www.mhlw.go.jp/mamorouyokokoro/" target="_blank" rel="noopener">まもろうよ こころ</a>では、電話・SNSで話を聞いてもらえる窓口が紹介されています。</p>"""))
    S.append(("car", "火葬場・霊園まで連れて行く車がないとき", """
<p>市の施設や霊園へ持ち込むときに車がない場合は、自治体の引き取りや、民間のお迎えを使えることがあります。</p>
<p>体調の悪い子を病院に連れて行きたいときは、<a href="/hospital/">条件でさがす動物病院</a>や<a href="/emergency/">緊急のときの連絡先</a>もご覧ください。</p>"""))

    toc = '<nav class="tip art-toc" aria-label="このページの目次"><b>このページで分かること</b><ol>' + "".join(
        f'<li><a href="#{i}">{e(h)}</a></li>' for i, h, _ in S) + '<li><a href="#list">都道府県ごとの自治体の受け付けと、民間のペット火葬場・霊園</a></li><li><a href="#faq">よくある質問</a></li></ol></nav>'
    more = {"first": "pet-died-first", "kinds": "pet-cremation-types", "price": "pet-cremation-city", "todoke": "pet-death-procedures", "kuyou": "pet-memorial", "loss": "pet-loss"}
    gt = {g["slug"]: g["title"] for g in SOUGI_GUIDES}
    def _more(i):
        return f'<p>くわしくは：<a href="/guide/{more[i]}/">{e(gt[more[i]])}</a></p>' if i in more else ""
    art = toc + "".join(f'<h2 id="{i}">{e(h)}</h2>{b}{_more(i)}' for i, h, b in S)
    faq_html = "".join(f"<dt>{e(q)}</dt><dd>{e(a)}</dd>" for q, a in FAQ)
    def _sv(val):
        return sum(1 for f in F["facilities"] if val in (f.get("services") or []))
    def _kd(val):
        return sum(1 for f in F["facilities"] if val in (f.get("kinds") or []))
    sougi_stats = ('<div class="emg-tips"><h4>全国のペット葬儀・火葬・霊園のデータ</h4><dl>'
      f'<dt>掲載数</dt><dd>民間のペット火葬場・霊園・納骨堂は、全国{len(F["facilities"])}か所です。</dd>'
      f'<dt>火葬の方法</dt><dd>個別火葬に対応する施設は{_sv("個別火葬")}か所、立ち会い火葬ができる施設は{_sv("立ち会い火葬")}か所、自宅に来る訪問火葬の施設は{_sv("訪問火葬")}か所です。</dd>'
      f'<dt>その後の供養</dt><dd>納骨ができる施設は{_sv("納骨")}か所、霊園がある施設は{_kd("霊園")}か所です。</dd>'
      '</dl><p class="emg-tips-note">件数は、各施設でできることの一覧（公式サイトの記載から整理した項目）に、その項目がある施設だけを数えています。対応の実際は施設にご確認ください。</p></div>')

    ld = '<script type="application/ld+json">\n' + json.dumps([
      {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "ペットタクシー予約窓口", "item": SITE + "/"},
        {"@type": "ListItem", "position": 2, "name": "ペットが亡くなったら", "item": url}]},
      {"@context": "https://schema.org", "@type": "Article", "headline": "ペットが亡くなったら｜まずすること・火葬の種類と料金・死亡届・自治体の受付",
       "description": DESC, "datePublished": PUBLISHED, "dateModified": MODIFIED, "mainEntityOfPage": url, "inLanguage": "ja",
       "author": {"@type": "Organization", "name": "ペットタクシー予約窓口", "url": SITE + "/"},
       "publisher": {"@type": "Organization", "name": "ペットタクシー予約窓口", "url": SITE + "/"}},
      {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in FAQ]}],
      ensure_ascii=False, indent=1) + "\n</script>"
    css = CSS
    return ctx["head"](TITLE, DESC, url, ld) + f"""
{css}
<main>
<section class="area-hero">
  <div class="wrap">
    <nav class="crumb" aria-label="パンくずリスト"><a href="/">ペットタクシー予約窓口</a> › ペットが亡くなったら</nav>
    <h1><small>ペットが亡くなったときの手順・料金と自治体の受付</small>ペット葬儀・火葬・霊園を探す</h1>
    <p class="lede">あわてなくて大丈夫です。お住まいの都道府県をえらぶと、近くのペット火葬場・霊園と市区の受け付けが出ます。まずすることは<a href="#after">下の記事</a>に。</p>
  </div>
</section>
<section style="padding-top:8px">
  <div class="wrap">
    <div class="emg">
      <h2 id="list" class="sh" style="scroll-margin-top:90px">近くのペット火葬場・霊園と、市区の受け付けをさがす</h2>
      <p class="emg-free">並びは順位ではなく、市区町村の順です。料金は変わることがあるので、公式サイトでご確認ください。市区の受け付けは県庁所在地と政令指定都市の分で、ほかの市町村はお住まいの市町村のサイトでご確認ください。</p>
      <div class="f"><label for="hospPref">都道府県でしぼりこむ</label><select id="hospPref">{ctx["emg_opts"]}</select></div>
      {FC.chips(e, FC.SOUGI_CHIPS)}
      <details class="emg-tips" id="fit-farewell">
        <summary>うちの子に合う火葬・霊園の選び方</summary>
        <dl>
          <dt>お骨を連れて帰りたい、家族で見送りたい</dt><dd>返骨のある個別火葬が候補です。火葬に立ち会えるか、家族でお骨を拾えるかは別々に確かめます。<a href="/guide/pet-cremation-types/">火葬の種類と料金</a></dd>
          <dt>車がない、体が大きくて運びにくい</dt><dd>自宅近くで見送れる訪問火葬と、お迎え後に施設で火葬する方法があります。体重と体の長さを伝え、炉に入る大きさか、ご自宅からの搬送を手伝ってもらえるかを確認します。うさぎ・鳥などは動物の種類と、お骨を拾えるかも聞きます。<a href="/guide/pet-cremation-visit/">訪問火葬</a>・<a href="/guide/pet-cremation-large-dog/">大型犬の火葬</a></dd>
          <dt>費用を抑えたい、お骨は持ち帰らなくてよい</dt><dd>自治体の受け付けと民間の合同火葬を比べます。自治体によって持ち込みと引き取り、返骨の有無、対象となる住民が異なります。<a href="/guide/pet-cremation-city/">市区町村に頼むとき</a></dd>
          <dt>火葬は済んでいて、納骨先だけ探したい</dt><dd>ほかの施設で火葬したお骨も受け入れるかを先に確認します。個別で納めたい場合は、契約期間・更新料と、将来お骨を取り出せるか。合同を選ぶ場合は、ほかの子のお骨と一緒に納めるかを聞いておきます。<a href="/guide/pet-memorial/">霊園・納骨堂と手元供養の違い</a></dd>
        </dl>
      </details>
      {body}
      {sougi_stats}
      <div class="emg-tips" id="faq"><h4>よくある質問</h4><dl>{faq_html}</dl></div>
      {FC.biz(e, "ペット葬儀・火葬・霊園")}
      <p class="emg-note">{e(J["checked"])}時点の、各自治体の公式ページに書いてある情報です。受け付けの方法や費用は変わることがあるので、必ずリンク先でご確認ください。掲載の内容の誤りは、<a href="/contact/">お問い合わせ</a>からお知らせください。</p>
    </div>
  </div>
</section>
<section style="padding-top:8px">
  <div class="wrap"><article class="art"><h2 class="sh" id="after" style="margin-top:0">お別れのときに知っておきたいこと</h2>
    {art}
  </article></div>
</section>
<section style="padding-top:0">
  <div class="wrap">
    <div class="sh"><h2>くわしい記事</h2><p>することを、記事でくわしく順番に説明しています。</p></div>
    <ul class="other">{"".join(f'<li><a href="/guide/{e(g["slug"])}/">{e(g["title"])}</a></li>' for g in SOUGI_GUIDES)}</ul>
    <div class="sh"><h2>ほかの窓口の案内</h2><p>ペットのことで自治体に相談したいときの窓口や、動物病院の一覧もまとめています。</p></div>
    <ul class="other"><li><a href="/jichitai/">ペットの迷子・犬の登録・引取りの窓口</a></li><li><a href="/hospital/">条件でさがす動物病院</a></li><li><a href="/emergency/">緊急のときの連絡先</a></li><li><a href="/guide/">ペットの移動ガイド</a></li></ul>
    {ctx["area_links"]()}
  </div>
</section>
</main>
{prefkeep.LIST_JS}
<script src="/reviews.js" defer></script>
{FC.SCRIPT}
""" + ctx["foot_noband"]()


def review_rows():
    """口コミの場所を探すことば（booking/Code.gs の EMG_REVIEWS に足す）。Nori 2026-11-08「グーグルのやつ、つけといて。各社のね」"""
    return [f for f in F["facilities"] if f.get("review_query")]


def urls(SITE):
    return [f"{SITE}/{SLUG}/"]


def write_all(ROOT, ctx):
    os.makedirs(os.path.join(ROOT, SLUG), exist_ok=True)
    open(os.path.join(ROOT, SLUG, "index.html"), "w", encoding="utf-8").write(render(ctx))
