import json, os, re, shutil, sys, time
sys.path.insert(0, "tools")
import photo_import as PI
pj = "tools/photo_permits.json"
A = json.load(open(pj, encoding="utf-8"))
have = {(x["cat"], x["id"]) for x in A["permits"]}
new = json.load(open("/tmp/zr-permits.json", encoding="utf-8"))
off = {x["id"] for k in ("declined", "waiting") for x in A.get(k, [])}
add = [x for x in new if (x["cat"], x["id"]) not in have and x["id"] not in off]
A["permits"].extend(add)
with open(pj, "w", encoding="utf-8") as f:
    json.dump(A, f, ensure_ascii=False, indent=1); f.write("\n")
print("ZR permits added", len(add), "of", len(new))
PM = {(x["cat"], x["id"]): x for x in A["permits"]}
adds = json.load(open("/tmp/zr_pkg/additions.json", encoding="utf-8"))
ph = "tools/photos.json"
P = json.load(open(ph, encoding="utf-8"))
idx = {(x["cat"], x["id"]): x for x in P["items"]}
os.makedirs("img/fac/hotel", exist_ok=True)
n = 0; touched = set()
for a in adds:
    key = ("hotel", a["id"])
    if key not in PM or a["id"] in off: continue
    e = idx.get(key)
    if e and e.get("by") == "owner": continue
    dst = "img/fac/hotel/" + os.path.basename(a["newfile"])
    if os.path.exists(dst): print("COLLISION", dst); continue
    shutil.copy("/tmp/zr_pkg/" + a["newfile"], dst)
    if not e:
        e = {"cat": "hotel", "id": a["id"], "name": a["name"], "url": a["url"], "by": "permit", "src": "2026-12-07",
             "checked": time.strftime("%Y-%m-%d"), "photos": []}
        if PM[key].get("credit"): e["credit"] = PM[key]["credit"]
        P["items"].append(e); idx[key] = e
    e.setdefault("photos", []).append("/" + dst)
    e.setdefault("source_photos", []).append({"page": a["page"], "url": a["src"]})
    e["checked"] = time.strftime("%Y-%m-%d")
    touched.add(key); n += 1
for key in touched:
    e = idx[key]
    e["ratio"] = [PI.webp_ratio(x.lstrip("/")) for x in e["photos"]]
with open(ph, "w", encoding="utf-8") as f:
    json.dump(P, f, ensure_ascii=False, indent=1); f.write("\n")
shutil.copy("/tmp/zr_gf.py", "tools/gen_facpages.py")
print("ZR photos added", n, "hotels", len(touched))
