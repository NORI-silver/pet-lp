#!/usr/bin/env python3
"""[E] 動物病院の公式サイトから、腫瘍の診療・細胞診・CT・二次診療・セカンドオピニオンを書いている文だけを tools/hosp_onc.json に入れる
（Nori 2026-11-30「8歳ラブの後頭部に親指大の固いしこり」→ 症状から病院をしぼれるようにする）。
使い方：python3 tools/hosp_onc.py <site_snap の snap-hosp-onc.json> [確認日]
  site_snap.py（.github/workflows/site-snap.yml）が tools/crawl/done_hosp_onc.json（読み直すときは queue-hosp-onc.json に名前を戻す）の
  病院の公式サイトを読んだ結果から、hosp_find.onc_lines が印をつけた行だけを、出どころのURLと確認日つきで残す。
  印：onc＝腫瘍の診療（腫瘍科に足す）・lump＝細胞診・生検・ct＝院内のCT・MRI・refer＝二次診療（紹介で診る）・second＝セカンドオピニオン。
  前に入れた文は、読めなかったときも残す。
"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import hosp_find

snap = json.load(open(sys.argv[1], encoding="utf-8"))
day = sys.argv[2] if len(sys.argv) > 2 else "2026-11-30"
fn = os.path.join(HERE, "hosp_onc.json")
try: cur = json.load(open(fn, encoding="utf-8"))
except Exception: cur = {}
items = cur.get("items", {})
for x in snap:
    if x.get("error"): continue
    q, tags, src = [], set(), ""
    for p in x.get("pages", []):
        for l in p.get("lines", []):
            for s, tg in hosp_find.onc_lines(l):
                new = tg - tags
                if new and s not in q and len(q) < 6:
                    q.append(s[:160]); src = src or p.get("url", "")
                tags |= tg
    if q: items[x["url"]] = {"name": x.get("name", ""), "tags": sorted(tags), "q": q, "src": src, "checked": day}
    else: items.pop(x["url"], None)
out = {"_説明": "動物病院の公式サイトに書いてある、腫瘍の診療・細胞診・CT・二次診療・セカンドオピニオンの文（tools/hosp_onc.py が作る。印は hosp_find.onc_lines）。", "items": dict(sorted(items.items()))}
json.dump(out, open(fn, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
from collections import Counter
print(len(items), "院", Counter(t for v in items.values() for t in v["tags"]))
