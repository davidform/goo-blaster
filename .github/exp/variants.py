# 臨時實驗：29＝只有地圖 CPU 畫（796e658，沒有分散準備）；30＝第 4 格起每格一座島（bc 版＝這個分支現在）；32＝第 13 格起、隔一格一座島
import subprocess,sys
g=lambda c:subprocess.run(['git','show',c+':jelly/index.html'],capture_output=True,check=True,text=True,encoding='utf8').stdout
new=open('jelly/index.html',encoding='utf8').read();s=new
def r(a,b):
    global s
    assert s.count(a)==1,(a,s.count(a));s=s.replace(a,b)
r("const WARM={n:-3,c:null};","const WARM={n:0,c:null,f:0};");r("function warmGPU(){if(!SOFT.willReadFrequently||WARM.n>=MAP.length)return;","function warmGPU(){if(!SOFT.willReadFrequently||WARM.n>=MAP.length||++WARM.f<13||WARM.f%2===0)return;")
for n,t in(('29',g('796e658')),('30',new),('32',s)):open(f'{sys.argv[1]}/{n}.html','w',encoding='utf8').write(t);print(n,len(t))
