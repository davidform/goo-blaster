# 臨時實驗：做出三份遊戲內容。26＝顯示卡畫底圖；27＝CPU 畫、每格直接貼；28＝CPU 畫好、搬一次到顯示卡，之後每格貼顯示卡那張
import subprocess,sys
o=sys.argv[1];new=open('jelly/index.html',encoding='utf8').read();old=subprocess.run(['git','show','c45f5cb:jelly/index.html'],capture_output=True,check=True,text=True,encoding='utf8').stdout
assert "BUILD='0.26.0'" in old and "BUILD='0.27.0'" in new
UP="const UP=(()=>{const M=new Map();return (c,k)=>{let g=M.get(c);if(!g){g={v:document.createElement('canvas'),k:null};M.set(c,g);}if(g.k!==k){g.v.width=c.width;g.v.height=c.height;g.v.getContext('2d').drawImage(c,0,0);g.k=k;window.__ups=(window.__ups||0)+1;}return g.v;};})();"
s=new
def r(a,b,n):
    global s
    assert s.count(a)==n,(a[:50],s.count(a));s=s.replace(a,b)
r("bgc.getContext('2d',SOFT);","bgc.getContext('2d',SOFT);"+UP,1)
r("if(camMax>0){cx.drawImage(bgc,0,0);cx.drawImage(stc,0,cr,","if(camMax>0){cx.drawImage(UP(bgc,builds),0,0);cx.drawImage(UP(stc,builds),0,cr,",1);r("}else cx.drawImage(stc,0,0);","}else cx.drawImage(UP(stc,builds),0,0);",1)
r("let staticKey='';   // 不會動的背景先畫好存起來","let staticKey='';"+UP+"   // 不會動的背景先畫好存起來",1)
a="const stc=document.createElement('canvas');stc.getContext('2d',{willReadFrequently:/Chrome\\//.test(navigator.userAgent)});let staticKey='';\nlet VW=0";r(a,a.replace("let staticKey='';","let staticKey='';"+UP),1)
r("cx.setTransform(1,0,0,1,0,0);cx.drawImage(stc,0,0);","cx.setTransform(1,0,0,1,0,0);cx.drawImage(UP(stc,staticKey),0,0);",2)
for n,t in(('26',old),('27',new),('28',s)):open(f'{o}/{n}.html','w',encoding='utf8').write(t);print(n,len(t))
