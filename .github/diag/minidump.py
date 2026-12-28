# 模擬器當機報告：當在哪個元件。用法：python3 minidump.py <檔案>
import struct,sys
b=open(sys.argv[1],'rb').read();u=lambda f,o:struct.unpack_from('<'+f,b,o)
if b[:4]!=b'MDMP':print('not a minidump');sys.exit()
n,d=u('II',8);S={}
for i in range(n):t,z,r=u('III',d+12*i);S.setdefault(t,(r,z))
mods=[]
if 4 in S:
    r=S[4][0]
    for i in range(u('I',r)[0]):
        o=r+4+108*i;base,size=u('QI',o);nm=u('I',o+20)[0];l=u('I',nm)[0];mods.append((base,size,b[nm+4:nm+4+l].decode('utf-16le').split('/')[-1]))
def at(a):
    for B,z,m in mods:
        if B<=a<B+z:return '%s+0x%x'%(m,a-B)
if 6 in S:
    r=S[6][0];tid=u('I',r)[0];code,flags,_,addr=u('IIQQ',r+8);print('thread',tid,'signal/code',hex(code),'address',hex(addr),at(addr))
    cz,cr=u('II',r+8+152)
    rsp,rip=u('Q',cr+0x98)[0],u('Q',cr+0xf8)[0];print('rip',hex(rip),at(rip))
    r3=S[3][0]
    for i in range(u('I',r3)[0]):
        o=r3+4+48*i
        if u('I',o)[0]!=tid:continue
        st,sz,srva=u('QII',o+24);seen=[]
        for k in range(max(0,rsp-st)&~7,sz-8,8):
            a=at(u('Q',srva+k)[0])
            if a and a.split('+')[0] not in ('[vdso]',) and (not seen or seen[-1]!=a):seen.append(a)
            if len(seen)>=40:break
        print('stack:',' | '.join(seen))
