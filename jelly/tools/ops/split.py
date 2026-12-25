# split.py <jelly 夾> <同時幾個> [i|e|ie] [節號…]
# 把 test_islands.js（i）／test_edge.js（e）照節拆成一節一個程序、排隊跑，最後加總 → 檢查和整支跑一樣多，只是不排成一長條（4 核約 25 分鐘）。
#   例：python3 jelly/tools/ops/split.py <scratch 裡的 jelly 副本> 4            全部
#       python3 jelly/tools/ops/split.py <副本> 3 e 1 29 36                    只跑 edge 的第 1、29、36 節
# 記錄在 <jelly 夾>/sp/（.gitignore 已列）：每一節一個 log；最後一行印總數，RED＝紅的節。請對副本跑，不要對 repo 裡的那一份跑（跑到一半改檔會混在一起）。
# islands 第 10 節（效能）不在這裡：要機器空的時候單獨跑。
import sys,re,subprocess,os,time,json
from concurrent.futures import ThreadPoolExecutor
d,n,which=os.path.abspath(sys.argv[1]),int(sys.argv[2]),(sys.argv[3] if len(sys.argv)>3 else 'ie');pick=set(sys.argv[4:]);T=d+'/sp/times.json'
times={'i41':230,'i2':210,'e1':145,'i23':144,'e27':120,'e32':90,'i24':89,'i1':86,'i21':73}   # 久的先跑（秒，0.22.0 量的）；跑過就用自己量的
if os.path.exists(T):times.update(json.load(open(T)))
jobs=[];LIMIT=2700   # 一節最多幾秒：第 41 節單獨約 4 分鐘，三份整套同時跑時 21～25 分鐘以上（12-25 在 1500 秒被切掉過，遊戲沒事）
def only(k,out,secs):   # 只留某幾節：檔案開頭、共用小工具、結尾照舊
    s=open(f"{d}/tools/test_{'islands' if k=='i' else 'edge'}.js",encoding='utf8').read()
    m=[(x.start(),x.group(1)) for x in re.finditer(r'^  // (\d+[a-z]?)\) ',s,re.M)];end=s.index('  await b.close();\n  console.log(`\\n${pass} passed')
    body=''.join(s[a:(m[i+1][0] if i+1<len(m) else end)] for i,(a,n) in enumerate(m) if n in secs)
    open(f'{d}/tools/{out}','w',encoding='utf8').write(s[:m[0][0]]+body+s[end:])
for k in which:
    s=open(f"{d}/tools/test_{'islands' if k=='i' else 'edge'}.js",encoding='utf8').read()
    for sec in re.findall(r'^  // (\d+[a-z]?)\) ',s,re.M):
        if pick and sec not in pick:continue
        if k=='i' and sec=='10':continue     # 效能單獨跑
        jobs.append((k,sec))
jobs.sort(key=lambda j:-times.get(j[0]+j[1],20))
os.makedirs(d+'/sp',exist_ok=True)
def run(j):
    k,sec=j;f=f'_only_{k}{sec}.js';only(k,f,[sec]);t=time.time()
    log=f'{d}/sp/{k}{sec}.log'
    with open(log,'w') as h:
        try:rc=subprocess.run(['node',f'tools/{f}',f'{d}/sp/out-{k}{sec}'],cwd=d,stdout=h,stderr=subprocess.STDOUT,timeout=LIMIT,env={**os.environ,'SKIP_PERF':'1'}).returncode
        except subprocess.TimeoutExpired:rc='timeout'
    os.remove(f'{d}/tools/{f}');x=open(log,encoding='utf8').read();m=re.search(r'^(\d+) passed, (\d+) failed',x,re.M);times[k+sec]=round(time.time()-t,1)
    return k,sec,rc,int(m[1]) if m else None,int(m[2]) if m else None,[l[:700] for l in x.split('\n') if l.startswith('FAIL')] or ([x[-600:]] if not m else [])
t0=time.time();tot={'i':[0,0],'e':[0,0]};bad=[]
HEAVY={'i18','i27','i32','i30','i35'}   # 自己會開滿 4 個 node 算關卡：排在最後、一次一節，不跟別的搶
def allruns():
    A=[j for j in jobs if j[0]+j[1] not in HEAVY]
    with ThreadPoolExecutor(n) as ex:yield from ex.map(run,A)
    for j in jobs:
        if j[0]+j[1] in HEAVY:yield run(j)
for k,sec,rc,p,f,fl in allruns():
    if f or p is None:print('red so far',k+sec,(fl or [''])[0][:300],flush=True)
    if p is None:bad.append((k+sec,'NO SUMMARY',rc,fl));continue
    tot[k][0]+=p;tot[k][1]+=f
    if f:bad.append((k+sec,fl))
json.dump(times,open(T,'w'))
print('islands %d/%d  edge %d/%d'%(tot['i'][0],sum(tot['i']),tot['e'][0],sum(tot['e'])),'%.0fs'%(time.time()-t0),'slowest',sorted(times.items(),key=lambda x:-x[1])[:6])
for b in bad:print('RED',b)
