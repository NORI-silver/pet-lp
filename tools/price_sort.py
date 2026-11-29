"""表示用の基本料金だけを並べ替えに使う。追加料金・割引条件は使わない。"""
import re

_MONEY = re.compile(r'(?<![\d,])([0-9][0-9,]*(?:\.[0-9]+)?)\s*(万)?円')
_CONDITIONAL = re.compile(r'場合|併用|会員|割引|クーポン|キャンペーン|お試し|初回限定|特典')
_EXTRA = re.compile(r'時間外|早朝加算|深夜加算|延長|交通費|出張費|送迎|キャンセル|登録料|入会金|割増|追加料金')
_UNKNOWN = re.compile(r'未確認|要問い合わせ|要見積|応相談|記載なし|お問い合わせ')


def amount(text, category=None):
    if not isinstance(text, str) or not text or _UNKNOWN.search(text) or _CONDITIONAL.search(text):
        return None
    text = re.sub(r'[（(][^）)]*[）)]', '', text)
    if re.search(r'入所金[・／/と、]\s*月額', text): return None
    if category == 'rojin' or ('月額' in text and category is None):
        month = re.search(r'月額|月々|1[ヶかカ]月|１[ヶかカ]月', text)
        if not month: return None
        text = text[month.end():]
    free_part = _EXTRA.split(text, maxsplit=1)[0]
    if re.fullmatch(r'\s*(?:基本料金|利用料|料金)?[：:\s]*無料\s*', free_part): return 0
    hit = _MONEY.search(text)
    if not hit or _EXTRA.search(text[:hit.start()]): return None
    if re.match(r'\s*(?:の\s*)?(?:追加|加算|増し|増額|引き|値引き)', text[hit.end():]): return None
    number = float(hit[1].replace(',', '')) * (10000 if hit[2] else 1)
    return int(number) if number.is_integer() and 0 <= number <= 1000000 else None


def base_yen(record, category=None):
    facts = [f for f in record.get('facts', []) if isinstance(f, dict) and re.match(r'^(?:料金|基本料金|宿泊料金)', f.get('k', ''))]
    # 条件付きの別プランから最低額を借りない。最初の通常料金の項目を使う。
    for fact in facts:
        if 'yen' in fact and fact['yen'] is None: return None
        text = fact.get('v', '')
        if isinstance(text, str) and _CONDITIONAL.search(text): continue
        return amount(text, category)
    return amount(record.get('fee', ''), category) if not facts else None
