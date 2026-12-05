#!/usr/bin/env python3
"""[E] 動物病院の公式サイトから、大型犬の受け入れ・設備を書いている文だけを tools/hosp_big.json に入れる（Nori 2026-11-30「動物病院のフィルターに大型犬可をいれたい。25kg-35kg. 35-45kg, 45以上とか」）。
使い方：python3 tools/hosp_big.py <site_snap の snap-hosp-large.json> [確認日]
  site_snap.py（.github/workflows/site-snap.yml）が tools/crawl/done_hosp_large.json（読み直すときは queue-hosp-large.json に名前を戻す）の病院の公式サイトを読んだ結果から、
  hosp_find.big_lines が受け入れの文と見た行（料金・病気・ホテルの行は外す）だけを、出どころのURLと確認日つきで残す。
  帯（25〜35kg・35〜45kg・45kg以上）を決めるのは hosp_find.big_of。前に入れた文は、読めなかったときも残す。
"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import hosp_find

snap = json.load(open(sys.argv[1], encoding="utf-8"))
day = sys.argv[2] if len(sys.argv) > 2 else "2026-11-29"
fn = os.path.join(HERE, "hosp_big.json")
try: cur = json.load(open(fn, encoding="utf-8"))
except Exception: cur = {}
items = cur.get("items", {})
for x in snap:
    if x.get("error"): continue
    q, src = [], ""
    for p in x.get("pages", []):
        for l in p.get("lines", []):
            for s in hosp_find.big_lines(l):
                if s and s not in q and len(q) < 4:
                    q.append(s[:160]); src = src or p.get("url", "")
    if q: items[x["url"]] = {"name": x.get("name", ""), "q": q, "src": src, "checked": day}
    else: items.pop(x["url"], None)
out = {"_説明": "動物病院の公式サイトに書いてある、大型犬の受け入れ・設備の文（tools/hosp_big.py が作る。帯は hosp_find.big_of）。", "items": dict(sorted(items.items()))}
json.dump(out, open(fn, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(items), "院")
