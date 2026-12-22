# [B] 事業者カードの共通の形（Nori 2026-11-27 00:05「タクシー以外のカード」の決まり）。cardskin.py・cardphoto.py のあと（gen_areas.py の最後）に動く。
# 決まり：
#   1. 共通の骨組み（名前・場所・写真・判断に効く項目3〜5・ボタン）に、分野ごとの項目をのせる
#   2. 「詳しく見る」はたたんでおく：料金の内訳・別料金・条件・資格・出典と確認日
#   3. 写真の上の強みは1〜2個。公式サイトの該当する項目に書いてあることだけ。書いていないことは「不可」にしない（未確認）
#   4. 口コミはサイトの中だけ（外部へ飛ばさない）。公式サイトのボタンと、ペットタクシーの料金のリンク（行き先が公開されているときだけ）
# 元データは tools/<分野>.json の facts（項目・値・出典・確認日）。何度動かしても同じ（pc の印で2回目はしない）。
import gzip, hashlib, html, json, os, re

LIMIT = 60800  # tests/info-light.test.cjs の上限（61440）に余裕を残す

HERE = os.path.dirname(os.path.abspath(__file__))
E = html.escape

ICONS = {  # 画面の絵はインラインSVG（文字の絵文字は使わない）
    "yen": '<path d="M5 3l7 9 7-9M12 12v9M7 13h10M7 17h10"/>',
    "paw": '<circle cx="6" cy="10" r="2"/><circle cx="10" cy="6" r="2"/><circle cx="14" cy="6" r="2"/><circle cx="18" cy="10" r="2"/><path d="M12 12c-3 0-5 3-5 5 0 2 2 2 5 1 3 1 5 1 5-1 0-2-2-5-5-5z"/>',
    "eye": '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    "med": '<path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="4"/>',
    "care": '<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z"/>',
    "pin": '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    "cal": '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    "car": '<path d="M3 16v-4l2-5h14l2 5v4z"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
    "cert": '<circle cx="12" cy="9" r="5"/><path d="M9 13l-2 8 5-3 5 3-2-8"/>',
}


def ic(n):
    return f'<svg class="pc-i"><use href="#pci-{n}"/></svg>'


SPRITE = '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">' + "".join(f'<symbol id="pci-{k}" viewBox="0 0 24 24">{v}</symbol>' for k, v in ICONS.items()) + '</svg>'

CSS = ('/* 事業者カードの共通の形（tools/cardpolicy.py が /pc.css に書く）*/'
       '.pc .fc-body{padding:12px 14px}'
       '.pc .pc-top{margin:0 0 6px}.pc .pc-n{display:block;font-weight:800;font-size:1.02rem;color:#2b2622;text-decoration:none;line-height:1.35}'
       '.pc .pc-cl{display:inline-block;margin:3px 0 0;padding:1px 8px;border:1px solid #b5651d;border-radius:10px;font-size:.78rem;font-weight:700;color:#8a4a10;background:#fff4e6}'
       '.pc .pc-loc{display:flex;gap:5px;align-items:center;margin:3px 0 0;font-size:.8rem;color:#7a6a5e}.pc .pc-loc::before{content:"";flex:0 0 18px;width:18px;height:18px;background:#5b4a3d;-webkit-mask:var(--i) center/contain no-repeat;mask:var(--i) center/contain no-repeat}'
       '.pc .pc-i{flex:0 0 18px;width:18px;height:18px;fill:none;stroke:#5b4a3d;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}'
       '.pc .pc-f li::before{content:"";width:18px;height:18px;background:#5b4a3d;-webkit-mask:var(--i) center/contain no-repeat;mask:var(--i) center/contain no-repeat}'
       + "".join('.pc .pc-f li.%s::before,.pc .pc-loc.%s::before{--i:url("data:image/svg+xml,%%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%%23000\' stroke-width=\'1.9\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%%3E%s%%3C/svg%%3E")}' % (k, k, v.replace('"', "'").replace('<', '%3C').replace('>', '%3E')) for k, v in ICONS.items()) +
       '.pc .pc-f{display:grid;gap:6px;margin:10px 0 0;padding:0;list-style:none}'
       '.pc .pc-f li{display:grid;grid-template-columns:18px 6.2em 1fr;gap:6px;align-items:start;font-size:.85rem;line-height:1.5;color:#4a3f37;margin:0}'
       '.pc .pc-f li.uc em{font-style:normal;display:inline-block;background:#eee9e4;color:#8f8378;border-radius:999px;padding:0 9px;font-size:.74rem;font-weight:700;line-height:1.6}.pc .pc-f b{font-weight:700;color:#7a6a5e;font-size:.78rem;line-height:1.7}'
       '.pc .pc-f i{font-style:normal;color:#8f8378}'
       '.pc .pc-m{margin:10px 0 0;font-size:.85rem}.pc .pc-m a{color:#a8410a;font-weight:700;text-decoration:none}.pc .pc-dt{margin:10px 0 0;font-size:.85rem}.pc .pc-dt a{color:#a8410a;font-weight:700;text-decoration:none}'
       '.pc .pc-d{margin:10px 0 0;border-top:1px solid #f5ebe2;padding-top:2px}'
       '.pc .pc-d summary{list-style:none;cursor:pointer;font-size:.85rem;font-weight:700;color:#a8410a;padding:7px 0}'
       '.pc .pc-d summary::-webkit-details-marker{display:none}.pc .pc-d summary::before{content:"＋ "}.pc .pc-d[open] summary::before{content:"－ "}'
       '.pc .pc-dl{display:grid;gap:7px;font-size:.82rem;color:#4a3f37;line-height:1.55}.pc .pc-dl p{margin:0}.pc .pc-dl b{display:block;font-weight:700;color:#7a6a5e;font-size:.76rem}'
       '.pc .pc-d small a{color:#a8410a}.pc .pc-d small{display:block;color:#8f8378;font-size:.72rem;margin-top:6px}'
       '.pc .pc-a{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}'
       '.pc .pc-a a{display:flex;align-items:center;justify-content:center;text-align:center;border-radius:12px;padding:10px 6px;font-weight:800;font-size:.86rem;text-decoration:none;background:#2b2622;color:#fff!important;border:1px solid #2b2622;min-width:0}'
       '.pc .pc-a .pc-ask{grid-column:1/-1;background:#fff;color:#7a5a3a;border:1px dashed #d9c9bb;border-radius:12px;padding:8px;font-weight:700;font-size:.82rem;cursor:pointer}'
       '.pc .pc-a a.l{background:#fff;color:#2b2622!important;border-color:#d9c9bb}.pc .pc-a a:only-child{grid-column:1/-1}.pc .pc-go{margin:10px 0 0;font-size:.85rem;line-height:1.5}.pc .pc-go a{display:inline;color:#a8410a;font-weight:700;text-decoration:none}.pc .pc-go a::before{content:"";display:inline-block;vertical-align:-4px;margin-right:6px;width:18px;height:18px;background:#a8410a;-webkit-mask:var(--i) center/contain no-repeat;mask:var(--i) center/contain no-repeat;--i:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%23000\' stroke-width=\'1.9\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M3 16v-4l2-5h14l2 5v4z\'/%3E%3Ccircle cx=\'7.5\' cy=\'16.5\' r=\'1.8\'/%3E%3Ccircle cx=\'16.5\' cy=\'16.5\' r=\'1.8\'/%3E%3C/svg%3E")}.pc .pc-go small{display:inline;font-weight:400;color:#7a6a5e;font-size:.78rem}'
       '.pc .cs-ph{position:relative}.pc .pc-ov{position:absolute;left:8px;bottom:26px;display:flex;flex-wrap:wrap;gap:5px;max-width:calc(100% - 16px);pointer-events:none}'
       '.pc .pc-st{display:flex;flex-wrap:wrap;gap:5px;margin:0 0 8px}.pc .pc-st span{background:#fbf3ea;color:#7a3d12;border:1px solid #ecd5bd;font-size:.76rem;font-weight:800;border-radius:999px;padding:2px 10px;line-height:1.4}'
       '.pc .pc-ov span{background:rgba(43,38,34,.82);color:#fff;font-size:.74rem;font-weight:800;border-radius:999px;padding:3px 10px;line-height:1.3}'
       )
CSS_LINK = '<link rel="stylesheet" href="/pc.css?v=%s" id="pc-css">' % hashlib.md5(CSS.encode("utf-8")).hexdigest()[:8]

# ---- 分野ごとの決まり（項目の名前・元の項目・見つからないとき） ----
def _fact(h, *keys):
    for k in keys:
        for f in h.get("facts", []):
            if f.get("k") == k or (k.endswith("*") and f.get("k", "").startswith(k[:-1])):
                return f
    return None


def _txt(f):
    return (f or {}).get("v", "")


def _price_note(v):
    # 公式の文のまま出す。入所金と月額を分けて書いていない文は、分けて読めると思わせない
    return ""


def _vet_resident(h):
    # この施設（老犬ホーム）自身の公式の項目・ページに「獣医師が常駐/常勤」と書いてあるときだけ（隣の動物病院や回診は含めない）
    t = h.get("web", {}).get("text", "")
    return bool(re.search(r"獣医師[^。]{0,8}(常駐|常勤)", h.get("spec", "")) and re.search(r"獣医師(が)?(常駐|常勤)", t))


def rojin_fields(h):
    """老犬ホームの判断に効く5つ。値は公式サイトの項目から。なければ「未確認」。
    大型犬の条件・予約の条件・見守りカメラは、判断が変わる条件なので、書いてあるものはたたまずに該当の項目に「項目名：」つきで出す。"""
    price = _fact(h, "料金", "料金*")
    cond = _fact(h, "受け入れ条件", "受け入れ（公式サイトの文）", "受け入れ")
    big = _fact(h, "大型犬の条件")
    visit = h.get("visit") or _txt(_fact(h, "見学・面会", "見学", "面会"))
    resv = _fact(h, "予約の条件")
    med = _fact(h, "病院", "体制")
    cam = _fact(h, "見守りカメラ")
    care = _fact(h, "ふくまれるお世話", "お世話", "介護", "食事")
    spec = h.get("spec", "")
    medv = " ".join(x for x in (_txt(med), "獣医師が常駐" if _vet_resident(h) and not med else "", ("見守りカメラ：" + _txt(cam)) if cam else "") if x)
    acc = " ".join(x for x in (h.get("animals", ""), _txt(cond), ("大型犬の条件：" + _txt(big)) if big else "") if x)
    vis = " ".join(x for x in (visit, ("予約の条件：" + _txt(resv)) if resv else "") if x)
    return [
        ("yen", "費用例" if re.search(r"入所金・月額", _txt(price)) else "料金", _guard(_txt(price), True), price),
        ("paw", "受け入れ", acc, cond),
        ("eye", "見学・面会", vis, None),
        ("med", "医療・見守り", medv, med),
        ("care", "預け方・お世話" if h.get("stay") else "お世話", "／".join(x for x in (_stay(h), _txt(care)) if x), care),
    ]


# 預け方（rojin.json の stay。公式サイトの文で確かめたもの。Nori 2026-11-30「老犬ホームにデイケアとかも入れて欲しい」）
STAY_L = (("day", "日帰り"), ("short", "数日だけ"), ("long", "長く・最期まで"), ("visit", "家に来てくれる"))
def _stay(h):
    st = h.get("stay") or {}
    return "・".join(l for k, l in STAY_L if k in st)


def rojin_overlay(h):
    """写真に重ねる強み（公式サイトの項目に書いてあるものだけ・最大2つ）。"""
    out = []
    if _vet_resident(h): out.append("獣医師が常駐")
    cam = _fact(h, "見守りカメラ")
    # 「設置なし」「確認用」「公開はありません」のカメラの文は強みにしない（キーワードだけで出さない）
    if cam and not re.search(r"設置(なし|して(い)?ない)|ありません|確認用|なし|非公開|スタッフ(用|のみ)", _txt(cam)): out.append("見守りカメラ")
    st = _fact(h, "体制")
    if st and re.search(r"(24時間.{0,6}(スタッフ|職員)|(スタッフ|職員).{0,6}24時間).{0,4}常駐", _txt(st)) and "獣医" not in _txt(st) and not re.search(r"常駐(では|は)?(ありません|していません|しておりません|いません)|常駐なし|不在", _txt(st)): out.append("スタッフが24時間常駐（公式サイトの記載）")
    tx = _fact(h, "送迎")
    # 出どころが老人ホームの紹介サイト（r-guide.jp/sakoujyu）の送迎は、その犬の施設の送迎と確かめられていないので強みにしない
    if tx and re.search(r"無料", _txt(tx)) and not _PICK_HOLD.search(_txt(tx)) and "r-guide.jp/sakoujyu" not in (tx.get("src") or ""): out.append("送迎無料")
    return out[:2]


def rojin_detail(h):
    """たたむ中身：のこりの項目すべて（出典と確認日つき）と登録番号。"""
    used = {"料金", "受け入れ条件", "受け入れ（公式サイトの文）", "受け入れ", "大型犬の条件", "病院", "体制", "見守りカメラ", "ふくまれるお世話", "お世話", "介護", "食事", "見学・面会", "見学", "面会"}
    rows = []
    for f in h.get("facts", []):
        rows.append((f["k"], f["v"], f.get("src"), f.get("checked")))
    # 「入所金・月額は各」の書き方の施設に付けていた「確認できていません」の注記は出さない（Nori 2026-11-29。公式サイトの文はそのまま上に出ている）
    if h.get("reg"): rows.append(("動物取扱業の登録番号", h["reg"], h.get("url"), None))
    return rows


# 独立の確認で、送迎の条件（対象・期間・予約）が一覧の文だけでは足りない、または出どころが確かでないと分かった施設は、強みの札を出さない
_PICK_OVERLAY_HOLD = {"PHt2ed3d70", "PHt2263df3", "PHk421d80", "PHk1f2da2", "PHked1389", "PHte77e6ca", "PH-HT040", "PHcc73017", "PH-ST0959", "PHk6d7568", "PH-ST0758", "PHnk146", "PHk30dc58", "PHt01f8cce"}  # 後ろの6件は、その施設のホテルのページ以外（トリミングの利用者向けなど）に書いてある送迎で、ホテルの利用者の送迎と確かめられていない
_PICK_HOLD = re.compile(r"休止|停止|対象外|頭以上|のみ|限り|曜日|条件")


def _pickup_free(h):
    if h.get("id") in _PICK_OVERLAY_HOLD: return ""
    tx = _txt(_fact(h, "送迎"))
    if not tx or re.search(r"行っておりません|行っていません|ありません|不可|できません|なし", tx) or _PICK_HOLD.search(tx): return ""
    m = re.search(r"([^。、「」（）()\s]{2,10}(?:市内|区内|町内|圏内|エリア内|周辺|以内))[^。]{0,14}無料", tx)
    if not m: return ""
    tok = re.sub(r"^.*(送迎は|[^一-龥ぁ-んァ-ンヶケヵ々A-Za-z0-9ー.])", "", m.group(1))
    if re.search(r"[、，,・]" + re.escape(tok), tx): return ""  # 地名の並びの一つだけを取り出すと足りなくなるので出さない
    if len(tok) < 3 or re.fullmatch(r"(市内|区内|町内|圏内|周辺|以内|エリア内)", tok) or re.match(r"(市内|区内|町内|圏内|周辺|以内)", tok): return ""
    if "隣接区" in tx and tok.endswith("区内"): tok += "・隣接区"  # 公式の文は「〇〇区内及び隣接区」
    return tok + "は送迎無料" + ("（猫のホテル）" if "猫専用" in tx else "")


_ADD = re.compile(r"(?<![\d円,，])[+＋]\s*[\d,，]+\s*円|延長|追加|時間外|割増|オプション|別途|超過|加算|深夜|早朝|繁忙|連休|年末年始|アップ|UP|増し|増|プラス|円増|上乗せ|手数料|出張料|出張費|交通費|初回|引き|OFF|割引|値引|基本料金?\s*[+＋]|基本料金?に|基本料金?(の|より)|鍵|初回登録|登録料|面談|消毒|緊急|投薬|入居金|入所金|入会金|初期費用|予備費|預かり金|預り金|保証金|医療費|治療費")


_MONEY = r"[\d,，.]+\s*万?\s*円|[\d.]+\s*万"
_SEASON = re.compile(r"年末年始|ゴールデンウィーク|GW|お盆|繁忙期?|連休")
_SURCH = re.compile(r"追加|増し?|アップ|UP|プラス|割増|加算|別途|上乗せ|かかり|かかる|いただ|頂|[+＋]\s*[\d,，]+|引き|OFF")


def _addon_only(v):
    """お金の出てくる文（／。で区切った1つずつ）が、すべて延長・追加・時間外などの上乗せの文か。そうなら、基本料金は書かれていない。
    かっこの中は数えない。上乗せの言葉より前に金額がある文、上乗せの言葉のない金額つきの文があれば、基本料金ありとして、そのまま出す。"""
    v = re.sub(r"[(（【][^)）】円¥￥]*[)）】]", "", v)  # 円のないかっこ（税込・交通費別途などの注記）は数えない
    if re.search(r"基本料金[はが:：\s]{0,3}(" + _MONEY + ")", v): return False
    add = 0
    for s in re.split(r"[／/。\n]|(?<=円)[+＋]", v):
        if not re.search(r"[円万¥￥]", s): continue
        if _SEASON.search(s) and not _SURCH.search(s) and re.search(r"(1|１|一)泊|[1１一]日", s) and re.search(_MONEY, s): return False  # 「年末年始は1泊3,100円」のように季節の名前をつけた1泊の料金そのもの（上乗せの言葉がない）。季節の料金として、そのまま出す
        k = _ADD.search(s)
        if not k and not add: return False  # 最初にお金が出てくる文が上乗せの文でないなら、基本の料金とみなす
        if k:
            pre = s[:k.start()]
            if re.fullmatch(r"アップ|増し?|UP|up|プラス|加算|追加|割増|円増", k.group(0)) and not re.match(r"[^\d¥￥]{0,6}[\d¥￥]", s[k.end():]):
                pre = re.sub(r"[+＋]?\s*[\d,，]+\s*円[^、。]{0,3}$", "", pre)  # 金額のあとに来て、次に金額が続かない言葉（1,000円追加・500円アップ）の金額は、上乗せの額そのもの。「1泊3,300円プラス散歩500円」の3,300円は基本
            if re.search(_MONEY + r"|[¥￥]\s*\d", pre): return False
            add += 1
        elif re.search(r"[0-9０-９]+\s*(分|時間|泊|回)[^、。]{0,4}[\d,，¥￥]", s): return False  # 「40分：4,000円」のような基本の形
        elif len(re.sub(r"[\d,，.~〜～+＋\s円¥￥頭匹税込別0-9日×＝]", "", s)) > 2: return False
    return add > 0


_ROJ_EXTRA = re.compile(r"入居金|入所金|入会金|初期費用|予備費|預かり金|預り金|保証金|医療費|治療|追加|プラス|別途|延長|時間外|割増|加算|アップ|OFF|オフ|引き|オムツ|介護代|介護料|シニア料金|[+＋]")
_ROJ_DISC = re.compile(r"(以[後降]|[2２]回目)[^、。／]*(割|OFF|オフ|引)")


def _nobase_rojin(v):
    """老犬ホーム：入所金・預かり金・医療予備費・追加料金・割引などの文（、。／・で区切った1つずつ）を除いて、金額の残る文がなければ、基本の料金（月額・1泊など）は書かれていない。"""
    if not v or not re.search(r"[円万¥￥]", v): return False
    v = re.sub(r"[(（【][^)）】円万]*[)）】]", "", v)
    rest = [c_ for c_ in re.split(r"[、。／/・＋\n]", v) if re.search(r"[円万¥￥]", c_) and not _ROJ_EXTRA.search(c_) and not _ROJ_DISC.search(c_)]
    return not rest


def _guard(v, rojin=False):
    if v and rojin and _nobase_rojin(v):
        return "入所金・追加料金など：" + v  # 「未確認」とは出さない（Nori 11/29）。公式サイトに書いてある文をそのまま
    if rojin: return v  # 老犬ホームは上の専用の判定だけを使う（シッター用の判定には回さない）
    return ("延長・追加料金など：" + v if v and _addon_only(v) else v)


def _base_price(t):
    """1泊（1日）の基本料金の文か。時間外・延長・追加の料金だけの文は基本料金にしない。"""
    return bool(re.search(r"(1|１|一)泊|宿泊|お泊|1日|１日|24時間|泊まり|/泊", t)) and not re.match(r"\s*(時間外|延長|追加|オプション)", t)


def hotel_fields(h):
    """ペットホテルの判断に効く5つ。値は公式サイトの項目から。なければ「未確認」。
    料金は1泊の基本料金と追加料金（時間外・延長など）を分ける。設備・体制は、公式に書いてある項目ごとに名前をつけて出す（まとめて「安心」とは言わない）。"""
    price = _fact(h, "料金")
    cond = _fact(h, "受け入れ条件", "受け入れの注意")
    animal = _fact(h, "対象の動物")
    hours = _fact(h, "営業・受付時間")
    stay = _fact(h, "預かり期間")
    pick = _fact(h, "送迎")
    resv = _fact(h, "予約のしかた", "予約")
    pv = _txt(price)
    if not pv: pr = ""
    elif _base_price(pv) and not _addon_only(pv): pr = pv
    else: pr = "追加料金など：" + pv
    tv = (h.get("trust") or {}).get("vet", {}) if isinstance(h.get("trust"), dict) else {}
    eq = []
    # 絞り込みの印（data-flags）は「その言葉が書いてある」だけで、可否の根拠にならない（「送迎なし」「大型犬不可」でも付く）。事実として出さない。もとのカードの施設ごとの文は「詳しく見る」に残す
    if h.get("private_room"): eq.append("個室：あり")
    if h.get("camera"): eq.append("見守りカメラ：あり")
    if h.get("night_staff"): eq.append("夜間のスタッフ：あり")
    if h.get("run"): eq.append("ドッグラン：あり")
    if tv.get("v"): eq.append("獣医・病院：" + tv["v"])
    acc = " ".join(x for x in (_txt(animal), _txt(cond), ("大型犬 " + str(h["max_kg"]) + "kgまで") if h.get("large") and h.get("max_kg") else "", "") if x)
    # 入居先の休業日と連動する場合は、曜日が確定した定休日とは区別する。
    off = _fact(h, "定休日", "施設の休業日")
    hr = " ".join(x for x in (_txt(hours), ("定休日：" + _txt(off)) if off and "定休日" not in _txt(off) else _txt(off), _txt(stay), ("予約：" + _txt(resv)) if resv else "") if x)
    # Nori 2026-11-30「最低限の項目をそろえて」：料金・受け入れ・受付時間・休み・送迎・駐車場の5行（設備・体制は写真の上の強みと「詳しく見る」へ）
    park = _fact(h, "駐車場")
    hv = " ".join(x for x in (_txt(hours), _txt(stay), ("予約：" + _txt(resv)) if resv else "") if x)
    pk = " ".join(x for x in (_txt(pick), ("駐車場：" + _txt(park)) if park and "駐車" not in _txt(park) else _txt(park)) if x)
    return [
        ("yen", "料金", pr, price),
        ("paw", "受け入れ", acc, cond or animal),
        ("clock", "受付時間", hv, hours),
        ("cal", "休み", _txt(off), off),
        ("car", "送迎・駐車場", pk, pick or park),
    ]


def hotel_overlay(h):
    out = []
    # 大型犬の「〜kgまで」は料金表の体重の区分だけでは強みにしない（受け入れの文があるときだけ別に判断する）
    pf = _pickup_free(h)
    if pf: out.append(pf)
    tv = (h.get("trust") or {}).get("vet", {}) if isinstance(h.get("trust"), dict) else {}
    if tv.get("v") and re.search(r"獣医|動物病院", tv["v"]): out.append("動物病院が併設")
    if h.get("night_staff"): out.append("夜もスタッフ")
    if h.get("private_room"): out.append("個室")
    if h.get("camera"): out.append("見守りカメラ")
    if h.get("run"): out.append("ドッグラン")
    return out[:2]


def hotel_detail(h):
    rows = [(f["k"], f["v"], f.get("src"), f.get("checked")) for f in h.get("facts", [])]
    t = h.get("trust", {})
    if isinstance(t, dict) and t.get("reg"):
        r = t["reg"]; ka = "・".join(x for x in (r.get("kind"), r.get("auth")) if x)
        v = r.get("no", "") + (f"（{ka}）" if ka else "")
        if r.get("until"): v += "／有効期限：" + r["until"]
        if isinstance(r.get("registry"), dict) and r["registry"].get("asof"): v += f"／{r['registry'].get('name','')}の登録簿：{r['registry']['asof']}時点"
        rows.append(("動物取扱業の登録番号", v, r.get("src"), r.get("checked")))
    return rows


def sitter_fields(h):
    """ペットシッター（家に来てくれる）の判断に効く5つ。事業者の公式の項目だけ。お客さんの家が分かる書き方はしない。"""
    price = _fact(h, "料金")
    trip = _fact(h, "交通費・出張費", "出張費")
    area = _fact(h, "対応エリア")
    animal = _fact(h, "対応する動物")
    ins = _fact(h, "保険")
    reg = _fact(h, "動物取扱業")
    first = _fact(h, "初回・契約")
    canc = _fact(h, "キャンセル料")
    key = _fact(h, "鍵")
    hrs = _fact(h, "営業・受付時間")
    pay = _fact(h, "お支払い")
    pv = " ".join(x for x in (_guard(_txt(price)) if price else "", ("出張費：" + _txt(trip)) if trip else "") if x)  # 料金の項目がなく出張費・交通費だけのときは、出張費を料金として見せない
    av = h.get("area") or _txt(area)
    an = _txt(animal) or h.get("animals", "")
    sv = " ".join(x for x in (("保険：" + _txt(ins)) if ins else "", ("動物取扱業：" + _txt(reg)) if reg else "") if x)
    rv = " ".join(x for x in (("初回・契約：" + _txt(first)) if first else "", ("キャンセル料：" + _txt(canc)) if canc else "", ("鍵：" + _txt(key)) if key else "") if x)
    # Nori 2026-11-30：料金・来てくれる地域・受付時間・受け入れ・保険・登録の5行（契約・キャンセル・鍵・お支払いは「詳しく見る」）
    return [
        ("yen", "料金", pv, price),
        ("pin", "来てくれる地域", av, area),
        ("clock", "受付時間", _txt(hrs), hrs),
        ("paw", "受け入れ", an, animal),
        ("med", "保険・登録", sv, ins or reg),
    ]


def sitter_overlay(h):
    out = []
    _reg = _fact(h, "動物取扱業")
    if _reg and "登録証" not in _txt(_reg): out.append("動物取扱業：登録ありと公式に記載")  # 登録証の画像だけの記載は、画像を見て確かめるまで出さない
    _ins = _fact(h, "保険")
    if _ins:
        _t = _txt(_ins)
        out.append("保障制度：加入と公式に記載" if "保障制度" in _t else ("グループの保険：加入と公式に記載" if _t.startswith("グループ") else "保険：加入と公式に記載"))
    return out[:2]


def sitter_detail(h):
    return [(f["k"], f["v"], f.get("src"), f.get("checked")) for f in h.get("facts", [])]


_LESSON = (("教室", r"教室|グループ|スクール"), ("出張", r"出張|訪問"), ("預かり訓練", r"預かり訓練|預かりトレーニング|寄宿"), ("個別レッスン", r"個別|マンツーマン|プライベート"), ("オンライン", r"オンライン"), ("問題行動の相談", r"問題行動|かむ|吠え|ほえ"), ("パピー", r"パピー|子犬|仔犬"), ("犬の保育園", r"保育園|幼稚園"), ("アジリティ", r"アジリティ"), ("預かり", r"(?<!訓練)お?預かり(?!訓練)"))


def trainer_fields(h):
    """しつけ・トレーナーの5行（Nori 2026-11-30）：料金・教え方・場所／来てくれる地域・受付時間・資格・団体。"""
    price = _fact(h, "料金")
    hrs = _fact(h, "営業・受付時間")
    area = _fact(h, "対応エリア")
    trip = _fact(h, "出張費", "交通費・出張費")
    sv = h.get("services", "") + " " + " ".join(_txt(f) for f in h.get("facts", []) if f.get("k") in ("しつけの方法", "初回・体験", "預かり", "方法"))
    how = "・".join(n for n, rx in _LESSON if re.search(rx, sv)) or ("しつけ" if "しつけ" in sv else "")
    place = " ".join(x for x in ((("教室：" + h["addr"]) if h.get("addr") and (h.get("area") or area) else h.get("addr", "")), ("出張：" + (h.get("area") or _txt(area))) if (h.get("area") or area) else "") if x)
    cf = None if h.get("cert") else _fact(h, "資格")  # 公式サイトの文に書いてある資格（2026-11-30、データの cert がないときだけ）
    cred = " ".join(x for x in (h.get("cert") or _txt(cf), h.get("assoc") or "") if x)
    pv = " ".join(x for x in (_guard(_txt(price)) if price else "", ("出張費：" + _txt(trip)) if trip and price else "") if x)
    return [
        ("yen", "料金", pv, price),
        ("paw", "教え方", how, None),
        ("pin", "場所・来てくれる地域", place, area),
        ("clock", "受付時間", _txt(hrs), hrs),
        ("cert", "資格・団体", cred, cf),
    ]


def trainer_overlay(h):
    out = []
    t = " ".join(_txt(f) for f in h.get("facts", []) if f.get("k") in ("料金", "初回・体験"))
    if re.search(r"(体験|お試し|初回)[^。]{0,10}(無料|0円)|無料(体験|カウンセリング|相談)", t): out.append("初回無料あり")
    elif _fact(h, "初回・体験"): out.append("初回体験あり")
    if re.search(r"オンライン", h.get("services", "")): out.append("オンラインも")
    # 資格の認定団体の一覧で本人が載っていると分かった資格（Y&I Dog Academy 2026-12-04 のお申し出）
    for c in [k for k in (h.get("cred_listed") or {}) if k != "checked"]: out.append(c + "の資格を確認済み")
    if h.get("assoc_listed") or h.get("assoc"): out.append("団体の名簿に掲載")
    return out[:2]


def trim_fields(h):
    """トリミングの5行（Nori 2026-11-30）：料金・受付時間・休み・お店／出張・駐車場・送迎。"""
    price = _fact(h, "料金")
    hrs = _fact(h, "営業・受付時間")
    off = _fact(h, "定休日")
    park = _fact(h, "駐車場")
    pick = _fact(h, "送迎")
    area = _fact(h, "対応エリア")
    sv = h.get("services", "")
    out_ = bool(re.search(r"出張|訪問|トリミングカー|シャンプーカー|ワゴン", sv)) or bool(h.get("car") or h.get("in_home"))
    kind = "・".join(x for x in (("お店（サロン）" if h.get("shop") or not out_ else ""), (("出張：" + (h.get("area") or _txt(area))) if (h.get("area") or area) else ("出張（来てくれる）" if out_ else ""))) if x)
    pk = " ".join(x for x in ((("駐車場：" + _txt(park)) if park and "駐車" not in _txt(park) else _txt(park)), ("送迎：" + _txt(pick)) if pick and "送迎" not in _txt(pick) else _txt(pick)) if x)
    return [
        ("yen", "料金", _guard(_txt(price)), price),
        ("clock", "受付時間", _txt(hrs), hrs),
        ("cal", "休み", _txt(off), off),
        ("pin", "お店・出張", _txt(_fact(h, "営業状況")) if h.get("closed") else kind, area),
        ("car", "駐車場・送迎", pk, park or pick),
    ]


def trim_overlay(h):
    out = []
    if h.get("cat_only"): out.append("猫専門")
    elif h.get("cat"): out.append("猫もOK")
    if h.get("large"): out.append("大型犬もOK")
    if h.get("senior"): out.append("シニアも")
    if h.get("pickup"): out.append("送迎あり")
    return out[:2]


def trainer_detail(h):
    rows = plain_detail(h)
    al = h.get("assoc_listed") or {}
    ls = [k for k in al if k != "checked"]
    lab = {"JAHA": "JAHAのしつけ教室一覧に掲載", "JAPDT": "JAPDTの会員トレーナー一覧に掲載"}
    cl = [k for k in (h.get("cred_listed") or {}) if k != "checked"]
    if cl: rows.append(("資格の確認", "・".join(c + "：認定団体の認定トレーナー一覧に掲載（資格を確認済み）" for c in cl), None, None))
    # 出典・確認日はカードに出さない（Nori 2026-11-30）
    if ls: rows.append(("団体の一覧", "・".join(lab.get(a, a) for a in ls) + "（会員の一覧に載っていることで、資格の認定ではない）", None, None))
    return rows


def plain_detail(h):
    return [(f["k"], f["v"], f.get("src"), f.get("checked")) for f in h.get("facts", [])]


SPEC = {"rojin": (rojin_fields, rojin_overlay, rojin_detail), "hotel": (hotel_fields, hotel_overlay, hotel_detail), "sitter": (sitter_fields, sitter_overlay, sitter_detail), "trainer": (trainer_fields, trainer_overlay, trainer_detail), "trim": (trim_fields, trim_overlay, plain_detail)}
DATA = {"rojin": ("rojin.json", "homes"), "hotel": ("hotels.json", "hotels"), "sitter": ("sitters.json", "sitters"), "trainer": ("trainers.json", "trainers"), "trim": ("grooming.json", "groomers")}


def _load(cat):
    fn, key = DATA[cat]
    j = json.load(open(os.path.join(HERE, fn), encoding="utf-8"))
    D = {}
    for x in j[key]:
        if cat == "hotel":
            D.setdefault(x["url"], []).append(x)
        else: D[x["id"]] = x
    return D


def _norm(t):
    import unicodedata
    return re.sub(r"[\s　・\-－()（）【】「」『』/／]|店$|本店|支店", "", unicodedata.normalize("NFKC", t)).lower()


def _end(h, i):
    d = 0
    for m in re.compile(r"<(/?)div\b[^>]*>").finditer(h, i):
        d += -1 if m.group(1) else 1
        if d == 0: return m.end()
    return -1


def _taxi_ok(h):
    # 行き先が公開されているときだけ。「所在地は見学の方に個別に案内」のところは出さない（行き先が分からない）
    # 家に来てくれるだけ（訪問介護だけ）の施設は行き先がないので出さない（2026-11-30）
    st = h.get("stay") or {}
    if st and set(st) == {"visit"}: return False
    return bool(h.get("addr")) and not re.search(r"個別|非公開|お問い合わせ", h.get("visit", ""))


_FLAG_SENT = ("大型犬を泊められる", "猫専用のホテル", "猫も泊められる", "動物病院が併設・運営", "送迎がある", "シニア・介護・投薬の子を受ける", "夜もスタッフがいる", "カメラで様子を見られる", "ドッグランがある")


# 先頭のお断りの言葉と、否定文の助詞だけを許す。近隣・有料・送迎などの併記は対象外。
_NO_PARKING = re.compile(r"(?:(?:大変|誠に)?恐れ入(?:る|ります)が[、, ]+)?(?:当店(?:に|には)?|当施設は|当サロンは)?(?:専用)?駐車(?:場|スペース)[ ：:]*(?:[はが]\s*)?(?:なし|無し|ありません|ございません)[。]?")


def _without_negative_parking(tag, fields):
    """固定行が駐車場なしとだけ書くカードは、駐車場ありで絞り込まない。併記の条件はそのまま。"""
    if not any(lab in ("送迎・駐車場", "駐車場・送迎") and val and _NO_PARKING.fullmatch(val)
               for _, lab, val, _ in fields):
        return tag
    def keep(m):
        tags = html.unescape(m.group(1)).split("|")
        if "駐車場" not in tags:
            return m.group(0)
        tags = [x for x in tags if x != "駐車場"]
        return f' data-ft="{E("|".join(tags))}"' if tags else ""
    return re.sub(r' data-ft="([^"]+)"', keep, tag, count=1)


def card(blk, h, cat, more=None, compact=False):
    fields, overlay, detail = SPEC[cat]
    if cat == "sitter" and not h.get("animals"):  # 対応する動物：項目がなければ、一覧の絞り込みに使っている「対応する動物」（data-fit の at）を使う
        at = re.search(r'data-fit=\'\{[^\']*"at":"([^"]+)"', blk[:2500])
        if at: h = dict(h, animals=html.unescape(at.group(1)))
    ot = re.match(r"<div[^>]*>", blk).group(0)
    ot = re.sub(r'class="([^"]*)"', lambda m: f'class="{m.group(1)} pc"', ot, count=1)
    _fid = re.search(r' data-fid="([^"]+)"', ot)
    if _fid and cat not in ("trainer", "trim") and not re.search(r" id=\"", ot): ot = ot[:-1] + f' id="c-{_fid.group(1)}">'  # 県・市のページへのリンクが、カードの位置まで開くための目印
    if cat in ("trainer", "trim"):  # 来てくれる地域（もとのカードの 🚗 の行）。find.js が data-ar で読み、市区町村でしぼる
        _ar = [m_.group(2) for m_ in re.finditer(r'<p class="ux-c-l[^"]*"><i[^>]*>([^<]*)</i><span[^>]*>(.*?)</span></p>', blk) if "🚗" in m_.group(1)]
        if _ar: ot = ot[:-1] + f' data-ar="{re.sub(r"<[^>]+>", "", _ar[-1]).strip()}">'
    ph = re.search(r'<div class="cs-ph.*?(?=<div class="fc-body">)', blk, re.S)
    ph = ph.group(0) if ph else ""
    ov = overlay(h)
    chip = ""
    if ov and ph and 'class="cs-ph-c"' in ph:
        ph = re.sub(r"(<small class=\"cs-ph-c\")", '<div class="pc-ov">' + "".join(f"<span>{E(x)}</span>" for x in ov) + r"</div>\1", ph, count=1)
    elif ov:  # 写真の説明欄がない（写真なし）カードは、文字の札で見せる（写真の証拠ではなく、公式サイトの記載の札）
        chip = '<p class="pc-st">' + "".join(f"<span>{E(x)}</span>" for x in ov) + "</p>"
    name, url = h["name"], h["url"]
    locv = h.get("addr") or h.get("area") or "".join(h.get("prefs", [])) + h.get("city", "")
    fl = fields(h)
    # 料金の文が長い施設：カードの上には「代表の料金＋必ずかかる別料金」の要約（facts の sum）、全文は「詳しく見る」の最初に置く（事実は1つも消さない）
    _full = []
    _fl2 = []
    for icn, lab, val, f in fl:
        if icn == "yen" and isinstance(f, dict) and f.get("sum") and val == f.get("v") and not _nobase_rojin(f["sum"]):  # 上の _guard と同じ判定を要約にもかける（基本の料金が書かれていない文を、基本の料金のように見せない）
            _full.append(("料金（全文）", val, f.get("src"), f.get("checked")))
            val = f["sum"]
        _fl2.append((icn, lab, val, f))
    fl = _fl2
    _hl = {}  # 料金の見出し（2026-12-07）：公式の文から「単位 ¥最安〜（税の表記）」。作れない文は公式の文のまま。全文は「詳しく見る」の先頭に残す
    if cat in ("hotel", "trainer", "sitter"):
        from pricefmt import headline as _headline
        for _k, (icn, lab, val, f) in enumerate(fl):
            if icn == "yen" and isinstance(f, dict) and val and val == f.get("v") and not f.get("sum"):
                _hv = _headline(val, cat)
                if _hv:
                    _hl[_k] = _hv
                    _full.append(("料金（全文）", val, f.get("src"), f.get("checked")))
    from cardtext import tidy as _tidy  # 写したままの印・区切り・かっこ・ほかの分野の文を取る（Nori 2026-11-30 のスクショ）
    fl = [(i_, l_, _hl[k_] if k_ in _hl else (_tidy(v_, l_, cat) if isinstance(v_, str) else v_), f_) for k_, (i_, l_, v_, f_) in enumerate(fl)]
    if cat in ("hotel", "trim"):
        ot = _without_negative_parking(ot, fl)
    loc = "" if any(v == locv or (cat in ("trainer", "trim") and v and locv in v) for _, _, v, _ in fl) else f'<p class="pc-loc pin"><span>{E(locv)}</span></p>'  # 同じ文を2回出さない
    cl = h.get("closed")  # いま受け入れを休止（公式サイトの表示）。JSなしでも見える札と、さがす箱(find.js)が読む目印
    if cl: ot = ot[:-1] + ' data-closed="1">'
    top = f'<div class="pc-top"><a class="pc-n" href="{E(url)}" target="_blank" rel="noopener"><b>{E(name)}</b></a>' + (f'<span class="pc-cl">{E(cl)}中</span>' if cl else "") + f'{loc}</div>'
    li = []
    for icn, lab, val, f in fl:
        if not val:  # 公式サイトに書いていない項目：行は消さず、灰色の「未確認」の札を出す（固定の行・施設どうしを見比べやすくする。Nori 2026-12-10 の方針案）。「不可」「×」「非対応」と読める出し方はしない。「事業者に問い合わせ」の文は出さない
            li.append(f'<li class="{icn} uc"><b>{lab}</b><span><em>未確認</em></span></li>')
            continue
        v = E(val)
        li.append(f'<li class="{icn}"><b>{lab}</b><span>{v}</span></li>')  # 項目の絵はCSS（::before）。1枚ずつSVGを置かない（重いページの容量のため。ラベルの文字が意味を持つ）
    shown = " ".join(v for _, _, v, _ in fl)
    rows = [r for r in detail(h) if r[1] not in shown]  # カードの項目にそのまま出した文は、くり返さない
    rows = _full + [r for r in rows if not any(r[1] == fv for _, fv, _, _ in _full)]  # 全文は1回だけ（上の「料金（全文）」に置いたので、もとの「料金：」の行はくり返さない）
    # もとのカードに書いてあった施設ごとの記載（「そのほか」の中・条件の1行・一覧の行）のうち、新しい項目にも出ていないものは消さずに「詳しく見る」に残す
    _n = lambda x: re.sub(r"[、。，,．・：:／/（）()\s]", "", x)
    have = _n(shown + " " + " ".join(r[1] for r in rows) + " " + locv + " " + " ".join(ov))
    old_txt = []
    for rx_ in (r'<div class="fc-more-b">(.*?)</div></details>', ):
        for m_ in re.finditer(rx_, blk, re.S): old_txt += re.findall(r"<small[^>]*>(.*?)</small>", m_.group(1), re.S)
    old_txt += re.findall(r'<p class="fc-line"[^>]*><span[^>]*>(.*?)</span></p>', blk, re.S)
    old_txt += re.findall(r'<p class="ux-c-l[^"]*"><i[^>]*>[^<]*</i><span>(.*?)</span></p>', blk, re.S)
    kept = []
    for x in old_txt:
        x = html.unescape(re.sub(r"<[^>]+>", "", x)).strip()
        if len(x) < 6 or re.match(r"(出典|確認日)", x) or re.search(r"(公式サイト|店舗一覧|サイト)より$", x): continue
        _r = x
        for lab_ in _FLAG_SENT: _r = _r.replace(lab_, "")
        if not _r.replace("・", "").strip(): continue  # 「その言葉が書いてある」だけで作った旧チップの文（gen_hotels.CONDS の言葉だけをつないだ1行）は、事実として残さない。本物の文の中の言葉は消さない
        if len(x) < 6: continue
        body = x.split("：", 1)[1] if "：" in x[:20] else x
        if "：" not in x[:20]:  # 項目名のない一文：すでに出ている文と半分以上が同じなら、くり返さない
            from difflib import SequenceMatcher
            nb_ = _n(x)
            mm_ = SequenceMatcher(None, have, nb_, autojunk=False).find_longest_match(0, len(have), 0, len(nb_)) if nb_ and have else None
            if mm_ and mm_.size >= 5:
                rest_ = re.sub(r"お世話する|お世話|いたします|できます|します|です|ます|する|こと", "", nb_[:mm_.b] + nb_[mm_.b + mm_.size:])
                if len(rest_) == 0:  # すでに出ている文の言い回し違いだけ。条件・金額・日付などの固有の語が残るときは落とさない
                    if os.environ.get("CP_LOG"): open(os.environ["CP_LOG"], "a", encoding="utf-8").write(f"{h.get('id','')}\t{x}\t{[r[1] for r in fl if r[2]]}\n")
                    continue  # 「項目名：中身」の形は、中身がすでに出ていれば、くり返さない
        nb, nx = _n(body), _n(x)
        if nx in have or nb in have or nx in _n(" ".join(kept)): continue
        if any(len(_n(r[1])) >= 6 and _n(r[1]) in nx for r in rows): continue  # すでに出ている項目の値をふくむ文
        if any(len(_n(v_)) >= 6 and nb in _n(v_) for _, _, v_, _ in fl): continue  # カードの項目の文の一部
        kept.append(x)
    def _lab(x):
        m_ = re.match(r"([^：]{2,10})：(.+)", x, re.S)
        return (m_.group(1), m_.group(2)) if m_ else ("ほかの記載", x)
    rows = rows + [(*_lab(x), None, None) for x in kept]
    # 「項目名：中身」を1つの文として出す（元のカードの書き方と同じ）。項目名を別のタグに分けると、検索に出すかどうかの字数（thin_gate）が、同じ事実でも減る
    _nolab = lambda k, v: re.sub(r"^" + re.escape(k) + r"\s*[:：]\s*", "", v)  # 「定休日：定休日：…」のように値が項目名で始まるときは、項目名を1回だけ
    rows = [(k, _tidy(v, k, cat), s_, c) for k, v, s_, c in rows]
    _shn = _n(" ".join(v_ for _, _, v_, _ in fl if isinstance(v_, str)))
    rows = [r for r in rows if r[1] and not (len(_n(r[1])) >= 4 and _n(r[1]) in _shn)]  # そろえたあとにカードの項目と同じになった文は、くり返さない
    dl = "".join((f"<p>{E(k)}：{E(_nolab(k, v))}</p>" if k != "ほかの記載" else f"<p>{E(v)}</p>") for k, v, s, c in rows)
    _cf = [f_ for _, _, _, f_ in fl if isinstance(f_, dict)] + [f_ for f_ in h.get("facts", []) if f_.get("v") and f_["v"] in shown]  # 行の文に組み込んだ項目（出張費・保険・登録など）の出典も集める
    _tr = h.get("trust") if isinstance(h.get("trust"), dict) else {}
    _cf += [x for k_, x in _tr.items() if k_ != "reg" and isinstance(x, dict) and x.get("v") and (x["v"] in shown or x["v"] in dl)]  # 判断項目の引用ごとの出典と確認日（引用ごとに日付がちがうときは、そのまま見せる）
    srcs = list(dict.fromkeys([(f_.get("src"), f_.get("checked")) for f_ in _cf if f_.get("src")] + [(s, c) for k, v, s, c in rows if s]))  # 出典と確認日は同じものを1回だけ
    if not SHOW_SRC: srcs = []  # Nori 2026-11-30「出典公式サイトとかは裏側で持っておいて。表には出さないで」：出典と確認日はデータ（facts の src・checked）にだけ持ち、カードには出さない
    elif not srcs and rows and url and cat == "rojin" and (h.get("verified") or {}).get("checked"):  # ろうけんホームの紹介文：公式サイトで内容を確かめたものだけ、公式サイトを出典に（日付は記録の確認日があるときだけ）
        srcs = [(url, h["verified"]["checked"])]
    elif not srcs and rows and SHOW_SRC:  # ホテル・シッター：項目ごとの出典がない分類データ。公式サイトの出典だと見せない
        dl += _UNV
    if srcs:
        from urllib.parse import urlparse
        host = urlparse(url).netloc
        _sl = {f_["src"]: f_["srclabel"] for f_ in h.get("facts", []) if f_.get("src") and f_.get("srclabel")}  # 公式サイトではない出典（県の公表名簿など）は、項目に srclabel を書いたものだけ、その名前で見せる。書いていない出典は今までどおり「公式サイト」
        def one(i, s, c):
            same = compact and urlparse(s).netloc == host  # 重いページだけ：公式サイトと同じサイトの出典は、リンクを重ねず「公式サイト」と確認日だけ（カードの公式サイトのボタンと同じ）
            if s in _sl:
                return f'<a href="{E(s)}" target="_blank" rel="noopener">{E(_sl[s])}</a>' + (f"（確認日 {E(c)}）" if c else "")
            lab = f'<a href="{E(s)}" target="_blank" rel="noopener">公式サイト{"" if i == 0 else i + 1}</a>' if not same else f'公式サイト{"" if i == 0 else i + 1}'
            return lab + (f"（確認日 {E(c)}）" if c else "")
        dl += "<small>出典：" + "／".join(one(i, s_, c) for i, (s_, c) in enumerate(srcs[:4])) + "</small>"
    _rt = ""
    if cat in ("trainer", "trim") and ' data-to="' in ot:  # 通う場所のある施設の経路は「くわしく見る」の中（tests/route-in-details。もとのカードのリンク）
        rt = re.search(r'<a href="([^"]+)"[^>]*data-route>([^<]+)</a>', blk)
        if rt: _rt = f'<p><a href="{rt.group(1)}" target="_blank" rel="noopener" data-route>{rt.group(2)}</a></p>'
        if dl and not compact: dl += _rt  # 重いページ（compact）では、タクシー料金のボタン（行き先つき）があるカードの経路は省く（地図はタクシーのフォームでも見られる）
    if more:  # 全国のページが重いときは、くわしい中身を県のページのカードに置き、ここからリンクする（カードは減らさない）
        det = f'<p class="pc-m"><a href="{E(more)}">県のページで詳しく見る（料金・条件の全文）→</a></p>' + (f'<details class="pc-d"><summary>経路</summary>{_rt}</details>' if _rt else "")
    else:
        det = f'<details class="pc-d"><summary>詳しく見る</summary><div class="pc-dl">{dl}</div></details>' if dl else ""  # 追加の項目がなくても、出典と確認日（元のデータにあるものだけ）は必ず見られるようにする
    btn = [f'<a href="{E(url)}" target="_blank" rel="noopener">公式サイト ↗</a>']
    from urllib.parse import quote
    # ペットタクシーの料金：行き先が公開されているときは行き先を入れて開く。公開されていない（個別案内など）ときは、行き先なしの通常の料金ページ
    # Nori 2026-11-29「意味ないよね？」：行き先の入っていない料金ページへのリンクは出さない。
    # 住所があればその住所、ホテルで市区町村まで分かれば「施設名（市区町村）」を行き先に入れる（フォームの例と同じ書き方）。
    # シッターは家に来てくれるので出さない。所在地を個別に案内する施設も出さない
    dest, go = "", ""
    if cat in ("trainer", "trim"):  # 行き先はもとのカードの data-to だけ（支店が複数・出張だけ・住所が決まらない施設は data-to がない。tests/trainer-no-dest）
        _to = re.search(r' data-to="([^"]*)"', ot)
        if _to and re.search(r"[都道府県市区町村郡]", html.unescape(_to.group(1))): dest = html.unescape(_to.group(1))
    elif cat != "sitter" and _taxi_ok(h): dest = h["addr"]
    elif cat == "hotel" and h.get("city") and not re.search(r"個別|非公開|お問い合わせ", h.get("visit") or ""):
        _pf = (h.get("prefs") or [""])[0] if len(h.get("prefs") or []) == 1 else ""
        dest = f"{name}（{'' if h['city'].startswith(_pf) else _pf}{h['city']}）"
    if dest:
        to = "/?to=" + "".join(c if ord(c) > 127 or c.isalnum() else quote(c, safe="") for c in dest[:80]) + "#form"  # 日本語はそのまま（ページを重くしない。葬儀のカードと同じ書き方）
        # Nori 2026-12-02「カードについてるタクシー料金って唐突すぎて、uxがわるい」：公式サイトと並ぶ大きいボタンにしない。
        # ボタンの上に「行き方」の1行として、何のためのリンクかが分かる言葉で小さく置く（pc-go）
        go = f'<p class=pc-go><a{" class=fac-taxi" if cat in ("trainer", "trim") else ""} href="{to}">ここまでペットタクシーで行く' + ("" if compact else "<small>（料金の目安）</small>") + '</a></p>'  # 大きいページ（compact）では「（料金の目安）」を省いて容量を節約
    score = re.search(r'<div class="emg-score" data-id="[^"]*"></div>', blk)  # サイトの中の口コミ（外へ飛ばさない）
    body = top + f'<ul class="pc-f">{"".join(li)}</ul>' + "" + det + go + f'<div class="pc-a">{"".join(btn)}</div>'

    if cat != "rojin" and score: body += score.group(0)  # 口コミの枠（tools/gmap_reviews.py。名前と住所で照らし合わせ、押したときだけ取り寄せる）
    if cat == "rojin":  # 口コミ：確かめ済みの場所IDがある施設だけ枠を付ける（押したときだけ取り寄せ・取り寄せた地図の住所が合わなければ何も出ない）。ほかは「未確認」。外へは飛ばさない・点数を作らない
        import rojin_review
        _rid = h.get("id")
        body += (f'<div class="emg-score" data-id="{E(_rid)}" data-rg="1"></div>' if _rid in rojin_review.verified_ids() else '')  # 口コミの場所が確かめられない施設は何も出さない
    if cat == "hotel":  # 施設ページ（tools/gen_facpages.py）があるホテルは、カードからつなぐ（夜間病院のカードのリンクと同じ文）
        import gen_facpages as _FP
        _ids = _FP.HOTEL_PAGE_IDS if _FP.HOTEL_PAGE_IDS is not None else _FP.HOTEL_IDS
        _x = next((y for y in _FP.HOTELS if y["id"] == h.get("id")), None) if h.get("id") in _ids else None
        if _x: body += f'<p class="pc-dt"><a href="{E(_FP.hthref(_x))}">{E(name)}のくわしい情報（料金・条件・行き方）→</a></p>'  # class は pc-m にしない（_relink が「県のページで詳しく見る」専用に使っているため）
    return ot + ph + '<div class="fc-body">' + chip + body + "</div></div>"


def _hotel_detail_record(tag, records):
    # gmap/cardskin identify detail-page cards with a prefixed city and stable ID.
    # The caller has already selected records by exact official URL.
    def attr(key):
        return html.unescape((re.search(r' ' + key + r'="([^"]+)"', tag) or [None, ""])[1])
    fid, nm, city, pref = map(attr, ("data-fid", "data-name", "data-city", "data-pref"))
    if not (fid and nm and city and pref):
        return None
    matches = [x for x in records if x["id"] == fid and x["name"] == nm
               and pref in x.get("prefs", []) and city == pref + (x.get("city") or "")]
    return matches[0] if len(matches) == 1 else None


def _convert(h, cat, D, lite, compact=False):
    out, pos, n = [], 0, 0
    if cat == "hotel":
        rx = re.compile(r'<div class="emg-item emg-co fc cs"[^>]*>(?=.*?class="ux-c-n" href="([^"]+)")', re.S)
    else:
        rx = re.compile(r'<div class="emg-item emg-co fc cs"[^>]*? data-cat="%s" data-fid="([^"]+)"[^>]*>' % cat)
    for m in rx.finditer(h):
        key = html.unescape(m.group(1))
        if m.start() < pos or key not in D: continue
        hit = D[key]
        if cat == "hotel":
            # 同じ公式URLを使う別の店・別の支店の事実を借りない：市区町村がカードと同じ1件に決まるときだけ
            cy = re.search(r' data-city="([^"]*)"', m.group(0))
            cy = html.unescape(cy.group(1)) if cy else ""
            exact = _hotel_detail_record(m.group(0), hit)
            c2 = [exact] if exact is not None else ([x for x in hit if x.get("city") == cy] if cy else (hit if len(hit) == 1 else []))
            nm0 = re.search(r'class="ux-c-n"[^>]*><b>(.*?)</b>', h[m.start():m.start() + 6000], re.S)
            cname = _norm(html.unescape(re.sub(r"<[^>]+>", "", nm0.group(1)))) if nm0 else ""
            # 市区町村が同じ1件でも、カードの名前と記録の名前が合わないときは（同じ公式URLの別の支店など）事実を借りない
            if exact is None and len(c2) == 1 and cname and not (_norm(c2[0]["name"]) in cname or cname in _norm(c2[0]["name"])): c2 = []
            if len(c2) != 1:
                nm = re.search(r'class="ux-c-n"[^>]*><b>(.*?)</b>', h[m.start():m.start() + 6000], re.S)
                c2 = [{"name": html.unescape(re.sub(r"<[^>]+>", "", nm.group(1))) if nm else hit[0]["name"], "url": hit[0]["url"], "prefs": [], "city": cy, "facts": []}]
            hit = dict(c2[0])
            fgm = re.search(r' data-flags="([^"]*)"', m.group(0))
            hit["_flags"] = fgm.group(1).split() if fgm else []
        j = _end(h, m.start())
        if j < 0: continue
        if cat == "hotel" and not re.match(r'.*?class="ux-c-n" href="%s"' % re.escape(m.group(1)), h[m.start():j], re.S): continue
        more = None
        if lite:  # この箱（県）の見出しのリンク
            sec = h.rfind('<section class="emg-pref"', 0, m.start())  # 同じ県の箱の見出しにリンクがあるときだけ（ほかの県のリンクは使わない）
            lk = re.match(r'<section class="emg-pref"[^>]*><h4><a href="([^"]+)"', h[sec:sec + 400]) if sec >= 0 else None
            more = lk.group(1) if lk else None
        out.append(h[pos:m.start()]); out.append(card(h[m.start():j], hit if cat == "hotel" else D[key], cat, more, compact)); pos = j; n += 1
    out.append(h[pos:])
    return "".join(out), n


def _gz(x):
    # tests/info-light.test.cjs は node の zlib（レベル9）で数える。python の gzip とは数百バイトずれるので、同じ node で数える
    import subprocess
    r = subprocess.run(["node", "-e", "const z=require('zlib');let b=[];process.stdin.on('data',d=>b.push(d)).on('end',()=>console.log(z.gzipSync(Buffer.concat(b),{level:9}).length))"], input=x.encode("utf-8"), capture_output=True, check=True)
    return int(r.stdout)


def _fin(h2):
    return h2.replace("</head>", CSS_LINK + "</head>", 1)  # 見た目は /pc.css（ページごとに重ねない。build が書く）


_UNV = "<small>出典：登録時の分類</small>"
SHOW_SRC = False  # カードに出典・確認日を出すか（Nori 2026-11-30「表には出さないで」）。出典はデータにだけ持つ
_SRC_RX = re.compile(r'<small>出典：.*?</small>', re.S)


def _fixbare(h, cat, D):
    """すでに変換したページで、出典のない「詳しく見る」に公式サイトを出典として足す（日付は記録の確認日があるときだけ）。"""
    if 'class="pc-d"' not in h: return h
    if not SHOW_SRC:  # すでに作ったページに残っている出典の行も消す。中身が空になった「詳しく見る」は出さない
        h = h.replace("（料金・条件の全文と出典）", "（料金・条件の全文）")
        h = re.sub(r'<details class="pc-d">(?:(?!</details>).)*?</details>', lambda m: _SRC_RX.sub("", m.group(0)), h, flags=re.S)
        return re.sub(r'<details class="pc-d"><summary>詳しく見る</summary><div class="pc-dl"></div></details>', "", h)
    parts = re.split(r'(?=<div class="emg-item)', h)
    for k, b in enumerate(parts):
        m = re.search(r'<details class="pc-d">(?:(?!</details>).)*?</div></details>', b, re.S)
        if not m or "出典：" in m.group(0): continue
        a = re.search(r'<div class="pc-a"><a href="([^"]+)"', b)
        if not a: continue
        url = html.unescape(a.group(1))
        src = _UNV
        if cat == "rojin" and ((D.get((re.search(r' data-fid="([^"]+)"', b) or [None, None])[1]) or {}).get("verified") or {}).get("checked"):
            fid = re.search(r' data-fid="([^"]+)"', b)
            rec = D.get(fid.group(1)) if fid else None
            c = rec["verified"]["checked"]
            src = f'<small>出典：<a href="{E(url)}" target="_blank" rel="noopener">公式サイト</a>' + (f"（確認日 {E(c)}）" if c else "") + "</small>"
        g = m.group(0)
        parts[k] = b.replace(g, g[:-len("</div></details>")] + src + "</div></details>", 1)
    return "".join(parts)


def _ROJIN_BASE():
    """tests/rojin-national-baseline.test.cjs の BASE（全国のページに出し続ける老犬ホーム）"""
    try:
        t = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tests", "rojin-national-baseline.test.cjs"), encoding="utf-8").read()
        return tuple(re.findall(r'"(R\w+)"', t.split("const BASE=")[1].split(";")[0]))
    except Exception: return ()


def page(h, cat, D):
    if 'id="pc-css"' in h or "/pc.css" in h: return _fixbare(h, cat, D)
    h2, n = _convert(h, cat, D, False)
    if not n: return h
    if len(h2) > 150000 and _gz(_fin(h2)) > LIMIT:
        # 全国のページが重すぎるとき：カードは1枚も減らさず、まず出典のリンクを軽くし、次に「詳しく見る」の中身を県のページのカードに置く。それでも重ければ faccard.py と同じ県ごとの件数の絞り込み
        h2, n = _convert(h, cat, D, False, True)
        if _gz(_fin(h2)) > LIMIT: h2, n = _convert(h, cat, D, True, True)
        if _gz(_fin(h2)) > LIMIT:
            import faccard
            if cat == "hotel":
                # 2026-12-11 ペットホテルの全国のページは faccard で固定の施設（_HOTEL_NATIONAL_KEEP）に絞り込み済み。ここで件数を絞ると固定の施設が落ち、市の行が見出しだけの空になる（#1280）。固定の施設は1枚も落とさないので、ここでは絞り込まない（出来上がりの重さは tests/info-light.test.cjs の上限 61,440 と tests/pet-hotel-national-baseline.test.cjs が見る）
                pass
            else:
                ret = (faccard._ROJIN_NATIONAL_KEEP + _ROJIN_BASE()) if cat == "rojin" else ()  # 2026-11-30 老犬ホームの全国のページ：前から出ていた施設（tests/rojin-national-baseline.test.cjs）をここでも押し出さない
                for keep in (8, 6, 4, 3, 2):
                    h3 = faccard._trim(h2, keep, ret)
                    if _gz(_fin(h3)) <= LIMIT: h2 = h3; break
                else: h2 = faccard._trim(h2, 2, ret)
    return _fin(h2)


_PCD = re.compile(r'<details class="pc-d"><summary>詳しく見る</summary><div class="pc-dl">(.*?)</div></details>', re.S)
_LAZY_JS = ('<script>document.addEventListener("toggle",function(v){var d=v.target;if(!d.open||!d.getAttribute||!d.getAttribute("data-more")||d.getAttribute("data-done"))return;'
            'd.setAttribute("data-done","1");var b=d.querySelector(".fc-more-b");fetch(d.getAttribute("data-more")).then(function(r){return r.json()})'
            '.then(function(j){var k=d.getAttribute("data-mid");if(b&&j[k])b.innerHTML=j[k]}).catch(function(){d.removeAttribute("data-done")})},true);</script>')


def _lazy_pc(h, dp, root):
    """施設の多い県のページ（東京のしつけなど）で、5行にしたカードが重さの上限を超えるときは、「詳しく見る」の中身だけを同じフォルダの more.json に分け、
    開いたときに読む（faccard._lazy と同じしくみ・同じスクリプト。カードの5行・さがす欄・ボタンはそのまま）。"""
    mp = os.path.join(dp, "more.json")
    try: store = json.load(open(mp, encoding="utf-8"))
    except Exception: store = {}
    url = "/" + os.path.relpath(dp, root).replace(os.sep, "/") + "/"
    out, i, k = [], 0, 0
    for m in _PCD.finditer(h):
        j = h.rfind('data-fid="', 0, m.start())
        if j < 0: continue
        fid = "pc:" + h[j + 10:h.find('"', j + 10)]
        keep = "".join(re.findall(r"<p>団体の一覧：.*?</p>", m.group(1)))  # 「一覧に載っているだけ」の日付つきの文はページに残す（tests/trainer-assoc-listed）
        store[fid] = m.group(1)
        out.append(h[i:m.start()])
        out.append(keep + f'<details class="pc-d" data-more="{url}more.json" data-mid="{E(fid)}"><summary>詳しく見る</summary><div class="pc-dl fc-more-b">読みこんでいます…</div></details>')
        i = m.end(); k += 1
    out.append(h[i:])
    if not k: return h
    json.dump(store, open(mp, "w", encoding="utf-8"), ensure_ascii=False)
    h2 = "".join(out)
    if 'getAttribute("data-more")' not in h2: h2 = h2.replace("</body>", _LAZY_JS + "\n</body>", 1)
    print("cardpolicy: 重いので「詳しく見る」を more.json に", k, os.path.relpath(mp, root))
    return h2


def build(root, cats=("rojin", "hotel", "sitter", "trainer", "trim")):
    n = 0
    open(os.path.join(root, "pc.css"), "w", encoding="utf-8").write(CSS + "\n")
    top = {"rojin": "rojin-home", "hotel": "pet-hotel", "sitter": "pet-sitter", "trainer": "dog-trainer", "trim": "trimming"}
    for cat in cats:
        D = _load(cat)
        for dp, dn, fn in os.walk(os.path.join(root, top[cat])):
            if "index.html" not in fn: continue
            f = os.path.join(dp, "index.html")
            t = open(f, encoding="utf-8").read()
            u = page(t, cat, D)
            if u != t and 'id="pc-css"' in u and len(u) > 150000 and _gz(u) > 61440 - 400 and os.path.relpath(f, root) != os.path.join("pet-hotel", "index.html"):  # ホテルの全国のページは tools/hotel_national.py が軽いカードにする
                u = _lazy_pc(u, dp, root)
            if u != t: open(f, "w", encoding="utf-8").write(u); n += 1
    for cat in cats: _relink(root, top[cat])
    return n


def _relink(root, top):
    """全国のページの簡易カード（県のページで詳しく見る）のリンクを、カードが実際にある宛先に直す。県のページにカードがなければ（市のページだけにある）、その市のページ。見つからないときはリンクを出さず、中身をカードに戻すのではなく、このカードだけ宛先なし（呼び出し側が検出できるよう例外にする）"""
    where = {}
    pages = {}
    for dp, dn, fn in os.walk(os.path.join(root, top)):
        if "index.html" not in fn: continue
        rel = "/" + os.path.relpath(dp, root).replace(os.sep, "/") + "/"
        if rel == "/" + top + "/": continue
        t = open(os.path.join(dp, "index.html"), encoding="utf-8").read()
        pages[rel] = t
        for m in re.finditer(r'<div class="emg-item[^>]*? data-fid="([^"]+)"', t):
            where.setdefault(m.group(1), []).append(rel)
    f = os.path.join(root, top, "index.html")
    t = open(f, encoding="utf-8").read()
    if 'class="pc-m"' not in t: return
    parts = re.split(r'(?=<div class="emg-item[^>]*? data-fid=")', t)
    for k, blk in enumerate(parts):
        if 'class="pc-m"' not in blk: continue
        m = re.match(r'<div class="emg-item[^>]*? data-fid="([^"]+)"', blk)
        if not m: continue  # data-fid のないカード（ホテルなど）は、県の箱の見出しのリンクのまま（_convert の more が同じ県のページ）
        fid = m.group(1)
        c = sorted(set(where.get(fid, [])), key=lambda r: (r.count("/"), r))
        if not c and ' data-near="1"' in blk[:blk.find(">") + 1] and any(f'data-fid="{fid}"' in p and ' data-near="1"' not in p[:p.find(">") + 1] for p in parts):
            # 2026-12-01 県のページがない県（施設が1か所）の施設の「近くの施設」の写し：リンク先は全国のページの本物のカード。写しの id は重ならないよう変える
            blk = blk.replace(f' id="c-{fid}"', f' id="c-{fid}-n"', 1)
            parts[k] = re.sub(r'(<p class="pc-m"><a href=")[^"]*"', lambda q: q.group(1) + "/" + top + "/#c-" + fid + '"', blk, count=1)
            continue
        if not c: raise SystemExit(f"relink: {top} {fid} 宛先のページがない")
        parts[k] = re.sub(r'(<p class="pc-m"><a href=")[^"]*"', lambda q: q.group(1) + c[0] + "#c-" + fid + '"', blk, count=1)
    t2 = "".join(parts)
    if t2 != t: open(f, "w", encoding="utf-8").write(t2)


if __name__ == "__main__":
    import sys
    print("cardpolicy", build(sys.argv[1] if len(sys.argv) > 1 else "."), "pages")
