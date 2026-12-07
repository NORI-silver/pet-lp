import json, os
from PIL import Image, ImageDraw
rows = json.load(open("out78/index.json", encoding="utf-8"))
tiles = [(r["id"], a["file"].split("/")[-1]) for r in rows for a in r["added"]]
cols, W, H, per = 8, 200, 135, 40
os.makedirs("sheet78", exist_ok=True)
for si in range(0, len(tiles), per):
    chunk = tiles[si:si + per]
    rws = (len(chunk) + cols - 1) // cols
    sh = Image.new("RGB", (cols * W, rws * (H + 12)), "white"); d = ImageDraw.Draw(sh)
    for i, (rid, fn) in enumerate(chunk):
        im = Image.open("out78/img/hotel/" + fn).convert("RGB").resize((W - 2, H - 1))
        x, y = (i % cols) * W, (i // cols) * (H + 12)
        sh.paste(im, (x + 1, y + 11)); d.text((x + 2, y), fn.replace(".webp", ""), fill="black")
    sh.save(f"sheet78/s{si // per + 1:02d}.jpg", quality=78)
print("SHEETS", (len(tiles) + per - 1) // per, "TILES", len(tiles))
