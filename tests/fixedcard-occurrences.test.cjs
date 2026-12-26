const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const test = String.raw`
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json, sys, tempfile
sys.path.insert(0, 'tools')
import fixedcard_rows as f

cat, fid = 'pet-hotel', 'F1'
s1, s2, lazy, hero = 'pet-hotel/a/index.html', 'pet-hotel/b/index.html', 'find-data/pet-hotel/a.json', 'pet-hotel/index.html'
gray = '<em>未確認</em>'
def row(label, value):
    cls = 'paw uc' if value == gray else 'paw'
    return f'<li class="{cls}"><b>{label}</b><span>{value}</span></li>'
def card(a, b):
    return f'<div class="emg-item" data-cat="hotel" data-fid="{fid}"><div><ul class="pc-f">{row("A",a)}{row("B",b)}</ul></div></div>'
hero_card = f'<div class="emg-item hn" data-fid="{fid}"><div class="fc-body hn-b">teaser</div></div>'
inputs = {s1:card(gray, 'native B1'), s2:card('native A2', gray), lazy:card(gray, 'native BL'), hero:hero_card}
def proof(p, state):
    return [p, 1, state, sha256(inputs[p].encode()).hexdigest()]
def source():
    rows = [dict(category=cat,id=fid,label='A',value='reviewed A',appearances=[[s1,1],[lazy,1]],
                 occurrence_proof=[proof(s1,'bind'),proof(s2,'filled'),proof(lazy,'bind')]),
            dict(category=cat,id=fid,label='B',value='reviewed B',appearances=[[s2,1]],
                 occurrence_proof=[proof(s1,'filled'),proof(s2,'bind'),proof(lazy,'filled')])]
    return dict(version=3, evidence_bundle_sha256='a'*64, rows=rows, compact=[[cat,fid,hero,1]])

def put(root, path, value):
    p = root/path
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(value,encoding='utf-8')
def snapshot(root):
    return {str(p.relative_to(root)):p.read_bytes() for p in root.rglob('*') if p.is_file()}
def run(change=None, mutate_source=None, rejects=False, filtered=False, no_finder=False):
    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        doc = source()
        if mutate_source: mutate_source(doc)
        put(root,'tools/fixedcard_rows.json',json.dumps(doc,ensure_ascii=False))
        put(root,'ext-ids.json',json.dumps(dict(on=filtered,all=False,off=[],no=[],ids={})))
        for path,val in inputs.items():
            val = change(path,val) if change else val
            if path == lazy: val = json.dumps({'groups':[['p',[val]]]},ensure_ascii=False,separators=(',',':'))
            put(root,path,val)
        before = snapshot(root)
        if rejects:
            try: f.build(root)
            except ValueError:
                assert snapshot(root)==before, 'failed build changed a file'
            else: raise AssertionError('expected a fail-closed rejection')
            return
        assert f.build(root)==(2,0 if no_finder else 1)
        after = snapshot(root)
        assert after[hero]==before[hero] and after[lazy]==before[lazy]
        assert after[s1].decode() == inputs[s1].replace(row('A',gray),'<li class="paw"><b>A</b><span data-fcr="1">reviewed A</span></li>')
        assert after[s2].decode() == inputs[s2].replace(row('B',gray),'<li class="paw"><b>B</b><span data-fcr="1">reviewed B</span></li>')
        variant = lazy.replace('find-data/', 'find-data-v3/')
        if no_finder:
            assert variant not in after
        else:
            shard = json.loads(after[variant])['groups'][0][1][0]
            assert shard == inputs[lazy].replace(row('A',gray),'<li class="paw"><b>A</b><span data-fcr="1">reviewed A</span></li>')

# Real projection/mount and old-tab fallback are exercised by fixedcard-versioned.test.cjs.
f._mounts = lambda root, changes, shards: {}
run()
run(lambda p,v: card(gray,gray) if p==s2 else v,rejects=True) # filled sibling now gray
run(lambda p,v: card('now filled','native B1') if p==s1 else v,rejects=True) # bind no longer gray
run(lambda p,v:v.replace(row('A',gray),'<li class="paw"><b>A</b><span data-fcr="1">old overlay</span></li>') if p==s1 else v,rejects=True)
run(lambda p,v:v.replace(row('A',gray),row('A',gray)*2) if p==s1 else v,rejects=True)
run(lambda p,v:v.replace(row('A',gray),'') if p==s1 else v,rejects=True)
run(lambda p,v:v+v if p==s1 else v,rejects=True) # unlisted occurrence / ordinal drift
run(mutate_source=lambda d:d.update(compact=[]),rejects=True)
run(rejects=True,filtered=True) # finder no longer in anonymous visitor gate
run(mutate_source=lambda d:(d['rows'][0]['appearances'].pop(),d['rows'][0]['occurrence_proof'][-1].__setitem__(2,'held-gray')),rejects=True) # cannot claim visible row is held

def pin(doc, loc, markup, states=None):
    digest = sha256(markup.encode()).hexdigest()
    for r in doc['rows']:
        for proof in r['occurrence_proof']:
            if proof[0] == loc:
                proof[3] = digest
                if states is not None and r['label'] in states:
                    proof[2] = states[r['label']]
                    if proof[2] != 'bind' and [loc,1] in r['appearances']:
                        r['appearances'].remove([loc,1])

# A valid digest is not enough: neither an empty nor a malformed gray
# placeholder can be classified as an already-filled sibling.
for blank in ('', '&nbsp;', '<em class="missing">未確認</em>'):
    malformed=card(blank,gray)
    run(lambda p,v:malformed if p==s2 else v,
        lambda d:pin(d,s2,malformed),rejects=True)

run(mutate_source=lambda d:pin(d,lazy,inputs[lazy],{'A':'held-gray'}),filtered=True,no_finder=True)
ranked=inputs[lazy].replace(' data-fid=',' data-pc-unknown="1" data-fid=',1)
run(lambda p,v:ranked if p==lazy else v,
    lambda d:pin(d,lazy,ranked,{'A':'ranked-gray','B':'ranked-filled'}),no_finder=True)
run(lambda p,v:ranked if p==lazy else v,
    lambda d:pin(d,lazy,ranked),rejects=True) # never edit a ranked appearance even with matching digest
run(mutate_source=lambda d:d['rows'].append({k:v for k,v in d['rows'][0].items() if k!='occurrence_proof'}),rejects=True) # old key already registered
print('PASS per-occurrence binding, exact siblings, compact, drift and ownership guards')
`;
const r = spawnSync('python3',['-B','-c',test],{encoding:'utf8'});
assert.equal(r.status,0,r.error?.message || r.stderr || r.stdout);
process.stdout.write(r.stdout);
