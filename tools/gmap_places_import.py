"""全件の照合（booking/Code.gs の facAuditTick）の結果を取りこむ。

使い方（Mac など、Apps Script に届くところで）：
  python3 tools/gmap_places_import.py --fetch <Apps Script の /exec の URL>
  または  python3 tools/gmap_places_import.py dump1.json dump2.json …（/exec?kind=fac_audit&rows=1&from=N の返事）
→ tools/gmap_places.json（{施設のID: 場所のID}。合ったものだけ）を書き、分野ごとの件数と合わなかった理由を出す。
そのあと python3 tools/gen_areas.py . で /rv/ に場所のID（g）が入り、押したときに検索しなくなる。
保存するのは場所のIDだけ（地図サービスの規約で保存してよいもの）。点数・本文・地図の名前や住所は保存しない。
"""
import json, os, sys, urllib.request, collections

T = os.path.dirname(os.path.abspath(__file__))
WHY = {"none": "地図の検索で何も出ない", "name": "名前の合う場所がない", "addr": "名前は合うが住所がちがう",
       "multi": "名前も住所も合う場所が2つ以上（決められない）"}


def fetch(url):
    rows, frm = [], 0
    while frm is not None:
        with urllib.request.urlopen(f"{url}?kind=fac_audit&rows=1&from={frm}", timeout=120) as r:
            d = json.load(r)
        if not d.get("ok"): raise SystemExit("返事が ok ではない: " + json.dumps(d, ensure_ascii=False)[:300])
        rows += d["rows"]; frm = d.get("next")
    return rows


def main(a):
    if a[:1] == ["--fetch"]: rows = fetch(a[1])
    else: rows = [x for f in a for x in json.load(open(f, encoding="utf-8"))["rows"]]
    sys.path.insert(0, T); import gmap_reviews as g
    recs = g.records()
    out = {i: p for i, c, p in rows if c.startswith("ok") and p and i in recs}
    json.dump(dict(sorted(out.items())), open(os.path.join(T, "gmap_places.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    seen = {i: c for i, c, p in rows}
    by = collections.defaultdict(collections.Counter)
    for i, r in recs.items():
        c = seen.get(i, "まだ")
        by[r["k"]]["出る" if c.startswith("ok") else c] += 1
    for k, c in sorted(by.items()):
        print(k, dict(c))
    tot = collections.Counter(c for cc in by.values() for c in cc.elements())
    print("合計", dict(tot), "／", len(recs))
    print({k: v for k, v in WHY.items()})


if __name__ == "__main__":
    main(sys.argv[1:])
