import json,csv,sys,os
tsv=sys.argv[1]; root=sys.argv[2]
rows=list(csv.DictReader(open(tsv,encoding='utf-8'),delimiter='\t'))
rem=sorted({r['remove_file'] for r in rows}); keep={r['duplicate_of_keep_file'] for r in rows}
print('rows',len(rows),'unique remove files',len(rem))
p=os.path.join(root,'tools/photos.json'); raw=open(p,encoding='utf-8').read()
d=json.loads(raw)
hit={f:[] for f in rem}
for it in d['items']:
    ph=it.get('photos') or []
    idx=[i for i,x in enumerate(ph) if x in hit]
    if not idx: continue
    for i in idx: hit[ph[i]].append((it['cat'],it['id']))
    for key in ('ratio','source_photos'):
        a=it.get(key)
        if a is not None and len(a)!=len(ph): print('LEN MISMATCH',it['id'],key,len(a),len(ph))
    n=len(ph)
    for key in ('photos','ratio','source_photos'):
        a=it.get(key)
        if a is not None and len(a)==n: it[key]=[x for i,x in enumerate(a) if i not in idx]
for f,v in hit.items():
    if not v: print('NOT IN photos.json',f)
    elif len(v)>1: print('MULTI',f,v)
# keep files must remain
allp={x for it in d['items'] for x in (it.get('photos') or [])}
for k in keep:
    if k not in allp: print('KEEP MISSING',k)
for f in rem:
    if f in allp: print('STILL REFERENCED',f)
# detect indent style
ind=1 if raw.startswith('{\n "') else 2
open(p,'w',encoding='utf-8').write(json.dumps(d,ensure_ascii=False,indent=ind)+('\n' if raw.endswith('\n') else ''))
for f in rem:
    fp=os.path.join(root,f.lstrip('/'))
    print('file',f,os.path.exists(fp))
