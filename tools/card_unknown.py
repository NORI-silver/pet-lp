"""Put cards with no confirmed fixed row last without changing geography or membership."""
import os
import re
from faccard import _end

CATS = ('rojin-home', 'pet-hotel', 'pet-sitter', 'dog-trainer', 'trimming')
_CARD = re.compile(r'<div class="emg-item[^"\n]*"[^>]*>')
_FIELDS = re.compile(r'<ul class="pc-f">(.*?)</ul>', re.S)
_ROW = re.compile(r'<li\b([^>]*)>(.*?)</li>', re.S)
_MARK = ' data-pc-unknown="1"'


def all_unknown(card):
    fields = _FIELDS.search(card)
    if not fields:
        return False
    rows = _ROW.findall(fields[1])
    return bool(rows) and all('<em>未確認</em>' in value for _, value in rows)


def page(text):
    if 'class="pc-f"' not in text:
        return text
    out, run, pos = [], [], 0

    def flush():
        # Python's sort is stable. A heading, link, or other markup breaks a run.
        out.extend(prefix + card for prefix, card, _ in sorted(run, key=lambda item: item[2]))
        run.clear()

    for m in _CARD.finditer(text):
        if m.start() < pos:
            continue
        end = _end(text, m.start(), 'div')
        if end <= m.end():
            continue
        gap = text[pos:m.start()]
        if gap.strip() or not run:
            flush()
            out.append(gap)
            gap = ''
        card = text[m.start():end]
        unknown = all_unknown(card)
        tag = m[0].removesuffix('>').replace(_MARK, '')
        run.append((gap, tag + (_MARK if unknown else '') + '>' + card[len(m[0]):], unknown))
        pos = end
    flush()
    out.append(text[pos:])
    return ''.join(out)


def build(root):
    changed = 0
    for cat in CATS:
        for dp, _, names in os.walk(os.path.join(root, cat)):
            if 'index.html' not in names:
                continue
            p = os.path.join(dp, 'index.html')
            with open(p, encoding='utf-8') as inp:
                text = inp.read()
            result = page(text)
            if result != text:
                with open(p, 'w', encoding='utf-8') as out:
                    out.write(result)
                changed += 1
    return changed
