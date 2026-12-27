# [B][E] さがす箱をスマホでは「1本のバー＋下から出る条件の画面」にする（Nori 2026-12-27「airbnbのui/uxをとりいれたい」）。
# tools/sheet.js を /sheet.js に写し、さがす箱（class="ux-find"）のあるページにだけ読み込ませる。
# find.js の後ろに defer で読み込む（find.js が箱を作り終えてから動く）。gen_areas.py の最後に動く。何度動かしても同じ結果になる。
import os, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
TAG = '<script src="/sheet.js" defer></script>'
SKIP = {".git", "node_modules", "tools", "tests", "lib", "img", "booking", "docs"}


def build(root):
    shutil.copyfile(os.path.join(HERE, "sheet.js"), os.path.join(root, "sheet.js"))
    n = 0
    for dp, dns, fns in os.walk(root):
        dns[:] = [x for x in dns if x not in SKIP]
        if "index.html" not in fns:
            continue
        p = os.path.join(dp, "index.html")
        with open(p, encoding="utf-8") as f:
            h = f.read()
        if 'class="ux-find"' not in h or TAG in h or "</body>" not in h:
            continue
        h = h.replace("</body>", TAG + "\n</body>", 1)
        with open(p, "w", encoding="utf-8") as f:
            f.write(h)
        n += 1
    return n


if __name__ == "__main__":
    import sys
    print("sheet", build(sys.argv[1] if len(sys.argv) > 1 else "."), "pages")
