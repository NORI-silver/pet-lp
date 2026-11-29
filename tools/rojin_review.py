"""老犬・老猫ホームの口コミを出してよい施設（確かめ済みの場所IDがあるものだけ）。名前だけの検索では出さない。"""
import json, os, re

_P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rojin_review_places.json")


def places():
    rows = json.load(open(_P, encoding="utf-8"))["places"]
    homes = {h["id"]: h for h in json.load(open(os.path.join(os.path.dirname(_P), "rojin.json"), encoding="utf-8"))["homes"]}
    seen = set()
    for r in rows:
        assert r["id"] in homes and r["id"] not in seen, ("不明・重複のID", r["id"])
        seen.add(r["id"])
        h = homes[r["id"]]
        assert r.get("place", "").startswith("ChIJ") and r.get("name") and r.get("evidence") and r.get("checked"), ("場所ID・名前・出典・確認日が要る", r["id"])
        assert r.get("addr") and h.get("addr", "").startswith(r["addr"]), ("住所がデータと合わない", r["id"], r.get("addr"), h.get("addr"))
        assert r["name"] in h["name"] or h["name"] in r["name"] or r["name"] == h.get("review_name"), ("名前がデータと合わない", r["id"])
    return rows


def verified_ids():
    return {r["id"] for r in places()}
