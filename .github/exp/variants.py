# 臨時實驗：26＝0.26.0（全部顯示卡畫）；27＝0.27.0 第一版（全部 CPU 畫，b58dafa）；29＝現在（只有地圖 CPU 畫）
import subprocess,sys
g=lambda c:subprocess.run(['git','show',c+':jelly/index.html'],capture_output=True,check=True,text=True,encoding='utf8').stdout
for n,t in(('26',g('c45f5cb')),('27',g('b58dafa')),('29',open('jelly/index.html',encoding='utf8').read())):open(f'{sys.argv[1]}/{n}.html','w',encoding='utf8').write(t);print(n,len(t),t.count('willReadFrequently:'))
