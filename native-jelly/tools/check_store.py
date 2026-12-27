"""商店資料合不合 Google Play 的官方規格（2026-12-26 讀的原文：support 頁 9866151、9859152）。
用法：python3 native-jelly/tools/check_store.py [圖的資料夾]　不合格就離開碼 1。需要 Pillow。"""
import os,re,sys
from PIL import Image
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..');D=sys.argv[1] if len(sys.argv)>1 else os.path.join(R,'design/jelly-fling/store')
bad=[];n=0
def ck(ok,msg):
    global n;n+=1
    if not ok:bad.append(msg)
near=lambda a,b:abs(a-b)<0.004
files=sorted(os.listdir(D));kinds={}
for f in files:
    p=os.path.join(D,f);im=Image.open(p);w,h=im.size;mb=os.path.getsize(p)/1048576;m=re.match(r'(en|zh-Hant)-(feature|tablet-portrait|tablet-landscape|fold-open|fold-wide|fold-closed)?',f)
    ck(m,f'{f}：檔名看不出語言');lang,k=m.group(1),m.group(2) or 'phone';kinds.setdefault((lang,k),[]).append(f)
    ck(im.mode=='RGB',f'{f}：不能有透明（{im.mode}）');ck(mb<=8,f'{f}：超過 8 MB')
    if k=='feature':ck((w,h)==(1024,500),f'{f}：主圖要 1024×500，現在 {w}×{h}');continue
    lo,hi,ratios={'phone':(320,3840,(9/16,16/9)),'tablet-portrait':(1080,7680,(9/16,)),'tablet-landscape':(1080,7680,(16/9,)),
        'fold-open':(960,3840,(1,)),'fold-wide':(960,3840,(4/3,3/4)),'fold-closed':(960,3840,(10/16,16/10))}[k]
    ck(min(w,h)>=lo and max(w,h)<=hi,f'{f}：每邊要 {lo}～{hi}，現在 {w}×{h}');ck(any(near(w/h,r) for r in ratios),f'{f}：比例不對，現在 {w}×{h}')
for lang in ('en','zh-Hant'):
    c=lambda k:len(kinds.get((lang,k),[]))
    ck(c('feature')==1,f'{lang}：主圖要 1 張');ck(2<=c('phone')<=8,f'{lang}：手機圖要 2～8 張，現在 {c("phone")}')
    ck(4<=c('tablet-portrait')+c('tablet-landscape')<=8,f'{lang}：平板圖要 4～8 張');fo=[c('fold-open'),c('fold-wide'),c('fold-closed')];ck(all(fo) and 3<=sum(fo)<=8,f'{lang}：摺疊機三種比例都要有，現在 {fo}')
ic=Image.open(os.path.join(R,'native-jelly/icon/store-512.png'));ck(ic.size==(512,512) and ic.mode=='RGBA' and ic.format=='PNG',f'圖示要 512×512 的 32 位元 PNG，現在 {ic.size} {ic.mode}')
ck(os.path.getsize(os.path.join(R,'native-jelly/icon/store-512.png'))<=1024*1024,'圖示超過 1024 KB')
s=open(os.path.join(R,'design/jelly-fling/04-store-draft.md'),encoding='utf8').read()
row=lambda t:[x.strip() for x in next(l for l in s.split('\n') if l.startswith(t)).strip('| ').split('|')][1:]
for t,mx in (('| 名稱（',30),('| 簡短說明（',80)):
    for v in row(t):ck(0<len(v)<=mx,f'{t[2:]}：{len(v)} 字，上限 {mx}：{v}')
for v in row('| 簡短說明（'):ck(not re.search(r'[★☆!！?？]{2,}|[★☆😀-🙏]|\b(best|top|new|sale|free|#1)\b',v,re.I),f'簡短說明有官方不要的字或符號：{v}')
for t in ('**Full description (English)**','**完整說明（繁中）**'):
    b=re.match(r'\s*((?:>.*\n)+)',s[s.index(t)+len(t):]).group(1);v=re.sub(r'^> ?','',b,flags=re.M).strip();ck(100<len(v)<=4000,f'{t}：{len(v)} 字，上限 4000')
alts={m[0]:(m[1],m[2]) for m in re.findall(r'^\| `([\w-]+)` \| (.+?) \| (.+?) \|$',s,re.M)}
for f in files:
    k=re.sub(r'^(en|zh-Hant)-((tablet|fold)-(portrait|landscape|open|wide|closed)-)?|\.\w+$','',f);ck(k in alts,f'{f}：沒有替代文字（{k}）')
for k,(a,b) in alts.items():ck(len(a)<=140 and len(b)<=140,f'替代文字 {k} 超過 140 字')
w=open(os.path.join(R,'design/jelly-fling/07-side-panel-fill.md'),encoding='utf8').read()   # 給側邊面板的填寫單：文案和 04 一字不差
fulls=[re.sub(r'^> ?','',re.match(r'\s*((?:>.*\n)+)',s[s.index(t)+len(t):]).group(1),flags=re.M).strip() for t in ('**Full description (English)**','**完整說明（繁中）**')]
for v in row('| 名稱（')+row('| 簡短說明（')+fulls:ck('```text\n'+v+'\n```' in w,f'填寫單的文案和 04 不一樣：{v[:30]}')
for k,(a,b) in alts.items():ck(a in w,f'填寫單少了替代文字：{k}')
q=open(os.path.join(R,'design/jelly-fling/06-submission-pack.md'),encoding='utf8').read();q=q[q.index('## 2. 版本資訊'):q.index('## 3. ')]
for v in re.findall(r'^> (.+)$',q,re.M):ck(len(v)<=500,'版本資訊超過 500 字')
A=os.path.join(R,'design/jelly-fling/store-amazon');az=sorted(os.listdir(A));sz={f:Image.open(os.path.join(A,f)) for f in az}   # Amazon 平板商店（08）：官方頁 add-store-listing-information 的尺寸
OK={(800,480),(1024,600),(1280,720),(1280,800),(1920,1080),(1920,1200),(2560,1600)}
for f,want in (('01-icon-small-114.png',(114,114)),('02-icon-large-512.png',(512,512)),('03-promo-1024x500.jpg',(1024,500))):ck(f in sz and sz[f].size==want,f'Amazon {f} 要 {want}')
shots=[f for f in az if f[:2]>='04'];ck(3<=len(shots)<=10,f'Amazon 截圖要 3～10 張，現在 {len(shots)}')
for f in shots:ck(tuple(sorted(sz[f].size,reverse=True)) in OK,f'Amazon {f} 尺寸不在官方名單：{sz[f].size}')
z=open(os.path.join(R,'design/jelly-fling/08-amazon-appstore.md'),encoding='utf8').read();fld=lambda t:z.split('\n'+t+'\n```text\n')[1].split('\n```')[0]
ck(len(fld('Short description').encode())<=2000,'Amazon 短說明超過 2000 位元組');ck(len(fld('Long description'))<=4000,'Amazon 長說明超過 4000 字');ck(3<=len(fld('Product feature bullets').split('\n'))<=5,'Amazon 特色要 3～5 行');ck(fld('Short description') in row('| 簡短說明（'),'Amazon 短說明和 04 不一樣')
print(f'{n} 項檢查，{len(bad)} 項不合格');[print('  ✗',b) for b in bad];sys.exit(1 if bad else 0)
