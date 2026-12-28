# [B][E] さがす箱をスマホでは「1本のバー＋下から出る条件の画面」にする（Nori 2026-12-27「airbnbのui/uxをとりいれたい」）。
# tools/sheet.js・tools/fav.js（施設カードの ♡）を /sheet.js・/fav.js に写し、さがす箱（class="ux-find"）のあるページにだけ読み込ませる。
# find.js の後ろに defer で読み込む（find.js が箱を作り終えてから動く）。gen_areas.py の最後に動く。何度動かしても同じ結果になる。
import os, re, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
TAG = '<script src="/sheet.js" defer></script>'
FAV = '<script src="/fav.js" defer></script>'  # 施設カードの ♡（tools/fav.js）
ABN = os.path.join(HERE, "abn.css")  # 施設カードの Airbnb 風の見た目（Nori 2026-12-27「事業者のカードとかは」）
STY = re.compile(r'<style id="abn">.*?</style>\n?', re.S)
SKIP = {".git", "node_modules", "tools", "tests", "lib", "img", "booking", "docs"}


def build(root):
    for f in ("sheet.js", "fav.js"):
        shutil.copyfile(os.path.join(HERE, f), os.path.join(root, f))
    with open(ABN, encoding="utf-8") as f:
        css = re.sub(r"/\*.*?\*/", "", f.read(), flags=re.S)
    sty = '<style id="abn">' + "".join(l.strip() for l in css.splitlines()) + "</style>\n"
    n = 0
    for dp, dns, fns in os.walk(root):
        dns[:] = [x for x in dns if x not in SKIP]
        if "index.html" not in fns:
            continue
        p = os.path.join(dp, "index.html")
        with open(p, encoding="utf-8") as f:
            h = f.read()
        if "</body>" not in h:
            continue
        old = h
        h = STY.sub("", h)
        for t in (TAG, FAV):
            h = h.replace(t + "\n", "").replace(t, "")
        add = ""
        if 'class="emg-item emg-co fc' in h or 'class="ux-find"' in h:
            add += sty
        if 'class="ux-find"' in h:
            add += TAG + "\n" + FAV + "\n"
        h = h.replace("</body>", add + "</body>", 1)
        if h == old:
            continue
        with open(p, "w", encoding="utf-8") as f:
            f.write(h)
        n += 1
    return n


if __name__ == "__main__":
    import sys
    print("sheet", build(sys.argv[1] if len(sys.argv) > 1 else "."), "pages")
