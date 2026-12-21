"""動物病院を「自分の条件で」さがす欄（/hospital/ と、その下の条件・県・市区町村のページで共通）。

Nori 2026-11-15「このページひどすぎ」「自分の条件で探せるようにして」「自分にあった病院を見つけたいんじゃないの？」
「この見せ方なら犬猫が対象じゃないように見える」「このフィルター、ほとんどフィルターできなくない？もっとあるでしょ」

- 全部の病院（夜間・救急／往診／猫専門／エキゾチック／大型犬の設備／獣医師会の一覧のふつうの病院）を県ごとの JSON
  （/hospital/data/<県>.json）にまとめ、/hosp.js が選んだ条件に合う病院をその場でカードに並べる。
- 選ぶ欄は1つの箱。場所（県→市区町村）・うちの子（犬・猫も含めて）・いつ・病院の種類・診療科目・設備とサービスを、
  すべて同じ形のボタンで選ぶ。ボタンは、その県のデータで1院以上に当てはまるものだけ出す。
- 書いてあることだけで判定する。書いていない病院は外さず「書いていないので要確認」として後ろに並べる。
  犬・猫は書いていなくても診る（「猫だけ」「犬だけ」とはっきり書く病院だけ外す）。
- 電話番号・順位・おすすめは出さない。並び順は合う順→市区町村の順。
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))

# うちの子（犬・猫も出す。犬・猫はほぼ全院なので、例外の動物を追加の選択肢として並べる）
ANIMALS = [("dog", "犬"), ("cat", "猫"), ("rabbit", "うさぎ"), ("hamster", "ハムスター・モルモット"), ("ferret", "フェレット"),
           ("bird", "鳥"), ("reptile", "爬虫類"), ("fish", "魚")]
_AN_RX = {"rabbit": r"うさぎ|ウサギ|兎", "hamster": r"ハムスター|モルモット|チンチラ|デグー|ラット|マウス|リス",
          "ferret": r"フェレット", "bird": r"鳥|インコ|オウム|文鳥|トリ", "reptile": r"爬虫|は虫|カメ|亀|トカゲ|ヘビ|蛇|リクガメ",
          "fish": r"魚"}
# いつ（open＝いま受付中。曜日で変わらない受付時間 t と休診の文から hosp_find.js がその場で判定する）
WHEN = [("open", "いま受付中"), ("night", "夜間・救急"), ("h24", "24時間"), ("late", "19時以降も"), ("early", "朝9時前から"),
        ("sat", "土曜も"), ("sun", "日曜も"), ("hol", "祝日も"), ("nohol", "年中無休"), ("nolunch", "昼休みなし")]
# 病院の種類・こんなとき
KIND = [("visit", "家に来てくれる（往診）"), ("catspec", "猫専門"), ("exospec", "うさぎ・鳥などの専門"),
        ("catroom", "猫用の待合室"), ("noresv", "予約なしでも"), ("resv", "予約できる"),
        ("refer", "二次診療（紹介で診る）"), ("second", "セカンドオピニオン")]
# 設備・サービス
SVC = [("park", "駐車場"), ("card", "カード払い"), ("ins", "ペット保険が使える"), ("hotel", "ペットホテル"), ("trim", "トリミング"),
       ("school", "しつけ教室・パピークラス"), ("ct", "CT・MRI")]
# 症状・お悩みから探す（飼い主さんの言葉 → 診療科目。科目は公式サイトの文から depts_of が決めたものだけを見る）
# しこり・できもの（Nori 2026-11-30「8歳ラブの後頭部に親指大の固いしこり」）＝腫瘍科か、細胞診・生検を公式サイトに書いている病院（lump。tools/hosp_onc.json）
SYMPTOMS = [("しこり・できもの", ["腫瘍科", "lump"]), ("吐く・下痢", ["消化器科"]), ("皮膚のかゆみ", ["皮膚科"]), ("咳", ["呼吸器科", "循環器科"]),
            ("歩き方がおかしい", ["整形外科", "神経科"]), ("目・耳の異常", ["眼科", "耳鼻科"]),
            # データに「内科」という科目は無い（2026-11-24 実測）。元気・食欲の相談先として実在する科目だけを当てる
            ("元気・食欲がない", ["消化器科", "内分泌科", "腎臓・泌尿器"])]
# 大型犬の体重（Nori 2026-11-30「動物病院のフィルターに大型犬可をいれたい。25kg-35kg. 35-45kg, 45以上とか」）。
# 公式サイト・獣医師会の一覧の文だけで決める。書いていない病院は合わない（不明とは出さない）。全国で3院より少ない帯はボタンを出さない
BIG = [("l25", "25〜35kg"), ("l35", "35〜45kg"), ("l45", "45kg以上")]
BIG_MIN = 3
LABEL = dict(ANIMALS + WHEN + KIND + SVC + [(k, "大型犬" + v) for k, v in BIG])
LABEL.update({"y:" + n: n for n, _ in SYMPTOMS})  # /hosp.js には入れない（JS は k.slice(2) で同じ名前を出す。24KB の上限）


def _t(*xs):
    return " ".join(str(x) for x in xs if x)


def _facts(h, *keys):
    return " ".join(f["v"] for f in h.get("facts", []) if any(k in f["k"] for k in keys))


def _times(s):
    """「9:00〜12:00」「8時30分〜13時」などから (始め, 終わり) の分を取り出す。"""
    out = []
    for m in re.finditer(r"(\d{1,2})(?::(\d{2})|時(\d{1,2})?分?)?\s*[〜~～\-－]\s*(?:翌)?(\d{1,2})(?::(\d{2})|時(\d{1,2})?分?)?", s):
        a = int(m.group(1)) * 60 + int(m.group(2) or m.group(3) or 0)
        b = int(m.group(4)) * 60 + int(m.group(5) or m.group(6) or 0)
        if "翌" in m.group(0) or b < a: b += 24 * 60
        if 0 <= a <= 24 * 60: out.append((a, b))
    return out


def _tels():
    """夜間・救急の病院の電話番号（night_hospital_facts.json の tel・tel_src。公式サイトにある番号だけ）。"""
    import json as _j
    try: its = _j.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "night_hospital_facts.json"), encoding="utf-8"))["items"]
    except Exception: return {}
    return {x["id"]: x for x in its if x.get("tel") and x.get("tel_src") and not x.get("closed")}
_TEL = _tels()

def has_detail(h):
    """この病院に、一覧ページより詳しい項目（時間・動物・設備・支払いなど）があるか。ないなら「診療内容の詳細」は出さない。"""
    return any(h.get(k) for k in ("hours", "closed", "animals", "spec", "services", "pay", "facts", "depts"))


_MORE_FACTS = ("診療科目", "設備", "駐車場", "支払い方法", "動物保険", "予約のしかた", "最寄り駅", "アクセス")


def more_rows(h):
    """カードに出していない、この病院だけの項目（[ラベル, 値] の並び）。公式サイト・獣医師会の一覧に書いてあることだけ。"""
    rows = []
    dp = "・".join(h.get("depts") or [])
    if dp: rows.append(["診療科目", dp])
    sv = h.get("services") if isinstance(h.get("services"), str) else ""
    pk = re.search(r"駐車場(\d+)台", sv)
    pk = f"{pk.group(1)}台" if pk else next((x for x in sv.split("・") if "駐車場" in x or "パーキング" in x), "")
    if pk: rows.append(["駐車場", pk])
    other = "・".join(x for x in sv.split("・") if x and "駐車場" not in x and "パーキング" not in x)
    if other: rows.append(["ほかにしていること", other])
    if isinstance(h.get("pay"), str) and h["pay"]: rows.append(["お支払い", h["pay"]])
    if isinstance(h.get("note"), str) and h["note"]: rows.append(["予約", h["note"]])
    bq = _bigq(h.get("url")).get("q")  # 大型犬の受け入れ（公式サイトの文。体重でしぼったときの根拠）
    if bq: rows.append(["大型犬", bq[0][:120]])
    oq = oncq(h.get("url")).get("q")  # 腫瘍・検査・二次診療（公式サイトの文。しこり・CT・二次診療でしぼったときの根拠）
    if oq: rows.append(["腫瘍・検査", "。".join(oq[:2])[:160]])
    have = " ".join(v for _, v in rows)
    for f in h.get("facts") or []:
        if f.get("k") in _MORE_FACTS and f.get("v") and f["v"] not in have:
            rows.append([f["k"], f["v"][:160]]); have += " " + f["v"]
    return rows


# 大型犬の受け入れの書き方（行ごとに見る。料金・病気・ホテル・トリミングの行は根拠にしない）
_BIG_NOISE = re.compile(r"円|料金|シャンプー|トリミング|ホテル|病気|なりやすい|かかりやすい|発症|胃捻転|胃拡張|形成不全|フィラリア|予防薬")
_BIG_NO45 = re.compile(r"超大型犬[^。、]{0,8}(不可|受け入れ(が)?できません|受け入れていません|お断り|対応していません|対応しておりません)")
_BIG_OK45 = re.compile(r"超大型犬(も|用|専用|対応|向け|・大型|の(入院|受診|診察)|でも|にも|まで|が(入れ|乗れ|\d))|から超大型犬|～超大型犬まで|〜超大型犬まで")
_BIG_OK = re.compile(r"(?<![肥超])大型犬(用|専用|対応|向け)|(?<![肥超])大型犬(でも|まで|も|にも)[^。]{0,20}(入院|対応|診|乗|利用|広|可能|OK|大丈夫|入れ|使え|撮影|楽|安心)"
                     r"|から大型犬まで|(?<![肥超])大型犬の(診察|入院|ための|手術)|大型のわんちゃんの診療|(?<![肥超])大型犬(や|の方|の飼い主)[^。]{0,25}(連れ|通院|往診|ご自宅)"
                     r"|大型犬(OK|ＯＫ|可|歓迎)|大型犬が(入れ|乗れ|乗りやすい|来やすい)")
_BIG_SMALL = re.compile(r"小型犬(のみ|だけ|専門)|(?<![肥超])大型犬[^。、]{0,6}(不可|お断り|できません|対応していません)")
_BIG_LIM = re.compile(r"(\d{2})\s*(?:kg|ｋｇ|キロ)\s*(?:以上|を超える|超|より大きい)[^。]{0,16}(?:不可|お断り|できません|受け入れていません)")


def big_lines(t):
    """大型犬の受け入れを書いている行だけ（料金などの行は外す）。"""
    out = []
    for l in re.split(r"[。\n]", t or ""):
        if _BIG_NOISE.search(l): continue
        if _BIG_NO45.search(l) or _BIG_OK45.search(l) or _BIG_OK.search(l) or _BIG_SMALL.search(l) or _BIG_LIM.search(l): out.append(l.strip())
    return out


_BIGQ = None


def _bigq(url):
    """公式サイトから読んだ、大型犬の受け入れの文（tools/hosp_big.json。tools/hosp_big.py が作る）。"""
    global _BIGQ
    if _BIGQ is None:
        try: _BIGQ = json.load(open(os.path.join(HERE, "hosp_big.json"), encoding="utf-8"))["items"]
        except Exception: _BIGQ = {}
    return _BIGQ.get(url or "") or {}


def big_text(h):
    """大型犬の受け入れ・設備を書いている文（料金の文は入れない）。"""
    return "。".join(big_lines(_t(h.get("spec"), h.get("animals"), h.get("services"),
              _facts(h, "大型犬", "対象の動物", "診る動物", "設備", "入院", "診察", "受け入れ", "体重")) + "。" + "。".join(_bigq(h.get("url")).get("q", []))))


# 腫瘍・検査・二次診療の書き方（公式サイトの文。tools/hosp_onc.json。tools/hosp_onc.py が site_snap の結果から作る。2026-11-30）
_ONC = re.compile(r"腫瘍(科|外科|内科|認定医|学)|がん(の)?(診療|治療|専門|相談|外来)|癌(の)?(診療|治療)|抗がん剤|化学療法|放射線治療|腫瘍(の|を)?(診療|治療|摘出|切除)|がん認定医")
_LUMP = re.compile(r"細胞診|針生検|生検|しこり[^。]{0,12}(検査|診察|ご相談|調べ)")
_CT = re.compile(r"(?<![A-Za-z])(CT|ＣＴ|MRI|ＭＲＩ)(?![A-Za-z])[^。、]{0,8}(検査|装置|スキャン|撮影|完備|導入|を備|設備|室|料金)|マルチスライス|列CT|列ＣＴ")
_CT_OUT = re.compile(r"紹介|提携|連携|外部|他院|大学|専門施設|二次診療施設|ご案内します|など")
_REFER = re.compile(r"(当院|当センター|当病院|私たち)[^。]{0,40}(二次診療|2次診療|二次医療|紹介(制|診療|状))|二次診療(病院|センター)(です|として)|紹介制|紹介状(が必要|をお持ち|をご持参|が必須)|(かかりつけ|主治医)(の)?(獣医師|動物病院|先生|病院)?(から|より)の(ご)?紹介")
_REFER_OUT = re.compile(r"(へ|に|を)(ご)?(紹介|搬送)|ご紹介(します|いたします)|紹介(します|いたします|させて)|連携|提携|協力|所属|実績|研修|必要なく|不要|おすすめ|施設(へ|に|を)|担当してきました|勤務")
_SECOND = re.compile(r"セカンドオピニオン")
_SECOND_NO = re.compile(r"セカンドオピニオン[^。]{0,12}(受け付けて(い|お)りません|行っていません|お断り|できません)")


def onc_lines(t):
    """腫瘍・細胞診・CT・二次診療・セカンドオピニオンを書いている行と、その印。"""
    out = []
    for l in re.split(r"[。\n]", t or ""):
        l = l.strip(); tg = set()
        if not l or len(l) > 200: continue
        if _ONC.search(l): tg.add("onc")
        if _LUMP.search(l): tg.add("lump")
        if _CT.search(l) and not _CT_OUT.search(l): tg.add("ct")
        if _REFER.search(l) and not _REFER_OUT.search(l): tg.add("refer")
        if _SECOND.search(l) and not _SECOND_NO.search(l) and not re.search(r"他院", l): tg.add("second")
        if tg: out.append((l, tg))
    return out


_ONCQ = None


def oncq(url):
    """公式サイトから読んだ腫瘍・検査・二次診療の文と印（tools/hosp_onc.json）。"""
    global _ONCQ
    if _ONCQ is None:
        try: _ONCQ = json.load(open(os.path.join(HERE, "hosp_onc.json"), encoding="utf-8"))["items"]
        except Exception: _ONCQ = {}
    return _ONCQ.get(url or "") or {}


def big_of(h, large_tag=False):
    """大型犬の体重の帯（y＝合う・n＝はっきり合わない）。公式の文に書いてあることだけ。
    25〜35kg＝大型犬OK・大型犬の設備あり／35〜45kg＝同じで「超大型犬は不可」「40kg以上は不可」がない／45kg以上＝超大型犬もOK。
    「事前に相談」は受けるという書き方なので外さない。"""
    t = big_text(h)
    y, n = set(), set()
    if _BIG_SMALL.search(t) and not _BIG_OK.search(t): return y, {"l25", "l35", "l45"}
    ok45, no45 = bool(_BIG_OK45.search(t)), bool(_BIG_NO45.search(t))
    big = large_tag or ok45 or no45 or bool(_BIG_OK.search(t))  # 「超大型犬は不可」は、大型犬までは受けるという書き方
    lim = [int(m.group(1)) for m in _BIG_LIM.finditer(t)]
    lim = min(lim) if lim else None
    if not big: return y, n
    if lim is not None and lim < 35: return y, {"l25", "l35", "l45"}
    y.add("l25")
    if no45 or (lim is not None and lim < 45): n.update(("l35", "l45"))
    else: y.add("l35")
    if ok45 and not no45 and lim is None: y.add("l45")
    return y, n - y


def record(h, pref, tags, depts_of):
    """1院を検索用の短い形にする。y＝書いてある（合う）、n＝はっきり合わない。どちらにもない項目は「書いていない」。"""
    y, n = set(tags), set()
    hours = _t(h.get("hours"), _facts(h, "診療時間", "受付時間", "夜間・時間外"))
    closed = h.get("closed") if isinstance(h.get("closed"), str) else ""
    closed = _t(closed, _facts(h, "休診日"))
    animals = h.get("animals") or _facts(h, "対象の動物", "診る動物")
    spec = _t(h.get("spec"))
    svc = _t(h.get("services"), _facts(h, "設備", "駐車場", "猫にやさしい工夫", "大型犬のための設備"))
    pay = _t(h.get("pay"), _facts(h, "支払い方法"))
    resv = _t(_facts(h, "予約のしかた"), hours)
    every = _t(hours, closed, animals, spec, svc, pay)
    # 動物：犬・猫は「だけ」とはっきり書く病院だけ外す
    a_txt = re.sub(r"[（(][^）)]*対象外[^）)]*[）)]|魚類・昆虫は対象外|[^。、・]*は(診療し|診)ない[^。、]*", "", animals)
    only_cat = "cat" in tags and "catspec" in y or re.search(r"猫(のみ|だけ|専門)", spec + animals)
    only_dog = re.search(r"犬(のみ|だけ)", animals) and not re.search(r"猫", re.sub(r"犬(のみ|だけ)", "", animals))
    if only_cat: n.add("dog"); y.add("cat")
    elif only_dog: n.add("cat"); y.add("dog")
    elif h.get("blank") and not (animals or spec or tags): pass  # blank=1（動物・時間などを未確認のまま足した病院）は、犬・猫を「書いてある」にしない（不明のまま。2026-11-27）
    else: y.update(("dog", "cat"))
    for k, rx in _AN_RX.items():
        if re.search(rx, a_txt): y.add(k)
    if re.search(r"小動物|小型哺乳|エキゾチック", a_txt + spec): y.update(("rabbit", "hamster", "ferret"))
    if re.search(r"エキゾチック", a_txt + spec): y.update(("bird", "reptile"))
    if animals and not re.search(r"など|ほか|その他|相談|エキゾ|小動物", animals):
        for k in ("rabbit", "hamster", "ferret", "bird", "reptile", "fish"):
            if k not in y: n.add(k)
    if only_cat:
        for k in ("rabbit", "hamster", "ferret", "bird", "reptile", "fish"): n.add(k) if k not in y else None
    if re.search(r"魚類[^。]*対象外|魚[^。]*診ない", animals): n.add("fish")
    # いつ
    ts = _times(hours)
    if re.search(r"24時間", hours + spec): y.update(("h24", "late", "early"))
    if ts:
        if max(b for a, b in ts) > 19 * 60: y.add("late")
        else: n.add("late") if "night" not in y and "h24" not in y else None
        if min(a for a, b in ts) < 9 * 60: y.add("early")
        elif "h24" not in y: n.add("early")
        if len(ts) == 1 and ts[0][1] - ts[0][0] >= 7 * 60 and not re.search(r"・\d|、\d", hours.split("（")[0]): y.add("nolunch")
        elif len(ts) >= 2 and "h24" not in y: n.add("nolunch")
    if "night" in y: y.add("late")
    if re.search(r"年中無休|休診日なし|休みなし|無休", every): y.update(("nohol", "sat", "sun", "hol"))
    if closed or re.search(r"休", hours):
        cl = closed + " " + " ".join(re.findall(r"[（(]([^）)]*休[^）)]*)[）)]", hours))
        # 「土曜日・祝日」の「日・」を日曜とまちがえない（2026-12-20：伊奈獣医科など、日曜も診る病院が「日曜も」で外れていた）
        if re.search(r"日曜(?!と祝日の午後|・祝日の午後|の午後)|(?<![月火水木金土]曜)日・|・日(?!本)|日祝|^日$|、日", cl) and not re.search(r"日曜[^、・]*午後", cl): n.add("sun")
        elif closed: y.add("sun")
        if re.search(r"土曜(?!午後|の午後)|土・|・土", cl): n.add("sat")
        elif closed: y.add("sat")
        if re.search(r"祝", cl) and not re.search(r"祝日の午後|祝の午後|祝日午後", cl): n.add("hol")
        elif closed: y.add("hol")
        if closed: n.add("nohol") if "nohol" not in y else None
    # 種類
    if re.search(r"猫専用の待合|猫専用待合|猫だけの待合|猫用の待合|待合室を分け|犬と猫の待合室", svc): y.add("catroom")
    if "catspec" in y: y.add("catroom")
    if re.search(r"予約制|完全予約", resv): n.add("noresv"); y.add("resv")
    if re.search(r"予約なし|予約不要|予約の必要はありません|順番", resv): y.add("noresv")
    if re.search(r"予約(?!制)|ネット予約|WEB予約|Web予約|電話予約", resv): y.add("resv")
    # 設備・サービス
    if re.search(r"駐車場(\d+台|あり)|駐車場がある|提携(の)?(コイン)?(駐車場|パーキング)|専用駐車", svc + every): y.add("park")
    if re.search(r"駐車場なし|駐車場はありません", svc + every): n.add("park"); y.discard("park")
    # カード可否は文ごとに見る（支払いの文に「保険の窓口精算はできない」など別項目の否定が混ざると誤判定するため。2026-11-24）
    for s in re.split(r"。", pay):
        if re.search(r"カード|クレジット|キャッシュレス|電子マネー|QR", s):
            (n if re.search(r"不可|使えない|できない|ご利用いただけません", s) else y).add("card")
    # ペット保険：支払いの文と「動物保険」の項目だけを見る。窓口精算・保険会社名（アニコム等）も根拠にする。
    # 「窓口精算はできない／なし」など、はっきり使えないと書いてある病院は付けない（保険証の持参だけでは付けない）
    inst = _t(pay, _facts(h, "動物保険"))
    if re.search(r"ペット保険|動物保険|窓口精算|窓口で精算|窓口払い|アニコム|アイペット", inst) and not re.search(
            r"窓口精算は(なし|できません|できない|使えない|不可)|窓口精算でき(ません|ない)|精算は(できません|できない|なし|なく)|精算でき(ません|ない)|ペット保険は(使えない|使えません|不可|対象外)|保険は使え(ない|ません)|対応していません", inst): y.add("ins")
    if re.search(r"ペットホテル|ホテル|預かり", h.get("services", "") + svc): y.add("hotel")
    if re.search(r"トリミング", h.get("services", "") + svc): y.add("trim")
    if re.search(r"しつけ|パピークラス|パピー教室", h.get("services", "") + svc): y.add("school")
    oq = oncq(h.get("url"))
    dps = depts_of(_t(" ".join(h.get("depts") or []), spec, svc))
    if "onc" in oq.get("tags", []) and "腫瘍科" not in dps: dps.append("腫瘍科")  # 公式サイトに腫瘍の診療を書いている
    if re.search(r"CT|MRI", every + " ".join(h.get("depts") or [])): y.add("ct")
    # 分院は本院と同じ公式サイトのことが多いので、院内の設備（CT）と二次診療は本院の文として分院には付けない
    y.update(t for t in oq.get("tags", []) if t in ("lump", "second") or (t in ("ct", "refer") and "分院" not in h.get("name", "")))
    r = {"n": h["name"], "c": h.get("city", ""), "u": h.get("url", "")}
    import cardphoto  # 使ってよいと確かめた写真（tools/photos.json）があれば、カードの上に出す（Nori 2026-11-16）
    _ph = cardphoto.hosp_photo(h)
    if _ph: r["ph"] = _ph
    if h.get("addr"): r["ad"] = h["addr"]
    hv = h.get("hours") or _facts(h, "診療時間", "受付時間")
    if hv: r["h"] = hv
    # いま受付時間か（曜日で変わる書き方の病院は出さない）
    if ts and not re.search(r"[月火水木金土日祝]|平日|曜", hours.split("（")[0]) and not re.search(r"曜|平日|土|日祝", hv or ""):
        r["t"] = [[a, b] for a, b in ts]
    elif "h24" in y and re.search(r"^24時間", hv or ""): r["t"] = [[0, 1440]]
    if closed.strip(): r["x"] = closed.strip()
    if animals: r["a"] = "・".join(dict.fromkeys(x for x in re.split(r"[・、,\s]+", animals) if x))
    if h.get("area"): r["ar"] = h["area"]
    st = _facts(h, "最寄り駅", "アクセス", "行き方")
    if st: r["st"] = st[:120]
    if dps: r["d"] = dps
    by, bn = big_of(h, "large" in tags)
    y |= by; n |= bn
    r["y"] = sorted(y); r["no"] = sorted(n - y)
    if __import__("gmap_reviews").has(h.get("id")): r["rv"] = h["id"]  # 口コミ（名前と住所で照らし合わせる。tools/gmap_reviews.py）
    # 電話番号は、公式サイトか獣医師会の一覧にある番号だけ（tel_src つき）。Nori 2026-11-15 判断のカード「出す」
    tl = h if h.get("tel") else _TEL.get(h.get("id"), {})
    if tl.get("tel") and tl.get("tel_src"): r["tel"] = re.sub(r"[^0-9\-]", "", tl["tel"])
    if re.search(r"（[^）]+[都道府県]）$", r["c"]): r["far"] = 1
    return r


def build(ROOT, ctx, CONDS, rows_of, hhref_of, vet_by_pref, vet_page_of, pslug, depts_of):
    """県ごとの JSON を書き、県ごとに使えるボタン（1院以上に当てはまるもの）を返す。"""
    TAG = {"night": "night", "visit": "visit", "cat": "catspec", "exotic": "exospec", "large": "large"}
    per = {}
    for c in CONDS:
        for pf, hs in rows_of(c).items():
            for h in hs:
                key = (pf, h["name"])
                cur = per.setdefault(pf, {}).get(key[1])
                if cur is None:
                    per[pf][key[1]] = {"h": dict(h), "tags": {TAG[c["slug"]]}}
                else:
                    cur["tags"].add(TAG[c["slug"]])
                    for k, v in h.items():
                        if k not in cur["h"] or not cur["h"][k]: cur["h"][k] = v
                        elif k == "facts": cur["h"]["facts"] = cur["h"]["facts"] + [f for f in v if f not in cur["h"]["facts"]]
    for pf, cs in vet_by_pref().items():
        for v in cs:
            cur = per.setdefault(pf, {}).get(v["name"])
            if cur is None: per[pf][v["name"]] = {"h": dict(v), "tags": set()}
            else:
                for k, x in v.items():
                    if k not in cur["h"] or not cur["h"][k]: cur["h"][k] = x
    # 同じ病院の「（時間外の緊急診療）」のような夜間・救急の行と、ふつうの病院の行を1つにまとめる
    # （入間市で同じ病院が2枚出て、市の院数がずれていた。2026-12-20）。夜間のページへのリンクは夜間の行のものを使う
    for pf, m in per.items():
        for k in list(m):
            b = re.sub(r"[（(][^）)]*[）)]$", "", k).strip()
            if b == k or b not in m or not re.search(r"夜間|時間外|救急|緊急", k[len(b):]): continue
            x, y = m[k], m.pop(b)
            if (x["h"].get("city") or "") != (y["h"].get("city") or ""): m[b] = y; continue
            x["tags"] |= y["tags"]
            for kk, v in y["h"].items():
                if kk not in x["h"] or not x["h"][kk]: x["h"][kk] = v
            x["h"]["name"] = b
            m[b] = m.pop(k)
    out_dir = os.path.join(ROOT, "hospital", "data")
    os.makedirs(out_dir, exist_ok=True)
    avail, counts = {}, {}
    src_n = {}
    for m in per.values():
        for x in m.values():
            if x["h"].get("src"): src_n[x["h"]["src"]] = src_n.get(x["h"]["src"], 0) + 1
    for pf, m in per.items():
        recs = []
        for name, x in m.items():
            r = record(x["h"], pf, x["tags"], depts_of)
            # 「くわしく」はこの病院だけのページ（夜間・救急の病院のページ）があるときだけ。市区町村・県の一覧へは飛ばさない
            # （Nori 2026-11-29「診療内容の詳細をおしたらただの一覧ページに遷移します。これ意味ないよね？」）。
            # 一覧のカードにだけあった項目（診療科目の全文・駐車場・ほかにしていること・お支払い・予約）は、カードの中の「くわしく」に入れる
            pg = hhref_of(x["h"])
            if not pg:
                m = more_rows(x["h"])
                if m: r["m"] = m
            # 公式サイトがない病院：獣医師会のその病院だけのページ（ほかの病院と同じURLでないもの）があればそこへ。一覧のページへはつなげない
            if not r.get("u") and x["h"].get("src") and src_n.get(x["h"]["src"]) == 1: r["sr"] = x["h"]["src"]
            home = x["h"].get("pref") or (x["h"].get("prefs") or [pf])[0]
            if "visit" in x["tags"] and home != pf: r["c"] = ""; r["vz"] = 1  # ほかの県のお店から、この県へも来てくれる往診
            if pg: r["pg"] = pg
            recs.append(r)
        recs.sort(key=lambda r: (r.get("far", 0), r.get("vz", 0), r["c"], r["n"]))
        with open(os.path.join(out_dir, pslug[pf] + ".json"), "w", encoding="utf-8") as f:
            json.dump(recs, f, ensure_ascii=False, separators=(",", ":"))
        ys = {}
        for r in recs:
            for k in r["y"] + (["d:" + d for d in r.get("d", [])]): ys[k] = ys.get(k, 0) + 1
        avail[pf] = ys
        counts[pf] = sum(1 for r in recs if not r.get("far"))
    return avail, counts


CSS = """<style id="hfcss">
@media(max-width:640px){.area-hero{padding-bottom:14px!important}.area-hero .lede{font-size:.9rem!important;line-height:1.65!important;margin-bottom:0!important}}
.hf{background:#fff;border:1px solid #efe0d3;border-radius:18px;padding:14px 14px 10px;box-shadow:0 2px 12px rgba(0,0,0,.05);margin:4px 0 14px}
.hf-r{padding:7px 0 6px;border-top:1px solid #f5ebe2}
.hf-r:first-child{border-top:0;padding-top:0}
.hf-l{display:block;font-size:.76rem;font-weight:700;color:#7a6a5e;margin:0 0 5px}
.hf-c{display:flex;flex-wrap:nowrap;gap:6px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;margin:0 -14px;padding:0 14px 2px}
.hf-c::-webkit-scrollbar{display:none}
.hf-c button{flex:0 0 auto;white-space:nowrap}
.hf-p{flex-wrap:wrap;overflow:visible}
.hf-c select{flex:1 1 9em;min-width:0;font-size:.95rem;padding:9px 10px;border-radius:10px;border:1px solid #d9c9bb;background:#fff;color:#2b2622}
.hf-c button{border:1px solid #e3d3c6;background:#fff;border-radius:999px;padding:7px 11px;font-size:.86rem;line-height:1.2;color:#3c2f26;cursor:pointer}
.hf-c button[aria-pressed=true]{background:#e8590c;border-color:#e8590c;color:#fff;font-weight:700}
.hf-c button[data-n]::after,.hf-need button[data-n]::after{content:"（" attr(data-n) "院）"}
.hf-c button.hf-x{display:none}.hf-c.open button.hf-x{display:inline-block}.hf-c.open .hf-mo{display:none}
.hf-w{flex-wrap:wrap;overflow:visible;margin:0;padding:0}
.hf-need{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.hf-need button{border:1px solid #e3d3c6;background:#fff;border-radius:12px;padding:12px 8px;font-size:.95rem;font-weight:700;color:#3c2f26;cursor:pointer}
.hf-need button[aria-pressed=true]{background:#e8590c;border-color:#e8590c;color:#fff}
.hf-go{display:block;width:100%;margin:10px 0 2px;border:0;border-radius:999px;background:#2b2622;color:#fff;font-weight:800;font-size:1rem;padding:13px;cursor:pointer}
.hc-a2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.hc-a2 a{display:flex;align-items:center;justify-content:center;gap:6px;border-radius:12px;padding:11px 6px;font-weight:800;font-size:.92rem;text-decoration:none;background:#2b2622;color:#fff}
.hc-a2 a.l{background:#fff;color:#2b2622;border:1px solid #d9c9bb}
.hc-a2.hc-a1{grid-template-columns:1fr}
.hc-m{margin:8px 0 0;border-top:1px solid #efe6de;padding-top:6px}.hc-m summary{cursor:pointer;font-size:.84rem;font-weight:700;color:#a8410a;padding:4px 0}.hc-m p{margin:4px 0;font-size:.84rem;line-height:1.5;color:#3c3530}.hc-m b{display:inline-block;margin-right:6px;color:#6b5f56;font-weight:700}
.hc-sub{display:block;text-align:center;margin-top:8px;font-size:.84rem;color:#6b5f56}
.hf-c button.hf-mo{border-style:dashed;color:#7a6a5e}
.hf-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:8px;border-top:1px solid #f5ebe2}
.hf-sum{flex:1;margin:0;font-weight:800;font-size:1rem;color:#2b2622}.hf-sum small{font-weight:400;color:#7a6a5e;font-size:.78rem;display:block}
.hf-clear{white-space:nowrap;border:0;background:none;color:#7a6a5e;text-decoration:underline;font-size:.82rem;cursor:pointer}
.hf-list{display:grid;gap:10px;align-items:start}
.hf-h{margin:14px 0 2px;font-size:.88rem;color:#7a6a5e;font-weight:700}
.hc{background:#fff;border:1px solid #efe0d3;border-radius:14px;padding:12px 14px;overflow:hidden}
.hc>.ux-img{position:relative;margin:-12px -14px 10px;aspect-ratio:2/1;overflow:hidden;background:#f4f1ee}.hc>.ux-img img{display:block;width:100%;height:100%;object-fit:cover}.hc>.ux-img span{position:absolute;right:6px;bottom:6px;font-size:.66rem;line-height:1;padding:3px 6px;border-radius:6px;background:rgba(0,0,0,.45);color:#fff}
.hc-n{display:block;font-weight:800;font-size:1.02rem;color:#2b2622;text-decoration:none;line-height:1.35}
.hc-b{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 4px}
.hc-b span{font-size:.74rem;line-height:1.45;padding:2px 8px;border-radius:12px;background:#fff1e6;color:#a8410a;font-weight:700}
.hc-b span.u{background:#f2efec;color:#6b5f56;font-weight:400}
.hc-l{margin:3px 0 0;font-size:.85rem;color:#4a3f37;display:flex;gap:6px;line-height:1.45}
.hc-l i{font-style:normal;flex:0 0 1.2em;text-align:center}
.hc-a{display:flex;flex-wrap:wrap;justify-content:center;gap:2px 16px;margin-top:8px}
.hc-a a,.hc-a .partner-review-open{font-size:.82rem;font-weight:700;padding:4px 0;border:0;background:none;color:#a8410a;text-decoration:none}
.hc-a a.o{background:#e8590c;border-color:#e8590c;color:#fff;font-weight:700}
.hc-a .emg-score{display:contents}.hc-a .partner-score{margin:0}
.hc .review-panel{flex-basis:100%}
.hf-more{display:block;margin:12px auto 0;border:1px solid #e3d3c6;background:#fff;border-radius:999px;padding:9px 18px;font-size:.9rem;cursor:pointer}
.hf-none{background:#fff8f2;border-radius:12px;padding:12px;font-size:.9rem}
.hf-on .hf-static{display:none}
.hf-p .pp-root{flex:1 1 100%;min-width:0}.hf-p input{flex:1 1 100%;min-width:0;font-size:.95rem;padding:9px 10px;border-radius:10px;border:1px solid #d9c9bb}
.hf-det{border-top:1px solid #f5ebe2;padding-top:6px;margin-top:2px}
.hf-det summary{cursor:pointer;font-weight:700;font-size:.88rem;color:#a8410a;padding:6px 0;list-style:none}
.hf-det summary::-webkit-details-marker{display:none}
.hf-det summary::after{display:none!important;content:none!important}
.hf-det summary{background:none!important;box-shadow:none!important;border:0!important}
.hf-det summary::before{content:"＋ "}.hf-det[open] summary::before{content:"－ "}
.hf-det summary span{margin-left:6px;font-size:.78rem;color:#fff;background:#e8590c;border-radius:999px;padding:1px 7px}
.hf-det summary span:empty{display:none}
.hf-alt{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.hf-alt button,.hf-alt a{border:1px solid #e3d3c6;background:#fff;border-radius:999px;padding:7px 11px;font-size:.85rem;color:#3c2f26;text-decoration:none;cursor:pointer}
.pk{display:grid;gap:8px;margin:4px 0 6px}
.pk-h{margin:0 0 2px;font-size:.9rem;font-weight:700;color:#2b2622}
.pk-g{background:#fff;border:1px solid #efe0d3;border-radius:12px;padding:0 12px}
.pk-g summary{cursor:pointer;list-style:none;font-weight:700;font-size:.92rem;color:#2b2622;padding:11px 34px 11px 0;position:relative;display:block}
.pk-g summary::-webkit-details-marker{display:none}

.pk-b{display:flex;flex-wrap:wrap;gap:6px;padding:0 0 12px}
.pk-b button{border:1px solid #e3d3c6;background:#fff;border-radius:999px;padding:7px 11px;font-size:.88rem;color:#3c2f26;cursor:pointer;line-height:1.2}
.pk-b button small{margin-left:4px;font-size:.76rem;color:#6b5f56}
@media (min-width:760px){.hf-list{grid-template-columns:1fr 1fr}.hf-p select{flex:0 0 14em}.hf-p input{flex:1 1 auto}.hf-need{grid-template-columns:repeat(3,1fr)}.hf-c{flex-wrap:wrap;overflow:visible;margin:0;padding:0}}
</style>"""


def _btns(g, items, more_after=None, extra=False):
    x = ' class="hf-x"' if extra else ""
    return "".join(f'<button type="button" data-g="{g}" data-v="{k}" aria-pressed="false"{x}>{lab}</button>' for k, lab in items)


NEED = [("", "指定なし"), ("night", "夜間・救急"), ("sunhol", "日曜・祝日"), ("h24", "24時間"), ("visit", "往診"), ("spec", "専門診療")]


def html(e, emg_opts, depts, preset="", pref="", city="", night_href="/hospital/night/"):
    """さがす欄の箱。最初に見えるのは 地域・動物・診療ニーズ の3つだけ。ほかは「詳しい条件」の中。
    preset＝最初から選んでおく条件（例 night）、pref・city＝最初に選んでおく場所。"""
    d_items = [("d:" + n, n) for n in depts]
    big = [(k, lab) for k, lab in BIG if big_nat().get(k, 0) >= BIG_MIN]
    need = "".join(f'<button type="button" data-need="{k}" aria-pressed="{"true" if (k == preset or (not k and not preset)) else "false"}">{lab}</button>' for k, lab in NEED)
    return (CSS + f'<div class="hf" id="hf" data-hf data-preset="{e(preset)}" data-pref="{e(pref)}" data-city="{e(city)}">'
            # 上の赤い「いま具合が悪いとき」の箱は出さない（Nori 2026-11-16「いらんって言ったよね」。夜間・救急は「どんな病院」のボタンで選ぶ）
            f'<div class="hf-r"><span class="hf-l">どこで探しますか？</span><div class="hf-c hf-p"><select id="hospPref" aria-label="都道府県" hidden>{emg_opts}</select>'
            # 1つの入力で、都道府県（いくつでも）・市区町村・駅の候補を出す（/place.js。Nori 2026-11-16「県とか複数選択」「市町村とかサジェスト」）
            '<div id="hfPlace" class="pp-root"></div></div></div>'
            f'<div class="hf-r"><span class="hf-l">どの動物ですか？</span><div class="hf-c hf-w">{_btns("a", ANIMALS[:3] + [ANIMALS[5]], None)}<button type="button" class="hf-mo">その他</button>{_btns("a", ANIMALS[3:5] + ANIMALS[6:], None, True)}</div></div>'
            f'<div class="hf-r"><span class="hf-l">どんな病院をお探しですか？</span><div class="hf-need">{need}</div></div>'
            # 症状から探す（Nori 2026-11-30「症状から探せるようにして」）：詳しい条件の中ではなく、最初に見える欄に
            f'<div class="hf-r"><span class="hf-l">気になる症状は？</span><div class="hf-c">{_btns("y", [("y:" + n, n) for n, _ in SYMPTOMS])}</div></div>'
            '<details class="hf-det" id="hfDet"><summary>詳しい条件で絞り込む<span id="hfDetN"></span></summary>'
            + (f'<div class="hf-r"><span class="hf-l">大型犬の体重</span><div class="hf-c">{_btns("b", big)}</div></div>' if big else '') +
            f'<div class="hf-r"><span class="hf-l">診療科目</span><div class="hf-c">{_btns("d", d_items)}</div></div>'
            f'<div class="hf-r"><span class="hf-l">病院の種類</span><div class="hf-c">{_btns("k", KIND)}</div></div>'
            f'<div class="hf-r"><span class="hf-l">診療の日・時間</span><div class="hf-c">{_btns("w", WHEN)}</div></div>'
            f'<div class="hf-r"><span class="hf-l">設備・サービス</span><div class="hf-c">{_btns("s", SVC)}</div></div>'
            '</details>'
            '<button type="button" class="hf-go" id="hfGo">この条件で病院を探す</button>'
            f'<div class="hf-foot"><p class="hf-sum" id="hfSum" aria-live="polite">都道府県を選ぶと、合う病院が下に並びます</p><button type="button" class="hf-clear" id="hfClear">条件をクリア</button></div>'
            f'</div><div class="hf-list" id="hfList"></div>')


_BIG_NAT = None


def big_nat():
    """全国で、体重の帯ごとに合う病院の数（3院より少ない帯はボタンを出さない）。データの元のファイルを同じ big_of で数える。"""
    global _BIG_NAT
    if _BIG_NAT is not None: return _BIG_NAT
    hs = []
    try:
        d = json.load(open(os.path.join(HERE, "hospitals.json"), encoding="utf-8"))
        hs += [(x, k == "large") for k in ("visit", "cat", "exotic", "large") for x in d.get(k, [])]
    except Exception: pass
    for fn in ("night_hospital_facts.json", "vet_clinics.json"):
        try:
            d = json.load(open(os.path.join(HERE, fn), encoding="utf-8"))
            hs += [(x, False) for x in (d.get("items") or d.get("clinics") or [] if isinstance(d, dict) else d) if isinstance(x, dict)]
        except Exception: pass
    c, seen = {}, {}
    for x, lg in hs:
        y, _ = big_of(x, lg)
        seen.setdefault(x.get("name"), set()).update(y)
    for ks in seen.values():
        for k in ks: c[k] = c.get(k, 0) + 1
    _BIG_NAT = c
    return c


def near_prefs():
    """都道府県ごとに、県庁所在地が近い県を3つ（結果が少ないときに近くの県の病院も出すため）。"""
    import prefkeep, math
    names = json.loads(prefkeep._PN); ll = json.loads(prefkeep._PL)
    out = {}
    for i, n in enumerate(names):
        d = sorted(((ll[i][0] - p[0]) ** 2 + ((ll[i][1] - p[1]) * math.cos(math.radians(ll[i][0]))) ** 2, names[j]) for j, p in enumerate(ll) if j != i)
        out[n] = [x[1] for x in d[:3]]
    return out


def _pics(ROOT):
    """カードのイメージ写真（uikit.stock と同じ img/stock/<分野>/ の webp）。分野ごとのファイル名の一覧。"""
    import uikit
    out = {}
    for k in ("hospital", "hospital-night"):
        if not uikit.STOCK_ON: out[k] = []; continue
        d = os.path.join(ROOT, "img", "stock", k)
        out[k] = sorted(f for f in os.listdir(d) if f.endswith(".webp")) if os.path.isdir(d) else []
    return out

# 都道府県を地方ごとに（さがす前の「県を選ぶ」ボタンの並び。2026-11-16 一覧が空に見えた見直し）
REGIONS = [("北海道・東北", ["北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県"]),
           ("関東", ["茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県"]),
           ("中部", ["新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県", "静岡県", "愛知県"]),
           ("近畿", ["三重県", "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県"]),
           ("中国・四国", ["鳥取県", "島根県", "岡山県", "広島県", "山口県", "徳島県", "香川県", "愛媛県", "高知県"]),
           ("九州・沖縄", ["福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"])]


def _tight(js):
    """文字列の外だけ、演算子のまわりの空白を詰める（/hosp.js は 24KB まで。2026-12-20 往診の地域の判定を足した分）。"""
    out, i, q = [], 0, None
    ops = (" || ", " && ", " === ", " !== ", " = ")
    while i < len(js):
        ch = js[i]
        if q:
            out.append(ch)
            if ch == "\\": out.append(js[i + 1]); i += 2; continue
            if ch == q: q = None
            i += 1; continue
        if ch in "\"'": q = ch; out.append(ch); i += 1; continue
        if ch == "/" and (not out or "".join(out).rstrip()[-1:] in "(,=:[!&|?{};\n" or "".join(out).rstrip().endswith("return")):
            j, cls = i + 1, False  # 正規表現の中は触らない（/[&<>"]/ の " で文字列と取りちがえないように）
            while j < len(js) and (js[j] != "/" or cls):
                if js[j] == "\\": j += 1
                elif js[j] == "[": cls = True
                elif js[j] == "]": cls = False
                j += 1
            out.append(js[i:j + 1]); i = j + 1; continue
        for op in ops:
            if js.startswith(op, i): out.append(op.strip()); i += len(op); break
        else:
            out.append(ch); i += 1
    return "".join(out)


def write_js(ROOT, avail, pslug, counts=None):
    import prefkeep
    body = open(os.path.join(HERE, "hosp_find.js"), encoding="utf-8").read()
    body = (body.replace("__SLUG__", json.dumps(pslug, ensure_ascii=False, separators=(",", ":")))
                .replace("__LABEL__", json.dumps({k: v for k, v in LABEL.items() if not k.startswith("y:")}, ensure_ascii=False, separators=(",", ":")))
                .replace("__SYM__", json.dumps({"y:" + n: ds for n, ds in SYMPTOMS}, ensure_ascii=False, separators=(",", ":")))
                .replace("__NEAR__", json.dumps(near_prefs(), ensure_ascii=False, separators=(",", ":")))
                .replace("__PICS__", json.dumps(_pics(ROOT), separators=(",", ":")))
                .replace("__REG__", json.dumps([[g, [[pf, (counts or {}).get(pf, 0)] for pf in ps if (counts or {}).get(pf)]] for g, ps in REGIONS], ensure_ascii=False, separators=(",", ":"))))
    # 本体・共通部分ともに行だけのコメント・空白を落とす（/hosp.js は 24KB まで）。
    def lite(src):
        return "\n".join(line.strip() for line in src.split("\n") if line.strip() and not line.strip().startswith("//"))
    js = "// generated: tools/hosp_find.py\n(function(){" + lite(prefkeep.FN + prefkeep.GUESS) + "\n" + lite(body) + "\n})();\n"
    js = __import__("re").sub(r"var NAMES = \[[^\]]*\]", lambda m: m.group(0).replace('", "', '","'), js)  # 県名の並びの空白だけ詰める（/hosp.js は 24KB まで）
    js = _tight(js)
    open(os.path.join(ROOT, "hosp.js"), "w", encoding="utf-8").write(js)
    return len(js.encode())
