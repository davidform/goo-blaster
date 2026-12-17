# 把房間＋軌跡畫成 PNG：python3 tools/plot.py ROOM 'JSON 發射序列' out.png
import json,subprocess,sys
from PIL import Image,ImageDraw
core=sys.argv[4] if len(sys.argv)>4 else 'core.js.part'
d=json.loads(subprocess.check_output(['node','tools/paths.js',core,sys.argv[1],sys.argv[2]]))
S=2;im=Image.new('RGB',(360*S,480*S),(255,246,236));g=ImageDraw.Draw(im)
col={'s':(232,196,140),'b':(255,150,200),'k':(120,170,230),'g':(200,220,230)}
for b in d['solid']:g.rectangle([b['x']*S,b['y']*S,(b['x']+b['w'])*S,(b['y']+b['h'])*S],fill=col[b['t']],outline=(90,60,40))
z=d['sensor'];g.rectangle([z['x']*S,z['y']*S,(z['x']+z['w'])*S,(z['y']+z['h'])*S],outline=(0,160,0),width=2)
for x,y in d['room']['stars']:g.ellipse([(x-9)*S,(y-9)*S,(x+9)*S,(y+9)*S],fill=(255,210,0),outline=(150,100,0))
sx,sy=d['room']['start'];g.ellipse([(sx-14)*S,(sy-14)*S,(sx+14)*S,(sy+14)*S],fill=(60,210,190))
cols=[(220,40,90),(40,90,220),(20,150,60),(200,120,0),(120,40,200),(0,150,150)]
for i,p in enumerate(d['paths']):
    c=cols[i%len(cols)];g.line([(x*S,y*S) for x,y in p['pts']],fill=c,width=3)
    ex,ey=p['pts'][-1];g.ellipse([(ex-14)*S,(ey-14)*S,(ex+14)*S,(ey+14)*S],outline=c,width=3)
    g.text((8,8+i*14),f"{p['seq']} -> {p['mode']} stars={bin(p['got'])}",fill=c)
im.save(sys.argv[3]);print(sys.argv[3],[ (p['mode'],p['got']) for p in d['paths']])
