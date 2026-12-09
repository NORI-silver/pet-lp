import json, glob
hp = "tools/hotels.json"
D = json.load(open(hp, encoding="utf-8"))
P = json.load(open("/tmp/fact-patch.json", encoding="utf-8"))
byid = {h["id"]: h for h in D["hotels"]}
n = {}; skip = 0; miss = 0
for id_, facts in P.items():
    h = byid.get(id_)
    if not h: miss += 1; continue
    have = {f.get("k") for f in h.get("facts", [])}
    for f in facts:
        if f["k"] in have: skip += 1; continue
        h.setdefault("facts", []).append(f); have.add(f["k"]); n[f["k"]] = n.get(f["k"], 0) + 1
with open(hp, "w", encoding="utf-8") as fh:
    json.dump(D, fh, ensure_ascii=False, indent=1)
print("FACTS added", n, "skipped(already has k)", skip, "missing hotel", miss, "of", len(P), "hotels")
# 落とした写真を取り込み元（curated_*.json）からも消す
for fn in glob.glob("tools/curated_*.json"):
    A = json.load(open(fn, encoding="utf-8"))
    if isinstance(A, list):
        B = [x for x in A if not (isinstance(x, dict) and x.get("file") == "img/fac/hotel/PHC189_1.webp")]
        if len(B) != len(A):
            with open(fn, "w", encoding="utf-8") as fh: json.dump(B, fh, ensure_ascii=False, indent=1); fh.write("\n")
            print("CURATED row removed from", fn)
