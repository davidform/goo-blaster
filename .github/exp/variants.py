# 臨時實驗：26＝0.26.0（地圖用顯示卡一次畫完）；29＝現在（地圖用 CPU 畫）；30＝29＋標題畫面上每格讓顯示卡畫一座島（看不見的小畫布），把「第一次用到的畫法」分散編好
import subprocess,sys
g=lambda c:subprocess.run(['git','show',c+':jelly/index.html'],capture_output=True,check=True,text=True,encoding='utf8').stdout
new=open('jelly/index.html',encoding='utf8').read();a="if(camMax>0){cx.drawImage(bgc,0,0);cx.drawImage(stc,0,cr,";assert new.count(a)==1
b="function buildStatic(){builds++;\n";assert new.count(b)==1
W="let wmN=-3,wmC=null;function warmGPU(){if(!SOFT.willReadFrequently||wmN>=MAP.length)return;if(wmN>=0){if(!wmC){wmC=document.createElement('canvas');wmC.width=wmC.height=Math.ceil(IR*DPR*2.8);}const g=wmC.getContext('2d');g.setTransform(DPR,0,0,DPR,0,0);g.clearRect(0,0,IR*3,IR*3);island(g,MAP[wmN],IR*1.4,IR*1.4,IR);cx.drawImage(wmC,0,0,1,1);}wmN++;window.__wm=wmN;}\n"
s=new.replace(a,"warmGPU();"+a).replace(b,W+b)
for n,t in(('26',g('c45f5cb')),('29',new),('30',s)):open(f'{sys.argv[1]}/{n}.html','w',encoding='utf8').write(t);print(n,len(t))
