#!/usr/bin/env python3
"""一時の試し。ペットホテルの写真を1施設10枚へ（試し：60施設）。公式サイトを読むだけ。何も送らない。"""
import io, json, os, re, sys, time, random, html, urllib.parse
sys.path.insert(0, "tools")
import photo_harvest as H
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

N = int(sys.argv[1]) if len(sys.argv) > 1 else 60
OUT = "out70"
KW = re.compile(r"gallery|photo|facility|room|hotel|about|stay|price|service|guide|case|ギャラリー|写真|施設|お部屋|客室|ホテル|サービス|料金|設備|紹介", re.I)
photos = json.load(open("tools/photos.json"))["items"]
hot = json.load(open("tools/hotels.json"))["hotels"]
have = {x["id"]: x for x in photos if x["cat"] == "hotel"}
os.makedirs(OUT + "/img/hotel", exist_ok=True)

def dh_file(p):
    try:
        im = Image.open(p).convert("L").resize((9, 8)); px = list(im.getdata())
        return sum(1 << i for i in range(64) if px[(i // 8) * 9 + i % 8] > px[(i // 8) * 9 + i % 8 + 1])
    except Exception:
        return None

def host(u):
    return urllib.parse.urlsplit(u).netloc.lower().replace("www.", "")

def links(t, base):
    res = []
    for m in re.finditer(r'(?is)<a\b[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', t):
        h_, txt = m.group(1), re.sub(r"<[^>]+>", "", m.group(2))
        if h_.startswith(("#", "mailto:", "tel:", "javascript:")): continue
        u = urllib.parse.urljoin(base, html.unescape(h_)).split("#")[0]
        if host(u) != host(base): continue
        if re.search(r"\.(pdf|jpe?g|png|webp|zip)$", u, re.I): continue
        if KW.search(u) or KW.search(txt):
            if u not in res and u != base: res.append(u)
    return res[:8]

def small(raw):
    from PIL import ImageOps
    r = H.shrink(raw, False, loose=True)
    if isinstance(r, str): return r, ""
    w, flag = r
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    im.thumbnail((520, 347), Image.Resampling.LANCZOS)
    b = io.BytesIO(); im.save(b, "WEBP", quality=50, method=6)
    return b.getvalue(), flag

def work(h):
    rid = h["id"]; ex = have.get(rid, {"photos": [], "source_photos": []})
    n0 = len(ex["photos"])
    row = {"id": rid, "name": h["name"], "url": h["url"], "before": n0, "added": [], "skipped": 0, "pages": 0, "bytes": 0}
    seen = [x for x in (dh_file(os.path.join(".", p.lstrip("/"))) for p in ex["photos"]) if x is not None]
    srcs = {s["url"] for s in ex.get("source_photos", [])}
    try:
        t, real = H.get(h["url"])
    except Exception as e:
        row["err"] = str(e)[:60]; return row
    pages = [(t, real)]
    for lk in links(t, real):
        try: pages.append(H.get(lk))
        except Exception: pass
    row["pages"] = len(pages)
    cand = []
    for pt, pr in pages:
        for u in H.imgs(pt, pr, deep=True):
            if u not in cand and u not in srcs: cand.append((u, pr)) if False else cand.append(u)
    prmap = {}
    for pt, pr in pages:
        for u in H.imgs(pt, pr, deep=True): prmap.setdefault(u, pr)
    k = n0
    for u in cand[:60]:
        if k >= 10: break
        try:
            raw, ct = H.get(u, binary=True); w, flag = small(raw)
        except Exception:
            row["skipped"] += 1; continue
        if isinstance(w, str) or flag:
            row["skipped"] += 1; continue
        d = H.dhash(raw)
        if any(bin(d ^ s).count("1") <= 10 for s in seen):
            row["skipped"] += 1; continue
        seen.append(d); k += 1
        fn = f"{rid}_{k}.webp"; open(f"{OUT}/img/hotel/{fn}", "wb").write(w)
        row["added"].append({"file": f"img/fac/hotel/{fn}", "src": u, "page": prmap.get(u, real), "bytes": len(w)})
        row["bytes"] += len(w)
    row["after"] = k
    return row

random.seed(70)
pool = [h for h in hot if h.get("url") and len(have.get(h["id"], {"photos": []})["photos"]) < 10]
random.shuffle(pool)
few = [h for h in pool if h["id"] in have][: int(N * 0.8)]
none = [h for h in pool if h["id"] not in have][: N - len(few)]
sel = few + none
print("probe", len(sel), "with existing", len(few), "none", len(none))
t0 = time.time()
with ThreadPoolExecutor(8) as ex:
    rows = list(ex.map(work, sel))
json.dump(rows, open(OUT + "/probe.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
tot = sum(len(r["added"]) for r in rows); tb = sum(r["bytes"] for r in rows)
print("SECONDS", int(time.time() - t0))
print("FACILITIES", len(rows), "ERR", sum(1 for r in rows if r.get("err")))
print("ADDED_PHOTOS", tot, "BYTES", tb, "AVG_BYTES", tb // max(tot, 1))
print("AT10", sum(1 for r in rows if r.get("after", r["before"]) >= 10), "OF", len(rows))
import collections
print("AFTER_DIST", sorted(collections.Counter(r.get("after", r["before"]) for r in rows).items()))
print("BEFORE_DIST", sorted(collections.Counter(r["before"] for r in rows).items()))
for r in rows[:40]:
    print("ROW", r["id"], r["before"], "->", r.get("after", r["before"]), "pages", r["pages"], r.get("err", ""))
