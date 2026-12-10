import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pricefmt import headline
CASES = [
    ("hotel", "1泊：小型犬4,000円・中型犬4,500円", "1泊 ¥4,000〜（税の記載なし）"),
    ("hotel", "1泊5,000円から（税抜）", "1泊 ¥5,000〜（税抜）"),
    ("hotel", "一泊料金：6kg未満 ¥4,400 (税込)", "1泊 ¥4,400（税込）"),
    ("hotel", "1泊：小型犬 ¥4,000", "1泊 ¥4,000（税の記載なし）"),
    ("hotel", "ペットホテル(猫・税込)：1泊(24時間) ￥4,180／延長1時間 ￥220。5泊以上は1泊 ￥3,850", None),
    ("hotel", "ワンちゃん1泊 ￥3,600（税込）〜。要予約", "1泊 ¥3,600〜（税込）"),
    ("hotel", "1泊 4,500円。2泊目から1泊 3,500円", None),
    ("hotel", "1泊 4,500円。長期預かりは1泊 3,500円", None),
    ("hotel", "1泊 4,500円(税別)より", "1泊 ¥4,500〜（税抜）"),
    ("hotel", "ホテル1泊：4,400円〜・7,150円〜（繁忙期は1泊750円高い）", None),
    ("hotel", "短期 1泊 3,000円／長期 1泊 2,000円", None),
    ("hotel", "一泊:¥3,550(新規または一泊のみの方 1泊目は4,100円)", None),
    ("hotel", "24時間営業：● 60分3000円", None),
    ("hotel", "ホテル1泊 ¥4,500（税込 ¥4,950）", None),
    ("trainer", "1回 3,000円(税込)", "1回 ¥3,000（税込）"),
    ("trainer", "カウンセリング(60分)：4,000円", None),
    ("trainer", "1回あたり5,500円 1回あたり550円お得", None),
    ("sitter", "60分 1400円", "60分 ¥1,400（税の記載なし）"),
    ("sitter", "1日1回：(8kg未満) 2800円／(18kg未満) 3100円／(8kg未満) 1000円", None),
    ("sitter", "交通費1回300円～500円。30分以上かかる地域1回1,000円", None),
    ("trim", "1泊5,000円", None),
    ("hotel", "11日以上：小型犬 3,150円〜／中型犬 3,500円", None),
    ("hotel", "21日以上 3,000円", None),
    ("trainer", "11回 30,000円", None),
    ("hotel", "1泊2日: 小型犬 ¥3,500 (税¥3,850)", None),
    ("hotel", "1日：小型犬 3,150円", "1日 ¥3,150（税の記載なし）"),
]
bad = 0
for cat, t, want in CASES:
    got = headline(t, cat)
    if got != want:
        bad += 1; print("NG", cat, t, "->", got, "want", want)
# 実データ：見出しの金額は、もとの文にある数字だけ。単位は決まった語だけ。
here = os.path.dirname(os.path.abspath(__file__))
for cat, fn in (("hotel", "hotels.json"), ("trainer", "trainers.json"), ("sitter", "sitters.json")):
    d = json.load(open(os.path.join(here, fn), encoding="utf-8"))
    L = d if isinstance(d, list) else next(v for v in d.values() if isinstance(v, list))
    n = made = 0
    for r in L:
        for f in r.get("facts", []):
            if f.get("k") != "料金": continue
            n += 1
            h = headline(f["v"], cat)
            if not h: continue
            made += 1
            m = re.match(r"^(1泊|1日|1回|30分|45分|60分|90分) ¥([0-9,]+)(〜?)（(税込|税抜|税の記載なし)）$", h)
            if not m: bad += 1; print("NG form", r["id"], h); continue
            amt = int(m.group(2).replace(",", ""))
            nums = {int(x.replace(",", "")) for x in re.findall(r"[0-9][0-9,]*", f["v"].translate(str.maketrans("０１２３４５６７８９，", "0123456789,"))) if x.replace(",", "").isdigit()}
            if amt not in nums: bad += 1; print("NG number", r["id"], h, f["v"][:60])
            if m.group(4) != "税の記載なし" and not re.search("税|込|抜|別", f["v"]): bad += 1; print("NG tax", r["id"], h)
    print(cat, "料金", n, "見出し", made)
print("PRICEFMT_OK" if not bad else "PRICEFMT_NG %d" % bad)
sys.exit(1 if bad else 0)
