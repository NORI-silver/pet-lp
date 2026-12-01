"""[A] ドメインの点検と切りかえ（2026-12-01 新ドメインへの移行の準備。手順は docs/domain-move.md）。

  python3 tools/domain.py check                 … 生成スクリプトにドメインが直書きされていないか（PRごとに動く）
  python3 tools/domain.py switch <新ドメイン> --dry … 書きかえるファイルと数だけ出す（何も変えない）
  python3 tools/domain.py switch <新ドメイン>       … tools/siteconf.py と手書きのファイルのドメインを書きかえ、
                                                    古いドメイン用の 301 の転送ファイル（tools/redirect/）を作る。
                                                    このあと python3 tools/gen_areas.py . で生成ページもそろう。

本番は変えない：公開（main へのマージ）と DNS の切りかえは Nori さんの OK のあと。
"""
import os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import siteconf

# 書きかえないファイル（移行の記録・転送の設定そのもの）
KEEP = {"tools/siteconf.py", "tools/domain.py", "docs/domain-move.md"}
KEEP_DIRS = ("tools/redirect/",)
HOST_RE = re.compile(r"^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$")


def tracked():
    out = subprocess.run(["git", "-C", ROOT, "ls-files", "-z"], capture_output=True, check=True).stdout
    return [p for p in out.decode("utf-8", "surrogateescape").split("\0") if p]


def forms(host):
    """文字のままの形と、正規表現に書いた形（pet\\.shiokonbu\\.com と pet\\\\.shiokonbu\\\\.com）。"""
    return [host.replace(".", "\\\\."), host.replace(".", "\\."), host]


def check():
    host = siteconf.HOST
    bad = []
    for p in tracked():
        if not (p.startswith("tools/") and p.endswith(".py")) or p in KEEP:
            continue
        s = open(os.path.join(ROOT, p), encoding="utf-8", errors="ignore").read()
        for i, line in enumerate(s.splitlines(), 1):
            if any(f in line for f in forms(host)) and not line.lstrip().startswith("#") and "user.email=" not in line:
                bad.append(f"{p}:{i}: {line.strip()[:120]}")
    if bad:
        print("生成スクリプトにドメインが直書きされています。tools/siteconf.py の HOST・SITE を使ってください：")
        print("\n".join(bad))
        return 1
    print(f"OK：生成スクリプトのドメインは tools/siteconf.py の1か所（{host}）")
    return 0


def redirect_files(old_hosts, new):
    """古いドメイン（さくらのレンタルサーバ）に置く 301 の転送。パスとクエリはそのまま新しいドメインへ。"""
    d = os.path.join(ROOT, "tools", "redirect")
    os.makedirs(d, exist_ok=True)
    ht = ("# 古いドメイン（" + "・".join(old_hosts) + "）から新しいドメインへ、全部のURLを 301 で移す。\n"
          "# さくらのレンタルサーバの、古いドメインの公開フォルダにこの .htaccess だけを置く（docs/domain-move.md）。\n"
          "# /go/?a=... などのクエリはそのまま付いていく（送ったメールのリンクも生きる）。消さない。\n"
          "RewriteEngine On\n"
          "RewriteRule ^(.*)$ https://" + new + "/$1 [R=301,L]\n")
    open(os.path.join(d, ".htaccess"), "w", encoding="utf-8").write(ht)
    return os.path.join("tools", "redirect", ".htaccess")


def switch(new, dry):
    new = new.strip().lower().rstrip("/")
    new = re.sub(r"^https?://", "", new)
    if not HOST_RE.match(new):
        print("ドメインの形ではありません：", new); return 2
    old = siteconf.HOST
    if new == old:
        print("いまと同じドメインです"); return 2
    changed = []
    for p in tracked():
        if p in KEEP or p.startswith(KEEP_DIRS):
            continue
        fp = os.path.join(ROOT, p)
        try:
            s = open(fp, encoding="utf-8").read()
        except (UnicodeDecodeError, IsADirectoryError, FileNotFoundError):
            continue
        n = 0; t = s
        for fo, fn in zip(forms(old), forms(new)):
            n += t.count(fo); t = t.replace(fo, fn)
        if n:
            changed.append((p, n))
            if not dry:
                open(fp, "w", encoding="utf-8").write(t)
    total = sum(n for _, n in changed)
    hand = [(p, n) for p, n in changed if not p.endswith((".html", ".xml", ".json", ".txt"))]
    print(f"{old} → {new}：{len(changed)} ファイル・{total} か所" + ("（--dry：変えていません）" if dry else ""))
    for p, n in hand:
        print(f"  {n:5d}  {p}")
    print(f"  ほかに生成のページ・データ {len(changed) - len(hand)} ファイル")
    if dry:
        return 0
    conf = os.path.join(ROOT, "tools", "siteconf.py")
    s = open(conf, encoding="utf-8").read()
    olds = [h for h in siteconf.OLD_HOSTS if h != new] + [old]
    s = re.sub(r'(?m)^HOST = "[^"]*"', f'HOST = "{new}"', s)
    s = re.sub(r"(?m)^OLD_HOSTS = \[.*\]", "OLD_HOSTS = " + repr(olds).replace("'", '"'), s)
    open(conf, "w", encoding="utf-8").write(s)
    print("tools/siteconf.py を書きかえました。転送ファイル：", redirect_files(olds, new))
    print("つぎに：python3 tools/gen_areas.py . → python3 tools/seo_check.py . → python3 tools/rules_check.py .")
    print("booking/Code.gs も変わったので、Apps Script への貼り直しが要ります。")
    return 0


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["check"]:
        sys.exit(check())
    if a[:1] == ["switch"] and len(a) >= 2:
        sys.exit(switch(a[1], "--dry" in a))
    print(__doc__); sys.exit(2)
