# [B] SEO：分野の入口ページを「名前の一覧だけ」にしない（Nori 2026-12-04「もっと記事とか足して…リッチにしたほうがいいんじゃないの？」「どういう見立てでやってるの？」）。
# gen_areas.py の後処理（uikit などのあと）で、入口ページに次をする。何度動かしても同じ結果になる。
#  1) 運営側の集計の箱（「全国の◯◯のデータ」＝掲載数・記載のある件数）を外し、かわりに「◯◯の料金の目安」（tools/hub_price.py）を h2 で入れる。
#  2) 「頼む前に確かめること」「よくある質問」を h4 から h2 にして、検索に分かる見出しにする。
#  3) よくある質問の「料金はいくら？」に、料金の目安の数字で答える（見える文と構造化データの両方）。ない分野は足す。
import json, os, re
import hub_price

HUBS = {
 "pet-sitter": dict(name="ペットシッター", q="ペットシッターの料金はいくらですか？",
   note="このほかに、交通費（距離ごと）・初回の打ち合わせの費用・年末年始やお盆の割増がかかる店があります。2頭目からは1頭ごとに足す店が多いです。"),
 "dog-trainer": dict(name="ドッグトレーナー・しつけ教室", q="犬のしつけ教室の料金はいくらですか？",
   note="何回かまとめたコースにすると1回あたりが安くなる教室が多く、出張のときは交通費が別のことがあります。はじめにカウンセリングの費用がかかる教室もあります。"),
 "rojin-home": dict(name="老犬ホーム・老猫ホーム", q="老犬ホームの料金はいくらですか？",
   note="中型犬・大型犬は小型犬より高く、入所のときの費用（入所金・保証金）や、医療費・おむつなどの消耗品が別の施設が多いです。一生預ける「終生預かり」は、まとめて払う形の施設もあります。"),
 "trimming": dict(name="トリミング", q="出張トリミングの料金はいくらですか？",
   note="犬種・体重・毛の長さで変わります。いちばん安いのはシャンプーだけのコースのことが多く、カットをふくむコースはこれより高くなります。出張・訪問は出張費や駐車の費用が別のことがあります。"),
 "sougi": dict(name="ペット火葬", q="ペット火葬の料金はいくらですか？",
   note="ハムスター・小鳥などの小さな子の区分のいちばん安い料金です。体重が重いほど高くなります。自宅に来る訪問火葬や、骨壺・納骨は別の料金のことがあります。"),
}
WHEN = "2026年11月時点"
GUIDE = {'pet-sitter': ('ペットシッターの料金の相場', '/guide/pet-sitter-cost/'), 'dog-trainer': ('しつけ教室・ドッグトレーナーの料金の相場', '/guide/dog-training-cost/'), 'rojin-home': ('老犬ホームの費用（月額・入所金・医療費）', '/guide/rojin-home-cost/'), 'trimming': ('トリミングの料金の相場（犬種ごと）', '/guide/trimming-cost/'), 'sougi': ('ペットの火葬の種類と料金', '/guide/pet-cremation-types/')}

def _yen(v): return f"{v:,}円"

def price_html(slug):
    rs = [(lab, s) for lab, s in hub_price.rows().get(slug, []) if s]
    if not rs: return "", ""
    h = HUBS[slug]
    trs = "".join(f"<tr><td>{lab}</td><td>{_yen(s['lo'])}〜{_yen(s['hi'])}</td><td>{_yen(s['mid'])}</td></tr>" for lab, s in rs)
    sec = (f'<!--hub-price--><div class="emg-tips hub-price" id="soba"><h2>{h["name"]}の料金の目安</h2>'
           f'<p>{WHEN}に各事業者が公表している料金から、それぞれのいちばん安い基本の料金を並べ、多い幅（安いほうから4分の1〜4分の3）とまん中の金額を出しました。</p>'
           f'<div class="tbl"><table class="hp-tbl"><thead><tr><th>頼むこと</th><th>多い幅</th><th>まん中</th></tr></thead><tbody>{trs}</tbody></table></div>'
           f'<p>{h["note"]}</p><p>くわしくは記事「<a href="{GUIDE[slug][1]}">{GUIDE[slug][0]}</a>」へ。</p><p class="emg-tips-note">確定の料金は、問い合わせのときに事業者からの答えでご確認ください。</p></div><!--/hub-price-->')
    ans = "各事業者が公表している料金では、" + "、".join(f"{lab}は{_yen(s['lo'])}〜{_yen(s['hi'])}が多く、まん中は{_yen(s['mid'])}" for lab, s in rs) + "です。" + h["note"]
    return sec, ans

def _esc(s): return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def apply(ROOT):
    n = 0
    for slug, h in HUBS.items():
        f = os.path.join(ROOT, slug, "index.html")
        if not os.path.exists(f): continue
        t0 = t = open(f, encoding="utf-8").read()
        sec, ans = price_html(slug)
        if not sec: continue
        t, k = re.subn(r'<!--hub-price-->.*?<!--/hub-price-->', lambda m: sec, t, count=1, flags=re.S)  # 前の回の分はその場で置きかえる
        # 1) 集計の箱 → 料金の目安
        if not k: t, k = re.subn(r'<div class="emg-tips"><h4>全国の[^<]*のデータ</h4><dl>.*?</dl>(?:<p class="emg-tips-note">.*?</p>)?</div>', lambda m: sec, t, count=1, flags=re.S)
        if not k:
            t = re.sub(r'(<div class="emg-tips"[^>]*><h[24]>よくある質問</h[24]>)', lambda m: sec + m.group(1), t, count=1)
        # 2) 見出し
        t = re.sub(r'(<div class="emg-tips"[^>]*>)<h4>([^<]*(?:確かめること|よくある質問))</h4>', r'\1<h2>\2</h2>', t)
        # 3) よくある質問の料金
        q = h["q"]
        dl = re.compile(r'(<dt>' + re.escape(q) + r'</dt><dd>).*?(</dd>)', re.S)
        if dl.search(t): t = dl.sub(lambda m: m.group(1) + _esc(ans) + m.group(2), t, count=1)
        else: t = re.sub(r'(<h2>よくある質問</h2><dl>)', lambda m: m.group(1) + f"<dt>{_esc(q)}</dt><dd>{_esc(ans)}</dd>", t, count=1)
        def _ld(m):
            try: d = json.loads(m.group(1))
            except Exception: return m.group(0)
            before = json.dumps(d, ensure_ascii=False)
            arr = d if isinstance(d, list) else [d]
            for o in arr:
                if isinstance(o, dict) and o.get("@type") == "ItemList":  # 公式サイトへのURLはデータにだけ持つ（2026-12-02 の決まり）。ページも軽くなる
                    for li in o.get("itemListElement", []): li.pop("url", None)
                if isinstance(o, dict) and o.get("@type") == "FAQPage":
                    me = o.setdefault("mainEntity", [])
                    hit = [x for x in me if x.get("name") == q]
                    if hit: hit[0]["acceptedAnswer"] = {"@type": "Answer", "text": ans}
                    else: me.insert(0, {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": ans}})
            if json.dumps(d, ensure_ascii=False) == before: return m.group(0)
            return "<script type=\"application/ld+json\">\n" + (json.dumps(d, ensure_ascii=False, indent=1) if "\n " in m.group(1) else json.dumps(d, ensure_ascii=False, separators=(",", ":"))) + "\n</script>"
        t = re.sub(r'<script type="application/ld\+json">\s*(.*?)\s*</script>', _ld, t, flags=re.S)
        if t != t0:
            open(f, "w", encoding="utf-8").write(t); n += 1
    return n + detective(ROOT)

def detective(ROOT):
    """/pet-detective/ に料金の相場の節（tools/guides_cost.py と同じ数字）と記事へのリンクを足す"""
    import guides_cost as GC
    f = os.path.join(ROOT, "pet-detective", "index.html")
    md, m3 = GC._mm(GC.DET["day"]), GC._mm(GC.DET["three"])
    if not (os.path.exists(f) and md and m3): return 0
    t0 = t = open(f, encoding="utf-8").read()
    sec = (f'<!--hub-price--><section style="padding-top:0"><div class="wrap"><div class="emg-tips hub-price" id="soba"><h2>ペット探偵の料金の目安</h2>'
           f'<div class="tbl"><table class="hp-tbl"><thead><tr><th>プランの形</th><th>いちばん安い〜高い</th><th>まん中</th></tr></thead><tbody>'
           f'<tr><td>1日（6〜8時間）</td><td>{md[0]:,}円〜{md[2]:,}円</td><td>{md[1]:,}円</td></tr>'
           f'<tr><td>3日間</td><td>{m3[0]:,}円〜{m3[2]:,}円</td><td>{m3[1]:,}円</td></tr></tbody></table></div>'
           f'<p>{WHEN}に各社が公表しているプランのいちばん安い金額です。交通費・チラシ代・成功報酬が別にかかる会社があります。'
           f'くわしくは記事「<a href="/guide/pet-detective-cost/">ペット探偵の料金の相場</a>」と「<a href="/guide/cat-detective/">猫探偵とは</a>」へ。</p></div></div></section><!--/hub-price-->')
    t, k = re.subn(r'<!--hub-price-->.*?<!--/hub-price-->', lambda m: sec, t, count=1, flags=re.S)
    if not k: t = t.replace("</main>", sec + "\n</main>", 1)
    if t != t0: open(f, "w", encoding="utf-8").write(t); return 1
    return 0

if __name__ == "__main__":
    import sys; print(apply(sys.argv[1] if len(sys.argv) > 1 else "."))
