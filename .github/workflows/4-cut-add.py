import json
ph = "tools/photos.json"
P = json.load(open(ph, encoding="utf-8"))
M = json.load(open("/tmp/cut-map.json", encoding="utf-8"))
n = skip = 0
for x in P["items"]:
    m = M.get(x["id"])
    if not m or m["cat"] != x["cat"]: continue
    if x["photos"] != m["photos"]: skip += 1; print("SKIP photo list differs", x["id"]); continue
    x["cut"] = m["cut"]; n += 1
with open(ph, "w", encoding="utf-8") as f:
    json.dump(P, f, ensure_ascii=False, indent=1); f.write("\n")
print("CUT applied", n, "skipped", skip, "of", len(M))
