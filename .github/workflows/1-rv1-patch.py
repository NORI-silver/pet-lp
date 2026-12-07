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
print("RV1 patched")
