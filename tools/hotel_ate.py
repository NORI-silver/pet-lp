#!/usr/bin/env python3
"""[C] ホテルの公式サイトを深く読み、公開されている問い合わせ先と受け入れの条件・料金の文を集める（Nori 2026-12-23「はい」50件の試し）。
読むだけで何も送らない。連絡先を公開しないため、結果は公開鍵で暗号化してから出す（開けるのは鍵を持つ側だけ）。robots.txt で断られたページは読まない。
使い方：python3 tools/hotel_ate.py tools/crawl/hotel_ate/queue.json out.json"""
import concurrent.futures as cf, html, json, re, sys, time, urllib.parse as up, urllib.request, urllib.robotparser as rp

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
MAIL = re.compile(r'[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}')
BAD = re.compile(r'\.(png|jpe?g|gif|webp|svg|css|js)$|example|sentry|wixpress|@2x|domain\.|xxx|sample|^no-?reply', re.I)
PRI = [(r'お問い?合わ?せ|問合せ|contact|inquiry|toiawase|form|メール', 0), (r'特定商取引|特商法|tokusho|law|legal', 1), (r'ホテル|hotel|お預かり|宿泊|stay', 1),
       (r'会社概要|運営|company|about|profile|概要', 2), (r'料金|price|menu|fee|メニュー', 2), (r'プライバシー|privacy|policy|個人情報', 3), (r'よくある|faq|質問|店舗|shop|access|アクセス|案内|guide|利用規約|予約|reserve', 3)]
FORMHOST = re.compile(r'docs\.google\.com/forms|forms\.gle|form\.run|formzu|form-mailer|tayori\.com|formmailer|ssl\.form|hsforms|jotform|typeform|f\.msgs\.jp|secure\.shop-pro|mailform', re.I)
KEY = re.compile(r'円|泊|料金|老犬|シニア|高齢|介護|薬|投薬|持病|病気|夜間|夜中|24時間|常駐|無人|スタッフ|ワクチン|狂犬病|大型犬|中型犬|小型犬|猫|未去勢|ヒート|発情|噛|吠|個室|ケージ|散歩|送迎|キャンセル|年末年始|満室|満員|休止|休業|停止|終了|営業の?(お電話|メール|目的)|セールス|お断り|ご遠慮|メール')


def get(u):
    s = up.urlsplit(u)
    u = up.urlunsplit((s.scheme, s.netloc.encode('idna').decode(), up.quote(s.path, safe="/%:@!$&'()*+,;=~"), up.quote(s.query, safe='=&%:/?+,;~'), ''))
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA, 'Accept-Language': 'ja'}), timeout=25) as r:
        if 'html' not in r.headers.get('Content-Type', 'html'): return '', r.geturl()
        raw = r.read(3_000_000)
        m = re.search(rb'charset=["\']?([\w-]+)', raw[:3000])
        cs = r.headers.get_content_charset() or (m.group(1).decode() if m else 'utf-8')
        try: return raw.decode(cs, 'replace'), r.geturl()
        except LookupError: return raw.decode('utf-8', 'replace'), r.geturl()


def cfm(h):  # Cloudflare の隠し書き
    try: k = int(h[:2], 16); return ''.join(chr(int(h[i:i + 2], 16) ^ k) for i in range(2, len(h), 2))
    except ValueError: return ''


def mails(t):
    out = {}
    def add(m, how):
        m = up.unquote(m).strip().strip('.').lower()
        if MAIL.fullmatch(m) and not BAD.search(m): out.setdefault(m, how)
    for h in re.findall(r'data-cfemail="([0-9a-f]+)"|/cdn-cgi/l/email-protection#([0-9a-f]+)', t): add(cfm(h[0] or h[1]), '隠し書き')
    x = html.unescape(t).replace('＠', '@')
    for m in re.findall(r'mailto:([^"\'?>\s]+)', x): add(m, 'mailto')
    v = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', x)
    v = re.sub(r'<[^>]+>', '', v)
    for m in MAIL.findall(v): add(m, '本文')
    v2 = re.sub(r'\s*(?:\(at\)|\[at\]|（at）|（アット）|\(アット\)|【at】|\[アット\]|★|☆|●|■|◎|\(a\)|\s@\s|_at_|@\s|\s@)\s*', '@', v, flags=re.I)
    for m in MAIL.findall(v2): add(m, '記号の置きかえ')
    s = ' '.join(re.findall(r'(?is)<script[^>]*>(.*?)</script>', x))
    j = re.sub(r'["\']\s*\+\s*["\']', '', s)
    for m in re.findall(r'mailto:([\w.+%-]+@[\w.-]+)', j): add(m, 'スクリプト')
    return out


def one(it):
    r = dict(it, mails=[], forms=[], lines=[], pages=[], blocked=0, sns=False, err='')
    t = b = None
    for u in (it['url'], it['url'].replace('https://', 'http://', 1)):
        try: t, b = get(u); break
        except Exception as e: r['err'] = str(e)[:100]
    if t is None: return r
    r['err'] = ''; s = up.urlsplit(b); host = s.netloc; root = f'{s.scheme}://{host}/'
    bot = rp.RobotFileParser()
    try: bot.parse(get2(root + 'robots.txt').splitlines())
    except Exception: bot.parse([])
    todo = {b: 0, root: 0}; done = set(); first = {b: t}
    while todo and len(done) < 22:
        u = min(todo, key=lambda k: todo[k]); todo.pop(u)
        if u in done: continue
        done.add(u)
        if not bot.can_fetch('*', u): r['blocked'] += 1; continue
        try: p, pb = (first[u], u) if u in first else get(u)
        except Exception: continue
        time.sleep(0.6)
        r['pages'].append(u)
        for m, how in mails(p).items():
            if not any(z['m'] == m for z in r['mails']): r['mails'].append({'m': m, 'how': how, 'src': u})
        for href, lab in re.findall(r'(?is)<a[^>]+href=["\']([^"\'#]+)["\'][^>]*>(.*?)</a>', p):
            try: v = up.urljoin(pb, html.unescape(href)).split('#')[0]; q = up.urlsplit(v)
            except ValueError: continue
            if FORMHOST.search(v) and v not in r['forms']: r['forms'].append(v)
            if q.netloc != host or re.search(r'\.(jpe?g|png|pdf|gif|zip|webp|mp4)$', q.path, re.I) or v in done: continue
            w = re.sub(r'<[^>]+>', '', lab) + ' ' + up.unquote(q.path)
            for pat, n in PRI:
                if re.search(pat, w, re.I): todo[v] = min(n, todo.get(v, 9)); break
        if re.search(r'(?is)<form\b', p) and re.search(r'(?is)<textarea', p) and not re.search(r'(?is)comment', u) and u not in r['forms']: r['forms'].append(u)
        for m in re.findall(r'(?is)<iframe[^>]+src=["\']([^"\']+)["\']', p):
            if FORMHOST.search(m): r['forms'].append(up.urljoin(pb, html.unescape(m)))
        r['sns'] = r['sns'] or bool(re.search(r'lin\.ee|line\.me|instagram\.com', p))
        x = re.sub(r'(?is)<(script|style|noscript|svg)[^>]*>.*?</\1>', ' ', p)
        x = re.sub(r'(?i)<br\s*/?>|</(p|div|li|tr|h\d|dt|dd|section)>', '\n', x)
        for l in html.unescape(re.sub(r'<[^>]+>', ' ', x)).split('\n'):
            l = re.sub(r'\s+', ' ', l).strip()
            if 3 < len(l) < 400 and KEY.search(l) and all(l != z[1] for z in r['lines']) and len(r['lines']) < 260: r['lines'].append([u, l])
    return r


def get2(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA}), timeout=15) as r: return r.read(200000).decode('utf-8', 'replace')


if __name__ == '__main__':
    Q = json.load(open(sys.argv[1], encoding='utf-8'))
    with cf.ThreadPoolExecutor(12) as ex: out = list(ex.map(one, Q))
    json.dump(out, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False)
    print('読んだ店', len(out), 'メールあり', sum(bool(x['mails']) for x in out), 'フォームあり', sum(bool(x['forms']) for x in out), '開けない', sum(bool(x['err']) for x in out))
