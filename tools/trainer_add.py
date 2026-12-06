"""しつけ教室（trainers.json）に、公式サイトで住所と動物取扱業（訓練）の登録を確かめた教室を足す。

使い方：python3 tools/trainer_add.py tools/trainer_add_XXXX.json
元の JSON は {"rows": [...]}。各行：id, name, prefs, city, addr, url, src, checked, cert, services, facts。
何度動かしても同じ結果（id がすでにあれば足さない。同じ公式サイトか同じ名前があれば足さない。delisted.json にあれば足さない）。
すでにある行は置きかえない。
"""
import json, os, re, sys
from urllib.parse import urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
SHARED = {"kowapets.co.jp", "aeonpet.com", "petmaruesu.com", "ahb.jpn.com", "petplus-trimming.com", "canup.dog",
          "aikensalon.com", "eonet.ne.jp", "big-advance.site", "r.goope.jp", "site.everyone-web.com", "my.canva.site",
          "wixsite.com", "jimdofree.com", "exblog.jp", "fc2.com", "canva.site", "biglobe.ne.jp",
          "playbow.jp", "schoolofdog.tokyo", "wiz-dog.com", "soup-spoon.com", "dogresearch.jp"}


def host(u):
    return urlparse(u).netloc.lower().replace("www.", "")


def key(u):
    h = host(u)
    return (h + urlparse(u).path.rstrip("/")) if any(h.endswith(s) for s in SHARED) else h


def removed():
    try:
        d = json.load(open(os.path.join(HERE, "delisted.json"), encoding="utf-8"))
    except (OSError, ValueError):
        return set()
    L = d.get("removed", []) if isinstance(d, dict) else d
    return {key(x.get("url", "")) for x in L if isinstance(x, dict) and x.get("url")} | \
           {x.get("id") for x in L if isinstance(x, dict) and x.get("id")}


def main(src):
    rows = json.load(open(src, encoding="utf-8"))["rows"]
    gone = removed()
    path = os.path.join(HERE, "trainers.json")
    d = json.load(open(path, encoding="utf-8"))
    L = d["trainers"]
    ids = {r["id"] for r in L}
    keys = {key(r.get("url", "")) for r in L}
    names = {re.sub(r"\s", "", r["name"]).lower() for r in L}
    n = 0
    for x in rows:
        nm = re.sub(r"\s", "", x["name"]).lower()
        why = None
        if x["id"] in ids: why = "id"
        elif x["id"] in gone or key(x["url"]) in gone: why = "delisted"
        elif key(x["url"]) in keys: why = "url"
        elif nm in names: why = "name"
        if why:
            print("skip", why, x["id"], x["name"])
            continue
        L.append(x); ids.add(x["id"]); keys.add(key(x["url"])); names.add(nm); n += 1
        print("add", x["id"], x["name"])
    if n:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False, indent=1)
    print("trainers.json +", n, "of", len(rows))


if __name__ == "__main__":
    main(sys.argv[1])
