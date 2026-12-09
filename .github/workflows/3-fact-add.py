import json
hp = "tools/hotels.json"
D = json.load(open(hp, encoding="utf-8"))
P = json.load(open("/tmp/fact-patch.json", encoding="utf-8"))  # {id: {"v":..., "yen":...}}
byid = {h["id"]: h for h in D["hotels"]}
n = 0
for id_, new in P.items():
    h = byid[id_]
    fs = [f for f in h["facts"] if f["k"] == "料金" and f.get("checked") == "2026-12-09"]
    assert len(fs) == 1, id_
    fs[0]["v"] = new["v"]; fs[0]["yen"] = new["yen"]; n += 1
with open(hp, "w", encoding="utf-8") as fh:
    json.dump(D, fh, ensure_ascii=False, indent=1)
print("FACTS added", {"料金修正": n}, "skipped(already has k) 0 missing hotel 0 of", len(P), "hotels")
