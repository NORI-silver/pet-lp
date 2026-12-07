import re
p = "tools/gen_areas.py"
s = open(p, encoding="utf-8").read()
old1 = '[["ratingAsc", "口コミが低い順"], ["ratingDesc", "口コミが高い順"]].forEach(function(o){ var op = el("option", "", o[1]); op.value = o[0]; sel.insertBefore(op, sel.firstChild); });'
new1 = '[["ratingDesc", "口コミが高い順（星を読み込んだ施設のみ）"], ["ratingAsc", "口コミが低い順（星を読み込んだ施設のみ）"]].forEach(function(o){ var op = el("option", "", o[1]); op.value = o[0]; sel.appendChild(op); });'
old2 = '    sel.value = "ratingDesc";\n'
new2 = '    sel.value = "";  // 標準の並び（口コミの星は押したときだけ取り寄せるので、初期から口コミ順にはしない。2026-12-08）\n'
assert s.count(old1) == 1 and s.count(old2) == 1, (s.count(old1), s.count(old2))
s = s.replace(old1, new1).replace(old2, new2)
open(p, "w", encoding="utf-8").write(s)
# 標準の並び（tools/richsort.py の点数）：写真の枚数を10枚まで数え、料金の金額・事実の数と合わせて情報量の多い順にする（Nori 2026-12-08）
p2 = "tools/richsort.py"
r = open(p2, encoding="utf-8").read()
i, j = r.index("def _score(r, ph):"), r.index("def _sorted(rows, ph):")
r = r[:i] + '''def _score(r, ph):
    """点数＝ 写真の枚数（10枚まで）×10 ＋ 料金が円の金額で分かれば 30 ＋ 事実（facts）の数（10件まで）×5
    ＋ 埋まっている項目（営業時間・支払い・住所・料金・駐車場・行き方・登録・制限）の数×5 ＋ 公式サイトの links・conds の数（各3まで）×5。
    同点は今の順番のまま（安定ソート）。お金・提携の有無は使わない。"""
    s = min(ph.get(r.get("id"), 0) or ph.get(r.get("name"), 0), 10) * 10
    facts = [f for f in (r.get("facts") or []) if isinstance(f, dict)]
    s += min(len(facts), 10) * 5
    if any(f.get("k") == "料金" and f.get("yen") for f in facts):
        s += 30
    s += sum(1 for k in _PRESENCE if r.get(k)) * 5
    if r.get("links"):
        s += min(len(r["links"]), 3) * 5
    if r.get("conds"):
        s += min(len(r["conds"]), 3) * 5
    return s


''' + r[j:]
open(p2, "w", encoding="utf-8").write(r)
print("RV1 patched")
