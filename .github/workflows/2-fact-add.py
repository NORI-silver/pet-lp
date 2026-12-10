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
        if f["k"] in have:
            old = [x for x in h["facts"] if x.get("k") == f["k"]][0]
            h["facts"][h["facts"].index(old)] = f; skip += 1; continue
        h.setdefault("facts", []).append(f); have.add(f["k"]); n[f["k"]] = n.get(f["k"], 0) + 1
with open(hp, "w", encoding="utf-8") as fh:
    json.dump(D, fh, ensure_ascii=False, indent=1)
print("FACTS added", n, "REPLACED(already had k)", skip, "missing hotel", miss, "of", len(P), "hotels")
