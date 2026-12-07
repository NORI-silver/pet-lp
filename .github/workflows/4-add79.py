import json, os, sys, time
sys.path.insert(0, "tools")
from photo_import import webp_ratio
kept = json.load(open("/tmp/keep79.json", encoding="utf-8"))
pj = "tools/photos.json"
P = json.load(open(pj, encoding="utf-8"))
by = {(x["cat"], x["id"]): x for x in P["items"]}
auth = json.load(open("tools/photo_permits.json", encoding="utf-8"))
PM = {f'{x["cat"]}:{x["id"]}': x for x in auth["permits"]}
off = {f'{x["cat"]}:{x["id"]}' for k in ("declined", "waiting") for x in auth.get(k, [])}
n = nf = 0
for r in kept:
    key = ("hotel", r["id"]); ks = f"hotel:{r['id']}"
    it = by.get(key); pm = PM.get(ks)
    if not it or it.get("by") != "permit" or not pm or "images" in pm or ks in off:
        print("SKIP", r["id"]); continue
    have = len(it["photos"])
    for a in r["added"]:
        fn = os.path.basename(a["file"])
        src = os.path.join("/tmp/o78/img/hotel", fn)
        dst = os.path.join("img/fac/hotel", fn)
        p = "/img/fac/hotel/" + fn
        if p in it["photos"] or os.path.exists(dst): print("EXISTS", fn); continue
        os.makedirs("img/fac/hotel", exist_ok=True)
        open(dst, "wb").write(open(src, "rb").read())
        it["photos"].append(p); it["ratio"].append(webp_ratio(dst))
        it.setdefault("source_photos", []).append({"page": a["page"], "url": a["src"]})
        nf += 1
    n += 1
with open(pj, "w", encoding="utf-8") as f:
    json.dump(P, f, ensure_ascii=False, indent=1); f.write("\n")
print("ADD79 hotels", n, "files", nf)
