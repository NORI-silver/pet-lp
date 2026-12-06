import json,sys
cert=json.load(open(sys.argv[1],encoding='utf-8'))
p='tools/trainers.json'
d=json.load(open(p,encoding='utf-8'))
by={r['id']:r for r in d['trainers']}
n=0
for i,t in cert.items():
    r=by.get(i)
    if not r: print('CERT MISSING ROW',i); continue
    old=r.get('cert') or ''
    if old and old!='動物取扱業（訓練）の登録あり': print('CERT KEEP EXISTING',i,old); continue
    r['cert']=t; n+=1; print('CERT SET',i,r['name'],'|',old or '(empty)','->',t)
json.dump(d,open(p,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
print('CERT_SET_TOTAL',n,'of',len(cert))
