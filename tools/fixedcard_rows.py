"""Apply reviewed display values to exact, still-gray card appearances.

This last render stage does not feed facts, search classification, ranking,
comparison tables, SEO projections, route discovery, or the inquiry system.
The SHA-256 is an admission reference, not proof: verify the separately held
receipt map against the public projection before review. When a canonical
fact replaces an override, remove that override in the same change. Partial
proofs pin complete native card bytes. If a legitimate card change invalidates
a pin, rebind it from the newly verified native/live occurrences; never refresh
an old proof digest without checking the rendered target and its controls.
"""
from collections import Counter
from html import escape, unescape
from pathlib import Path
from hashlib import sha256
import json
import re
import fixedcard_clients as clients_v3

CATEGORIES = {'pet-hotel', 'dog-trainer', 'trimming', 'pet-sitter', 'rojin-home'}
_FILTERED_CATS = {'hotel', 'trainer', 'trim', 'sitter', 'rojin'}
_FACILITY_SCRIPT = re.compile(r'<script src="/facility(?:-fixed-v3)?\.js" defer></script>')
_CARD_CAT = re.compile(r' data-cat="([^"]+)"')
_CARD = re.compile(r'<div class="(emg-item[^"\n]*)"[^>]*>')
_FID = re.compile(r' data-fid="([^"]+)"')
_DIV = re.compile(r'<(/?)div\b[^>]*>', re.I)
_FIELDS = re.compile(r'<ul class="pc-f">(.*?)</ul>', re.S)
_ROW = re.compile(r'<li class="([a-z]+)( uc)?"><b>([^<]*)</b><span(?: data-fcr="1")?>(.*?)</span></li>', re.S)
_GREY = '<em>未確認</em>'


def _end(text, match):
    depth = 1
    for m in _DIV.finditer(text, match.end()):
        if m[0].endswith('/>'):
            continue
        if not m[1] and _CARD.match(text, m.start()):
            raise ValueError('nested or unclosed fixed card')
        depth += -1 if m[1] else 1
        if not depth:
            return m.end()
    raise ValueError('unclosed fixed card')


def load(path):
    if not path.is_file():
        return {}, set(), set(), {}
    data = {}
    expected = set()
    proofs = {}
    doc = json.loads(path.read_text(encoding='utf-8'))
    if set(doc) != {'version', 'evidence_bundle_sha256', 'rows', 'compact'} or doc['version'] != 3 or not re.fullmatch(r'[0-9a-f]{64}', doc['evidence_bundle_sha256']):
        raise ValueError('invalid fixed-row source version, schema, or evidence reference')
    def location(c, v):
        p, n = v
        html = p.startswith(c + '/') and p.endswith('/index.html') or p == c + '/index.html'
        finder = p.startswith('find-data/' + c + '/') and p.endswith('.json')
        if not (html or finder) or not re.fullmatch(r'[a-z0-9./-]+', p) or '..' in p.split('/') or type(n) is not int or not 1 <= n <= 100:
            raise ValueError('invalid fixed-row appearance')
        return p, n
    for r in doc['rows']:
        record = {'category', 'id', 'label', 'value', 'appearances'}
        if set(r) not in (record, record | {'occurrence_proof'}):
            raise ValueError('invalid fixed-row record')
        c, i, label, value = (r[k] for k in ('category', 'id', 'label', 'value'))
        if c not in CATEGORIES or not re.fullmatch(r'[A-Za-z0-9-]{2,24}', i) or not 1 <= len(label) <= 24:
            raise ValueError('invalid fixed-row key')
        if not value.strip() or len(value) > 550 or re.search(r'[\x00-\x1f\x7f]|未確認|事業者に問い合わせ', value):
            raise ValueError(f'invalid fixed-row display text: {c} {i} {label}')
        rows = data.setdefault((c, i), {})
        if label in rows or not r['appearances']:
            raise ValueError(f'duplicate or unbound fixed-row key: {c} {i} {label}')
        rows[label] = value
        row_expected = set()
        for v in r['appearances']:
            occurrence = (c, i, label, *location(c, v))
            if occurrence in expected:
                raise ValueError(f'duplicate fixed-row appearance: {occurrence}')
            expected.add(occurrence)
            row_expected.add(occurrence)
        # Legacy records keep uniform fail-closed behavior. A partial record accounts
        # for every full card, pinning pre-overlay bytes at the path/ordinal.
        if 'occurrence_proof' in r:
            bound = set()
            for p, n, state, digest in r['occurrence_proof']:
                k = (c, i, label, *location(c, (p, n)))
                if (k in proofs or state not in {'bind', 'filled', 'held-gray', 'ranked-gray', 'ranked-filled'}
                        or not re.fullmatch(r'[0-9a-f]{64}', digest)):
                    raise ValueError(f'invalid fixed-row occurrence proof: {k}')
                proofs[k] = (state, digest)
                if state == 'bind':
                    bound.add(k)
            if bound != row_expected:
                raise ValueError(f'fixed-row proof does not match bind list: {(c, i, label)}')
    compact = set()
    for c, i, p, n in doc['compact']:
        v = (c, i, *location(c, (p, n)))
        if v in compact or (c, i) not in data or (c, p) != ('pet-hotel', 'pet-hotel/index.html'):
            raise ValueError(f'invalid compact exclusion: {v}')
        compact.add(v)
    return data, expected, compact, proofs


def _load_dry(root):
    """Suppression is display-only, independent of the verified-fill ledger."""
    path = root / 'tools' / 'fixedcard_dry.json'
    by_id, pins = {}, {}
    if not path.exists():
        return by_id, pins
    doc = json.loads(path.read_text(encoding='utf-8'))
    if set(doc) != {'version', 'review_sha256', 'rows'} or doc['version'] != 1 or not re.fullmatch(r'[0-9a-f]{64}', doc['review_sha256']):
        raise ValueError('invalid dry suppression ledger schema')
    for row in doc['rows']:
        if set(row) != {'category', 'id', 'label', 'appearances'} or row['category'] not in CATEGORIES:
            raise ValueError('unsupported dry suppression row')
        c, i, label = (row[k] for k in ('category', 'id', 'label'))
        if not re.fullmatch(r'[A-Za-z0-9-]{2,24}', i) or not 1 <= len(label) <= 24 or re.search(r'[\x00-\x1f\x7f<>|]',label) or not row['appearances']:
            raise ValueError('invalid dry suppression key')
        labels = by_id.setdefault((c,i),set())
        if label in labels:
            raise ValueError('duplicate dry suppression key')
        labels.add(label)
        for p,n,ranked,digest in row['appearances']:
            if not re.fullmatch(rf'{c}(?:/[a-z0-9][a-z0-9-]*)*/index\.html|find-data/{c}/[a-z0-9][a-z0-9-]*\.json',p) or type(n) is not int or not 1 <= n <= 100 or type(ranked) is not bool or not re.fullmatch(r'[0-9a-f]{64}',digest):
                raise ValueError('invalid dry suppression occurrence')
            k = (c,i,label,p,n)
            if k in pins:
                raise ValueError('duplicate dry suppression occurrence')
            pins[k] = (ranked,digest)
    return by_id, pins


def _load_dry_legacy(root, dry_pins):
    """Authorize distinct output bytes for only the two existing fallback files."""
    path = root / 'tools' / 'fixedcard_dry_legacy.json'
    if not path.exists():
        if any(k[0] == 'pet-sitter' and k[3].startswith('find-data/') for k in dry_pins):
            raise ValueError('sitter dry Finder rows require their paired legacy ledger')
        return {}
    def unique(pairs):
        doc = dict(pairs)
        if len(doc) != len(pairs):
            raise ValueError('duplicate legacy dry ledger key')
        return doc
    doc = json.loads(path.read_text(encoding='utf-8'), object_pairs_hook=unique)
    scope = {'find-data/pet-sitter/chiba.json': 2, 'find-data/pet-sitter/tokyo.json': 4}
    normal = root / 'tools' / 'fixedcard_dry.json'
    if (not isinstance(doc, dict) or set(doc) != {'version', 'normal_ledger_sha256', 'assets'}
            or type(doc['version']) is not int or doc['version'] != 1 or not normal.is_file()
            or doc['normal_ledger_sha256'] != sha256(normal.read_bytes()).hexdigest()
            or not isinstance(doc['assets'], dict) or set(doc['assets']) != set(scope)):
        raise ValueError('invalid legacy dry ledger schema or normal-ledger binding')
    if Counter(k[3] for k in dry_pins if k[3].startswith('find-data/')) != scope:
        raise ValueError('legacy dry occurrence inventory drift')
    for loc, digests in doc['assets'].items():
        if (not isinstance(digests, dict) or set(digests) != {'native_sha256', 'projection_sha256'}
                or any(not isinstance(d, str) or not re.fullmatch(r'[0-9a-f]{64}', d) for d in digests.values())
                or digests['native_sha256'] == digests['projection_sha256']):
            raise ValueError(f'invalid legacy dry output pins: {loc}')
    return doc['assets']


def _dry_legacy_projection(text, category, location, pins, digests, gate):
    """Project only the pinned dry removals, from immutable canonical Finder bytes."""
    def encode(doc):
        return json.dumps(doc, ensure_ascii=False, separators=(',', ':'))
    if gate is None or sha256(text.encode()).hexdigest() != digests['native_sha256']:
        raise ValueError(f'legacy dry native shard drift: {location}')
    doc = json.loads(text)
    if encode(doc) != text:
        raise ValueError(f'noncanonical legacy dry shard: {location}')
    pins = {k: v for k, v in pins.items() if k[3] == location}
    labels = {}
    for cat, fid, label, _, _ in pins:
        labels.setdefault((cat, fid), set()).add(label)
    seen, ctr = set(), Counter()
    for group in doc['groups']:
        group[1] = [page(card, category, location, {}, set(), set(), ctr, set(), set(),
                         visibility=gate, dry_by_id=labels, dry_pins=pins, dry_seen=seen)
                    for card in group[1]]
    result = encode(doc)
    if seen != pins.keys() or sha256(result.encode()).hexdigest() != digests['projection_sha256']:
        raise ValueError(f'legacy dry output drift: {location}')
    return result


def _visibility(root):
    # Mirror the anonymous visitor send gate only to validate proof states.
    # This does not filter cards, change eligibility or call the inquiry system.
    ext = json.loads((root / 'ext-ids.json').read_text(encoding='utf-8'))
    blocked = set(ext['off']) | set(ext['no'])
    allowed = {k: set(v) for k, v in ext['ids'].items()}
    def visible(opening, fid):
        cat = _CARD_CAT.search(opening)
        return (not ext['on'] or not cat or cat[1] not in _FILTERED_CATS
                or ' data-partner="1"' in opening
                or (fid not in blocked and (ext['all'] or fid in allowed.get(cat[1], ()))))
    return visible


def page(text, category, path, data, expected, compact, counters, seen, skipped,
         proofs=None, proved=None, visibility=None, dry_by_id=None, dry_pins=None, dry_seen=None):
    dry_by_id = {} if dry_by_id is None else dry_by_id
    dry_pins = {} if dry_pins is None else dry_pins
    proofs = {} if proofs is None else proofs
    out, pos = [], 0
    for match in _CARD.finditer(text):
        if match.start() < pos:
            continue
        fid = _FID.search(match[0])
        i = unescape(fid[1]) if fid else None
        labels = data.get((category, i), {})
        dry_labels = dry_by_id.get((category, i), set())
        if not labels and not dry_labels:
            continue
        counters[i] += 1
        n = counters[i]
        loc = category, i, path, n
        end = _end(text, match)
        card = text[match.end():end]
        fields = list(_FIELDS.finditer(card))
        if not fields:
            if not labels:
                continue
            if loc not in compact or 'hn' not in match[1].split() or 'class="fc-body hn-b"' not in card:
                raise ValueError(f'unlisted compact or fixed rows absent: {loc}')
            skipped.add(loc)
            continue
        if len(fields) != 1 or loc in compact:
            raise ValueError(f'ambiguous fields or ranking tier: {loc}')
        field = fields[0]
        actual = set()
        ranked = ' data-pc-unknown="1"' in match[0]
        digest = None
        def replace(row):
            nonlocal digest
            label = unescape(row[3])
            k = category, i, label, path, n
            if label in dry_labels:
                # Suppression applies only to an exact gray occurrence. Non-gray or
                # hidden siblings remain intact. The full build sees legacy Finder
                # source data, then emits the same versioned mount as fixed fills.
                gray_dry = bool(row[2]) and row[4] == _GREY and ' data-fcr="1"' not in row[0]
                dry_pin = dry_pins.get(k)
                vis = visibility is None or visibility(match[0], i)
                if dry_pin is None:
                    if gray_dry and vis:
                        raise ValueError(f'unlisted visible dry gray row: {k}')
                else:
                    if digest is None:
                        digest = sha256(text[match.start():end].encode()).hexdigest()
                    if not gray_dry or not vis or dry_pin != (ranked,digest) or k in dry_seen or label in labels:
                        raise ValueError(f'dry suppression occurrence drift: {k}')
                    dry_seen.add(k)
                    return ''
            if label not in labels:
                return row[0]
            if label in actual:
                raise ValueError(f'duplicate fixed row label: {k}')
            actual.add(label)
            owns = ' data-fcr="1"' in row[0]
            gray = not owns and bool(row[2]) and row[4] == _GREY
            canonical_text = unescape(row[4]).strip()
            filled = (not owns and not row[2] and '<' not in row[4]
                      and bool(canonical_text) and '未確認' not in canonical_text)
            if k in proofs:
                state, pinned = proofs[k]
                if digest is None:
                    digest = sha256(text[match.start():end].encode()).hexdigest()
                visible = visibility is None or visibility(match[0], i)
                state_ok = ((state == 'bind' and gray and not ranked and visible)
                            or (state == 'held-gray' and gray and not ranked and not visible)
                            or (state == 'filled' and filled and not ranked)
                            or (state == 'ranked-gray' and gray and ranked)
                            or (state == 'ranked-filled' and filled and ranked))
                if not state_ok or digest != pinned or (state == 'bind') != (k in expected):
                    raise ValueError(f'fixed-row occurrence proof drift: {k} ({state})')
                proved.add(k)
                if state != 'bind':
                    return row[0]
            elif ranked or k not in expected or not gray:
                raise ValueError(f'unlisted, ranked or no longer gray fixed row: {k}')
            seen.add(k)
            return f'<li class="{row[1]}"><b>{row[3]}</b><span data-fcr="1">{escape(labels[label])}</span></li>'
        value = _ROW.sub(replace, field[1]); missing = labels.keys() - actual
        if missing:
            raise ValueError(f'missing fixed-row targets: {loc} {sorted(missing)}')
        out.extend((text[pos:match.end()], card[:field.start(1)], value, card[field.end(1):]))
        pos = end
    out.append(text[pos:])
    return ''.join(out)


def _known_variant_paths(root):
    path = root / clients_v3.LAZY.strip('/')
    if path.is_symlink():
        raise ValueError('fixed-card shard namespace is a symlink')
    result = set()
    for p in path.rglob('*'):
        if p.is_dir() and not p.is_symlink() and p.parent == path and p.name in CATEGORIES:
            continue
        if (p.is_symlink() or not p.is_file() or p.parent.parent != path or p.parent.name not in CATEGORIES
                or not re.fullmatch(r'[a-z0-9-]+\.json', p.name)):
            raise ValueError(f'unmanaged path in reserved fixed-card shard namespace: {p}')
        result.add(p)
    return result


def _mounts(root, changes, shards):
    assets, prefectures = clients_v3.make(root)
    for cat, paths in shards.items():
        p = root / cat / 'index.html'
        body = changes.get(p) or p.read_text(encoding='utf-8')
        if body.count('id="ffPref"') != 1 or body.count(f'data-ff="{cat}"') != 1:
            raise ValueError(f'fixed-card national finder mount drift: {cat}')
        for shard in paths:
            pref = prefectures[shard.stem]
            opening = f'<section class="emg-pref" data-pref="{pref}"'
            if body.count(opening) != 1:
                raise ValueError(f'fixed-card prefecture mount drift: {cat}/{pref}')
            i = body.index(opening)
            end = body.find('</section>', i)
            if end < i or '<section' in body[i + len(opening):end]:
                raise ValueError(f'malformed fixed-card prefecture section: {cat}/{pref}')
            if 'class="fr-more"' not in body[i:end]:
                raise ValueError(f'fixed-card shard lacks an active lazy mount: {cat}/{pref}')
            url = f'{clients_v3.LAZY}{cat}/{shard.name}'
            body = body[:i]+body[i:].replace(opening, opening+f' data-fcr-lazy="{url}"', 1)
        if body != (changes.get(p) or p.read_text(encoding='utf-8')):
            changes[p] = body
    for p, text in list(changes.items()):
        if p.suffix != '.html':
            continue
        refs = [('/find.js', clients_v3.FIND), ('/facility.js', clients_v3.FACILITY)]
        for old, new in refs:
            a = f'<script src="{old}" defer></script>'
            present = text.count(a)
            if present != text.count(f'src="{old}"') or present > 1:
                raise ValueError(f'fixed-card client tag drift: {p} {old}')
            if present:
                text = text.replace(a, f'<script src="{new}" defer></script>', 1)
        if ('data-fcr-lazy=' in text or re.search(r'<[^<>]+\bdata-ff=', text)) and f'src="{clients_v3.FIND}"' not in text:
            raise ValueError(f'finder-enabled fixed-card page lacks versioned finder: {p}')
        if 'data-fac-chips' in text and f'src="{clients_v3.FACILITY}"' not in text:
            raise ValueError(f'legacy-filter fixed-card page lacks versioned facility client: {p}')
        changes[p] = text
    return {root / p.lstrip('/'): text for p, text in assets.items()}


def build(root):
    root = Path(root)
    data, expected, compact, proofs = load(root / 'tools' / 'fixedcard_rows.json')
    dry_by_id, dry_pins = _load_dry(root)
    legacy_pins = _load_dry_legacy(root, dry_pins)
    legacy_changes = {}
    dry_seen = set()
    if any(labels & data.get(key, {}).keys() for key, labels in dry_by_id.items()):
        raise ValueError('dry suppression overlaps verified fixed fill')
    old_variants = _known_variant_paths(root)
    prior_clients = [(root / p.lstrip('/')).is_file() for p in (clients_v3.FIND, clients_v3.FACILITY)]
    if prior_clients[0] != prior_clients[1] or (old_variants and not all(prior_clients)):
        raise ValueError('incomplete previously deployed fixed-card versioned asset set')
    if not data and not dry_pins and not old_variants and not any(prior_clients):
        return 0, 0
    changes, seen, skipped, proved, shards = {}, set(), set(), set(), {}
    counts = Counter()
    visibility = _visibility(root) if proofs or dry_pins else None
    def encode(doc):
        return json.dumps(doc, ensure_ascii=False, separators=(',', ':'))
    for cat in sorted({k[0] for k in data} | {k[0] for k in dry_by_id}):
        for kind, paths in (('static', sorted((root / cat).rglob('index.html'))), ('finder', sorted((root / 'find-data' / cat).glob('*.json')))):
            for path in paths:
                text = path.read_text(encoding='utf-8')
                location = path.relative_to(root).as_posix()
                ctr = Counter()
                gate = visibility if kind == 'finder' or _FACILITY_SCRIPT.search(text) else None
                def convert(markup):
                    return page(markup, cat, location, data, expected, compact, ctr, seen, skipped, proofs, proved, gate, dry_by_id, dry_pins, dry_seen)
                if kind == 'static':
                    result = convert(text)
                else:
                    doc = json.loads(text)
                    if encode(doc) != text:
                        raise ValueError(f'noncanonical finder source encoding: {location}')
                    for group in doc['groups']:
                        group[1] = [convert(h) for h in group[1]]
                    result = encode(doc)
                    if location in legacy_pins:
                        if path.is_symlink():
                            raise ValueError(f'legacy dry shard is a symlink: {location}')
                        legacy_changes[path] = _dry_legacy_projection(
                            text, cat, location, dry_pins, legacy_pins[location], gate)
                if result != text:
                    counts[kind] += 1
                    if kind == 'static':
                        changes[path] = result
                    else:
                        variant = root / clients_v3.LAZY.strip('/') / cat / path.name
                        changes[variant] = result
                        shards.setdefault(cat, []).append(variant)
    if expected != seen or compact != skipped or proofs.keys() != proved:
        raise ValueError(f'fixed-row inventory drift: {sorted(expected - seen)} {sorted(compact - skipped)} '
                         f'{sorted(proofs.keys() - proved)}')
    if dry_pins.keys() != dry_seen:
        raise ValueError(f'dry suppression inventory drift: {sorted(dry_pins.keys() - dry_seen)}')
    changes.update(_mounts(root, changes, shards))
    if {p.relative_to(root).as_posix() for p in legacy_changes} != legacy_pins.keys() or legacy_changes.keys() & changes.keys():
        raise ValueError('legacy dry output inventory drift or collision')
    changes.update(legacy_changes)
    for p, text in changes.items():
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding='utf-8')
    for p in old_variants - changes.keys():
        p.unlink()
    return counts['static'], counts['finder']
