"""[A] サイトのドメインはここ1か所（2026-12-01 新ドメインへの移行の準備）。
生成スクリプト（gen_areas.py など）はここから SITE・HOST を読む。
手書きのファイル（index.html・ga.js・app.js・facility.js・webmcp.js・404.html・booking/Code.gs・CNAME など）の
ドメインは、python3 tools/domain.py switch <新しいドメイン> がここと合わせてまとめて書きかえる。
手順は docs/domain-move.md。
"""
HOST = "pet.shiokonbu.com"
SITE = "https://" + HOST
# 前に使っていたドメイン（移したあと、古いURLから 301 で移す先を作るのに使う）。移すまでは空。
OLD_HOSTS = []
