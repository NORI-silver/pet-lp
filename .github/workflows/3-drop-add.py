import json, os
ph = "tools/photos.json"
P = json.load(open(ph, encoding="utf-8"))
D = json.load(open("/tmp/drop-list.json", encoding="utf-8"))
n = 0
for cat, id_, fn in D:
    for x in P["items"]:
        if x["cat"] == cat and x["id"] == id_:
            p = "/img/fac/%s/%s" % (cat, fn)
            if p not in x["photos"]: print("MISSING", cat, id_, fn); continue
            i = x["photos"].index(p)
            x["photos"].pop(i)
            for k in ("ratio", "cut"):
                if k in x and len(x[k]) > i: x[k].pop(i)
            fp = "img/fac/%s/%s" % (cat, fn)
            if os.path.exists(fp): os.remove(fp); print("REMOVED FILE", fp)
            n += 1; print("DROPPED", cat, id_, fn, "left", len(x["photos"]))
with open(ph, "w", encoding="utf-8") as f:
    json.dump(P, f, ensure_ascii=False, indent=1); f.write("\n")
print("DROP total", n, "of", len(D))
