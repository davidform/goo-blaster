# 把彈彈島的房間＋軌跡畫成 PNG：python3 tools/plot.py 房間 'JSON 發射序列' out.png
# （跟 proto/jelly-fling/tools/plot.py 一樣，多畫風扇、開關、糖果門）
import json,subprocess,sys,os
from PIL import Image,ImageDraw
here=os.path.dirname(os.path.abspath(__file__))
d=json.loads(subprocess.check_output(['node',os.path.join(here,'design.js'),'paths',sys.argv[1],sys.argv[2] if len(sys.argv)>2 else '[]']))
S=2;im=Image.new('RGB',(360*S,480*S),(255,246,236));g=ImageDraw.Draw(im)
for f in d['fans']:
    g.rectangle([f['x']*S,f['y']*S,(f['x']+f['w'])*S,(f['y']+f['h'])*S],fill=(214,240,255),outline=(120,170,220))
    cx,cy=(f['x']+f['w']/2)*S,(f['y']+f['h']/2)*S;dx,dy={'u':(0,-1),'r':(1,0),'l':(-1,0)}[f['dir']]
    g.line([cx-dx*30,cy-dy*30,cx+dx*30,cy+dy*30],fill=(60,120,200),width=4);g.text((cx+dx*34,cy+dy*34),'>' if dx>0 else '<' if dx<0 else '^',fill=(60,120,200))
col={'s':(232,196,140),'b':(255,150,200),'k':(120,170,230),'g':(200,220,230),'n':(255,120,60),'d':(230,90,120)}
for b in d['solid']:
    g.rectangle([b['x']*S,b['y']*S,(b['x']+b['w'])*S,(b['y']+b['h'])*S],fill=col[b['t']],outline=(90,60,40))
    if b['t'] in 'nd':g.text((b['x']*S+3,b['y']*S+2),('BTN' if b['t']=='n' else 'DOOR')+str(b.get('id','')),fill=(40,0,0))
z=d['sensor'];g.rectangle([z['x']*S,z['y']*S,(z['x']+z['w'])*S,(z['y']+z['h'])*S],outline=(0,160,0),width=2)
for x,y in d['room']['stars']:g.ellipse([(x-9)*S,(y-9)*S,(x+9)*S,(y+9)*S],fill=(255,210,0),outline=(150,100,0))
sx,sy=d['room']['start'];g.ellipse([(sx-14)*S,(sy-14)*S,(sx+14)*S,(sy+14)*S],fill=(60,210,190))
cols=[(220,40,90),(40,90,220),(20,150,60),(200,120,0),(120,40,200),(0,150,150)]
for i,p in enumerate(d['paths']):
    c=cols[i%len(cols)]
    if len(p['pts'])>1:g.line([(x*S,y*S) for x,y in p['pts']],fill=c,width=3)
    if p['pts']:ex,ey=p['pts'][-1];g.ellipse([(ex-14)*S,(ey-14)*S,(ex+14)*S,(ey+14)*S],outline=c,width=3)
    g.text((8,8+i*14),f"{p['seq']} -> {p['mode']} stars={bin(p['got'])} open={p['open']}",fill=c)
im.save(sys.argv[3]);print(sys.argv[3],[(p['mode'],p['got'],p['open']) for p in d['paths']])
