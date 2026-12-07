import json, os, random
from PIL import Image, ImageDraw
rows = json.load(open("out77/probe.json", encoding="utf-8"))
random.seed(5)
rows = [r for r in rows if r["added"]]
random.shuffle(rows)
tiles = []
for r in rows[:30]:
    for a in r["added"][:2]:
        tiles.append((r["id"], a["file"].split("/")[-1]))
cols, W, H = 6, 260, 174
n = len(tiles); rws = (n + cols - 1) // cols
sheet = Image.new("RGB", (cols * W, rws * (H + 14)), "white")
d = ImageDraw.Draw(sheet)
for i, (rid, fn) in enumerate(tiles):
    im = Image.open("out77/img/hotel/" + fn).convert("RGB").resize((W - 4, H - 2))
    x, y = (i % cols) * W, (i // cols) * (H + 14)
    sheet.paste(im, (x + 2, y + 12)); d.text((x + 3, y), rid, fill="black")
os.makedirs("sheet77", exist_ok=True)
sheet.save("sheet77/sheet.jpg", quality=80)
print("SHEET tiles", n, "size", sheet.size)
