"""非掲載施設の古い地域ページを、現在の一覧へ案内する。"""
from pathlib import Path
import re

CARD_ID = re.compile(r'data-fid=["\']([^"\']+)["\']', re.I)


def withdrawn_pages(root, site, current_urls, unpublished):
    """現行の地域ページは再生成済み。旧ページに非掲載IDが残る場合だけ移す。"""
    root = Path(root)
    ids = {h["id"].casefold() for h in unpublished if h.get("id")}
    moved = {}
    for path in (root / "pet-hotel").glob("*/*/index.html"):
        url = "/" + path.parent.relative_to(root).as_posix() + "/"
        if site + url in current_urls:
            continue
        card_ids = {v.casefold() for v in CARD_ID.findall(path.read_text(encoding="utf-8"))}
        if not ids.intersection(card_ids):
            continue
        parent = "/" + path.parent.parent.relative_to(root).as_posix() + "/"
        moved[url] = parent if site + parent in current_urls else "/pet-hotel/"
    return moved
