# 3-way 衝突：ours＋（區塊收尾）＋theirs。用法：resolve.py <檔> <mode>  mode: test＝中間補 "  }\n\n"；doc＝中間補 "\n"；build＝BUILD 行換成給的值
import sys,re
f,mode=sys.argv[1],sys.argv[2];s=open(f).read()
m=re.search(r'^<<<<<<< ours\n(.*?)^=======\n(.*?)^>>>>>>> theirs\n',s,re.S|re.M)
assert m and s.count('<<<<<<< ours')==1,(f,s.count('<<<<<<< ours'))
o,t=m.group(1),m.group(2)
if mode=='test':mid=o+'  }\n\n'+t
elif mode=='doc':mid=o+('\n' if not o.endswith('\n\n') else '')+t
else:mid="const BUILD='%s';\n"%mode
s=s[:m.start()]+mid+s[m.end():]
open(f,'w').write(s);print(f,'resolved',len(o),len(t))
