# [B][F] 情報ページ（ペット火葬・霊園／ペットシッター／ドッグトレーナー）のカードに付ける印と、しぼりこみのタグ。
# ── /facility.js の説明（ファイルを24KBにおさめるため、ここに移した。2026-12-02） ──
# [B][F] 情報ページ（ペット火葬・霊園／ペットシッター／ドッグトレーナー）の一覧のカードに付ける動き（手書き。生成の対象外）。
# Nori 2026-11-08「ペット葬儀とペットシッターとドッグトレーナーは、ペットタクシーと同じように、SEOもそうだけどマネタイズを意識して」。
# ペットタクシーの候補カード（まだ提携していない会社）と同じ形にそろえる：
#  - 公式サイトへのリンクに utm_source=pet.shiokonbu.com を付ける（当サイトから来たことが会社に見える）。押した数は解析の official_site
#  - 「問い合わせ文をつくる」：条件を入れると、公式サイトのお問い合わせ欄に貼れる文を作ってコピーする（お名前・連絡先は入れない。保存しない。送らない）
#    最後に「pet.shiokonbu.com で見て、問い合わせました」と書く（タクシー以外の分野なのでペットタクシーの名前は入れない。Nori 2026-11-09）（送客が会社に伝わる）。数は copy_inquiry
#  - 条件のしぼりこみ（公式サイトに書いてあることから作ったタグだけ）。押した条件と県は facility_filter（どんな条件の人が多いか＝提携のお誘いに使う。個人の情報は送らない）
#  - 所在地の分かる施設は「ここまでのペットタクシーの料金をくらべる」（トップのフォームの行き先に入れる）。数は facility_taxi
#  - 提携した事業者（カードの data-partner="1"）は、名前の前にオレンジの丸にチェックのアイコンだけを付ける（文字は付けない）
# 提携した事業者（data-partner="1"）にだけ、同意したときに当サイトから問い合わせを送る（kind=fac_ask、Code.gs の facAsk_）。施設の返事も申込みもサイトを通す（2026-11-29）。
# 提携していない事業者には今までどおり送らない（文をコピーして公式サイトに貼るだけ）。
# 公式サイトへの動線をなくした分野（NOSITE：火葬・しつけ・シッター・トリミング・探偵）では、送り先のある事業者にだけ「このサイトから問い合わせる」を出し、提携していない事業者には kind=ext_ask（booking/Code.gs の extAsk_）で送る。送れる事業者のIDは /ext-ids.json（Nori 2026-12-02）。
# Nori 2026-11-08「ペットタクシーと同じように、SEOもそうだけどマネタイズを意識して」。動きは /facility.js（手書き）。
# タグは公式サイトの情報（データの services・kinds・animals、グループの説明）だけから作る。書いていない＝タグなし（「しない」ではない）。
# 提携した事業者はデータに "partner": true を入れる → カードにオレンジの丸にチェックのアイコンだけが付く（文字なし。ペットタクシーと同じ）。
# 提携した事業者（partner: true）には、飼い主さまが同意したときだけ当サイトから問い合わせを送る（facility.js・booking/Code.gs の facAsk_、「施設の提携先」タブで受付中○）。許可のない事業者には送らない。
import re

SCRIPT = '<script src="/facility.js" defer></script>'

SOUGI_CHIPS = ["個別火葬", "立ち会い", "お迎えまたは訪問火葬", "霊園・納骨", "料金を公開"]
TRAINER_CHIPS = ["出張・訪問", "教室・グループ", "パピー", "問題行動", "幼稚園・保育園", "預かり訓練", "オンライン"]
SITTER_CHIPS = ["猫", "小動物", "鳥", "散歩"]


def sougi_tags(f):
    s = set(f.get("kinds", [])) | set(f.get("services", []))
    t = []
    if "個別火葬" in s: t.append("個別火葬")
    if "合同火葬" in s: t.append("合同火葬")
    if "立ち会い火葬" in s: t.append("立ち会い")
    if "お骨を返してもらえる" in s: t.append("お骨を返してもらえる")

    if "お迎え" in s or "訪問火葬" in s: t.append("お迎えまたは訪問火葬")
    if s & {"霊園", "納骨", "納骨堂"}: t.append("霊園・納骨")
    _wt = (f.get("web") or {}).get("text", "") if isinstance(f.get("web"), dict) else ""
    if _wt:
        if (f.get("fit_status") or {}).get("深夜・早朝も受付") != 2 and re.search(r"深夜|早朝", _wt): t.append("深夜・早朝も受付")
        if "粉骨" in _wt: t.append("粉骨")
        if "樹木葬" in _wt: t.append("樹木葬")
        if re.search(r"海洋散骨|散骨", _wt): t.append("散骨")
    if f.get("price"):
        t.append("料金を公開")
        # 費用の帯：公式の料金の文に出てくる一番小さい金額（◯円から始められるか）。帯は累積で付ける（uikit の SVC と対）
        amounts = [int(x.replace(",", "")) for x in re.findall(r"([\d,]{4,})\s*(?:円|〜|～)", f["price"])]  # 「24,750〜30,030円」の下限も取る
        if f.get("budget_example_only"): amounts = []

        if amounts:
            m = min(amounts)
            for band, key in ((15000, "p15"), (25000, "p25"), (40000, "p40")):
                if m <= band: t.append(key)
    # 公式サイトの文（more）に書いてあるときだけ。24時間受付は「いつ」（ownerfit.WHEN）、お骨の持ち帰りは個別火葬と同じなので札にしない（Nori 2026-11-22「他のサイトにいって追加で調べることがないように」）
    mt = {x["k"]: x["v"] for x in f.get("more", [])}
    al = " ".join(mt.values())
    if any(re.search(r"支払", k) and re.search(r"カード", v) and not re.search(r"カード[^。、]{0,4}(不可|使えません|使えない)", v) for k, v in mt.items()): t.append("カード払い")
    return t


_TR = [
    ("出張・訪問", r"出張|訪問|お家|自宅|家庭へ|ご自宅"),
    ("教室・グループ", r"教室|グループ|クラス|スクール|学校"),
    ("パピー", r"パピー|子犬|仔犬"),
    ("問題行動", r"問題行動|行動相談|吠え|かみ|噛み|咬み|攻撃|臆病"),
    ("幼稚園・保育園", r"幼稚園|保育園|ようちえん|ほいくえん|デイケア"),
    ("預かり訓練", r"預かり訓練|預かりトレーニング|お預かり訓練|寄宿|預託訓練|預かりしつけ|預かり|お預かり"),
    ("オンライン", r"オンライン"),
]


def trainer_tags(t):
    s = t.get("services", "") + " " + t.get("spec", "")
    out = []
    for lab, rx in _TR:
        if lab == "預かり訓練":
            # 「一時預かり」「お預かり（ホテル）」だけはトレーニングではないので、訓練・トレーニング・しつけと一緒に書いてあるときだけ
            if re.search(r"預かり(訓練|トレーニング)は(しない|していない|なし|ありません)", s): continue
            if not re.search(r"預かり(訓練|トレーニング|しつけ)|寄宿|預託|(訓練|トレーニング|しつけ)[^、。]{0,6}預かり", s): continue
        elif not re.search(rx, s):
            continue
        out.append(lab)
    return out


def sitter_tags(s, chains):
    ch = chains.get(s.get("chain"), {})
    txt = s.get("animals", "") + " " + (ch.get("note", "") if s.get("chain") != "indie" and not s.get("no_new_dog") else "")
    out = []
    if "猫" in txt: out.append("猫")
    if re.search(r"小動物|うさぎ|ハムスター|フェレット", txt): out.append("小動物")
    if re.search(r"鳥|インコ", txt): out.append("鳥")
    if "散歩" in txt: out.append("散歩")
    return out


# 行き先（data-to）を入れないカード（Nori 2026-11-28：行き先が1つに決まらないときは入れない・通常の料金ページへ）。
# ID を1件ずつ指定する（「／」の入った文字を全部はずす、のではない）。実際の値は 2026-11-28 に find-data で確認。
# branch：支店・会場が2つ以上あり、どれに行くか決められない（住所が「／」で2つ以上）。
# area：町名・市区町村までで、番地や建物がない（行き先の場所として正確でない）。
NO_DEST = {
    "T050": "branch", "T004": "branch", "T005": "branch", "T023": "branch", "T185": "branch",
    "T184": "branch", "T015": "branch", "T118": "branch", "T037": "branch",
    "T029": "area", "T031": "area", "T034": "area", "T060": "area",
    "T070": "area", "T109": "area", "T145": "area", "T189": "area",
}
NO_DEST_NOTE = {"branch": "支店により行き先が異なります", "area": "住所未確定のため行き先なし"}


def attrs(e, cat, item, tags, name, to="", to_label=""):
    a = f' data-cat="{e(cat)}" data-fid="{e(item.get("id", ""))}" data-name="{e(name)}" data-tags="{e("|".join(tags))}"'
    if item.get("partner"): a += ' data-partner="1"'
    why = NO_DEST.get(item.get("id", "")) if cat == "trainer" and to else None
    # 住所が市区町村・町名までで番地や建物の数字がない教室も「area」と同じ扱い（行き先の場所として正確でない。main 2026-12-06 承認：しつけの追加で登録簿が町名までのもの）
    if not why and cat == "trainer" and to and not re.search(r"[\d０-９]", to): why = "area"
    if why: a += f' data-to-note="{why}"'
    elif to: a += f' data-to="{e(to[:80])}" data-to-label="{e(to_label)}"'
    return a


def chips(e, labels, pf=""):
    return (f'<div class="fac-filter" data-fac-chips="{e("|".join(labels))}"' + (f' data-pref="{e(pf)}"' if pf else '') +
            '><p class="emg-tips-note" style="margin:8px 0 0">条件でしぼりこむ（公式サイトの情報だけで判定します）</p></div>')


def biz(e, word):
    return ('<div class="emg-tips"><h4>' + e(word) + 'の事業者のみなさまへ</h4><p style="font-size:.88rem;margin:4px 0">'
            'この一覧への掲載は無料で、順位や掲載を売ることはしません。公式サイトへのリンクには当サイトから来たことが分かる印（utm_source=pet.shiokonbu.com）を付けています。'
            '掲載の内容の直しや、飼い主さまからのお問い合わせを当サイトから直接お届けする形（飼い主さまの同意があるときだけ）にご関心がありましたら、<a href="/contact/">お問い合わせ</a>からお知らせください。</p></div>')
