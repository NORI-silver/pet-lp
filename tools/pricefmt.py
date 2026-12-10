"""カードの料金の見出し（2026-12-07、Nori の設計方針）。公式サイトの料金の文から、「単位 ¥最安〜（税の表記）」を作る。
決まり：数字は必ずもとの文にある数字だけ。税は決めつけない（書いてなければ「税の記載なし」）。
単位と金額が近くに並んでいる所だけ読む。追加・延長・割引・コース総額・相談・例の文は読まない。
読み落とした文に、同じ単位でもっと安い金額があるときは作らない。自信が持てない文は None を返し、呼ぶ側は公式の文をそのまま出す。推測しない。"""
import re

_FW = str.maketrans("０１２３４５６７８９，．", "0123456789,.")
_A = r"(?:[¥￥]\s*([0-9][0-9,]*)(?:\s*円)?|([0-9][0-9,]*)\s*円)"
_SKIP = re.compile(r"延長|追加|オプション|割増|割引|お得|値上げ|値下げ|以降|超過|超える|超えた|入会|登録料|入学|交通費|出張費|出張料|送迎|キャンセル|上限|最大|無料|別途|深夜|早朝|時間外|保険|ワクチン|予防|合計|総額|月額|月々|年会費|会費|クール|コース|全\s*\d+\s*回|\d+\s*回分|回数券|[+＋]|プラス|会員|メンバー|超え|回目|ポイント|キャンペーン|カウンセリング|相談|体験|見学|初回|お試し|例[）)：:]|km|キロ|地域|距離|お住まい|ブラッシング|オプション")
_SPLIT = re.compile(r"[。\n／;；]|(?<=円)\s*[、,]|(?<=円\))\s*[、,]|(?<=税込\))\s*[、,]")
_UN = {
    "1泊": r"(?:1\s*泊(?:\s*2\s*日)?|一泊|宿泊|お泊まり)",
    "1日": r"(?:1\s*日(?!\s*[0-9])|日帰り)",
    "1回": r"(?:1\s*回|1\s*レッスン|1\s*コマ|1\s*訪問)",
    "60分": r"(?:60\s*分|1\s*時間)", "30分": r"(?:30\s*分)", "45分": r"(?:45\s*分)", "90分": r"(?:90\s*分)",
}
_PREF = {"hotel": ("1泊", "1日"), "trainer": ("1回", "60分"), "sitter": ("60分", "1回", "45分", "30分", "90分")}
_TAXRX = (("税込", re.compile(r"税\s*込|込み|内税")), ("税抜", re.compile(r"税\s*(?:抜|別)|外税")))
_ALT = re.compile(r"[(（]\s*税\s*(?:込|抜|別)\s*[:：]?\s*[¥￥]?\s*[0-9]|税\s*(?:込|抜|別)\s*[:：]?\s*[¥￥]\s*[0-9]+\s*[)）]")
# 金額と下限記号の間に税込・税抜の括弧が入る場合も、下限のまま表示する。
_FROMAFTER = re.compile(r"\s*(?:[（(]\s*(?:税\s*(?:込(?:み)?|抜(?:き)?|別)|内税|外税)\s*[）)]\s*)?[)）]?\s*(?:から|[〜～~]|以上|より)")
# 連泊・長期の条件付き単価を通常1泊の見出しに縮めない。どの金額に掛かるかを推測せず全文に戻す。
_SUPPLEMENT = re.compile(r"高い|上乗せ|加算|(?i:OFF)(?![a-zA-Z])")
_STAY_CONDITION = re.compile(r"連泊|長期|(?:一|1)\s*泊\s*のみ|続けて泊|続けて宿泊|(?<![0-9])(?:[2-9]|[1-9][0-9]+|二|三|四|五|六|七|八|九|十|数)\s*(?:泊|日)(?:\s*(?:目|から|以上|以降|超|を超|〜|～|~|より|ごと|まで))")


_NB = r"(?<![0-9,.])"  # 「11日」「21回」の中の「1日」「1回」を単位として読まない
_UN = {k: _NB + v for k, v in _UN.items()}
_ALT = re.compile(_ALT.pattern + r"|[(（]\s*税\s*[¥￥]\s*[0-9]")  # 「¥3,500 (税¥3,850)」のように税の金額が別に書いてある文は、基本がどちらか決めない


def _n(s):
    return s.translate(_FW)


def _tax(seg):
    hit = [lab for lab, rx in _TAXRX if rx.search(seg)]
    return hit[0] if len(hit) == 1 else None


def _grab(seg, cat, tax_default):
    out = []
    for u in _PREF[cat]:
        r1 = re.compile(_UN[u] + r"[^0-9¥￥円]{0,18}?(?:\(?[0-9]+\s*(?:時間|分|kg|㎏|Kg|KG)[^0-9¥￥円]{0,6}\)?[^0-9¥￥円]{0,6})?" + _A)
        r2 = re.compile(_A + r"\s*[/／]?\s*(?:" + _UN[u] + ")")
        for rx in (r1, r2):
            for m in rx.finditer(seg):
                a = int((m.group(1) or m.group(2)).replace(",", ""))
                end = m.end() if rx is r1 else m.end(2 if m.group(2) else 1)
                out.append((a, u, _tax(seg) or tax_default, bool(_FROMAFTER.match(seg,end))))
    return out


def headline(text, cat):
    """料金の文 → 「1泊 ¥4,000〜（税込）」の形。作れなければ None。"""
    if cat not in _PREF or not text: return None
    t = _n(text)
    if cat == "hotel" and any(_STAY_CONDITION.search(line) and re.search(_A, line) for line in re.split(r"[。\n]", t)):
        return None  # 通常単価と連泊等の条件を、元の文のまま読めるようにする
    if any(_SUPPLEMENT.search(line) and re.search(_A, line) for line in re.split(r"[。\n／]", t)):
        return None  # 差額や割引額を基本料金にしない。元の文を出す
    if _ALT.search(t): return None  # 税込と税抜の金額が両方ある文は、どちらが基本か決めない
    tax_default = _tax(t)
    got, skipped, allamts = [], [], []
    for seg in _SPLIT.split(t):
        if not seg.strip(): continue
        if _SKIP.search(seg):
            skipped += _grab(seg, cat, None)
            continue
        if len(re.findall(_A, seg)) > 1 and re.search(r"[×✕x]", seg): continue
        g = _grab(seg, cat, tax_default)
        got += g
        allamts += [int((m.group(1) or m.group(2)).replace(",", "")) for m in re.finditer(_A, seg)]
        if not g: skipped += [(int((m.group(1) or m.group(2)).replace(",", "")), None, None, False) for m in re.finditer(_A, seg)]  # 単位のない金額（別の項目の金額かもしれない）
    if not got: return None
    units = [p for p in _PREF[cat] if any(g[1] == p for g in got)]
    u = units[0]
    use = sorted([g for g in got if g[1] == u], key=lambda g: g[0])
    lo = use[0]
    if any((s[1] == u or s[1] is None) and s[0] < lo[0] for s in skipped): return None
    if allamts and min(allamts) < lo[0]: return None  # 同じ文に、もっと安い金額（別の項目かもしれない）がある
    mark = "〜" if len(set(allamts)) > 1 or any(g[3] for g in use) else ""
    out = f"{u} ¥{lo[0]:,}{mark}（{lo[2] or '税の記載なし'}）"
    nums = {int(x.replace(",", "")) for x in re.findall(r"[0-9][0-9,]*", t) if x.replace(",", "").isdigit()}
    return out if lo[0] in nums else None
