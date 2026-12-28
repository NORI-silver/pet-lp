"""送る前にすすめる「似た施設」のデータ（/sim/<分野>.json）を作る。

Nori 2026-12-25「スーモみたいに、サブミットする前におすすめ類似事業者をサジェストして、一括で問い合わせ」、
2026-12-27「スーモみたいに他の事業者にあわせていらいできなかったよ」（全国の一覧 /trimming/ では同じ画面に近くの施設がなく、何も出なかった）。
ページに出ているカードだけでなく、分野の全ページのカードから、このサイトから届けられる施設（ext-ids.json の ids、off・no を除く）を集める。
画面の動きは /facility-similar.js。中身は名前・都道府県・市区町村・位置・特長・写真だけ（メール・電話は入れない）。
"""
import html
import json
import os
import re

DIRS = {"hotel": "pet-hotel", "trim": "trimming", "trainer": "dog-trainer", "sitter": "pet-sitter",
        "rojin": "rojin-home", "detective": "pet-detective", "sougi": "sougi"}
PREFS = ("北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 "
         "岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 "
         "長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県").split()
SLUG = {"hokkaido": "北海道", "aomori": "青森県", "iwate": "岩手県", "miyagi": "宮城県", "akita": "秋田県", "yamagata": "山形県", "fukushima": "福島県",
        "ibaraki": "茨城県", "tochigi": "栃木県", "gunma": "群馬県", "saitama": "埼玉県", "chiba": "千葉県", "tokyo": "東京都", "kanagawa": "神奈川県",
        "niigata": "新潟県", "toyama": "富山県", "ishikawa": "石川県", "fukui": "福井県", "yamanashi": "山梨県", "nagano": "長野県", "gifu": "岐阜県",
        "shizuoka": "静岡県", "aichi": "愛知県", "mie": "三重県", "shiga": "滋賀県", "kyoto": "京都府", "osaka": "大阪府", "hyogo": "兵庫県", "nara": "奈良県",
        "wakayama": "和歌山県", "tottori": "鳥取県", "shimane": "島根県", "okayama": "岡山県", "hiroshima": "広島県", "yamaguchi": "山口県",
        "tokushima": "徳島県", "kagawa": "香川県", "ehime": "愛媛県", "kochi": "高知県", "fukuoka": "福岡県", "saga": "佐賀県", "nagasaki": "長崎県",
        "kumamoto": "熊本県", "oita": "大分県", "miyazaki": "宮崎県", "kagoshima": "鹿児島県", "okinawa": "沖縄県"}
TAG = re.compile(r'<(?:div|article|li)\b[^>]*\bdata-cat="([a-z]+)"[^>]*\bdata-fid="([^"]+)"[^>]*>')


def attr(tag, name):
    m = re.search(r'\b' + name + r'="([^"]*)"', tag)
    return html.unescape(m.group(1)) if m else ""


def build(root):
    try:
        ext = json.load(open(os.path.join(root, "ext-ids.json"), encoding="utf-8"))
    except (OSError, ValueError):
        return 0
    skip = set(ext.get("off") or []) | set(ext.get("no") or [])
    os.makedirs(os.path.join(root, "sim"), exist_ok=True)
    total = 0
    for cat, d in DIRS.items():
        ok = set(ext.get("ids", {}).get(cat) or []) - skip
        out = {}
        for base, dirs, files in os.walk(os.path.join(root, d)):
            dirs.sort()  # どの環境でも同じ順に読む（CI と結果をそろえる）
            if "index.html" not in files:
                continue
            rel = os.path.relpath(base, os.path.join(root, d)).split(os.sep)
            page_pref = SLUG.get(rel[0], "") if rel[0] != "." else ""
            s = open(os.path.join(base, "index.html"), encoding="utf-8").read()
            for m in TAG.finditer(s):
                tag, fid = m.group(0), m.group(2)
                if m.group(1) != cat or fid not in ok:
                    continue
                body = s[m.end():m.end() + 6000]
                loc = re.search(r'class="pc-loc[^"]*"><span>([^<]*)</span>', body)
                loc = html.unescape(loc.group(1)).strip() if loc else ""
                pref = next((p for p in PREFS if loc.startswith(p)), "") or page_pref
                ph = re.search(r'<img src="(/img/[^"]+)"', body)
                r = out.get(fid)
                if not r:
                    lat, lng = attr(tag, "data-lat"), attr(tag, "data-lng")
                    r = out[fid] = {"n": attr(tag, "data-name")[:60], "p": [], "c": attr(tag, "data-city"), "l": loc,
                                    "g": [round(float(lat), 4), round(float(lng), 4)] if lat and lng else None,
                                    "t": [t for t in attr(tag, "data-ft").split("|") if t][:6], "i": ph.group(1) if ph else ""}
                area = attr(tag, "data-area")  # ペット探偵：来てくれる地域（「全国」か県の並び）
                if cat == "detective" and not r["p"] and area:
                    r["p"] = ["全国"] if "全国" in area else [a for a in area.split("|") if a in PREFS]
                    r["l"] = "全国対応" if r["p"] == ["全国"] else "・".join(r["p"][:2]) + ("ほか" if len(r["p"]) > 2 else "")
                    pref = ""
                if pref and pref not in r["p"]:
                    r["p"].append(pref)
                    r["p"].sort(key=PREFS.index)
                if not r["l"] and loc:
                    r["l"] = loc
                if not r["i"] and ph:
                    r["i"] = ph.group(1)
        with open(os.path.join(root, "sim", cat + ".json"), "w", encoding="utf-8") as f:
            json.dump({k: [v["n"], v["p"], v["c"], v["l"], v["g"], v["t"], v["i"]] for k, v in sorted(out.items())}, f, ensure_ascii=False, separators=(",", ":"))
        total += len(out)
    return total


if __name__ == "__main__":
    import sys
    print("similar", build(sys.argv[1] if len(sys.argv) > 1 else "."))
