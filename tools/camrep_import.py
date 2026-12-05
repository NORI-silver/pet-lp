#!/usr/bin/env python3
"""[B] 預ける系（ホテル・老犬ホーム・シッター・しつけ）の「見守りカメラ」「写真・動画で様子を報告」を、公式サイトの文から facts に入れる
（Nori 2026-11-30「ペットホテルは見守りカメラ、写真での報告とかがあるところある？」「絞り込みできるようにして」「老犬ホームも」「お預け系のやつも。シッター、しつけ」）。

site_snap.py の結果（snap_*.json）のページの行を読み、はっきり書いてある行だけを使う。推測しない。
- 見守りカメラ：飼い主さんが様子を見られるカメラ（防犯・警備だけのカメラ、写真撮影の話は入れない）
- 様子の報告：預かり中・お世話中の様子を写真・動画で送ってくれる（ブログ・SNS に載せるだけは入れない）
facts の k は「見守りカメラ」「様子の報告」。decisionfit.py の RULES がしぼりこみの目印にする。

使い方：python3 tools/camrep_import.py <snap.json> [...] [--dry]
"""
import json, os, re, sys, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
FILES = {"pet-hotel": ("hotels.json", "hotels"), "pet-sitter": ("sitters.json", "sitters"), "rojin-home": ("rojin.json", "homes"), "dog-trainer": ("trainers.json", "trainers")}
TODAY = datetime.date.today().isoformat()

CAM = re.compile(r"(見守り|ライブ|ネットワーク|ペット|Web|WEB|web|ウェブ)カメラ|カメラ[^。]{0,25}(様子|見られ|見れ|閲覧|ご覧|配信|スマホ|スマートフォン|いつでも)|ライブ(配信|映像)")
CAM_NO = re.compile(r"(防犯|警備|ALSOK|セコム|監視)(?![^。]{0,20}(様子|スマホ|スマートフォン|ご覧|見られ))|カメラ(は|の)?(設置して(い)?ない|ありません|なし)|カメラマン|撮影会|カメラ目線|レンタル|カウンセリング|オンライン(レッスン|講座|会議|相談)|[Zz]oom|マイク|YouTube|動画視聴|デジタルカメラ|一眼|撮影して|受講|面会室|見た時|取り付け|ブラケット|インストール|貸し出しは|(スタッフが|確認させて)(?![^。]{0,30}(スマホ|スマートフォン|ご覧|飼い?主|お客))")
REP = re.compile(r"(写真|画像|動画|ムービー)[^。]{0,20}(報告|お送り|送り|送信|お届け|配信|お知らせ|レポート|添え|付き|つき)|(LINE|ライン|メール)[^。]{0,15}(写真|画像|動画)|(日報|報告書|レポート)[^。]{0,15}(写真|画像|動画)")
REP_NO = re.compile(r"ブログ|インスタ|Instagram|instagram|SNS|撮影会|ギャラリー|フォトコン|口コミ|レビュー|募集|写真を(お持ち|添付して|送って(ください|下さい))|(写真|画像)(は|の)(イメージ|一例)|ワクチン|証明書|お渡し|お迎え前|ご購入|販売|譲渡|里親|[Ff]acebook|YouTube|youtube|ユーチューブ|掲載|課題|教材|解説|講座|お送り(ください|下さい)|事前に[^。]{0,15}(お送り|送って|ご送付|送信)|見返し|仕上がり|(お送り|送信して|送って)(頂|いただ)|もらえ")
REP_NEED = re.compile(r"様子|報告|レポート|お送り|送信|お知らせ|お届け|送らせ")
NEG = re.compile(r"(いた)?しません|(し|て)(い|おり)ません|できません|行っておりません|行っていません|ありません|不可")


REVIEW = re.compile(r"(できました|ました|でした|かったです)[。！!]?$|(して|て)(もらえ|もらい|いただけた|くださ[りっ])")  # お客さまの声（口コミ）の文は入れない
REVIEW_OK = re.compile(r"(導入|設置|開始|始め|新設)(いた)?しました")


def _ok(line, rx, no):
    return len(line) <= 200 and (not REVIEW.search(line.strip()) or REVIEW_OK.search(line)) and rx.search(line) and not no.search(line) and not NEG.search(line) and not line.rstrip().endswith(("?", "？"))


def _clean(line, rx):
    s = re.sub(r"[\ufffd]+\w?", "", line)
    s = re.sub(r"\s+", " ", s).strip(" 　・●◆■□◎○※")
    if len(s) > 120:  # 長い行は、言葉のある文（。で区切る）だけ
        parts = [p for p in re.split(r"(?<=。)", s) if rx.search(p)]
        s = "".join(parts[:1]).strip() or s[:0]
    if s.endswith(("…", "...")):  # 途中で切れた文は、前の文の切れ目まで（なければ使わない）
        t = s.rstrip("….")
        c = max(t.rfind("。"), t.rfind("！"), t.rfind("!"))
        s = t[:c + 1] if c >= 10 else ""
    return s


def scan(snaps):
    found = {}
    for fn in snaps:
        for r in json.load(open(fn, encoding="utf-8")):
            if not isinstance(r, dict) or r.get("cat") not in FILES or not r.get("id"): continue
            got = found.setdefault(r["id"], {})
            for p in r.get("pages", []):
                for l in p.get("lines", []):
                    for k, rx, no in (("見守りカメラ", CAM, CAM_NO), ("様子の報告", REP, REP_NO)):
                        if k not in got and _ok(l, rx, no) and (k != "様子の報告" or REP_NEED.search(l)):
                            v = _clean(l, rx)
                            if len(v) >= 6: got[k] = (v, p.get("url") or r.get("url"))
    return found


def main(argv):
    dry = "--dry" in argv
    snaps = [a for a in argv if not a.startswith("--")]
    found = scan(snaps)
    tot = {}
    for cat, (fn, key) in FILES.items():
        p = os.path.join(HERE, fn)
        d = json.load(open(p, encoding="utf-8"))
        n = 0
        for h in d[key]:
            g = found.get(h["id"])
            if not g: continue
            have = {f.get("k") for f in h.get("facts", [])}
            for k, (v, src) in g.items():
                if k in have: continue
                h.setdefault("facts", []).append({"k": k, "v": v, "src": src, "by": "site", "checked": TODAY})
                n += 1
        tot[cat] = n
        if not dry and n:
            open(p, "w", encoding="utf-8").write(json.dumps(d, ensure_ascii=False, indent=1))
    print(tot)


if __name__ == "__main__":
    main(sys.argv[1:])
