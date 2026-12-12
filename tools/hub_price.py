# [B] SEO：分野の入口（/pet-sitter/・/dog-trainer/・/rojin-home/・/trimming/・/sougi/）に「料金の目安」を出す（Nori 2026-12-04「もっと記事とか足して…リッチにしたほうがいいんじゃないの？」）。
# 値は各施設のデータの「料金」（公式サイトの文、tools/*.json の facts・price）だけから、決まった形の文を読んで数える。推測で足さない。
# 1施設1つ（その施設のいちばん安い基本の料金）にして、真ん中の半分（下から1/4〜3/4）の幅とまん中の値を出す。運営側の件数は出さない。
import json, os, re, statistics

_D = os.path.dirname(os.path.abspath(__file__))
def _j(n): return json.load(open(os.path.join(_D, n), encoding="utf-8"))

_YEN = re.compile(r'(?:¥\s?|￥\s?)?(\d{1,3}(?:,\d{3})+|\d{3,7})\s*(?:円|-|〜|~|\(|（|$)')
def _amts(seg):
    seg = seg.replace("，", ",").translate(str.maketrans("０１２３４５６７８９", "0123456789"))
    out = []
    for m in re.finditer(r'(?:[¥￥]\s?)(\d{1,3}(?:,\d{3})+|\d{3,7})|(\d{1,3}(?:,\d{3})+|\d{3,7})\s*円', seg):
        v = int((m.group(1) or m.group(2)).replace(",", ""))
        out.append((v, m.start()))
    return out
def _segs(t):
    t = re.sub(r'\s+', ' ', t or "")
    return [s for s in re.split(r'[／。\n]|(?<=[円）)])、', t) if s.strip()]

def _texts(it, keys=("料金",)):
    for f in it.get("facts", []) or []:
        if isinstance(f, dict) and (f.get("k") or "").startswith(keys) and f.get("v") and not f.get("guide_stats_exclude"): yield f["v"]

def _pick(items, want, bad, lo, hi, keys=("料金",), extra=None):
    """施設ごとに、want に当たり bad に当たらない区切りの金額のうち、いちばん小さいもの（基本の料金）"""
    vals = []
    for it in items:
        best = None
        texts = list(_texts(it, keys)) + ([extra(it)] if extra and extra(it) else [])
        for t in texts:
            for s in _segs(t):
                if not re.search(want, s) or (bad and re.search(bad, s)): continue
                for v, _ in _amts(s):
                    if lo <= v <= hi and (best is None or v < best): best = v
        if best: vals.append(best)
    return vals

MIN_N = 12
def _stat(vals, step=100):
    if len(vals) < MIN_N: return None
    v = sorted(vals); n = len(v)
    r = lambda x: int(round(x / step) * step)
    return dict(lo=r(v[n // 4]), mid=r(statistics.median(v)), hi=r(v[(3 * n) // 4]), n=n)

BAD_COMMON = r'延長|交通|出張費|頭目|ふえる|追加|割増|増し|キャンセル|入会|登録料|年会費|保証|駐車|深夜|早朝|夜間|時間外|鍵|カード|ポイント|割引|オフ|OFF|会員'

_CACHE = {}
def _all():
    if not _CACHE:
        _CACHE.update(S=_j("sitters.json")["sitters"], T=_j("trainers.json")["trainers"], R=_j("rojin.json")["homes"],
                      G=_j("grooming.json")["groomers"], F=_j("sougi_facilities.json")["facilities"])
    return _CACHE
def rows(keep=None, min_n=12):
    """keep(it) で施設をしぼれる（県・市区町村のページ）。min_n より少ない料金からは出さない"""
    global MIN_N
    MIN_N = min_n
    k = keep or (lambda it: True)
    A = _all()
    S, T, R, G, F = ([it for it in A[x] if k(it)] for x in "STRGF")
    out = {}
    out["pet-sitter"] = [
        ("お世話1回（30〜60分）", _stat(_pick(S, r'\d+\s*分|1回|１回|基本|訪問', BAD_COMMON + r'|散歩', 1500, 8000))),
        ("散歩代行（30分前後）", _stat(_pick(S, r'散歩', BAD_COMMON, 1000, 6000))),
    ]
    out["dog-trainer"] = [
        ("レッスン1回（出張・個別）", _stat(_pick(T, r'1回|１回|\d+\s*分|単発|個別|出張', BAD_COMMON + r'|コース|\d+\s*回(?!\()|回数券|カウンセリング|パピー|グループ|預か|月謝|月額', 2000, 20000))),
        ("パピー・グループ教室（1回）", _stat(_pick(T, r'パピー|グループ|教室', BAD_COMMON + r'|コース|[2-9２-９]\s*回|回数券|預か|月', 500, 10000))),
        ("預かり訓練（1か月）", _stat(_pick(T, r'預か', BAD_COMMON + r'|1日|１日|1泊|日帰り', 30000, 400000), 1000)),
    ]
    out["rojin-home"] = [
        ("ずっと預ける（1か月・小型犬）", _stat(_pick(R, r'月|か月|ヶ月|ケ月', BAD_COMMON + r'|中型|大型|入所金|入居金|一時金|終生|生涯|一生|日|泊', 20000, 250000), 1000)),
        ("短く預ける（1日・1泊）", _stat(_pick(R, r'1日|１日|日額|1泊|１泊|日帰り|デイ|ショート', BAD_COMMON + r'|月', 1500, 20000))),
    ]
    shop = [g for g in G if g.get("shop")]; visit = [g for g in G if not g.get("shop")]
    w = r'シャンプー|カット|トリミング|コース|小型|トイ|チワワ|プードル'
    b = BAD_COMMON + r'|爪|耳|肛門|歯|パック|オプション|ハーブ|炭酸|部分|顔|足裏|ホテル|1泊'
    out["trimming"] = [
        ("サロン（小型犬・いちばん安いコース）", _stat(_pick(shop, w, b, 2500, 20000))),
        ("出張・訪問（小型犬）", _stat(_pick(visit, w, b + r'|出張料|出張費', 3000, 25000))),
    ]
    pr = lambda f: f.get("price") or ""
    out["sougi"] = [
        ("合同火葬（小さな子の区分）", _stat(_pick(F, r'合同|共同', r'個別|立ち会|立会|納骨|埋葬料|骨壺|追加', 3000, 60000, keys=("料金",), extra=pr))),
        ("個別火葬（小さな子の区分）", _stat(_pick(F, r'個別|一任|お骨上げ|返骨', r'合同|共同|立ち会|立会|納骨|埋葬料|追加', 5000, 80000, keys=("料金",), extra=pr))),
        ("立ち会い火葬（小さな子の区分）", _stat(_pick(F, r'立ち会|立会|お骨上げ|収骨', r'合同|共同|納骨|埋葬料|追加', 8000, 100000, keys=("料金",), extra=pr))),
    ]
    MIN_N = 12
    return out

SLUGS = {"pet-sitter", "dog-trainer", "rojin-home", "trimming", "sougi"}
def box(slug, items, place, e=lambda x: x):
    """県・市区町村のページの「◯◯の料金の目安」（そのページの施設だけで数える。6つ以上の料金があるときだけ）"""
    if slug not in SLUGS or not items: return ""
    ids = {id(it) for it in items}
    names = {(it.get("name"), it.get("city")) for it in items}
    rs = [(lab, s) for lab, s in rows(lambda it: (it.get("name"), it.get("city")) in names, 6).get(slug, []) if s]
    if not rs: return ""
    trs = "".join(f"<tr><td>{e(lab)}</td><td>{s['lo']:,}円〜{s['hi']:,}円</td><td>{s['mid']:,}円</td></tr>" for lab, s in rs)
    return (f'<div class="emg-tips hub-price"><h2>{e(place)}の料金の目安</h2>'
            f'<div class="tbl"><table class="hp-tbl"><thead><tr><th>頼むこと</th><th>多い幅</th><th>まん中</th></tr></thead><tbody>{trs}</tbody></table></div>'
            f'<p class="emg-tips-note">2026年11月時点に、このページの事業者が公表している料金から、それぞれのいちばん安い基本の料金を数えたもの。多い幅は安いほうから4分の1〜4分の3です。確定の料金ではありません。</p></div>')

if __name__ == "__main__":
    for k, v in rows().items():
        print(k)
        for lab, s in v: print("  ", lab, s)
