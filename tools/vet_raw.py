#!/usr/bin/env python3
"""[B] 動物病院の網羅（Nori 2026-11-30「表示を一日10万」→ 12/15に3万）：獣医師会の会員病院の一覧のページを、生のHTMLのまま取る。
tools/crawl/vet_raw.json：{"search":[{"pref","q"}], "fetch":[{"pref","url","follow":正規表現,"max":数}]}
search は検索の上位10件の見出しとURLを書く。fetch はそのページと、同じサイトの中で follow に合うリンク（max まで）を out/raw/ に保存する。
何も送らない・サイトは書き換えない。病院を載せるかは人（AI）がHTMLを読んで決め、vet_clinics.json に出どころつきで入れる。
.github/workflows/vet-raw.yml から動かす（コンテナからは各サイトに届かないため）。"""
import hashlib, json, os, re, sys, time, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import west_search as ws
UA = ws.UA

def raw(url):
    u = urllib.parse.urlsplit(url)
    url = urllib.parse.urlunsplit((u.scheme, u.netloc.encode('idna').decode() if u.netloc else '', urllib.parse.quote(u.path, safe='/%:@!$&\'()*+,;=~-._'), urllib.parse.quote(u.query, safe='=&%+/:;,~-._'), ''))
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'ja'})
    with urllib.request.urlopen(req, timeout=25) as r:
        b = r.read(8_000_000); ct = r.headers.get('Content-Type', ''); fin = r.geturl()
    if 'pdf' in ct or b[:4] == b'%PDF' or 'csv' in ct or fin.lower().endswith('.csv') or 'spreadsheet' in ct or 'excel' in ct or b[:2] == b'PK':
        return fin, b
    m = re.search(r'charset=([\w-]+)', ct) or re.search(rb'charset=["\']?([\w-]+)', b[:3000])
    enc = (m.group(1).decode() if isinstance(m.group(1), bytes) else m.group(1)) if m else 'utf-8'
    try: t = b.decode(enc, 'replace')
    except LookupError: t = b.decode('utf-8', 'replace')
    return fin, t

def main(out):
    q = json.load(open('tools/crawl/vet_raw.json'))
    os.makedirs(out + '/raw', exist_ok=True)
    idx = {'search': [], 'pages': []}
    for it in q.get('search', []):
        r = dict(it)
        for name, fn in (('yahoo', ws.yahoo), ('ddg', ws.ddg)):
            try: got = fn(it['q'])
            except Exception as e: got = []; r.setdefault('err', []).append(f'{name} {e}'[:100])
            if got: r['results'] = got[:10]; break
            time.sleep(2.5)
        idx['search'].append(r); time.sleep(2.5)
    for it in q.get('fetch', []):
        todo, seen, n = [it['url']], set(), 0
        while todo and n <= it.get('max', 0):
            url = todo.pop(0)
            if url in seen: continue
            seen.add(url)
            try:
                fin, t = raw(url)
            except Exception as e:
                idx['pages'].append({'pref': it['pref'], 'url': url, 'err': str(e)[:120]}); continue
            h = hashlib.sha1(url.encode()).hexdigest()[:12]
            if isinstance(t, bytes):
                ext = 'pdf' if t[:4] == b'%PDF' else ('xlsx' if t[:2] == b'PK' else 'csv')
                open(f'{out}/raw/{h}.{ext}', 'wb').write(t); fn = f'raw/{h}.{ext}'; t = ''
            else:
                if it.get('noscript'): t = re.sub(r'(?is)<script[^>]*>.*?</script>', '', t)  # 施設のサイトの埋めこみの鍵を持ちこまない（push の秘密の検査で止まる）
                t = re.sub(r'\b(EAA[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|gh[pousr]_[A-Za-z0-9]{30,}|xox[abp]-[A-Za-z0-9-]{10,}|[sp]k\.eyJ[A-Za-z0-9._-]{20,}|eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{10,}|AC[0-9a-f]{32})', '[鍵]', t)
                open(f'{out}/raw/{h}.html', 'w').write(t); fn = f'raw/{h}.html'
            idx['pages'].append({'pref': it['pref'], 'url': url, 'final': fin, 'file': fn, 'len': len(t)})
            n += 1
            if it.get('follow'):
                bm = re.search(r'<base\s+href=["\']([^"\']+)', t)
                if bm: fin = urllib.parse.urljoin(fin, bm.group(1))
                host = urllib.parse.urlsplit(fin).netloc
                for href in re.findall(r'href=["\']([^"\'#]+)', t):
                    a = urllib.parse.urljoin(fin, href)
                    if urllib.parse.urlsplit(a).netloc == host and re.search(it['follow'], urllib.parse.unquote(a)) and a not in seen and a not in todo:
                        todo.append(a)
            time.sleep(1.0)
    json.dump(idx, open(out + '/index.json', 'w'), ensure_ascii=False, indent=1)
    print('search', len(idx['search']), 'pages', len(idx['pages']))

if __name__ == '__main__':
    main(sys.argv[1])
