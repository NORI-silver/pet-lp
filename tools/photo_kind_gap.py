#!/usr/bin/env python3
# [C] 写真の種類（tools/photo_kinds.json）から、カードごとに「外観・居室・屋外・室内」がそろっているかを数える。読むだけ。
# 使い方: python3 tools/photo_kind_gap.py [カテゴリ名 例: rojin]
import json, os, re, sys, collections
here = os.path.dirname(os.path.abspath(__file__))
d = json.load(open(os.path.join(here, "photo_kinds.json"), encoding="utf-8"))
per = collections.defaultdict(list)
for path, k in d["photos"].items():
    m = re.match(r"(/img/fac/[^/]+/)(.+?)_\d+\.webp$", path)
    if m and (len(sys.argv) < 2 or m.group(1).endswith("/" + sys.argv[1] + "/")): per[m.group(2)].append(k)
need = {"E": "外観", "S": "居室", "P": "屋外", "I": "室内"}
miss = collections.Counter(); full = 0
for fid, ks in per.items():
    ms = [v for k, v in need.items() if k not in ks]
    full += not ms
    for m_ in ms: miss[m_] += 1
print(f"施設 {len(per)} 件のうち、外観・居室・屋外・室内がそろう {full} 件")
print("欠けている種類（施設数）:", dict(miss))
print("1〜2枚だけの施設:", sum(1 for ks in per.values() if len(ks) <= 2), "件")
