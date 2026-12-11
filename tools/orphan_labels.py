"""[E] 生成元がもう作らない昔のページ（no_page の県、なくなった市のページ）に残っている、さがす欄の見出しだけをそろえる。
URL・リンク・robots・ほかの中身には触らない。何度かけても同じ結果（べき等）。gen_areas.py の最後に呼ぶ。
2026-11-26 Nori「うちの子にあてはまるもの」→「よく使用される項目」。"""
import os, re

# （ページ, ）生成元が作らない古いページ。ここに足すのは「生成元がなくて、公開のままのページ」だけ。
ORPHANS = ["pet-hotel/aomori", "pet-hotel/yamagata", "trimming/chiba/matsudo-shi"]
SWAPS = [('class="ux-l">うちの子にあてはまるもの</span>', 'class="ux-l">よく使用される項目</span>'),
         ('class="fp-l">うちの子は</span>', 'class="fp-l">よく使用される項目</span>')]


def normalize(root):
    n = 0
    for d in ORPHANS:
        p = os.path.join(root, d, "index.html")
        if not os.path.exists(p): continue
        h = open(p, encoding="utf-8").read()
        g = h
        for a, b in SWAPS: g = g.replace(a, b)
        # 行き先の入っていないタクシー料金のリンクは消す（Nori 2026-11-29「意味ないよね？」。tools/cardskin.py・cardpolicy.py と同じ決まり。何度かけても同じ）
        g = re.sub(r'<a [^>]*href="/#form"[^>]*>(?:タクシー料金|ペットタクシーの料金)</a>', "", g)
        # 「未確認」の行・札は古い形（<i>）では出さない（Nori 2026-11-29。tools/cardpolicy.py と同じ決まり）
        g = re.sub(r'<li class="[^"]*"><b>[^<]*</b><span><i>未確認</i></span></li>', "", g)
        # 「事業者に問い合わせ」は灰色の「未確認」の札にする（Nori 2026-12-10 方針案。tools/cardpolicy.py と同じ決まり）
        g = re.sub(r'<li class="([a-z]+)"><b>([^<]*)</b><span>事業者に問い合わせ</span></li>', r'<li class="\1 uc"><b>\2</b><span><em>未確認</em></span></li>', g)
        g = g.replace('<small class="rv-unk">口コミ：未確認</small>', "").replace("出典：未確認（登録時の分類）。公式サイトでご確認ください", "出典：登録時の分類")
        g = g.replace("1泊の基本料金：未確認／追加料金（公式の記載）：", "追加料金など：")
        if g != h:
            open(p, "w", encoding="utf-8").write(g); n += 1
    return n
