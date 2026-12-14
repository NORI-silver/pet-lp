#!/usr/bin/env python3
"""[B] 施設カードの空いている項目を、公式サイトの文から埋める（Nori 2026-11-29「申込みに必要な情報はフィルターに」、coordinator「公式サイトの事実だけ」）。

site_snap.py の結果（crawl-out-<ブランチ>/snap_*.json、`all: true` で読んだページの行）を読み、
まだその項目がない施設にだけ、公式サイトの行をそのまま（短く切って）facts に足す。推測はしない・言いかえない。
足すのは：料金（ホテルは宿泊・1日の料金の行だけ）・営業・受付時間・定休日・送迎・用意するもの・駐車場・お支払い・対象の動物。
「Q」「？」で終わる行（よくある質問の問い）は使わない。数字や文がない行は使わない。

使い方：python3 tools/fill_facts.py <snap.json> [<snap.json> ...] --cat pet-hotel [--dry]
"""
import json, os, re, sys, unicodedata, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
FILES = {"pet-hotel": ("hotels.json", "hotels"), "pet-sitter": ("sitters.json", "sitters"), "rojin-home": ("rojin.json", "homes"), "dog-trainer": ("trainers.json", "trainers"), "trimming": ("grooming.json", "groomers")}
TODAY = __import__("datetime").date.today().isoformat()

YEN = re.compile(r"[¥￥]\s*(\d{1,3}(?:[,，]\d{3})+|\d{3,6})|(\d{1,3}(?:[,，]\d{3})+|\d{3,6})\s*円")
PHONE = re.compile(r"\d{2,4}\s*[-－ー‐]\s*\d{2,4}\s*[-－ー‐]\s*\d{3,4}|0120|フリーダイヤル|TEL|Tel|tel|電話")
HOTEL_PAGE = re.compile(r"hotel|ホテル|宿泊|stay|お泊|預か|azukari|price|料金|ryokin", re.I)


def yens(t):
    return [int((a or b).replace(",", "").replace("，", "")) for a, b in YEN.findall(t)]
TIME = re.compile(r"\d{1,2}\s*[:：時]\s*\d{0,2}\s*[〜～~\-－ー―から]+\s*\d{1,2}\s*[:：時]")
QUESTION = re.compile(r"[？?]\s*$|^\s*(?:Q|Ｑ)[\.．:：\s]")
SIZE = re.compile(r"小型|中型|大型|超大型|特大|猫|ねこ|ネコ|うさぎ|ウサギ|小動物|フェレット|鳥|\d+\s*(?:kg|ｋｇ|キロ)")

# 分野ごとの料金の行。HOTEL は「泊・宿泊・1日」が行かその直前の見出しにあるときだけ。
CTX = {
    "pet-hotel": re.compile(r"泊|宿泊|ホテル|お預かり|一時預かり|日帰り|デイケア|1日|一日|24時間"),
    "pet-sitter": re.compile(r"訪問|お世話|シッター|1回|１回|分|散歩|出張"),
    "rojin-home": re.compile(r"月額|1か月|1ヶ月|1ヵ月|ひと月|入所|終生|生涯|老犬|老猫|1日|一日|年"),
    # 2026-11-30 しつけ・トリミングのカードの5行（Nori「最低限の項目をそろえて」）
    "dog-trainer": re.compile(r"しつけ|トレーニング|レッスン|訓練|教室|カウンセリング|出張|1回|１回|回|コース|パピー"),
    "trimming": re.compile(r"シャンプー|カット|トリミング|コース|小型犬|中型犬|大型犬|超小型|プードル|チワワ|ダックス|ポメラニアン|シーズー|柴|猫"),
}
NOT_PRICE = {
    "pet-hotel": re.compile(r"カット|シャンプー|トリミング|爪切|パック|フード|食\b|/食|入会|ワクチン|診察|しつけ|トレーニング|レッスン|送迎|タクシー|駐車|交通費|手数料"),
    "pet-sitter": re.compile(r"トリミング|カット|シャンプー|ホテル|宿泊|入会金なし|打合せ|打ち合わせ|登録料|ストレージ|カルテ|入会|年会費|キャンセル|×|合計"),
    "rojin-home": re.compile(r"トリミング|カット|シャンプー|しつけ|パンツ|オムツ|おむつ|シーツ|ヘア|お伺い|シッター|マナー"),
    "dog-trainer": re.compile(r"ホテル|宿泊|トリミング|カット|シャンプー|フード|おやつ|グッズ|送迎|駐車|入会金なし|年会費|キャンセル|入賞|チャンピオン|大会|競技会|優勝"),
    "trimming": re.compile(r"ホテル|宿泊|しつけ|トレーニング|送迎|駐車|入会|年会費|キャンセル|オプション|パック|歯みがき|歯磨き|爪切りのみ|爪切り単品|延長"),
}

RULES = [
    # (項目, 行に要る語, あわせて要る語, いくつまで, 行の長さの上限)
    ("営業・受付時間", re.compile(r"営業時間|受付時間|お預かり時間|お迎え時間|お預け|お引き?取り|チェックイン|チェックアウト|営業|^受付\s*(?:[／/:：(（]|\d|[０-９])|^OPEN\b"), TIME, 2, 80),
    ("定休日", re.compile(r"定休日|休業日|店休日|休館日|定休"), re.compile(r"曜|なし|無休|不定休|祝"), 1, 60),
    ("送迎", re.compile(r"^(?!.*(?:代行|出張料金|徒歩|全国|検索)).*(?:送迎|送り迎え|ピックアップ)"), re.compile(r"無料|\d+\s*円|[¥￥]\s*\d|km|ｋｍ|キロ|エリア|市内|区内|町内|行っておりません|しておりません|行っていません|していません|不可|対応しておりません"), 2, 70),
    ("用意するもの", re.compile(r"^(?!.*(?:全国|検索|口コミ|QRコード)).*(?:ワクチン|狂犬病)"), re.compile(r"証明|接種済|済票|抗体"), 2, 90),
    ("駐車場", re.compile(r"駐車場|駐車"), re.compile(r"あり|\d+\s*台|完備|無料|なし|無し|ございません|パーキング|有り"), 1, 60),
    ("お支払い", re.compile(r"お支払い|支払|決済|お会計"), re.compile(r"^(?!.*(?:口座|銀行|支店)).*(?:現金|カード|PayPay|ペイペイ|電子マネー|QR|振込|交通系)"), 1, 80),
    ("対象の動物", re.compile(r"(?:猫|ねこ|ネコ|うさぎ|ウサギ|フェレット|小動物|小鳥|インコ|鳥類|ハムスター|爬虫類|大型犬|超大型犬|中型犬|小型犬|\d+\s*(?:kg|ｋｇ|キロ)|頭まで)[^。]{0,25}(?:お預かり(?:でき|可能|可|いたし|します|しており|しません|できません)|受け入れ(?:可|でき|ており|ません)|宿泊(?:でき|可)|お泊(?:り)?(?:でき|可)|対応(?:可|でき|しており|しません))"),
     re.compile(r"^(?!.*(?:ワクチン|狂犬病|ノミ|ダニ|生理|ヒート|病気|攻撃|トリミング|カット|シャンプー|保育園|幼稚園|しつけ|トレーニング|下記|以下|募集|支援|全国|検索))"), 2, 70),
]
ANIMAL = r"(?:犬|猫|ねこ|ネコ|うさぎ|ウサギ|フェレット|小動物|小鳥|インコ|鳥|ハムスター|爬虫類|熱帯魚|カメ)"
# 分野ごとの項目（共通の RULES に足す・除く）
EXTRA = {
    "pet-sitter": [
        ("対応エリア", re.compile(r"対応エリア|訪問エリア|出張エリア|サービスエリア|対応地域|訪問地域|お伺いできる"), re.compile(r"[市区町村郡]|都内|県内|km|ｋｍ|キロ|全域"), 1, 80),
        ("対応する動物", re.compile(ANIMAL + r"[^。]{0,25}(?:お世話(?:でき|可能|も承|をお受け|に対応)|対応(?:可|でき|して|いた)|お伺いでき|シッティング(?:可|でき))"), re.compile(r"^(?!.*(?:ワクチン|狂犬病|病気|トリミング|ホテル|宿泊|しつけ|募集|上記|記載のない|代行|郵便|新聞|植木|ご飯|散歩|受診|送迎|円|できない|できません|お受けでき|場合|コース))"), 1, 70),
        ("交通費・出張費", re.compile(r"交通費|出張費|出張料|出張費用"), re.compile(r"無料|\d+\s*円|[¥￥]\s*\d|km|ｋｍ|キロ|実費|込み"), 1, 70),
        # 2026-11-30 動物を3つ以上ならべて「お世話します」と書いた行（カードの「受け入れ」）
        ("対応する動物", re.compile(r"^(?!.*(?:募集|求人|ホテル|宿泊|トリミング|シャンプー|保険|ワクチン|病気|[?？]|料金|円|飼って|飼育|過ごして|大好き|専門だから|kg|ｋｇ|分|のみの方|植物|郵便|»|専門|できません|できない|お受けでき|場合|散歩|代行|\S+ \S+ \S+ \S+))(?=.*(?:うさぎ|ウサギ|小動物|小鳥|インコ|鳥類|ハムスター|爬虫類|フェレット|モルモット|チンチラ|ハリネズミ|熱帯魚))"), re.compile(r"お世話|対応|お伺い|伺い|シッティング|おまかせ|お任せ|ご相談|承"), 1, 70),
        # 2026-11-30 カードの「保険・登録」の行（Nori「全部のカード」）
        ("保険", re.compile(r"^(?!.*(?:ペット保険|アニコム|アイペット|保険証|保険適用|ご加入の|加入されて|お客様の|飼い主様の|未加入|入っておりません|加入していません)).*(?:賠償責任保険|損害賠償|賠償保険|保険に加入|保険へ加入|保険加入|保険に入って|シッター.{0,6}保障制度)"), re.compile(r"加入|入って|完備|対応|補償|保障"), 1, 70),
        ("動物取扱業", re.compile(r"動物取扱業|動物取扱責任者|第[一二1-2]種動物"), re.compile(r"第\s*[\w\-－]{1,12}\s*号|登録(?:して|済|を受け|しており|しています|事業者|業者で)"), 1, 80),
    ],
    "dog-trainer": [
        ("対応エリア", re.compile(r"対応エリア|出張エリア|訪問エリア|対応地域|出張範囲|お伺いできる"), re.compile(r"[市区町村郡]|都内|県内|km|ｋｍ|キロ|全域"), 1, 80),
        ("出張費", re.compile(r"出張費|出張料|交通費"), re.compile(r"無料|\d+\s*円|[¥￥]\s*\d|km|ｋｍ|キロ|実費|込み"), 1, 70),
        # 2026-11-30 カードの「資格・団体」の行。資格の名前がはっきり書いてある行だけ
        ("資格", re.compile(r"^(?!.*(?:トリマ|トリミング|取得を目指|目指す|養成|講座|受講|募集|スクール生|取得できる|取れる|合格率|求人)).*(?:JKC|ジャパンケネルクラブ|公認訓練士|訓練士|家庭犬しつけインストラクター|愛玩動物飼養管理士|愛玩動物看護師|CPDT|ドッグトレーナー(?:ライセンス|資格)|認定(?:ドッグ)?トレーナー|警察犬|盲導犬|聴導犬|介助犬|ドッグビヘイビア|JAHA|日本動物病院協会)"), re.compile(r"取得|保有|資格|公認|認定|所属|会員|出身|経験"), 1, 60),
    ],
    "rojin-home": [
        # 2026-11-30 カードの「医療・見守り」「お世話」の行
        ("体制", re.compile(r"^(?!.*(?:募集|求人|採用|検索|[?？★]|困って|ございません|ません|できない|対応法|割増|増し|円|実費|料金|費用|ご紹介いたします|場合)).*(?:獣医師|動物病院|提携病院|かかりつけ|往診|健康チェック|夜間|24時間|スタッフが常駐|住み込み)"), re.compile(r"提携|常駐|往診|連携|見守|巡回|体制|診察|通院|健康チェック|対応|駆けつけ|住み込み"), 1, 70),
        ("見守りカメラ", re.compile(r"カメラ|ライブ配信|ライブ映像|Webカメラ|ウェブカメラ"), re.compile(r"設置|見られ|見ることが|ご覧|配信|確認でき|いつでも"), 1, 60),
        ("お世話", re.compile(r"^(?!.*(?:募集|求人|料金|費用|プラン|別途|オプション|追加|[?？★]|困って|レッスン|トレーニング|カット|ご相談|くださ|でした|ません|代|枚数|持参|場合|とは| - | – |｜|\|))(?=(?:.*(?:食事|ごはん|ご飯|散歩|排泄|おむつ|オムツ|床ずれ|褥瘡|寝返り|体位|投薬|介助|流動食|マッサージ)){2})"), re.compile(r"行い|行って|いたします|します|対応|含|込み|させて|お手伝い|ケア|予防"), 1, 70),
        ("見学・面会", re.compile(r"^(?!.*(?:フォーム|返金|引き取り|引取|停止|中止|休止|行っておりません|できません|お断り|不可)).*(?:見学|面会)"), re.compile(r"可能|できます|受付|予約|随時|曜|\d+\s*[:：時]|自由|いつでも"), 1, 70),
    ],
}
SKIP = {"pet-sitter": {"送迎", "対象の動物", "駐車場"}, "rojin-home": {"対象の動物"}, "dog-trainer": {"対象の動物"}, "trimming": {"対象の動物"}}
LABEL = re.compile(r"^(?:営業時間|受付時間|営業|定休日|休業日|店休日|駐車場|送迎|お支払い|お支払方法|支払方法|決済方法|チェックイン|チェックアウト)[\s:：]*$")
MAXLEN = 120
ONLY = None  # --only 保険,資格 のように、足す項目をしぼる


def norm(s):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", s)).strip()


def _host(u):
    try:
        return urllib.parse.urlparse(u).netloc.lower().removeprefix("www.")
    except Exception:
        return ""


def clip(s, n=MAXLEN):
    """長い文は文の切れ目（。／）までにする。途中で「…」にしない（Nori 2026-11-30「カードの中の文章途中で切れてますけど」）。切れ目がなければ ""（その行は使わない）。"""
    s = s.strip(" 　・●◆■□◎○※")
    if len(s) <= n:
        return s
    cut = max(s.rfind("。", 0, n), s.rfind("／", 0, n))
    return s[: cut + 1].rstrip("／") if cut >= 8 else ""


SEO = re.compile(r"[|｜]|導入準備|カルテ|Google|google|グーグル|Gmail|Instagram|インスタ|LINE|Twitter|Facebook|SNS|お探しなら|おすすめ|オススメ|口コミ|ランキング|診療|獣医師による|全国\d")
JUNK = re.compile(r"[0-9１-９一]\s*[かヶヵケ]?月|支給|限度額|募集|時給|給与|求人|\d+\s*g\b|\d+g |頂戴|行っておりません|しておりません|できません|お断り|[+＋]\s*[¥￥]?\s*\d|[?？]|オプション|カメラ|シャンプー|ドライ|フード")
JUNK_TRIM = re.compile(JUNK.pattern.replace("|シャンプー|ドライ", ""))
ODD = re.compile(r"加算|レンタル|会員|更新|OFF|ＯＦＦ|オフ|地区|合計|→|プラス|貸し|以降|日目|目から|継続|特典|時間外|アーリー|レイト|延長|追加|割増|増し|割引|キャンセル")


try:  # seo_check.py の BAN（読みこむと点検が動くので、行だけを読む）
    import ast
    _BAN = ast.literal_eval(re.search(r"^BAN = (\[.*?\])$", open(os.path.join(HERE, "seo_check.py"), encoding="utf-8").read(), re.M).group(1))
except Exception:
    _BAN = []
BANRX = re.compile("|".join(re.escape(w) for w in _BAN + ["完全予約制", "代理", "手配"]) + r"|\d\s*円まで")


def ok_line(l, n=200):
    return 4 <= len(l) <= n and not re.search(r"[:：]\s*$|^[?？]", l) and not QUESTION.search(l) and not PHONE.search(l) and not SEO.search(l) and not BANRX.search(l)


def prices(cat, lines, page_ok=False):
    """料金の行。見出し（直前の短い行に分野の語・料金）か行そのものに分野の語があり、料金でない語のない行だけ。"""
    ctx, bad = CTX[cat], NOT_PRICE[cat]
    out, heading, head_txt = [], -99, ""
    for i, raw in enumerate(lines):
        l = norm(raw)
        if len(l) <= 22 and not l.endswith("。") and not YEN.search(l) and (ctx.search(l) or (page_ok and re.search(r"料金|price|プラン|PRICE", l))):
            if bad.search(l) or ODD.search(l):
                heading, head_txt = -99, ""
            else:
                heading, head_txt = i, (l if ctx.search(l) else head_txt)
        if not YEN.search(l) or not ok_line(l):
            continue
        if bad.search(l) and not re.search(r"泊|宿泊", l):
            continue
        if ODD.search(l) or re.search(r"経過|超過|引き", l):
            continue
        txt = l
        # 「小型犬」→次の行「¥4,000」の形は、ラベルをつなぐ
        if re.fullmatch(r"[\s\d,，円¥￥〜～~/／()（）税込抜別+＋・泊日回分時間込み]+", l) and i > 0:
            prev = norm(lines[i - 1])
            if len(prev) <= 20 and SIZE.search(prev) and not YEN.search(prev):
                txt = prev + " " + l
            elif out or not (len(prev) <= 20 and not YEN.search(prev) and (prev == head_txt or ctx.search(prev))):
                continue
        if not (ctx.search(txt) or i - heading <= (14 if page_ok else 5)):
            continue
        if not any((2000 if cat in ("pet-hotel", "trimming") else 1000) <= v <= 200000 for v in yens(txt)):
            continue
        _j = JUNK_TRIM if cat == "trimming" else JUNK
        if _j.search(txt) or (head_txt and _j.search(head_txt)):
            continue
        if not (SIZE.search(txt) or re.search(r"泊|宿泊|1日|一日|日帰り|24時間|時間" + (r"|回|レッスン|コース|カウンセリング" if cat == "dog-trainer" else r"|シャンプー|カット|コース" if cat == "trimming" else ""), txt) or (not out and head_txt)):
            continue
        if head_txt and not ctx.search(txt) and not out:
            txt = head_txt + "：" + txt
        if txt not in out:
            out.append(txt)
        if len(out) >= 4:
            break
    if not out:
        return None
    # ホテルは「泊・宿泊・1日・ホテル」がどこかにはっきりある料金だけ
    if cat == "pet-hotel":
        # 1泊・1日の料金だけ（時間ごとの一時預かりだけの行は出さない）
        out = [t for t in out if re.search(r"泊|宿泊|1日|一日|24時間", t) or (SIZE.search(t) and re.search(r"泊|宿泊|1日|一日|24時間", head_txt))]
        if not out:
            return None
    v = "／".join(x for x in (clip(t, 60) for t in out) if x)
    yen = min((x for t in out for x in yens(t) if 1000 <= x <= 200000), default=None)
    return clip(v, 160), yen


# [B] 2026-12-01：ホテルの料金の棒・数字のタイルには、宿泊（1泊・1日）の料金だけを使う。
# 一時預かり・歯磨き・繁忙期の加算・割引・シッターの訪問などの金額は文としては残すが、yen は付けない。
_STAY_BAD = re.compile(r"追加|割引|歯磨|一時預かり|時間預かり|[0-9０-９]+分|1時間|１時間|投薬|散歩|加算|鍵|暖房|冷暖房|繁忙|オプション|延長|お試し|シャンプー|トリミング|カット|送迎|交通費|キャンセル|爪切|初診|カルテ|診察|フード|おやつ|保育|幼稚園|デイケア|ポイント|入会|年会費|登録料")
_STAY_GOOD = re.compile(r"泊|宿泊|ホテル|1日|１日|一日|24時間|２４時間|お預かり|預かり料")
def stay_yen_ok(v, yen):
    if not yen or yen < 1500 or yen > 30000 or not _STAY_GOOD.search(v):
        return False
    m = re.search(r"[\d,，０-９]{3,}\s*円|[¥￥]\s*[\d,]{3,}", v)
    return not _STAY_BAD.search(v[:m.start()] if m else v)


BARE_TIME = re.compile(r"^[\s(（]*(?:(?:平日|土日祝?|日祝|月[〜～~-]金)\s*)?\d{1,2}\s*[:：時]\s*\d{0,2}\s*[〜～~\-－ー―]\s*\d{1,2}\s*[:：時]\s*\d{0,2}[^。]{0,24}$")
HOURS_HEAD = re.compile(r"営業時間|受付時間|営業|OPEN|Open|open|HOURS|Hours|受付|サロン時間")


def joined(lines):
    """「営業時間」「10:00〜19:00」のように見出しと値が別の行のときは1行にする。"""
    out = []
    for i, raw in enumerate(lines):
        l = norm(raw)
        if LABEL.match(l) and i + 1 < len(lines):
            nx = norm(lines[i + 1])
            if nx and len(nx) <= 60 and not LABEL.match(nx):
                out.append(l.rstrip(":： ") + "：" + nx)
                continue
        # 2026-12-04 「営業時間（OPEN／BUSINESS HOURS）」の短い見出しの1〜2行あとに時間だけの行があるときもつなぐ
        if BARE_TIME.match(l) and not LABEL.match(l):
            for j in (i - 1, i - 2):
                if j >= 0:
                    pv = norm(lines[j])
                    if len(pv) <= 24 and HOURS_HEAD.search(pv) and not TIME.search(pv) and not PHONE.search(pv):
                        l = ("受付時間" if "受付" in pv else "営業時間") + "：" + l
                        break
        out.append(l)
    return out


def _reg_line(l):
    """動物取扱業の行は、登録の番号まで（責任者の名前・前後の話は出さない）。"""
    m = re.search(r"(?:第[一二]種)?動物取扱業.{0,40}?\d\s*号(?:\s*[（(][^）)]{1,6}[）)])?", l)
    if m:
        return m.group(0).strip(" ：:、")
    m = re.search(r"(?:東京都|北海道|大阪府|京都府|[^\s、。]{2,3}県)にて第一種動物取扱業登録済み", l)
    return m.group(0) if m else ""


# 2026-12-04 営業時間・定休日の行に電話番号がならんでいるとき（「TEL 03-… 受付 9:00〜18:00」）は、番号の部分だけ取って時間を使う（番号は出さない）
DEPHONE = {"営業・受付時間"}
_PH_PART = re.compile(r"(?:お気軽に)?(?:お問い?合わ?せ(?:は|ください)?[。、]?)|(?:お?電話(?:番号)?|TEL|Tel|tel|FAX|Fax|fax)\s*[:：.]?\s*(?:\d{2,4}\s*[-－ー‐]\s*\d{2,4}\s*[-－ー‐]\s*\d{3,4})?|\d{2,4}\s*[-－ー‐]\s*\d{2,4}\s*[-－ー‐]\s*\d{3,4}|0120[\d\s-]*|フリーダイヤル")
def dephone(l):
    if not PHONE.search(l):
        return l
    if re.search(r"休止|停止|中止", l):
        return l
    t = re.sub(r"[(（]0\d{1,4}[)）]\s*\d{2,4}\s*[-－ー‐]\s*\d{3,4}", " ", l)
    t = _PH_PART.sub(" ", t)
    m = re.search(r"営業時間|受付時間|受付|OPEN", t)
    if not m:
        return l
    t = t[m.start():]
    t = re.split(r"[】※]|[)）](?=\s*(?:$|まで|[。、]))", t)[0]
    t = re.sub(r"\s{2,}", " ", t).strip(" 　。、/／[【(（")
    if t.count("）") + t.count(")") > t.count("（") + t.count("("):
        t = re.sub(r"[)）]\s*$", "", t)
    return l if PHONE.search(t) or not TIME.search(t) else t


# 2026-12-04 カードに出すと誤解される文（料金の行に出る相談料・遊び場の料金、送迎の「お問い合わせください」だけの文、シッターの駐車料金など）
REJECT = {
    "料金": re.compile(r"鍵の|交通費|綴り|回数券|初回のみ|頭目|⇒|プレイルーム|△|ミーティング|カウンセリング料|事前訪問|事前カウンセリング|\.\.\.|・・・|^\s*\||^\s*[-－]\s|※|初診|再診|健康診断|別途料金|セミナー|お知らせ|^／"),
    "送迎": re.compile(r"お問い?合わ?せください|受診手数料|ご相談ください$"),
    "駐車場": re.compile(r"駐車料金を?(追加|頂戴|いただ)|別途駐車料金|コインパーキング使用|駐車スペースが無い"),
}


SIMPLE_PRICE = re.compile(r"(?:^|[\s(（])(?:[1１一]\s*)?(?:時間|回|レッスン)\s*[:：／/]?\s*(?:[¥￥]\s*)?[\d,]{3,}\s*円?|[\d,]{3,}\s*円\s*[/／]\s*(?:[1１]\s*)?(?:時間|回)")


def facts_from(cat, pages):
    found = {}
    # 分野のページ（ホテルなら /hotel/ や「ペットホテル」の見出しのページ）を先に見る
    def score(pg):
        return 0 if HOTEL_PAGE.search((pg.get("url") or "") + " " + (pg.get("title") or "")) else 1
    for pg in sorted(pages, key=score):
        lines = pg.get("lines") or []
        src = pg.get("url")
        if not lines or not src:
            continue
        if "料金" not in found:
            p = prices(cat, lines, page_ok=score(pg) == 0)
            if p and p[0] and not REJECT["料金"].search(p[0]):
                found["料金"] = (p[0], src, p[1])
            elif cat in ("dog-trainer", "pet-sitter"):  # 2026-12-04「1時間6,000円」「6,500円/1時間」「1回／5,000円」の1行だけの料金（見出しがない形）
                for raw in lines:
                    l = norm(raw)
                    if SIMPLE_PRICE.search(l) and ok_line(l, 70) and not NOT_PRICE[cat].search(l) and not JUNK.search(l) and not ODD.search(l) and not REJECT["料金"].search(l) and not re.search(r"交通費|出張|送迎|検査|バザー|合計|ホテル|宿泊|チェック", l):
                        ys = [y for y in yens(l) if 1000 <= y <= 200000]
                        if ys:
                            found["料金"] = (clip(l, 70), src, min(ys))
                            break
        L = joined(lines)
        for k, need, also, n, mx in [r for r in RULES if r[0] not in SKIP.get(cat, ())] + EXTRA.get(cat, []):
            if k in found:
                continue
            hit = []
            for l in (L if k not in DEPHONE else [dephone(x) for x in L]):
                if re.search(r"[?？]|^[QＱ]\s?\d|について$|[+＋]$|代行|タクシー|してしまい|眠れない|お悩み|困って", l):  # 問い・見出し・悩みの例・ほかのサービスの文は使わない（2026-12-04）
                    continue
                if k in REJECT and REJECT[k].search(l):
                    continue
                if k == "体制" and (len(l) < 8 or not re.search(r"常駐|提携|往診|連携|獣医師|動物病院|住み込み|24時間", l)):
                    continue
                if ok_line(l, mx) and need.search(l) and also.search(l) and l not in hit:
                    hit.append(l)
                    if len(hit) >= n:
                        break
            if hit:
                # 「お支払い：」「定休日：」のような見出しは、カードの見出しと重なるので取る
                if k == "動物取扱業":
                    hit = [_reg_line(h) for h in hit if _reg_line(h)]
                    if not hit:
                        continue
                hit = [re.sub(r"^(?:お支払い方法|お支払方法|支払方法|お支払い|定休日|駐車場)\s*[:：]\s*", "", h) if k in ("お支払い", "定休日", "駐車場") else h for h in hit]
                hit = [clip(h) for h in hit]
                if k == "駐車場":  # 見出し「駐車場：」のあとにほかの文（口コミ「有意義な時間でした!」など）がつながったものは使わない（2026-12-14 東京DOGS 越谷）
                    hit = [h for h in hit if also.search(h) and not re.search(r"でした|ました|有意義|楽し", h)]
                if k == "営業・受付時間":  # 時間外・延長の料金の文は営業時間にしない。同じ時間の書き方ちがいは1つに（2026-12-04）
                    hit = [re.sub(r"^(?:OPEN(?:\s*TIME)?|【?(?:営業時間|受付時間|営業|受付)】?)\s*[/:：／]?\s*(?=[\d０-９月火水木金土日平午毎])", "", h) for h in hit if not re.search(r"円|料金|時間外の|時間外に", h)]  # カードの見出し「受付時間」と重ねない
                    _seen, _u = set(), []
                    for h in hit:
                        _key = re.sub(r"[^\d]", "", h)
                        if _key not in _seen: _seen.add(_key); _u.append(h)
                    hit = _u
                hit = [h for h in hit if h]
                if not hit:
                    continue
                found[k] = ("／".join(hit), src, None)
    return found


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    cat = sys.argv[sys.argv.index("--cat") + 1] if "--cat" in sys.argv else "pet-hotel"
    args = [a for a in args if a != cat]
    dry = "--dry" in sys.argv
    global ONLY
    ONLY = set(sys.argv[sys.argv.index("--only") + 1].split(",")) if "--only" in sys.argv else None
    args = [a for a in args if not ONLY or a != ",".join(sorted(ONLY)) and a not in ONLY and "," not in a]
    fn, key = FILES[cat]
    path = os.path.join(HERE, fn)
    D = json.load(open(path, encoding="utf-8"))
    recs = {r["id"]: r for r in D[key]}
    byurl = {}
    for r in D[key]:
        byurl.setdefault(r.get("url", "").split("#")[0], []).append(r)
    added, touched = {}, set()
    for a in args:
        for item in json.load(open(a, encoding="utf-8")):
            if item.get("error") or not item.get("pages"):
                continue
            # 公式サイトの外（ほかのサイトへ移った）の行は使わない
            home = _host(item["url"])
            pages = [p for p in item["pages"] if _host(p.get("url", "")) == home or _host(item.get("final", "")) == _host(p.get("url", ""))]
            found = facts_from(cat, pages)
            if not found:
                continue
            targets = [recs[item["id"]]] if item.get("id") in recs else []
            targets += [r for r in byurl.get(item["url"], []) if r not in targets]
            for r in targets:
                have = {f.get("k") for f in r.get("facts", [])}
                for k, (v, src, yen) in found.items():
                    if k in have or (ONLY and k not in ONLY):
                        continue
                    if cat == "rojin-home" and k == "料金" and any(f.get("extra") for f in r.get("facts", [])):
                        continue  # 別料金だけと確かめた施設（月額が書いていない）に、ほかのメニューの料金を「料金」として足さない
                    f = {"k": k, "v": v, "src": src, "by": "site", "checked": TODAY}
                    if yen and (cat != "pet-hotel" or k != "料金" or stay_yen_ok(v, yen)):
                        f["yen"] = yen
                    r.setdefault("facts", []).append(f)
                    added[k] = added.get(k, 0) + 1
                    touched.add(r["id"])
    print("施設", len(touched), "項目", sum(added.values()), added)
    if not dry:
        txt = json.dumps(D, ensure_ascii=False, indent=1)
        open(path, "w", encoding="utf-8").write(txt)


if __name__ == "__main__":
    main()
