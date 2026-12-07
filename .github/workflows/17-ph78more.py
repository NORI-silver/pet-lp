#!/usr/bin/env python3
"""一時の試し。ペットホテルの写真を1施設10枚へ（試し：60施設）。公式サイトを読むだけ。何も送らない。"""
import io, json, os, re, sys, time, random, html, urllib.parse
sys.path.insert(0, "tools")
import photo_harvest as H
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

N = int(sys.argv[1]) if len(sys.argv) > 1 else 300
OUT = "out78"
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
    r = H.shrink(raw, True, loose=True)
    if isinstance(r, str): return r, ""
    w, flag = r
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    im.thumbnail((520, 347), Image.Resampling.LANCZOS)
    b = io.BytesIO(); im.save(b, "WEBP", quality=50, method=6)
    return b.getvalue(), flag

BAD2 = re.compile(r"logo|banner|bnr|coupon|campaign|cp_|sale|sns|icon|stock|pixta|shutterstock|photo-?ac|illust|price|menu|flyer|poster|notice|news|info_|qr|line_|tel_|btn|bg_|main_?vis|mv_|slide_?txt|ad_|ads/|\.gif|gazo_?txt|ロゴ|バナー|クーポン|料金表|お知らせ", re.I)
STOCK = re.compile(r"pixta|shutterstock|photo-ac|photoac|istock|unsplash|pakutaso|adobestock|ac-illust|irasutoya|gettyimages|freepik|pexels", re.I)

def body_only(t):
    t = re.sub(r"(?is)<head\b.*?</head>", " ", t)
    t = re.sub(r"(?is)<(header|footer|nav|aside|script|noscript|style|form)\b.*?</\1>", " ", t)
    t = re.sub(r"(?is)<(div|section|ul|p)\b[^>]*(?:id|class)=[\"'][^\"']*(?:header|footer|nav|menu|banner|sidebar|side-|widget|breadcrumb|sns|share|pagetop|cookie)[^\"']*[\"'][^>]*>", "<div hidden>", t)
    return t

def quality(raw):
    """写真か（ロゴ・チラシ・バナー・切り抜き・無地を外す）。通れば None、外すなら理由。"""
    from PIL import ImageOps
    im0 = Image.open(io.BytesIO(raw))
    if im0.width < 420 or im0.height < 280: return "small"
    if im0.width / im0.height > 2.3 or im0.height / im0.width > 1.7: return "aspect"
    if im0.mode in ("RGBA", "LA", "P") and ("transparency" in im0.info or im0.mode in ("RGBA", "LA")):
        a = im0.convert("RGBA").getchannel("A")
        if min(a.getdata()) < 250: return "alpha"
    im = ImageOps.exif_transpose(im0).convert("RGB"); im.thumbnail((160, 160))
    px = list(im.getdata()); n = len(px)
    q = {}
    for r, g, b in px:
        k = (r >> 5, g >> 5, b >> 5); q[k] = q.get(k, 0) + 1
    top = sorted(q.values(), reverse=True)
    if top[0] / n > 0.45: return "flat"          # 無地の背景が半分近く（ロゴ・文字だけ）
    if sum(top[:3]) / n > 0.68: return "fewcolors"  # 3色で7割（チラシ・バナー・図）
    if len(q) < 28: return "lowvariety"
    gr = im.convert("L"); w, h = gr.size; g = list(gr.getdata())
    edge = sum(1 for y in range(h) for x in range(w - 1) if abs(g[y*w+x] - g[y*w+x+1]) > 60)
    if edge / (w * h) > 0.22: return "texty"      # 白黒のはっきりした線が多い（文字のページ）
    return None

def work(h):
    rid = h["id"]; ex = have.get(rid, {"photos": [], "source_photos": []})
    n0 = len(ex["photos"])
    row = {"id": rid, "name": h["name"], "url": h["url"], "before": n0, "cands": [], "rej": {}, "pages": 0}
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
    prmap = {}; cand = []
    for pt, pr in pages:
        for u in H.imgs(body_only(pt), pr, deep=True):
            if u in srcs or u in prmap: continue
            prmap[u] = pr; cand.append(u)
    def rej(k): row["rej"][k] = row["rej"].get(k, 0) + 1
    for u in cand[:60]:
        if len(row["cands"]) >= 16: break
        path = urllib.parse.urlsplit(u).path
        if BAD2.search(path) or STOCK.search(u): rej("name"); continue
        try:
            raw, ct = H.get(u, binary=True)
            why = quality(raw)
            if why: rej(why); continue
            w, flag = small(raw)
        except Exception:
            rej("err"); continue
        if isinstance(w, str) or flag: rej("face"); continue
        d = H.dhash(raw)
        if any(bin(d ^ s).count("1") <= 14 for s in seen): rej("dup"); continue
        seen.append(d)
        row["cands"].append({"u": u, "page": prmap.get(u, real), "d": d, "w": w})
    return row


auth = json.load(open("tools/photo_permits.json", encoding="utf-8"))
off = {f'{x["cat"]}:{x["id"]}' for k in ("declined", "waiting") for x in auth.get(k, [])}
okp = {x["id"] for x in auth["permits"] if x["cat"] == "hotel" and "images" not in x and f'hotel:{x["id"]}' not in off}
pool = [h for h in hot if h.get("url") and h["id"] in okp and h["id"] in have and 0 < len(have[h["id"]]["photos"]) < 10]
pool.sort(key=lambda h: (len(have[h["id"]]["photos"]), h["id"]))
sel = pool[:N]
print("batch", len(sel), "of eligible", len(pool), "fewest-first; photo counts", sorted({len(have[h["id"]]["photos"]) for h in sel}))
t0 = time.time()
with ThreadPoolExecutor(16) as ex:
    rows = list(ex.map(work, sel))
allc = [(r["id"], c["d"]) for r in rows for c in r["cands"]]
xdrop = 0
for r in rows:
    keep = []
    for c in r["cands"]:
        if any(r2 != r["id"] and bin(c["d"] ^ d2).count("1") <= 6 for r2, d2 in allc): xdrop += 1
        else: keep.append(c)
    r["cands"] = keep
tot = tb = 0
for r in rows:
    r["added"] = []
    ex_ = have[r["id"]]["photos"]
    nums = [int(m.group(1)) for p in ex_ for m in [re.search(r"_(\d+)\.webp$", p)] if m]
    k = max(nums + [len(ex_)])
    n_have = len(ex_)
    for c in r["cands"]:
        if n_have + len(r["added"]) >= 10: break
        k += 1
        fn = f"{r['id']}_{k}.webp"; open(f"{OUT}/img/hotel/{fn}", "wb").write(c["w"])
        from PIL import Image as _I
        iw, ih = _I.open(io.BytesIO(c["w"])).size
        r["added"].append({"file": f"hotel/{fn}", "src": c["u"], "page": c["page"], "bytes": len(c["w"]), "ratio": round(iw / ih, 3)})
        tot += 1; tb += len(c["w"])
    r["after"] = n_have + len(r["added"])
    r.pop("cands")
json.dump(rows, open(OUT + "/index.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
import collections
print("SECONDS", int(time.time() - t0))
print("FACILITIES", len(rows), "ERR", sum(1 for r in rows if r.get("err")))
print("ADDED_PHOTOS", tot, "BYTES", tb, "AVG_BYTES", tb // max(tot, 1), "CROSS_SITE_DROPPED", xdrop)
rj = collections.Counter()
for r in rows:
    for k_, v_ in r["rej"].items(): rj[k_] += v_
print("REJECTED", dict(rj))
print("BEFORE_DIST", sorted(collections.Counter(r["before"] for r in rows).items()))
print("AFTER_DIST", sorted(collections.Counter(r["after"] for r in rows).items()))
print("AT10", sum(1 for r in rows if r["after"] >= 10), "OF", len(rows))
print("GAINED_ANY", sum(1 for r in rows if r["added"]), "OF", len(rows))
