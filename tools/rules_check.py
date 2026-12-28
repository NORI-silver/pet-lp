#!/usr/bin/env python3
"""[G] 言われる前に止める：サイトの決まり（AGENTS.md「品質の決まり」）を、公開の前に機械で確かめる（Nori 2026-11-16
「今僕が指示してることとか、指示しなくてもできるようにしたい」）。

使い方:
  python3 tools/rules_check.py .            → 新しい違反があれば終了コード1（PRごとに seo-check.yml で動く）
  python3 tools/rules_check.py . --all      → 前からの違反（tools/rules_baseline.json）も全部出す（週1回の見回り用）
  python3 tools/rules_check.py . --prune    → 直った違反を rules_baseline.json から消す（gen_areas.py の最後でも動く）

見ること（どれも Nori さんに言われたこと。日付は AGENTS.md）:
  words     使わない言葉（使える会社・公式サイトに書いてあること・当サイトで調べた◯件 など）
  hole      下書きの穴（◯◯・○○・XX・TODO）が画面に出ている
  removed   消した部品がもどってきた（動物病院の「いま具合が悪いとき」の箱 など）
  tally     運営側の集計（しらべた自治体の数・調べた◯件）を見せている
  prefgrid  都道府県のボタン・リンクを20個以上、たたまずに並べている（何画面も使う）
  intro     最初のさがす欄・見出しの前の文が長い（REASONS.intro の字数）
  search    施設の分野の入口・県のページで、さがす欄より前に記事・目次が来ている
  wall      図・表・箇条書き・見出しのない文が長く続く（文字の壁）
前からある違反は tools/rules_baseline.json に入っていて、新しく増えたものだけで止める（直ったものは --prune で消える。
足して逃げない）。新しい決まりを足したら、ここと AGENTS.md の「品質の決まり」の両方に書く。
"""
import html, json, os, re, sys
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
PREFS = ["北海道", "青森", "岩手", "宮城", "秋田", "山形", "福島", "茨城", "栃木", "群馬", "埼玉", "千葉", "東京", "神奈川",
         "新潟", "富山", "石川", "福井", "山梨", "長野", "岐阜", "静岡", "愛知", "三重", "滋賀", "京都", "大阪", "兵庫", "奈良",
         "和歌山", "鳥取", "島根", "岡山", "広島", "山口", "徳島", "香川", "愛媛", "高知", "福岡", "佐賀", "長崎", "熊本", "大分",
         "宮崎", "鹿児島", "沖縄"]
PREF_SLUGS = {"hokkaido", "aomori", "iwate", "miyagi", "akita", "yamagata", "fukushima", "ibaraki", "tochigi", "gunma", "saitama",
              "chiba", "tokyo", "kanagawa", "niigata", "toyama", "ishikawa", "fukui", "yamanashi", "nagano", "gifu", "shizuoka", "aichi",
              "mie", "shiga", "kyoto", "osaka", "hyogo", "nara", "wakayama", "tottori", "shimane", "okayama", "hiroshima", "yamaguchi",
              "tokushima", "kagawa", "ehime", "kochi", "fukuoka", "saga", "nagasaki", "kumamoto", "oita", "miyazaki", "kagoshima", "okinawa",
              }  # 県のページ
HOSP_SUB = {"night", "cat", "exotic", "large-dog", "visit"}  # 動物病院の条件のページ
AREA_RE = re.compile(r"^[^\s]{1,14}?(市|区|町|村|郡)[^\s]{0,6}?\s*(?:[（(]?\d+\s*(件|軒|か所|院|社|施設|団体|店)[)）]?|[（(]\d+[)）])$")  # 市区町村＋件数のリンク
PREF_RE = re.compile(r"^(%s)(都|道|府|県)?(・[^\d（(]{1,8})?\s*([（(]?\d+\s*(件|軒|か所|院|社|施設|団体|店|頭)?[)）]?|[（(]?(0件|しらべ中|まだ)[)）]?)?$" % "|".join(PREFS))

# 使わない言葉（seo_check.py の BAN・VERIFY_CLAIM のほか）。(正規表現, 理由)
WORDS = [
    (r"(?<![にて])使える会社", "「条件に合う会社」と書く（Nori 11/15）"),
    (r"公式(?:サイト|ページ)に書いて(?:ある|あった)こと", "「公式ページに書いてあること」はやめる（Nori 11/16）"),
    (r"当サイトで(?:調べ|しらべ)", "運営側の作業を見せない（Nori 11/16）"),
    (r"手配料", "「無料」と書く（Nori 10/31）"),
    (r"最大5社", "社数の上限はない（Nori 11/01）"),
    (r"\d+分以内に(?:返|ご連絡|お返事)", "返事の時間を約束しない（Nori 10/31）"),
    (r"先に答え", "「先に答え」の札は使わない（答えの文を見出しに。Nori 11/14）"),
    (r"公式(?:サイト|ページ)?の?情報(?:だけ|のみ)を?(?:載せ|掲載|のせ)", "「公式の情報だけ載せています」と言わず、くらべる表・おすすめの理由など独自の価値を出す（Nori 11/22）"),
    (r"この子OK|この子オッケー", "札は何が合うかをそのまま書く（Nori 11/15）"),
    (r"(?:くわしく|詳しく|詳細)は(?:リンク先|公式(?:サイト|ページ)|各(?:自治体|施設)のページ)(?:で|を|へ)", "読む人には価値がない。書いてあることを読んで書く（Nori 11/16「詳しくはリンク先では価値ゼロです」）"),
]
# ○ は表の印にも使うので、穴は「◯◯」（「」の中の例は除く）と TODO などだけ
HOLES = re.compile(r"(?<![「『])◯◯(?![」』一])|(?<![A-Za-z])(?:TODO|FIXME|XXX)(?![A-Za-z])|\{\{|\}\}")
# 消した部品（クラス・属性・文）。Nori さんが消すように言ったもの
REMOVED = [
    (re.compile(r'class="hf-sos"|\bdata-sos\b|いま具合が悪いとき'), "動物病院の「いま具合が悪いとき」の箱（Nori 11/16 で消した）"),
    (re.compile(r'写真を見る</button>'), "「写真を見る」のボタン（Nori 11/15「いらない」）"),
    (re.compile(r'/img/stock/|\bdata-pics="|class="ux-img"'), "カードの汎用の「イメージ」写真（Nori 11/16「その施設のやつ使って」。その施設の写真だけ）"),
    (re.compile(r'(?:くわしく|詳しく)はリンク先'), "「くわしくはリンク先で」（スクリプトの中も。Nori 11/16「価値ゼロ」）"),
    (re.compile(r'data-k="？"|\[\'？\',\'不明\''), "「？不明」の印を並べる（分からないことは並べず1行に。Nori 11/16）"),
    (re.compile(r'<select id="(?:ffPref|hospPref)" aria-label="都道府県"(?![^>]*\bhidden\b)|id="hfQ"|id="ffQ"|<datalist id="hfCities"'), "さがす欄の「どこで」を県の選択欄＋文字の欄に戻した（県と市区町村の2ボックスで、県はいくつでも・市区町村の候補。Nori 11/16・11/24。/place.js）"),
    (re.compile(r'data-k="(?:a:small|a:bird|big|sen)"[^>]*>[^<]*</button>(?:(?!</div>).)*data-k="猫"|data-k="cat_only" data-l="猫専用"(?! data-g="a")'), "さがす欄の軸がまざっている（どの動物・うちの子の条件・サービスの内容を分ける。Nori 11/16「意味不明」。猫専用は「どの動物」の軸＝data-g=\"a\" の中だけ。Nori 2026-11-23 第2弾で採用）"),
    (re.compile(r'の案内には書かれていません|class="hn-unk"'), "「どの動物を受け入れるかは…書かれていません」の箱（Nori 11/16 佐倉市のスクショ。書いていないことは出さない）"),
    (re.compile(r'<h1>[^<]*迷子・犬の登録・引取りの窓口'), "迷子・登録・引取りを1つの窓口の一覧にまとめたページ（Nori 11/17「全然違うテーマ」。/jichitai/maigo/・touroku/・tebanasu/ に分け、困りごとから次にやることを出す）"),
    (re.compile(r'class="jc-br"|のページの中）を見る'), "迷子の窓口の「住まい → 窓口」の図・分かりにくいボタン（Nori 11/16「何を言ってるかわからない」。市区町村を入れて窓口1枚）"),
]
TALLY = re.compile(r"(?:しらべ|調べ|確かめ|確認し)た(?:自治体|市区町村|施設|病院|会社|件|数)|(?:しらべ|調べ)た数|しらべ済み|調査済みの(?:自治体|市区町村)"
                   r"|\d+(?:件|か所|社)(?:の公式サイト)?を(?:しらべ|調べ)|全国\d+か所の真ん中|：\d+／\d+")  # 2026-11-16 スマホ点検で見つけた「54件を調べて」「全国91か所の真ん中」「個別火葬：3／5」
INTRO_MAX = 120      # 施設の分野で、さがす欄・最初の見出しの前に置いてよい文の字数（h1 の下のリード文をふくむ）
INTRO_MAX_GUIDE = 250  # 記事で、最初の見出しの前に置いてよい字数（リード文と、答えの「まとめ」の文まで）
WALL_MAX = 500       # 図・表・箇条書き・見出しなしで続けてよい文の字数
PREFGRID_MAX = 19    # たたまずに並べてよい都道府県のボタン・リンクの数
# 施設の分野（さがす欄が先に来ること）。tools/uikit.py の ALL と同じ。病院は /hospital/ の下の夜間などもふくむ
FAC_CATS = ["hospital", "pet-hotel", "dogrun", "pet-sitter", "trimming", "dog-trainer", "rojin-home", "sougi", "joto",
            "inu-yado", "pet-yado", "inu-cafe", "jichitai", "hinan", "emergency"]
OWNER_CATS = ["pet-hotel", "pet-sitter", "trimming", "dog-trainer", "rojin-home", "sougi"]  # tools/ownerfit.py の CAT_WHO と同じ
SEARCH_MARK = re.compile(r'class="(?:[^"]*\s)?(?:ux-find|hf|hn-find|bf|ff-box|fit-box|pref-pick|ux-c|emg-item|fr|jc-pick)(?:\s[^"]*)?"|<select\b|<input\b(?![^>]*type="hidden")')
REASONS = {
    "taxicta": "料金を見るボタンがペット情報と乗車条件の直後にない",
    "unknown": "カードに「未確認」「不明」の表示がある（書いていない項目は出さない。Nori 11/29）",
    "cardlink": "カードのリンクがその施設のことでない先（一覧・行き先なしの料金ページ）へ行く（Nori 11/29）",
    "matchform": "タクシー候補の判定に使う入力欄が初期表示されていない（Nori 11/26）",
    "words": "使わない言葉", "hole": "下書きの穴（◯◯など）", "removed": "消した部品がもどった", "tally": "運営側の集計を見せている", "kv": "キービジュアルがない", "trust": "運営者と掲載の基準への表示がない",
    "areagrid": f"市区町村のリンクを{PREFGRID_MAX + 1}個以上たたまずに並べている（<details> でたたむ。12/7 /hospital/tokyo/ で22個・893px）",
    "prefgrid": f"都道府県のボタンを{PREFGRID_MAX + 1}個以上たたまずに並べている", "intro": f"さがす欄・見出しの前の文が{INTRO_MAX}字を超える",
    "search": "施設の分野で、さがす欄より前に記事・目次がある",
    "rival": "ほかのペット情報サイト・まとめサイト（競合）へリンクしている（Nori 11/22「老犬ケアのサイトにとばすとか強豪にリンクしてどうすんの？やめて」。施設の公式サイトに替えるか、公式サイトがなければ載せない。競合の一覧は rules_check.py の RIVALS）",
    "contact": "公式サイトも問い合わせ先もない施設を載せている（Nori 11/22「サイト開けなくて問い合わせないところは掲載しない」。データから外すか、公式サイト・獣医師会の一覧の電話（tel・tel_src）を入れる）",
    "owner": "施設の一覧のさがす欄に「よく使用される項目」がない（Nori 11/17「自分の子にあてはまるものを探してる」→ 2026-11-26 本人の指示で「よく使用される項目」に改名。tools/ownerfit.py）",
    "card": "タクシー以外の施設のカードが共通のカード（tools/cardskin.py の形）になっていない", "wall": f"図・表・箇条書きのない文が{WALL_MAX}字を超えて続く",
    "nosite": "しつけ・シッター・火葬／霊園・探偵・トリミングの事業者の公式サイトへのリンクがある（URL はデータにだけ持つ。Nori 12/2「公式サイトへの動線はなくして、裏側では持っておいて」。tools/nosite.py）",
    "cardsrc": "カードに出典・確認日を出している（データにだけ持つ。Nori 11/30「出典公式サイトとかは裏側で持っておいて。表には出さないで」。cardpolicy.SHOW_SRC）",
    "cardtext": "カードの行が公式サイトから写したままの形（※・区切りで終わる・かっこで囲んだだけ・項目名のくり返し・-->・¥・全角の数字・【】・箇条書きの印・~・「です」で終わる。Nori 11/30 のスクショと書き方の決まりの図。tools/cardtext.py の tidy で直す）",
    "cardcut": "カードの行の文が途中で切れている（「…」で終わる・行数を決めて隠す。Nori 11/30「カードの中の文章途中で切れてますけど」「全部直して」。画面では node tools/cardcut_check.cjs）",
    "placebox": "「どこで」が県と市区町村の2ボックスになっていない（生成された /place.js に pp-pref / pp-city がない。tools/place.js）",
}
BLOCK_BREAK = {"h2", "h3", "h4", "ul", "ol", "table", "figure", "img", "svg", "picture", "details", "dl", "blockquote", "form", "select", "button"}
VOID = {"br", "img", "input", "meta", "link", "hr", "source", "wbr", "area", "col", "embed", "param", "track"}


class Page(HTMLParser):
    """<main> の中だけを見る。script・style・テンプレートは飛ばす。"""

    def __init__(s):
        super().__init__(convert_charrefs=True)
        s.stack, s.in_main, s.skip = [], False, 0
        s.text = []                 # (文, 外側にある details/select/footer/nav があるか)
        s.prefs = []                # たたんでいない都道府県のリンク・ボタン
        s.areas = []                # たたんでいない市区町村のリンク
        s._a = None                 # いま開いている a・button の文
        s.intro, s.intro_done = 0, False
        s.wall, s.walls = 0, []
        s.first_toc = None          # 目次・記事へのリンクの位置
        s.first_search = None
        s.pos = 0

    def folded(s):
        return any(t in ("details", "select", "footer", "header", "noscript", "table") or "catbar" in c or "hub" in c or "crumb" in c
                   for t, c in s.stack)

    def handle_starttag(s, tag, a):
        a = dict(a)
        if tag == "main": s.in_main = True
        if not s.in_main: return
        if tag in ("script", "style", "template"): s.skip += 1; return
        if s.skip: return
        cls = a.get("class") or ""
        s.pos += 1
        attrs = " ".join(f'{k}="{v}"' for k, v in a.items() if v is not None)
        if s.first_search is None and (tag in ("select", "input") and a.get("type") != "hidden" or SEARCH_MARK.search(f'class="{cls}"')):
            s.first_search = s.pos
        if s.first_toc is None and (("art-toc" in cls or "toc" in cls.split()) or (tag == "a" and (a.get("href") or "").startswith("/guide/") and not s.folded())):
            s.first_toc = s.pos
        if tag in BLOCK_BREAK or "card" in cls or "tile" in cls or "ux-c" in cls or "emg-item" in cls or "vz-" in cls:
            if s.wall > WALL_MAX: s.walls.append(s.wall)
            s.wall = 0
        if not s.intro_done and (tag in ("h2", "select", "input", "form", "table") or s.first_search is not None):
            s.intro_done = True
        if tag in ("a", "button"): s._a = ""
        if tag not in VOID: s.stack.append((tag, cls))

    def handle_endtag(s, tag):
        if tag == "main":
            s.in_main = False
            if s.wall > WALL_MAX: s.walls.append(s.wall)
            return
        if not s.in_main: return
        if tag in ("script", "style", "template"): s.skip = max(0, s.skip - 1); return
        if s.skip: return
        if tag in ("a", "button") and s._a is not None:
            if PREF_RE.match(s._a.strip()) and not s.folded(): s.prefs.append(s._a.strip())
            elif AREA_RE.match(s._a.strip()) and not s.folded() and any(t == "li" or "pp-nav" in c for t, c in s.stack): s.areas.append(s._a.strip())
            s._a = None
        while s.stack:
            t, _ = s.stack.pop()
            if t == tag: break

    def handle_data(s, d):
        if not s.in_main or s.skip: return
        d2 = re.sub(r"\s+", "", d)
        if not d2: return
        if s._a is not None: s._a += d
        s.text.append(d)
        inner = [t for t, _ in s.stack]
        in_p = "p" in inner and not any(t in ("li", "td", "th", "button", "a", "label", "summary") for t in inner[-2:])
        pcls = next((c for t, c in reversed(s.stack) if t == "p"), None)
        # 前置きに数えるのは、ふつうの文（クラスなしの p とリード文）だけ。日付・写真の説明・注意書きは数えない
        if not s.intro_done and pcls is not None and pcls in ("", "lede") and "h1" not in inner and "nav" not in inner and "small" not in inner:
            s.intro += len(d2)
        if in_p and not s.folded(): s.wall += len(d2)


def pages(root):
    out = []
    for dp, dn, fn in os.walk(root):
        dn[:] = [d for d in dn if not d.startswith(".") and d not in ("tools", "node_modules", "tests", "img", "lib", "docs", "sns", "booking", "go", "hub")]
        if "index.html" in fn:
            rel = os.path.relpath(dp, root).replace(os.sep, "/")
            out.append("/" if rel == "." else "/" + rel + "/")
    return sorted(out)


_PH = None
def _photos_ok(root):
    global _PH
    if _PH is None:
        try: _PH = {f for x in json.load(open(os.path.join(root, "tools", "photos.json"), encoding="utf-8"))["items"] for f in x.get("photos", [])}
        except Exception: _PH = set()
    return _PH


def check_page(root, path):
    raw = open(os.path.join(root, path.strip("/"), "index.html"), encoding="utf-8").read()
    if 'http-equiv="refresh"' in raw[:3000]: return []
    p = Page(); p.feed(raw)
    body = "".join(p.text)
    found = []
    for pat, why in WORDS:
        m = re.search(pat, body)
        if m: found.append(("words", f"「{m.group()}」 {why}"))
    m = next((m for m in HOLES.finditer(body) if body.rfind("「", 0, m.start()) <= body.rfind("」", 0, m.start()) and "◯月" not in body[max(0, m.start() - 40):m.start()]), None)  # 「」の中や、「◯月◯日」のような書き方の例は除く
    if m: found.append(("hole", f"「{body[max(0, m.start() - 12):m.end() + 12].strip()}」"))
    for pat, why in REMOVED:
        if pat.search(raw): found.append(("removed", why))
    m = RIVAL_RE.search(raw)
    if m: found.append(("rival", m.group(1)))
    m = TALLY.search(body)
    if m: found.append(("tally", f"「{body[max(0, m.start() - 10):m.end() + 10].strip()}」"))
    m = re.search(r"<h1[^>]*>\s*<small>([^<]*\d[\d,]*\s*(?:件|店|か所|施設|軒|院|社|団体)[^<]*)</small>", raw)  # 見出しの上の件数（12/14 シッターの県のページ「323店・」）
    if m: found.append(("tally", f"見出しの上に件数「{m.group(1)}」"))
    if len(p.prefs) > PREFGRID_MAX: found.append(("prefgrid", f"{len(p.prefs)}個（<details> でたたむか、選択欄にする）"))
    if len(p.areas) > PREFGRID_MAX: found.append(("areagrid", f"{len(p.areas)}個（「{p.areas[0]}」…）"))
    parts = [x for x in path.split("/") if x]
    info = bool(parts) and (parts[0] in FAC_CATS or parts[0] == "guide")
    # タクシーのページ（トップの写し）はフォームが先にあり、形が決まっているので入口の文は数えない。記事はリード文が少し長くてよい
    listing = len(parts) == 1 or len(parts) == 2 and (parts[1] in PREF_SLUGS or parts[0] == "hospital" and parts[1] in HOSP_SUB)
    if info and p.intro > (INTRO_MAX if parts[0] != "guide" and listing else INTRO_MAX_GUIDE): found.append(("intro", f"{p.intro}字"))
    if parts and parts[0] in FAC_CATS and (len(parts) == 1 or len(parts) == 2 and (parts[1] in PREF_SLUGS or parts[0] == "hospital" and parts[1] in HOSP_SUB)) and p.first_toc is not None and (p.first_search is None or p.first_toc < p.first_search):
        found.append(("search", "さがす欄がない" if p.first_search is None else "目次・記事のリンクがさがす欄より前"))
    # 施設の一覧は、うちの子のこと（大きさ・シニア・薬・2頭以上など）でしぼれる（Nori 2026-11-17。tools/ownerfit.py の CAT_WHO）
    if len(parts) == 1 and parts[0] in OWNER_CATS and 'class="ux-find"' in raw and "よく使用される項目" not in raw:
        found.append(("owner", "全国の一覧のさがす欄"))
    # タクシー以外のカードは共通のカード1つ（Nori 2026-11-16「タクシー以外のカードは共通のやつにして」）。
    # 施設1つのページの入口の枠（data-cat つきの emg-co）だけは除く
    if parts and parts[0] in FAC_CATS:
        odd = [m for m in re.finditer(r'<div class="(emg-item[^"]*|yd-card[^"]*)"([^>]*)>', raw)
               if not re.search(r"\b(cs|ux-c|jc-card)\b", m.group(1)) and not ("data-cat=" in m.group(2) and " fc" not in m.group(1))]
        if odd: found.append(("card", f"{len(odd)}枚（{odd[0].group(1)}）"))
    # カードの写真は、使ってよいと確かめた写真（tools/photos.json の /img/fac/）だけ（Nori 2026-11-16「利用許諾が確認できる写真のみ掲載」「無断転載はしない」）
    bad = [u for u in re.findall(r'<div class="cs-ph"[^>]*><div class="cs-ph-s">(.*?)</div>', raw) for u in re.findall(r'src="([^"]+)"', u) if not u.startswith("/img/fac/") or u not in _photos_ok(root)]
    if bad: found.append(("photo", f"{len(bad)}枚（{bad[0][:60]}）"))
    if info and '<p class="emg-free">' in raw: found.append(("removed", "結果の前の「この一覧は無料の情報です」の断り書き（ページの下へ小さく。tidy.py）"))
    # 分野の入口にはキービジュアル（tools/keyvisual.py、Nori 2026-11-16「各カテゴリでキービジュアルいれて」）
    if "</footer>" in raw and 'href="/about/"' not in raw: found.append(("trust", "ページの下に運営者と掲載の基準への表示がない（portal.py の TRUST）"))
    if len(parts) == 1 and parts[0] in FAC_CATS and "data-kv" not in raw: found.append(("kv", "キービジュアルがない（keyvisual.py の KV に分野を足す）"))
    # カードの行は最後まで出す（Nori 2026-11-30）。文字で切った「…」と、カードの行の line-clamp を止める
    if parts and parts[0] in FAC_CATS:
        cut = re.findall(r'class="(?:ux-c-l[^"]*|fc-line[^"]*|pd-row[^"]*|pc-r[^"]*)"[^>]*>(?:(?!</p>|</div>).){0,400}?…</(?:span|dd|b|p)>', raw)
        if cut: found.append(("cardcut", f"{len(cut)}行（「…」で終わる）"))
        if re.search(r'(?:ux-c-l|fc-line|pc-r)[^{}]{0,40}\{[^}]*line-clamp:\s*[1-9]', raw): found.append(("cardcut", "カードの行に line-clamp"))
        # 出典・確認日はデータにだけ持ち、カードには出さない（Nori 2026-11-30「出典公式サイトとかは裏側で持っておいて。表には出さないで」）
        nsrc = len(re.findall(r'<div class="pc-dl">(?:(?!</details>).)*?<small>出典：', raw, re.S)) + len(re.findall(r'class="[^"]*\bsg-src\b', raw)) + raw.count('現地入りの出典')
        if nsrc: found.append(("cardsrc", f"{nsrc}枚"))
        # 公式サイトへの動線をなくした分野の事業者へのリンク（Nori 2026-12-02。tools/nosite.py が外す）
        import nosite
        if parts[0] not in nosite.OTHER and nosite.strip(raw, nosite.hosts_cached()) != raw: found.append(("nosite", "事業者の公式サイトへのリンク"))
        # 公式サイトから写したままの形（※・-->・区切りで終わる・かっこで囲んだだけ・項目名のくり返し）を止める（tools/cardtext.py）
        import cardtext
        vals = re.findall(r'<li class="[^"]*"><b>[^<]*</b><span>(.*?)</span></li>', raw)
        for dl_ in re.findall(r'<div class="pc-dl">(.*?)</div></details>', raw, re.S): vals += re.findall(r'<p>(.*?)</p>', dl_, re.S)
        vals += re.findall(r'<p class="fc-line"[^>]*><span[^>]*>(.*?)</span></p>', raw, re.S)
        vals += re.findall(r'<p class="ux-c-l[^"]*">(?:<i[^>]*>[^<]*</i>)?<span>(.*?)</span></p>', raw, re.S)
        badt = [(t, b) for t in (html.unescape(re.sub(r"<[^>]+>", "", v)).strip() for v in vals) if t for b in cardtext.bad(t)]
        if badt: found.append(("cardtext", f"{len(badt)}行（{badt[0][1]}：{badt[0][0][:40]}）"))
    if p.walls and "terms" not in parts: found.append(("wall", f"{max(p.walls)}字"))  # 規約は条文なので除く
    return found


# 掲載するのは、公式サイトがあるか問い合わせ先（病院は獣医師会の一覧の電話）があるところだけ
# （Nori 2026-11-22「サイト開けなくて問い合わせないところは掲載しない」）。開けるかは tools/site_snap.py の alive で見る
CONTACT_DATA = {"hotels.json": "url", "rojin.json": "url", "grooming.json": "url", "trainers.json": "url", "sitters.json": "url",
                "dogrun.json": "url", "joto_groups.json": "url", "sougi_facilities.json": "u", "vet_clinics.json": "url"}


# 競合のペット情報サイト・まとめサイト（Nori 11/22）。施設の公式サイトの代わりにリンクしない。見つけたら足す
RIVALS = ("rouken-care.jp", "ginnohige.jp", "pet-shukatsu-annai.jp", "cat-nagaiki.com", "trimeet.jp", "trimmingfan.com", "scarecrow-inc.jp", "ikeruwan.com", "uchinokono.jp", "cosewa.jp", "hotlines.shop", "wanco-professional.com", "inugoe.com", "rou-ken.com", "roukenhome-navi.com", "roukenhome.or.jp", "petlife.asia", "ipetclub.jp", "1-2-pet.com",
          "goodbreeder.jp", "ekiten.jp", "gyosha-guide.com", "trimtrim.jp", "localplace.jp", "inudia.com", "wanstown.com", "kyoshippo.jp",
          "dogparkjp.com", "wannyan-navi.jp", "miokuri-navi.com", "hug-u.pet", "catcafemap.com", "petpedia.jp", "epark.jp",
          "hotpepper.jp", "curama.jp", "zehitomo.com", "meetsmore.com", "itsumo.dog", "petpet.ne.jp", "torepet.com", "petsitter-search.com",
          "petokoto.com", "pet-home.jp", "jmty.jp", "satoya-boshu.net", "omusubi-pet.com", "godog-run.com", "dogrun-uzuz.com", "animaru-navi.com",
          "animalpark-pv.com", "uchinoshippo.jp", "rouken.rulez.jp", "olddogcat.com", "withdog.iconia.co.jp", "jalan.net", "ikyu.com",
          "tabelog.com", "retty.me", "e-sogi.com", "breeder-navi.jp", "minnanobreeder.jp",
          # 2026-12-17 データの点検で見つけた病院・トリミングの比較・まとめサイト
          "pet-systems.com", "petsite.jp", "neconome.com", "pochica.jp", "caloo.jp", "kanagawa-doctors.com", "navida.ne.jp", "ugpet.com",
          "anicom-ah.com", "doctorsfile.jp", "anicli24.com", "apokul.jp", "pets-review.com", "tekuteku.pet", "shisetsu-zukan.com",
          "nihon-byouin.jp", "vets-s.com", "health.ne.jp", "byoin-machi.net", "homemate-research-pet-clinic.com", "everpet.jp",
          "d-mypet.com", "pethomeweb.com", "misemiru.jp", "juusho.com", "usagi-mado.com", "anipita.jp", "waghub.jp", "jarmec.co.jp",
          "pet-db.jp", "pfirst.jp/partnerdetails", "itp.ne.jp/info", "inutosanin.jp")
RIVAL_RE = re.compile(r'href="https?://(?:[\w-]+\.)*(' + "|".join(re.escape(r) for r in RIVALS) + r')[/"?]')

def check_data(root):
    out = {}
    for fn, k in CONTACT_DATA.items():
        try:
            d = json.load(open(os.path.join(root, "tools", fn), encoding="utf-8"))
        except (OSError, ValueError):
            continue
        L = d if isinstance(d, list) else max([v for v in d.values() if isinstance(v, list)], key=len)
        for x in L:
            if not isinstance(x, dict) or x.get(k) or x.get("url") or (x.get("tel") and x.get("tel_src")):
                continue
            out.setdefault(f"/data/{fn}/{x.get('id') or x.get('name')}", []).append(("contact", x.get("name", "")))
        for x in L:  # url だけでなく facts の src なども見る
            if not isinstance(x, dict): continue
            m = RIVAL_RE.search(" ".join(f'href="{u}"' for u in re.findall(r'https?://[^"\s]+', json.dumps(x, ensure_ascii=False))))
            if m: out.setdefault(f"/data/{fn}/{x.get('id') or x.get('name')}", []).append(("rival", m.group(1)))
    return out


def check_place_js(root):
    # 「どこで」は県と市区町村の2ボックス（Nori 2026-11-24「県と市町村は分けた方がいいんじゃない。ボックス。」）。生成された /place.js で確かめる
    found = []
    try:
        js = open(os.path.join(root, "place.js"), encoding="utf-8").read()
    except OSError:
        return {}
    if "pp-pref" not in js or "pp-city" not in js:
        found.append(("placebox", "「どこで」が県と市区町村の2ボックスになっていない（tools/place.js）"))
    return {"/place.js": found} if found else {}


# カードのリンクは、その施設だけの先へ（Nori 2026-11-29「診療内容の詳細をおしたらただの一覧ページに遷移します。これ意味ないよね？」）
CARD_GENERIC_TAXI = re.compile(r'<a [^>]*href="/#form"[^>]*>(?:🚕 ?)?(?:タクシー料金|ペットタクシーの料金|ここまでペットタクシーで行く(?:(?:<small>)?（料金の目安）(?:</small>)?)?)</a>')


def check_cardlink(root):
    res = {}
    import glob as _g, json as _j
    for f in sorted(_g.glob(os.path.join(root, "hospital", "data", "*.json"))):
        try: recs = _j.load(open(f, encoding="utf-8"))
        except Exception: continue
        bad = [r["n"] for r in recs if r.get("pg") and not r["pg"].startswith("/hospital/night/")]
        if bad: res.setdefault("/hospital/data/" + os.path.basename(f), []).append(("cardlink", f"「診療内容の詳細」が一覧のページへ行く：{bad[0]} ほか{len(bad) - 1}院"))
    for cat in FAC_CATS:
        for f in _g.glob(os.path.join(root, cat, "**", "index.html"), recursive=True) + _g.glob(os.path.join(root, "find-data", cat, "*.json")):
            raw = open(f, encoding="utf-8").read().replace('\\"', '"')
            n = len(CARD_GENERIC_TAXI.findall(raw))
            if n: res.setdefault("/" + os.path.relpath(f, root).replace("index.html", ""), []).append(("cardlink", f"行き先の入っていないタクシー料金のリンク {n}件（行き先がないなら出さない）"))
    # カードの項目に「未確認」「不明」を出さない（Nori 2026-11-29。AGENTS.md B14「不明とは出さない」）
    UNK = re.compile(r'<i>未確認</i>|class="rv-unk">[^<]+<|口コミ未取得|基本料金：未確認|基本の月額：未確認|(?:は|：)不明</span>|確認できていません|確認できていない')
    for cat in FAC_CATS:
        for f in _g.glob(os.path.join(root, cat, "**", "index.html"), recursive=True) + _g.glob(os.path.join(root, "find-data", cat, "*.json")):
            raw = open(f, encoding="utf-8").read().replace('\\"', '"')
            n = len(UNK.findall(raw))
            if n: res.setdefault("/" + os.path.relpath(f, root).replace("index.html", ""), []).append(("unknown", f"{n}か所"))
    return res


def run(root):
    res = {path: v for path in pages(root) if (v := check_page(root, path))}
    res.update(check_cardlink(root))
    res.update(check_place_js(root))
    res.update(check_data(root))
    # タクシーの判定項目は初期表示。任意詳細へワクチンを戻さない（Nori 2026-11-26）。
    source = open(os.path.join(root, "index.html"), encoding="utf-8").read()
    found = []
    if re.search(r'<form\b[^>]*id="petForm"[^>]*class="[^"]*\b(?:s1|lite)\b', source) or re.search(r'classList\.(?:add|toggle)\("(?:s1|lite)"', source):
        found.append(("matchform", "ペット情報を初期状態や県の変更で隠している"))
    vaccine = source.find('予防接種<span')
    if vaccine < 0 or source.rfind('<details', 0, vaccine) > source.rfind('</details>', 0, vaccine):
        found.append(("matchform", "ワクチン欄が任意の折りたたみ内にあるか、なくなっている"))
    if found:
        res.setdefault("/", []).extend(found)
    for path in pages(root):
        if path != "/" and not re.match(r"^/(?:area|tokyo|kanagawa|chiba|saitama)/", path):
            continue
        file_path = os.path.join(root, path.lstrip("/"), "index.html")
        if not os.path.isfile(file_path):
            continue
        html = source if path == "/" else open(file_path, encoding="utf-8").read()
        if path != "/" and 'id="petForm"' not in html:
            continue
        keys = ('id="petCount"', 'id="pets"', 'id="luggage"', 'id="seeBtn"', 'id="partnerResults"')
        order = [html.find(k) for k in keys]
        if -1 in order or order != sorted(order) or html.count('id="seeBtn"') != 1:
            found = res.setdefault(path, [])
            found.append(("taxicta", "会社と料金を見るボタンは、ペット・荷物の入力の後、候補の前に1つ置く"))
    return res

def key(path, rule):
    return f"{path} {rule}"


def load_base(root):
    f = os.path.join(root, "tools", "rules_baseline.json")
    return set(json.load(open(f, encoding="utf-8"))["known"]) if os.path.exists(f) else set()


def save_base(root, keys):
    f = os.path.join(root, "tools", "rules_baseline.json")
    json.dump({"_note": "2026-11-16 にもうあった違反（tools/rules_check.py）。直ったら --prune（gen_areas.py の最後でも動く）で消える。ここに足して逃げない",
               "known": sorted(keys)}, open(f, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    open(f, "a").write("\n")


def prune(root, res=None):
    res = run(root) if res is None else res
    now = {key(p, r) for p, v in res.items() for r, _ in v}
    base = load_base(root)
    keep = base & now
    if keep != base: save_base(root, keep)
    return len(base - keep)


def main():
    root = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "."
    res = run(root)
    base = load_base(root)
    if "--init" in sys.argv:  # 最初の1回だけ（2026-11-16）。ふだんは使わない
        save_base(root, {key(p, r) for p, v in res.items() for r, _ in v}); print("baseline", len(base)); return
    if "--prune" in sys.argv:
        print("直って消した前からの違反:", prune(root, res)); return
    show_all = "--all" in sys.argv
    new, old = [], []
    for p, v in res.items():
        for r, d in v:
            (old if key(p, r) in base else new).append(f"{p}  [{r}] {REASONS[r]}：{d}")
    for x in new: print("NG:", x)
    if show_all:
        for x in old: print("前から:", x)
    by = {}
    for p, v in res.items():
        for r, _ in v: by[r] = by.get(r, 0) + 1
    print(f"{len(pages(root))}ページを確認。新しい違反 {len(new)}件・前からの違反 {len(old)}件（{', '.join(f'{k} {n}' for k, n in sorted(by.items()))}）")
    if new:
        print("直し方：AGENTS.md の「品質の決まり」を見て、生成のスクリプト（tools/）を直し python3 tools/gen_areas.py . を実行する。")
    sys.exit(1 if new else 0)


if __name__ == "__main__":
    main()
