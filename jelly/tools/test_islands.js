// 《果凍彈彈》正式版的瀏覽器測試：真的開 Chromium 跑遊戲（從試玩版⑤的測試搬過來）。
// 用法：node tools/test_islands.js [輸出資料夾]　（逐項印 PASS/FAIL，最後一行是總結；有 FAIL 就回傳非 0；SKIP_PERF=1 跳過效能）
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const BUILD=fs.readFileSync(path.join(__dirname,'..','hub.js.part'),'utf8').match(/const BUILD='([^']+)'/)[1];   // 標題畫面要顯示的版本號
const HTML='file://'+path.resolve(__dirname,'..','index.html');
const OUT=process.argv[2]||'/tmp/ji-test';fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'blank.html'),'<!DOCTYPE html><title>blank</title>');
// 彈系三座島的三星路線（角度°、力道），用房間的 key 存——r1～r4 跟 proto/jelly-fling/tools/test_proto.js 同一組；
// r5～r12（試玩版④）、b1／b2／w1／w2／w3／d1（試玩版⑤）來自 tools/design.js solve 的 exampleAll
const ROUTES={r1:[[272,0.9],[280,0.72]],r2:[[296,0.78],[248,0.66]],r3:[[297,0.48],[279,0.48]],r4:[[272,0.78],[240,0.66]],
  r5:[[285,0.64],[48,0.48]],r6:[[0,1],[87,0.96]],r7:[[288,0.96],[114,0.88],[276,0.64]],r8:[[267,0.84],[294,0.56]],r9:[[273,0.8],[285,0.88],[198,0.96],[54,0.64]],
  r10:[[255,0.96],[141,0.4],[306,0.72]],r11:[[0,0.12],[282,0.92],[231,0.72],[39,0.32]],r12:[[300,0.68],[237,0.96],[258,0.72]],
  b1:[[0,0.24],[285,0.8],[183,0.96],[273,0.96]],b2:[[219,0.96],[252,0.44]],w1:[[270,0.68],[21,0.68],[312,0.6]],w2:[[330,0.8],[171,0.36],[300,0.76]],
  w3:[[177,0.12],[108,0.64],[300,0.96]],d1:[[0,0.24],[267,0.72],[300,0.64],[195,0.32]],
  // 餅乾島（0.7.0，關卡設計組 isle5-routes.json：tools/design.js solve 的 exampleAll，DEPTH=6）
  c1:[[273,0.84],[315,1],[273,0.64]],c2:[[276,0.88],[135,0.84],[282,0.72]],c3:[[0,0.68],[291,0.8],[249,0.56]],c4:[[243,0.88],[285,0.64],[207,1],[27,0.12]],
  c5:[[0,1],[228,0.92],[0,0.12],[27,0.76]],c6:[[216,0.28],[9,0.92],[114,0.24],[18,0.48],[240,0.12]],
  // 糖管島（0.10.0，tools/design.js solve 的 exampleAll，DEPTH=6）
  p1:[[0,0.68],[291,0.44]],p2:[[273,0.56],[90,0.12]],p3:[[270,0.84],[276,0.68]],p4:[[270,0.52],[282,0.28],[75,0.48]],p5:[[270,0.76],[276,0.68],[162,0.12],[273,0.6]],p6:[[216,0.96],[273,0.76],[90,0.12]],
  // 果凍膜島（0.12.0，tools/design.js solve 的 exampleAll，DEPTH=6）
  f1:[[279,0.6],[324,0.68]],f2:[[303,0.72],[276,0.76]],f3:[[0,0.12],[282,0.64],[276,0.84]],f4:[[246,0.64],[279,0.64]],f5:[[0,0.52],[267,0.88],[321,0.36]],f6:[[306,0.68],[276,0.92],[219,0.56]]};
const SETS={fling:['r1','r2','r3','r4','b1','b2'],wind:['r5','r6','r7','w2','w1','w3'],door:['r8','r9','d1','r10','r11','r12'],cookie:['c1','c2','c3','c4','c5','c6'],pipe:['p1','p2','p3','p4','p5','p6'],film:['f1','f2','f3','f4','f5','f6']};
const ISLES=['fling','loop','wind','door','cookie','drift','pipe','mirror','film','buddy'],BTN={fling:'#iFling',loop:'#iLoop',wind:'#iWind',door:'#iDoor',cookie:'#iCookie',drift:'#iDrift',pipe:'#iPipe',mirror:'#iMirror',film:'#iFilm',buddy:'#iBuddy'};   // 0.9.0 第 6 座漂漂島；0.10.0 第 7 座糖管島；0.11.0 第 8 座鏡子島；0.12.0 第 9 座果凍膜島；0.13.0 第 10 座手牽手島
// 已經打開全部島的群島紀錄（只在這個分頁第一次載入時放進去，重新整理不會蓋掉）。0.9.0 加 drift
const UNLOCK=`try{if(!sessionStorage.getItem('ul')){sessionStorage.setItem('ul','1');localStorage.setItem('jfgame.hub',JSON.stringify({v:1,at:'fling',opened:0,pick:[],hops:0,cleared:{},unlocked:{loop:1,wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1}}));}}catch(e){}`;   // 0.11.0 加 mirror；0.12.0 加 film；0.13.0 加 buddy
// 同一份「全部打開」的群島紀錄，給 o.seed 用（0.9.0：漂漂島有門檻 ★40 了，GL.go(i,'drift') 跟 JF.go 一樣會被鎖擋住——要進漂漂島的節先放這份）
const HUB_OPEN=JSON.stringify({v:1,at:'fling',opened:0,pick:[],hops:0,cleared:{},unlocked:{loop:1,wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1}});   // 0.10.0 加 pipe；0.11.0 加 mirror；0.12.0 加 film；0.13.0 加 buddy
let pass=0,fail=0;const fails=[];
function ok(c,name,info){if(c){pass++;console.log('PASS',name,info||'');}else{fail++;fails.push(name);console.log('FAIL',name,info||'');}}
async function poll(p,fn,arg,ms){const t0=Date.now();for(;;){const v=await p.evaluate(fn,arg).catch(()=>null);if(v)return v;if(Date.now()-t0>(ms||8000))return null;await p.waitForTimeout(40);}}
async function open(b,vp,q,o){o=o||{};
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:o.dsf||1,hasTouch:!!o.touch,isMobile:!!o.mobile});
  if(o.unlock)await ctx.addInitScript(UNLOCK);if(o.init)await ctx.addInitScript(o.init);
  const p=await ctx.newPage();p._errs=[];p._reqs=[];
  p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
  p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))p._reqs.push(r.url())});
  // o.seed＝{key:字串}：先在同一個 file:// 來源的空白頁載完之後寫進 localStorage，再開遊戲（0.7.0）。
  //   不用 init script 放紀錄的原因（0.7.0 整合時實測，同一批各 50 次）：init script 在 document start 碰 localStorage，
  //   這份文件有 5/50（重新整理）～10/50（新分頁）會整個看到「空的另一份」localStorage；init script 不碰 localStorage 時 0/50
  if(o.seed){await p.goto('file://'+path.join(OUT,'blank.html'));await p.evaluate(S=>{for(const k in S)localStorage.setItem(k,S[k]);},o.seed);}
  await p.goto(HTML+(q||''));await poll(p,()=>!!window.JI);return p;}
const toMapReady=p=>poll(p,()=>JI.flow==='map');
// 等頁面真的跑過 n 幀（遊戲主迴圈也是 requestAnimationFrame：排在它後面的第 n 個 rAF＝遊戲至少又跑了 n 幀）。平行跑掉幀時，固定等幾毫秒可能一幀都沒跑（0.7.0：「繼續」之後馬上量，量不到會再碎一次的 bug）
const frames=(p,n)=>p.evaluate(n=>new Promise(r=>{let k=0;const f=()=>{if(++k>=n)r(k);else requestAnimationFrame(f);};requestAnimationFrame(f);}),n);
// 寫進 localStorage 之後馬上重新整理：瀏覽器偶爾會讓新頁面讀到舊值（0.5.2 實測：寫完同一刻重新整理，6 頁×150 次有 6～11% 讀到舊的）。
//   這是瀏覽器內部的時序，不是遊戲的 bug；所以測「重新整理後還在」之前，先開另一個空白頁、輪詢到它讀得到新值（＝瀏覽器那邊已經收到），再重新整理。
async function durable(p,key,fn){const q=await p.context().newPage();await q.goto('file://'+path.join(OUT,'blank.html'));
  const t0=Date.now();let v=null;for(;;){v=await q.evaluate(([k,f])=>{try{return new Function('v','return ('+f+')(v)')(JSON.parse(localStorage.getItem(k)));}catch(e){return false;}},[key,fn.toString()]);if(v||Date.now()-t0>8000)break;await q.waitForTimeout(40);}
  await q.close();return !!v;}
// 0.9.0 起 6 座島在每一種測試螢幕都會捲：要跳的島不整顆在畫面裡就先捲過去（像玩家先滑再點），再真的點它
// 0.16.0 換語言：語言鈕打開選單、點那個語言（0.15.0 以前是「點一下＝英文⇄繁中」）。toggleLang＝舊測試的「點一下語言鈕」：英文 → 繁中，其他 → 英文
async function pickLang(p,l,from){await p.click(from||'#bLang');await poll(p,()=>!!(JI.i18n&&JI.i18n.open));await p.click(`#lgList button[data-lang="${l}"]`);
  return poll(p,l=>!JI.i18n.open&&document.documentElement.lang===l,l);}
async function toggleLang(p,from){const cur=await p.evaluate(()=>document.documentElement.lang);return pickLang(p,cur==='en'?'zh-Hant':'en',from);}
async function hop(p,id){if(await p.evaluate(()=>JI.at)===id)return true;
  await p.evaluate(([id,IV])=>{if(!new Function('id','return ('+IV+')(id)')(id))JI.camTo(id);},[id,INVIEW.toString()]);
  await p.click(BTN[id]);return poll(p,id=>JI.flow==='map'&&JI.at===id,id,4000);}
// 0.23.0 過關面板上「這一間拿到的」（新的島、新造型）：'New island!:Windmill Island|New look: Bow!'（沒有＝空字串）；面板沒開＝null
const gotNew=p=>p.evaluate(()=>document.getElementById('sheet').classList.contains('hide')?null:[...document.querySelectorAll('#sNew>div')].map(e=>e.innerText.trim().replace(/\s*\n\s*/g,':')).join('|'));
// 照路線打，最後一下進罐子的那一刻（面板還沒跳出來）就按「地圖」
const quickOut=async(p,rt)=>{for(const [a,w] of rt){await poll(p,()=>JF.flow==='play'&&JF.state.mode==='stuck');await p.evaluate(([a,w])=>JF.shoot(a,w),[a,w]);await poll(p,()=>JF.state.mode!=='fly',null,12000);}
  const r=await p.evaluate(()=>{const q=JF.state.mode+' '+JF.flow+' '+document.getElementById('sheet').classList.contains('hide');document.getElementById('bMap').click();return q;});return r==='won play true';};
// 0.25.0 開島規則：前一座過 4 間才開。卡片上的字（英／繁中）；名牌：下一座「🔒 n/4」、更後面只有「🔒」
const LOCKHOW=(prev,n)=>`Clear 4 rooms on ${prev} to open this island (${n}/4)`,LOCKHOWZ=(prev,n)=>`在${prev}過 4 間，這座島就會打開（${n}／4）`;
// 存檔備份碼：獨立的編碼器（第 40、49 節用；照 hub.js.part 寫的格式；不是從遊戲複製來的程式）
const B64U='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const FNV=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193);}return (h>>>0).toString(36).toUpperCase().padStart(7,'0');};
const LZW=buf=>{const d=new Map();let next=256,w=-1,k=0,acc=0,nb=0,out='';const put=c=>{const n=Math.min(16,32-Math.clz32(255+k++));acc=(acc<<n)|c;nb+=n;while(nb>=6){nb-=6;out+=B64U[(acc>>>nb)&63];}acc&=(1<<nb)-1;};
  for(const c of buf){if(w<0){w=c;continue;}const key=w*256+c,v=d.get(key);if(v!==undefined)w=v;else{put(w);if(next<65536)d.set(key,next++);w=c;}}if(w>=0)put(w);if(nb>0)out+=B64U[(acc<<(6-nb))&63];return out;};
const RAW=s=>{const data=LZW(Buffer.from(s,'utf8'));return 'JF1-'+FNV(data)+'-'+data;};
const JFCODE=(m,build)=>{let s='jelly-fling 1 '+(build||BUILD)+'\n';for(const k of Object.keys(m).sort())s+=k.length+','+m[k].length+'\n'+k+m[k];return RAW(s);};
const NAMES23={pipe:'Pipe Island',mirror:'Mirror Island',film:'Jelly Film Island',buddy:'Buddy Island'};
// 0.22.0 聲音面板：allSnd＝按喇叭 → 按最上面那顆（全部靜音／打開聲音）→ 關；vol＝把一條音量拉到 v（'vMus' 音樂、'vSfx' 音效；0～100）
const allSnd=async p=>{await p.click('#bSnd');await p.click('#vAll');await p.click('#vClose');};
const vol=async(p,id,v)=>{await p.click('#bSnd');await p.fill('#'+id,String(v));await p.click('#vClose');};
// 0.21.0 失敗面板（碰到刺、次數用完、星星沒拿齊）：不會自己重來。failed＝等它跳出來、按鈕能按了，回傳標題／提示／原因；retry＝再按「重新開始」
const failed=(p,ms)=>poll(p,()=>{const g=i=>document.getElementById(i),f=g('fail');return !f.classList.contains('hide')&&!g('fAgain').disabled&&{t:g('fTitle').textContent,i:g('fInfo').textContent,why:JF.lost||GL.lost};},null,ms||8000);
const retry=async(p,ms)=>{const r=await failed(p,ms);if(r){await p.click('#fAgain');await poll(p,()=>document.getElementById('fail').classList.contains('hide'));}return r;};
const waitRest=p=>poll(p,()=>JF.state.mode!=='fly',null,12000);
async function route(p,key){for(const [a,pw] of ROUTES[key]){await poll(p,()=>JF.state.mode==='stuck');if(!await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]))return false;await waitRest(p);}
  return poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);}
// 地圖上兩張畫面的差異（同一個框）：數顏色差很多的像素
async function grab(p,box){return p.evaluate(async b=>{const c=document.getElementById('cv'),k=c.width/innerWidth,x=Math.round(b.x*k),y=Math.round(b.y*k),w=Math.round(b.w*k),h=Math.round(b.h*k);
  const t=document.createElement('canvas');t.width=w;t.height=h;t.getContext('2d').drawImage(c,x,y,w,h,0,0,w,h);return {w,h,d:Array.from(t.getContext('2d').getImageData(0,0,w,h).data)};},box);}
// 兩張畫面差多少：A 的每個像素在 B 附近（上下 3、左右 1 個裝置像素內）找不到相近顏色才算一個。
// 果凍和英雄一直在「呼吸」（帽子跟著上下動 1 像素左右），逐點比會把呼吸算進去；平行跑時兩張的時間差更大、誤差更大
const diff=(A,B)=>{let n=0;const {w,h}=A,a=A.d,b=B.d;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;let best=1e9;
    for(let dy=-3;dy<=3&&best>90;dy++)for(let dx=-1;dx<=1;dx++){const yy=y+dy,xx=x+dx;if(yy<0||yy>=h||xx<0||xx>=w)continue;const j=(yy*w+xx)*4;
      best=Math.min(best,Math.abs(a[i]-b[j])+Math.abs(a[i+1]-b[j+1])+Math.abs(a[i+2]-b[j+2]));}
    if(best>90)n++;}return n;};
// 等畫面靜下來（剛彈完的果凍還在晃）：連續兩張幾乎一樣才開始量；CPU 忙的時候固定等幾毫秒不可靠
async function still(p,box,ms){const t0=Date.now();let a=await grab(p,box);for(;;){await p.waitForTimeout(200);const b=await grab(p,box);if(diff(a,b)<=8||Date.now()-t0>(ms||8000))return b;a=b;}}
// 圈圈島：找一個能圈到最多軟糖、不碰刺、不圈到剪剪蟲的圓（跟 proto/goo-loop/tools/test_proto.js 同一支）
const BEST=`(()=>{const C=GLCORE,st=GL.state,d=GL.def,al=st.g.filter(a=>a.alive);let best=null;
  for(const R0 of [Math.min(100,d.ink*0.9/(2*Math.PI))*0.95,60,40,24]){
    const cands=[];al.forEach(a=>{cands.push([a.x,a.y]);for(let k=0;k<8;k++)cands.push([a.x+Math.cos(k*Math.PI/4)*R0*0.5,a.y+Math.sin(k*Math.PI/4)*R0*0.5]);al.forEach(b=>{if(b.id>a.id)cands.push([(a.x+b.x)/2,(a.y+b.y)/2]);});});
    for(let [x,y] of cands){x=Math.max(C.M+R0+2,Math.min(C.W0-C.M-R0-2,x));y=Math.max(C.M+R0+2,Math.min(C.H0-C.M-R0-2,y));
      if(d.spikes.some(s=>Math.abs(Math.hypot(s.x-x,s.y-y)-R0)<s.r+9))continue;
      if(st.cut&&Math.hypot(st.cut.x-x,st.cut.y-y)<R0+C.CUT_R+10)continue;
      const ids=al.filter(a=>Math.hypot(a.x-x,a.y-y)<R0-6).map(a=>a.id),amb=al.some(a=>Math.abs(Math.hypot(a.x-x,a.y-y)-R0)<6);
      if(ids.length&&!amb&&(!best||ids.length>best.ids.length))best={x,y,R:R0,ids};}
    if(best)return best;}
  return null;})()`;
async function mouseCircle(p,x,y,R,o){o=o||{};const L=await p.evaluate(()=>GL.layout),s=await p.evaluate(([x,y])=>GL.toScreen(x,y),[x,y]),r=R*L.SC,n=o.n||36;
  await p.mouse.move(s.x+r,s.y);await p.mouse.down();
  for(let i=1;i<=n;i++){const a=i/n*Math.PI*2*(o.turn||0.97);await p.mouse.move(s.x+Math.cos(a)*r,s.y+Math.sin(a)*r);await p.waitForTimeout(o.wait||8);}
  const pv=await p.evaluate(()=>GL.preview);if(o.hold)return pv;await p.mouse.up();return pv;}
const inside=(r,W,H)=>r.left>=-0.5&&r.top>=-0.5&&r.right<=W+0.5&&r.bottom<=H+0.5;
const overlap=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
// 地圖上的島互相不重疊（0.7.0 第 5 座放在 U 字中間）：任兩座島中心距離 ≥ 2 個島半徑；名牌不壓到別座島的島頂（0.75 個半徑內）；跳石路的石頭不踩到別座島
const ISLE_GAP=()=>{const L=JI.layout,P=L.pos,ids=Object.keys(P),IR=L.IR;let minGap=1e9;const bad=[];
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const d=Math.hypot(P[ids[i]].x-P[ids[j]].x,P[ids[i]].y-P[ids[j]].y)/IR;minGap=Math.min(minGap,d);if(d<2)bad.push(ids[i]+'~'+ids[j]);}
  for(const e of document.querySelectorAll('.isl-btn')){const r=e.querySelector('.pill').getBoundingClientRect();for(const k of ids){if(k===e.dataset.isl)continue;
    const nx=Math.max(r.left,Math.min(r.right,P[k].x)),ny=Math.max(r.top,Math.min(r.bottom,P[k].y));if(Math.hypot(nx-P[k].x,(ny-P[k].y)/0.86)<IR*0.75)bad.push('pill '+e.dataset.isl+'>'+k);}}
  JI.stones().forEach((S,i)=>S.forEach(([x,y])=>ids.forEach((k,j)=>{if(j!==i&&j!==i+1&&Math.hypot(x-P[k].x,y-P[k].y)<IR*1.05)bad.push('stone '+i+'>'+k);})));
  // 0.7.2 每段跳石路至少 2 顆「整顆露出來」：石頭中心＋左右上下四個邊點，elementFromPoint 都要打到地圖畫布
  //   （透明的島按鈕本身不算蓋住；名牌、卡片、HUD 都算）。0.7.1 糖果門島→餅乾島那段在 Pixel 7 英文三顆全在「Cookie Island」名牌底下
  //   0.8.0 地圖會捲：每一段先捲到正中間再數（捲不動的畫面＝原地數，跟 0.7.2 一樣）
  const cv=document.getElementById('cv'),see=(x,y)=>{const e=document.elementFromPoint(x,y);return e===cv||!!e&&e.classList.contains('isl-btn');};
  const c0=JI.cam.y,cr0=JI.cam.r,shown=JI.stones().map((S0,i)=>{if(S0.length)JI.camTo(S0.reduce((a,s)=>a+s[1],0)/S0.length+cr0-(JI.cam.top+JI.cam.bottom)/2);
    return JI.stones()[i].filter(([x,y])=>[[0,0],[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dy])=>see(x+dx*IR*0.1,y+dy*IR*0.065))).length;});
  JI.camTo(c0);
  shown.forEach((v,i)=>{if(v<2)bad.push('path '+i+' shows '+v+' stone(s)');});
  return {n:ids.length,minGap:+minGap.toFixed(2),shown:shown.join(),cam:JI.cam.max,bad};};
// 0.8.0 地圖會捲：一座一座捲過去（JI.camTo）再看——
//   島整顆看得到：島心＋左右上下四點、名牌中心都打到「自己的」按鈕（沒被卡片、頂端按鈕、別座島的名牌蓋住）；島頂不鑽進頂端列、島和名牌不碰到卡片、名牌在畫面內
//   每段跳石路捲到正中間：至少 2 顆整顆露出（中心＋四個邊點打到地圖畫布；透明的島按鈕不算蓋住），而且沒有任何一顆被名牌蓋到
//   捲動不影響的：島心距 ≥ 2 個半徑、名牌不壓到別座島的島頂（0.75 個半徑內）、名牌兩兩不重疊、名牌左右不出畫面、石頭不踩到別座島
const MAPSCAN=()=>{const L0=JI.layout,ids=L0.ids,IR=L0.IR,cam0=JI.cam.y,cv=document.getElementById('cv'),bad=[],W=innerWidth,H=innerHeight;
  const btn=id=>document.querySelector('.isl-btn[data-isl="'+id+'"]'),card=document.getElementById('card'),cr=card.classList.contains('hide')?null:card.getBoundingClientRect();
  const ov=(a,b)=>!!b&&a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
  const hudB=Math.max(0,...[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect().bottom));
  const P=L0.pos;let minGap=1e9;
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const d=Math.hypot(P[ids[i]].x-P[ids[j]].x,P[ids[i]].y-P[ids[j]].y)/IR;minGap=Math.min(minGap,d);if(d<2)bad.push(ids[i]+'~'+ids[j]);}
  const R=ids.map(id=>btn(id).querySelector('.pill').getBoundingClientRect());
  R.forEach((r,i)=>{if(r.left<-0.5||r.right>W+0.5)bad.push('pill out '+ids[i]);
    for(let j=i+1;j<R.length;j++)if(ov(r,R[j]))bad.push('pills '+ids[i]+'/'+ids[j]);
    for(const k of ids){if(k===ids[i])continue;const nx=Math.max(r.left,Math.min(r.right,P[k].x)),ny=Math.max(r.top,Math.min(r.bottom,P[k].y));if(Math.hypot(nx-P[k].x,(ny-P[k].y)/0.86)<IR*0.75)bad.push('pill '+ids[i]+'>'+k);}});
  JI.stones().forEach((S,i)=>S.forEach(([x,y])=>ids.forEach((k,j)=>{if(j!==i&&j!==i+1&&Math.hypot(x-P[k].x,y-P[k].y)<IR*1.05)bad.push('stone '+i+'>'+k);})));
  for(const id of ids){JI.camTo(id);const p=JI.layout.pos[id],b=btn(id),pr=b.querySelector('.pill').getBoundingClientRect();
    const hit=(x,y)=>{const e=document.elementFromPoint(x,y);return !!e&&e.closest('.isl-btn')===b;};
    const pts=[[0,0],[0.8,0],[-0.8,0],[0,0.7],[0,-0.7]].every(([dx,dy])=>hit(p.x+dx*IR,p.y+dy*IR))&&hit((pr.left+pr.right)/2,(pr.top+pr.bottom)/2);
    const core={left:p.x-IR*0.8,right:p.x+IR*0.8,top:p.y-IR*0.86,bottom:p.y+IR*0.86};
    const inV=core.top>=hudB-0.5&&core.bottom<=H+0.5&&pr.top>=-0.5&&pr.bottom<=H+0.5&&!ov(pr,cr)&&!ov(core,cr);
    if(!pts||!inV)bad.push('isle '+id+' not fully visible '+JSON.stringify({pts,inV,cam:Math.round(JI.cam.y)}));}
  const see=(x,y)=>{const e=document.elementFromPoint(x,y);return e===cv||!!e&&e.classList.contains('isl-btn');};
  const under=(x,y)=>{const e=document.elementFromPoint(x,y);return !!e&&!!e.closest('.pill');};
  const shown=[],c0=JI.cam.r,S0=JI.stones();let pillOver=0;
  S0.forEach((S,i)=>{if(!S.length){shown.push(0);bad.push('path '+i+' has no stones');return;}
    const wy=S.reduce((a,s)=>a+s[1],0)/S.length+c0;JI.camTo(wy-(JI.cam.top+JI.cam.bottom)/2);const S2=JI.stones()[i];
    const E=[[0,0],[1,0],[-1,0],[0,1],[0,-1]];
    const n=S2.filter(([x,y])=>E.every(([dx,dy])=>see(x+dx*IR*0.1,y+dy*IR*0.065))).length;shown.push(n);if(n<2)bad.push('path '+i+' shows '+n);
    const u=S2.filter(([x,y])=>E.some(([dx,dy])=>under(x+dx*IR*0.1,y+dy*IR*0.065))).length;if(u){pillOver+=u;bad.push('path '+i+': '+u+' stone(s) under a name pill');}});
  JI.camTo(cam0);
  return {n:ids.length,IR,max:JI.cam.max,minGap:+minGap.toFixed(2),shown:shown.join(''),pillOver,bad};};
// 一座島現在整顆在可視區裡嗎（幾何：島頂＋英雄 1.05 個半徑、名牌底下 24 px；畫面座標）
const INVIEW=id=>{const p=JI.layout.pos[id],c=JI.cam,IR=JI.layout.IR;return !!p&&p.y-IR*1.05>=c.top-1&&p.y+IR+24<=c.bottom+1;};

// 漂漂島（第 23 節、第 25 節共用；0.19.0 水只在圈完一圈之後流一段）：讀頁面現在的狀態 → 求解器（tools/drift_solve.js，同一套 GLCORE）算「剩下的圈數內抓得完」的下一圈
const DS=require('./drift_solve.js');
const driftDef=key=>DS.C.ROOMS.find(r=>r.key===key),driftState=async p=>{const s=await p.evaluate(()=>({key:GL.key,g:GL.state.g.map(a=>({...a})),cut:GL.state.cut&&{...GL.state.cut},left:GL.state.left,loops:GL.loops,limit:GL.limit,out:GL.out,flow:GL.flow,t:GL.state.t}));
  return {...s,def:driftDef(s.key),st:{t:0,g:s.g,cut:s.cut,left:s.left,rnd:()=>0.5}};};
const driftRest=p=>poll(p,()=>GL.water.push===0,null,15000);   // 等這一段水流完
async function driftNext(p){const s=await driftState(p);if(!s.left||s.out)return null;const path=DS.opt(s.def,s.st,s.limit-s.loops);if(!path)return null;return DS.sets(s.def,s.st).find(t=>t.ids.join()===path[0].join());}
// 真的滑鼠沿著一串房間座標畫一圈（最後回到起點附近）；回傳放手前的預覽
async function mouseRing(p,P){const Q=await p.evaluate(P=>P.map(q=>GL.toScreen(q[0],q[1])),P);await p.mouse.move(Q[0].x,Q[0].y);await p.mouse.down();for(const q of Q.slice(1))await p.mouse.move(q.x,q.y);
  const pv=await p.evaluate(()=>GL.preview);await p.mouse.up();await poll(p,()=>!GL.drawing);return pv;}
// 照求解器的規劃把這一間玩完；回傳 {loops, exact（預覽＝抓到＝規劃的有幾圈）, log}
async function driftPlay(p){let loops=0,exact=0,g=0;const log=[];while(g++<8){await driftRest(p);const n=await driftNext(p);if(!n)break;const pv=await mouseRing(p,n.P),last=await p.evaluate(()=>GL.lastLoop);loops++;
    if(pv&&pv.ok&&[...pv.caught].sort((a,b)=>a-b).join()===n.ids.join()&&last.caught===n.ids.length)exact++;log.push(n.ids.join('+')+'='+last.caught);}
  return {loops,exact,log};}
// 角落的空圈（什麼都沒圈到，也算一圈 → 水流一段）：找一個離軟糖、刺、剪剪蟲都遠的地方
function driftEmpty(def,st){let b=null;for(let x=38;x<=322;x+=8)for(let y=38;y<=442;y+=8){let m=1e9;for(const a of st.g)if(a.alive)m=Math.min(m,Math.hypot(a.x-x,a.y-y));for(const q of def.spikes)m=Math.min(m,Math.hypot(q.x-x,q.y-y)-q.r);if(st.cut)m=Math.min(m,Math.hypot(st.cut.x-x,st.cut.y-y)-10);if(!b||m>b.m)b={x,y,m};}return DS.ring([[b.x,b.y]],16);}

// 預先算音「每一片、每一次當場算 ≤ 50 ms」的量法（2026-12-21 測試：高負載下不再假紅，第二批；第 24h、28 節共用）。為什麼這樣量見第 24h 節的說明。
//   PRE_MARK(p,'GLAUDIO'|'JFAUDIO',[會當場算的 API])：包住 25 ms 排程計時器和那幾個 API，呼叫完 warm.demand 有增加就 console.timeStamp 做記號（開機前裝：計時器是引擎 start() 時才建）
//     0.11.2：也包住 MessagePort 的 onmessage（彈系引擎的急件工作用 MessageChannel，快來不及時會在那裡當場算——不包的話記號會記到下一個 tick 上，
//       長的那個工作就逃過 PRE_JUDGE）。setTimeout 不包：預先算音的 step 是 setTimeout 叫的，包了 tracing 裡的 FunctionCall 就變成包的那層、認不出 step（試過，tool 變 false）；
//       step 不會當場算（不呼叫 B）。每一個包住的工作當場算了幾個音，最大值記在 PRE_MAXD（第 34 節用），全部加起來＝PRE_SUMD
//   要量的那一段：warmReset 之後馬上 PRE_ON(名字)（同一個 evaluate），量完的那一刻 PRE_OFF()（跟讀 stats 同一個 evaluate）——記號、片數、當場算的次數就是同一段時間
//   PRE_TRACE(tracing, 名字)：tracing 裡那套引擎的 step（用「在 index.html 的第幾行」認；兩套引擎的 step 同名）＋每個記號所在的 RunTask 的 牆鐘 dur／CPU 時間 tdur
//   PRE_JUDGE(t, [引擎數的 warm…], PRE_BUSY(…))：每一片 dur ≤ 50 或 tdur ≤ 50；每一個有當場算的工作 dur ≤ 50 或 tdur ≤ 50，或者合成沒變慢（maxN ≥ 16384）而且「只算一個音」「被搶走一半以上」「整台機器 CPU 滿了」三者之一；量的工具也驗
async function PRE_MARK(p,name,api){await p.evaluate(([name,api])=>{const W=window,si=W.setInterval,A=W[name];let d0=0,on=false;
  const mark=()=>{if(!on)return;const s=A.stats();if(s&&s.warm&&s.warm.demand>d0){const d=s.warm.demand-d0;console.timeStamp('pre:demand '+d);d0=s.warm.demand;W.PRE_SUMD+=d;if(d>W.PRE_MAXD)W.PRE_MAXD=d;}};
  const wrap=fn=>function(){try{return fn.apply(this,arguments);}finally{mark();}};
  W.setInterval=function(fn,ms,...r){if(ms===25&&typeof fn==='function')return si.call(W,wrap(fn),ms,...r);return si.call(W,fn,ms,...r);};
  const om=Object.getOwnPropertyDescriptor(MessagePort.prototype,'onmessage');
  Object.defineProperty(MessagePort.prototype,'onmessage',{configurable:true,enumerable:om.enumerable,get(){return om.get.call(this);},set(f){om.set.call(this,typeof f==='function'?wrap(f):f);}});
  for(const k of api){const o=A[k];A[k]=function(){try{return o.apply(this,arguments);}finally{mark();}};}
  W.PRE_ON=()=>{const s=A.stats();d0=s&&s.warm?s.warm.demand:0;W.PRE_MAXD=0;W.PRE_SUMD=0;on=true;console.timeStamp('pre:start');};W.PRE_OFF=()=>{mark();on=false;console.timeStamp('pre:stop');};},[name,api]);}
function PRE_TRACE(tr,name){if(!tr||!tr.traceEvents)return {err:tr&&tr.err||'no trace'};const E=tr.traceEvents,msg=e=>e.name==='TimeStamp'&&e.args&&e.args.data?e.args.data.message:'';
  const L=fs.readFileSync(path.resolve(__dirname,'..','index.html'),'utf8').split('\n'),g=L.findIndex(s=>s.includes('root.'+name+'='));let a=g,line=0;while(a>0&&!L[a].includes('(function(root){'))a--;
  for(let i=a;i<g;i++)if(L[i].includes('function step(){'))line=i+1;   // tracing 的行號從 1 算
  const M=E.filter(e=>/^pre:(start|stop)$/.test(msg(e))).sort((x,y)=>x.ts-y.ts),win=[];for(let i=0;i+1<M.length;i++)if(msg(M[i])==='pre:start'&&msg(M[i+1])==='pre:stop')win.push([M[i].ts,M[i+1].ts]);
  if(!line||!win.length)return {err:'no step line / no marks',line,marks:M.length};
  const P=M[0].pid,T=M[0].tid,inW=e=>e.pid===P&&e.tid===T&&win.some(([s,z])=>e.ts>=s&&e.ts<=z),ms=v=>+(v/1000).toFixed(1),DT=e=>({dur:ms(e.dur),tdur:ms(e.tdur!==undefined?e.tdur:e.dur)});   // 沒有 tdur＝當成全部在 CPU 上（不放過）
  const X=E.filter(e=>e.ph==='X'&&e.dur!==undefined&&e.pid===P&&e.tid===T);
  const sl=X.filter(e=>inW(e)&&e.name==='FunctionCall'&&e.args&&e.args.data&&e.args.data.functionName==='step'&&e.args.data.lineNumber===line).map(DT);
  const dm=E.filter(e=>inW(e)&&/^pre:demand \d+$/.test(msg(e))).map(m=>{const c=X.filter(e=>e.name==='ThreadControllerImpl::RunTask'&&e.ts<=m.ts&&m.ts<=e.ts+e.dur).sort((x,y)=>y.dur-x.dur)[0];return {n:+msg(m).split(' ')[1],...(c?DT(c):{dur:null,tdur:null})};});
  return {line,windows:win.length,sl,dm};}
function PRE_JUDGE(t,ws,cpu){ws=ws.filter(Boolean);cpu=cpu||{busy:false,idle:null};if(t.err||!ws.length)return {ok:false,info:{err:t.err||'no warm stats',line:t.line,cpu}};
  const sum=k=>ws.reduce((s,w)=>s+w[k],0),max=k=>Math.max(...ws.map(w=>w[k])),slMax=t.sl.reduce((m,x)=>Math.max(m,x.dur),0),dmMax=t.dm.reduce((m,x)=>Math.max(m,x.dur||0),0);
  const fast=max('maxN')>=16384,okSl=x=>x.dur<=50||x.tdur<=50,okDm=x=>x.dur!==null&&(x.dur<=50||x.tdur<=50||fast&&(x.n===1||x.dur-x.tdur>=x.dur/2||cpu.busy));
  const tool=t.sl.length>=sum('slices')&&slMax+0.5>=max('maxMs')&&t.dm.reduce((s,x)=>s+x.n,0)===sum('demand')&&(max('demandMs')<=50||dmMax+0.5>=max('demandMs'));
  const badSl=t.sl.filter(x=>!okSl(x)),badDm=t.dm.filter(x=>!okDm(x));
  return {ok:tool&&!badSl.length&&!badDm.length,info:{line:t.line,fast,cpu,slices:t.sl.length,sliceMax:slMax,slow:t.sl.filter(x=>x.dur>50),demandTasks:t.dm.filter(x=>x.dur===null||x.dur>50),demandMarked:t.dm.reduce((s,x)=>s+x.n,0),tool,badSl,badDm}};}
//   PRE_CPU()：整台機器的 CPU 計數（/proc/stat 第一行；讀不到＝null）。PRE_BUSY(a,b)：那一段時間整台機器的閒置比例 < 25%＝「CPU 滿了」（單獨跑一支約用 1～2 核，4 核閒置 50% 以上）
function PRE_CPU(){try{const a=fs.readFileSync('/proc/stat','utf8').split('\n')[0].trim().split(/\s+/).slice(1,9).map(Number);return {idle:a[3]+a[4],total:a.reduce((x,y)=>x+y,0)};}catch(e){return null;}}
function PRE_BUSY(a,b){if(!a||!b||b.total<=a.total)return {busy:false,idle:null};const idle=(b.idle-a.idle)/(b.total-a.total);return {busy:idle<0.25,idle:+idle.toFixed(3)};}
async function PRE_TRACE_ON(b,p){try{await b.startTracing(p,{categories:['devtools.timeline','toplevel']});return null;}catch(e){return {err:String(e)};}}
async function PRE_TRACE_OFF(b,err){if(err)return err;try{return JSON.parse((await b.stopTracing()).toString());}catch(e){return {err:String(e)};}}
(async()=>{
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});

  // 0) 正式版的身分（jelly 0.1.0）：名字是《果凍彈彈》、沒有「試玩版」字樣、標題畫面有版本號；
  //    存檔寫在 jfgame.*；試玩版（jellyislands.*）的紀錄不讀、不改——正式版從全新紀錄開始
  {
    const proto=JSON.stringify({v:3,plays:5,sec:60,rooms:{r1:{tries:1,wins:1,best:3,fewest:1,replays:0,pops:0},r2:{tries:1,wins:1,best:3,fewest:1,replays:0,pops:0},r3:{tries:1,wins:1,best:3,fewest:1,replays:0,pops:0},r4:{tries:1,wins:1,best:3,fewest:1,replays:0,pops:0}},input:{screen:1,jelly:0,key:0}});
    const protoHub=JSON.stringify({v:1,at:'door',opened:3,pick:['fling'],hops:4,cleared:{fling:1},unlocked:{wind:1,door:1},got:{bow:1,leaf:1},seen:{bow:1,leaf:1},hat:'leaf'});
    const init=`try{if(!sessionStorage.getItem('pr')){sessionStorage.setItem('pr','1');localStorage.setItem('jellyislands.fling',${JSON.stringify(proto)});localStorage.setItem('jellyislands.hub',${JSON.stringify(protoHub)});localStorage.setItem('jellyislands.lang','zh-Hant');}}catch(e){}`;
    const p=await open(b,{width:412,height:915},'',{init});
    const t=await p.evaluate(()=>({title:document.getElementById('tTitle').textContent,sub:document.getElementById('tSub').textContent,doc:document.title,ver:document.getElementById('tVer').textContent,all:document.getElementById('ovStart').textContent,lang:document.documentElement.lang}));
    ok(t.title==='Wobble Isles'&&t.doc==='Wobble Isles'&&t.sub==='10 islands · 60 rooms'&&t.ver==='v'+BUILD&&!/prototype|試玩/i.test(t.all)&&t.lang==='en','title screen: Wobble Isles, version shown, no prototype wording, prototype language not used',JSON.stringify(t));
    await p.click('#bPlay');await toMapReady(p);
    const m=await p.evaluate(()=>({total:JI.total(),lw:JI.locked('wind'),ld:JI.locked('door'),at:JI.at,hat:JI.hat}));
    ok(m.total===0&&m.lw&&m.ld&&m.at==='fling'&&m.hat==='','prototype save is not read: fresh start',JSON.stringify(m));
    await p.evaluate(()=>JF.go(0,'fling'));await poll(p,()=>JI.cur==='fling'&&JF.key==='r1'&&JF.state.mode==='stuck');
    const won=await route(p,'r1');await p.click('#bMap');await toMapReady(p);
    await toggleLang(p);await poll(p,()=>document.getElementById('cName').textContent==='彈彈島');
    const k=await p.evaluate(()=>{const ks=[];for(let i=0;i<localStorage.length;i++)ks.push(localStorage.key(i));const J=x=>{try{return JSON.parse(localStorage.getItem(x))}catch(e){return null}};
      return {keys:ks.sort().join(),r1:(J('jfgame.fling')||{rooms:{}}).rooms.r1,hubAt:(J('jfgame.hub')||{}).at,lang:localStorage.getItem('jfgame.lang'),protoF:localStorage.getItem('jellyislands.fling'),protoH:localStorage.getItem('jellyislands.hub'),protoL:localStorage.getItem('jellyislands.lang'),zhTitle:document.getElementById('hRoom').textContent};});
    ok(!!won&&k.r1&&k.r1.best===3&&k.hubAt==='fling'&&k.lang==='zh-Hant'&&k.protoF===proto&&k.protoH===protoHub&&k.protoL==='zh-Hant'&&k.zhTitle==='果凍彈彈'&&/jfgame\.fling/.test(k.keys)&&/jfgame\.hub/.test(k.keys)&&p._errs.length===0,
      'progress saved under jfgame.*; prototype records untouched; zh title 果凍彈彈',JSON.stringify(k).slice(0,400));
    await p.context().close();
  }

  // 1) 各種螢幕 × 2 語言：標題、地圖（五座島在畫面內、不被卡片蓋住、名牌兩兩不重疊、主要按鈕不用捲就看得到、頂端按鈕不互相擠）、每座島的頂端列
  //    英文用全新紀錄（只有彈彈島開著：下一座名牌 🔒 0/4、更後面 🔒），中文用全部都開的紀錄；0.7.0 起再檢查島之間不重疊（ISLE_GAP）
  //    0.9.0：六座島（名牌、ISLE_GAP 都是 6 個），中文那一輪也進漂漂島看頂端列
  //    0.7.2 起 ISLE_GAP 也檢查每段跳石路至少 2 顆整顆露出來（不被名牌、卡片、HUD 蓋住）
  const VPS=[['phone-s',360,640],['pixel',412,915],['iphone',390,844],['tablet',768,1024],['desktop',1280,720],['landscape',844,390]];
  for(const lang of ['en','zh-Hant'])for(const [nm,w,h] of VPS){
    const p=await open(b,{width:w,height:h},'?lang='+lang,{unlock:lang!=='en'});
    // 標題畫面：按鈕夠大、在畫面內；版本號（v'+BUILD）看得到、在畫面內、不壓到任何按鈕或文字
    const t=await p.evaluate(()=>{const bs=[...document.querySelectorAll('#ovStart button')].map(e=>e.getBoundingClientRect()),v=document.getElementById('tVer'),vr=v.getBoundingClientRect();
      const others=[...document.querySelectorAll('#ovStart button,#ovStart h1,#ovStart p:not(#tVer)')].map(e=>e.getBoundingClientRect());
      const hit=others.some(r=>vr.left<r.right-1&&r.left<vr.right-1&&vr.top<r.bottom-1&&r.top<vr.bottom-1);
      return {min:Math.min(...bs.map(r=>Math.min(r.width,r.height))),inside:bs.every(r=>r.right<=innerWidth&&r.bottom<=innerHeight&&r.left>=0&&r.top>=0),
        ver:v.textContent,verOK:/^v\d+\.\d+\.\d+$/.test(v.textContent)&&vr.height>0&&vr.top>=0&&vr.bottom<=innerHeight&&!hit};});
    if(lang==='en')await p.screenshot({path:`${OUT}/title-${nm}.png`});
    await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(150);
    const m=await p.evaluate(()=>{const R=s=>document.querySelector(s).getBoundingClientRect(),J=x=>({left:x.left,top:x.top,right:x.right,bottom:x.bottom,width:x.width,height:x.height});
      // 0.8.0 地圖會捲：名牌／島「在畫面內、不被卡片蓋住」是捲到那座島時量（捲不動的畫面＝原地量）；名牌兩兩不重疊用同一個捲動位置量
      const c0=JI.cam.y,each=[...document.querySelectorAll('.isl-btn')].map(e=>{JI.camTo(e.dataset.isl);return [J(e.querySelector('.pill').getBoundingClientRect()),J(e.getBoundingClientRect())];});JI.camTo(c0);
      const card=J(R('#card')),go=J(R('#cGo')),pills=each.map(x=>x[0]),isl=each.map(x=>x[1]),now=[...document.querySelectorAll('.isl-btn .pill')].map(e=>J(e.getBoundingClientRect()));
      const hud=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent).map(e=>J(e.getBoundingClientRect())),rb=document.getElementById('bRoad');
      return {card,go,pills,isl,now,cam:JI.cam.max,hud,clip:rb.scrollWidth>rb.clientWidth+1,W:innerWidth,H:innerHeight,IR:JI.layout.IR,rooms:document.querySelectorAll('#cRooms button').length,tile:Math.min(...[...document.querySelectorAll('#cRooms button')].map(e=>{const r=e.getBoundingClientRect();return Math.min(r.width,r.height);})),
        lk:[...document.querySelectorAll('.isl-btn.locked')].map(e=>e.dataset.isl).join()};});
    const pairs=[];for(let i=0;i<m.now.length;i++)for(let j=i+1;j<m.now.length;j++)pairs.push(!overlap(m.now[i],m.now[j]));
    const hudPairs=[];for(let i=0;i<m.hud.length;i++)for(let j=i+1;j<m.hud.length;j++)hudPairs.push(!overlap(m.hud[i],m.hud[j]));
    const mapOK=m.pills.length===10&&m.pills.every(r=>inside(r,m.W,m.H)&&!overlap(r,m.card))&&pairs.every(Boolean)&&m.isl.every(r=>!overlap({left:r.left+r.width*0.2,right:r.right-r.width*0.2,top:r.top+r.height*0.2,bottom:r.bottom-r.height*0.2},m.card))
      &&inside(m.go,m.W,m.H)&&m.go.bottom<=m.card.bottom+0.5&&m.go.height>=44&&m.hud.length===4&&m.hud.every(r=>r.width>=44&&r.height>=44&&inside(r,m.W,m.H))&&hudPairs.every(Boolean)&&!m.clip&&m.rooms===6&&m.tile>=44
      &&m.lk===(lang==='en'?'loop,wind,door,cookie,drift,pipe,mirror,film,buddy':'');
    ok(t.min>=44&&t.inside&&t.verOK&&mapOK,`map ${nm} ${lang}`,JSON.stringify({ver:t.ver,verOK:t.verOK,IR:m.IR,cam:m.cam,go:Math.round(m.go.bottom),card:[Math.round(m.card.top),Math.round(m.card.bottom)],clip:m.clip,rooms:m.rooms,tile:Math.round(m.tile),hud:m.hud.length,locked:m.lk}));
    const gap=await p.evaluate(ISLE_GAP);
    ok(gap.n===10&&gap.bad.length===0,`map ${nm} ${lang}: ten islands, no island / name / stepping stone on top of another island, every stone path shows 2+ stones`,JSON.stringify(gap));
    if(lang==='en'||nm==='pixel')await p.screenshot({path:`${OUT}/map-${lang}-${nm}.png`});
    const u=lang==='en'?await open(b,{width:w,height:h},'?lang=en',{unlock:true}):p;if(u!==p){await u.click('#bPlay');await toMapReady(u);}   // 0.25.0：全新紀錄進不了圈圈島，頂端列用全部開著的紀錄量
    for(const id of lang==='en'?['fling','loop']:ISLES){
      await hop(u,id);
      await u.click('#cGo');await poll(u,id=>JI.flow==='isle'&&JI.cur===id,id);await u.waitForTimeout(120);
      const r=await u.evaluate(()=>{const btn=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect()),hs=document.getElementById('hStatus'),hr=document.getElementById('hRoom');
        return {n:btn.length,min:Math.min(...btn.map(r=>Math.min(r.width,r.height))),inside:btn.every(r=>r.right<=innerWidth&&r.left>=0),clip:hs.scrollWidth>hs.clientWidth+1||hr.scrollWidth>hr.clientWidth+1,isl:document.body.dataset.isl};});
      ok(r.n===3&&r.min>=44&&r.inside&&!r.clip&&r.isl===id,`HUD on ${id} ${nm} ${lang}`,JSON.stringify(r));   // 島上只有地圖鈕＋重來＋聲音（0.22.0；星星路按鈕只在地圖上）
      if(nm==='pixel'&&lang==='zh-Hant')await u.screenshot({path:`${OUT}/isle-${id}-${nm}.png`});
      await u.click('#bMap');await toMapReady(u);
    }
    p._errs.push(...(u===p?[]:u._errs));p._reqs.push(...(u===p?[]:u._reqs));if(u!==p)await u.context().close();
    ok(p._errs.length===0&&p._reqs.length===0,`no errors / no network ${nm} ${lang}`,JSON.stringify({e:p._errs.slice(0,2),r:p._reqs.slice(0,2)}));
    await p.context().close();
  }

  // 2) 全新紀錄，三座彈系島 18 間全部用求解器路線三星通關（每座最後一間「完成」回地圖）：
  //    0.7.0 餅乾島（第 5 座）六間也照路線三星 → 全破＋皇冠（★56）＋金色果凍（★72；0.28.0 起最後一個是 ★180 的彩虹果凍，第 50 節）
  //    造型一走到就戴上；過關面板有「離下一個造型還差幾顆」
  {
    const p=await open(b,{width:412,height:915},'?lang=zh-Hant',{seed:{'jfgame.hub':JSON.stringify({v:1,at:'fling',opened:0,pick:[],hops:0,cleared:{},unlocked:{wind:1,pipe:1,film:1},mapN:10,g:1})}});   // 0.25.0：這一節只玩彈系的六座島，要走得到就先開風車／糖管／果凍膜島；其他島照規則（前一座過 4 間）在路上開
   await p.click('#bPlay');await toMapReady(p);
    //   0.23.0：拿到的當下就在過關面板上說（造型馬上戴、島馬上開），回地圖只慶祝「全破」一件事，剛開的島名牌上有小紅點
    const plan=[['fling','leaf'],['wind','flower'],['door','prop'],['cookie','gold'],['pipe','gold'],['film','gold']];
    const Z=await p.evaluate(()=>JI.i18n.dict['zh-Hant']),LK=await p.evaluate(()=>JI.looks().map(l=>[l.k,l.n]));let hat0='';const freshW=new Set();
    let total=0;
    for(const [id,hat] of plan){
      if(id!=='fling')freshW.delete(id);await hop(p,id);ok(!(await p.evaluate(id=>JI.locked(id),id)),`${id} island is open when we get there`);
      await p.click('#cGo');await poll(p,id=>JI.flow==='isle'&&JI.cur===id&&JF.flow==='play',id);
      for(let i=0;i<6;i++){const key=SETS[id][i];
        await poll(p,([i,key])=>JF.room===i&&JF.key===key&&JF.state.mode==='stuck',[i,key]);
        const won=await route(p,key);total+=3;
        const s=await p.evaluate(()=>({got:JF.state.got,on:document.querySelectorAll('#sStars i.on').length,road:document.getElementById('sRoad').textContent,hud:document.getElementById('hRoom').textContent,hat:JI.hat}));const nw=await gotNew(p);
        const nx=[5,12,20,30,42,56,72,180].find(n=>n>total);const opens=i===3?[ISLES[ISLES.indexOf(id)+1]]:[],looks=LK.filter(([,n])=>n<=total&&n>total-3).map(([k])=>k);for(const k of opens)freshW.add(k);if(looks.length)hat0=looks[looks.length-1];
        const wNew=[...opens.map(k=>Z.opened+':'+Z[k]),...looks.map(k=>Z.newLook.replace('{0}',Z[k]))].join('|');
        const road=nx?'星星路：再 '+(nx-total)+' 顆 ★ 就有新造型':'星星路：造型全拿到了';   // 0.10.0：糖管島在 ★72 之後，星星路已經走完
        ok(won&&s.got===7&&s.on===3&&s.road===road&&nw===wNew&&s.hat===hat0&&s.hud===`第 ${i+1}/6 間`,`${id} room ${i+1} (${key}): 3-star route; new island / new look said and given right on the clear sheet`,JSON.stringify({...s,nw,wNew}));
        if(i===5&&(id==='door'||id==='cookie'))await p.screenshot({path:`${OUT}/fling-won-${id}6.png`});
        await p.click('#bNext');
      }
      const back=await poll(p,id=>JI.flow==='map'&&JI.cele&&JI.cele.id===id,id);
      const r=await p.evaluate(id=>({q:JI.celeQ,pill:document.querySelector('#i'+id[0].toUpperCase()+id.slice(1)+' .pill i').textContent,go:document.getElementById('cGo').textContent,cleared:JI.stats().cleared[id],rn:document.getElementById('rN').textContent,hat:JI.hat,fresh:JI.fresh.join(),dots:[...document.querySelectorAll('.isl-btn.new')].map(e=>e.id.slice(1).toLowerCase()).join()}),id);
      const q=r.q.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')).join(),wq=id+':clear',wf=[...freshW].join();
      const NEXTI={fling:'圈圈島 →',wind:'糖果門島 →',door:'餅乾島 →',cookie:'漂漂島 →',pipe:'鏡子島 →',film:'手牽手島 →'};   // 0.24.0：全破後大按鈕去石頭路上下一座開著、還沒玩完的島
      ok(back&&q===wq&&r.pill==='★ 18/18'&&r.go===NEXTI[id]&&r.cleared===1&&r.rn===`★ ${total}/180`&&r.hat===hat&&r.fresh===wf&&r.dots===wf,`${id} island cleared → one celebration on the map ("cleared"), flag, new looks worn; islands opened on the way carry a red dot until visited`,JSON.stringify({...r,q,wf}));
      if(id==='fling'){await p.waitForTimeout(500);await p.screenshot({path:`${OUT}/map-cleared-fling.png`});}
      await poll(p,()=>!JI.cele,null,20000);   // 0.12.0：16→20 秒（餅乾島全破那一次排五則）
    }
    await p.screenshot({path:`${OUT}/map-five-cleared.png`});
    // 再玩一次＝第 1 間、算重玩；這次不再慶祝（只有第一次全破）
    await hop(p,'fling');await p.click('#cRooms button');await poll(p,()=>JI.flow==='isle'&&JF.room===0&&JF.key==='r1');   // 0.24.0：全破的島重玩＝按第 1 格（大按鈕去下一座島）
    await route(p,'r1');await p.click('#bMap');await toMapReady(p);
    ok((await p.evaluate(()=>JF.stats().rooms.r1.replays))===1,'replay from the island card counted');
    await p.evaluate(()=>JF.go(5,'fling'));await poll(p,()=>JF.room===5&&JF.key==='b2'&&JF.state.mode==='stuck');
    await route(p,'b2');await p.click('#bNext');await toMapReady(p);
    ok(!(await p.evaluate(()=>JI.cele)),'finishing a cleared island again: no second celebration');
    ok(p._errs.length===0,'no errors during the fling-type runs',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 3) 圈圈島六間用真的滑鼠畫圈過關（軟糖凍住，逐顆比對：預覽亮起來的＝放手抓到的＝幾何上在圈裡的）
  //    0.3.0 起有步數上限：每一圈之前先等軟糖聚起來（同一套模擬往前推）。0.5.0 三顆星才過關：上限＝三星門檻，
  //    所以每一圈至少要抓「剩下的 ÷ 還能圈幾次」（無條件進位）才圈，六間都要三星
  {
    const p=await open(b,{width:412,height:915},'',{dsf:2,unlock:true});await p.click('#bPlay');await toMapReady(p);await hop(p,'loop');
    await p.click('#cGo');await poll(p,()=>JI.flow==='isle'&&GL.flow==='play');
    for(let i=0;i<6;i++){
      await poll(p,i=>GL.room===i&&GL.flow==='play',i);await p.waitForTimeout(2600);await p.evaluate(()=>GL.freeze(true));
      let guard=0,exact=0,loops=0;const log=[];
      while(guard++<16&&await p.evaluate(()=>GL.state.left>0)){
        const best=await p.evaluate(B=>{const K=Math.ceil(GL.state.left/Math.max(1,GL.limit-GL.loops));for(let i=0;i<300;i++){const b=eval(B);if(b&&b.ids.length>=K)return b;GL.advance(0.1);}return eval(B);},BEST);if(!best)break;
        const pv=await mouseCircle(p,best.x,best.y,best.R);await poll(p,()=>!GL.drawing);
        const last=await p.evaluate(()=>GL.lastLoop);loops++;
        if(pv&&pv.ok&&last.caught===best.ids.length&&[...pv.caught].sort().join()===[...best.ids].sort().join())exact++;log.push([best.ids.length,pv&&pv.caught.length,last.caught]);
      }
      await p.evaluate(()=>GL.freeze(false));
      const won=await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
      const s=await p.evaluate(()=>({limit:GL.limit,loops:GL.loops,stars:document.querySelectorAll('#sStars i.on').length,want:GLCORE.starsFor(GL.def,GL.loops),road:document.getElementById('sRoad').textContent,hud:document.getElementById('hRoom').textContent}));
      ok(won&&exact===loops&&s.limit>0&&s.loops<=s.limit&&s.stars===3&&s.want===3&&s.road.length>0&&s.hud.startsWith(`Room ${i+1}/6`),`loop room ${i+1}: real mouse, preview = catch`,JSON.stringify({log,...s}));
      if(i===0)await p.screenshot({path:`${OUT}/loop-won1.png`});
      await p.click('#bNext');
    }
    const back=await poll(p,()=>JI.flow==='map'&&JI.cele&&JI.cele.id==='loop');
    const r=await p.evaluate(()=>({stars:JI.stars('loop'),cleared:JI.stats().cleared,input:GL.stats().input}));
    ok(back&&r.cleared.loop===1&&r.stars===18&&r.input.mouse>=6,'loop island cleared → map celebrates',JSON.stringify(r));
    ok(p._errs.length===0,'no errors during loop run',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 4) 地圖＝暫停：島上玩到一半回地圖，卡片變「繼續第 N 間」、按了接著玩（狀態不變）；點房間清單＝重新開始那一間
  //    三座彈系島共用同一套引擎，但各自記得停在哪（彈彈島停在第 1 間、風車島停在第 2 間，互不干擾）
  //    （0.4.0 起房間依序解鎖：先在紀錄裡把風車島第 1 間記成過關，第 2 間才點得進去）
  {
    const seedW1=`try{if(!sessionStorage.getItem('w1')){sessionStorage.setItem('w1','1');localStorage.setItem('jfgame.fling',JSON.stringify({v:3,plays:1,sec:0,rooms:{r5:{tries:1,wins:1,best:3,fewest:2,replays:0,pops:0}},input:{screen:0,jelly:0,key:0}}));}}catch(e){}`;
    const p=await open(b,{width:390,height:844},'?lang=zh-Hant',{unlock:true,init:seedW1});await p.click('#bPlay');await toMapReady(p);
    await p.click('#cGo');await poll(p,()=>JI.flow==='isle'&&JF.state&&JF.state.mode==='stuck');
    await p.evaluate(()=>JF.shoot(272,0.9));await waitRest(p);
    const s0=await p.evaluate(()=>({l:JF.state.launches,x:Math.round(JF.state.x),y:Math.round(JF.state.y)}));
    await p.click('#bMap');await toMapReady(p);
    const go=await p.textContent('#cGo');
    await hop(p,'loop');await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');await p.evaluate(()=>GL.freeze(true));
    const best=await p.evaluate(BEST);await mouseCircle(p,best.x,best.y,best.R);await poll(p,()=>!GL.drawing);
    const g0=await p.evaluate(()=>({loops:GL.loops,left:GL.state.left}));
    await p.click('#bMap');await toMapReady(p);const go2=await p.textContent('#cGo');
    await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');
    const g1=await p.evaluate(()=>({loops:GL.loops,left:GL.state.left}));
    // 風車島：從房間磚進第 2 間、彈一下、回地圖
    await p.click('#bMap');await toMapReady(p);await hop(p,'wind');await p.click('#cRooms button:nth-child(2)');await poll(p,()=>JI.cur==='wind'&&JF.key==='r6'&&JF.state.mode==='stuck');
    await p.evaluate(()=>JF.shoot(243,0.6));await waitRest(p);
    const w0=await p.evaluate(()=>({k:JF.key,l:JF.state.launches,x:Math.round(JF.state.x),y:Math.round(JF.state.y)}));
    await p.click('#bMap');await toMapReady(p);const go3=await p.textContent('#cGo');
    await hop(p,'fling');const go4=await p.textContent('#cGo');await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.flow==='play');
    const s1=await p.evaluate(()=>({l:JF.state.launches,x:Math.round(JF.state.x),y:Math.round(JF.state.y)})),k1=await p.evaluate(()=>JF.key);
    await p.click('#bMap');await toMapReady(p);await hop(p,'wind');await p.click('#cGo');await poll(p,()=>JI.cur==='wind'&&JF.flow==='play');
    const w1=await p.evaluate(()=>({k:JF.key,l:JF.state.launches,x:Math.round(JF.state.x),y:Math.round(JF.state.y)}));
    ok(go==='繼續第 1 間'&&go2==='繼續第 1 間'&&go3==='繼續第 2 間'&&go4==='繼續第 1 間'&&k1==='r1'&&JSON.stringify(s0)===JSON.stringify(s1)&&JSON.stringify(g0)===JSON.stringify(g1)&&g0.loops===1&&JSON.stringify(w0)===JSON.stringify(w1)&&w0.l===1,
      'map = pause: every island resumes where it was (fling and wind share an engine)',JSON.stringify({go,go2,go3,go4,s0,s1,g0,g1,w0,w1}));
    await p.click('#bMap');await toMapReady(p);await hop(p,'fling');await p.click('#cRooms button:nth-child(1)');await poll(p,()=>JI.cur==='fling'&&JF.flow==='play');
    ok((await p.evaluate(()=>JF.state.launches))===0,'room tile starts that room fresh');
    // 剛過關、結算面板還沒跳出來就回地圖：一樣記成過關
    await p.evaluate(()=>JF.shoot(272,0.9));await waitRest(p);await p.evaluate(()=>JF.shoot(280,0.72));
    await poll(p,()=>JF.state.mode==='won',null,8000);await p.click('#bMap');await toMapReady(p);
    ok(await p.evaluate(()=>JF.stats().rooms.r1.wins===1&&document.getElementById('cGo').textContent==='開始第 2 間'),'leaving right after the win still records it');
    ok(p._errs.length===0,'no errors in pause/resume',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 5) 誰吃輸入：地圖上拖／畫都沒反應；彈彈島上畫圈不會畫出線；圈圈島上拖不會發射；鍵盤只給目前的島
  {
    const p=await open(b,{width:412,height:915},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    const drag=async(x0,y0,x1,y1)=>{await p.mouse.move(x0,y0);await p.mouse.down();for(let k=1;k<=10;k++)await p.mouse.move(x0+(x1-x0)*k/10,y0+(y1-y0)*k/10);await p.mouse.up();await p.waitForTimeout(150);};
    await drag(200,150,120,300);await p.keyboard.press('r');await p.keyboard.press('m');
    const m=await p.evaluate(()=>({jf:JF.stats().input,gl:GL.stats().input,flow:JI.flow}));
    ok(m.flow==='map'&&m.jf.screen===0&&m.gl.mouse===0,'map ignores drags and keys',JSON.stringify(m));
    await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.state.mode==='stuck');
    const c=await p.evaluate(()=>GL.toScreen(180,240));
    for(let k=0;k<24;k++){if(k===0){await p.mouse.move(c.x+60,c.y);await p.mouse.down();}else await p.mouse.move(c.x+60*Math.cos(k/24*6.1),c.y+60*Math.sin(k/24*6.1));}
    const mid=await p.evaluate(()=>({glLine:!!GL.line,glDrawing:GL.drawing}));await p.mouse.up();await waitRest(p);
    const f=await p.evaluate(()=>({launch:JF.state.launches,gl:GL.stats().rooms[0].loops}));
    ok(!mid.glLine&&!mid.glDrawing&&f.gl===0,'on fling island the loop island does not draw',JSON.stringify({mid,f}));
    await p.click('#bMap');await toMapReady(p);await hop(p,'loop');await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');
    const l0=await p.evaluate(()=>JF.state.launches);
    await drag(200,500,140,700);await p.keyboard.press('ArrowLeft');await p.keyboard.press('Space');
    const l1=await p.evaluate(()=>({jf:JF.state.launches,jfFlow:JF.flow,isle:ISLANDS.fling.flow,glLoops:GL.stats().rooms[0].loops}));
    // 彈彈島的停在哪記在島身上（ISLANDS.fling.flow＝paused），共用的彈系引擎本身閒著（JF.flow＝idle）
    ok(l1.jf===l0&&l1.jfFlow==='idle'&&l1.isle==='paused','on loop island the fling island does not launch',JSON.stringify({l0,l1}));
    await p.keyboard.press('m');await toMapReady(p);ok(true,'M key goes back to the map');
    ok(p._errs.length===0,'no errors in input isolation',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 6) 聲音：一次只有一套引擎在跑（彈系三座島共用一套）；音樂／音效開關全部一起；切到背景都停、回來只有目前那套繼續
  //   「切換之後音樂跟得上拍子」2026-12-20 改（測試：高負載下不再假紅）。以前看引擎從按「開始」起累計的 stats().late===0，高負載時會算進兩種跟切換無關的「晚」：
  //     ① 開機那一下（12 支平行 24 次裡 22 次）：按「開始」才建 AudioContext、音樂排在 0.15 秒後，同一下還要當場算 ui 音、畫地圖，主執行緒 >180 ms 才輪到第一次 tick
  //        → 從「切換之前」才開始數；開機那一下照樣印在 JSON（startLate）。CPU 節流 4～6 倍單獨跑也會發生＝遊戲端的事，已回報製作人，不在這一項的範圍
  //        → 0.12.1 修好了（還一格都沒排就落後時，起點整首往後挪、不跳小節；不算 late，所以 startLate 會是 0），第 37 節用放大的落差確定性地釘住。這一節的規則沒有改
  //     ② 切換之後主執行緒整條被卡住 ≥160 ms（同批 24 次裡 1 次，卡 196 ms）。所以同一頁另外放一個獨立的 10 ms 探針計時器量主執行緒：
  //        排程器晚掉的那段時間裡，探針也停了 ≥100 ms，而且排程器晚掉的量（behind＝那一次 tick 前 -stats().ahead）不超過探針停的時間＋30 ms
  //        ＝ 晚多少都是機器沒給 CPU 造成的，不算排程器的錯；探針一直在跑、或晚掉的量比卡住的時間還多 ＝ 真的 bug（停住時音訊時鐘沒停、計時器沒接上…）→ FAIL
  //     ③ 這一種不放水（遊戲端的事，已回報製作人）：resume() 之後音訊時鐘先走，ctx.state 要等主執行緒輪到一個工作才變 running；引擎的 tick 看到 state!=='running' 就不排。
  //        主執行緒很塞時這段落差 40～120 ms，比排程器手上剩的量還多 → 跳到下一個小節線（最多 2.1 秒沒音樂）。照樣 FAIL；JSON 裡 stateLag＝state 還寫 suspended 時時鐘已經走了幾 ms
  //        （注入 400 ms 落差驗過：原版 FAIL、stateLag 400；臨時副本把 tick 改成只擋 'closed' 就 PASS）。12 支平行＋燒 CPU（平均負載 18～28）約 3/100 次會碰到
  //        → 0.11.1 修好了（兩套引擎的 tick 只擋 'closed'），第 31 節用放大的落差確定性地釘住。這一節的規則沒有改：這種 late 再出現就是迴歸
  //     量的工具也驗：包在遊戲 25 ms 排程計時器外面記下每一次 late 增加，記到的總數要等於 stats().late（沒漏記）；回來之後彈系引擎真的又 tick 了 ≥40 次
  {
    const P6=`(()=>{const W=window,si=W.setInterval.bind(W),P=W.__p6={ev:[],probe:[],n:{},lastLate:0,lastT:0};let k=0;
      const st=()=>{const A=W.JFAUDIO;return A&&A.stats();};
      W.setInterval=function(fn,ms,...r){if(ms!==25||typeof fn!=='function')return si(fn,ms,...r);const id=k++;let prev=0,b0=null,b1=null;P.n[id]=0;
        return si(function(){const t=performance.now(),s0=st(),l0=s0?s0.late:0;
          let lag=0;if(s0&&s0.state!=='running'){if(b0===null)b0=s0.ahead;b1=s0.ahead;}else if(b0!==null){lag=Math.round(b0-b1);b0=b1=null;}
          if(l0>P.lastLate)P.ev.push({t,from:P.lastT,d:l0-P.lastLate,kind:'between',behind:null,lag});
          const res=fn.apply(this,arguments),s1=st(),l1=s1?s1.late:0;if(l1>l0)P.ev.push({t,from:prev||t,d:l1-l0,kind:'tick',behind:-s0.ahead,lag});
          P.lastLate=l1;P.lastT=t;prev=t;P.n[id]++;return res;},ms,...r);};
      let last=performance.now();si(()=>{const t=performance.now();if(t-last>=50)P.probe.push([last,t]);last=t;},10);})();`;
    const p=await open(b,{width:412,height:915},'?dev=1',{unlock:true,init:P6});
    const a0=await p.evaluate(()=>JI.audio());
    await p.click('#bPlay');await toMapReady(p);const a1=await poll(p,()=>{const a=JI.audio();return a.fling.state==='running'&&a;});
    // 切換之前：彈系引擎（這時唯一的排程計時器）至少 tick 過 3 次＝開機那一下已經過去；而且排程器在正常往前排（下一格在 450 ms 內：ahead ≤ 450）。
    //   開機那一下晚了的話，引擎會跳到下一個小節線（最多 2.2 秒後才有下一格）；在那段空檔裡切換，「停住時時鐘沒停」這種 bug 會被空檔蓋掉、量不到（弄壞版實測過）
    const t0=await poll(p,()=>{const P=window.__p6,ids=P?Object.keys(P.n):[],s=JFAUDIO.stats();return ids.length&&ids.every(i=>P.n[i]>=3)&&s&&s.ahead<=450&&{T:performance.now(),late:s.late,ids,ahead:s.ahead};},null,15000);
    await p.click('#iLoop');const mid=await p.evaluate(()=>JI.audio());await poll(p,()=>JI.flow==='map');
    const a2=await poll(p,()=>{const a=JI.audio();return a.loop.state==='running'&&a.fling.state==='suspended'&&a;});
    ok(!a0.fling.started&&!a0.loop.started&&a1&&!a1.loop.started&&mid.fling.held&&a2,'one engine at a time (title → map → hop)',JSON.stringify({a1,a2}));
    await allSnd(p);
    const tg=await p.evaluate(()=>({f:[JFAUDIO.stats()],l:GLAUDIO.stats()}));
    await p.click('#cGo');await poll(p,()=>JI.cur==='loop');
    const st=await p.evaluate(()=>({l:GLAUDIO.stats(),btn:!!document.getElementById('bSnd').offsetParent}));
    ok(st.l.musicOn===false&&st.l.sfxOn===false&&st.btn,'"mute everything" on the map reaches the island engine; the sound button is there in the room too',JSON.stringify({m:st.l.musicOn,s:st.l.sfxOn}));
    await p.click('#bMap');await toMapReady(p);await allSnd(p);
    await hop(p,'fling');await p.click('#cGo');await poll(p,()=>JI.cur==='fling');
    const f=await p.evaluate(()=>JFAUDIO.stats());
    ok(f.musicOn&&f.sfxOn,'turning the sound back on reaches the other engine too');
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    const h=await poll(p,()=>{const a=JI.audio();return a.fling.state==='suspended'&&a.loop.state==='suspended'&&a;},null,3000);
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    const v=await poll(p,()=>{const a=JI.audio();return a.fling.state==='running'&&a;},null,3000);await p.waitForTimeout(400);
    const v2=await p.evaluate(()=>JI.audio());
    ok(h&&v&&v2.loop.state==='suspended','hidden tab: both stop; back: only the current island resumes',JSON.stringify(v2));
    // 回來之後讓音樂走一段：至少 1.5 秒，而且彈系引擎又 tick 了 ≥40 次（CPU 忙時 1.5 秒可能沒幾次 tick）
    const fid=t0?t0.ids:[],nv=await p.evaluate(F=>F.reduce((a,i)=>a+__p6.n[i],0),fid);await p.waitForTimeout(1500);
    const ticked=await poll(p,([F,n])=>F.length&&F.reduce((a,i)=>a+__p6.n[i],0)>=n+40,[fid,nv],15000);
    const s=await p.evaluate(()=>JFAUDIO.stats()),pr=await p.evaluate(()=>window.__p6&&{ev:__p6.ev,probe:__p6.probe});
    const ev=pr?pr.ev:[],after=t0?ev.filter(e=>e.t>=t0.T):[];
    // 每一次「切換之後的 late」：排程器上一次被叫到 → 晚掉的這一次之間，探針最長停了多久（跟那段時間重疊的部分）
    const why=after.map(e=>({kind:e.kind,d:e.d,win:Math.round(e.t-e.from),behind:e.behind,stateLag:e.lag,stall:Math.round(Math.max(0,...pr.probe.map(([a,z])=>Math.min(z,e.t)-Math.max(a,e.from))))}));
    const bad=why.filter(e=>e.stall<100||e.behind!==null&&e.behind>e.stall+30),seen=ev.reduce((a,e)=>a+e.d,0);
    ok(!!t0&&!!ticked&&seen===s.late&&bad.length===0&&s.skipped===0&&s.bars>=1,'fling music keeps time after switching',
      JSON.stringify({startLate:t0&&t0.late,aheadAtSwitch:t0&&t0.ahead,lateAfter:t0?s.late-t0.late:null,stalls:why,recorded:seen,late:s.late,skip:s.skipped,voicesPeak:s.peak,bars:s.bars,ticked:!!ticked}));   // stats().peak 是同時發聲數，不是音量
    // 圈圈島 → 風車島：彈系的引擎醒來（風車島跟彈彈島同一套）、圈圈島的停
    await p.click('#bMap');await toMapReady(p);await hop(p,'loop');await poll(p,()=>JI.audio().loop.state==='running');
    await hop(p,'wind');const wa=await poll(p,()=>{const a=JI.audio();return a.wind.state==='running'&&a.loop.state==='suspended'&&a;},null,3000);
    await p.click('#cGo');await poll(p,()=>JI.cur==='wind');const wb=await p.evaluate(()=>JI.audio());
    ok(wa&&wa.wind.started&&wa.door.started&&wa.fling.state==='running'&&wb.wind.state==='running'&&wb.loop.state==='suspended','windmill island wakes the shared fling engine, loop engine rests',JSON.stringify(wb));
    ok(p._errs.length===0,'no errors in audio switching',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 7) 紀錄：重新整理後星星、旗子、語言都在；每次打開第一座進的島有記下來（「沒人要求時會自己打開哪一個」）
  {
    const ctx=await b.newContext({viewport:{width:412,height:915}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.goto('file://'+path.join(OUT,'blank.html'));await p.evaluate(h=>localStorage.setItem('jfgame.hub',h),JSON.stringify({v:1,at:'fling',opened:0,pick:[],hops:0,cleared:{},mapN:10,g:1,unlocked:{loop:1}}));   // 0.25.0：圈圈島先開著，不然第一座只能是彈彈島
    await p.goto(HTML);await poll(p,()=>!!window.JI);
    await toggleLang(p,'#bLangT');await p.click('#bPlay');await toMapReady(p);await hop(p,'loop');await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');
    await p.evaluate(()=>GL.freeze(true));
    for(let k=0;k<6&&await p.evaluate(()=>GL.state.left>0&&GL.flow==='play');k++){const best=await p.evaluate(B=>{const K=Math.ceil(GL.state.left/Math.max(1,GL.limit-GL.loops));for(let i=0;i<300;i++){const b=eval(B);if(b&&b.ids.length>=K)return b;GL.advance(0.1);}return eval(B);},BEST);if(!best)break;await mouseCircle(p,best.x,best.y,best.R);await poll(p,()=>!GL.drawing);}
    await poll(p,()=>GL.flow==='won');await p.click('#bMap');await toMapReady(p);
    const before=await p.evaluate(()=>({stars:JI.stars('loop')}));
    await p.reload();await poll(p,()=>!!window.JI);
    const r=await p.evaluate(()=>({lang:document.documentElement.lang,play:document.getElementById('bPlay').textContent,at:JI.at,stars:JI.stars('loop')}));
    await p.click('#bPlay');await toMapReady(p);await hop(p,'fling');await p.click('#cGo');await poll(p,()=>JI.cur==='fling');await p.click('#bMap');await toMapReady(p);
    const h=await p.evaluate(()=>({...JI.stats(),notesEl:document.querySelectorAll('#notes').length}));
    // 0.14.0：試玩紀錄只在開發模式（?dev=1）顯示 → 一般玩家這一頁沒有 #notes；「顯示出來的字」改在同一份紀錄（同一個 context）打開 ?dev=1 的那一頁看。
    //   卡片要到地圖才畫，所以那一頁要按「開始」＝opened 多 1（2→3），pick／hops 不變（沒進島、沒跳島）
    const q=await ctx.newPage();q.on('pageerror',e=>errs.push(e.message));await q.goto(HTML+'?dev=1');await poll(q,()=>!!window.JI);await q.click('#bPlay');await toMapReady(q);
    const dn=await q.evaluate(()=>{const n=document.getElementById('notes');return n?n.textContent:'';});
    ok(r.lang==='zh-Hant'&&r.play==='開始'&&r.at==='loop'&&r.stars===before.stars&&r.stars>=1,'reload keeps language, stars and where the hero stands',JSON.stringify(r));
    ok(h.opened===2&&JSON.stringify(h.pick)==='["loop","fling"]'&&h.hops===2&&h.notesEl===0&&dn.includes('開了 3 次 · 每次第一座進的島：圈圈、彈彈 · 在島之間跳了 2 次'),'first island per session is recorded; shown in the playtest notes only in dev mode (0.14.0: a player\'s card has no #notes)',JSON.stringify({opened:h.opened,pick:h.pick,hops:h.hops,notesEl:h.notesEl,dev:dn.split('\n')[0]}));
    await q.screenshot({path:`${OUT}/map-notes.png`});
    ok(errs.length===0,'no errors across reload',JSON.stringify(errs));
    await ctx.close();
  }

  // 8) 跳島：點自己所在的島＝跳一下不換島；跳的途中按「開始」不會進島；連點另一座島只跳一次
  {
    const p=await open(b,{width:412,height:915},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    await p.click('#iFling');await p.waitForTimeout(100);const same=await p.evaluate(()=>({flow:JI.flow,at:JI.at,hops:JI.stats().hops}));
    // 同一個 tick 裡連點兩下、再按「開始」（不受機器忙碌影響）
    const {during,after}=await p.evaluate(()=>{const $=id=>document.getElementById(id);$('iLoop').click();$('iLoop').click();const during=JI.flow;$('cGo').click();return {during,after:{flow:JI.flow,cur:JI.cur}};});
    await toMapReady(p);const h=await p.evaluate(()=>({at:JI.at,hops:JI.stats().hops,card:document.getElementById('card').dataset.isl,here:document.querySelector('#iLoop').classList.contains('here')}));
    ok(same.flow==='map'&&same.at==='fling'&&same.hops===0&&during==='hop'&&after.flow==='hop'&&after.cur===null&&h.at==='loop'&&h.hops===1&&h.card==='loop'&&h.here,'hop rules',JSON.stringify({same,during,after,h}));
    await p.click('#iFling');await p.waitForTimeout(300);await p.screenshot({path:`${OUT}/hop-mid.png`});await toMapReady(p);
    ok(p._errs.length===0,'no errors in hops',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 9) 兩座島的聲音引擎離線各算 6 秒：有聲音、不爆音（只加了 hold，確認沒有弄壞）
  {
    const p=await open(b,{width:390,height:844});
    const r=await p.evaluate(async()=>{const out={};for(const [k,A] of [['fling',JFAUDIO],['loop',GLAUDIO]]){const {buf}=await A.render(6);let pk=0,s=0;const d=buf.getChannelData(0);for(const v of d){pk=Math.max(pk,Math.abs(v));s+=v*v;}out[k]={peak:+pk.toFixed(3),rms:+Math.sqrt(s/d.length).toFixed(4)};}return out;});
    ok(r.fling.peak>0.05&&r.fling.peak<1&&r.loop.peak>0.05&&r.loop.peak<1,'both engines render music offline',JSON.stringify(r));
    await p.context().close();
  }

  // 11) 開島（0.25.0 起：前一座過 4 間才開下一座；0.24.0 以前是看總星數、圈圈島一開始就開著）：全新紀錄只有彈彈島開著——
  //     下一座的名牌寫「🔒 0/4」、更後面只有鎖頭；卡片說去哪座島過 4 間、進不去、大按鈕帶你去現在該玩的島；
  //     第 4 間過關的面板上就說圈圈島開了；造型走到也一起說；重新整理後不再慶祝
  {
    const p=await open(b,{width:412,height:915},'?lang=zh-Hant');await p.click('#bPlay');await toMapReady(p);
    const PL=()=>p.evaluate(()=>JI.layout.ids.map(i=>document.querySelector('.isl-btn[data-isl="'+i+'"] .pill i').textContent).join('|')),pl0=await PL();
    const r0=await p.evaluate(()=>({lk:JI.layout.ids.filter(i=>JI.locked(i)).join(),rule:JI.rule.rooms}));
    await hop(p,'loop');
    const CD=()=>p.evaluate(()=>({how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,tiles:getComputedStyle(document.getElementById('cRooms')).display,locked:document.getElementById('card').classList.contains('locked')}));
    const c=await CD();await p.waitForTimeout(300);await p.screenshot({path:`${OUT}/map-locked-loop.png`});
    await p.evaluate(()=>{JI.enter('loop',0);GL.go(0);});await frames(p,5);const f=await p.evaluate(()=>({flow:JI.flow,cur:JI.cur,saved:localStorage.getItem('jfgame.loop')}));
    if(f.flow==='isle')await p.evaluate(()=>JI.toMap());   // 擋不住的話先回地圖，讓後面的檢查照常跑完（不要整支當掉）
    await hop(p,'wind');const cw=await CD();   // 隔一座的島：說的是「在圈圈島過 4 間」，但按鈕帶你去現在開著的彈彈島
    await p.click('#cGo');const h=await poll(p,()=>JI.flow==='map'&&JI.at==='fling',null,4000);
    ok(pl0==='★ 0/18|🔒 0/4|🔒|🔒|🔒|🔒|🔒|🔒|🔒|🔒'&&r0.lk==='loop,wind,door,cookie,drift,pipe,mirror,film,buddy'&&r0.rule===4&&c.how===LOCKHOWZ('彈彈島',0)&&c.go==='去彈彈島'&&c.tiles==='none'&&c.locked&&f.flow==='map'&&f.cur===null&&f.saved===null
      &&cw.how===LOCKHOWZ('圈圈島',0)&&cw.go==='去彈彈島'&&cw.locked&&h,
      'fresh save: only Fling Island is open; the next island shows 0/4, the card explains, cannot enter, big button takes you to the island to play',JSON.stringify({pl0,r0,c,cw,f}));
    // 3 間：還沒開，只走到蝴蝶結（★5）
    await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.key==='r1'&&JF.state.mode==='stuck');
    let r1n=null;for(const key of ['r1','r2','r3']){await poll(p,key=>JF.key===key&&JF.state.mode==='stuck',key);await route(p,key);if(key==='r2')r1n=await gotNew(p);if(key!=='r3')await p.click('#bNext');}
    await p.click('#bMap');await toMapReady(p);
    const r1=await p.evaluate(()=>({q:JI.celeQ.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')),lk:JI.locked('loop'),hat:JI.hat})),pl1=await PL();
    await hop(p,'loop');const how=await p.textContent('#cHow');await poll(p,()=>!JI.cele,null,8000);
    ok(r1.q.join()===''&&r1n==='新造型：蝴蝶結！'&&r1.lk&&r1.hat==='bow'&&how===LOCKHOWZ('彈彈島',3)&&pl1.startsWith('★ 9/18|🔒 3/4|🔒|'),'3 rooms: Loop Island still locked, 3/4 on the pill and the card; the bow (★5) was announced on the clear sheet of room 2 and is worn, nothing left over for the map',JSON.stringify({...r1,r1n,how,pl1}));
    // 第 4 間：過關面板上就說「新的島＋小嫩芽（★12）」；回地圖沒有補播，圈圈島名牌上有小紅點，風車島變成 0/4
    await hop(p,'fling');await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.key==='r4'&&JF.state.mode==='stuck');await route(p,'r4');const r2n=await gotNew(p);
    await p.click('#bMap');await toMapReady(p);
    const r2=await p.evaluate(()=>({dot:document.getElementById('iLoop').classList.contains('new'),lab:document.getElementById('iLoop').getAttribute('aria-label'),q:JI.celeQ.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')),lk:JI.locked('loop'),lw:JI.locked('wind'),hat:JI.hat})),pl2=await PL();
    await p.waitForTimeout(700);await p.screenshot({path:`${OUT}/map-loop-opens.png`});
    await poll(p,()=>!JI.cele,null,8000);await hop(p,'loop');
    const c2=await p.evaluate(()=>({go:document.getElementById('cGo').textContent,tiles:document.querySelectorAll('#cRooms button').length,locked:document.getElementById('card').classList.contains('locked'),dot2:document.getElementById('iLoop').classList.contains('new')}));
    ok(r2.q.join()===''&&r2n==='新的島打開了！:圈圈島|新造型：小嫩芽！'&&r2.dot&&r2.lab==='圈圈島 ★ 0/18 · 新的島打開了！'&&!c2.dot2&&!r2.lk&&r2.lw&&pl2.startsWith('★ 12/18|★ 0/18|🔒 0/4|🔒|')&&r2.hat==='leaf'&&c2.go==='開始第 1 間'&&c2.tiles===6&&!c2.locked,'4th room: the clear sheet says Loop Island opened and the sprout is yours; on the map no late celebration, a red dot on the new island until you hop there, the island after it now shows 0/4',JSON.stringify({r2n,pl2,...r2,...c2}));
    await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(200);
    const r3=await p.evaluate(()=>({cele:JI.cele,lk:JI.locked('loop'),lw:JI.locked('wind'),hat:JI.hat,got:JI.looks().filter(l=>l.got).map(l=>l.k).join()}));
    ok(!r3.cele&&!r3.lk&&r3.lw&&r3.hat==='leaf'&&r3.got==='bow,leaf','after reload: no repeat celebration, island stays open, look kept',JSON.stringify(r3));
    ok(p._errs.length===0,'no errors around opening islands',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 12) 星星路：一開始就看得到全部造型和要幾顆星（不是抽獎、不用錢、不會過期）；還沒走到的點了不會戴上；
  //     舊紀錄已經走到的造型不補慶祝，按鈕亮小紅點，打開看過就熄；戴上的造型畫在地圖上的英雄和島上的果凍頭上，重新整理還在
  {
    const p=await open(b,{width:412,height:915},'?lang=zh-Hant',{dsf:2});await p.click('#bPlay');await toMapReady(p);
    const r0=await p.evaluate(()=>({rn:document.getElementById('rN').textContent,nw:document.getElementById('bRoad').classList.contains('new'),hat:JI.hat}));
    await p.click('#bRoad');await poll(p,()=>JI.road);
    const pan=await p.evaluate(()=>{const bs=[...document.querySelectorAll('#rLooks button')],box=document.querySelector('#road .box').getBoundingClientRect();
      return {n:bs.length,lk:bs.filter(e=>e.classList.contains('lk')).length,on:bs.filter(e=>e.classList.contains('on')).map(e=>e.dataset.look).join(),next:document.getElementById('rNext').textContent,marks:document.querySelectorAll('#rBar b').length,
        min:Math.min(...bs.map(e=>{const r=e.getBoundingClientRect();return Math.min(r.width,r.height);})),inV:box.top>=0&&box.bottom<=innerHeight&&box.left>=0&&box.right<=innerWidth,need:bs.map(e=>e.querySelector('small').textContent).join('|')};});
    await p.screenshot({path:`${OUT}/road-empty.png`});
    await p.click('#rLooks button[data-look=crown]');const h1=await p.evaluate(()=>JI.hat);
    await p.evaluate(()=>JI.hopTo('loop'));const at=await p.evaluate(()=>JI.at);   // 面板開著：地圖不動
    await p.keyboard.press('Escape');const closed=await poll(p,()=>!JI.road);
    ok(r0.rn==='★ 0/180'&&!r0.nw&&r0.hat===''&&pan.n===9&&pan.lk===8&&pan.on==='plain'&&pan.next==='下一個造型在 ★ 5，還差 5 顆'&&pan.marks===8&&pan.min>=44&&pan.inV
      &&pan.need==='戴著|★ 5|★ 12|★ 20|★ 30|★ 42|★ 56|★ 72|★ 180'&&h1===''&&at==='fling'&&closed,'star road: every look and its ★ visible from the start; locked looks cannot be worn',JSON.stringify({r0,pan,h1,at}));
    await p.context().close();
  }
  {
    // 舊紀錄用 o.seed 放（0.7.2 後）：原本用 init script 在頁面一開始讀 sessionStorage、寫 localStorage，第三輪偶爾整頁看到「空的另一份」localStorage，
    //   下面「重新整理後還在」會紅（dur:false；0.6.0、0.7.2 各紅過一次，單獨重跑都綠）。見 open() 的 o.seed 說明
    const seed={'jfgame.fling':JSON.stringify({v:3,plays:1,sec:0,rooms:{r1:{best:3,wins:1},r2:{best:3,wins:1},r3:{best:3,wins:1},r4:{best:3,wins:1}},input:{screen:0,jelly:0,key:0}})};
    const p=await open(b,{width:412,height:915},'?lang=zh-Hant',{dsf:2,seed});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(200);
    const r0=await p.evaluate(()=>({nw:document.getElementById('bRoad').classList.contains('new'),cele:JI.cele,looks:JI.looks().filter(l=>l.got).map(l=>l.k+(l.seen?'+':'')).join(),hat:JI.hat,label:document.getElementById('bRoad').getAttribute('aria-label')}));
    await p.screenshot({path:`${OUT}/map-road-badge.png`});
    // 地圖上英雄頭頂上方那一塊（不含身體：呼吸會讓頭頂上下動 0.04r）：同一個造型隔一下 vs 換戴小嫩芽
    const L=await p.evaluate(()=>{const l=JI.layout,g=JI.geo,r=Math.max(12,Math.min(30,l.IR*0.26)),x=l.pos.fling.x+l.IR*g.SPOT.fling[0],y=l.pos.fling.y+l.IR*g.SPOT.fling[1];return {x:x-r,y:y-r*1.9,w:r*2,h:r*0.8,r};});
    const a1=await still(p,L);await p.waitForTimeout(350);const a2=await grab(p,L);
    await p.click('#bRoad');await poll(p,()=>JI.road);
    const r1=await p.evaluate(()=>({nw:document.getElementById('bRoad').classList.contains('new'),seen:JI.looks().filter(l=>l.seen).map(l=>l.k).join(),lk:document.querySelectorAll('#rLooks button.lk').length,next:document.getElementById('rNext').textContent}));
    await p.click('#rLooks button[data-look=leaf]');const r2=await p.evaluate(()=>({hat:JI.hat,on:[...document.querySelectorAll('#rLooks button.on')].map(e=>e.dataset.look).join(),small:document.querySelector('#rLooks button[data-look=leaf] small').textContent}));
    await p.screenshot({path:`${OUT}/road-wear-leaf.png`});
    await p.click('#rClose');await poll(p,()=>!JI.road);await p.waitForTimeout(150);const a3=await still(p,L);
    ok(r0.nw&&!r0.cele&&r0.looks==='bow,leaf'&&r0.hat===''&&r0.label.includes('有新造型')&&!r1.nw&&r1.seen==='bow,leaf'&&r1.lk===6&&r1.next==='下一個造型在 ★ 20，還差 8 顆'&&r2.hat==='leaf'&&r2.on==='leaf'&&r2.small==='戴著',
      'looks already reached in an old save: badge, no celebration; opening the road clears it; tap to wear',JSON.stringify({r0,r1,r2}));
    // 兩個方向都量、取大的（0.8.0）：diff(沒戴, 戴) 只數「帽子內部、離帽子邊 3 列以上」的像素（被容忍範圍侵蝕），帽子一小就掉很多——
    //   0.8.0 五座島改成左右交錯、島 69 → 62（英雄半徑 17.9 → 16.1），這個方向從 81～84 掉到 49～56（離門檻 60 太近、平行跑會紅）；
    //   diff(戴, 沒戴) 數的是帽子本身的像素（0.7.2：290；0.8.0：232～239，3 次都穩）。門檻 60 不變
    const d0=Math.max(diff(a1,a2),diff(a2,a1)),d1=Math.max(diff(a1,a3),diff(a3,a1));
    ok(d1>=60&&d1>=d0*4+20,'the worn look is drawn on the map hero',JSON.stringify({same:d0,withHat:d1,heroR:+L.r.toFixed(2)}));
    // 島上的果凍也戴著（同一間房、同一個位置：戴 vs 不戴）。先彈一下：第一次的示範手勢會畫在果凍旁邊，要等它消失；地圖＝暫停，回來還在同一個位置
    await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.state.mode==='stuck');await p.evaluate(()=>JF.shoot(272,0.9));await waitRest(p);await p.waitForTimeout(1200);
    const J=await p.evaluate(()=>{const l=JF.layout,s=JF.state,r=JFCORE.R*l.SC,x=l.RX+s.x*l.SC,y=l.RY+s.y*l.SC;return {x:x-r,y:y-r*1.9,w:r*2,h:r*0.8};});
    const j1=await still(p,J);await p.waitForTimeout(350);const j2=await grab(p,J);
    await p.click('#bMap');await toMapReady(p);await p.click('#bRoad');await p.click('#rLooks button[data-look=plain]');await p.click('#rClose');
    await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.state.mode==='stuck');await p.waitForTimeout(300);const j3=await still(p,J);
    const e0=diff(j1,j2),e1=diff(j1,j3);
    ok(e1>=40&&e1>=e0*4+20,'the worn look is drawn on the jelly in a room',JSON.stringify({same:e0,withHat:e1,box:J}));
    await p.click('#bMap');await toMapReady(p);await p.click('#bRoad');await p.click('#rLooks button[data-look=bow]');await p.click('#rClose');
    // 重新整理前的存檔也記下來：第三輪平行跑曾有一次重新整理後讀到「剛開遊戲時」的群島紀錄（之後 8 次平行重跑都重現不了），再發生時看得出是哪一邊
    const before=await p.evaluate(()=>{try{const H=JSON.parse(localStorage.getItem('jfgame.hub'));return {hat:H.hat,seen:Object.keys(H.seen||{}).join()};}catch(e){return String(e);}});
    const dur=await durable(p,'jfgame.hub',H=>H&&H.hat==='bow');
    await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);
    const r3={...await p.evaluate(()=>({hat:JI.hat,nw:document.getElementById('bRoad').classList.contains('new')})),dur};
    ok(r3.dur&&r3.hat==='bow'&&!r3.nw,'worn look and seen badge survive a reload',JSON.stringify({...r3,before}));
    // 結算面板：離下一個造型還差幾顆（12 → 15，下一個在 20）
    await p.evaluate(()=>JF.go(4,'fling'));await poll(p,()=>JF.key==='b1'&&JF.state.mode==='stuck');await route(p,'b1');
    const sr=await p.textContent('#sRoad');
    ok(sr==='星星路：再 5 顆 ★ 就有新造型','win sheet shows how far the next look is',sr);
    ok(p._errs.length===0,'no errors on the star road',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 13) 舊存檔搬家：④的 12 間陣列存檔（v2）照 key 分到三座島、星星一顆不少；圈圈島 3 間補成 6 間；
  //     舊的全破旗子（島變大了）先收起來；已經玩過或星星夠的島直接開（不補慶祝）；已經走到的造型也不補慶祝
  {
    const old=JSON.stringify({v:2,plays:5,sec:300,rooms:[3,3,3,2,3,1,0,2,0,0,0,0].map(b=>({tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:1})),input:{screen:20,jelly:1,key:0}});
    const loop=JSON.stringify({v:1,plays:2,sec:60,rooms:[2,3,1].map(b=>({tries:1,wins:1,best:b,fewest:3,replays:0,loops:3,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:5,pen:0}});
    const hub=JSON.stringify({v:1,at:'loop',opened:6,pick:['fling','loop'],hops:4,cleared:{fling:1,loop:1}});
    const p=await open(b,{width:412,height:915},'',{init:`try{if(!sessionStorage.getItem('sd')){sessionStorage.setItem('sd','1');localStorage.setItem('jfgame.fling',${JSON.stringify(old)});localStorage.setItem('jfgame.loop',${JSON.stringify(loop)});localStorage.setItem('jfgame.hub',${JSON.stringify(hub)});}}catch(e){}`});
    await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(200);
    const read=()=>p.evaluate(()=>({pills:['iFling','iLoop','iWind','iDoor','iCookie','iDrift','iPipe','iMirror','iFilm'].map(i=>document.querySelector('#'+i+' .pill i').textContent).join('|'),
      locked:['wind','door','cookie','drift','pipe','mirror','film'].filter(k=>JI.locked(k)).join(),cleared:JSON.stringify(JI.stats().cleared),cele:JI.cele,looks:JI.looks().filter(l=>l.got).map(l=>l.k).join(),nw:document.getElementById('bRoad').classList.contains('new'),
      go:document.getElementById('cGo').textContent,loopRooms:GL.stats().rooms.length,keys:Object.keys(JF.stats().rooms).length,r5:JF.stats().rooms.r5.best,plays:JF.stats().plays,v:JF.stats().v}));
    const r=await read();
    // 0.7.0：只有四座島的舊紀錄 → 第 5 座（餅乾島）照門檻鎖著（23 顆 < 30）、彈系紀錄補成 24 間；0.9.0 第 6 座（漂漂島）也照門檻鎖著（< 40）
    //   0.10.0 第 7 座（糖管島）也照門檻鎖著（< 50）；彈系的舊紀錄 jfgame.fling 還是 24 間（糖管島的房間存在 jfgame.pipe，不加進來）
    //   0.11.0 第 8 座（鏡子島）也照門檻鎖著（< 60）；0.12.0 第 9 座（果凍膜島）也照門檻鎖著（< 70），彈系紀錄還是 24 間（果凍膜島存在 jfgame.film）
    const want={pills:'★ 11/18|★ 6/18|★ 4/18|★ 2/18|🔒 1/4|🔒|🔒|🔒|🔒',locked:'cookie,drift,pipe,mirror,film',cleared:'{}',cele:null,looks:'bow,leaf,party',nw:true,go:'Play room 4',loopRooms:6,keys:24,r5:3,plays:5,v:3};
    ok(JSON.stringify(r)===JSON.stringify(want),'old 12-room save moves to three islands by room key, loop grows to 6, nothing celebrated twice',JSON.stringify(r));
    await p.screenshot({path:`${OUT}/map-old-save.png`});
    await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(200);
    const r2=await read();
    ok(JSON.stringify(r2)===JSON.stringify(want),'moved save is the same after reload',JSON.stringify(r2));
    ok(p._errs.length===0,'no errors moving old saves',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 14) 步數上限（0.2.0）：
  //     a. 設計釘住：24 間的 N 照表（0.5.3 起每座島前 2 間也有上限；0.7.0 加餅乾島 6 間）；每間的三星路線（ROUTES，第 2 節真的照著彈過、拿到三星）不超過 N
  //     b. 頂端顯示「還能彈 N 次」→「最後一下！」（黃字）→ 用完而且沒過關：「沒有次數了」、彈不出去、有聲音 → 整間重來（不扣星、算一次嘗試）
  //     c. 剛好用第 N 下過關＝過關（不是用完）；d. 不限的房間（0.5.3 起沒有房間用，引擎還支援：測試把 r1 暫時改成不限）照舊「彈了 N 次」、彈幾次都不會重來
  //     e. 用完的那一刻回地圖、再進來：一樣會重來，不會卡在「不能彈」；f. 中文字、320 寬頂端不被切
  {
    const LIM={r1:4,r2:6,r3:4,r4:4,b1:7,b2:8,r5:4,r6:4,r7:5,w2:5,w1:5,w3:12,r8:5,r9:10,d1:6,r10:8,r11:8,r12:5,c1:6,c2:5,c3:5,c4:6,c5:6,c6:7,p1:4,p2:4,p3:5,p4:5,p5:6,p6:5,f1:4,f2:5,f3:5,f4:4,f5:6,f6:5};   // 0.10.0 糖管島（history.md 的表）；0.12.0 果凍膜島（history.md 的表）   // 0.5.0 三顆星才過關：用會撿星星的 bot 重新量過；0.5.1 w1 12→5；0.5.3 前 2 間也有上限；0.7.0 餅乾島（關卡設計組量的，history.md）
    const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    const d=await p.evaluate(()=>{const o={};for(const r of JFCORE.ROOMS)o[r.key]=r.limit||0;return {lim:o,sets:JF.sets};});
    const bad=[];for(const id of ['fling','wind','door','cookie','pipe','film'])d.sets[id].forEach((k,i)=>{const n=d.lim[k];
      if(n!==LIM[k])bad.push(k+': limit '+n+' expected '+LIM[k]);
      if(!(ROUTES[k].length<=n))bad.push(k+': 3-star route needs '+ROUTES[k].length+' > '+n);});
    ok(bad.length===0&&Object.keys(d.lim).filter(k=>d.lim[k]).length===36,'step limits: every room has N as designed (teaching rooms too), every 3-star route fits in N',JSON.stringify(bad.length?bad:d.lim));
    const hs=()=>p.evaluate(()=>({t:document.getElementById('hStatus').textContent,last:document.getElementById('hStatus').classList.contains('last')}));
    const cnt=()=>p.evaluate(()=>{const s=ISLANDS.fling.AU.stats();return s?(s.counts.out||0):-1;});
    const tiny=async()=>{await poll(p,()=>JF.state.mode==='stuck'&&!JF.out);const ok1=await p.evaluate(()=>JF.shoot(270,0.12));await waitRest(p);return ok1;};
    // b. r4（彈彈島第 4 間，N＝4）
    await p.evaluate(()=>JF.go(3,'fling'));await poll(p,()=>JI.cur==='fling'&&JF.key==='r4'&&JF.state.mode==='stuck');
    const tries0=await p.evaluate(()=>JF.stats().rooms.r4.tries),o0=await cnt();
    const seen=[await hs()];for(let i=0;i<3;i++){await tiny();seen.push(await hs());}
    await p.evaluate(()=>JF.shoot(270,0.12));const out=await poll(p,()=>JF.out,null,6000);
    const during=await p.evaluate(()=>({again:JF.shoot(270,0.5),launches:JF.state.launches,flow:JF.flow,banner:JF.banner}));await p.keyboard.press('ArrowUp');await p.keyboard.press('Space');
    const during2=await p.evaluate(()=>JF.state.launches),hsOut=await hs(),o1=await cnt();
    await p.screenshot({path:`${OUT}/limit-out.png`});
    const why=await retry(p),back=await poll(p,()=>!JF.out&&JF.state.launches===0&&JF.state.mode==='stuck',null,6000);
    const after=await p.evaluate(()=>({tries:JF.stats().rooms.r4.tries,best:JF.stats().rooms.r4.best,flow:JF.flow,x:Math.round(JF.state.x),y:Math.round(JF.state.y)})),hsBack=await hs();
    ok(seen.map(x=>x.t).join('|')==='4 flings left|3 flings left|2 flings left|Last fling!'&&!seen[2].last&&seen[3].last&&!!out&&!during.again&&during.banner===0&&during.launches===4&&during2===4&&hsOut.t==='0 flings left'
      &&o1===o0+1&&!!why&&why.t==='Out of flings!'&&why.i==='All 3 ★ · up to 4 flings'&&why.why==='out'&&!!back&&after.tries===tries0+1&&after.best===0&&after.flow==='play'&&after.x===318&&after.y===454&&hsBack.t==='4 flings left'&&!hsBack.last&&p._errs.length===0,
      'out of flings: counter, last fling in yellow, no more flings, sound, the panel says why, "Try again" starts the room over',JSON.stringify({why,seen,during,during2,hsOut,out:[o0,o1],after,hsBack}));
    // c. 先原地小跳 2 下、再照三星路線彈 2 下＝第 4 下進罐子 → 過關、三星
    await tiny();await tiny();
    let won=null;for(const [a,pw] of ROUTES.r4){await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]);await waitRest(p);}
    won=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
    const w=await p.evaluate(()=>({launches:JF.state.launches,got:JF.state.got,out:JF.out,best:JF.stats().rooms.r4.best}));
    ok(!!won&&w.launches===4&&w.got===7&&!w.out&&w.best===3,'winning on the last allowed fling is a win, not out of flings',JSON.stringify(w));
    await p.click('#bMap');await toMapReady(p);
    // d. 不限的房間：0.5.3 起沒有房間用，引擎還支援 → 暫時把 r1 改成不限再進去（測完改回來）
    await p.evaluate(()=>{JFCORE.ROOMS.find(r=>r.key==='r1').limit=0;JF.go(0,'fling');});await poll(p,()=>JI.cur==='fling'&&JF.key==='r1'&&JF.state.mode==='stuck');
    for(let i=0;i<6;i++)await tiny();await p.waitForTimeout(400);
    const u=await p.evaluate(()=>({limit:JF.limit,launches:JF.state.launches,out:JF.out,t:document.getElementById('hStatus').textContent}));
    await p.evaluate(()=>{JFCORE.ROOMS.find(r=>r.key==='r1').limit=4;});
    ok(u.limit===0&&u.launches===6&&!u.out&&u.t==='6 flings','unlimited room (engine still supports it): counts up, never starts over',JSON.stringify(u));
    // e. 用完的那一刻回地圖、再進來
    await p.click('#bMap');await toMapReady(p);await p.evaluate(()=>JF.go(3,'fling'));await poll(p,()=>JF.key==='r4'&&JF.state.mode==='stuck');
    for(let i=0;i<3;i++)await tiny();await p.evaluate(()=>JF.shoot(270,0.12));await poll(p,()=>JF.out,null,6000);
    await p.click('#bMap');await toMapReady(p);await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.flow==='play');
    const e1=await poll(p,()=>!JF.out&&JF.state.launches===0&&JF.state.mode==='stuck',null,6000);const e2=await p.evaluate(()=>({key:JF.key,shot:JF.shoot(270,0.12)}));
    ok(!!e1&&e2.key==='r4'&&e2.shot,'leaving during out of flings: comes back to a fresh room that can be played',JSON.stringify(e2));
    await p.context().close();
    // f. 中文、320 寬：頂端的字不被切
    const q=await open(b,{width:320,height:568},'?lang=zh-Hant',{unlock:true});await q.click('#bPlay');await toMapReady(q);
    await q.evaluate(()=>JF.go(3,'fling'));await poll(q,()=>JF.key==='r4'&&JF.state.mode==='stuck');
    const zt=[];const zclip=()=>q.evaluate(()=>{const h=document.getElementById('hStatus');return {t:h.textContent,clip:h.scrollWidth>h.clientWidth+1};});
    zt.push(await zclip());for(let i=0;i<3;i++){await poll(q,()=>JF.state.mode==='stuck');await q.evaluate(()=>JF.shoot(270,0.12));await poll(q,()=>JF.state.mode!=='fly',null,12000);}zt.push(await zclip());
    await q.screenshot({path:`${OUT}/limit-last-zh-320.png`});
    ok(zt[0].t==='還能彈 4 次'&&zt[1].t==='最後一下！'&&zt.every(x=>!x.clip)&&q._errs.length===0,'zh counter text, not clipped at 320',JSON.stringify(zt));
    await q.context().close();
  }

  // 15) 圈圈島的步數上限（0.3.0）：
  //     a. 設計釘住：0.5.0 起每一間都有上限，N＝三星門檻（r2、r6 的門檻照 bot 加過 1）
  //     b. 頂端「還能圈 N 次」→「最後一圈！」（黃字）→ 第 N 圈沒抓完：「沒有次數了」、畫不出新的線、有聲音 → 整間重來
  //     c. 第 N 圈剛好抓完全部＝過關（三星）；d. 第 1 間也有上限了；e. 用完的那一刻回地圖、再進來 → 重來的房間可以畫；f. 中文 320 寬不被切
  {
    const EMPTY=`(()=>{const C=GLCORE,st=GL.state,d=GL.def,R=26;let best=null;
      for(let x=C.M+R+12;x<=C.W0-C.M-R-12;x+=10)for(let y=C.M+R+12;y<=C.H0-C.M-R-12;y+=10){
        let m=1e9;for(const a of st.g)if(a.alive)m=Math.min(m,Math.hypot(a.x-x,a.y-y)-R-C.GR);
        for(const s of d.spikes)m=Math.min(m,Math.abs(Math.hypot(s.x-x,s.y-y)-R)-s.r);
        if(st.cut)m=Math.min(m,Math.hypot(st.cut.x-x,st.cut.y-y)-R-C.CUT_R);
        if(!best||m>best.m)best={x,y,R,m};}
      return best;})()`;
    const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    const d=[];for(let i=0;i<6;i++){await p.evaluate(i=>GL.go(i),i);await poll(p,i=>JI.cur==='loop'&&GL.room===i&&GL.flow==='play',i);d.push(await p.evaluate(()=>({k:GL.def.key,n:GL.limit,s:GL.def.stars,field:'limit' in GL.def})));}
    await p.click('#bMap');await toMapReady(p);
    ok(d.map(r=>r.n).join()==='2,4,3,2,4,5'&&d.every(r=>r.n===r.s[0]&&!r.field),'loop limits: every room, N = 3-star threshold',JSON.stringify(d));
    const H=()=>p.evaluate(()=>({t:document.getElementById('hStatus').textContent,last:document.getElementById('hStatus').classList.contains('last')}));
    const outs=()=>p.evaluate(()=>{const s=ISLANDS.loop.AU.stats();return s?(s.counts.out||0):-1;});
    const empty=async()=>{const e=await p.evaluate(EMPTY);const n0=await p.evaluate(()=>GL.loops);await mouseCircle(p,e.x,e.y,e.R);await poll(p,()=>!GL.drawing);return {m:Math.round(e.m),n0,n1:await p.evaluate(()=>GL.loops),why:await p.evaluate(()=>GL.lastLoop&&GL.lastLoop.why)};};
    const enter=async i=>{await p.evaluate(i=>GL.go(i),i);await poll(p,i=>JI.cur==='loop'&&GL.room===i&&GL.flow==='play',i);await p.evaluate(()=>GL.freeze(true));};
    // 「用完」之後 1.3 秒（遊戲時間）整間重來。2026-12-20 改（測試：高負載下不再假紅）：以前用完之後測試還要讀三次狀態、找空位、用真的滑鼠畫一整圈（36 步）
    //   才量「畫不出新的線」，CPU 忙時這一串（牆鐘）超過 1.3 秒遊戲時間 → 量到的是已經重來的房間（12 支平行 12/12 紅，都是 blocked.loops 0）。
    //   現在畫最後一圈之前先把遊戲的時鐘停住：攔下 requestAnimationFrame（遊戲主迴圈每一幀最後會再要下一幀，被攔下就不再前進）；
    //   滑鼠事件照常處理，而且「用完」「畫不出新的線」「有聲音」都是事件處理裡同步決定的，不靠時間。量完再放開，「之後整間重來」照樣真的跑時間量。
    //   停住有沒有生效也驗：量「畫不出新的線」的那一刻還在「用完」（blocked.out）
    const hold=async()=>{await p.evaluate(()=>{if(window.__hold)return;const raf=window.requestAnimationFrame,Q=[];window.__hold={raf,Q};window.requestAnimationFrame=f=>{Q.push(f);return 0;};});
      return poll(p,()=>window.__hold.Q.length>0);};   // 已經排好的那一幀跑完、下一幀被攔下＝停住了
    const step=n=>p.evaluate(n=>new Promise(r=>{const H=window.__hold;let k=0;const go=()=>H.raf.call(window,ts=>{H.Q.splice(0).forEach(f=>f(ts));if(++k<n)go();else r(k);});go();}),n);   // 停住時只讓遊戲走 n 幀（每幀最多 0.1 秒遊戲時間）
    const release=()=>p.evaluate(()=>{const H=window.__hold;if(!H)return;window.requestAnimationFrame=H.raf;delete window.__hold;H.raf.call(window,ts=>H.Q.splice(0).forEach(f=>f(ts)));});
    // b. r4（第 4 間，N＝2、12 隻）
    await enter(3);
    const tries0=await p.evaluate(()=>GL.stats().rooms[3].tries),o0=await outs();
    const seen=[await H()],E=[];for(let i=0;i<1;i++){E.push(await empty());seen.push(await H());}
    const held=await hold();
    E.push(await empty());const out=await poll(p,()=>GL.out,null,3000);
    const during=await p.evaluate(()=>({banner:GL.banner,loops:GL.loops}));const hsOut=await H(),o1=await outs();
    const e2=await p.evaluate(EMPTY);await mouseCircle(p,e2.x,e2.y,e2.R);const blocked=await p.evaluate(()=>({loops:GL.loops,drawing:GL.drawing,line:!!GL.line,out:GL.out}));
    await step(3);await p.screenshot({path:`${OUT}/loop-limit-out.png`});await release();   // 走 3 幀（≤0.3 秒）再截圖
    const why=await retry(p,20000),back=await poll(p,()=>!GL.out&&GL.loops===0&&GL.state.left===12,null,20000);
    const after=await p.evaluate(()=>({tries:GL.stats().rooms[3].tries,best:GL.stats().rooms[3].best,flow:GL.flow})),hsBack=await H();
    ok(E.every(e=>e.why==='empty'&&e.n1===e.n0+1&&e.m>4)&&seen.map(x=>x.t).join('|')==='2 loops left · 🍬 0/12|Last loop! · 🍬 0/12'
      &&!seen[0].last&&seen[1].last&&!!held&&!!out&&during.banner===0&&during.loops===2&&hsOut.t==='0 loops left · 🍬 0/12'&&o1===o0+1&&blocked.out&&blocked.loops===2&&!blocked.drawing&&!blocked.line
      &&!!why&&why.t==='Out of loops!'&&why.i==='Catch all in 2 loops'&&why.why==='out'&&!!back&&after.tries===tries0+1&&after.best===0&&after.flow==='play'&&hsBack.t==='2 loops left · 🍬 0/12'&&!hsBack.last&&p._errs.length===0,
      'out of loops: counter, last loop in yellow, no new line, sound, the panel says why, "Try again" starts the room over',JSON.stringify({why,E,seen,during,hsOut,outs:[o0,o1],blocked,after,hsBack}));
    // c. 空圈 1 次，再等 12 隻全部聚在一起、第 2 圈（最後一圈）一次抓完 → 過關（三星），不是用完
    for(let i=0;i<1;i++)await empty();
    const all=await p.evaluate(B=>{for(let i=0;i<300;i++){const b=eval(B);if(b&&b.ids.length===GL.state.left)return b;GL.advance(0.1);}return null;},BEST);
    if(all){await mouseCircle(p,all.x,all.y,all.R);await poll(p,()=>!GL.drawing);}
    await p.evaluate(()=>GL.freeze(false));
    const won=await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,5000);
    const w=await p.evaluate(()=>({loops:GL.loops,left:GL.state.left,out:GL.out,stars:document.querySelectorAll('#sStars i.on').length}));
    ok(!!all&&!!won&&w.loops===2&&w.left===0&&!w.out&&w.stars===3,'catching the last gummies on the last allowed loop is a 3-star win',JSON.stringify(w));
    await p.click('#bMap');await toMapReady(p);
    // d. 第 1 間也有上限（0.5.0）：2 圈，空圈 2 次就用完
    await enter(0);const u0=await H();await empty();await hold();await empty();const uo=await poll(p,()=>GL.out,null,3000);   // 同 b：用完之後讀狀態時時鐘停著
    const u=await p.evaluate(()=>({limit:GL.limit,loops:GL.loops,out:GL.out}));await release();
    ok(u.limit===2&&u.loops===2&&!!uo&&u0.t==='2 loops left · 🍬 0/6','room 1 has a limit too (2 loops)',JSON.stringify({u0,u}));
    await retry(p,20000);await poll(p,()=>!GL.out&&GL.loops===0,null,20000);
    // e. 用完的那一刻回地圖、再進來（圈圈島是整個暫停，不是快照）
    //   以前 CPU 忙時「用完」可能在按地圖之前就結束了（就不是「用完的那一刻」離開，這項會白白通過）→ 同 b 時鐘停著按地圖，並記下按的那一刻還在「用完」
    await p.click('#bMap');await toMapReady(p);await enter(3);await empty();await hold();await empty();await poll(p,()=>GL.out,null,3000);
    const leftOut=await p.evaluate(()=>GL.out);await p.click('#bMap');await toMapReady(p);await release();await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');
    const e1=await poll(p,()=>!GL.out&&GL.loops===0&&GL.state.left===12,null,20000);await p.evaluate(()=>GL.freeze(true));const e3=await empty();
    ok(leftOut&&!!e1&&e3.n1===1&&e3.why==='empty','leaving during out of loops: comes back to a fresh room that can be played',JSON.stringify({leftOut,...e3}));
    await p.context().close();
    // f. 中文、320 寬：頂端的字不被切
    const q=await open(b,{width:320,height:568},'?lang=zh-Hant',{unlock:true});await q.click('#bPlay');await toMapReady(q);
    await q.evaluate(()=>GL.go(3));await poll(q,()=>GL.room===3&&GL.flow==='play');
    const zc=()=>q.evaluate(()=>{const h=document.getElementById('hStatus');return {t:h.textContent,clip:h.scrollWidth>h.clientWidth+1};});
    const z=[await zc()];await q.screenshot({path:`${OUT}/loop-limit-zh-320.png`});
    ok(z[0].t==='還能圈 2 次 · 🍬 0/12'&&!z[0].clip&&q._errs.length===0,'zh loop counter, not clipped at 320',JSON.stringify(z));
    await q.context().close();
  }

  // 16) 房間依序解鎖（0.4.0）：
  //     a. 新紀錄：四座島都只有第 1 間開著，其他是鎖頭（aria-disabled、讀屏說先過哪一間）
  //     b. 真的用滑鼠點鎖住的磚、用鍵盤 Enter：不進島、磚搖一下、「下一間」那格跳一下、有聲音
  //     c. 過第 1 間 → 回地圖第 2 間開了（大按鈕也指向它）、點得進去；結算的「下一間」照常帶到第 2 間
  //     d. 舊紀錄跳著過（r1、r4 過了）：自己過的跟它的下一間開著（1 2 _ 4 5 _），進度不倒退
  //     e. 在地圖上切語言：鎖頭的讀屏文字跟著換
  {
    const tiles=p=>p.evaluate(()=>[...document.querySelectorAll('#cRooms button')].map(e=>({lk:e.classList.contains('lk'),dis:e.getAttribute('aria-disabled')==='true',b:e.querySelector('b').textContent,nx:e.classList.contains('nx'),label:e.getAttribute('aria-label')})));
    const pat=t=>t.map(x=>x.lk?'_':x.nx?'N':'O').join('');
    const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    const A={};for(const id of ISLES){await hop(p,id);A[id]=await tiles(p);}
    ok(ISLES.every(id=>pat(A[id])==='N_____'&&A[id].slice(1).every(x=>x.dis&&x.b==='🔒'))&&A.fling[2].label==='Room 3 · locked, clear room 2 first'&&p._errs.length===0,
      'fresh save: only room 1 of every island is open, the rest are locked',JSON.stringify(Object.fromEntries(ISLES.map(id=>[id,pat(A[id])]))));
    // b. 真的點（不是 force）：鎖住的磚
    await hop(p,'fling');
    const box=await p.locator('#cRooms button').nth(2).boundingBox();const n0=await p.evaluate(()=>JI.nudges);
    await p.mouse.click(box.x+box.width/2,box.y+box.height/2);
    const c1=await p.evaluate(()=>({flow:JI.flow,cur:JI.cur,n:JI.nudges,shake:document.querySelector('#cRooms button:nth-child(3)').classList.contains('shake'),hop:document.querySelector('#cRooms button:nth-child(1)').classList.contains('hop')}));
    await p.focus('#cRooms button:nth-child(4)');await p.keyboard.press('Enter');await p.waitForTimeout(100);
    const c2=await p.evaluate(()=>({flow:JI.flow,cur:JI.cur,n:JI.nudges}));
    ok(c1.flow==='map'&&!c1.cur&&c1.n===n0+1&&c1.shake&&c1.hop&&c2.flow==='map'&&!c2.cur&&c2.n===n0+2,'tapping or pressing Enter on a locked room: stays on the map, the tile shakes, the next room hops',JSON.stringify({c1,c2}));
    // c. 過第 1 間 → 第 2 間開了
    await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.key==='r1'&&JF.state.mode==='stuck');const won1=await route(p,'r1');
    await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,5000);await p.click('#bMap');await toMapReady(p);
    const t1=await tiles(p),go1=await p.textContent('#cGo');
    await p.click('#cRooms button:nth-child(2)');const in2=await poll(p,()=>JI.cur==='fling'&&JF.key==='r2'&&JF.state.mode==='stuck'&&JF.state.launches===0);
    ok(!!won1&&pat(t1)==='ON____'&&t1[0].b==='★★★'&&go1==='Play room 2'&&!!in2,'winning room 1 opens room 2, and its tile goes in',JSON.stringify({t:pat(t1),go1}));
    // 結算的「下一間」：圈圈島第 1 間過關 → 下一間 → 第 2 間
    await p.click('#bMap');await toMapReady(p);await hop(p,'loop');await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.room===0&&GL.flow==='play');await p.evaluate(()=>GL.freeze(true));
    for(let k=0;k<4&&await p.evaluate(()=>GL.state.left>0);k++){
      const bb=await p.evaluate(B=>{const K=Math.ceil(GL.state.left/Math.max(1,GL.limit-GL.loops));for(let i=0;i<300;i++){const b=eval(B);if(b&&b.ids.length>=K)return b;GL.advance(0.1);}return eval(B);},BEST);
      if(!bb)break;await mouseCircle(p,bb.x,bb.y,bb.R);await poll(p,()=>!GL.drawing);}
    await p.evaluate(()=>GL.freeze(false));
    const lw=await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,6000);
    await p.click('#bNext');const ln=await poll(p,()=>GL.room===1&&GL.flow==='play');await p.click('#bMap');await toMapReady(p);const tl=await tiles(p);
    ok(!!lw&&!!ln&&pat(tl)==='ON____'&&p._errs.length===0,'Next on the result sheet goes to room 2; the map shows it open',JSON.stringify({t:pat(tl)}));
    await p.context().close();
    // d. 舊紀錄跳著過
    const skip=`try{if(!sessionStorage.getItem('sk')){sessionStorage.setItem('sk','1');localStorage.setItem('jfgame.fling',JSON.stringify({v:3,plays:1,sec:0,rooms:{r1:{tries:1,wins:1,best:3,fewest:2,replays:0,pops:0},r4:{tries:1,wins:1,best:2,fewest:3,replays:0,pops:0}},input:{screen:0,jelly:0,key:0}}));}}catch(e){}`;
    const q=await open(b,{width:390,height:844},'?lang=zh-Hant',{init:skip});await q.click('#bPlay');await toMapReady(q);
    const td=await tiles(q),god=await q.textContent('#cGo');
    await q.click('#cRooms button:nth-child(5)');const in5=await poll(q,()=>JI.cur==='fling'&&JF.key==='b1'&&JF.state.mode==='stuck');
    await q.click('#bMap');await toMapReady(q);
    // e. 切語言：鎖頭的讀屏文字跟著換
    const zl=(await tiles(q))[2].label;await toggleLang(q);await poll(q,()=>document.documentElement.lang==='en');const el=(await tiles(q))[2].label;
    ok(pat(td)==='ON_OO_'&&td[3].b==='★★☆'&&god==='開始第 2 間'&&!!in5&&zl==='第 3 間 · 還沒開，先過第 2 間'&&el==='Room 3 · locked, clear room 2 first'&&q._errs.length===0,
      'old save with skipped rooms: own wins and the room after each stay open; labels follow the language',JSON.stringify({t:pat(td),god,zl,el}));
    await q.context().close();
  }

  // 17) 三顆星才過關（0.5.0，彈系島）：
  //     a. 房間名稱下面的字：有上限的「3 顆 ★ · 最多彈 N 次」（0.5.3 起每間都有；不限的「3 顆 ★ 都拿到再進果醬罐」只剩少拿星星時的小字）
  //     b. 一顆星都沒拿就進罐子：不算過關（沒有結算、wins 不加、best 不變）、「還差 3 顆 ★！」、有聲音、這 1.3 秒彈不出去（滑鼠、鍵盤）→ 整間重來、嘗試 +1
  //     c. 拿 1 顆／2 顆就進罐子：「還差 2／1 顆 ★！」；d. 有上限的房間也一樣（r4：2 顆 ★ 第 2 下進罐子）
  //     e. 三顆星進罐子照常過關（三星）；f. 進罐子的那一刻回地圖、再進來：可以玩的新房間
  //     g. 舊紀錄裡一顆星過關的房間：照樣算過關（進度不倒退），下一間開著
  {
    const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    const shots=async seq=>{for(const [a,pw] of seq){await poll(p,()=>JF.state.mode==='stuck'&&!JF.out);await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]);await poll(p,()=>JF.state.mode!=='fly',null,12000);}};
    const outs=()=>p.evaluate(()=>{const s=ISLANDS.fling.AU.stats();return s?(s.counts.out||0):-1;});
    const R=k=>p.evaluate(k=>{const r=JF.stats().rooms[k];return {tries:r.tries,wins:r.wins,best:r.best};},k);
    await p.evaluate(()=>JF.go(0,'fling'));await poll(p,()=>JF.key==='r1'&&JF.state.mode==='stuck');
    const g1=await p.evaluate(()=>JF.goalText);
    // b. 0 顆星進罐子
    const r0=await R('r1'),o0=await outs();await shots([[279,0.8]]);const m0=await poll(p,()=>JF.out&&JF.outWhy==='stars'&&{got:JF.state.got,mode:JF.state.mode,flow:JF.flow,banner:JF.banner},null,3000);
    const blk=await p.evaluate(()=>({shot:JF.shoot(270,0.5),launches:JF.state.launches}));await p.keyboard.press('ArrowUp');await p.keyboard.press('Space');
    const blk2=await p.evaluate(()=>({launches:JF.state.launches,sheet:!document.getElementById('sheet').classList.contains('hide')})),o1=await outs(),rIn=await R('r1');
    await p.waitForTimeout(400);await p.screenshot({path:`${OUT}/stars-miss.png`});
    const w0=await retry(p),back=await poll(p,()=>!JF.out&&JF.state.mode==='stuck'&&JF.state.launches===0&&JF.state.got===0,null,6000);const r1=await R('r1');
    ok(g1==='All 3 ★ · up to 4 flings'&&!!m0&&!!w0&&w0.t==='Missing 3 ★!'&&w0.i==='Grab all 3 ★, then the jar'&&w0.why==='stars'&&m0.got===0&&m0.mode==='won'&&(m0.flow==='play'||m0.flow==='lost')&&m0.banner===0&&!blk.shot&&blk.launches===1&&blk2.launches===1&&!blk2.sheet
      &&o1===o0+1&&rIn.wins===0&&!!back&&r1.tries===r0.tries+1&&r1.wins===0&&r1.best===0&&p._errs.length===0,
      'jar without stars: not a win, "Missing 3 ★", no flinging meanwhile, "Try again" starts the room over',JSON.stringify({g1,w0,m0,blk,blk2,outs:[o0,o1],r0,r1}));
    // c. 1 顆、2 顆
    await shots([[279,0.84]]);const m1=await poll(p,()=>JF.out&&{got:JF.state.got},null,3000),t1=await retry(p);await poll(p,()=>!JF.out&&JF.state.launches===0,null,6000);
    await shots([[273,0.8],[276,0.76]]);const m2=await poll(p,()=>JF.out&&{got:JF.state.got},null,3000),t2=await retry(p);await poll(p,()=>!JF.out&&JF.state.launches===0,null,6000);
    const bits=g=>(g&1)+(g>>1&1)+(g>>2&1);
    ok(!!m1&&bits(m1.got)===1&&!!t1&&t1.t==='Missing 2 ★!'&&!!m2&&bits(m2.got)===2&&!!t2&&t2.t==='Missing 1 ★!'&&(await R('r1')).wins===0,'jar with 1 or 2 stars: "Missing 2 ★" / "Missing 1 ★", still not a win',JSON.stringify({m1,t1,m2,t2}));
    // e. 三顆星進罐子＝過關
    await shots(ROUTES.r1);const w1=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,5000);
    const ww=await p.evaluate(()=>({stars:document.querySelectorAll('#sStars i.on').length,R:JF.stats().rooms.r1,out:JF.out}));
    ok(!!w1&&ww.stars===3&&ww.R.wins===1&&ww.R.best===3&&!ww.out,'all 3 stars then the jar: a 3-star win',JSON.stringify(ww));
    await p.click('#bMap');await toMapReady(p);
    // d. 有上限的房間（r4，N＝4）：2 顆 ★ 第 2 下進罐子 → 還差 1 顆
    await p.evaluate(()=>JF.go(3,'fling'));await poll(p,()=>JF.key==='r4'&&JF.state.mode==='stuck');const g4=await p.evaluate(()=>JF.goalText);
    await shots([[264,0.92],[249,0.72]]);const m4=await poll(p,()=>JF.out&&{why:JF.outWhy,l:JF.state.launches,got:JF.state.got},null,3000);
    // f. 進罐子（沒拿齊）的那一刻回地圖、再進來
    await p.click('#bMap');await toMapReady(p);await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.flow==='play');
    const f1=await poll(p,()=>!JF.out&&JF.state.mode==='stuck'&&JF.state.launches===0,null,6000);const f2=await p.evaluate(()=>({key:JF.key,shot:JF.shoot(270,0.12),wins:JF.stats().rooms.r4.wins}));
    ok(g4==='All 3 ★ · up to 4 flings'&&!!m4&&m4.why==='stars'&&bits(m4.got)===2&&m4.l===2&&!!f1&&f2.key==='r4'&&f2.shot&&f2.wins===0&&p._errs.length===0,
      'limited room: same rule; leaving during the miss comes back to a fresh room',JSON.stringify({g4,m4,f2}));
    await p.context().close();
    // g. 舊紀錄：一顆星過關的房間照樣算過關
    const old1=`try{if(!sessionStorage.getItem('o1')){sessionStorage.setItem('o1','1');localStorage.setItem('jfgame.fling',JSON.stringify({v:3,plays:1,sec:0,rooms:{r1:{tries:2,wins:1,best:1,fewest:1,replays:0,pops:0}},input:{screen:0,jelly:0,key:0}}));}}catch(e){}`;
    const q=await open(b,{width:390,height:844},'',{init:old1});await q.click('#bPlay');await toMapReady(q);
    const t=await q.evaluate(()=>({t:[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''),b:document.querySelector('#cRooms button b').textContent,go:document.getElementById('cGo').textContent,pill:document.querySelector('#iFling .pill i').textContent}));
    ok(t.t==='ON____'&&t.b==='★☆☆'&&t.go==='Play room 2'&&t.pill==='★ 1/18'&&q._errs.length===0,'old save: a room cleared with 1 star still counts as cleared',JSON.stringify(t));
    await q.context().close();
  }

  // 18) 步數上限的設計規則（0.5.1；0.5.2 加「每顆星都拿得到」）：有上限的每一間，「會撿星星、比較仔細的新手 bot」（tools/design.js limit3，K=40、2000 回、固定種子）
  //     每一回 N 下內三星進罐子 ≥10%。0.5.0 的 w1 只有 4.5%（星星擺得不好）沒有測試抓到，只是記在文件裡；這一節把規則釘住，
  //     以後改房間、改物理，哪一間掉到 10% 以下就變紅。不開瀏覽器，結果每次都一樣（不是機率性的驗收）。
  {
    const {spawn}=require('child_process');const run=rs=>new Promise(res=>{let o='';const c=spawn('node',[path.join(__dirname,'design.js'),'limit3',...rs.map(String)],{env:{...process.env,K:'40',TR:'2000',PATCH:''}});
      c.stdout.on('data',d=>o+=d);c.on('close',()=>res(o.trim().split('\n').filter(l=>l.startsWith('{')).map(l=>JSON.parse(l))));});
    //   0.7.0：餅乾島接在 d1 後面＝第 19～24 間（bot 的種子是 999＋房間號，所以位置不能換），教學房間 c1、c2
    //   0.10.0：糖管島接在 c6 後面＝第 25～30 間，教學房間 p1、p2
    const filmQ=run([31,32,33,34]);   // 0.26.0：下面「前 4 間」要用（果凍膜島其他的規則在它自己那一節）
    const parts=await Promise.all([[1,2,3,4,5,6],[7,8,9,10,11,12],[13,14,15,16,17,18],[19,20,21,22,23,24],[25,26,27,28,29,30]].map(run));const all=parts.flat();
    const TEACH0=['r1','r2','r5','r6','r8','r9','c1','c2','p1','p2'],lim=all.filter(r=>r.limit>0),bad=lim.filter(r=>!(r.three[r.limit]>=(TEACH0.includes(r.key)?25:10)));
    ok(all.length===30&&lim.length===30&&bad.length===0,'design rule: in every room a careful novice gets 3 stars within N at least 10% of the time (teaching rooms 25%)',
      JSON.stringify({rooms:all.length,limited:lim.map(r=>r.key+':'+r.limit+'='+r.three[r.limit]+'%'),bad:bad.map(r=>r.key)}));
    // 0.5.2：每顆星都要拿得到（0.5.1 的 w1、0.5.2 的 r6 都是「一顆星藏起來」：三星比例給再多下都上不去）。
    //   全部房間每顆星 ≥35% 的回合拿得到；每座島前 2 間（教學房間）≥50%。
    const TEACH=['r1','r2','r5','r6','r8','r9','c1','c2','p1','p2'],hid=all.filter(r=>Math.min(...r.star)<(TEACH.includes(r.key)?50:35));
    ok(hid.length===0,'no hidden star: every star in at least 35% of the novice rounds (teaching rooms 50%)',JSON.stringify({low:hid.map(r=>r.key+':'+r.star.join('/')),r6:(all.find(r=>r.key==='r6')||{}).star}));
    // 0.26.0：過 4 間才開下一座島，房間又要一間一間開 → 前 4 間卡住＝後面全部開不了，門檻拉高到 15%（0.25.0 的 r3 9.7%、r10 11%）
    const G18=[...all,...await filmQ],gate=Object.values(SETS).filter(v=>v.length===6&&G18.some(r=>r.key===v[0])).flatMap(v=>v.slice(0,4)).map(k=>G18.find(r=>r.key===k)),low=gate.filter(r=>!r||!(r.three[r.limit]>=15));
    ok(gate.length===24&&low.length===0,'0.26.0: rooms 1 to 4 of an island are the gate to the next one: a careful novice clears each of them in at least 15% of the rounds',JSON.stringify({rooms:gate.length,low:low.map(r=>r&&r.key+'='+r.three[r.limit]+'%'),r3:gate.filter(r=>r&&['r3','r10'].includes(r.key)).map(r=>r.key+':'+r.limit+'='+r.three[r.limit]+'%')}));
    // 0.26.0：卡關光圈（同一間彈 5 次）圈的是「該去的地方」→ 照三星路線彈，果凍一定要碰得到光圈（邊緣差不到一顆果凍）。挪星星、改路線忘了一起挪光圈就會紅
    const core18={};new Function('globalThis','window',fs.readFileSync(path.join(__dirname,'..','fling-core.js.part'),'utf8').replace("typeof window!=='undefined'?window:globalThis",'globalThis'))(core18,undefined);
    const C18=core18.JFCORE,H18=new Function('return '+/const HINT=(\{[\s\S]*?\}\}),HINT_AFTER/.exec(fs.readFileSync(path.join(__dirname,'..','fling.js.part'),'utf8'))[1])(),far=[];let hinted=0,r3in=null;
    for(const d of C18.ROOMS){const h=H18[d.key],room=C18.buildRoom(d),s=C18.newState(room);let gap=1e9;if(h)for(const [a,pw] of ROUTES[d.key]){C18.launch(s,Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180),pw);while(s.mode==='fly'){C18.step(s,room,null);gap=Math.min(gap,Math.hypot(s.x-h.x,s.y-h.y)-h.r);}if(d.key==='r3'&&r3in===null)r3in=Math.round(Math.hypot(s.x-h.x,s.y-h.y)-h.r);}hinted++;if(!(gap<=C18.R+4)||s.mode!=='won'||s.got!==7)far.push(d.key+':'+Math.round(gap));}
    // r3 多查一條：第一下就要停在光圈裡。圈粉紅牆也「在路上」，但直接去那裡會少一顆星就掉進罐子（0.25.0 以前就是這樣）
    ok(hinted===36&&far.length===0&&r3in!==null&&r3in<=0,'0.26.0: the "stuck here" ring of every room lies on the way of a 3-star route; in fling room 3 the first shot lands inside it',JSON.stringify({rooms:hinted,far,r3in}));
    const w=all.find(r=>r.key==='w1');
    ok(!!w&&w.limit===5&&w.three[5]>=10&&Math.min(...w.star)>=50,'wind room 5 (w1): every star is reachable for the novice (each star in at least half of the rounds)',JSON.stringify(w&&{limit:w.limit,n5:w.three[5],star:w.star}));
  }

  // 19) 每座島自己的音樂：彈系的島共用一套引擎，但彈彈島／風車島／糖果門島／餅乾島各放各的歌（圈圈島本來就是另一套）。
  //     離線部分全部是確定性的（固定種子、離線算圖），不是機率性的驗收。
  //     0.7.1：加餅乾島的歌和「喀滋」音效。餅乾島還沒接到地圖上的測試刻意不寫（hub 呼叫 island('cookie') 由 0.7.0 負責），這裡只驗引擎。
  {
    const p=await open(b,{width:390,height:844},'',{unlock:true});
    // a) 三首歌的資料、算出來的聲音都不一樣；都有聲音、不碰到軟限幅（< 0.8）；
    //    彈彈島跟 0.5.1 一模一樣：20 秒（含閒置／三顆星／地圖段落）每 2 秒的 RMS 跟 0.5.1 算出來的一樣（只改一個旋律音就會差 0.0026，這裡容許 0.0003）
    //    0.7.1：風車島、糖果門島也釘住（跟 0.6.0 算出來的一樣）；餅乾島：音量跟彈彈島差 2 dB 以內（前奏之後 4～36 秒的 RMS）
    const FLING051={env:[0.0794,0.0855,0.0879,0.0802,0.1042,0.1144,0.1193,0.1034,0.1088,0.0901],scheduled:136,voicesPeak:10};
    const FP060={wind:{env:[0.006,0.0719,0.0967,0.0949,0.1132,0.104,0.1145,0.1094,0.0999,0.0897],scheduled:90,voicesPeak:8},
                 door:{env:[0.0028,0.0776,0.0907,0.0831,0.0962,0.0847,0.0988,0.0874,0.0872,0.0842],scheduled:126,voicesPeak:8}};
    const a=await p.evaluate(async()=>{const T=JFAUDIO._themes;if(!T)return null;const o={ids:Object.keys(T).join(),flingSame:T.fling.song===JFAUDIO._song,meta:{},r:{},fp:{}};
      for(const k of Object.keys(T)){const s=T[k].song,A=s.filter(x=>x.sec==='A').map(x=>x.mel.join(' ')).join('|');o.meta[k]={bpm:T[k].bpm,ns:T[k].ns,sw:T[k].sw,A};
        const long=k==='fling'||k==='cookie',{buf,stats}=await JFAUDIO.render(long?36:12,{theme:k});let pk=0,ss=0,sb=0,nb=0;const d=buf.getChannelData(0),i4=4*buf.sampleRate;
        for(let i=0;i<d.length;i++){const v=d[i];pk=Math.max(pk,Math.abs(v));ss+=v*v;if(i>=i4){sb+=v*v;nb++;}}
        o.r[k]={peak:+pk.toFixed(3),rms:+Math.sqrt(ss/d.length).toFixed(4),body:long?+Math.sqrt(sb/nb).toFixed(4):undefined,theme:stats.theme,voicesPeak:stats.peak,skipped:stats.skipped};}
      for(const k of ['fling','wind','door']){if(!T[k])continue;
        const {buf,stats}=await JFAUDIO.render(20,{theme:k,segs:[{until:6},{until:10,idle:true},{until:14,reed:true},{until:20,calm:true}]});
        const d=buf.getChannelData(0),sr=buf.sampleRate,env=[];for(let w=0;w<10;w++){let ss=0;for(let i=w*2*sr;i<(w+1)*2*sr;i++)ss+=d[i]*d[i];env.push(+Math.sqrt(ss/(2*sr)).toFixed(4));}
        o.fp[k]={env,scheduled:stats.scheduled,voicesPeak:stats.peak};}
      o.fling20=o.fp.fling;
      // 餅乾島的閒置／地圖／三顆星規則（跟其他島一樣）：16 秒各算一次，數排了幾個音
      if(T.cookie){o.ck={};for(const [n,sg] of [['play',{}],['idle',{idle:true}],['calm',{calm:true}],['reed',{reed:true}]]){
        const {buf,stats}=await JFAUDIO.render(16,{theme:'cookie',segs:[{until:16,...sg}]});let pk=0;for(const v of buf.getChannelData(0))pk=Math.max(pk,Math.abs(v));o.ck[n]={n:stats.scheduled,peak:+pk.toFixed(3)};}}
      return o;}).catch(e=>null);
    if(!a){ok(false,'island songs exist (JFAUDIO._themes)','no per-island songs in this build');await p.context().close();}else{
    const M=a.meta,R=a.r,ID=['fling','wind','door','cookie'];
    ok(a.ids===ID.join()&&a.flingSame&&new Set(ID.map(k=>M[k].A)).size===4&&M.wind.ns===6&&new Set(ID.map(k=>M[k].bpm)).size===4&&M.cookie.sw>M.fling.sw+0.04,
      'four fling-type islands have four different songs (different notes, tempo; wind is in 3/4; cookie swings harder than fling)',JSON.stringify(Object.fromEntries(ID.filter(k=>M[k]).map(k=>[k,[M[k].bpm,M[k].ns,M[k].sw]]))));
    ok(ID.every(k=>R[k]&&R[k].theme===k&&R[k].peak>0.05&&R[k].peak<0.8&&R[k].rms>0.02&&R[k].skipped===0),'each island song renders offline with sound and without touching the limiter',JSON.stringify(R));
    const F=a.fling20;
    ok(F.scheduled===FLING051.scheduled&&F.voicesPeak===FLING051.voicesPeak&&F.env.every((v,i)=>Math.abs(v-FLING051.env[i])<=0.0003),'fling island music unchanged (same 20-second fingerprint as 0.5.1)',JSON.stringify(F));
    const same=k=>{const f=a.fp[k],g=FP060[k];return !!f&&f.scheduled===g.scheduled&&f.voicesPeak===g.voicesPeak&&f.env.every((v,i)=>Math.abs(v-g.env[i])<=0.0003);};
    ok(same('wind')&&same('door'),'windmill and candy-door music unchanged (same 20-second fingerprints as 0.6.0)',JSON.stringify({wind:a.fp.wind,door:a.fp.door}));
    const dB=R.cookie&&R.fling?20*Math.log10(R.cookie.body/R.fling.body):NaN,C=a.ck;
    ok(Math.abs(dB)<=2&&!!C&&C.idle.n<C.play.n&&C.calm.n<C.idle.n&&C.reed.n>=C.play.n+2&&['play','idle','calm','reed'].every(n=>C[n].peak>0.05&&C[n].peak<0.8),
      'cookie song: as loud as fling (within 2 dB); idle/map thin it out like the other islands; 3 stars add a layer',JSON.stringify({dB:+dB.toFixed(2),cookie:R.cookie&&R.cookie.body,fling:R.fling&&R.fling.body,ck:C}));
    // b) 連續換島（彈彈 → 風車 → 糖果門 → 彈彈）：每次都在舊歌的下一拍內換好、同時發聲不會疊成兩份、不跳音
    const sw=await p.evaluate(async()=>{const req=[8,16,23];const {stats}=await JFAUDIO.render(30,{segs:[{until:8},{until:16,theme:'wind'},{until:23,theme:'door'},{until:30,theme:'fling'}]});
      const T=JFAUDIO._themes;if(!stats.switchLog)return null;return {n:stats.switches,log:stats.switchLog.map((s,i)=>({from:s.from,to:s.to,wait:+(s.t-req[i]).toFixed(3),beat:+(60/T[s.from].bpm).toFixed(3)})),voicesPeak:stats.peak,skipped:stats.skipped,theme:stats.theme,kits:stats.kits.length};}).catch(e=>null);
    const single=Math.max(R.fling.voicesPeak,R.wind.voicesPeak,R.door.voicesPeak);
    ok(!!sw&&sw.n===3&&sw.log.map(s=>s.from+'>'+s.to).join()==='fling>wind,wind>door,door>fling'&&sw.log.every(s=>s.wait>=0&&s.wait<=s.beat+0.001)&&sw.voicesPeak<=single+2&&sw.skipped===0&&sw.theme==='fling'&&sw.kits===3,
      'switching songs: on the next beat, no doubled voices, nothing skipped',JSON.stringify({...sw,single}));
    const sc=await p.evaluate(async()=>{const req=[8,15];const {stats}=await JFAUDIO.render(20,{segs:[{until:8},{until:15,theme:'cookie'},{until:20,theme:'door'}]});
      const T=JFAUDIO._themes;if(!stats.switchLog)return null;return {n:stats.switches,log:stats.switchLog.map((s,i)=>({from:s.from,to:s.to,wait:+(s.t-req[i]).toFixed(3),beat:+(60/T[s.from].bpm).toFixed(3)})),voicesPeak:stats.peak,skipped:stats.skipped,theme:stats.theme,kits:stats.kits.join()};}).catch(e=>null);
    const single4=Math.max(...ID.map(k=>R[k]?R[k].voicesPeak:0));
    ok(!!sc&&sc.n===2&&sc.log.map(s=>s.from+'>'+s.to).join()==='fling>cookie,cookie>door'&&sc.log.every(s=>s.wait>=0&&s.wait<=s.beat+0.001)&&sc.voicesPeak<=single4+2&&sc.skipped===0&&sc.theme==='door'&&sc.kits==='fling,cookie,door',
      'switching to and from the cookie song: on the next beat, no doubled voices',JSON.stringify({...sc,single4}));
    // c) 換歌不爆音：換到糖果門島（新歌第一拍沒有聲音），換歌後 0.5 秒內聽到的只剩舊歌的尾巴。R＝同一首舊歌只排到換歌那一刻（不淡出）。
    //    剛換的 10 ms 內 A 跟 R 幾乎一樣（沒有被剪斷）、0.35 秒後 A 幾乎沒聲音（真的淡掉）。
    //    量測工具驗證過：把淡出改成硬切 → early 0.54~0.74；把淡出拿掉 → late 1.0（這兩種都會在這裡變紅）
    //    0.7.1：餅乾島在 B 段第一小節第二拍換（單簧管長音、電鋼琴殼還在響；A 段每個音都在拍內收掉，舊歌本來就沒有尾巴，量不出淡出）
    const fd=await p.evaluate(async()=>{const out=[];for(const [from,at] of [['wind',9],['fling',12.2],['cookie',25.1]]){if(!JFAUDIO._themes[from]){out.push({from,missing:true});continue;}
      const A=await JFAUDIO.render(at+2,{theme:from,segs:[{until:at},{until:at+2,theme:'door'}]}),t=A.stats.switchLog[0].t;
      const R=await JFAUDIO.render(at+2,{theme:from,segs:[{until:t}]}),sr=A.buf.sampleRate,i0=Math.round(t*sr);
      const win=(f,a0,a1)=>{let m=0;for(let c=0;c<2;c++){const x=A.buf.getChannelData(c),y=R.buf.getChannelData(c);for(let i=i0+Math.round(a0*sr);i<i0+Math.round(a1*sr);i++)m=Math.max(m,f(x[i],y[i]));}return m;};
      const pre=win((x,y)=>Math.abs(x-y),-1,0),eR=win((x,y)=>Math.abs(y),0,0.01),lR=win((x,y)=>Math.abs(y),0.35,0.5);
      out.push({from,pre:+pre.toExponential(1),eRef:+eR.toFixed(3),early:+(win((x,y)=>Math.abs(x-y),0,0.01)/eR).toFixed(3),lRef:+lR.toFixed(3),late:+(win((x,y)=>Math.abs(x),0.35,0.5)/lR).toFixed(3)});}return out;}).catch(e=>null);
    ok(!!fd&&fd.length===3&&fd.every(f=>f.pre<1e-5&&f.eRef>=0.05&&f.lRef>=0.03&&f.early<=0.15&&f.late<=0.25),'switching songs fades the old one out, cookie included (no cut = no click)',JSON.stringify(fd));
    // d0) 「喀滋」（酥酥餅乾碎掉）：音樂關著也算得出來、不爆；跟 啵／黏住／玻璃／按鈕 分得開。
    //     特徵：八度頻帶能量（對數、去平均）的相似度＋頻譜平坦度（喀滋是雜音顆粒＝平坦；其他四個都是有音高的聲音）。
    //     量測工具本身：同一個聲音相似度 1.000；把喀滋換成啵 → 相似度 1、平坦度 0.03（會變紅）
    const cr=await p.evaluate(async()=>{const feat=d=>{const sr=44100,N=16384,re=new Float64Array(N),im=new Float64Array(N);for(let i=0;i<N&&i<d.length;i++)re[i]=d[i]*(0.5-0.5*Math.cos(2*Math.PI*i/N));
        for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
        for(let len=2;len<=N;len<<=1){const a=-2*Math.PI/len;for(let i=0;i<N;i+=len)for(let k=0;k<len/2;k++){const c=Math.cos(a*k),s=Math.sin(a*k),xr=re[i+k+len/2]*c-im[i+k+len/2]*s,xi=re[i+k+len/2]*s+im[i+k+len/2]*c;re[i+k+len/2]=re[i+k]-xr;im[i+k+len/2]=im[i+k]-xi;re[i+k]+=xr;im[i+k]+=xi;}}
        const P=k=>re[k]*re[k]+im[k]*im[k],bands=[];for(let f=125;f<=16000;f*=2){let e=0;for(let k=Math.floor(f/1.414*N/sr);k<Math.floor(f*1.414*N/sr);k++)e+=P(k);bands.push(10*Math.log10(e+1e-12));}
        let lg=0,ar=0,c=0;for(let k=Math.floor(200*N/sr);k<Math.floor(12000*N/sr);k++){const x=P(k)+1e-12;lg+=Math.log(x);ar+=x;c++;}
        let pk=0,last=0;for(const x of d)pk=Math.max(pk,Math.abs(x));for(let i=0;i<d.length;i++)if(Math.abs(d[i])>pk*0.0316)last=i;
        const m=bands.reduce((x,y)=>x+y)/bands.length;return {bands:bands.map(x=>x-m),flat:+(Math.exp(lg/c)/(ar/c)).toFixed(3),peak:+pk.toFixed(3),ms:Math.round((last/sr-0.05)*1000)};};
      const cos=(x,y)=>{let s=0,a=0,b=0;for(let i=0;i<x.length;i++){s+=x[i]*y[i];a+=x[i]*x[i];b+=y[i]*y[i];}return +(s/Math.sqrt(a*b)).toFixed(3);};
      const o={};for(const n of ['crumb','pop','stick','glass','button']){const {buf,stats}=await JFAUDIO.render(0.8,{music:false,sfx:[{t:0.05,name:n,o:{spd:500}}]});o[n]={...feat(buf.getChannelData(0)),n:stats.scheduled};}
      const out={crumb:{flat:o.crumb.flat,peak:o.crumb.peak,ms:o.crumb.ms,n:o.crumb.n},self:cos(o.crumb.bands,o.crumb.bands)};
      for(const n of ['pop','stick','glass','button'])out[n]={cos:cos(o.crumb.bands,o[n].bands),flat:o[n].flat};return out;}).catch(e=>null);
    const OTH=['pop','stick','glass','button'];
    ok(!!cr&&cr.self===1&&cr.crumb.n>=1&&cr.crumb.peak>0.05&&cr.crumb.peak<0.8&&cr.crumb.ms>=60&&cr.crumb.ms<=400&&cr.crumb.flat>=0.2&&OTH.every(n=>cr[n].cos<=0.8&&cr[n].flat<=0.1),
      'crumb sound renders offline (music off) and is clearly different from pop / stick / glass / button',JSON.stringify(cr));
    // d1) 喀滋裡那個很小聲的音跟著和弦走（同一個喀滋，三座島前奏和弦不同：彈彈 C→G4、糖果門 Eb→Bb4、餅乾 Fmaj7→C4）；
    //     四種喀滋輪流（彼此不像）；50 ms 內連續兩下只響一下
    const cp=await p.evaluate(async()=>{const g=async th=>{const {buf}=await JFAUDIO.render(0.5,{theme:th,music:false,sfx:[{t:0.05,name:'crumb'}]});const d=buf.getChannelData(0);
        const goe=f=>{let s1=0,s2=0;const w=2*Math.cos(2*Math.PI*f/44100);for(let i=0;i<d.length;i++){const s0=d[i]+w*s1-s2;s2=s1;s1=s0;}return s1*s1+s2*s2-w*s1*s2;};
        return {G4:goe(392),Bb4:goe(466.16),C4:goe(261.63)};};
      const o={fling:await g('fling'),door:await g('door'),cookie:await g('cookie')};
      const {buf}=await JFAUDIO.render(1.2,{music:false,sfx:[0.05,0.35,0.65,0.95].map(t=>({t,name:'crumb'}))});const d=buf.getChannelData(0),S=[0,1,2,3].map(i=>d.slice(Math.round((0.05+0.3*i)*44100),Math.round((0.05+0.3*i)*44100)+8000));
      o.varCorr=[[0,1],[1,2],[2,3],[0,3],[0,2],[1,3]].map(([x,y])=>{let s=0,a=0,b=0;for(let i=0;i<8000;i++){s+=S[x][i]*S[y][i];a+=S[x][i]**2;b+=S[y][i]**2;}return +(s/Math.sqrt(a*b)).toFixed(3);});
      const q=await JFAUDIO.render(0.5,{music:false,sfx:[{t:0.05,name:'crumb'},{t:0.08,name:'crumb'}]});o.twoIn30ms=q.stats.scheduled;
      const q2=await JFAUDIO.render(0.5,{music:false,sfx:[{t:0.05,name:'crumb'},{t:0.2,name:'crumb'}]});o.twoApart=q2.stats.scheduled;return o;}).catch(e=>null);
    const rr=(x,y)=>x/(y||1e-12);
    ok(!!cp&&rr(cp.fling.G4,cp.fling.Bb4)>=10&&rr(cp.door.Bb4,cp.door.G4)>=10&&rr(cp.cookie.C4,Math.max(cp.cookie.G4,cp.cookie.Bb4))>=10&&cp.varCorr.every(c=>Math.abs(c)<0.5)&&cp.twoIn30ms>=1&&cp.twoApart===2*cp.twoIn30ms,
      'crumb follows the current chord, rotates four different crumbles, and two crumbs within 30 ms play once',
      JSON.stringify(cp&&{fling:rr(cp.fling.G4,cp.fling.Bb4).toFixed(0),door:rr(cp.door.Bb4,cp.door.G4).toFixed(0),cookie:rr(cp.cookie.C4,Math.max(cp.cookie.G4,cp.cookie.Bb4)).toFixed(0),varCorr:cp.varCorr,twoIn30ms:cp.twoIn30ms,twoApart:cp.twoApart}));
    await p.context().close();}
    // d) 真的玩：地圖上在彈彈島＝彈彈島的歌；跳到風車島換風車島的歌、進房間不重來；經過圈圈島（彈系引擎停著）再到糖果門島，醒來就是糖果門島的歌；
    //    再進彈彈島換回來。音樂開關換歌後還是關著；整段只有一套彈系引擎、不跳音、同時發聲數正常
    const q=await open(b,{width:412,height:915},'',{unlock:true});
    await q.click('#bPlay');await toMapReady(q);
    const l0=await poll(q,()=>JFAUDIO.stats()&&JFAUDIO.stats().state==='running'&&(JFAUDIO.theme||'none'));
    await hop(q,'wind');const l1=await poll(q,()=>JFAUDIO.stats().theme==='wind'&&JFAUDIO.stats().switches,null,4000);
    await q.click('#cGo');await poll(q,()=>JI.cur==='wind'&&JF.flow==='play');const l2=await q.evaluate(()=>({theme:JFAUDIO.theme,sw:JFAUDIO.stats().switches}));
    await q.click('#bMap');await toMapReady(q);await vol(q,'vMus',0);
    await hop(q,'loop');await poll(q,()=>JI.audio().loop.state==='running'&&JI.audio().fling.state==='suspended');
    await hop(q,'door');const l3=await poll(q,()=>{const a=JI.audio(),s=JFAUDIO.stats();return a.fling.state==='running'&&a.loop.state==='suspended'&&s.theme==='door'&&s;},null,4000);
    await vol(q,'vMus',100);
    await q.evaluate(()=>JF.go(0,'fling'));await poll(q,()=>JI.cur==='fling'&&JF.flow==='play');
    const l4=await poll(q,()=>{const s=JFAUDIO.stats();return s.theme==='fling'&&s;},null,4000);
    ok(l0==='fling'&&l1===1&&l2.theme==='wind'&&l2.sw===1&&l3&&l3.musicOn===false&&l4&&l4.musicOn===true&&l4.switches===3&&!!l4.switchLog&&
      l4.switchLog.map(s=>s.from+'>'+s.to).join()==='fling>wind,wind>door,door>fling'&&l4.kits.length===3&&l4.skipped===0&&l4.peak<=20,
      'live: each fling-type island plays its own song; entering a room keeps it; waking from the loop island switches at once',
      JSON.stringify({l0,l1,l2,door:l3&&{theme:l3.theme,musicOn:l3.musicOn},fling:l4&&{switches:l4.switches,kits:l4.kits,late:l4.late,skipped:l4.skipped,voicesPeak:l4.peak}}));
    ok(q._errs.length===0,'no errors while switching island songs',JSON.stringify(q._errs));
    await q.context().close();
    // e) 上次站在風車島的玩家：一按開始就是風車島的歌（不是先放彈彈島再換），預先算音先算風車島的樂器（陶笛）
    const w=await open(b,{width:412,height:915},'',{init:`try{if(!sessionStorage.getItem('ulw')){sessionStorage.setItem('ulw','1');localStorage.setItem('jfgame.hub',JSON.stringify({v:1,at:'wind',opened:0,pick:[],hops:0,cleared:{},unlocked:{wind:1,door:1}}));}}catch(e){}`});
    await w.click('#bPlay');await toMapReady(w);
    const w1=await poll(w,()=>{const s=JFAUDIO.stats();return s&&s.state==='running'&&s.cached>=20&&s;},null,8000);
    ok(!!w1&&w1.theme==='wind'&&w1.switches===0&&w1.kits.join()==='wind'&&w.evaluate&&(await w.evaluate(()=>JI.at))==='wind'&&w._errs.length===0,
      'starting on the windmill island plays its song from the first note (no fling song first), prewarm runs',JSON.stringify(w1&&{theme:w1.theme,switches:w1.switches,kits:w1.kits,cached:w1.cached,errs:w._errs}));
    await w.context().close();
  }

  // 20) 第 5 座島：餅乾島（0.7.0，新東西「酥酥餅乾」：站過一次、跳走就碎）
  //     a. 糖果門島過了 3 間的紀錄（★29）：地圖上有第 5 座島（名牌「🔒 3/4」、在畫面內），卡片說在糖果門島過 4 間、進不去
  //     b. 過糖果門島第 4 間（★32）→ 過關面板說開島（同時走到 ★30 的小花）；重新整理不再慶祝
  //     c. 六間依序解鎖：每次回地圖只有「過了的＋下一間」開著、點鎖住的不會進去；每間目標寫「最多彈 N 次」，三星路線在 N 下內三星過關（真的在頁面上彈）
  //     d. 餅乾的畫法（讀畫素，拿掉畫法就變紅）：完整的＝奶油黃＋巧克力豆；黏著時有裂痕、瞄準時變虛線；跳走那一下碎塊往下掉；
  //        之後原位置只剩淡淡的屑（不是整塊，也不是什麼都沒有）；按重來＝餅乾回來
  //     e. 碎掉之後回地圖（暫停）再回來：還是碎的、不會再碎一次（不會再噴一次碎塊）
  {
    // 紀錄用 o.seed 放（不用 init script）：這一節要重新整理、還要開空白頁確認寫進去了；init script 版本實測三種壞法都會把玩過的紀錄蓋回 ★29：
    //   ① 空白頁＝新分頁、sessionStorage 是空的，init script 在那裡也會跑；② 重新整理那一刻偶爾讀不到 sessionStorage；
    //   ③ init script 一碰 localStorage，新文件偶爾整個看到空的那一份（見 open() 的說明）
    const R29={};for(const k of ['r1','r2','r3','r4','b1','b2','r8','r9','d1'])R29[k]={tries:1,wins:1,best:3,fewest:2,replays:0,pops:0};R29.r5={tries:1,wins:1,best:2,fewest:3,replays:0,pops:0};
    const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.fling':JSON.stringify({v:3,plays:1,sec:0,rooms:R29,input:{screen:0,jelly:0,key:0}})}});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(150);
    const a0=await p.evaluate(()=>{const e=document.querySelector('#iCookie'),r=e&&e.querySelector('.pill').getBoundingClientRect();
      return {btn:!!e,pill:e&&e.querySelector('.pill i').textContent,name:e&&e.querySelector('.pill b').textContent,inV:!!r&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,total:JI.total(),locked:JI.locked('cookie'),gate:JI.rule.rooms+JI.rule.after('cookie'),cele:JI.cele,rn:document.getElementById('rN').textContent};});
    await hop(p,'cookie');const a1=await p.evaluate(()=>({how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,locked:document.getElementById('card').classList.contains('locked'),isl:document.getElementById('card').dataset.isl}));
    await p.evaluate(()=>JI.enter('cookie',0));const a2=await p.evaluate(()=>({flow:JI.flow,cur:JI.cur}));if(a2.flow==='isle')await p.evaluate(()=>JI.toMap());
    ok(a0.btn&&a0.inV&&a0.pill==='🔒 3/4'&&a0.total===29&&a0.locked&&a0.gate==='4door'&&!a0.cele&&a0.rn==='★ 29/180'&&a1.how===LOCKHOW('Candy Door Island',3)&&a1.go==='Go to Candy Door Island'&&a1.locked&&a1.isl==='cookie'&&a2.flow==='map'&&!a2.cur,
      'cookie island on the map: 3 rooms on Candy Door Island = still locked (3/4), cannot enter, the big button goes to Candy Door Island',JSON.stringify({a0,a1,a2}));
    // b. 過糖果門島第 4 間（r10）→ ★32
    await p.evaluate(()=>JF.go(3,'door'));await poll(p,()=>JI.cur==='door'&&JF.key==='r10'&&JF.state.mode==='stuck');const wonD4=await route(p,'r10'),nw2=await gotNew(p);
    await p.click('#bMap');await toMapReady(p);
    const b0=await p.evaluate(()=>({q:JI.celeQ.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')).join(),locked:JI.locked('cookie'),pill:document.querySelector('#iCookie .pill i').textContent,total:JI.total()}));
    await p.waitForTimeout(600);await p.screenshot({path:`${OUT}/map-cookie-opens.png`});await poll(p,()=>!JI.cele,null,10000);
    ok(!!wonD4&&b0.total===32&&b0.q===''&&nw2==='New island!:Cookie Island|New look: Flower!'&&!b0.locked&&b0.pill==='★ 0/18','4th room on Candy Door Island: the clear sheet says cookie island opened (and the flower at ★30); it is open on the map, no late celebration',JSON.stringify({...b0,nw2}));
    // c. 六間依序解鎖
    const pat=()=>p.evaluate(()=>[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''));
    const CKPIX=`(b=>{const c=document.getElementById('cv'),k=c.width/innerWidth,L=JF.layout,x=Math.round((L.RX+b.x*L.SC)*k)+1,y=Math.round((L.RY+b.y*L.SC)*k)+1,w=Math.max(1,Math.round(b.w*L.SC*k)-2),h=Math.max(1,Math.round(b.h*L.SC*k)-2);
      const d=c.getContext('2d').getImageData(x,y,w,h).data,n=w*h;let fill=0,chip=0,ink=0;
      for(let i=0;i<d.length;i+=4){const r=d[i],g=d[i+1],q=d[i+2];if(Math.abs(r-246)+Math.abs(g-220)+Math.abs(q-147)<45)fill++;else if(Math.abs(r-122)+Math.abs(g-74)+Math.abs(q-42)<70)chip++;if(r<240||q<212)ink++;}
      return {fill:+(fill/n).toFixed(3),chip:+(chip/n).toFixed(3),ink:+(ink/n).toFixed(3),n};})`;
    const pix=bx=>p.evaluate(([F,bx])=>eval(F)(bx),[CKPIX,bx]);
    const ck=(key,ci)=>{return p.evaluate(([key,ci])=>{const b=JFCORE.ROOMS.find(r=>r.key===key).blocks.filter(q=>q.t==='c')[ci];return {x:b.x,y:b.y,w:b.w,h:b.h};},[key,ci]);};
    await hop(p,'cookie');const tiles=[await pat()];let lockedTap=null;const rooms=[];let pixInfo=null,resumeInfo=null;
    for(let i=0;i<6;i++){const key=SETS.cookie[i];
      if(i===0){const bx=await p.locator('#cRooms button').nth(1).boundingBox();const n0=await p.evaluate(()=>JI.nudges);await p.mouse.click(bx.x+bx.width/2,bx.y+bx.height/2);await p.waitForTimeout(150);lockedTap=await p.evaluate(n0=>({flow:JI.flow,cur:JI.cur,nudged:JI.nudges===n0+1}),n0);}   // 真的點（鎖住的磚 aria-disabled）
      await p.click(`#cRooms button:nth-child(${i+1})`);await poll(p,key=>JI.cur==='cookie'&&JF.key===key&&JF.state.mode==='stuck'&&JF.state.launches===0,key);
      const goal=await p.evaluate(()=>({t:JF.goalText,limit:JF.limit,hud:document.getElementById('hRoom').textContent,isl:document.body.dataset.isl}));
      if(i===0){   // d. 畫法：c1 的兩塊餅乾一開始都是完整的
        const B0=await ck('c1',0),B1=await ck('c1',1);await p.waitForTimeout(200);
        const i0=await pix(B0),i1=await pix(B1),d0=await p.evaluate(()=>JF.cookie);
        await p.screenshot({path:`${OUT}/cookie-c1-start.png`});
        // 第 1 下：黏到第 1 塊餅乾上面 → 裂痕；拉著瞄準 → 那塊變虛線（拉回原點放手＝取消，不會彈出去）
        await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.c1[0]);await waitRest(p);
        const on=await poll(p,()=>JF.state.on===0&&JF.cookie.cracked===1&&JF.cookie);
        const L=await p.evaluate(()=>JF.layout);await p.mouse.move(L.DRAG.x,L.DRAG.y);await p.mouse.down();for(let k=1;k<=6;k++)await p.mouse.move(L.DRAG.x-6*k,L.DRAG.y+12*k);
        const aim=await poll(p,()=>JF.cookie.aim===1&&JF.cookie);await p.screenshot({path:`${OUT}/cookie-c1-aim.png`});
        for(let k=5;k>=0;k--)await p.mouse.move(L.DRAG.x-6*k,L.DRAG.y+12*k);await p.mouse.up();await p.waitForTimeout(100);
        const still1=await p.evaluate(()=>({l:JF.state.launches,crumb:JF.state.crumb,on:JF.state.on}));
        // 第 2 下（從餅乾上跳走）：每一幀（遊戲畫完之後）記下碎塊的數量和那一帶的畫素
        await p.evaluate(([F,B])=>{const f=eval(F),R={x:B.x-12,y:B.y-4,w:B.w+24,h:B.h+70};window.__ck=[];(function g(){const s=JF.state;__ck.push({frags:JF.cookie.frags,crumb:s.crumb,...f(R)});if(__ck.length<400&&(__ck.length<20||JF.cookie.frags>0||s.mode==='fly'))requestAnimationFrame(g);})();},[CKPIX,B0]);
        await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.c1[1]);await waitRest(p);await poll(p,()=>JF.cookie.frags===0,null,4000);await p.waitForTimeout(500);
        const S=await p.evaluate(()=>window.__ck),fx=S.filter(x=>x.frags>0),fxPix=Math.max(0,...fx.map(x=>Math.round(x.fill*x.n))),crumbFrames=S.filter(x=>x.crumb&1).length;   // 碎塊的奶油黃畫素（絕對數量，跟完整那塊比）
        const ghost=await pix(B0),d1=await p.evaluate(()=>({...JF.cookie,crumb:JF.state.crumb,on:JF.state.on}));
        await p.screenshot({path:`${OUT}/cookie-c1-crumbled.png`});
        // 重來：兩塊都回來
        await p.click('#bRestart');await poll(p,()=>JF.state.launches===0&&JF.state.crumb===0&&JF.state.mode==='stuck');await p.waitForTimeout(250);
        const back0=await pix(B0),d2=await p.evaluate(()=>JF.cookie);
        pixInfo={i0,i1,d0,on,aim:aim&&aim.aim,still1,fxFrames:fx.length,fxPix,crumbFrames,ghost,d1,back0,d2};
        ok(i0.fill>=0.3&&i0.chip>=0.03&&i1.fill>=0.3&&i1.chip>=0.03&&d0.n===2&&d0.ghost===0,'cookie is drawn: butter yellow with big chocolate chips (pixels)',JSON.stringify({i0,i1,drawn:d0}));
        ok(!!on&&on.cracked===1&&!!aim&&still1.l===1&&still1.crumb===0&&still1.on===0,'standing on a cookie: cracks; aiming from it: dashed edge; cancelling the pull does not crumble it',JSON.stringify({on,aim,still1}));
        ok(fx.length>=1&&fxPix>=0.25*i0.fill*i0.n&&crumbFrames>=1&&d1.crumbles===1&&d1.crumb===1&&d1.on===-1,'jumping off: the cookie breaks into falling pieces on screen (pixels, frame by frame)',JSON.stringify({fxFrames:fx.length,fxPix,whole:Math.round(i0.fill*i0.n),crumbles:d1.crumbles}));
        ok(ghost.fill<=0.05&&ghost.chip<0.02&&ghost.ink>=0.01&&d1.ghost===1&&d1.n===1,'after it crumbles: only faint crumbs stay where it was (not the whole cookie, not nothing)',JSON.stringify({ghost,drawn:d1}));
        ok(back0.fill>=0.3&&back0.chip>=0.03&&d2.n===2&&d2.ghost===0,'restart brings the cookie back (drawn whole again)',JSON.stringify({back0,drawn:d2}));
      }
      let won;
      if(i===1){   // e. c2：碎掉餅乾牆之後回地圖、再回來
        for(const [a,pw] of ROUTES.c2.slice(0,2)){await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]);await waitRest(p);}
        await poll(p,()=>JF.cookie.frags===0,null,4000);const r0=await p.evaluate(()=>({crumb:JF.state.crumb,crumbles:JF.cookie.crumbles,l:JF.state.launches}));
        await p.click('#bMap');await toMapReady(p);const go=await p.textContent('#cGo');await p.click('#cGo');await poll(p,()=>JI.cur==='cookie'&&JF.flow==='play');await frames(p,12);
        const r1=await p.evaluate(()=>({crumb:JF.state.crumb,crumbles:JF.cookie.crumbles,frags:JF.cookie.frags,ghost:JF.cookie.ghost,n:JF.cookie.n,l:JF.state.launches,key:JF.key}));
        resumeInfo={r0,go,r1};
        ok(r0.crumb===1&&go==='Continue room 2'&&r1.key==='c2'&&r1.crumb===1&&r1.crumbles===r0.crumbles&&r1.frags===0&&r1.ghost===1&&r1.n===0&&r1.l===r0.l,'pause on the map after a cookie crumbled: comes back still crumbled, no second crumble',JSON.stringify(resumeInfo));
        await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.c2[2]);await waitRest(p);
        won=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
      }else won=await route(p,key);
      const s=await p.evaluate(()=>({l:JF.state.launches,got:JF.state.got,on:document.querySelectorAll('#sStars i.on').length}));
      rooms.push({key,goal:goal.t,limit:goal.limit,hud:goal.hud,isl:goal.isl,won:!!won,...s});
      if(i===0||i===5)await p.screenshot({path:`${OUT}/cookie-won-${key}.png`});
      await p.click('#bMap');await toMapReady(p);tiles.push(await pat());}
    const LIMC={c1:6,c2:5,c3:5,c4:6,c5:6,c6:7};
    ok(tiles.join(' ')==='N_____ ON____ OON___ OOON__ OOOON_ OOOOON OOOOOO'&&lockedTap&&lockedTap.flow==='map'&&!lockedTap.cur&&lockedTap.nudged,'cookie island rooms open one by one; a locked room cannot be entered',JSON.stringify({tiles,lockedTap}));
    ok(rooms.length===6&&rooms.every((r,i)=>r.won&&r.got===7&&r.on===3&&r.limit===LIMC[r.key]&&r.l<=r.limit&&r.goal===`All 3 ★ · up to ${r.limit} flings`&&r.hud===`Room ${i+1}/6`&&r.isl==='cookie'),
      'cookie island: every room shows its N and is cleared with 3 stars within N (real page)',JSON.stringify(rooms));
    // 重新整理：不再慶祝開島、島還是開著
    const dur=await durable(p,'jfgame.hub',H=>H&&H.unlocked&&H.unlocked.cookie===1)&&await durable(p,'jfgame.fling',S=>S&&S.rooms&&S.rooms.c6&&S.rooms.c6.best===3);
    await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(200);
    const r3=await p.evaluate(()=>({cele:JI.celeQ.filter(c=>c.kind==='open').length,locked:JI.locked('cookie'),stars:JI.stars('cookie')}));
    ok(dur&&r3.cele===0&&!r3.locked&&r3.stars===18,'after reload: cookie island stays open, no repeat celebration',JSON.stringify({dur,...r3}));
    ok(p._errs.length===0,'no errors on the cookie island',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 21) 地圖可以捲動（0.8.0）：島的位置是 10 格的資料（左右交錯往下走的小路），只畫 ORDER 裡真的有的島；放不下就上下捲
  //     a. 5 種螢幕（Pixel 7 dsf 2.625、iPhone、280 寬、平板、橫向）× 英／中 × 全新紀錄（0.9.0 起四座鎖著）／全開 × 6 座真島（0.9.0 起；原本 5 座）／10 格（?dev=1&slots=10，後 4 格是假的佔位島）：
  //        每座島捲到它時整顆看得到、每段跳石路置中時 ≥2 顆整顆露出而且沒有被名牌蓋到、名牌不壓別的島（MAPSCAN）；打開地圖時英雄的島在可視區
  //        （0.8.x 還有「平板 5 座島不捲」：6 座島之後 5 種螢幕都會捲，拿掉；捲不動的畫面改由 edge 第 24 節 e 用 1920×1080 測）
  //     b. 正式畫面（沒有 dev）：?slots=10 沒有用、只有 6 個島按鈕（0.9.0 起）、沒有 JI.mapSlots
  //     c. 滑鼠：拖曳會捲、夾在範圍內、滾輪會捲；點島（手抖 3 px）照樣跳島、不算拖；從島上開始拖＝捲、放手不跳島（拖回原位放手也不算點）
  //     d. 真觸控（CDP）：手指拖會捲；滑完馬上（< 400 ms）點島照樣跳島（第一版用時間窗吃掉拖曳後的點擊，這裡紅過）；從島上開始拖不跳島
  //     e. 跳島時鏡頭跟著英雄移到目的地（畫面外的島）：每幀往同一個方向、中間有好幾格、落地那一幀已經到位；點到半個露出來的島＝置中
  //     f. 重新整理後英雄的島在可視區（10 格、英雄在最後一格；正式的 6 座島（0.9.0 起）在 320×568 會捲的畫面）；捲走之後進島再回地圖＝回到英雄的島
  //     g. 鍵盤 Tab 到畫面外的島＝鏡頭移過去；Enter 跳過去（佔位島不吃 Tab）
  //     h. 開新島的慶祝：那座島在畫面外 → 鏡頭先移過去給孩子看，慶祝完回英雄的島
  //     i. 捲動時不重畫世界圖層、島按鈕的 top 不變（只改 #isles 的 transform，不重排版面）
  {
    const sum=[];
    for(const [nm,w,h,o0] of [['pixel7',412,915,{dsf:2.625,touch:true,mobile:true}],['iphone',390,844,{}],['w280',280,653,{}],['tablet',820,1180,{}],['landscape',915,412,{}]])
      for(const lang of ['en','zh-Hant'])for(const open_ of [false,true])for(const n of [9,10]){   // 0.9.0：真的島 5 → 6 座；0.10.0：7 座（10 格＝7 座真島＋3 個佔位島）；0.11.0：8 座（＋2 個佔位島）；0.12.0：9 座（＋1 個佔位島）
        // 0.13.0：10 座真島＝10 格全滿 → n＝9 是正式畫面、n＝10 是 ?dev=1&slots=10，兩種都是 10 座島、0 個佔位島（n 只用來切換網址）
        const p=await open(b,{width:w,height:h},'?lang='+lang+(n===10?'&dev=1&slots=10':''),{...o0,unlock:open_});
        await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(80);
        const s=await p.evaluate(MAPSCAN);
        const x=await p.evaluate(INVIEW_ID=>({btn:document.querySelectorAll('.isl-btn').length,ph:document.querySelectorAll('.isl-btn[data-ph]').length,at:JI.at,atIn:(new Function('return '+INVIEW_ID))()('fling'),lk:[...document.querySelectorAll('.isl-btn.locked:not([data-ph])')].map(e=>e.dataset.isl).join()}),INVIEW.toString());
        // 0.9.0：拿掉「平板 5 座島不捲」——6 座島在這 5 種螢幕都放不下（縮 20% 也不夠），全部會捲（第 25 節有量到的數字；捲不動的畫面改由 edge 第 24 節 fhd 測）
        const good=s.bad.length===0&&s.n===10&&x.btn===10&&x.ph===0&&x.atIn&&x.lk===(open_?'':'loop,wind,door,cookie,drift,pipe,mirror,film,buddy')&&p._errs.length===0;
        sum.push(`${nm}/${lang}/${open_?'open':'new'}/${n}: IR ${s.IR} scroll ${s.max}`);
        ok(good,`0.8.0 map ${nm} ${lang} ${open_?'all open':'fresh'} ${n} slots: every island fully visible when scrolled to, every stone path 2+ whole stones and none under a name, names clear of other islands`,JSON.stringify({...s,...x,e:p._errs.slice(0,2)}));
        if(lang==='en'&&!open_)await p.screenshot({path:`${OUT}/map080-${nm}-${n}.png`});
        await p.context().close();
      }
    console.log('  sizes: '+sum.filter((_,i)=>i%4===0||i%4===1).join(' · '));
  }
  {
    const p=await open(b,{width:412,height:915},'?slots=10&first=5');await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(()=>({btn:document.querySelectorAll('.isl-btn').length,ph:document.querySelectorAll('.isl-btn[data-ph]').length,hook:typeof JI.mapSlots,ids:JI.layout.ids.join(),st:JI.stones().length}));
    const q=await open(b,{width:412,height:915},'?dev=1');await q.click('#bPlay');await toMapReady(q);
    const r2=await q.evaluate(()=>({btn:document.querySelectorAll('.isl-btn').length,hook:typeof JI.mapSlots,ids:JI.layout.ids.join()}));
    ok(r.btn===10&&r.ph===0&&r.hook==='undefined'&&r.ids==='fling,loop,wind,door,cookie,drift,pipe,mirror,film,buddy'&&r.st===9&&r2.btn===10&&r2.hook==='function'&&r2.ids===r.ids&&p._errs.length===0,
      'release build: only the 10 real islands on the map (no placeholder islands, slots param ignored without dev)',JSON.stringify({r,r2}));
    await p.context().close();await q.context().close();
  }
  {
    // c. 滑鼠（Pixel 大小、10 格：可以捲 ~420 px）
    const p=await open(b,{width:412,height:915},'?dev=1&slots=10');await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(100);
    const cam=()=>p.evaluate(()=>JI.cam);
    const sea=await p.evaluate(()=>{const cv=document.getElementById('cv');for(let y=JI.cam.top+40;y<JI.cam.bottom-40;y+=6)for(const x of [innerWidth/2,innerWidth/2-24,innerWidth/2+24])if(document.elementFromPoint(x,y)===cv)return {x,y};return null;});
    const settle=()=>poll(p,()=>{const c=JI.cam;if(window.__lc===c.y)return true;window.__lc=c.y;return false;},null,4000);
    const c0=await cam();
    await p.mouse.move(sea.x,sea.y+120);await p.mouse.down();for(let k=1;k<=11;k++){await p.mouse.move(sea.x,sea.y+120-20*k);}
    const mid=await cam();await p.waitForTimeout(150);await p.mouse.up();await settle();const c1=await cam();
    // 夾在範圍內：往上拖很遠＝最底；往下拖很遠＝最頂
    await p.mouse.move(sea.x,sea.y);await p.mouse.down();for(let k=1;k<=12;k++)await p.mouse.move(sea.x,sea.y-k*200);const top=await cam();await p.waitForTimeout(150);await p.mouse.up();
    await p.mouse.move(sea.x,sea.y);await p.mouse.down();for(let k=1;k<=12;k++)await p.mouse.move(sea.x,sea.y+k*300);const bot=await cam();await p.waitForTimeout(150);await p.mouse.up();await settle();
    // 滾輪
    await p.mouse.move(sea.x,sea.y);await p.mouse.wheel(0,120);const w1=await poll(p,()=>JI.cam.y>0&&JI.cam);await p.mouse.wheel(0,99999);const w2=await poll(p,()=>JI.cam.y>=JI.cam.max&&JI.cam);
    await p.mouse.wheel(0,-99999);const w3=await poll(p,()=>JI.cam.y===0&&JI.cam);
    ok(c0.y===0&&c0.max>300&&!!sea&&mid.drag&&Math.abs(mid.y-200)<=2&&c1.y>=mid.y-1&&c1.y<=c1.max&&!c1.drag&&top.y===top.max&&bot.y===0&&!!w1&&Math.abs(w1.y-120)<=1&&!!w2&&w2.y===w2.max&&!!w3&&p._errs.length===0,
      'mouse drag scrolls the map, clamped at both ends; wheel scrolls',JSON.stringify({c0:c0.y,max:c0.max,sea,mid:{y:mid.y,drag:mid.drag},c1:c1.y,top:top.y,bot:bot.y,w1:w1&&w1.y,w2:w2&&w2.y,w3:w3&&w3.y}));
    // 點島：手抖 3 px＝點（跳島），不算拖
    const L=await p.evaluate(()=>JI.layout.pos);
    await p.mouse.move(L.loop.x,L.loop.y);await p.mouse.down();await p.mouse.move(L.loop.x+3,L.loop.y+2);const d1=await cam();await p.mouse.up();
    const hop1=await poll(p,()=>JI.flow==='map'&&JI.at==='loop',null,4000);
    // 從島上開始拖：捲、不跳島；拖回原位放手（同一個按鈕上放開＝瀏覽器會送 click）也不算點
    const L2=await p.evaluate(()=>JI.layout.pos),c2=await cam();
    await p.mouse.move(L2.wind.x,L2.wind.y);await p.mouse.down();for(let k=1;k<=8;k++)await p.mouse.move(L2.wind.x,L2.wind.y-10*k);const d2=await cam();
    for(let k=7;k>=0;k--)await p.mouse.move(L2.wind.x,L2.wind.y-10*k);await p.waitForTimeout(120);await p.mouse.up();await p.waitForTimeout(400);
    const after=await p.evaluate(()=>({flow:JI.flow,at:JI.at,hops:JI.stats().hops}));
    await p.mouse.move(L2.wind.x,L2.wind.y);await p.mouse.down();for(let k=1;k<=8;k++)await p.mouse.move(L2.wind.x,L2.wind.y-10*k);await p.mouse.up();await p.waitForTimeout(400);
    const after2=await p.evaluate(()=>({flow:JI.flow,at:JI.at,hops:JI.stats().hops,cam:JI.cam.y}));
    ok(!d1.drag&&!!hop1&&d2.drag&&Math.abs((d2.y-c2.y)-70)<=2&&after.flow==='map'&&after.at==='loop'&&after.hops===1&&after2.at==='loop'&&after2.hops===1&&p._errs.length===0,
      'a tap with a 3 px wobble still hops; a drag that starts on an island scrolls and never hops (even when let go on the same island)',JSON.stringify({d1:d1.drag,hop1:!!hop1,c2:c2.y,d2:{y:d2.y,drag:d2.drag},after,after2}));
    // i. 捲動時不重畫世界圖層、島按鈕的 top 不變（只改 #isles 的 transform）
    const s0=await p.evaluate(()=>({b:JI.cam.builds,top:document.getElementById('iFling').style.top,tf:document.getElementById('isles').style.transform}));
    await p.mouse.move(sea.x,sea.y);for(let k=0;k<6;k++){await p.mouse.wheel(0,k%2?-90:150);await frames(p,3);}
    const s1=await p.evaluate(()=>({b:JI.cam.builds,top:document.getElementById('iFling').style.top,tf:document.getElementById('isles').style.transform,y:JI.cam.y}));
    ok(s1.b===s0.b&&s1.top===s0.top&&s1.tf!==s0.tf&&/translate3d/.test(s1.tf)&&p._errs.length===0,'scrolling moves #isles by transform only: no static-layer rebuild, island buttons keep their top',JSON.stringify({s0,s1}));
    await p.context().close();
  }
  {
    // d. 真觸控（Pixel 7、dsf 2.625、CDP 觸控）
    const p=await open(b,{width:412,height:915},'?dev=1&slots=10',{dsf:2.625,touch:true,mobile:true});await p.tap('#bPlay');await toMapReady(p);await p.waitForTimeout(100);
    const cdp=await p.context().newCDPSession(p);const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
    const sea=await p.evaluate(()=>{const cv=document.getElementById('cv');for(let y=JI.cam.top+60;y<JI.cam.bottom-40;y+=6)for(const x of [innerWidth/2,innerWidth/2-24,innerWidth/2+24])if(document.elementFromPoint(x,y)===cv)return {x,y};return null;});
    await T('touchStart',[{x:sea.x,y:sea.y+100,id:1}]);for(let k=1;k<=10;k++){await T('touchMove',[{x:sea.x,y:sea.y+100-15*k,id:1}]);await p.waitForTimeout(8);}
    const mid=await p.evaluate(()=>JI.cam);await p.waitForTimeout(120);await T('touchEnd',[]);const tEnd=Date.now();
    await p.evaluate(()=>JI.camTo(0));const lp=await p.evaluate(()=>JI.layout.pos.loop);await p.touchscreen.tap(lp.x,lp.y);const gap=Date.now()-tEnd;const h=await poll(p,()=>JI.flow==='map'&&JI.at==='loop',null,4000);
    const wp=await p.evaluate(()=>JI.layout.pos.wind),c3=await p.evaluate(()=>JI.cam.y);
    await T('touchStart',[{x:wp.x,y:wp.y,id:1}]);for(let k=1;k<=6;k++){await T('touchMove',[{x:wp.x,y:wp.y-12*k,id:1}]);await p.waitForTimeout(8);}await T('touchEnd',[]);await p.waitForTimeout(400);
    const r=await p.evaluate(()=>({at:JI.at,flow:JI.flow,cam:JI.cam.y}));
    ok(!!sea&&mid.drag&&mid.y>=105&&mid.y<=136&&!!h&&r.at==='loop'&&r.flow==='map'&&r.cam>c3+40&&p._errs.length===0,'touch: finger drag scrolls the map, a tap right after it still hops, a finger drag from an island does not hop',JSON.stringify({sea,mid:{y:mid.y,drag:mid.drag},tapAfterMs:gap,h:!!h,c3,r}));
    await p.context().close();
  }
  {
    // e. 跳島時鏡頭跟過去（10 格、真的島在第 6～10 格；英雄在彈彈島＝第 6 格、餅乾島＝第 10 格在畫面外）
    //    0.9.0：真的島 6 座 → first=5 夾成 4：真的島在第 5～10 格（彈彈島第 5 格、餅乾島第 9 格、漂漂島第 10 格）
    //    0.12.0：真的島 9 座 → first 夾成 1：彈彈島在第 2 格（最上面，鏡頭一開始就是 0，所以 s0.cam>0 改成 ≥0）、餅乾島第 6 格（照樣在畫面外）
    const p=await open(b,{width:412,height:915},'?dev=1&slots=10&first=5',{unlock:true});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(100);
    const IV=id=>p.evaluate(new Function('id','return ('+INVIEW.toString()+')(id)'),id);
    const s0=await p.evaluate(()=>({cam:JI.cam.y,max:JI.cam.max,at:JI.at})),f0=await IV('fling'),k0=await IV('cookie');
    await p.evaluate(()=>{window.__s=[];(function f(){__s.push([JI.hop?JI.hop.t:-1,JI.cam.y]);if(__s.length<400)requestAnimationFrame(f);})();});
    await p.evaluate(()=>JI.hopTo('cookie'));await poll(p,()=>JI.flow==='map'&&JI.at==='cookie',null,6000);await frames(p,4);
    const s=await p.evaluate(()=>__s),end=await p.evaluate(()=>JI.cam.y),k1=await IV('cookie');
    const during=s.filter(x=>x[0]>=0),firstAfter=s.find((x,i)=>x[0]<0&&i>0&&s[i-1][0]>=0);
    const mono=during.every((x,i)=>i===0||x[1]>=during[i-1][1]-0.01),mids=new Set(during.map(x=>Math.round(x[1])).filter(v=>v>Math.round(s0.cam)+2&&v<Math.round(end)-2)).size;
    ok(s0.at==='fling'&&s0.cam>=0&&f0&&!k0&&k1&&end>s0.cam+100&&mono&&mids>=3&&!!firstAfter&&Math.abs(firstAfter[1]-end)<=1&&p._errs.length===0,
      'hop to an island off screen: the camera moves with the hero (one direction, in steps, already there on landing)',JSON.stringify({s0,f0,k0,k1,end,frames:during.length,mids,mono,firstAfter}));
    // 點一座只露出一半的島：照樣跳，落地後在可視區中間
    //   風車島（第 8 格）：捲到它的島心在可視區底下 12 px，只露出上半
    //   0.12.0：風車島變成第 4 格、太靠上面（鏡頭要捲到負的才能把它放在底邊，夾成 0 之後整顆看得到）→ 改點漂漂島（第 7 格）
    await p.evaluate(()=>{const P=JI.layout.pos.drift,c=JI.cam;JI.camTo(c.y+(P.y-(c.bottom-12)));});await frames(p,2);
    const dp=await p.evaluate(()=>JI.layout.pos.drift);const dIn=await IV('drift');
    await p.mouse.click(dp.x,dp.y-10);await poll(p,()=>JI.flow==='map'&&JI.at==='drift',null,4000);await frames(p,3);
    const d1=await IV('drift'),pc=await p.evaluate(()=>{const P=JI.layout.pos.drift,c=JI.cam,IR=JI.layout.IR;return {off:+Math.abs((P.y-IR*1.05+P.y+IR+24)/2-(c.top+c.bottom)/2).toFixed(2),y:c.y,max:c.max};});
    ok(!dIn&&d1&&pc.off<=1&&pc.y<pc.max&&p._errs.length===0,'tapping a half-visible island hops there and centres it',JSON.stringify({dIn,d1,pc}));
    await p.context().close();
  }
  {
    // f. 重新整理後英雄的島在可視區
    const hubAt=at=>JSON.stringify({v:1,at,opened:0,pick:[],hops:0,cleared:{},unlocked:{wind:1,door:1,cookie:1}});
    const IVs='return ('+INVIEW.toString()+')(id)';
    for(const [nm,w,h,q] of [['10 slots, hero on slot 8',412,915,'?dev=1&slots=10&first=5'],['7 islands on 320x568 (scrolls)',320,568,'']]){   // 0.9.0：真的島 6 座（餅乾島在第 9 格；標籤跟著改）；0.10.0：7 座真島＋3 格佔位 → first 最多 3，餅乾島在第 8 格
      const p=await open(b,{width:w,height:h},q,{seed:{'jfgame.hub':hubAt('cookie')}});await p.click('#bPlay');await toMapReady(p);await frames(p,2);
      const a=await p.evaluate(new Function('id',IVs),'cookie'),c1=await p.evaluate(()=>JI.cam);
      await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await frames(p,2);
      const a2=await p.evaluate(new Function('id',IVs),'cookie'),c2=await p.evaluate(()=>JI.cam),at2=await p.evaluate(()=>JI.at);
      // 捲走（拖到最上面）→ 進島 → 回地圖：鏡頭回到英雄的島
      await p.evaluate(()=>JI.camTo(0));await p.click('#cGo');await poll(p,()=>JI.cur==='cookie');await p.click('#bMap');await toMapReady(p);await frames(p,2);
      const a3=await p.evaluate(new Function('id',IVs),'cookie'),c3=await p.evaluate(()=>JI.cam.y);
      ok(a&&a2&&a3&&at2==='cookie'&&c1.max>0&&c1.y>0&&c2.y===c1.y&&c3===c1.y&&p._errs.length===0,`reload: the hero's island is on screen when the map opens (${nm}); scrolled away → island → map comes back to it`,JSON.stringify({a,a2,a3,cam:[c1.y,c2.y,c3],max:c1.max}));
      await p.context().close();
    }
  }
  {
    // g. 鍵盤：Tab 到畫面外的島＝鏡頭移過去；Enter 跳過去
    const p=await open(b,{width:412,height:915},'?dev=1&slots=10&first=5',{unlock:true});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(100);
    const IVs='return ('+INVIEW.toString()+')(id)',seen=[];let act='';
    for(let k=0;k<24&&act!=='iCookie';k++){await p.keyboard.press('Tab');act=await p.evaluate(()=>document.activeElement&&document.activeElement.id);seen.push(act);
      if(/^i[A-Z]/.test(act)){const id=await p.evaluate(()=>document.activeElement.dataset.isl);await poll(p,new Function('id',IVs),id,3000);}}
    const kc=await poll(p,new Function('id',IVs),'cookie',3000),ph=seen.some(x=>/^iSlot/.test(x));
    await p.keyboard.press('Enter');const hk=await poll(p,()=>JI.flow==='map'&&JI.at==='cookie',null,4000);
    ok(act==='iCookie'&&!!kc&&!ph&&!!hk&&p._errs.length===0,'keyboard: Tab to an island off screen scrolls it into view, Enter hops there (placeholder islands take no focus)',JSON.stringify({seen,kc:!!kc,hk:!!hk}));
    await p.context().close();
  }
  {
    // h. 面板還沒跳出來就回地圖：新的島在地圖上慶祝一次，字和島都在畫面裡，慶祝完鏡頭看得到英雄
    //    0.25.0 起下一座一定是隔壁那座（從前一座站的地方看，八種螢幕都在畫面裡），不會再有「開在畫面外、鏡頭要飛過去」；那種鏡頭只剩舊紀錄加新島會用到（第 25～27 節）
    //    糖果門島過了 3 間，開機站在彈彈島（餅乾島在畫面外）；打糖果門島第 4 間（r10）→ 餅乾島打開
    const R29={};for(const k of ['r1','r2','r3','r4','r5','r6','r7','r8','r9','d1'])R29[k]={tries:1,wins:1,best:3,fewest:2,replays:0,pops:0};
    const p=await open(b,{width:412,height:915},'?dev=1&slots=10',{seed:{'jfgame.fling':JSON.stringify({v:3,plays:1,sec:0,rooms:R29,input:{screen:0,jelly:0,key:0}}),'jfgame.hub':JSON.stringify({v:1,at:'fling',opened:1,pick:['fling'],hops:3,cleared:{},mapN:10,g:1,unlocked:{loop:1,wind:1,door:1}})}});
    await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(100);
    const IVs='return ('+INVIEW.toString()+')(id)',k0=await p.evaluate(new Function('id',IVs),'cookie'),t0=await p.evaluate(()=>({total:JI.total(),lk:JI.locked('cookie'),cam:JI.cam.y}));
    // 0.23.0：最後一下一進罐子就按「地圖」（面板還沒跳出來）→ 這種才在地圖上說「New island!」
    await p.evaluate(()=>JF.go(3,'door'));await poll(p,()=>JF.key==='r10'&&JF.state.mode==='stuck');const won=await quickOut(p,ROUTES.r10);
    const op=await poll(p,()=>JI.flow==='map'&&JI.cele&&JI.cele.kind==='open'&&JI.cele.id==='cookie',null,12000);
    const seen=await poll(p,new Function('id',IVs+'&&JI.cele&&JI.cele.kind==="open"'),'cookie',3000);
    await poll(p,()=>!JI.cele,null,16000);const back=await poll(p,new Function('id','return JI.at===id&&('+INVIEW.toString()+')(id)&&JI.cam'),'door',4000);await p.waitForTimeout(600);const again=await p.evaluate(()=>!!JI.cele);
    ok(t0.total===30&&t0.lk&&t0.cam===0&&!k0&&!!won&&!!op&&!!seen&&!!back&&!again&&p._errs.length===0,'leaving before the clear sheet shows: the new island is announced on the map once, on screen, then the camera shows the hero',JSON.stringify({t0,k0,won:!!won,op:!!op,seen:!!seen,back:back&&back.y}));
    await p.context().close();
  }

  // 22) 圈圈引擎支援多座島（0.8.1，玩家看不到任何改變）：
  //     a. 舊的圈圈島存檔（'jfgame.loop'，v1、照順序排的 6 間陣列）：開機不重寫（逐字相同）、讀進來一顆星不少；玩一下之後存回去的格式跟以前一樣（同一組欄位、6 間、同一個鍵），沒有多出別的鍵
  //     b. hub 用的介面：圈圈島跟彈系的島同一組欄位（同一個順序）；keys＝GLCORE.SETS.loop＝r1～r6；房間名字照 key 拿（跟以前一樣是「圈起來！」…）
  //     c. 房間怎麼分島：GLCORE.SETS 的每個 key 都找得到房間、沒有房間在兩座島；圈圈島的 6 間還是 ROOMS 的前 6 個（tools/loop_bot.js 的種子跟房間位置綁在一起）；存檔鍵 'jfgame.<島>' 不撞到彈系／群島／語言
  {
    const OLD=JSON.stringify({v:1,plays:4,sec:321.5,rooms:[3,3,3,2,0,0].map((b,i)=>({tries:2+i,wins:b?1:0,best:b,fewest:b?b+1:0,replays:i%2,loops:3+i,empty:1,snip:i%3,spike:0,big:b>2?1:0})),input:{touch:7,mouse:2,pen:1}});
    const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.loop':OLD}});await p.click('#bPlay');await toMapReady(p);await hop(p,'loop');
    const a0=await p.evaluate(()=>({raw:localStorage.getItem('jfgame.loop'),st:GL.stats('loop'),pill:document.querySelector('#iLoop .pill i').textContent,
      tiles:[...document.querySelectorAll('#cRooms button b')].map(e=>e.textContent).join('|'),go:document.getElementById('cGo').textContent,best:[0,1,2,3,4,5].map(i=>ISLANDS.loop.best(i)).join('')}));
    ok(a0.raw===OLD&&JSON.stringify(a0.st)===OLD&&a0.pill==='★ 11/18'&&a0.best==='333200'&&a0.go==='Play room 5'&&a0.tiles==='★★★|★★★|★★★|★★☆|☆☆☆|🔒',
      'old loop save: read as is (not rewritten on boot), stars and unlocked rooms the same',JSON.stringify({same:a0.raw===OLD,pill:a0.pill,best:a0.best,go:a0.go,tiles:a0.tiles}));
    await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.room===4&&GL.flow==='play');
    const a1=await p.evaluate(()=>({raw:localStorage.getItem('jfgame.loop'),keys:Object.keys(localStorage).filter(k=>k.startsWith('jfgame.')).sort().join(),hud:document.getElementById('hRoom').textContent}));
    const o=JSON.parse(OLD),n=JSON.parse(a1.raw),same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
    o.plays++;o.rooms[4].tries++;
    ok(same(Object.keys(n),['v','plays','sec','rooms','input'])&&same(n,o)&&a1.keys==='jfgame.hub,jfgame.loop'&&a1.hud==='Room 5/6',
      'old loop save after playing: same key, same fields, 6 rooms in order, only plays/tries moved; no new save keys',JSON.stringify({keys:a1.keys,fields:Object.keys(n),hud:a1.hud,diff:same(n,o)?'':a1.raw}));
    const c=await p.evaluate(()=>{const fl=Object.keys(ISLANDS.fling),lp=Object.keys(ISLANDS.loop),S=GLCORE.SETS,all=Object.values(S).flat(),keys=GLCORE.ROOMS.map(r=>r.key);
      return {same:JSON.stringify(fl)===JSON.stringify(lp),lp:lp.join(),keys:(ISLANDS.loop.keys||[]).join(),sets:Object.keys(S).join(),gl:JSON.stringify(GL.sets)===JSON.stringify(S),
        names:[0,1,2,3,4,5].map(i=>ISLANDS.loop.name(i)).join('|'),found:all.every(k=>keys.includes(k)),dup:all.length!==new Set(all).size,first6:keys.slice(0,6).join(),
        clash:Object.keys(S).some(id=>['fling','hub','lang'].includes(id))};});   // 存檔鍵 'jfgame.<島>'：不能是彈系（jfgame.fling）、群島、語言的鍵
    ok(c.same&&c.keys==='r1,r2,r3,r4,r5,r6'&&c.gl&&c.names==='Loop them!|Mind the snipper|Spikes & short goo|Big crowd|Snipper in the middle|Everything at once',
      'loop islands expose the same interface as the fling islands (same fields, keys = GLCORE.SETS.loop)',JSON.stringify({lp:c.lp,keys:c.keys,names:c.names}));
    ok(c.found&&!c.dup&&c.first6==='r1,r2,r3,r4,r5,r6'&&c.sets.split(',')[0]==='loop'&&!c.clash,'loop-engine room sets: every key has a room, no room on two islands, loop island = first 6 rooms, save keys do not clash',JSON.stringify({sets:c.sets,first6:c.first6,dup:c.dup,clash:c.clash}));
    ok(p._errs.length===0,'no errors with an old loop save',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 23) 第 6 座島：漂漂島（0.9.0，圈圈型；新東西「會隨水流漂的軟糖」）。用 ?dev=1&isle=drift&room=N 或 GL.go(i,'drift') 進去
  //     0.9.0 整合（放上地圖，第 25 節）：漂漂島有門檻 ★40，GL.go 跟 JF.go 一樣會被鎖擋住 → b／c／e／g 先放「全部打開」的群島紀錄（HUB_OPEN）；
  //     b 的「英雄留在原本的島、不慶祝、不插旗」改成放上地圖後的期望（英雄在漂漂島、全破慶祝＋旗子）；開發用入口（a）不看門檻，不用改
  //     a. ?dev=1&isle=drift&room=3 直接進第 3 間；沒有 dev 就不理（停在標題）
  //     b. 六間在真頁面上用滑鼠照求解器的規劃三星過關（每一圈抓到的＝預覽的＝規劃的），最後一間「完成」回地圖
  //     c. 存檔各自獨立：漂漂島寫 'jfgame.drift'（跟圈圈島同一個格式），圈圈島的存檔逐字不變；反過來也一樣；兩座島各自記得暫停在哪
  //     d. 水流的物理是確定性的：同一間在頁面裡跑兩次、在 node 裡跑一次，位置逐位元相同；水要是一直流，每隻軟糖 9 秒內都停在漩渦中心或靜水裡（水道沒有死角）
  //     e. 0.19.0 水只在圈完一圈之後流一段：空等＝什麼都不動；畫線時連箭頭都停；太小的圈不算、水也不流；算數的圈（沒圈到也算）→ 剛好流 PUSH_N 步，停在小泡泡預告的地方；圈圈島照舊一直動
  //     f. 設計規則（tools/drift_solve.js，直接算、沒有亂數）：上限 N＝最少要幾圈；先空等一次就一定不夠；「每次圈最多的」「亂挑」的過關機率在範圍內；畫得鬆一點也過得了
  //     h. 負責人 12/22 的打法（等軟糖全部漂進漩渦再圈）六間都過不了——真的滑鼠玩；預告：六間都跟真的流完的位置一樣、最後一圈不畫
  //     g. 畫面（讀畫素）：水道是藍色帶子、靜水是淡藍、跟圈圈島的薄荷綠分得出來；箭頭會往前走；文字 en／zh-Hant 都有、英文模式沒有中文字
  {
    // a. 開發用入口
    {const p=await open(b,{width:412,height:915},'?dev=1&isle=drift&room=3');const r=await poll(p,()=>JI.cur==='drift'&&GL.flow==='play'&&GL.room===2&&{flow:JI.flow,key:GL.key,isl:document.body.dataset.isl,title:!document.getElementById('ovStart').classList.contains('hide'),hud:document.getElementById('hRoom').textContent});
      const q=await open(b,{width:412,height:915},'?isle=drift&room=3');await p.waitForTimeout(300);const r2=await q.evaluate(()=>({flow:JI.flow,cur:JI.cur}));
      ok(!!r&&r.key==='dr3'&&r.isl==='drift'&&!r.title&&r.hud==='Room 3/6'&&r2.flow==='title'&&!r2.cur,'drift island dev entry: ?dev=1&isle=drift&room=3 opens room 3; without dev the title stays',JSON.stringify({r,r2}));
      ok(p._errs.length===0&&q._errs.length===0,'no errors on the dev entry',JSON.stringify([p._errs,q._errs]));await p.context().close();await q.context().close();}
    // b. 六間三星過關（真的滑鼠）
    {const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':HUB_OPEN}});await p.click('#bPlay');await toMapReady(p);
      for(let i=0;i<6;i++){
        if(i===0)await p.evaluate(()=>GL.go(0,'drift'));await poll(p,i=>JI.cur==='drift'&&GL.room===i&&GL.flow==='play',i);
        const {loops,exact,log}=await driftPlay(p);
        const won=await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
        const s=await p.evaluate(()=>({key:GL.key,limit:GL.limit,loops:GL.loops,stars:document.querySelectorAll('#sStars i.on').length,hud:document.getElementById('hRoom').textContent,next:document.getElementById('bNext').textContent}));
        ok(won&&loops>0&&exact===loops&&s.loops===loops&&s.loops===s.limit&&s.stars===3&&s.hud===`Room ${i+1}/6`&&s.key==='dr'+(i+1)&&s.next===(i<5?'Next':'Finish'),`drift room ${i+1} (${s.key}): planned order, real mouse, ${s.loops} of ${s.limit} loops, 3 stars, every loop catches what the preview showed`,JSON.stringify({log,...s}));
        if(i===0)await p.screenshot({path:`${OUT}/drift-won1.png`});
        if(!won)break;await p.click('#bNext');}   // 沒過關就停（後面的項目會紅），不要卡在按不到的「下一間」
      const back=await poll(p,()=>JI.flow==='map');
      const r=await p.evaluate(()=>({at:JI.at,q:JI.celeQ.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')).join(),cleared:JI.stats().cleared,best:GL.stats('drift').rooms.map(R=>R.best).join(''),loopSave:localStorage.getItem('jfgame.loop'),drift:!!localStorage.getItem('jfgame.drift'),card:document.getElementById('card').dataset.isl}));
      // 0.9.0 放上地圖：英雄站在漂漂島（卡片也是）、全破慶祝＋插旗；★18 → 蝴蝶結（★5）、小嫩芽（★12）0.23.0 起在過關面板上就說了（原本：英雄留在原島、不慶祝、cleared 沒有 drift）
      ok(back&&r.at==='drift'&&r.card==='drift'&&r.q==='drift:clear'&&r.cleared.drift===1&&r.best==='333333'&&r.loopSave===null&&r.drift,'drift island: Finish goes back to the map with the hero on Drift Island, cleared celebration + flag, 6 × 3 stars saved under jfgame.drift only',JSON.stringify({...r,loopSave:r.loopSave&&r.loopSave.length}));
      ok(p._errs.length===0,'no errors during the drift run',JSON.stringify(p._errs));await p.context().close();}
    // c. 存檔、暫停各自獨立
    {const OLD=JSON.stringify({v:1,plays:3,sec:99,rooms:[3,3,0,0,0,0].map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:2,empty:0,snip:0,spike:0,big:0})),input:{touch:1,mouse:4,pen:0}});
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.loop':OLD,'jfgame.hub':HUB_OPEN}});await p.click('#bPlay');await toMapReady(p);
      // 圈圈島第 3 間：圈一次、回地圖（暫停）
      await p.evaluate(()=>{GL.freeze(true);GL.go(2);});await poll(p,()=>JI.cur==='loop'&&GL.room===2&&GL.flow==='play');await p.evaluate(()=>GL.advance(3));
      let bb=await p.evaluate(BEST);await mouseCircle(p,bb.x,bb.y,bb.R);await poll(p,()=>!GL.drawing);
      const g0=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t}));const loopRaw0=await p.evaluate(()=>localStorage.getItem('jfgame.loop'));
      await p.click('#bMap');await toMapReady(p);
      // 漂漂島第 2 間：不畫、只讓水流跑一陣子，回地圖（暫停）。兩座島停在不同的圈數（1 vs 0）、不同的時間，才分得出「接著玩」接回來的是誰的狀態
      await p.evaluate(()=>{GL.freeze(true);GL.go(1,'drift');});await poll(p,()=>JI.cur==='drift'&&GL.room===1&&GL.flow==='play');await p.evaluate(()=>GL.advance(2.5));
      const d0=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t}));
      const mid=await p.evaluate(()=>({loopRaw:localStorage.getItem('jfgame.loop'),drift:JSON.parse(localStorage.getItem('jfgame.drift')),keys:Object.keys(localStorage).filter(k=>k.startsWith('jfgame.')).sort().join()}));
      await p.click('#bMap');await toMapReady(p);
      const fl=await p.evaluate(()=>({loop:[ISLANDS.loop.flow,ISLANDS.loop.room],drift:[ISLANDS.drift.flow,ISLANDS.drift.room],card:document.getElementById('cGo').textContent,at:JI.at}));
      await hop(p,'loop');const goLoop=await p.textContent('#cGo');await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');
      const g1=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t}));
      await p.click('#bMap');await toMapReady(p);await p.evaluate(()=>JI.enter('drift','resume'));await poll(p,()=>JI.cur==='drift'&&GL.flow==='play');
      const d1=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t,key:GL.key}));
      const dv=mid.drift;
      ok(mid.loopRaw===loopRaw0&&dv&&dv.v===1&&dv.rooms.length===6&&JSON.stringify(Object.keys(dv))==='["v","plays","sec","rooms","input"]'&&dv.rooms[1].loops===0&&dv.rooms[1].tries===1&&dv.plays===1&&mid.keys==='jfgame.drift,jfgame.hub,jfgame.loop',
        'drift save is separate: jfgame.drift (same format as the loop save), playing it leaves jfgame.loop byte for byte the same',JSON.stringify({sameLoop:mid.loopRaw===loopRaw0,keys:mid.keys,drift:dv&&{v:dv.v,n:dv.rooms.length,r2:dv.rooms[1]}}));
      const loopAfter=JSON.parse(await p.evaluate(()=>localStorage.getItem('jfgame.loop'))),driftAfter=await p.evaluate(()=>localStorage.getItem('jfgame.drift'));
      ok(fl.loop[0]==='paused'&&fl.loop[1]===2&&fl.drift[0]==='paused'&&fl.drift[1]===1&&goLoop==='Continue room 3'&&g0===g1&&JSON.parse(g0).loops===1&&JSON.parse(d0).loops===0&&JSON.parse(d1).key==='dr2'&&d0===JSON.stringify((({key,...o})=>o)(JSON.parse(d1)))&&loopAfter.rooms[0].best===3,
        'two loop-type islands pause separately: loop room 3 and drift room 2 both resume exactly where they were',JSON.stringify({fl,goLoop,g:g0===g1,d:d0===JSON.stringify((({key,...o})=>o)(JSON.parse(d1)))}));
      ok(p._errs.length===0,'no errors switching between the two loop-type islands',JSON.stringify(p._errs));await p.context().close();}
    // d. 確定性＋一定會停下來
    {const vm=require('vm'),ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','loop-core.js.part'),'utf8'),ctx);const NC=ctx.GLCORE;
      const runN=(C,key,n)=>{const def=C.ROOMS.find(r=>r.key===key),st=C.newState(def);for(let i=0;i<n;i++)C.step(st,def);return JSON.stringify(st.g.map(a=>[a.x,a.y,a.vx,a.vy]));};
      const p=await open(b,{width:412,height:915},'');const keys=await p.evaluate(()=>GLCORE.SETS.drift);
      const inPage=await p.evaluate(ks=>{const C=GLCORE,f=(key,n)=>{const def=C.ROOMS.find(r=>r.key===key),st=C.newState(def);for(let i=0;i<n;i++)C.step(st,def);return JSON.stringify(st.g.map(a=>[a.x,a.y,a.vx,a.vy]));};return ks.map(k=>[f(k,600),f(k,600)]);},keys);
      const same=keys.map((k,i)=>inPage[i][0]===inPage[i][1]&&inPage[i][0]===runN(NC,k,600));
      ok(keys.length===6&&same.every(Boolean),'drift physics is deterministic: same room = same positions, twice in the page and once in node, bit for bit (10 s)',JSON.stringify({keys,same}));
      const settle=keys.map(k=>{const def=NC.ROOMS.find(r=>r.key===k),st=NC.newState(def);let t=-1;for(let i=1;i<=12/NC.DT;i++){NC.step(st,def);
        const okk=st.g.every(a=>{const f=NC.flowAt(def,a.x,a.y);return f.k==='whirl'?Math.hypot(a.x-f.w.x,a.y-f.w.y)<f.w.r*0.5:f.k===''&&Math.hypot(a.vx,a.vy)<1.5;});if(okk&&t<0)t=+st.t.toFixed(1);if(!okk)t=-1;}return k+':'+t;});
      ok(settle.every(x=>+x.split(':')[1]>0&&+x.split(':')[1]<=9),'drift: in every room every gummy ends up in a whirlpool or in still water within 9 s and stays there',JSON.stringify(settle));
      ok(p._errs.length===0,'no errors in the physics check',JSON.stringify(p._errs));await p.context().close();}
    // e. 水只在圈完一圈之後流一段
    {const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB_OPEN}});await p.click('#bPlay');await toMapReady(p);
      await p.evaluate(()=>GL.go(4,'drift'));await poll(p,()=>JI.cur==='drift'&&GL.room===4&&GL.flow==='play');await frames(p,5);
      const snap=()=>p.evaluate(()=>({t:GL.state.t,w:GL.water.t,push:GL.water.push,c:JSON.stringify([GL.state.cut.x,GL.state.cut.y]),g:GL.state.g.map(a=>a.x+','+a.y).join(' '),hold:GL.hold,loops:GL.loops}));
      const a0=await snap();await frames(p,40);const a1=await snap();   // 空等
      const s=await p.evaluate(()=>GL.toScreen(180,420));await p.mouse.move(s.x,s.y);await p.mouse.down();await p.mouse.move(s.x+20,s.y-6);await poll(p,()=>GL.hold);const h0=await snap();await frames(p,20);const h1=await snap();
      await p.mouse.up();await frames(p,10);const sm=await snap();   // 太小的圈
      await driftRest(p);const S=await driftState(p),want=await p.evaluate(()=>GL.ahead()||{g:GL.state.g.map(()=>[999,999]),c:[999,999]});await mouseRing(p,driftEmpty(S.def,S.st));const why=await p.evaluate(()=>GL.lastLoop.why),p0=await snap();await driftRest(p);const e0=await snap();await frames(p,30);const e1=await snap();
      const off=await p.evaluate(w=>Math.max(...GL.state.g.map((a,i)=>Math.hypot(a.x-w.g[i][0],a.y-w.g[i][1])),Math.hypot(GL.state.cut.x-w.c[0],GL.state.cut.y-w.c[1])),want);
      ok(a0.t===0&&a1.t===0&&a0.g===a1.g&&a0.c===a1.c&&a1.w>a0.w&&a1.loops===0,'drift: just waiting changes nothing (gummies and snipper stay, only the arrows drift)',JSON.stringify({t:[a0.t,a1.t],w:[a0.w,a1.w]}));
      ok(h0.hold&&h1.hold&&h0.w===h1.w&&h1.t===0&&!sm.hold&&sm.t===0&&sm.loops===0&&sm.push===0,'drift: drawing holds even the arrows; a scribble too small to count does not move the water',JSON.stringify({h0,h1:h1.w,sm}));
      ok(why==='empty'&&p0.loops===1&&p0.push>0&&Math.abs(e0.t-1.6)<1e-6&&e0.push===0&&e0.g!==a0.g&&e0.c!==a0.c&&e1.t===e0.t&&e1.g===e0.g&&off<0.01,'drift: every counted loop (a miss too) moves the water exactly one push (1.6 s), then it stops where the bubbles said',JSON.stringify({why,p0:p0.push,t:e0.t,off}));
      // 圈圈島照舊：不等圈、畫線時軟糖照樣在動
      await p.evaluate(()=>GL.go(0));await poll(p,()=>JI.cur==='loop'&&GL.room===0&&GL.flow==='play');const s2=await p.evaluate(()=>GL.toScreen(180,420));
      await p.mouse.move(s2.x,s2.y);await p.mouse.down();await p.mouse.move(s2.x+30,s2.y-10);await poll(p,()=>GL.drawing);const l0=await p.evaluate(()=>({t:GL.state.t,hold:GL.hold,ahead:GL.water.ahead}));await frames(p,20);
      const l1=await p.evaluate(()=>GL.state.t);await p.mouse.up();
      ok(!l0.hold&&l1>l0.t&&l0.ahead===0,'the loop island still moves all the time, also while you draw',JSON.stringify({l0,l1}));
      ok(p._errs.length===0,'no errors while the water starts and stops',JSON.stringify(p._errs));await p.context().close();}
    // f. 設計規則（求解器，沒有亂數）
    {const rows=[],bad=[];for(const key of DS.C.SETS.drift){const def=driftDef(key),st=DS.C.newState(def),N=def.stars[0],teach=key==='dr1'||key==='dr2',o=DS.opt(def,st,N),w=DS.wait(def,st).best,g=DS.chance(def,st,N,'greedy'),bl=DS.chance(def,st,N,'blind'),f=DS.firsts(def,st,N),easy=DS.opt(def,st,N,{slack:0.8,ms:[22]});
        rows.push(`${key}:N${N} opt ${o&&o.length} wait ${w} greedy ${Math.round(g*100)}% blind ${Math.round(bl*100)}% first ${f.ok.length}/${f.all}`);
        if(!(o&&o.length===N&&def.stars[1]===N+2&&w>N&&!!easy&&f.ok.length<f.all&&(teach?bl>=0.4:g<=0.5&&bl>=0.1&&bl<=0.4)))bad.push(key);}
      const gr=['dr4','dr5','dr6'].map(k=>DS.chance(driftDef(k),DS.C.newState(driftDef(k)),driftDef(k).stars[0],'greedy'));
      ok(rows.length===6&&bad.length===0&&gr.every(x=>x===0),'drift design rule: the limit is the fewest loops possible, waiting once already costs the room, always taking the biggest group fails rooms 4-6, a loose hand still makes it',JSON.stringify({rows,bad}));}
    // h. 負責人的打法＋預告
    {const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB_OPEN}});await p.click('#bPlay');await toMapReady(p);const res=[],pre=[];
      for(let i=0;i<6;i++){await p.evaluate(i=>GL.go(i,'drift'),i);await poll(p,i=>JI.cur==='drift'&&GL.room===i&&GL.flow==='play'&&GL.loops===0,i);const log=[];let g=0,r=null;
        while(g++<8){await driftRest(p);const S=await driftState(p);r={left:S.left,out:S.out,loops:S.loops,flow:S.flow};if(S.out||!S.left||S.flow!=='play')break;
          const moving=S.g.some(a=>a.alive&&DS.C.flowAt(S.def,a.x,a.y).k==='stream');   // 還有軟糖在水道上＝還沒全部進漩渦
          if(moving){const w=await p.evaluate(()=>GL.ahead()||{g:GL.state.g.map(()=>[999,999]),c:[999,999]});await frames(p,2);const n=await p.evaluate(()=>GL.water.ahead),lastOne=S.loops===S.limit-1;await mouseRing(p,driftEmpty(S.def,S.st));log.push('wait');
            if(!lastOne){await driftRest(p);const off=await p.evaluate(w=>Math.max(...GL.state.g.map((a,i)=>Math.hypot(a.x-w.g[i][0],a.y-w.g[i][1]))),w);pre.push({k:S.key,n,off:+off.toFixed(3),ok:n>0&&off<0.01});}else pre.push({k:S.key,n,last:1,ok:n===0});}
          else{const T=DS.sets(S.def,S.st)[0];await mouseRing(p,T.P);log.push(T.ids.length);}}
        res.push({k:'dr'+(i+1),...r,log:log.join()});await retry(p);await poll(p,()=>!GL.out,null,8000);}
      ok(res.length===6&&res.every(x=>x.out&&x.left>0&&x.loops===driftDef(x.k).stars[0]),'the trick "wait until every gummy is in a whirlpool, then loop" runs out of loops in all six drift rooms',JSON.stringify(res));
      ok(pre.length>=8&&pre.every(x=>x.ok),'the bubbles show exactly where every gummy stops next; before the last loop there are no bubbles (the water will not move again)',JSON.stringify(pre));
      ok(p._errs.length===0,'no errors losing on the drift island',JSON.stringify(p._errs));await p.context().close();}
    // g. 畫面與文字
    {const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':HUB_OPEN}});await p.click('#bPlay');await toMapReady(p);
      // 房間座標 (x,y) 附近 n×n 個房間單位的平均顏色
      const patch=(x,y,n)=>p.evaluate(([x,y,n])=>{const c=document.getElementById('cv'),k=c.width/innerWidth,a=GL.toScreen(x-n/2,y-n/2),z=GL.toScreen(x+n/2,y+n/2),w=Math.max(1,Math.round((z.x-a.x)*k)),h=Math.max(1,Math.round((z.y-a.y)*k)),d=c.getContext('2d').getImageData(Math.round(a.x*k),Math.round(a.y*k),w,h).data;let r=0,g=0,b=0;for(let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2];}const m=d.length/4;return [r/m|0,g/m|0,b/m|0];},[x,y,n||4]);
      await p.evaluate(()=>{GL.freeze(true);GL.go(1,'drift');});await poll(p,()=>JI.cur==='drift'&&GL.room===1&&GL.flow==='play');await frames(p,5);
      const river=await patch(108,100),still=await patch(320,250),whirl=await patch(98,384),stillBig=await patch(320,250,50);
      // 箭頭會往前走：水流動畫撥到 0 秒、0.2 秒（往前 12 px，不到箭頭間距的一半）各量一次。真的等 20 幀的話，CPU 忙時剛好走滿一格（34 px）會看起來沒動（0.9.0 量到過一次）
      await poll(p,()=>GL.banner===0,null,8000);const L=await p.evaluate(()=>({a:GL.toScreen(92,284),b:GL.toScreen(134,322)})),strip={x:L.a.x,y:L.a.y,w:L.b.x-L.a.x,h:L.b.y-L.a.y};
      await p.evaluate(()=>GL.waterTo(0));await frames(p,3);const A=await grab(p,strip);await p.evaluate(()=>GL.waterTo(0.2));await frames(p,3);const B=await grab(p,strip);
      await p.evaluate(()=>GL.waterTo(0));await frames(p,3);const A2=await grab(p,strip);const moved=diff(A,B),same=diff(A,A2),arrows=await p.evaluate(()=>GL.water.arrows);
      await p.evaluate(()=>{GL.freeze(true);GL.go(0);});await poll(p,()=>JI.cur==='loop'&&GL.room===0&&GL.flow==='play');await frames(p,5);const mint=await patch(40,430,60);
      ok(river[2]-river[0]>80&&still[0]>185&&still[2]>235&&whirl[2]>whirl[0]+60&&whirl[0]<still[0]-40&&mint[1]>=mint[2]&&stillBig[2]>stillBig[1]+5&&moved>30&&same<=8&&arrows>=10,
        'drift water is visible: blue river band, pale still water, dark whirlpool; arrows move; still water is blue, the loop island stays mint',JSON.stringify({river,still,stillBig,whirl,mint,moved,same,arrows}));
      const en=await p.evaluate(()=>[0,1,2,3,4,5].map(i=>ISLANDS.drift.name(i)));
      await p.evaluate(()=>{GL.freeze(true);GL.go(0,'drift');});await poll(p,()=>JI.cur==='drift'&&GL.room===0&&GL.flow==='play');await frames(p,3);const fEn=await p.evaluate(()=>({fit:GL.fit,hint:GL.hint}));
      await p.screenshot({path:`${OUT}/drift-room1-en.png`});
      await p.click('#bMap');await toMapReady(p);await toggleLang(p);await frames(p,3);
      const zh=await p.evaluate(()=>[0,1,2,3,4,5].map(i=>ISLANDS.drift.name(i)));
      await p.evaluate(()=>GL.go(0,'drift'));await poll(p,()=>JI.cur==='drift'&&GL.room===0&&GL.flow==='play');await frames(p,3);const fZh=await p.evaluate(()=>({fit:GL.fit,hud:document.getElementById('hRoom').textContent}));
      await p.screenshot({path:`${OUT}/drift-room1-zh.png`});
      const cjk=/[\u3000-\u9fff\uff00-\uffef]/;
      ok(en.join('|')==='Go with the flow|Which whirlpool?|Spikes by the river|Round the spike|Snipper by the river|Everything flows'&&en.every(x=>!cjk.test(x))&&zh.every(x=>cjk.test(x))&&zh[0]==='順著水流'&&
        fEn.hint&&fEn.fit.hint>0&&fEn.fit.hint<=fEn.fit.hintMax&&fEn.fit.name<=fEn.fit.field&&fZh.fit.name<=fZh.fit.field&&fZh.hud==='第 1/6 間',
        'drift texts: 6 room names in en and zh-Hant (no CJK in English), water hint shown and fits, room name fits',JSON.stringify({en,zh,fEn,fZh}));
      ok(p._errs.length===0,'no errors drawing the drift island',JSON.stringify(p._errs));await p.context().close();}
  }

  // 25) 漂漂島放上地圖（0.9.0）：第 6 座島、門檻 ★40
  //     a. 全新紀錄：地圖上第 6 座、鎖著（名牌「🔒」、卡片「在餅乾島過 4 間」、JI.enter／GL.go 都進不去）；總星數 /108；標題副標 6 座島 · 36 個房間（英／中）
  //     b. 0.8.1 的舊紀錄 ★39（群島紀錄沒有 mapN）：照鎖、不慶祝、名牌「🔒 0/4」、卡片「在餅乾島過 4 間」；看過地圖之後記下 mapN
  //     c. 0.8.1 的舊紀錄 5 座島全三星（★90）：第一次打開地圖慶祝「開新島」（漂漂島在畫面外 → 鏡頭先移過去）、只慶祝一次（重新整理不再慶祝）；
  //        用滑鼠拖地圖捲過去、點漂漂島：落地音效走圈圈引擎（touch，不是彈系的 stick）；卡片是漂漂島的名字／說明／房間磚、靛藍配色（對比不輸其他島、≥7）
  //     d. dr1～dr5 三星的紀錄：從卡片玩第 6 間三星 →「完成」→ 全破慶祝；歡呼走圈圈引擎（catch，不是彈系的 jar）；★ 108/108
  //     e. 地圖上的漂漂島自己的裝飾（讀畫素）：有藍色的水道／漩渦、淡紫的島面；圈圈島、風車島（跟其他島）沒有
  //     f. 島的大小／捲動範圍：6 座島在 5 種測試螢幕都要捲（0.8.0 的規則：縮 20% 還放不下 → 原尺寸＋捲動），島不比 0.8.1 小；1920×1080 照樣不捲
  {
    // 每一小節包在 safe() 裡：丟例外（例如被測的東西壞了、按鈕等不到）→ 記成 FAIL、收掉還開著的分頁，接著跑下一小節，不會整支當掉（0.9.0 故意弄壞時抓到）
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const LOOKS_ALL={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1};
    const FLS=o=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
    const LPS=a=>JSON.stringify({v:1,plays:9,sec:600,rooms:a.map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:b?2:0,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:9,pen:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const FL72=FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]));
    const HUB081=o=>JSON.stringify({v:1,at:'fling',opened:9,pick:['fling'],hops:12,cleared:{},unlocked:{wind:1,door:1,cookie:1},seen:{},got:{},hat:'',...o});   // 0.8.1 的群島紀錄：沒有 mapN
    const inV=(p,id)=>p.evaluate(([id,s])=>new Function('id','return ('+s+')(id)')(id),[id,INVIEW.toString()]);
    const cardInfo=p=>p.evaluate(()=>({name:document.getElementById('cName').textContent,how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,isl:document.getElementById('card').dataset.isl,
      locked:document.getElementById('card').classList.contains('locked'),t:[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''),
      pill:document.querySelector('#iDrift .pill i').textContent,pname:document.querySelector('#iDrift .pill b').textContent,rn:document.getElementById('rN').textContent}));
    const hubSave=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('jfgame.hub')));
    // a. 全新紀錄
    await safe('25a fresh save',async()=>{const p=await open(b,{width:412,height:915},'');const sub=await p.textContent('#tSub');
      await p.click('#bPlay');await toMapReady(p);
      const m=await p.evaluate(()=>({ids:JI.layout.ids.join(),gate:JI.rule.rooms+JI.rule.after('drift'),lk:JI.locked('drift'),btns:document.querySelectorAll('.isl-btn').length}));
      const r0=await p.evaluate(()=>{JI.enter('drift',0);GL.go(0,'drift');return 1;});await frames(p,10);const refused=await p.evaluate(()=>({cur:JI.cur,flow:JI.flow,drift:localStorage.getItem('jfgame.drift')}));
      if(refused.cur){await p.evaluate(()=>document.getElementById('bMap').click());await toMapReady(p);}   // 沒擋住（壞掉時）：先回地圖，後面照樣量、照樣記 FAIL
      await hop(p,'drift');const c=await cardInfo(p);await p.screenshot({path:`${OUT}/drift-map-locked.png`});
      await p.click('#cGo');const back=await poll(p,()=>JI.flow==='map'&&JI.at!=='drift'&&JI.at,null,4000);
      const q=await open(b,{width:412,height:915},'?lang=zh-Hant');const subZh=await q.textContent('#tSub');await q.click('#bPlay');await toMapReady(q);await hop(q,'drift');const cz=await cardInfo(q);
      ok(sub==='10 islands · 60 rooms'&&subZh==='10 座島 · 60 個房間'&&m.ids==='fling,loop,wind,door,cookie,drift,pipe,mirror,film,buddy'&&m.btns===10&&m.gate==='4cookie'&&m.lk&&r0&&refused.cur===null&&refused.flow==='map'&&refused.drift===null
        &&c.isl==='drift'&&c.locked&&c.pill==='🔒'&&c.name==='Drift Island'&&c.how===LOCKHOW('Cookie Island',0)&&c.go==='Go to Fling Island'&&c.rn==='★ 0/180'&&back==='fling'
        &&cz.name==='漂漂島'&&cz.how===LOCKHOWZ('餅乾島',0)&&cz.pill==='🔒'&&['漂漂島','漂漂'].includes(cz.pname)&&cz.go==='去彈彈島'&&p._errs.length===0&&q._errs.length===0,
        'fresh save: Drift Island is the 6th island, locked behind Cookie Island (pill, card, JI.enter and GL.go refused), the big button takes you to Fling Island; ★ 0/180; subtitle 10 islands · 60 rooms (en / zh-Hant; 0.13.0)',JSON.stringify({sub,subZh,m,refused,c,back,cz}));
      await p.context().close();await q.context().close();});
    // b. 0.8.1 的 ★39
    await safe('25b ★39 save',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FLS({...all3([...SETS.fling,...SETS.wind]),r8:3}),'jfgame.hub':HUB081({cleared:{fling:1,wind:1},got:{bow:1,leaf:1,party:1,flower:1},seen:{bow:1,leaf:1,party:1,flower:1}})}});
      const h0=await hubSave(p);await p.click('#bPlay');await toMapReady(p);await frames(p,20);
      const r=await p.evaluate(()=>({total:JI.total(),lk:JI.locked('drift'),cele:JI.cele,q:JI.celeQ.length}));await hop(p,'drift');const c=await cardInfo(p);const h1=await hubSave(p);
      ok(!('mapN' in h0)&&r.total===39&&r.lk&&!r.cele&&r.q===0&&c.locked&&c.pill==='🔒 0/4'&&c.how===LOCKHOW('Cookie Island',0)&&c.rn==='★ 39/180'&&h1.mapN===10&&!h1.unlocked.drift&&!h1.unlocked.pipe&&!h1.unlocked.mirror&&!h1.unlocked.film&&!h1.unlocked.buddy&&p._errs.length===0,
        '0.8.1 save at ★39: Drift Island stays locked (the old rule wanted ★40; pill 0/4, card says 4 rooms on Cookie Island), no celebration; the hub now remembers it has seen the 10-island map (0.13.0)',JSON.stringify({r,c,mapN:h1.mapN}));
      await p.context().close();});
    // c. 0.8.1 的 ★90（5 座島全三星）
    await safe('25c ★90 save',async()=>{const hub=HUB081({opened:30,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},got:LOOKS_ALL,seen:LOOKS_ALL,hat:'crown'});
      const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':hub}});
      await p.click('#bPlay');await toMapReady(p);const v0=await inV(p,'drift');
      const ce=await poll(p,()=>JI.cele&&{q:JI.celeQ.map(c=>c.id+':'+c.kind).join(),fresh:JI.fresh.join(),total:JI.total()},null,4000);
      const seen=await poll(p,([s])=>JI.cele&&JI.cele.id==='drift'&&new Function('id','return ('+s+')(id)')('drift')&&{y:JI.cam.y,max:JI.cam.max},[INVIEW.toString()],4000);
      if(seen)await p.screenshot({path:`${OUT}/drift-open-cele.png`});
      // 0.11.0：三座新島各慶祝 2.7 秒（遊戲時間），12 秒的等待在平行跑時太緊 → 16 秒（跟第 2 節等慶祝結束一樣）；0.12.0：四座 → 20 秒；0.13.0：五座 → 24 秒
      const h1=await hubSave(p);const done=await poll(p,([s])=>!JI.cele&&new Function('id','return ('+s+')(id)')('fling'),[INVIEW.toString()],24000);
      ok(!!ce&&ce.q==='drift:open'&&ce.fresh==='drift,pipe,mirror,film,buddy'&&ce.total===90&&!!seen&&seen.y>0&&h1.mapN===10&&h1.unlocked.drift===1&&h1.unlocked.pipe===1&&h1.unlocked.mirror===1&&h1.unlocked.film===1&&h1.unlocked.buddy===1&&!!done&&p._errs.length===0,   // 0.10.0：★90 ≥ 50 → 糖管島也是新的島，排在漂漂島後面一起慶祝；0.11.0：★90 ≥ 60 → 鏡子島也是；0.12.0：★90 ≥ 70 → 果凍膜島也是；0.13.0：★90 ≥ 80 → 手牽手島也是
        '0.8.1 full-clear save (★90): the first map celebrates the new Drift Island (and, since 0.10.0 / 0.11.0 / 0.12.0 / 0.13.0, Pipe, Mirror, Jelly Film and Buddy Island) once; the camera moves down to show it, then back to the hero',JSON.stringify({v0,ce,seen,mapN:h1.mapN,unl:h1.unlocked}));
      await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await frames(p,30);
      const r2=await p.evaluate(()=>({cele:JI.cele,q:JI.celeQ.length,lk:JI.locked('drift')}));
      ok(!r2.cele&&r2.q===0&&!r2.lk&&p._errs.length===0,'after reload: Drift Island is open and not celebrated again',JSON.stringify(r2));
      // 用滑鼠拖地圖捲到漂漂島，再點它
      const sea=await p.evaluate(()=>{const cv=document.getElementById('cv');for(let y=JI.cam.top+40;y<JI.cam.bottom-20;y+=6)for(const x of [innerWidth/2,innerWidth/2-24,innerWidth/2+24])if(document.elementFromPoint(x,y)===cv)return {x,y};return null;});
      const max=await p.evaluate(()=>JI.cam.max);
      // 0.13.0：10 座島的時候一路拖到底，漂漂島（第 6 座）反而又跑出畫面上面 → 改成拖到漂漂島在正中間就停（先動 12 px 讓拖曳開始、停 150 ms 再放開＝不甩出去）
      if(sea){const need=await p.evaluate(()=>{const P=JI.layout.pos.drift,c=JI.cam;return Math.max(0,Math.min(c.max-c.y,P.y-(c.top+c.bottom)/2));});
        await p.mouse.move(sea.x,sea.y);await p.mouse.down();await p.mouse.move(sea.x,sea.y-12);for(let k=1;k<=10;k++)await p.mouse.move(sea.x,sea.y-12-k*need/10);await p.waitForTimeout(150);await p.mouse.up();}
      const vis=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('drift'),[INVIEW.toString()],3000);
      const a0=await p.evaluate(()=>{const c=(GLAUDIO.stats()||{counts:{}}).counts;return {touch:c.touch||0,stick:c.stick||0};}),f0=await p.evaluate(()=>{const c=(JFAUDIO.stats()||{counts:{}}).counts;return {stick:c.stick||0};});
      await p.click('#iDrift');const landed=await poll(p,()=>JI.flow==='map'&&JI.at==='drift',null,4000);await frames(p,3);
      const a1=await p.evaluate(()=>{const c=(GLAUDIO.stats()||{counts:{}}).counts;return {touch:c.touch||0,stick:c.stick||0};}),f1=await p.evaluate(()=>{const c=(JFAUDIO.stats()||{counts:{}}).counts;return {stick:c.stick||0};});
      const c=await cardInfo(p);await p.screenshot({path:`${OUT}/drift-card.png`});
      ok(!!sea&&max>0&&!!vis&&!!landed&&a1.touch===a0.touch+1&&a1.stick===a0.stick&&f1.stick===f0.stick&&p._errs.length===0,
        'drag the map down to Drift Island and tap it: the hero lands there with the loop engine\'s landing sound (touch), not the fling engine\'s (stick)',JSON.stringify({sea,max,vis:!!vis,a0,a1,f0,f1}));
      // 卡片：名字、說明、房間磚、配色
      const pal=await p.evaluate(()=>{const hex=s=>{s=s.trim();if(s[0]==='#'){const h=s.length===4?s.slice(1).split('').map(x=>x+x).join(''):s.slice(1);return [0,2,4].map(i=>parseInt(h.substr(i,2),16));}return s.match(/[\d.]+/g).slice(0,3).map(Number);};
        const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);});return 0.2126*r+0.7152*g+0.0722*b;},cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
        const out={},d=document.createElement('div');document.body.appendChild(d);
        for(const id of ['sea','fling','loop','wind','door','cookie','drift']){d.dataset.isl=id;const S=getComputedStyle(d),v=k=>hex(S.getPropertyValue(k));
          out[id]={sh1:S.getPropertyValue('--sh1').trim(),rgb:v('--sh1'),txt1:+cr(v('--txt'),v('--sh1')).toFixed(2),txt2:+cr(v('--txt'),v('--sh2')).toFixed(2),note:+cr(v('--note'),v('--sh2')).toFixed(2),ink:+cr(v('--ink'),v('--b1')).toFixed(2)};}
        d.remove();return {out,card:getComputedStyle(document.getElementById('card')).getPropertyValue('--sh1').trim()};});
      const D=pal.out.drift,others=['fling','loop','wind','door','cookie'].map(k=>pal.out[k]),minOf=k=>Math.min(...others.map(o=>o[k]));
      const palOK=pal.card===D.sh1&&D.sh1!==pal.out.sea.sh1&&others.every(o=>o.sh1!==D.sh1)&&D.rgb[2]>D.rgb[0]+80&&D.rgb[2]>D.rgb[1]+60&&['txt1','txt2','note','ink'].every(k=>D[k]>=minOf(k))&&D.txt1>=7;
      ok(c.isl==='drift'&&!c.locked&&c.name==='Drift Island'&&c.how==='Watch where the water goes, then loop the gummies'&&c.t==='N_____'&&c.go==='Play room 1'&&c.pill==='★ 0/18'&&c.rn==='★ 90/180'&&palOK&&p._errs.length===0,
        'Drift Island card: name, how-to, 6 room tiles (room 1 next), its own indigo colours on the card; text contrast at least as good as the other islands and ≥7',JSON.stringify({c,card:pal.card,drift:D,min:Object.fromEntries(['txt1','txt2','note','ink'].map(k=>[k,minOf(k)])),sea:pal.out.sea.sh1}));
      await p.context().close();});
    // d. dr1～dr5 三星：從卡片玩第 6 間 →「完成」→ 全破慶祝（歡呼走圈圈引擎）、★ 108/108
    //   0.10.0：這份紀錄改成「看過 7 座島的地圖、糖管島開著」（mapN 7）——不然 ★105 的 mapN 6 紀錄一打開地圖會先慶祝糖管島（那是第 27 節要測的）
    //   0.11.0：同理改成「看過 8 座島、鏡子島開著」（mapN 8）——★105 ≥ 60，mapN 7 的紀錄一打開地圖會先慶祝鏡子島（第 30 節要測的）
    //   0.12.0：同理改成「看過 9 座島、果凍膜島開著」（mapN 9）——★105 ≥ 70，不然完成時佇列會變 film:open,drift:clear（第 33 節要測的）
    //   0.13.0：同理改成「看過 10 座島、手牽手島開著」（mapN 10）——★105 ≥ 80（第 36 節要測的）
    await safe('25d last drift room',async()=>{const hub=JSON.stringify({v:1,at:'drift',opened:30,pick:['fling'],hops:40,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1},mapN:10,got:LOOKS_ALL,seen:LOOKS_ALL,hat:'crown'});
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.drift':LPS([3,3,3,3,3,0]),'jfgame.hub':hub}});
      await p.click('#bPlay');await toMapReady(p);await frames(p,10);const c0=await cardInfo(p);const cele0=await p.evaluate(()=>JI.celeQ.length);
      await p.click('#cGo');await poll(p,()=>JI.cur==='drift'&&GL.room===5&&GL.flow==='play');await driftPlay(p);
      const won=await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide')&&{stars:document.querySelectorAll('#sStars i.on').length,next:document.getElementById('bNext').textContent},null,4000);
      const cnt=()=>p.evaluate(()=>{const g=(GLAUDIO.stats()||{counts:{}}).counts,f=(JFAUDIO.stats()||{counts:{}}).counts;return {gCatch:g.catch||0,gJar:g.jar||0,fJar:f.jar||0};});
      const k0=await cnt();await p.click('#bNext');await poll(p,()=>JI.flow==='map');
      const ce=await poll(p,()=>JI.cele&&{q:JI.celeQ.map(c=>c.id+':'+c.kind).join(),at:JI.at},null,4000);const k1=await cnt();
      const r=await p.evaluate(()=>({rn:document.getElementById('rN').textContent,cleared:JI.stats().cleared,best:GL.stats('drift').rooms.map(R=>R.best).join(''),total:JI.total()}));
      ok(c0.isl==='drift'&&c0.go==='Play room 6'&&c0.t==='OOOOON'&&c0.rn==='★ 105/180'&&cele0===0&&!!won&&won.stars===3&&won.next==='Finish'&&!!ce&&ce.q==='drift:clear'&&ce.at==='drift'
        &&k1.gCatch>=k0.gCatch+1&&k1.gJar===k0.gJar&&k1.fJar===k0.fJar&&r.rn==='★ 108/180'&&r.total===108&&r.cleared.drift===1&&r.best==='333333'&&p._errs.length===0,
        `last drift room from the card → Finish → Drift Island cleared; the cheer uses the loop engine (catch, not jar); ★ 108/180`,JSON.stringify({c0,won,ce,k0,k1,r}));
      await p.context().close();});
    // e. 地圖上的裝飾（讀畫素）：每座島的島面（橢圓）裡，「水道藍」跟「淡紫島面」各佔多少
    await safe('25e map decoration',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':JSON.stringify({...JSON.parse(HUB_OPEN),mapN:6})}});await p.click('#bPlay');await toMapReady(p);await frames(p,5);
      const R={};
      for(const id of ISLES){await p.evaluate(id=>JI.camTo(id),id);await frames(p,3);
        R[id]=await p.evaluate(id=>{const cv=document.getElementById('cv'),k=cv.width/innerWidth,P=JI.layout.pos[id],IR=JI.layout.IR;
          const x0=Math.round((P.x-IR*0.75)*k),y0=Math.round((P.y-IR*0.6)*k),W=Math.round(IR*1.5*k),Hh=Math.round(IR*0.95*k),d=cv.getContext('2d').getImageData(x0,y0,W,Hh).data;let water=0,lav=0,n=0;
          for(let j=0;j<Hh;j++)for(let i=0;i<W;i++){const dx=(i/k-IR*0.75)/(IR*0.75),dy=(j/k-IR*0.5)/(IR*0.5);if(dx*dx+dy*dy>1)continue;n++;const o=(j*W+i)*4,r=d[o],g=d[o+1],bb=d[o+2];
            if(bb>=170&&bb-g>=50&&r<=130)water++;if(bb>=225&&r>=180&&g>=180&&bb-r>=25&&Math.abs(r-g)<=22)lav++;}
          return {water:+(water/n*100).toFixed(1),lav:+(lav/n*100).toFixed(1)};},id);}
      await p.evaluate(()=>JI.camTo('drift'));await frames(p,3);await p.screenshot({path:`${OUT}/drift-map-deco.png`});
      const others=ISLES.filter(k=>k!=='drift');
      ok(R.drift.water>=10&&R.drift.lav>=40&&others.every(k=>R[k].water<=6&&R[k].lav<=10)&&p._errs.length===0,
        'Drift Island has its own look on the map: a blue river / whirlpool on a lavender top; Loop, Windmill and the others have neither',JSON.stringify(R));
      await p.context().close();});
    // f. 島的大小／捲動範圍（0.8.1 量到的 IR：Pixel 7 62、iPhone 55、280 寬 37、平板 87、橫向 47，那時都不捲）
    await safe('25f sizes',async()=>{const rows=[],bad=[];
      for(const [nm,w,h,o0,ir081] of [['pixel7',412,915,{dsf:2.625,touch:true,mobile:true},62],['iphone',390,844,{},55],['w280',280,653,{},37],['tablet',820,1180,{},87],['landscape',915,412,{},47],['fhd',1920,1080,{},120],['qhd',2560,1440,{},null]]){   // 0.12.0：9 座島之後 1920×1080 也要捲（262 px，島照樣是最大的 IR 120）；「一眼看完不捲」改用 2560×1440
        const p=await open(b,{width:w,height:h},'',o0);await p.click('#bPlay');await toMapReady(p);
        const r=await p.evaluate(([s])=>{const f=new Function('id','return ('+s+')(id)');return {IR:JI.layout.IR,max:JI.cam.max,n:JI.layout.ids.length,shown:JI.layout.ids.filter(id=>f(id)).length};},[INVIEW.toString()]);
        rows.push(`${nm} IR ${ir081===null?'-':ir081}→${r.IR} scroll 0→${r.max} whole at top ${r.shown}/10`);
        if(r.n!==10||p._errs.length||(ir081===null?r.max!==0:(r.max<=0||r.IR<ir081)))bad.push(nm);await p.context().close();}
      console.log('  0.12.0 sizes: '+rows.join(' · '));
      ok(bad.length===0,'10 islands (0.13.0): every test screen scrolls now (islands keep full size instead of shrinking below 80%), never smaller than in 0.8.1 (1920x1080 too, since 0.12.0); 2560x1440 still fits without scrolling',JSON.stringify({rows,bad}));});
  }

  // 24) 漂漂島自己的歌（0.9.1）：圈圈型的島共用一套聲音引擎（GLAUDIO），但圈圈島／漂漂島各放各的歌；不認得的島放圈圈島的歌。
  //     離線部分全部是確定性的（固定種子、離線算圖），不是機率性的驗收。漂漂島還沒接上地圖：真的玩用 ?dev=1&isle=drift&room=N、GL.go(i,'drift')、JI.enter('drift',i)
  //     a. 兩首歌不一樣：調（主音 D／E）、拍號（4/4／6/8）、速度、旋律、主奏音色（主旋律匯流排用到的音色沒有一個相同）
  //     b. 漂漂島有聲音、不碰軟限幅（< 0.8）、同時發聲數 ≤ 12、跟圈圈島一樣大聲（±2 dB）、閒置／地圖上音變少
  //     c. 圈圈島的歌逐音不變：在 WebAudio 這一層記下每一個被排程的聲音（開始時間、音色指紋、音量、接到哪條匯流排、停止時間），
  //        雜湊跟 0.9.0 算出來的一樣（音樂 20 秒含閒置／地圖、音效 11 種 14 秒）；20 秒的音量走勢也一樣（只改一個旋律音，雜湊就會變）
  //     d. 換歌：圈圈 → 漂漂 → 圈圈，都在舊歌的下一拍內（圈圈島一拍＝四分音符 0.6 秒、漂漂島＝八分音符 0.385 秒）、不疊成兩首、不跳音；不認得的島＝圈圈島的歌
  //     e. 換歌不爆音：舊歌淡出、不剪斷（把新歌拿掉來量：opt.mute；量測工具驗證過：硬切 → early 0.78～0.79、拿掉淡出 → late 1.0）
  //     f. 「咕嚕」（軟糖被漩渦吸到中間停好）：音樂關著也算得出來、不爆、比收網小聲；音高不動（跟往上滑的收網、往下掉的啵分得開）、頻帶形狀跟 收網／啵／沒圈到 不像；
  //        音高跟著和弦（圈圈島前奏 D → A4、漂漂島前奏 Eadd9 → E4）；太密的會合併（30 ms 內兩下＝一聲、0.4 秒內九下 ≤ 3 聲）
  //     g. 真的玩：開頁面就進漂漂島＝第一個音就是漂漂島的歌（不先放圈圈島的）；每隻軟糖停好只「咕嚕」一次（停好之後再等也不會再叫）、
  //        重來會再叫；圈圈島沒有漩渦、不會叫；圈圈島 ↔ 漂漂島換來換去、從彈系的島（圈圈引擎停著）進漂漂島，都放對的歌；音樂開關換島後還是關著
  //     c2. 漂漂島的歌逐音不變：同一套量法（20 秒含閒置／地圖＋7 個咕嚕），雜湊跟 0.9.1 第一版一樣（效能修正只改「什麼時候算」，不改「算出什麼」）
  //     h. 預先算音不擋畫面（0.9.1 效能修正）：節流 4 倍進漂漂島，每一片算的取樣數有上限（確定性）、漂漂島的音全部預先算完、每一片實際時間 ≤ 50 ms
  {
    // 排程紀錄（跟 0.9.0 比對用；只掛在 WebAudio 上，不靠引擎自己的程式碼，所以 0.9.0 也量得到同一個數字）
    const NOTELOG=`window.__NL=null;(function(){const H=new WeakMap();
      const hashBuf=b=>{let h=H.get(b);if(h===undefined){const d=b.getChannelData(0);let s=0;for(let i=0;i<d.length;i+=13)s+=((i%7)+1)*d[i];h=b.length+':'+s.toFixed(6);H.set(b,h);}return h;};
      const oc=AudioNode.prototype.connect;AudioNode.prototype.connect=function(d,...a){if(!this.__to)this.__to=d;return oc.call(this,d,...a);};
      const sig=n=>{const o=[];for(let k=0;n&&k<4;k++){if(n instanceof GainNode&&n.gain.value===1){n=n.__to;k--;continue;}
        if(n instanceof GainNode)o.push('g'+n.gain.value.toFixed(4));else if(n instanceof BiquadFilterNode)o.push('f'+n.frequency.value);else if(typeof StereoPannerNode!=='undefined'&&n instanceof StereoPannerNode)o.push('p'+n.pan.value.toFixed(3));else{o.push(n.constructor.name);break;}n=n.__to;}return o.join('>');};
      const os=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(w,...a){if(window.__NL){const v=this.__to;this.__e=[+w.toFixed(9),hashBuf(this.buffer),this.playbackRate.value,v&&v.gain?+v.gain.value.toFixed(6):null,sig(v&&v.__to),null];window.__NL.push(this.__e);}return os.call(this,w,...a);};
      const st=AudioScheduledSourceNode.prototype.stop;AudioScheduledSourceNode.prototype.stop=function(w,...a){if(this.__e)this.__e[5]=+(+w).toFixed(9);return st.call(this,w,...a);};})();`;
    // 0.9.0（HEAD「drift090 levels applied」）用同一套量法算出來的圈圈島指紋
    const LOOP090={env:[0.0361,0.0381,0.0812,0.1197,0.1173,0.0897,0.0917,0.121,0.1198,0.1222],scheduled:273,voicesPeak:18,hash:'854625e',sfxHash:'37f7c545',sfxScheduled:244};
    // 0.9.1 第一版（正式 repo 6a1182b 的 loop-audio.js.part）用同一套量法算出來的漂漂島指紋（效能修正前後相同）
    const DRIFT091={hash:'bc9d9faf',scheduled:75,voicesPeak:6,gulpHeard:6};
    const p=await open(b,{width:390,height:844},'',{init:NOTELOG,seed:{'jfgame.hub':HUB_OPEN}});
    const a=await p.evaluate(async()=>{const T=GLAUDIO._themes;if(!T||!T.drift)return null;
      const fnv=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16);};
      const o={ids:Object.keys(T).join(),loopSame:T.loop.song===GLAUDIO._song,meta:{},r:{}};
      for(const k of ['loop','drift']){const t=T[k];o.meta[k]={bpm:t.bpm,meter:t.meter,ns:t.ns,tonic:t.home.arp[0]%12,A:t.song.filter(x=>x.sec==='A').map(x=>x.mel.join(' ')).join('|'),beat:+(t.unit*t.beatSlots).toFixed(3)};
        window.__NL=[];const {buf,stats}=await GLAUDIO.render(40,{theme:k});const L=window.__NL;window.__NL=null;
        let pk=0,sb=0,nb=0;const i5=5*buf.sampleRate;for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++){pk=Math.max(pk,Math.abs(d[i]));if(i>=i5){sb+=d[i]*d[i];nb++;}}}
        const lead='g'+t.buses[0][1].toFixed(4)+'>';
        o.r[k]={peak:+pk.toFixed(3),body:+Math.sqrt(sb/nb).toFixed(4),voicesPeak:stats.peak,scheduled:stats.scheduled,skipped:stats.skipped,theme:stats.theme,lead:[...new Set(L.filter(e=>e[4].startsWith(lead)).map(e=>e[1]))]};}
      o.leadShared=o.r.loop.lead.filter(h=>o.r.drift.lead.includes(h)).length;o.leadN=[o.r.loop.lead.length,o.r.drift.lead.length];delete o.r.loop.lead;delete o.r.drift.lead;
      o.dr={};for(const [n,sg] of [['play',{}],['idle',{idle:true}],['calm',{calm:true}]]){const {buf,stats}=await GLAUDIO.render(30,{theme:'drift',segs:[{until:30,...sg}]});let pk=0;for(const v of buf.getChannelData(0))pk=Math.max(pk,Math.abs(v));o.dr[n]={n:stats.scheduled,peak:+pk.toFixed(3)};}
      window.__NL=[];const f=await GLAUDIO.render(20,{segs:[{until:6},{until:10,idle:true},{until:14,calm:true},{until:20}]});const L1=window.__NL;
      const d=f.buf.getChannelData(0),sr=f.buf.sampleRate,env=[];for(let w=0;w<10;w++){let ss=0;for(let i=w*2*sr;i<(w+1)*2*sr;i++)ss+=d[i]*d[i];env.push(+Math.sqrt(ss/(2*sr)).toFixed(4));}
      const SFX=[{t:1,name:'touch'},{t:1.5,name:'catch',o:{n:1,left:4}},{t:3,name:'catch',o:{n:3,left:1}},{t:5,name:'catch',o:{n:6,left:0,stars:3}},{t:9,name:'empty'},{t:9.6,name:'snip'},{t:10.2,name:'spike'},{t:10.8,name:'inkOut'},{t:11.2,name:'out'},{t:11.9,name:'ui'},{t:12.5,name:'catch',o:{n:5,left:2}}];
      window.__NL=[];const s2=await GLAUDIO.render(14,{sfx:SFX});const L2=window.__NL;window.__NL=null;
      o.fp={env,scheduled:f.stats.scheduled,voicesPeak:f.stats.peak,hash:fnv(JSON.stringify(L1)),sfxHash:fnv(JSON.stringify(L2)),sfxScheduled:s2.stats.scheduled,theme:f.stats.theme};
      window.__NL=[];const g3=await GLAUDIO.render(20,{theme:'drift',segs:[{until:6},{until:10,idle:true},{until:14,calm:true},{until:20}],sfx:[0.4,1.2,1.25,3.3,6.1,9.9,14.4].map(t=>({t,name:'gulp'}))});const L3=window.__NL;window.__NL=null;
      o.dfp={hash:fnv(JSON.stringify(L3)),scheduled:g3.stats.scheduled,voicesPeak:g3.stats.peak,gulpHeard:g3.stats.gulpHeard,theme:g3.stats.theme};
      const u1=await GLAUDIO.render(2,{theme:'nope'}),u2=await GLAUDIO.render(6,{theme:'drift',segs:[{until:3},{until:6,theme:'nope'}]});
      o.unknown={first:u1.stats.theme,later:u2.stats.theme,log:u2.stats.switchLog.map(s=>s.from+'>'+s.to).join()};
      // 物件內建的名字（constructor、toString…）也算「不認得」：第一版用 THEMES[id] 判斷，這兩個會讓引擎整個壞掉（第二輪邊角測試抓到）
      const tryTh=async(sec,opt)=>{try{const r=await GLAUDIO.render(sec,opt);return r.stats.theme+(r.stats.switchLog.length?':'+r.stats.switchLog.map(s=>s.from+'>'+s.to).join():'');}catch(e){return 'ERR';}};
      o.unknown.builtin=[await tryTh(1,{theme:'constructor'}),await tryTh(6,{theme:'drift',segs:[{until:3},{until:6,theme:'toString'}]})].join();
      return o;}).catch(e=>({err:e.message}));
    if(!a||a.err){ok(false,'loop-type islands have per-island songs (GLAUDIO._themes.drift)',JSON.stringify(a));await p.context().close();}else{
    const M=a.meta,R=a.r;
    ok(a.ids==='loop,drift'&&a.loopSame&&M.loop.meter==='4/4'&&M.drift.meter==='6/8'&&M.drift.ns===12&&M.loop.bpm!==M.drift.bpm&&M.loop.tonic===2&&M.drift.tonic===4&&M.loop.A!==M.drift.A&&a.leadShared===0&&a.leadN.every(n=>n>=5),
      'loop and drift islands have two different songs (key D vs E, 4/4 vs 6/8, tempo, melody, lead instrument)',JSON.stringify({meta:Object.fromEntries(['loop','drift'].map(k=>[k,[M[k].bpm,M[k].meter,M[k].tonic,M[k].beat]])),leadShared:a.leadShared,leadN:a.leadN}));
    const dB=20*Math.log10(R.drift.body/R.loop.body),D=a.dr;
    ok(R.drift.theme==='drift'&&R.drift.peak>0.05&&R.drift.peak<0.8&&R.drift.body>0.02&&R.drift.skipped===0&&R.drift.voicesPeak<=12&&Math.abs(dB)<=2&&D.idle.n<D.play.n&&D.calm.n<D.idle.n&&['play','idle','calm'].every(n=>D[n].peak>0.05&&D[n].peak<0.8),
      'drift song: sound without touching the limiter, at most 12 voices, as loud as the loop song (within 2 dB); idle/map thin it out',JSON.stringify({dB:+dB.toFixed(2),loop:R.loop,drift:R.drift,dr:D}));
    const F=a.fp;
    ok(F.theme==='loop'&&F.hash===LOOP090.hash&&F.sfxHash===LOOP090.sfxHash&&F.scheduled===LOOP090.scheduled&&F.sfxScheduled===LOOP090.sfxScheduled&&F.voicesPeak===LOOP090.voicesPeak&&F.env.every((v,i)=>Math.abs(v-LOOP090.env[i])<=0.0001),
      'loop island music and sounds unchanged note for note (same schedule hash and 20-second envelope as 0.9.0)',JSON.stringify(F));
    const DF=a.dfp;
    ok(!!DF&&DF.theme==='drift'&&DF.hash===DRIFT091.hash&&DF.scheduled===DRIFT091.scheduled&&DF.voicesPeak===DRIFT091.voicesPeak&&DF.gulpHeard===DRIFT091.gulpHeard,
      'drift island music and gulps unchanged note for note (same schedule hash as the first 0.9.1)',JSON.stringify(DF));
    ok(!!a.unknown&&a.unknown.first==='loop'&&a.unknown.later==='loop'&&a.unknown.log==='drift>loop'&&a.unknown.builtin==='loop,loop:drift>loop','an island the engine does not know plays the loop song (built-in names like constructor / toString too)',JSON.stringify(a.unknown));
    const sw=await p.evaluate(async()=>{const req=[8,16];const {stats}=await GLAUDIO.render(24,{segs:[{until:8},{until:16,theme:'drift'},{until:24,theme:'loop'}]});
      const T=GLAUDIO._themes;return {n:stats.switches,log:stats.switchLog.map((s,i)=>({from:s.from,to:s.to,wait:+(s.t-req[i]).toFixed(3),beat:+(T[s.from].unit*T[s.from].beatSlots).toFixed(3)})),voicesPeak:stats.peak,skipped:stats.skipped,theme:stats.theme,kits:stats.kits.join()};}).catch(e=>null);
    const single=Math.max(R.loop.voicesPeak,R.drift.voicesPeak);
    ok(!!sw&&sw.n===2&&sw.log.map(s=>s.from+'>'+s.to).join()==='loop>drift,drift>loop'&&sw.log.every(s=>s.wait>=0&&s.wait<=s.beat+0.001)&&sw.voicesPeak<=single+2&&sw.skipped===0&&sw.theme==='loop'&&sw.kits==='loop,drift',
      'switching loop → drift → loop: on the old song\'s next beat, no doubled voices, nothing skipped',JSON.stringify({...sw,single}));
    // e) 舊歌淡出：A＝換歌（新歌拿掉，只聽舊歌怎麼收），R＝同一首舊歌只排到換歌那一刻（不淡出）。剛換的 10 ms 內 A 跟 R 幾乎一樣（沒剪斷）、0.35 秒後 A 幾乎沒聲音（真的淡掉）
    const fd=await p.evaluate(async()=>{const out=[];for(const [from,to,at] of [['loop','drift',12.2],['drift','loop',13.0]]){
      const A=await GLAUDIO.render(at+2,{theme:from,mute:[to],segs:[{until:at},{until:at+2,theme:to}]}),t=A.stats.switchLog[0].t;
      const R=await GLAUDIO.render(at+2,{theme:from,segs:[{until:t}]}),sr=A.buf.sampleRate,i0=Math.round(t*sr);
      const win=(f,a0,a1)=>{let m=0;for(let c=0;c<2;c++){const x=A.buf.getChannelData(c),y=R.buf.getChannelData(c);for(let i=i0+Math.round(a0*sr);i<i0+Math.round(a1*sr);i++)m=Math.max(m,f(x[i],y[i]));}return m;};
      const pre=win((x,y)=>Math.abs(x-y),-1,0),eR=win((x,y)=>Math.abs(y),0,0.01),lR=win((x,y)=>Math.abs(y),0.35,0.5);
      out.push({from,to,wait:+(t-at).toFixed(3),pre:+pre.toExponential(1),eRef:+eR.toFixed(3),early:+(win((x,y)=>Math.abs(x-y),0,0.01)/eR).toFixed(3),lRef:+lR.toFixed(3),late:+(win((x,y)=>Math.abs(x),0.35,0.5)/lR).toFixed(3)});}return out;}).catch(e=>null);
    ok(!!fd&&fd.length===2&&fd.every(f=>f.pre<1e-5&&f.eRef>=0.03&&f.lRef>=0.02&&f.early<=0.15&&f.late<=0.25),'switching to and from the drift song fades the old one out (no cut = no click)',JSON.stringify(fd));
    // f) 咕嚕
    const g=await p.evaluate(async()=>{
      const fft=(x0,N)=>{const re=new Float64Array(N),im=new Float64Array(N);for(let i=0;i<N&&i<x0.length;i++)re[i]=x0[i]*(0.5-0.5*Math.cos(2*Math.PI*i/N));
        for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
        for(let len=2;len<=N;len<<=1){const a=-2*Math.PI/len;for(let i=0;i<N;i+=len)for(let k=0;k<len/2;k++){const c=Math.cos(a*k),s=Math.sin(a*k),xr=re[i+k+len/2]*c-im[i+k+len/2]*s,xi=re[i+k+len/2]*s+im[i+k+len/2]*c;re[i+k+len/2]=re[i+k]-xr;im[i+k+len/2]=im[i+k]-xi;re[i+k]+=xr;im[i+k]+=xi;}}
        return k=>re[k]*re[k]+im[k]*im[k];};
      // 特徵：八度頻帶形狀（對數、去平均）、峰值、長度、主頻率走勢（起音後 5～30／60～100 ms 的最大峰，120～4000 Hz）
      const feat=d=>{const sr=44100;let pk=0,on=0,last=0;for(const x of d)pk=Math.max(pk,Math.abs(x));for(let i=0;i<d.length;i++)if(Math.abs(d[i])>pk*0.0316){if(!on)on=i;last=i;}
        const N=16384,P=fft(d.slice(on),N),bands=[];for(let f=125;f<=16000;f*=2){let e=0;for(let k=Math.floor(f/1.414*N/sr);k<Math.floor(f*1.414*N/sr);k++)e+=P(k);bands.push(10*Math.log10(e+1e-12));}
        const m=bands.reduce((x,y)=>x+y)/bands.length;
        const pitch=[[0.005,0.03],[0.06,0.1]].map(([a,b])=>{const Q=fft(d.slice(on+Math.round(a*sr),on+Math.round(b*sr)),4096);let bk=0,bv=0;for(let k=Math.floor(120*4096/sr);k<Math.floor(4000*4096/sr);k++){const v=Q(k);if(v>bv){bv=v;bk=k;}}return bk*sr/4096;});
        return {bands:bands.map(x=>x-m),peak:+pk.toFixed(3),ms:Math.round((last-on)/sr*1000),glide:+(pitch[1]/pitch[0]).toFixed(2)};};
      const cos=(x,y)=>{let s=0,a=0,b=0;for(let i=0;i<x.length;i++){s+=x[i]*y[i];a+=x[i]*x[i];b+=y[i]*y[i];}return +(s/Math.sqrt(a*b)).toFixed(3);};
      const o={};for(const [n,oo] of [['gulp',{}],['catch',{n:1,left:3}],['spike',{}],['empty',{}]]){const {buf,stats}=await GLAUDIO.render(0.9,{theme:'drift',music:false,sfx:[{t:0.05,name:n,o:oo}]});o[n]={...feat(buf.getChannelData(0)),n:stats.scheduled};}
      for(const n of ['catch','spike','empty']){o[n].cos=cos(o.gulp.bands,o[n].bands);delete o[n].bands;}o.self=cos(o.gulp.bands,o.gulp.bands);delete o.gulp.bands;
      const goe=(d,f)=>{let s1=0,s2=0;const w=2*Math.cos(2*Math.PI*f/44100);for(let i=0;i<d.length;i++){const s0=d[i]+w*s1-s2;s2=s1;s1=s0;}return s1*s1+s2*s2-w*s1*s2;};
      for(const th of ['loop','drift']){const {buf}=await GLAUDIO.render(0.5,{theme:th,music:false,sfx:[{t:0.05,name:'gulp'}]});const d=buf.getChannelData(0);o['ch_'+th]=th==='loop'?+(goe(d,440)/goe(d,329.63)).toFixed(0):+(goe(d,329.63)/goe(d,440)).toFixed(0);}
      const rule=async ts=>{const {stats}=await GLAUDIO.render(1.2,{theme:'drift',music:false,sfx:ts.map(t=>({t,name:'gulp'}))});return {req:stats.counts.gulp||0,heard:stats.gulpHeard};};
      o.two30=await rule([0.05,0.08]);o.two150=await rule([0.05,0.2]);o.nine=await rule([0.05,0.1,0.15,0.2,0.25,0.3,0.35,0.4,0.45]);
      const m=await GLAUDIO.render(12,{theme:'drift',sfx:[2.4,3.3,4.4,5.4,6.3,6.4,6.5,9.2,9.25].map(t=>({t,name:'gulp'}))});let pk=0;for(const v of m.buf.getChannelData(0))pk=Math.max(pk,Math.abs(v));
      o.overMusic={peak:+pk.toFixed(3),skipped:m.stats.skipped,req:m.stats.counts.gulp,heard:m.stats.gulpHeard};
      return o;}).catch(e=>({err:e.message}));
    ok(!!g&&!g.err&&g.self===1&&g.gulp.n>=1&&g.gulp.peak>0.05&&g.gulp.peak<g.catch.peak&&g.gulp.ms>=60&&g.gulp.ms<=400&&Math.abs(g.gulp.glide-1)<=0.1&&g.catch.glide>=1.3&&g.spike.glide<=0.8&&['catch','spike','empty'].every(n=>g[n].cos<=0.85),
      'gulp sound renders offline (music off), softer than catch, steady pitch (catch slides up, pop drops), and does not sound like catch / pop / empty',JSON.stringify(g));
    ok(!!g&&!g.err&&g.ch_loop>=10&&g.ch_drift>=10&&g.two30.req===2&&g.two30.heard===1&&g.two150.heard===2&&g.nine.req===9&&g.nine.heard<=3&&g.overMusic.peak<0.8&&g.overMusic.skipped===0&&g.overMusic.heard<g.overMusic.req,
      'gulp follows the current chord (loop intro → A4, drift intro → E4); bunched-up gulps merge (two in 30 ms = one, nine in 0.4 s ≤ 3)',JSON.stringify(g&&{ch_loop:g.ch_loop,ch_drift:g.ch_drift,two30:g.two30,two150:g.two150,nine:g.nine,overMusic:g.overMusic}));
    ok(p._errs.length===0,'no errors rendering the drift song',JSON.stringify(p._errs));
    await p.context().close();}
    // g1) 開頁面就進漂漂島（?dev=1&isle=drift&room=1）：引擎一建好就是漂漂島的歌（不先放圈圈島的），彈系的引擎沒開
    //     每隻軟糖停好只咕嚕一次：水流用同一套固定步長的模擬往前推（GL.advance，CPU 忙也一樣），每推一點等兩幀（偵測在主迴圈裡）
    {const p=await open(b,{width:412,height:915},'?dev=1&isle=drift&room=1',{seed:{'jfgame.hub':HUB_OPEN}});
      const s0=await poll(p,()=>JI.cur==='drift'&&GL.room===0&&GL.flow==='play'&&GLAUDIO.stats()&&{theme:GLAUDIO.stats().theme,switches:GLAUDIO.stats().switches,kits:GLAUDIO.stats().kits.join(),fling:JFAUDIO.stats(),want:GLAUDIO.theme});
      await p.evaluate(()=>GL.freeze(true));const n=4;   // 0.19.0：dr1 有 7 隻，漂進漩渦的是水道上的 4 隻（中間上面那 3 隻在靜水裡不動，不會咕嚕）
      const park=async()=>{for(let i=0;i<80&&await p.evaluate(()=>GL.parked<4);i++){await p.evaluate(()=>GL.advance(0.25));await frames(p,2);}return p.evaluate(()=>({parked:GL.parked,req:GLAUDIO.stats().counts.gulp||0,heard:GLAUDIO.stats().gulpHeard,t:+GL.state.t.toFixed(2)}));};
      const k1=await park();await p.evaluate(()=>GL.advance(8));await frames(p,4);
      const k2=await p.evaluate(()=>({parked:GL.parked,req:GLAUDIO.stats().counts.gulp||0,t:+GL.state.t.toFixed(2)}));
      await p.keyboard.press('r');await poll(p,()=>GL.parked===0&&GL.state.t<0.5);const k3=await park();
      await p.evaluate(()=>{GL.go(0);});await poll(p,()=>JI.cur==='loop'&&GL.room===0&&GL.flow==='play');await p.evaluate(()=>GL.freeze(true));
      for(let i=0;i<20;i++){await p.evaluate(()=>GL.advance(0.5));await frames(p,1);}
      const k4=await p.evaluate(()=>({parked:GL.parked,req:GLAUDIO.stats().counts.gulp||0}));
      ok(!!s0&&s0.theme==='drift'&&s0.switches===0&&s0.kits==='drift'&&s0.fling===null&&s0.want==='drift','opening the drift island directly plays the drift song from the first note (no loop song first)',JSON.stringify(s0));
      ok(k1.parked===n&&k1.req===n&&k1.heard>=1&&k1.heard<=n&&k2.parked===n&&k2.req===n&&k2.t>=k1.t+7.9&&k3.parked===n&&k3.req===2*n&&k4.parked===0&&k4.req===2*n,
        'live gulps: each gummy that settles in a whirlpool gulps exactly once (waiting longer adds none), restarting the room gulps again, the loop island never gulps',JSON.stringify({n,k1,k2,k3,k4}));
      ok(p._errs.length===0,'no errors while gummies gulp',JSON.stringify(p._errs));await p.context().close();}
    // g2) 真的玩、換來換去：圈圈島房間 → GL.go(0,'drift') 換漂漂島的歌 → GL.go(0) 換回圈圈島 → 回地圖關音樂、進漂漂島（音樂還是關著）→ 跳到彈彈島（圈圈引擎停著）→ 進漂漂島，醒來就是漂漂島的歌
    {const q=await open(b,{width:412,height:915},'',{unlock:true});
      await q.click('#bPlay');await toMapReady(q);await hop(q,'loop');await poll(q,()=>GLAUDIO.stats()&&GLAUDIO.stats().state==='running');
      await q.click('#cGo');await poll(q,()=>JI.cur==='loop'&&GL.flow==='play');
      const l0=await q.evaluate(()=>GLAUDIO.stats().theme);
      await q.evaluate(()=>GL.go(0,'drift'));const l1=await poll(q,()=>{const s=GLAUDIO.stats();return JI.cur==='drift'&&s.theme==='drift'&&s.switches===1&&s;},null,6000);
      await q.evaluate(()=>GL.go(0));const l2=await poll(q,()=>{const s=GLAUDIO.stats();return JI.cur==='loop'&&s.theme==='loop'&&s.switches===2&&s;},null,6000);
      await q.click('#bMap');await toMapReady(q);await vol(q,'vMus',0);
      await q.evaluate(()=>JI.enter('drift',0));const l3=await poll(q,()=>{const s=GLAUDIO.stats();return JI.cur==='drift'&&s.theme==='drift'&&s.switches===3&&s;},null,6000);
      await q.click('#bMap');await toMapReady(q);await vol(q,'vMus',100);
      // 漂漂島還不在地圖上：回地圖時英雄站在圈圈島、還在放漂漂島的歌（地圖接上之後就會站在漂漂島）。跳到彈彈島（圈圈引擎停著）再跳回圈圈島：醒來就換回圈圈島的歌
      await hop(q,'fling');await poll(q,()=>JI.audio().fling.state==='running'&&JI.audio().loop.state==='suspended');
      await hop(q,'loop');const l4=await poll(q,()=>{const a=JI.audio(),s=GLAUDIO.stats();return a.loop.state==='running'&&s.theme==='loop'&&s.switches===4&&s;},null,6000);
      await hop(q,'fling');await poll(q,()=>JI.audio().fling.state==='running'&&JI.audio().loop.state==='suspended');
      await q.evaluate(()=>JI.enter('drift',1));const l5=await poll(q,()=>{const a=JI.audio(),s=GLAUDIO.stats();return JI.cur==='drift'&&a.loop.state==='running'&&a.fling.state==='suspended'&&s.theme==='drift'&&s;},null,6000);
      ok(l0==='loop'&&!!l1&&l1.switchLog[0].from==='loop'&&!!l2&&l2.switchLog[1].to==='loop'&&!!l3&&l3.musicOn===false&&!!l4&&!!l5&&l5.musicOn===true&&l5.switches===5&&
        l5.switchLog.map(s=>s.from+'>'+s.to).join()==='loop>drift,drift>loop,loop>drift,drift>loop,loop>drift'&&l5.kits.join()==='loop,drift'&&l5.skipped===0&&l5.peak<=20,
        'live: loop ↔ drift rooms switch songs, the music toggle stays off across a switch, waking the loop engine (from a fling island) goes straight to the right song',
        JSON.stringify({l0,l1:l1&&l1.theme,l2:l2&&l2.theme,l3:l3&&{theme:l3.theme,musicOn:l3.musicOn},l4:l4&&l4.theme,l5:l5&&{switches:l5.switches,log:l5.switchLog.map(s=>s.from+'>'+s.to),kits:l5.kits,late:l5.late,skipped:l5.skipped,voicesPeak:l5.peak}}));
      ok(q._errs.length===0,'no errors while switching loop-type island songs',JSON.stringify(q._errs));
      await q.context().close();}
    // h) 預先算音不擋畫面（0.9.1 效能修正）。製作人量到：0.9.1 第一版在圈圈島暖機後、節流 4 倍 GL.go(5,'drift')，前 3 秒 37~51 fps（0.9.0 是 60），
    //    音樂、音效都關也一樣——根因是預先算音一次算完一整個音（顫音琴一個音節流 4 倍 55~65 ms＝長任務）。現在每個音切成 1024 個取樣一段，一片最多 16384 個取樣或 3 ms。
    //    門檻（不用 fps，fps 是機率性的）：
    //      (1) 每一片算的取樣數 ≤ 16384＋1024——引擎自己數的，跟機器快慢、負載無關（確定性）。改回「一個音一次算完」→ 一片 ≥ 一個顫音琴的音（114688 個取樣）。
    //      (2) 漂漂島要用的音全部在背景算完（佇列清空），而且真的是分很多片算的。
    //      (3) 引擎量的每一片實際時間、以及「要用了還沒算好、只好當場算」的那幾次，都 ≤ 50 ms（長任務的定義）。
    //    PerformanceObserver 的 longtask 只記錄在說明裡：它也會算到頁面其他的工作（載入房間、GC），負載高時是機率性的。
    //    2026-12-21 改（測試：高負載下不再假紅，第二批；01-team 第 18 條）。關卡組 12/21：6 支同時跑（負載最高 43）一支紅 73.2 ms；只跑第 24 節 6＋6 同時跑 12/12 紅。
    //      裝儀器量到（同批 6 舊＋6 儀器版，負載平均 20～23）：紅的是 (3) 的「當場算」，不是「一片」——舊測試 maxMs 17～41（沒過 50）、demandMs 87～237。
    //      當場算的那個音跟安靜時同一種（demandN 114660＝一整個顫音琴的音，安靜時當場算一個音 6～15 ms），只是負載下：
    //        ① 預先算音輪到的次數少，音樂（音訊時鐘照真的時間走）先要到還沒算的音 → 當場算 13～20 次（安靜時 1 次）；
    //        ② 那一下的牆鐘 87～690 ms，tracing 量到其中 67～86% 主執行緒根本不在 CPU 上（被別的程序搶走），剩下在 CPU 上的時間也被擠到 27～93 ms（安靜時約 15）。
    //        「一片」超過 50 ms 的那幾次：時間全部擠在同一段（1024 個取樣）裡（例：93 ms 裡 92.5 ms 在同一段，其他段 0.1～0.2 ms），tracing 的 CPU 時間只有 2～11 ms。
    //      同頁的計時器探針證明不了這件事：探針跟這一片在同一條執行緒，這一片不管是「真的在算」還是「被搶走」，探針都一樣停住（第 6 節能用探針，是因為它要證明的是「兩次 tick 之間」主執行緒停過）。
    //      所以改用 Chrome 自己記的每個工作的「牆鐘 dur／這條執行緒的 CPU 時間 tdur」（tracing：devtools.timeline＋toplevel；CPU 節流的空轉算在 tdur 裡，被搶走的時間不算）：
    //      (1)(2) 不變（確定性）。另加：每一次當場算 ≤ 131072 個取樣（＝一個音；最長的是顫音琴 2.6 秒，44.1／48 kHz 是 114660／124800），也是引擎自己數的。
    //      (3) 改成：
    //        每一片（tracing 裡圈圈型引擎的 step）牆鐘 ≤ 50 ms，或者 CPU 時間 ≤ 50 ms（超過的部分是被搶走的）——一片真的算太久（CPU）照樣 FAIL，負載越高 CPU 時間只會越多，不會被放過。
    //        每一次當場算所在的那個工作（包住 25 ms 排程計時器和 sfx／shaker，呼叫完 warm.demand 有增加就 console.timeStamp 做記號，tracing 裡包住記號的 RunTask）：
    //          牆鐘 ≤ 50，或 CPU ≤ 50，或者「合成本身沒變慢」而且下面三種之一：
    //            ・這個工作只當場算一個音（記號上 n＝1；那個音 ≤ 131072 個取樣，由上面的確定性門檻管）；
    //            ・被搶走的時間 ≥ 一半（dur−tdur ≥ dur/2）；
    //            ・這一段時間整台機器的 CPU 滿了（/proc/stat：4 核加起來閒置 < 25%；單獨跑一支只用 1～2 核）。CPU 滿的時候「要多久」量的是機器多忙，不是程式（同第 10 節效能不跟別的測試一起跑）。
    //          為什麼 CPU 時間也不能直接比 50：負載下連 CPU 時間也被灌大。CPU 節流的空轉算在 tdur 裡，負載下還會多算——固定工作量的迴圈，節流 4 倍時 tdur 是不節流的
    //          4.6～5 倍（負載約 85；負載約 12 時 3.7 倍）。同批 A/B 裡新測試紅的 4 支都是這一種：當場算一個（3 支）或兩個（1 支）音，CPU 63～77 ms、被搶走不到一半（12 支同時跑）。
    //          「合成本身沒變慢」＝同一輪至少有一片在 3 ms 內算滿 16384 個取樣（maxN ≥ 16384）。看的是最快的那一片：被搶走、被擠只會讓某幾片變慢，三百多片裡最快的那一片不受影響。
    //          餘裕：把一片的份量上限拿掉、只留 3 ms，最快那一片圈圈型算得到 10.6～19.2 萬個取樣、彈系（三首歌裡最快的）3.4～3.6 萬（12 支同時跑也一樣）；合成每一段多做 1.5e4 次 sin 的弄壞版，最快的一片只有 9104～12288。
    //        ⚠ 範圍的取捨（刻意的）：合成沒變慢時，「當場算一個音」不看時間、只看取樣數（≤ 一個音）——那一下要多久只看機器有多忙。
    //          「一次當場算好幾個音」（0.9.3 修掉的那種）只在 CPU 沒滿、又沒被搶走一半以上時看時間——也就是單獨跑（第一輪）抓得到，整套平行跑時不抓。
    //          合成變慢時最快那一片算不滿 16384，上面三條放行都不成立，當場算照樣要 ≤ 50 ms（負載下也抓得到：CPU 時間只會更多）。
    //          「一片」不給任何例外：一片最多 3 ms＋一段，負載下 CPU 時間也只有 2～11 ms，離 50 很遠；在 step 裡多做事的弄壞版，每輪二十幾片多做事的片裡 CPU 最多的那一片安靜時 99～113、負載下 113～130 ms。
    //          一片固定拖 300 ms 的弄壞版（SLICE_MS=300、SLICE_N=1e9）負載下 CPU 時間會掉到 52～88（被搶走），所以一定要靠 (1) 的取樣數抓（確定性）。
    //      (2) 等多久不是門檻：上限 60 → 180 秒（負載平均 55～67 時，節流 4 倍要超過 60 秒才算完；那一批舊、新測試各有 2/6 卡在這裡）。
    //      量的工具也驗：tracing 裡的片數 ≥ 引擎數的片數；最長那一片的 dur ≥ 引擎量的 maxMs；記號上的當場算次數加起來＝引擎數的 demand（沒漏掉別條路）；當場算超過 50 ms 時，tracing 裡要有一個夠長的工作包住它。
    //      maxMs／demandMs 照樣印在 JSON，只是不再單獨當門檻。
    {const LTOBS=`window.__LT=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__LT.push([e.startTime,e.duration]);}).observe({type:'longtask',buffered:true});}catch(e){}`;
      const q=await open(b,{width:412,height:915},'?dev=1',{unlock:true,init:LTOBS});
      await PRE_MARK(q,'GLAUDIO',['sfx','shaker']);   // 圈圈型引擎當場算只會從 25 ms 排程計時器、sfx、shaker 進來
      await q.click('#bPlay');await toMapReady(q);
      await q.evaluate(()=>GL.go(0,'loop'));await poll(q,()=>JI.cur==='loop'&&GL.flow==='play');
      // 沒有 stats().warm／warmReset（例如換回第一版）＝直接記 FAIL、往下跑，不讓整支測試中斷（沉默失敗等於沒有測試）
      const hasWarm=await poll(q,()=>{const s=GLAUDIO.stats();return s&&(s.warm&&typeof GLAUDIO.warmReset==='function'?'yes':'no');},null,10000);
      let w0=null,w1=null,lt=null,tr=null,c0=null,c1=null;
      if(hasWarm==='yes'){
        w0=await poll(q,()=>{const s=GLAUDIO.stats();return s&&s.warm&&s.warm.left===0&&s.warm;},null,60000);   // 圈圈島那一批先算完（不節流）
        const cdp=await q.context().newCDPSession(q);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
        const te=await PRE_TRACE_ON(b,q);
        c0=PRE_CPU();const T1=await q.evaluate(()=>{GLAUDIO.warmReset();PRE_ON();GL.go(5,'drift');return performance.now();});
        w1=await poll(q,()=>{const s=GLAUDIO.stats();if(!(JI.cur==='drift'&&GL.key==='dr6'&&s.theme==='drift'&&s.warm.left===0))return null;PRE_OFF();return {...s.warm,cached:s.cached,late:s.late,skipped:s.skipped};},null,180000);   // 等多久不是門檻：負載平均 55～67 時節流 4 倍要超過 60 秒才算完（同批 A/B 舊、新各 2/6 在 60 秒時還沒算完）
        c1=PRE_CPU();lt=await q.evaluate(T1=>window.__LT.filter(x=>x[0]>=T1).map(x=>[Math.round(x[0]-T1),Math.round(x[1])]),T1);
        tr=await PRE_TRACE_OFF(b,te);
        await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});}
      const J=PRE_JUDGE(PRE_TRACE(tr,'GLAUDIO'),[w1],PRE_BUSY(c0,c1));tr=null;
      ok(!!w0&&!!w1&&w1.maxN>0&&w1.maxN<=16384+1024&&w1.demandN<=131072&&w1.slices>=50&&w1.left===0&&J.ok,
        'pre-rendering the drift instruments never blocks the page: at most 16384+1024 samples per slice, all done in the background in many slices, every slice and on-demand render ≤ 50 ms unless the trace shows the main thread was taken away (CPU throttled 4×)',
        JSON.stringify({hasWarm,loopWarm:w0&&{slices:w0.slices,maxN:w0.maxN},drift:w1&&{slices:w1.slices,maxN:w1.maxN,maxMs:+w1.maxMs.toFixed(1),demand:w1.demand,demandN:w1.demandN,demandMs:+w1.demandMs.toFixed(1),cached:w1.cached,late:w1.late},trace:J.info,longtasks:lt}));
      ok(q._errs.length===0,'no errors while pre-rendering under CPU throttling',JSON.stringify(q._errs));
      await q.context().close();}
  }

  // 26) 第 7 座島：糖管島（0.10.0，彈系；新東西「糖果管」：從入口進去、照原速從出口出來；出口方向固定、不用抓時機）
  //     a. 開發用入口 ?dev=1&isle=pipe&room=3（不看星星門檻）；沒有 dev 就停在標題
  //     b. 從地圖的卡片開始，六間依序用真的滑鼠拖拉（每一下放手的角度／力道都跟求解器路線一樣）、N 下內三星；「完成」回地圖、英雄在糖管島、全破慶祝；紀錄只寫在 jfgame.pipe
  //     c. 存檔各自獨立：0.9.x 的彈系紀錄 jfgame.fling 玩糖管島時一個位元組都不變（還是 24 間、沒有 p*）；JF.stats() 是舊的、JF.stats('pipe') 是新的；餅乾島／糖管島各自暫停、各自接著玩
  //     d. 確定性＋出口速度：六條路線在頁面裡兩次、node 一次，每一步逐位元一樣；每一次出管的速度向量＝出口朝向 × 進管那一刻的速度（數值完全相等）；第 6 間兩根管子都走過
  //     e. 設計規則（求解器＋bot，不開瀏覽器、每次一樣）：N＝max(三星最少幾下＋2, K=40 新手 bot 過門檻的最小 n)；管子堵起來（NOPIPE）8 下內六間都過不了
  //     f. 看得到（讀畫素）：綠色管身蓋在牆上面、第 2 根是藍的（模擬色盲也分得出兩根；第一版是紅的，綠色盲眼裡跟綠管只差 41）；杯口的洞；IN／OUT 箭頭、管身上的流向箭頭每幀都畫；拉著瞄準時預覽線穿過管子（管子裡的小白點）、從出口那一側接著畫；
  //        果凍在管子裡的每一幀都畫得出來
  //     g. 聲音：進管＝咻（wind）、出管＝彈（launch）；文字：六間的名字 en／zh-Hant（英文沒有中日韓字、房間標題放得下）；同一間彈 5 次之後有提示圈
  // 27) 糖管島放上地圖（0.10.0）：第 7 座島、門檻 ★50
  //     a. 全新紀錄：名牌「🔒」、卡片「在漂漂島過 4 間」、JI.enter／JF.go 都進不去、jfgame.pipe 沒有寫（英／中）
  //     b. 差一間 → 開島：0.25.0 起九座島一起在第 49 節測
  //     c. 0.9.x 的紀錄（mapN 6）：★90 → 第一次打開地圖只慶祝糖管島（漂漂島不再慶祝一次）、鏡頭移過去再回來；★49 → 照鎖、不慶祝，記下 mapN 7
  //     d. 用滑鼠拖地圖捲過去、點糖管島：彈系的落地音效（stick，不是圈圈引擎的 touch）；音樂換成糖果門島的歌（0.10.0 不加新歌，見 history.md）、聲音真的有在排程、沒有錯誤；
  //        卡片名字／說明／房間磚、綠色配色（字的對比照 0.9.0 的量法：不輸其他六座島裡最低的、而且 ≥4.5）；進第 1 間音樂照樣是那首
  //     e. 地圖上的裝飾（讀畫素）：只有糖管島有綠色的管子＋淡綠島面
  //     f. 極端螢幕（280 寬、平板、橫向）：捲到糖管島時島整顆在畫面裡（不被卡片蓋住）、名牌在畫面裡、不跟別的名牌重疊；點得到、卡片名字不被切掉
  {
    // 每一小節包在 safe() 裡：丟例外 → 記成 FAIL、收掉還開著的分頁，接著跑下一小節（第 25 節同一招；故意弄壞時不會整支當掉）
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const LIMP={p1:4,p2:4,p3:5,p4:5,p5:6,p6:5};   // history.md 的表
    const LOOKS_ALL={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1},LOOKS49={bow:1,leaf:1,party:1,flower:1,prop:1};
    const FLS=o=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
    const LPS=a=>JSON.stringify({v:1,plays:9,sec:600,rooms:a.map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:b?2:0,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:9,pen:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const FL72=FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]));
    const FL49=FLS({...all3([...SETS.fling,...SETS.wind,'r8','r9','d1']),r10:2,r11:2});   // 18＋18＋9＋2＋2＝★49；糖果門島第 4 間（r10）補成三星＝★50
    const HUB=o=>JSON.stringify({v:1,at:'fling',opened:9,pick:['fling'],hops:12,cleared:{},unlocked:{wind:1,door:1,cookie:1,drift:1},seen:{},got:{},hat:'',mapN:10,...o});   // 0.13.0：mapN 9 → 10（★90 的 27d 用 mapN 9 會先慶祝手牽手島）；0.11.0：mapN 7 → 8（看過現在的地圖；★72 的 26c 用 mapN 7 會先慶祝鏡子島）；0.12.0：mapN 8 → 9（★72 ≥ 70，mapN 8 會先慶祝果凍膜島）
    const norm=a=>((a+180)%360+360)%360-180;
    // 真的滑鼠：在拖拉起點按下、分 8 步拉到 JF.pullFor 換算出來的位置、放開。
    //   力道 0.12（最小）＝剛好拉 10 px，正好在「不到 10 px＝取消」的邊上，滑鼠座標的小數一捨入就可能變成取消 → 改拉 0.125（四種螢幕實測三星路線照樣過）
    const mouseShot=async(p,a,pw)=>{const L=await p.evaluate(()=>JF.layout),d=await p.evaluate(([a,pw])=>JF.pullFor(a,pw),[a,Math.max(pw,0.125)]);
      await p.mouse.move(L.DRAG.x,L.DRAG.y);await p.mouse.down();for(let k=1;k<=8;k++)await p.mouse.move(L.DRAG.x+d.dx*k/8,L.DRAG.y+d.dy*k/8);await p.mouse.up();};
    // 房間座標的一塊（x,y,w,h）在畫布上的平均顏色
    const patch=(p,x,y,w,h)=>p.evaluate(([x,y,w,h])=>{const c=document.getElementById('cv'),k=c.width/innerWidth,L=JF.layout,X=Math.round((L.RX+x*L.SC)*k),Y=Math.round((L.RY+y*L.SC)*k),W=Math.max(1,Math.round(w*L.SC*k)),Hh=Math.max(1,Math.round(h*L.SC*k)),
      d=c.getContext('2d').getImageData(X,Y,W,Hh).data;let r=0,g=0,bb=0;for(let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];bb+=d[i+2];}const n=d.length/4;return [Math.round(r/n),Math.round(g/n),Math.round(bb/n)];},[x,y,w,h]);
    const scr=(p,x,y,w,h)=>p.evaluate(([x,y,w,h])=>{const L=JF.layout;return {x:L.RX+x*L.SC,y:L.RY+y*L.SC,w:w*L.SC,h:h*L.SC};},[x,y,w,h]);
    const cardInfo=p=>p.evaluate(()=>({name:document.getElementById('cName').textContent,how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,isl:document.getElementById('card').dataset.isl,
      locked:document.getElementById('card').classList.contains('locked'),t:[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''),
      pill:document.querySelector('#iPipe .pill i').textContent,pname:document.querySelector('#iPipe .pill b').textContent,rn:document.getElementById('rN').textContent}));
    const hubSave=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('jfgame.hub')));
    const inV=(p,id)=>p.evaluate(([id,s])=>new Function('id','return ('+s+')(id)')(id),[id,INVIEW.toString()]);
    const toRoom=(p,i,key)=>p.evaluate(i=>JF.go(i,'pipe'),i).then(()=>poll(p,key=>JI.cur==='pipe'&&JF.key===key&&JF.state.mode==='stuck'&&JF.state.launches===0,key));

    // 26a 開發用入口
    await safe('26a dev entry',async()=>{const p=await open(b,{width:412,height:915},'?dev=1&isle=pipe&room=3');
      const r=await poll(p,()=>JI.cur==='pipe'&&JF.flow==='play'&&JF.key==='p3'&&{flow:JI.flow,isl:document.body.dataset.isl,title:!document.getElementById('ovStart').classList.contains('hide'),hud:document.getElementById('hRoom').textContent,locked:JI.locked('pipe')});
      const q=await open(b,{width:412,height:915},'?isle=pipe&room=3');await q.waitForTimeout(300);const r2=await q.evaluate(()=>({flow:JI.flow,cur:JI.cur}));
      ok(!!r&&r.isl==='pipe'&&!r.title&&r.hud==='Room 3/6'&&r.locked&&r2.flow==='title'&&!r2.cur&&p._errs.length===0&&q._errs.length===0,
        'pipe island dev entry: ?dev=1&isle=pipe&room=3 opens room 3 although the island is still locked (★0 < 50); without dev the title stays',JSON.stringify({r,r2,errs:[p._errs,q._errs]}));});

    // 26b 六間三星（真的滑鼠）
    await safe('26b six rooms, real mouse',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':JSON.stringify({...JSON.parse(HUB_OPEN),at:'pipe',mapN:7})}});
      await p.click('#bPlay');await toMapReady(p);const c0=await cardInfo(p);await p.click('#cGo');const rooms=[];
      for(let i=0;i<6;i++){const key=SETS.pipe[i];
        await poll(p,key=>JI.cur==='pipe'&&JF.key===key&&JF.state.mode==='stuck'&&JF.state.launches===0,key);
        const goal=await p.evaluate(()=>({t:JF.goalText,limit:JF.limit,hud:document.getElementById('hRoom').textContent,isl:document.body.dataset.isl}));const shots=[];
        for(const [a,pw] of ROUTES[key]){await poll(p,()=>JF.state.mode==='stuck');await mouseShot(p,a,pw);await waitRest(p);const s=await p.evaluate(()=>JF.lastShot);
          shots.push(!!s&&s.src==='screen'&&Math.abs(s.deg-norm(a))<0.01&&Math.abs(s.p-Math.max(pw,0.125))<0.001?1:0);}
        const won=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
        const s=await p.evaluate(()=>({l:JF.state.launches,got:JF.state.got,on:document.querySelectorAll('#sStars i.on').length,next:document.getElementById('bNext').textContent}));
        rooms.push({key,...goal,won:!!won,shots:shots.join(''),...s});if(i===1)await p.screenshot({path:`${OUT}/pipe-won-p2.png`});
        await p.click('#bNext');}
      const back=await poll(p,()=>JI.flow==='map');
      const r=await p.evaluate(()=>({at:JI.at,card:document.getElementById('card').dataset.isl,q:JI.celeQ.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')).join(),cleared:JI.stats().cleared.pipe,
        best:['p1','p2','p3','p4','p5','p6'].map(k=>JF.stats('pipe').rooms[k].best).join(''),fling:localStorage.getItem('jfgame.fling'),pipe:!!localStorage.getItem('jfgame.pipe'),stars:JI.stars('pipe')}));
      ok(c0.isl==='pipe'&&c0.go==='Play room 1'&&c0.t==='N_____'&&rooms.length===6&&rooms.every((x,i)=>x.won&&x.got===7&&x.on===3&&x.limit===LIMP[x.key]&&x.l<=x.limit&&/^1+$/.test(x.shots)&&x.t===`All 3 ★ · up to ${x.limit} flings`&&x.hud===`Room ${i+1}/6`&&x.isl==='pipe'&&x.next===(i<5?'Next':'Finish')),
        'pipe island: all 6 rooms from the card, real mouse drags (released angle/power = the solver route), 3 stars within N in every room',JSON.stringify(rooms));
      ok(!!back&&r.at==='pipe'&&r.card==='pipe'&&r.q==='pipe:clear'&&r.cleared===1&&r.best==='333333'&&r.stars===18&&r.fling===null&&r.pipe&&p._errs.length===0,
        'pipe island: Finish goes back to the map with the hero on Pipe Island, cleared celebration + flag; 6 × 3 stars saved under jfgame.pipe only (jfgame.fling never written)',JSON.stringify({...r,errs:p._errs}));});

    // 26c 存檔、暫停各自獨立
    await safe('26c separate saves',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL72,'jfgame.hub':HUB({unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1},cleared:{fling:1,wind:1,door:1,cookie:1},got:LOOKS_ALL,seen:LOOKS_ALL})}});
      await p.click('#bPlay');await toMapReady(p);const raw0=await p.evaluate(()=>localStorage.getItem('jfgame.fling'));
      // 糖管島第 2 間：彈一下（穿過管子、黏在右牆）→ 回地圖（暫停）
      await toRoom(p,1,'p2');await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.p2[0]);await waitRest(p);const P0=await p.evaluate(()=>JSON.stringify(JF.state));
      await p.click('#bMap');await toMapReady(p);
      const mid=await p.evaluate(()=>({fling:localStorage.getItem('jfgame.fling'),pipeRaw:localStorage.getItem('jfgame.pipe'),keys:Object.keys(localStorage).filter(k=>k.startsWith('jfgame.')).sort().join()}));const pv=JSON.parse(mid.pipeRaw||'null');
      // 餅乾島第 3 間：彈一下 → 回地圖（暫停）
      await p.evaluate(()=>JF.go(2,'cookie'));await poll(p,()=>JI.cur==='cookie'&&JF.key==='c3'&&JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.c3[0]);await waitRest(p);
      const C0=await p.evaluate(()=>JSON.stringify(JF.state));await p.click('#bMap');await toMapReady(p);
      const aft=await p.evaluate(()=>({fling:JSON.parse(localStorage.getItem('jfgame.fling')),pipeRaw:localStorage.getItem('jfgame.pipe')}));
      const fl=await p.evaluate(()=>({pipe:[ISLANDS.pipe.flow,ISLANDS.pipe.room],cookie:[ISLANDS.cookie.flow,ISLANDS.cookie.room]}));
      await hop(p,'pipe');const goPipe=await p.textContent('#cGo');await p.click('#cGo');await poll(p,()=>JI.cur==='pipe'&&JF.flow==='play');const P1=await p.evaluate(()=>JSON.stringify(JF.state));
      await p.click('#bMap');await toMapReady(p);await p.evaluate(()=>JI.enter('cookie','resume'));await poll(p,()=>JI.cur==='cookie'&&JF.flow==='play');const C1=await p.evaluate(()=>JSON.stringify(JF.state));
      await p.click('#bMap');await toMapReady(p);
      const st=await p.evaluate(()=>({legacy:Object.keys(JF.stats().rooms),own:Object.keys(JF.stats('pipe').rooms),c3own:JF.stats('pipe').rooms.c3,p2leg:JF.stats().rooms.p2}));
      ok(raw0===FL72&&mid.fling===raw0&&!!pv&&JSON.stringify(Object.keys(pv))==='["v","plays","sec","rooms","input","visits"]'&&pv.visits.pipe===1&&pv.v===3&&Object.keys(pv.rooms).join()==='p1,p2,p3,p4,p5,p6'&&pv.rooms.p2.tries===1&&pv.input.key===1&&mid.keys==='jfgame.fling,jfgame.hub,jfgame.pipe'
        &&aft.pipeRaw===mid.pipeRaw&&aft.fling.rooms.c3.tries===3&&st.legacy.length===24&&!st.legacy.some(k=>/^p\d$/.test(k))&&st.own.join()==='p1,p2,p3,p4,p5,p6'&&st.c3own===undefined&&st.p2leg===undefined,
        'pipe save is separate: jfgame.pipe (same format as the fling save, only p1–p6); playing it leaves the 0.9.x jfgame.fling byte for byte the same (24 rooms, no p*), and playing the cookie island leaves jfgame.pipe the same',
        JSON.stringify({sameFling:mid.fling===raw0,seeded:raw0===FL72,keys:mid.keys,pipe:pv&&{keys:Object.keys(pv),rooms:Object.keys(pv.rooms),p2:pv.rooms.p2,input:pv.input},c3:aft.fling.rooms.c3,legacy:st.legacy.length}));
      ok(fl.pipe[0]==='paused'&&fl.pipe[1]===1&&fl.cookie[0]==='paused'&&fl.cookie[1]===2&&goPipe==='Continue room 2'&&P0===P1&&C0===C1&&JSON.parse(P0).launches===1&&JSON.parse(P0).pipe===-1&&p._errs.length===0,
        'pipe island and cookie island pause separately: pipe room 2 and cookie room 3 both resume exactly where they were',JSON.stringify({fl,goPipe,p:P0===P1,c:C0===C1,errs:p._errs}));});

    // 26d 確定性＋出口速度（不靠畫面：直接跑核心）
    //   方向（cos／sin）在 node 算一次、同一組數字交給頁面和 node：0.10.0 量到 Math.cos(216°) 在 node 22 跟 Chromium 158 差最後 1 位（-0.8090169943749475 vs …476），
    //   那是「餵進去的東西不一樣」，不是物理不確定（CLAUDE.md 寫測試的鐵則 9：測試的輸入也不能變）
    await safe('26d physics',async()=>{const vm=require('vm'),cx={};vm.createContext(cx);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','fling-core.js.part'),'utf8'),cx);const NC=cx.JFCORE;
      const RUN=(C,key,shots)=>{const def=C.ROOMS.find(r=>r.key===key),room=C.buildRoom(def),st=C.newState(room),ev=[],ends=[],pipes=[];let h=0,pin=null,steps=0;
        const mix=s=>{for(let i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))>>>0;};
        for(const [ax,ay,pw] of shots){if(st.mode!=='stuck')break;C.launch(st,ax,ay,pw);let n=0;
          while(st.mode==='fly'&&n<240*12){ev.length=0;C.step(st,room,ev);n++;steps++;mix(st.x+','+st.y+','+st.vx+','+st.vy+';');
            for(const e of ev)if(e.e==='pipe'){if(e.io==='in')pin={i:e.i,spd:e.spd};else{const q=room.pipes[e.i];
              pipes.push({i:e.i,in:pin&&pin.i===e.i?pin.spd:null,out:Math.hypot(st.vx,st.vy),exact:!!pin&&pin.i===e.i&&st.vx===q.no[0]*pin.spd&&st.vy===q.no[1]*pin.spd});pin=null;}}}
          ends.push([st.x,st.y,st.vx,st.vy,st.mode,st.got]);}
        return {won:st.mode==='won',got:st.got,launches:st.launches,steps,hash:h,ends,pipes};};
      const p=await open(b,{width:412,height:915},'');const keys=SETS.pipe,DIRS=Object.fromEntries(keys.map(k=>[k,ROUTES[k].map(([a,pw])=>{const r=a*Math.PI/180;return [Math.cos(r),Math.sin(r),pw];})]));
      const inPage=await p.evaluate(([src,ks,R])=>{const f=eval('('+src+')');return ks.map(k=>[JSON.stringify(f(JFCORE,k,R[k])),JSON.stringify(f(JFCORE,k,R[k]))]);},[RUN.toString(),keys,DIRS]);
      const inNode=keys.map(k=>JSON.stringify(RUN(NC,k,DIRS[k]))),same=keys.map((k,i)=>inPage[i][0]===inPage[i][1]&&inPage[i][0]===inNode[i]),res=inNode.map(s=>JSON.parse(s));
      ok(same.every(Boolean)&&res.every((r,i)=>r.won&&r.got===7&&r.launches<=LIMP[keys[i]]),'pipe physics is deterministic: every route (same launch directions) gives the same positions step by step, twice in the page and once in node, bit for bit; each route wins with 3 stars within N',
        JSON.stringify({same,r:res.map((r,i)=>keys[i]+':'+r.steps+' steps #'+r.hash+' '+(r.won?'won':'-')+' ★'+r.got+' '+r.launches+'/'+LIMP[keys[i]])}));
      const pp=res.map((r,i)=>keys[i]+':'+r.pipes.map(q=>'pipe'+q.i+' in '+(q.in===null?'?':q.in.toFixed(1))+(q.exact?' = ':' ≠ ')+'out '+q.out.toFixed(1)).join(' / '));
      ok(res.every(r=>r.pipes.length>=1&&r.pipes.every(q=>q.exact))&&res[5].pipes.some(q=>q.i===0)&&res[5].pipes.some(q=>q.i===1)&&p._errs.length===0,
        'every pipe exit: velocity = exit direction × the speed at the entrance, exactly (same number, not "close"); room 6 uses both of its pipes',JSON.stringify(pp));});

    // 26e 設計規則（求解器＋bot）
    await safe('26e design rule',async()=>{const {spawn}=require('child_process');
      const sp=(args,env)=>new Promise(res=>{let o='';const c=spawn('node',[path.join(__dirname,'design.js'),...args.map(String)],{env:{...process.env,PATCH:'',NOPIPE:'',...env}});
        c.stdout.on('data',d=>o+=d);c.on('close',()=>res(o.trim().split('\n').filter(l=>l.startsWith('{')).map(l=>JSON.parse(l))));});
      const RN=[25,26,27,28,29,30];   // 糖管島＝第 25～30 間（bot 的種子是 999＋房間號）
      const [lim,...rest]=await Promise.all([sp(['limit3',...RN],{K:'40',TR:'2000'}),...RN.map(r=>sp(['solve',r],{DEPTH:'6'})),...RN.map(r=>sp(['solve',r],{NOPIPE:'1',DEPTH:'8'}))]);
      const sol=rest.slice(0,6).map(x=>x[0]),noPipe=rest.slice(6).map(x=>x[0]),rows=[],bad=[];
      lim.forEach((r,i)=>{const bar=['p1','p2'].includes(r.key)?25:10,ns=Object.keys(r.three).map(Number).sort((a,b)=>a-b),nBar=ns.find(n=>r.three[n]>=bar),m=sol[i]&&sol[i].minAll,np=noPipe[i];
        const want=Math.max(m+2,nBar),okk=r.key===SETS.pipe[i]&&m!==null&&nBar!==undefined&&r.limit===want&&r.limit===LIMP[r.key]&&r.three[r.limit]>=bar&&Math.min(...r.star)>=(bar===25?50:35)&&!!np&&np.minWin===null&&np.minAll===null;
        rows.push(`${r.key}: N ${r.limit} = max(${m}+2, ${nBar}) · ${r.three[r.limit]}% (bar ${bar}) · stars ${r.star.join('/')} · no pipe: ${np&&np.minWin===null?'unsolvable':'SOLVABLE'}`);if(!okk)bad.push(r.key);});
      ok(lim.length===6&&sol.every(Boolean)&&noPipe.length===6&&bad.length===0,'pipe design rule: N = max(solver 3-star minimum + 2, smallest n where the K=40 novice bot clears ≥10% / teaching rooms 25%); every star ≥35% (teaching 50%); with the pipes blocked no room can be won in 8 flings',
        JSON.stringify({rows,bad}));});

    // 26f 看得到（讀畫素）
    await safe('26f drawing',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':HUB_OPEN}});await p.click('#bPlay');await toMapReady(p);
      await toRoom(p,0,'p1');await poll(p,()=>JF.banner===0,null,8000);await frames(p,3);
      const tube=await patch(p,177,230,6,100),wall=await patch(p,177,24,6,100),hole=await patch(p,153,372,5,14),c1=await p.evaluate(()=>JF.pipe);
      await p.screenshot({path:`${OUT}/pipe-p1.png`});
      await toRoom(p,5,'p6');await poll(p,()=>JF.banner===0,null,8000);await frames(p,3);const blue=await patch(p,241,135,6,40),g6=await patch(p,115,230,6,60),c6=await p.evaluate(()=>JF.pipe);
      const isG=c=>c[1]>c[0]+30&&c[1]>c[2]+40,isB=c=>c[2]>c[0]+60&&c[2]>c[1]+20;
      // 色盲模擬（Machado 2009，嚴重度 1）：兩根管子在綠色盲／紅色盲眼裡也要差 ≥80。量過：第一版的草莓紅 綠色盲 41、紅色盲 78（會紅）；汽水藍 122／126
      const CVD={deut:[[0.367322,0.860646,-0.227968],[0.280085,0.672501,0.047413],[-0.01182,0.04294,0.968881]],prot:[[0.152286,1.052583,-0.204868],[0.114503,0.786281,0.099216],[-0.003882,-0.048116,1.051998]]};
      const sim=(c,m)=>m.map(r=>Math.max(0,Math.min(255,r[0]*c[0]+r[1]*c[1]+r[2]*c[2]))),cvd={};for(const k in CVD){const a=sim(g6,CVD[k]),z=sim(blue,CVD[k]);cvd[k]=Math.round(Math.hypot(a[0]-z[0],a[1]-z[1],a[2]-z[2]));}
      ok(isG(tube)&&!isG(wall)&&hole[1]>hole[0]+15&&hole[1]>hole[2]+15&&isB(blue)&&isG(g6)&&cvd.deut>=80&&cvd.prot>=80&&c1.n===1&&c1.tube===1&&c1.mouth===2&&c1.arrow===2&&c1.flow>0&&c6.n===2&&c6.tube===2&&c6.mouth===4&&c6.arrow===4&&c6.flow>0,
        'pipes are drawn (pixels): a green tube over the toffee wall (the bare wall above it is not green), the dark mouth hole, the 2nd pipe of room 6 is blue and still clearly different from the green one for colour-blind eyes (simulated); IN/OUT arrows and flow arrows every frame',JSON.stringify({tube,wall,hole,blue,g6,cvd,c1,c6}));
      // 預覽線：第 2 間第 1 下（往上丟、掉進朝上的入口、從右邊出口出來）。拉著不放時，出口右下方那一段有預覽點；放回原點＝取消，那一段就沒了
      await toRoom(p,1,'p2');await poll(p,()=>JF.banner===0,null,8000);
      const box=await scr(p,250,208,52,30),L=await p.evaluate(()=>JF.layout),d=await p.evaluate(([a,pw])=>JF.pullFor(a,pw),ROUTES.p2[0]);
      await p.mouse.move(L.DRAG.x,L.DRAG.y);await p.mouse.down();for(let k=1;k<=8;k++)await p.mouse.move(L.DRAG.x+d.dx*k/8,L.DRAG.y+d.dy*k/8);
      const held=await poll(p,()=>JF.pipe.pv>0&&JF.pipe,null,4000);await frames(p,3);const A=await grab(p,box);await frames(p,10);const A2=await grab(p,box);
      await p.screenshot({path:`${OUT}/pipe-p2-preview.png`});
      for(let k=7;k>=0;k--)await p.mouse.move(L.DRAG.x+d.dx*k/8,L.DRAG.y+d.dy*k/8);await p.mouse.up();await frames(p,5);
      const B=await grab(p,box),rel=await p.evaluate(()=>({pv:JF.pipe.pv,l:JF.state.launches})),shown=diff(A,B),steady=diff(A,A2);
      ok(!!held&&held.pv>=3&&shown>=15&&steady<=8&&rel.pv===0&&rel.l===0,'aiming into a pipe: the preview goes through it (small white dots inside the tube) and carries on out of the exit (pixels past the exit appear while pulling, gone after cancelling)',
        JSON.stringify({pv:held&&held.pv,shown,steady,rel}));
      // 果凍在管子裡：每一幀（遊戲畫完之後）記下在不在管子裡、有沒有畫成「在管子裡」的樣子
      await p.evaluate(()=>{window.__pr=[];(function g(){__pr.push([JF.state.pipe,JF.pipe.ride]);if(__pr.length<1200&&(JF.state.launches===0||JF.state.mode==='fly'))requestAnimationFrame(g);})();});
      await mouseShot(p,...ROUTES.p2[0]);await waitRest(p);const S=await p.evaluate(()=>window.__pr),inside=S.filter(x=>x[0]>=0),drawn=inside.filter(x=>x[1]===1).length;
      ok(inside.length>=1&&drawn===inside.length&&p._errs.length===0,'riding inside a pipe: the jelly is drawn (small, with a pipe-coloured ring) in every frame it is inside',JSON.stringify({frames:S.length,inside:inside.length,drawn,errs:p._errs}));});

    // 26g 聲音、文字、提示圈
    await safe('26g sound, texts, hint',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB_OPEN}});await p.click('#bPlay');await toMapReady(p);
      await toRoom(p,1,'p2');const cnt=()=>p.evaluate(()=>{const c=(JFAUDIO.stats()||{counts:{}}).counts;return {wind:c.wind||0,launch:c.launch||0,stick:c.stick||0};});
      const k0=await cnt();await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.p2[0]);await waitRest(p);const k1=await cnt();
      ok(k1.launch===k0.launch+2&&k1.wind===k0.wind+1&&k1.stick===k0.stick+1,'pipe sounds: one fling through a pipe = launch (fling) + whoosh in (wind) + launch out + stick (no fans in this room)',JSON.stringify({k0,k1}));
      const W=names=>p.evaluate(names=>{const c=document.createElement('canvas').getContext('2d');c.font='900 26px ui-rounded,system-ui,sans-serif';return Math.round(Math.max(...names.map(s=>c.measureText(s).width)));},names);
      const en=await p.evaluate(()=>[0,1,2,3,4,5].map(i=>ISLANDS.pipe.name(i))),wEn=await W(en);
      await p.click('#bMap');await toMapReady(p);await toggleLang(p);await poll(p,()=>document.documentElement.lang==='zh-Hant');
      const zh=await p.evaluate(()=>[0,1,2,3,4,5].map(i=>ISLANDS.pipe.name(i))),wZh=await W(zh);const cjk=/[\u3000-\u9fff\uff00-\uffef]/;
      ok(en.join('|')==='Into the pipe|Fast in, fast out|Pipe and boing|Out into the wind|Secret pipe|Two pipes'&&zh.join('|')==='鑽進管子|快進快出|出管子彈彈|一出來就有風|祕密管道|兩根管子'&&en.every(x=>!cjk.test(x))&&zh.every(x=>cjk.test(x))&&wEn<=336&&wZh<=336,
        'pipe room names in en and zh-Hant (no CJK in English); the room title fits inside the walls (≤ 336 of 360 at the banner size)',JSON.stringify({en,zh,wEn,wZh}));
      await toggleLang(p);await poll(p,()=>document.documentElement.lang==='en');
      // 提示圈：同一間彈 5 次（第 1 間最多 4 下 → 用完按「重新開始」，第 5 下照算）
      await toRoom(p,0,'p1');const h0=await p.evaluate(()=>JF.hint);let n=0;
      for(let k=0;k<5;k++){if(k===4)await retry(p);await poll(p,()=>JF.state.mode==='stuck'&&!JF.out&&JF.flow==='play',null,10000);if(await p.evaluate(()=>JF.shoot(0,0.3)))n++;await waitRest(p);}
      const h1=await poll(p,()=>JF.hint,null,4000);await p.screenshot({path:`${OUT}/pipe-p1-hint.png`});
      ok(!h0&&n===5&&!!h1&&p._errs.length===0,'pipe room 1: the hint ring comes after 5 flings in the same room',JSON.stringify({h0,n,h1,errs:p._errs}));});

    // 27a 全新紀錄
    await safe('27a fresh save',async()=>{const p=await open(b,{width:412,height:915},'');await p.click('#bPlay');await toMapReady(p);
      const m=await p.evaluate(()=>({gate:JI.rule.rooms+JI.rule.after('pipe'),lk:JI.locked('pipe'),at7:JI.layout.ids[6]}));   // 0.11.0：糖管島不再是最後一座（第 8 座是鏡子島）→ 改看「第 7 座」
      await p.evaluate(()=>{JI.enter('pipe',0);JF.go(0,'pipe');});await frames(p,10);const refused=await p.evaluate(()=>({cur:JI.cur,flow:JI.flow,pipe:localStorage.getItem('jfgame.pipe')}));
      if(refused.cur){await p.evaluate(()=>document.getElementById('bMap').click());await toMapReady(p);}   // 沒擋住（壞掉時）：先回地圖，後面照樣量、照樣記 FAIL
      await hop(p,'pipe');const c=await cardInfo(p);await p.screenshot({path:`${OUT}/pipe-map-locked.png`});
      await p.click('#cGo');const back=await poll(p,()=>JI.flow==='map'&&JI.at!=='pipe'&&JI.at,null,4000);
      const q=await open(b,{width:412,height:915},'?lang=zh-Hant');await q.click('#bPlay');await toMapReady(q);await hop(q,'pipe');const cz=await cardInfo(q);
      ok(m.gate==='4drift'&&m.lk&&m.at7==='pipe'&&refused.cur===null&&refused.flow==='map'&&refused.pipe===null&&c.isl==='pipe'&&c.locked&&c.pill==='🔒'&&c.name==='Pipe Island'&&c.how===LOCKHOW('Drift Island',0)&&c.go==='Go to Fling Island'&&c.rn==='★ 0/180'&&back==='fling'
        &&cz.name==='糖管島'&&cz.how===LOCKHOWZ('漂漂島',0)&&cz.pill==='🔒'&&['糖管島','糖管'].includes(cz.pname)&&cz.go==='去彈彈島'&&p._errs.length===0&&q._errs.length===0,
        'fresh save: Pipe Island is the 7th island, locked behind Drift Island (pill, card, JI.enter and JF.go refused, nothing saved); the big button takes you to Fling Island (en / zh-Hant)',JSON.stringify({m,refused,c,back,cz}));});

    // 27b「門檻差一點 → 到了」：0.25.0 起開島改成「前一座過 4 間」，九座島一起在第 49 節測

    // 27c 0.9.x 的紀錄（mapN 6）
    await safe('27c 0.9.x saves',async()=>{const hub=HUB({mapN:6,opened:30,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},got:LOOKS_ALL,seen:LOOKS_ALL,hat:'crown'});
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':hub}});
      // v0（一打開地圖、鏡頭還沒動之前，糖管島不在畫面裡）在按「開始」的同一個點擊處理裡量：遊戲的 onclick（showMap → 鏡頭放到英雄那裡）先跑，這個 listener 接著跑，中間沒有任何一幀。
      //   2026-12-21 改：以前是 toMapReady 回來之後才另外量——負載下這中間已經過了好幾幀，鏡頭開始往糖管島移，讀到 true（0.11.0 整合第三輪 1/3 紅）。
      //   量到的：鏡頭在打開地圖的第一幀就開始往糖管島移（安靜時約 0.9 秒後糖管島整座進畫面；幀很長時每幀最多移一半，約 7 幀）。舊量法在 toMapReady 和下一次 evaluate 之間
      //   插 1.5 秒（模擬負載下 node 那一端被拖慢）2/2 讀到 true；這個量法同樣條件 2/2 是 false（flow:'map'、y:0）。鏡頭一開始就放在糖管島的弄壞版照樣 FAIL。
      //   記到的時候 flow 要已經是 map（證明量的是 showMap 之後）；沒記到＝當成在畫面裡 → FAIL（不讓量不到變成假綠）
      await p.evaluate(s=>{const f=new Function('id','return ('+s+')(id)');document.getElementById('bPlay').addEventListener('click',()=>{window.__v0={flow:JI.flow,pipe:f('pipe'),y:JI.cam.y};});},INVIEW.toString());
      await p.click('#bPlay');await toMapReady(p);const V0=await p.evaluate(()=>window.__v0||null),v0=!V0||V0.flow!=='map'||V0.pipe;
      const ce=await poll(p,()=>JI.cele&&{q:JI.celeQ.map(c=>c.id+':'+c.kind).join(),fresh:JI.fresh.join(),total:JI.total()},null,4000);
      const seen=await poll(p,([s])=>JI.cele&&JI.cele.id==='pipe'&&new Function('id','return ('+s+')(id)')('pipe')&&{y:JI.cam.y,max:JI.cam.max},[INVIEW.toString()],4000);
      const h1=await hubSave(p);const done=await poll(p,([s])=>!JI.cele&&new Function('id','return ('+s+')(id)')('fling'),[INVIEW.toString()],24000);   // 0.11.0：兩座新島 → 16 秒；0.12.0：三座 → 20 秒；0.13.0：四座 → 24 秒
      ok(!!ce&&ce.q==='pipe:open'&&ce.fresh==='pipe,mirror,film,buddy'&&ce.total===90&&!v0&&!!seen&&seen.y>0&&h1.mapN===10&&h1.unlocked.pipe===1&&h1.unlocked.drift===1&&h1.unlocked.mirror===1&&h1.unlocked.film===1&&h1.unlocked.buddy===1&&!!done&&p._errs.length===0,   // 0.11.0：★90 ≥ 60 → 鏡子島也是新的島；0.12.0：★90 ≥ 70 → 果凍膜島也是；0.13.0：★90 ≥ 80 → 手牽手島也是
        '0.9.x save (mapN 6, ★90): the first map celebrates only the new Pipe Island (and, since 0.11.0 / 0.12.0 / 0.13.0, Mirror, Jelly Film and Buddy Island; Drift Island is not celebrated again); the camera moves down to show it, then back to the hero',JSON.stringify({v0:V0,ce,seen,mapN:h1.mapN,unl:h1.unlocked}));
      await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await frames(p,30);
      const r2=await p.evaluate(()=>({cele:JI.cele,q:JI.celeQ.length,lk:JI.locked('pipe')}));
      ok(!r2.cele&&r2.q===0&&!r2.lk&&p._errs.length===0,'after reload: Pipe Island is open and not celebrated again',JSON.stringify(r2));
      const q=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL49,'jfgame.hub':HUB({mapN:6,cleared:{fling:1,wind:1},got:LOOKS49,seen:LOOKS49})}});
      await q.click('#bPlay');await toMapReady(q);await frames(q,20);const r4=await q.evaluate(()=>({total:JI.total(),lk:JI.locked('pipe'),cele:JI.cele,q:JI.celeQ.length}));const h4=await hubSave(q);
      ok(r4.total===49&&r4.lk&&!r4.cele&&r4.q===0&&h4.mapN===10&&!h4.unlocked.pipe&&!h4.unlocked.mirror&&!h4.unlocked.film&&!h4.unlocked.buddy&&q._errs.length===0,'0.9.x save (mapN 6) at ★49: Pipe Island stays locked, no celebration; the hub now remembers the 10-island map (0.13.0)',JSON.stringify({r4,mapN:h4.mapN}));});

    // 27d 跳過去、聲音、卡片、配色
    //   0.11.0：★90 ≥ 60 → 這份紀錄改成「看過 8 座島、鏡子島開著」，不然打開地圖會先慶祝鏡子島、鏡頭移走（那是第 30 節要測的）
    //   0.12.0：同理加果凍膜島、mapN 9（★90 ≥ 70）；0.13.0：同理加手牽手島、mapN 10（★90 ≥ 80）
    await safe('27d hop, music, card',async()=>{const hub=HUB({opened:30,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1},mapN:10,got:LOOKS_ALL,seen:LOOKS_ALL,hat:'crown'});
      const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':hub}});
      await p.click('#bPlay');await toMapReady(p);await frames(p,10);const t0=await p.evaluate(()=>JFAUDIO.theme);
      const sea=await p.evaluate(()=>{const cv=document.getElementById('cv');for(let y=JI.cam.top+40;y<JI.cam.bottom-20;y+=6)for(const x of [innerWidth/2,innerWidth/2-24,innerWidth/2+24])if(document.elementFromPoint(x,y)===cv)return {x,y};return null;});
      const max=await p.evaluate(()=>JI.cam.max);
      if(sea){await p.mouse.move(sea.x,sea.y);await p.mouse.down();for(let k=1;k<=10;k++)await p.mouse.move(sea.x,sea.y-k*(max+40)/10);await p.mouse.up();}
      const vis=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('pipe'),[INVIEW.toString()],3000);
      const cnt=()=>p.evaluate(()=>{const g=(GLAUDIO.stats()||{counts:{}}).counts,f=(JFAUDIO.stats()||{counts:{}}).counts;return {touch:g.touch||0,gStick:g.stick||0,stick:f.stick||0};});
      const a0=await cnt();await p.click('#iPipe');const landed=await poll(p,()=>JI.flow==='map'&&JI.at==='pipe',null,4000);await frames(p,3);const a1=await cnt();
      const mus=await poll(p,()=>{const s=JFAUDIO.stats();return s&&s.theme==='door'&&s.state==='running'&&s;},null,6000);const n0=mus&&mus.scheduled;
      // 不用固定等 1.5 秒：平行跑時計時器被拖慢，1.5 秒內可能一個音都還沒排（刻意弄壞測試時抓到的假紅字）→ 輪詢到排程數變多或 10 秒逾時
      const n1=(await poll(p,n0=>{const s=JFAUDIO.stats();return s&&s.scheduled>n0&&s.scheduled;},n0||0,10000))||await p.evaluate(()=>JFAUDIO.stats().scheduled),au=await p.evaluate(()=>JI.audio());
      ok(!!sea&&max>0&&!!vis&&!!landed&&a1.stick===a0.stick+1&&a1.touch===a0.touch&&a1.gStick===a0.gStick&&t0==='fling'&&!!mus&&mus.musicOn&&mus.switchLog.length>=1&&mus.switchLog[mus.switchLog.length-1].to==='door'&&n1>n0&&au.pipe.state==='running'&&au.loop.state!=='running'&&p._errs.length===0,
        'drag the map down to Pipe Island and tap it: the fling engine\'s landing sound (stick, not the loop engine\'s touch); the music switches to the Candy Door song (no new song in 0.10.0) and keeps scheduling notes; no errors',
        JSON.stringify({sea,max,vis:!!vis,a0,a1,t0,theme:mus&&mus.theme,sw:mus&&mus.switchLog.slice(-1),n0,n1,au:au.pipe,errs:p._errs}));
      const c=await cardInfo(p);await p.screenshot({path:`${OUT}/pipe-card.png`});
      const pal=await p.evaluate(()=>{const hex=s=>{s=s.trim();if(s[0]==='#'){const h=s.length===4?s.slice(1).split('').map(x=>x+x).join(''):s.slice(1);return [0,2,4].map(i=>parseInt(h.substr(i,2),16));}return s.match(/[\d.]+/g).slice(0,3).map(Number);};
        const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);});return 0.2126*r+0.7152*g+0.0722*b;},cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
        const out={},d=document.createElement('div');document.body.appendChild(d);
        for(const id of ['sea','fling','loop','wind','door','cookie','drift','pipe']){d.dataset.isl=id;const S=getComputedStyle(d),v=k=>hex(S.getPropertyValue(k));
          out[id]={sh1:S.getPropertyValue('--sh1').trim(),rgb:v('--sh1'),txt1:+cr(v('--txt'),v('--sh1')).toFixed(2),txt2:+cr(v('--txt'),v('--sh2')).toFixed(2),note:+cr(v('--note'),v('--sh2')).toFixed(2),ink:+cr(v('--ink'),v('--b1')).toFixed(2)};}
        d.remove();return {out,card:getComputedStyle(document.getElementById('card')).getPropertyValue('--sh1').trim()};});
      const D=pal.out.pipe,others=['fling','loop','wind','door','cookie','drift'].map(k=>pal.out[k]),minOf=k=>Math.min(...others.map(o=>o[k]));
      const palOK=pal.card===D.sh1&&D.sh1!==pal.out.sea.sh1&&others.every(o=>o.sh1!==D.sh1)&&D.rgb[1]>D.rgb[0]+40&&D.rgb[1]>D.rgb[2]+30&&['txt1','txt2','note','ink'].every(k=>D[k]>=minOf(k)&&D[k]>=4.5);
      ok(c.isl==='pipe'&&!c.locked&&c.name==='Pipe Island'&&c.how==='Fling into a pipe: you shoot out the other end just as fast'&&c.t==='N_____'&&c.go==='Play room 1'&&c.pill==='★ 0/18'&&c.rn==='★ 90/180'&&palOK&&p._errs.length===0,
        'Pipe Island card: name, how-to, 6 room tiles (room 1 next), its own green colours on the card; text contrast ≥4.5 and at least as good as the lowest of the other six islands',
        JSON.stringify({c,card:pal.card,pipe:D,min:Object.fromEntries(['txt1','txt2','note','ink'].map(k=>[k,minOf(k)])),sea:pal.out.sea.sh1}));
      await p.click('#cGo');await poll(p,()=>JI.cur==='pipe'&&JF.key==='p1'&&JF.flow==='play');await p.waitForTimeout(800);const inRoom=await p.evaluate(()=>{const s=JFAUDIO.stats();return {theme:s.theme,state:s.state,isl:document.body.dataset.isl};});
      ok(inRoom.theme==='door'&&inRoom.state==='running'&&inRoom.isl==='pipe'&&p._errs.length===0,'inside a pipe room the Candy Door song keeps playing',JSON.stringify({inRoom,errs:p._errs}));});

    // 27e 地圖上的裝飾（讀畫素）：每座島的島面（橢圓）裡，「管子綠」跟「淡綠島面」各佔多少
    await safe('27e map decoration',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':JSON.stringify({...JSON.parse(HUB_OPEN),mapN:7})}});await p.click('#bPlay');await toMapReady(p);await frames(p,5);
      const R={};
      for(const id of ISLES){await p.evaluate(id=>JI.camTo(id),id);await frames(p,3);
        R[id]=await p.evaluate(id=>{const cv=document.getElementById('cv'),k=cv.width/innerWidth,P=JI.layout.pos[id],IR=JI.layout.IR;
          const x0=Math.round((P.x-IR*0.75)*k),y0=Math.round((P.y-IR*0.6)*k),W=Math.round(IR*1.5*k),Hh=Math.round(IR*0.95*k),d=cv.getContext('2d').getImageData(x0,y0,W,Hh).data;let tube=0,pale=0,n=0;
          for(let j=0;j<Hh;j++)for(let i=0;i<W;i++){const dx=(i/k-IR*0.75)/(IR*0.75),dy=(j/k-IR*0.5)/(IR*0.5);if(dx*dx+dy*dy>1)continue;n++;const o=(j*W+i)*4,r=d[o],g=d[o+1],bb=d[o+2];
            if(g>=180&&g-r>=55&&g-bb>=85&&r<=170)tube++;if(g>=225&&r>=190&&bb>=170&&g-r>=15&&g-bb>=30)pale++;}
          return {tube:+(tube/n*100).toFixed(1),pale:+(pale/n*100).toFixed(1)};},id);}
      await p.evaluate(()=>JI.camTo('pipe'));await frames(p,3);await p.screenshot({path:`${OUT}/pipe-map-deco.png`});
      const others=ISLES.filter(k=>k!=='pipe');
      ok(R.pipe.tube>=6&&R.pipe.pale>=50&&others.every(k=>R[k].tube<=3&&R[k].pale<=5)&&p._errs.length===0,'Pipe Island has its own look on the map: a green candy tube on a pale green top; none of the other nine islands has either (0.11.0: Mirror Island included; 0.12.0: Jelly Film Island too; 0.13.0: Buddy Island too)',JSON.stringify(R));});

    // 27f 極端螢幕
    await safe('27f extreme screens',async()=>{const rows=[],bad=[];
      for(const [nm,w,h] of [['w280',280,653],['tablet',820,1180],['landscape',915,412]]){
        const p=await open(b,{width:w,height:h},'',{seed:{'jfgame.hub':JSON.stringify({...JSON.parse(HUB_OPEN),mapN:7})}});await p.click('#bPlay');await toMapReady(p);
        await p.evaluate(()=>JI.camTo('pipe'));await frames(p,4);
        const r=await p.evaluate(([s])=>{const f=new Function('id','return ('+s+')(id)'),R=e=>{const q=e.getBoundingClientRect();return {left:q.left,top:q.top,right:q.right,bottom:q.bottom};};
          const pill=R(document.querySelector('#iPipe .pill')),card=R(document.getElementById('card')),pills=[...document.querySelectorAll('.isl-btn:not(#iPipe) .pill')].map(R).filter(q=>q.bottom>0&&q.top<innerHeight);
          const ov=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
          return {inV:f('pipe'),pillIn:pill.left>=-0.5&&pill.top>=-0.5&&pill.right<=innerWidth+0.5&&pill.bottom<=innerHeight+0.5,pillCard:ov(pill,card),pillPill:pills.some(q=>ov(q,pill)),IR:JI.layout.IR};},[INVIEW.toString()]);
        const hopped=await hop(p,'pipe')&&await poll(p,()=>JI.at==='pipe'&&JI.flow==='map',null,4000);
        const nm2=await p.evaluate(()=>{const e=document.getElementById('cName');return {t:e.textContent,fit:e.scrollWidth<=e.clientWidth+1};});
        rows.push(`${nm}: IR ${r.IR} in view ${r.inV} pill ${r.pillIn?'in':'OUT'}${r.pillCard?' UNDER CARD':''}${r.pillPill?' OVERLAPS':''} hop ${!!hopped} name "${nm2.t}" ${nm2.fit?'fits':'CLIPPED'}`);
        if(!r.inV||!r.pillIn||r.pillCard||r.pillPill||!hopped||nm2.t!=='Pipe Island'||!nm2.fit||p._errs.length)bad.push(nm);
        await p.screenshot({path:`${OUT}/pipe-map-${nm}.png`});await p.context().close();}
      ok(bad.length===0,'extreme screens (280 wide, tablet, landscape): scrolled to Pipe Island it is whole on screen (not under the card), its pill is on screen and overlaps no other pill; tapping it lands there and the card name fits',JSON.stringify({rows,bad}));});
  }

  // 28) 彈系島的預先算音不擋畫面（jelly 0.9.3，跟 24h 圈圈型引擎 0.9.1 同一套修法）。量到的（節流 4 倍、0.9.2）：英雄在彈彈島、第一次從地圖進風車島，
  //     前 1.5 秒 43~48 fps、前 3 秒 6~10 個長任務——每個都是預先算一個陶笛的音（節流 4 倍 50~75 ms）；第一次進餅乾島，換歌那一下當場算前奏第一格的
  //     三個電鋼琴音＋低音（67~120 ms）。根因跟 0.9.1 一樣：預先算音只在「兩個音之間」看時間；而且新歌的音要等真的換過去才排，第一格一定來不及。
  //     (26、27 留給第 7 座島)
  //     a. 每首彈系島的歌逐音不變：離線算圖，記下每一個被排程的聲音（開始時間、音色「全部取樣的位元」雜湊、播放速度、音量），雜湊跟 0.9.2 一樣
  //        （彈彈／風車／糖果門／餅乾各 20 秒含閒置、三顆星、地圖；音效全部 13 種＋喀滋 14 秒）。效能修正只改「什麼時候算」，不改「算出什麼」
  //     b. 節流 4 倍依序第一次進風車島、糖果門島、餅乾島（彈彈島那一批已經算完）：每一片算的取樣數 ≤ 16384＋1024（引擎自己數的，確定性）、
  //        那首歌的音全部在背景分很多片算完、引擎量的每一片和「要用了還沒算好、只好當場算」都 ≤ 50 ms；fps 不當門檻（機率性），longtask 只記錄
  //        2026-12-21 改（跟第 24h 同一套，見那裡的說明；製作人 0.11.0 整合第三輪 6 支同時跑、負載平均 26 最高 63：3/3 紅，maxMs 50.6～123、demandMs 最高 334，
  //          fling-audio.js.part 從 0.10.1 起沒改過）：「≤ 50 ms」改成看 tracing——每一片牆鐘或 CPU ≤ 50 ms；當場算的那個工作牆鐘或 CPU ≤ 50 ms，
  //          或合成沒變慢（三首歌裡最快的一片算滿 16384 個取樣）而且「只當場算一個音」「被搶走一半以上」「整台機器 CPU 滿了」三者之一。另加每次當場算 ≤ 131072 個取樣（彈系最長的音 2.2 秒）。maxMs／demandMs 照樣印在 JSON
  //     c. 一要求換島就開始算新歌的音（確定性：JF.go 回來的那一刻，還沒換歌，佇列裡就已經有那首歌的音）
  //     0.11.2：音樂要用、還沒算好的音改由急件工作（MessageChannel）分片算，快來不及才在那裡當場算完——PRE_MARK 也包住急件工作，所以那種當場算一樣受 b 的檢查；
  //       急件的紀錄（urg／defer／forced／uMaxN…）只印在 JSON，門檻在第 34 節
  {
    const FP092={fling:'138:3e236ad5',wind:'92:d8225a',door:'128:1702ccb1',cookie:'151:aff6a125',sfx:'51:5f507812'};   // 0.9.2 算出來的（排了幾個音:雜湊）
    const p=await open(b,{width:412,height:915},'?dev=1',{unlock:true});
    const fp=await p.evaluate(async()=>{if(!window.JFAUDIO||!JFAUDIO._themes)return null;
      const fnv=(h,x)=>{h^=x;return Math.imul(h,16777619)>>>0;};
      const H=new WeakMap(),hb=b=>{let h=H.get(b);if(h===undefined){h=0x811c9dc5>>>0;const u=new Uint32Array(b.getChannelData(0).buffer);for(let i=0;i<u.length;i++)h=fnv(h,u[i]);h=b.length+':'+h.toString(16);H.set(b,h);}return h;};
      const oc=AudioNode.prototype.connect,os=AudioBufferSourceNode.prototype.start;let L=null;
      AudioNode.prototype.connect=function(d,...a){if(!this.__to)this.__to=d;return oc.call(this,d,...a);};
      AudioBufferSourceNode.prototype.start=function(w,...a){if(L){const v=this.__to;L.push(w.toFixed(9)+'|'+hb(this.buffer)+'|'+this.playbackRate.value+'|'+(v&&v.gain?v.gain.value.toFixed(6):''));}return os.call(this,w,...a);};
      const SFX=[{t:0.6,name:'launch',o:{p:0.3}},{t:1.0,name:'stick',o:{spd:300}},{t:1.4,name:'stick',o:{spd:850}},{t:1.8,name:'bounce'},{t:2.2,name:'glass',o:{spd:500}},
        {t:2.6,name:'star',o:{n:1}},{t:3.0,name:'star',o:{n:3}},{t:4.0,name:'jar',o:{stars:3}},{t:7.5,name:'pop'},{t:8.0,name:'blocked'},{t:8.5,name:'wind'},{t:9.0,name:'button'},
        {t:9.6,name:'out'},{t:10.2,name:'ui'},{t:11,name:'crumb'},{t:11.5,name:'crumb'},{t:12,name:'crumb'},{t:12.5,name:'crumb'}];
      const SG=[{until:6},{until:10,idle:true},{until:15,reed:true},{until:20,calm:true}],out={};
      for(const [k,sec,opt] of [['fling',20,{segs:SG}],['wind',20,{theme:'wind',segs:SG}],['door',20,{theme:'door',segs:SG}],['cookie',20,{theme:'cookie',segs:SG,sfx:[1,3.2,7.7,13.1].map(t=>({t,name:'crumb'}))}],['sfx',14,{music:false,sfx:SFX}]]){
        L=[];await JFAUDIO.render(sec,opt);let h=0x811c9dc5>>>0;for(const s of L)for(let i=0;i<s.length;i++)h=fnv(h,s.charCodeAt(i));out[k]=L.length+':'+h.toString(16);L=null;}
      AudioNode.prototype.connect=oc;AudioBufferSourceNode.prototype.start=os;return out;}).catch(e=>({err:String(e)}));
    ok(!!fp&&Object.keys(FP092).every(k=>fp[k]===FP092[k]),'every fling-type island song and every sound effect is note-for-note and bit-for-bit the same as 0.9.2 (the speed-up only changes when sounds are computed)',JSON.stringify({now:fp,was:FP092}));
    ok(p._errs.length===0,'no errors while fingerprinting the fling-type songs',JSON.stringify(p._errs));
    await p.context().close();
    const LTOBS=`window.__LT=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__LT.push([e.startTime,e.duration]);}).observe({type:'longtask',buffered:true});}catch(e){}`;
    const q=await open(b,{width:412,height:915},'?dev=1',{unlock:true,init:LTOBS});
    await PRE_MARK(q,'JFAUDIO',['sfx','stretch']);   // 彈系引擎當場算只會從 25 ms 排程計時器、sfx、stretch 進來（計時器在按「開始」時建，所以先裝）
    await q.click('#bPlay');await toMapReady(q);
    // 沒有 stats().warm／warmReset（例如換回 0.9.2）＝直接記 FAIL、往下跑，不讓整支測試中斷（沉默失敗等於沒有測試）
    const hasWarm=await poll(q,()=>{const s=JFAUDIO.stats();return s&&(s.warm&&typeof JFAUDIO.warmReset==='function'?'yes':'no');},null,10000);
    const R={},Q={};let w0=null,tr=null,c0=null,c1=null;
    if(hasWarm==='yes'){
      w0=await poll(q,()=>{const s=JFAUDIO.stats();return s&&s.warm&&s.warm.left===0&&s.warm;},null,90000);   // 彈彈島＋音效那一批先算完（不節流）
      const cdp=await q.context().newCDPSession(q);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});const te=await PRE_TRACE_ON(b,q);c0=PRE_CPU();
      for(const id of ['wind','door','cookie']){
        const at=await q.evaluate(id=>{JFAUDIO.warmReset();PRE_ON();JF.go(0,id);const s=JFAUDIO.stats();return {T:performance.now(),theme:s.theme,pending:s.pending,queued:s.warm.left};},id);
        Q[id]={theme:at.theme,pending:at.pending,queued:at.queued};
        const w=await poll(q,id=>{const s=JFAUDIO.stats();if(!(JI.cur===id&&JF.flow==='play'&&s.theme===id&&s.warm.left===0))return null;PRE_OFF();return {...s.warm,cached:s.cached,late:s.late,skipped:s.skipped};},id,180000);   // 等多久不是門檻（同第 24h）
        const lt=await q.evaluate(T=>window.__LT.filter(x=>x[0]>=T).map(x=>[Math.round(x[0]-T),Math.round(x[1])]),at.T);
        R[id]=w&&{slices:w.slices,maxN:w.maxN,maxMs:+w.maxMs.toFixed(1),demand:w.demand,demandN:w.demandN,demandMs:+w.demandMs.toFixed(1),left:w.left,cached:w.cached,longtasks:lt,
          urgent:w.urg===undefined?null:{urg:w.urg,defer:w.defer,forced:w.forced,uSlices:w.uSlices,uMaxN:w.uMaxN,lateN:w.lateN}};
        await q.evaluate(()=>JI.toMap());await poll(q,()=>JI.flow==='map');}
      c1=PRE_CPU();tr=await PRE_TRACE_OFF(b,te);
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});}
    const W=['wind','door','cookie'],J=PRE_JUDGE(PRE_TRACE(tr,'JFAUDIO'),W.map(id=>R[id]),PRE_BUSY(c0,c1));tr=null;
    ok(!!w0&&W.every(id=>R[id]&&R[id].maxN>0&&R[id].maxN<=16384+1024&&R[id].demandN<=131072&&R[id].slices>=30&&R[id].left===0)&&J.ok,
      'pre-rendering the windmill, candy-door and cookie songs never blocks the page: at most 16384+1024 samples per slice, all done in the background in many slices, every slice and on-demand render ≤ 50 ms unless the trace shows the main thread was taken away (CPU throttled 4×)',
      JSON.stringify({hasWarm,flingWarm:w0&&{slices:w0.slices,maxN:w0.maxN},...R,trace:J.info}));
    ok(W.every(id=>Q[id]&&Q[id].theme!==id&&Q[id].pending===id&&Q[id].queued>0),
      'the new song starts pre-rendering the moment the island is asked for (before the song actually switches on the next beat)',JSON.stringify(Q));
    ok(q._errs.length===0,'no errors while pre-rendering fling-type songs under CPU throttling',JSON.stringify(q._errs));
    await q.context().close();
  }

  // 29) 第 8 座島：鏡子島（0.11.0，圈圈型；新東西「糖玻璃鏡子」：你畫的圈會照出一個「雙胞胎圈」，不花墨水。兩個圈都算——
  //     圈到的軟糖算聯集（同一隻只算一次）；雙胞胎圈碰到尖刺、剪剪蟲一樣會斷；剪剪蟲在任何一個圈裡＝圈到剪剪蟲）。
  //     房間完全靜止（still：軟糖、剪剪蟲都不動），沒有任何要等、要抓的時機。用 ?dev=1&isle=mirror&room=N 或 GL.go(i,'mirror') 進去
  //     a. 開發用入口 ?dev=1&isle=mirror&room=4（不看 ★60 門檻）；沒有 dev 就停在標題
  //     b. 從地圖的卡片開始，六間依序用真的滑鼠畫圈（解答圈 SOL：用 GLCORE 搜尋出來的，每一圈的自己＋雙胞胎都離軟糖 ≥8、離刺 ≥r+9、離剪剪蟲 ≥CUT_R+11），
  //        N 圈內三星；預覽亮起來的＝放手抓到的＝解答說會抓到的（逐顆比對，包含只被雙胞胎圈圈到的那幾隻）；
  //        「完成」回地圖、英雄在鏡子島、全破慶祝＋旗子；紀錄只寫在 jfgame.mirror（jfgame.loop／jfgame.drift 沒有寫）
  //     c. 存檔、暫停各自獨立：jfgame.mirror 跟圈圈島同一個格式；玩鏡子島時 jfgame.loop／jfgame.drift 一個位元組都不變；鏡子島和漂漂島各自暫停、各自接著玩
  //     d. 確定性：每一間在頁面裡、node 裡各跑 10 秒（600 步），軟糖、剪剪蟲跟開始時逐位元相同（一動都不動）；解答圈在 node 的 GLCORE 裡也是 N 圈內抓完；
  //        真的頁面放著 60 幀，軟糖的位置還是房間資料寫的位置；畫線時 GL.hold、時間不走
  //     e. 鏡子的幾何（node 的 GLCORE，每次一樣）：直的／橫的／兩面鏡子各照出 1／1／3 條；只有雙胞胎線碰到刺 → 斷（tw:1）；
  //        只有雙胞胎圈圈到的軟糖照樣抓到（拿掉鏡子就抓不到）；剪剪蟲只在雙胞胎圈裡 → cutIn；只有雙胞胎線碰到剪剪蟲 → 斷（tw:1）
  //     f. 設計規則（tools/loop_bot.js，ISLE=mirror、每種打法 1000 回、固定種子）：N＝三種打法裡最差的那種 N 圈內抓完 ≥10%（教學房 mi1、mi2 ≥25%）的最小 N；
  //        會看鏡子的 bot（patient）在 N 圈內 ≥90%；stars[1]＝N＋2
  //     g. 看得到（讀畫素）：地板是淡粉紅（跟圈圈島的薄荷綠分得開）、鏡子是一條偏藍的亮玻璃帶（mi6 直的橫的各一條）；畫線時雙胞胎線是粉紅色、畫在鏡子另一邊（GL.mirror.twins）；
  //        雙胞胎的筆尖靠近刺時那顆刺發亮、自己這邊畫出鏡中的影子（GL.mirror.spikeGlow／ghost＋畫面真的變了）
  //     h. 文字：六間的名字 en／zh-Hant（英文沒有中日韓字、房間名放得下）；第 1 間的提示（示範圈＋雙胞胎圈）有出現、放得下
  // 30) 鏡子島放上地圖（0.11.0）：第 8 座島、門檻 ★60
  //     a. 全新紀錄：第 8 座（0.12.0 起不是最後一座）、名牌「🔒」、卡片「在糖管島過 4 間」、JI.enter／GL.go 都進不去、jfgame.mirror 沒有寫；大按鈕帶你去彈彈島（英／中）；★ 0/144
  //     b. 差一間 → 開島：0.25.0 起九座島一起在第 49 節測
  //     c. 0.10.x 的紀錄（mapN 7）：★90 → 第一次打開地圖只慶祝鏡子島（漂漂島、糖管島不再慶祝）、鏡頭移過去再回來；重新整理不再慶祝；★59 → 照鎖、不慶祝，記下 mapN 8
  //     d. 用滑鼠拖地圖捲過去：先跳到漂漂島（放漂漂島的歌），再跳到鏡子島——落地音效走圈圈引擎（touch，不是彈系的 stick）、音樂換回圈圈島的歌（0.11.0 不加新歌，見 history.md）、
  //        聲音真的有在排程；卡片名字／說明／房間磚、玫瑰色配色（字的對比照 0.9.0 的量法：不輸其他七座島裡最低的、而且 ≥4.5）；進第 1 間音樂照樣是圈圈島的歌
  //     e. 地圖上的裝飾（讀畫素）：只有鏡子島有粉紅鏡框＋淡藍鏡面＋銀白帶粉紫的島面
  //     f. 極端螢幕（280 寬、平板、橫向）：捲到鏡子島時島整顆在畫面裡（不被卡片蓋住）、名牌在畫面裡、不跟別的名牌重疊；點得到、卡片名字不被切掉
  {
    // 每一小節包在 safe() 裡：丟例外 → 記成 FAIL、收掉還開著的分頁，接著跑下一小節（第 25、27 節同一招；故意弄壞時不會整支當掉）
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const LIMM={mi1:2,mi2:2,mi3:2,mi4:3,mi5:3,mi6:3};   // history.md 的表
    // 解答圈 [x,y,R]（房間座標）：用 GLCORE 的 extend／cutterHits／evaluate 搜出來的最少圈數（畫法跟 mouseCircle 一樣：36 步、轉 0.97 圈、從 0° 開始）。
    //   mi4、mi6 會看鏡子的人 2 圈就夠（上限 3 是三種 bot 裡最差的那種定的）；每一圈下面的註解＝這一圈抓到的軟糖（含雙胞胎圈抓到的）
    const SOL={mi1:[[75,142,62.6],[89,346,62.6]],               // 0～5（左上＋鏡中的右上）、6～11（左下＋右下）
      mi2:[[89,104,62.6],[242,226,62.6]],                       // 0～5（上面一群＋鏡中的下面一群）、6～8（站在鏡子上的那群）
      mi3:[[107,162,62.6],[85,358,62.6]],                       // 圈稍微往鏡子靠：雙胞胎圈離右上的刺夠遠
      mi4:[[99,144,62.6],[94,354,62.6]],
      mi5:[[289,250,58.51],[240,180,58.51],[240,340,58.51]],    // 第 2、3 圈：自己圈到鏡子右邊那隻、雙胞胎圈到左邊那隻（剪剪蟲夾在中間、兩個圈都沒碰到）
      mi6:[[93,102,63.96],[180,240,63.96]]};                    // 一圈 4 個角落 12 隻；正中間那 3 隻用一個跨過兩面鏡子的圈
    const KEYS=['mi1','mi2','mi3','mi4','mi5','mi6'];
    const LPS=a=>JSON.stringify({v:1,plays:9,sec:600,rooms:a.map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:b?2:0,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:9,pen:0}});
    const FLS=o=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const FL72=FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]));
    const FL59=FLS({...all3([...SETS.fling,...SETS.wind,...SETS.door,'c1']),c2:2});   // 18×3＋3＋2＝★59；餅乾島第 2 間（c2）補成三星＝★60
    const LOOKS_ALL={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1},LOOKS59={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1};
    const HUBM=o=>JSON.stringify({v:1,at:'fling',opened:9,pick:['fling'],hops:12,cleared:{},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1},seen:{},got:{},hat:'',mapN:10,...o});   // 0.13.0：mapN 9 → 10（★90 的 30d 用 mapN 9 會先慶祝手牽手島）；0.12.0：mapN 8 → 9（★90 的 30d 用 mapN 8 會先慶祝果凍膜島、鏡頭移走）
    const OPEN8=o=>JSON.stringify({...JSON.parse(HUB_OPEN),mapN:8,...o});
    const cardInfo=p=>p.evaluate(()=>({name:document.getElementById('cName').textContent,how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,isl:document.getElementById('card').dataset.isl,
      locked:document.getElementById('card').classList.contains('locked'),t:[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''),
      pill:document.querySelector('#iMirror .pill i').textContent,pname:document.querySelector('#iMirror .pill b').textContent,rn:document.getElementById('rN').textContent}));
    const hubSave=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('jfgame.hub')));
    const inV=(p,id)=>p.evaluate(([id,s])=>new Function('id','return ('+s+')(id)')(id),[id,INVIEW.toString()]);
    const toRoomM=(p,i)=>p.evaluate(i=>GL.go(i,'mirror'),i).then(()=>poll(p,i=>JI.cur==='mirror'&&GL.room===i&&GL.flow==='play',i));
    // 房間座標 (x,y) 附近 n×n 個房間單位的平均顏色（第 23 節同一支）
    const patch=(p,x,y,n)=>p.evaluate(([x,y,n])=>{const c=document.getElementById('cv'),k=c.width/innerWidth,a=GL.toScreen(x-n/2,y-n/2),z=GL.toScreen(x+n/2,y+n/2),w=Math.max(1,Math.round((z.x-a.x)*k)),h=Math.max(1,Math.round((z.y-a.y)*k)),d=c.getContext('2d').getImageData(Math.round(a.x*k),Math.round(a.y*k),w,h).data;let r=0,g=0,bb=0;for(let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];bb+=d[i+2];}const m=d.length/4;return [r/m|0,g/m|0,bb/m|0];},[x,y,n||4]);
    // 真的滑鼠：從 (x0,y0) 開始、照著房間座標的點一個一個移過去、不放開（量「畫線時」的東西）
    const press=async(p,pts)=>{const S=[];for(const [x,y] of pts)S.push(await p.evaluate(([x,y])=>GL.toScreen(x,y),[x,y]));
      await p.mouse.move(S[0].x,S[0].y);await p.mouse.down();for(const s of S.slice(1)){await p.mouse.move(s.x,s.y);await p.waitForTimeout(8);}};
    const pal=p=>p.evaluate(()=>{const hex=s=>{s=s.trim();if(s[0]==='#'){const h=s.length===4?s.slice(1).split('').map(x=>x+x).join(''):s.slice(1);return [0,2,4].map(i=>parseInt(h.substr(i,2),16));}return s.match(/[\d.]+/g).slice(0,3).map(Number);};
      const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);});return 0.2126*r+0.7152*g+0.0722*b;},cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
      const out={},d=document.createElement('div');document.body.appendChild(d);
      for(const id of ['sea','fling','loop','wind','door','cookie','drift','pipe','mirror']){d.dataset.isl=id;const S=getComputedStyle(d),v=k=>hex(S.getPropertyValue(k));
        out[id]={sh1:S.getPropertyValue('--sh1').trim(),rgb:v('--sh1'),txt1:+cr(v('--txt'),v('--sh1')).toFixed(2),txt2:+cr(v('--txt'),v('--sh2')).toFixed(2),note:+cr(v('--note'),v('--sh2')).toFixed(2),ink:+cr(v('--ink'),v('--b1')).toFixed(2)};}
      d.remove();return {out,card:getComputedStyle(document.getElementById('card')).getPropertyValue('--sh1').trim()};});
    const vmC=()=>{const vm=require('vm'),cx={};vm.createContext(cx);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','loop-core.js.part'),'utf8'),cx);return cx.GLCORE;};
    const GLCORE_AT=Object.fromEntries(vmC().ROOMS.filter(r=>KEYS.includes(r.key)).map(r=>[r.key,r.at]));   // 房間資料寫的軟糖位置（靜止＝一直在這裡）
    // 一個解答圈在核心裡畫出來（跟 mouseCircle 同一組點）→ 抓到哪些
    const coreLoop=(C,def,st,[x,y,R])=>{const L=C.newLine(def);for(let i=0;i<=36;i++){const a=i/36*Math.PI*2*0.97;C.extend(L,def,x+Math.cos(a)*R,y+Math.sin(a)*R);if(L.broken||C.cutterHits(L,st))return {broken:L.broken||'cut'};}
      const ev=C.evaluate(L,st);if(ev.ok)C.capture(st,ev.caught);return ev;};

    // 29a 開發用入口
    await safe('29a dev entry',async()=>{const p=await open(b,{width:412,height:915},'?dev=1&isle=mirror&room=4');
      const r=await poll(p,()=>JI.cur==='mirror'&&GL.flow==='play'&&GL.key==='mi4'&&{flow:JI.flow,isl:document.body.dataset.isl,title:!document.getElementById('ovStart').classList.contains('hide'),hud:document.getElementById('hRoom').textContent,locked:JI.locked('mirror'),still:!!GL.def.still,mir:GL.def.mirror});
      const q=await open(b,{width:412,height:915},'?isle=mirror&room=4');await q.waitForTimeout(300);const r2=await q.evaluate(()=>({flow:JI.flow,cur:JI.cur}));
      ok(!!r&&r.isl==='mirror'&&!r.title&&r.hud==='Room 4/6'&&r.locked&&r.still&&r.mir&&r.mir.x===180&&r2.flow==='title'&&!r2.cur&&p._errs.length===0&&q._errs.length===0,
        'mirror island dev entry: ?dev=1&isle=mirror&room=4 opens room 4 although the island is still locked (★0 < 60); without dev the title stays',JSON.stringify({r,r2,errs:[p._errs,q._errs]}));});

    // 29b 六間三星（真的滑鼠）
    await safe('29b six rooms, real mouse',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':OPEN8({at:'mirror'})}});
      await p.click('#bPlay');await toMapReady(p);const c0=await cardInfo(p);await p.click('#cGo');const rooms=[];
      for(let i=0;i<6;i++){const key=KEYS[i];
        await poll(p,([i,key])=>JI.cur==='mirror'&&GL.room===i&&GL.key===key&&GL.flow==='play'&&GL.loops===0,[i,key]);
        const g0=await p.evaluate(()=>JSON.stringify(GL.state.g.map(a=>[a.x,a.y])));
        // 解答說每一圈會抓到誰：在頁面的 GLCORE 裡、同一間的新狀態上先算一次（不碰真的狀態）
        const want=await p.evaluate(([S,src])=>{const f=eval('('+src+')'),C=GLCORE,d=GL.def,st=C.newState(d);return S.map(c=>{const ev=f(C,d,st,c);return ev.ok?ev.caught.slice().sort((a,b)=>a-b).join():'x';});},[SOL[key],coreLoop.toString()]);
        const got=[];let exact=0;
        for(let j=0;j<SOL[key].length;j++){const [x,y,R]=SOL[key][j];const pv=await mouseCircle(p,x,y,R);await poll(p,()=>!GL.drawing);const last=await p.evaluate(()=>GL.lastLoop);
          const pc=pv&&pv.ok?[...pv.caught].sort((a,b)=>a-b).join():'-';got.push([want[j],pc,last&&last.caught]);if(pv&&pv.ok&&pc===want[j]&&last.caught===want[j].split(',').length)exact++;}
        const won=await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
        const s=await p.evaluate(()=>({limit:GL.limit,loops:GL.loops,stars:document.querySelectorAll('#sStars i.on').length,hud:document.getElementById('hRoom').textContent,next:document.getElementById('bNext').textContent,isl:document.body.dataset.isl,g:JSON.stringify(GL.state.g.map(a=>[a.x,a.y]))}));
        const atOK=g0===JSON.stringify(GLCORE_AT[key])&&s.g===g0;
        rooms.push({key,won:!!won,exact,n:SOL[key].length,limit:s.limit,loops:s.loops,stars:s.stars,hud:s.hud,next:s.next,isl:s.isl,still:atOK,got});
        if(i===4)await p.screenshot({path:`${OUT}/mirror-won-mi5.png`});
        await p.click('#bNext');}
      const back=await poll(p,()=>JI.flow==='map');
      const r=await p.evaluate(()=>({at:JI.at,card:document.getElementById('card').dataset.isl,q:JI.celeQ.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')).join(),cleared:JI.stats().cleared.mirror,
        best:GL.stats('mirror').rooms.map(R=>R.best).join(''),loop:localStorage.getItem('jfgame.loop'),drift:localStorage.getItem('jfgame.drift'),mirror:!!localStorage.getItem('jfgame.mirror'),stars:JI.stars('mirror')}));
      ok(c0.isl==='mirror'&&c0.go==='Play room 1'&&c0.t==='N_____'&&rooms.length===6&&rooms.every((x,i)=>x.won&&x.exact===x.n&&x.limit===LIMM[x.key]&&x.loops<=x.limit&&x.stars===3&&x.hud===`Room ${i+1}/6`&&x.isl==='mirror'&&x.still&&x.next===(i<5?'Next':'Finish')),
        'mirror island: all 6 rooms from the card with a real mouse, 3 stars within N; preview = caught = what the solution says (twin-only catches included); the gummies never move',JSON.stringify(rooms));
      await p.waitForTimeout(400);await p.screenshot({path:`${OUT}/mirror-cleared-map.png`});
      ok(!!back&&r.at==='mirror'&&r.card==='mirror'&&r.q==='mirror:clear'&&r.cleared===1&&r.best==='333333'&&r.stars===18&&r.loop===null&&r.drift===null&&r.mirror&&p._errs.length===0,
        'mirror island: Finish goes back to the map with the hero on Mirror Island, cleared celebration + flag; 6 × 3 stars saved under jfgame.mirror only',JSON.stringify({...r,errs:p._errs}));});

    // 29c 存檔、暫停各自獨立
    await safe('29c separate saves',async()=>{const LOOP0=LPS([3,3,0,0,0,0]),DRIFT0=LPS([3,0,0,0,0,0]);
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.loop':LOOP0,'jfgame.drift':DRIFT0,'jfgame.hub':OPEN8()}});await p.click('#bPlay');await toMapReady(p);
      // 鏡子島第 2 間：圈一圈（解答的第 1 圈）→ 回地圖（暫停）。先凍住（第 23 節同一招）：量完狀態到按下「地圖」之間不會多跑幾幀，前後才比得出「一模一樣」
      await p.evaluate(()=>GL.freeze(true));await toRoomM(p,1);await mouseCircle(p,...SOL.mi2[0]);await poll(p,()=>!GL.drawing);
      const M0=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t,key:GL.key}));
      await p.click('#bMap');await toMapReady(p);
      const mid=await p.evaluate(()=>({loop:localStorage.getItem('jfgame.loop'),drift:localStorage.getItem('jfgame.drift'),mirror:JSON.parse(localStorage.getItem('jfgame.mirror')),keys:Object.keys(localStorage).filter(k=>k.startsWith('jfgame.')).sort().join()}));
      // 漂漂島第 3 間：只讓水流跑一陣子 → 回地圖（暫停）
      await p.evaluate(()=>{GL.freeze(true);GL.go(2,'drift');});await poll(p,()=>JI.cur==='drift'&&GL.room===2&&GL.flow==='play');await p.evaluate(()=>GL.advance(2.5));
      const D0=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t,key:GL.key}));
      await p.click('#bMap');await toMapReady(p);
      const fl=await p.evaluate(()=>({mirror:[ISLANDS.mirror.flow,ISLANDS.mirror.room],drift:[ISLANDS.drift.flow,ISLANDS.drift.room]}));
      await hop(p,'mirror');const goM=await p.textContent('#cGo');await p.click('#cGo');await poll(p,()=>JI.cur==='mirror'&&GL.flow==='play');
      const M1=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t,key:GL.key}));
      await p.click('#bMap');await toMapReady(p);await p.evaluate(()=>JI.enter('drift','resume'));await poll(p,()=>JI.cur==='drift'&&GL.flow==='play');
      const D1=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t,key:GL.key}));
      await p.click('#bMap');await toMapReady(p);
      const aft=await p.evaluate(()=>({loop:localStorage.getItem('jfgame.loop'),mirror:localStorage.getItem('jfgame.mirror'),st:GL.stats('mirror'),loopSt:GL.stats('loop').rooms.map(R=>R.best).join('')}));
      const mv=mid.mirror;
      ok(mid.loop===LOOP0&&mid.drift===DRIFT0&&!!mv&&JSON.stringify(Object.keys(mv))==='["v","plays","sec","rooms","input"]'&&mv.v===1&&mv.rooms.length===6&&mv.rooms[1].tries===1&&mv.rooms[1].loops===1&&mv.plays===1&&mid.keys==='jfgame.drift,jfgame.hub,jfgame.loop,jfgame.mirror'
        &&aft.loop===LOOP0&&aft.loopSt==='330000'&&aft.st.rooms.length===6,
        'mirror save is separate: jfgame.mirror (same format as the loop save); playing it leaves jfgame.loop and jfgame.drift byte for byte the same',JSON.stringify({sameLoop:mid.loop===LOOP0,sameDrift:mid.drift===DRIFT0,keys:mid.keys,mirror:mv&&{keys:Object.keys(mv),n:mv.rooms.length,r2:mv.rooms[1]}}));
      ok(fl.mirror[0]==='paused'&&fl.mirror[1]===1&&fl.drift[0]==='paused'&&fl.drift[1]===2&&goM==='Continue room 2'&&M0===M1&&JSON.parse(M0).loops===1&&JSON.parse(M0).key==='mi2'&&D0===D1&&JSON.parse(D0).key==='dr3'&&p._errs.length===0,
        'mirror island and drift island pause separately: mirror room 2 (after one loop) and drift room 3 both resume exactly where they were',JSON.stringify({fl,goM,m:M0===M1,d:D0===D1,errs:p._errs}));});

    // 29d 確定性＋靜止
    await safe('29d still and deterministic',async()=>{const NC=vmC();
      const runN=(C,key,n)=>{const def=C.ROOMS.find(r=>r.key===key),st=C.newState(def),s0=JSON.stringify({g:st.g,cut:st.cut});for(let i=0;i<n;i++)C.step(st,def);return [s0,JSON.stringify({g:st.g,cut:st.cut}),+st.t.toFixed(3)];};
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':OPEN8()}});await p.click('#bPlay');await toMapReady(p);
      const keys=await p.evaluate(()=>GLCORE.SETS.mirror);
      const inPage=await p.evaluate(([ks,src])=>{const f=eval('('+src+')');return ks.map(k=>f(GLCORE,k,600));},[keys,runN.toString()]);
      const rows=keys.map((k,i)=>{const n=runN(NC,k,600);return {k,still:n[0]===n[1]&&inPage[i][0]===inPage[i][1],same:n[1]===inPage[i][1],t:n[2]};});
      const at=keys.map(k=>{const d=NC.ROOMS.find(r=>r.key===k);return JSON.stringify(NC.newState(d).g.map(a=>[a.x,a.y]))===JSON.stringify(d.at);});
      ok(keys.join()===KEYS.join()&&rows.every(r=>r.still&&r.same&&r.t===10)&&at.every(Boolean),'mirror rooms stand still: after 10 s (600 steps) every gummy and the snipper are exactly where they started, in the page and in node, bit for bit; they start at the room data',JSON.stringify({rows,at}));
      const sol=KEYS.map(k=>{const def=NC.ROOMS.find(r=>r.key===k),st=NC.newState(def);let n=0,bad='';for(const c of SOL[k]){const ev=coreLoop(NC,def,st,c);n++;if(!ev.ok)bad=JSON.stringify(ev);}return {k,n,left:st.left,N:def.stars[0],bad};});
      ok(sol.every(s=>s.left===0&&s.n<=s.N&&!s.bad),'the solution loops catch every gummy within N in node\'s GLCORE too (same points as the real mouse)',JSON.stringify(sol));
      // 真的頁面：放著 60 幀，軟糖還在房間資料寫的位置；畫線時 GL.hold、時間不走，放手才走
      await toRoomM(p,4);const a0=await p.evaluate(()=>({g:JSON.stringify(GL.state.g.map(a=>[a.x,a.y])),c:JSON.stringify([GL.state.cut.x,GL.state.cut.y]),t:GL.state.t}));await frames(p,60);
      const a1=await p.evaluate(()=>({g:JSON.stringify(GL.state.g.map(a=>[a.x,a.y])),c:JSON.stringify([GL.state.cut.x,GL.state.cut.y]),t:GL.state.t}));
      await press(p,[[60,440],[90,430],[110,420]]);await poll(p,()=>GL.drawing);const h0=await p.evaluate(()=>({t:GL.state.t,hold:GL.hold}));await frames(p,20);const h1=await p.evaluate(()=>({t:GL.state.t,hold:GL.hold}));
      await p.mouse.up();await poll(p,()=>!GL.drawing);await frames(p,10);const h2=await p.evaluate(()=>({t:GL.state.t,hold:GL.hold}));
      ok(a0.g===a1.g&&a0.c===a1.c&&a1.t>a0.t&&a0.g===JSON.stringify(GLCORE_AT.mi5)&&h0.hold&&h1.hold&&h0.t===h1.t&&!h2.hold&&h2.t>h1.t&&p._errs.length===0,
        'in the real page a mirror room stays still for 60 frames (time runs, nothing moves); drawing holds it (GL.hold, time stops), letting go starts it again',JSON.stringify({moved:a0.g!==a1.g,t:[a0.t,a1.t],h:[h0,h1,h2]}));});

    // 29e 鏡子的幾何（node 的 GLCORE）
    await safe('29e mirror geometry',async()=>{const C=vmC(),D=k=>C.ROOMS.find(r=>r.key===k);
      const T=JSON.stringify([C.twinsOf({x:180},[[100,50]]),C.twinsOf({y:240},[[100,50]]),C.twinsOf({x:180,y:240},[[100,50]]),C.twinsOf(undefined,[[100,50]])]);
      ok(T===JSON.stringify([[[[260,50]]],[[[100,430]]],[[[260,50]],[[100,430]],[[260,430]]],[]]),'twins: a vertical mirror flips left/right, a horizontal one up/down, two mirrors give 3 twins (incl. the diagonal); no mirror = no twin',T);
      // mi3：自己在左邊 x=40 畫一小段直線（離兩顆刺都很遠），雙胞胎在 x=320 → 碰到右上那顆刺（330,100）
      const d3=D('mi3'),L3=C.newLine(d3);let r3='';for(let y=60;y<=140;y+=8){r3=C.extend(L3,d3,40,y)||r3;if(L3.broken)break;}
      const own3=L3.pts.every(([x,y])=>d3.spikes.every(s=>Math.hypot(s.x-x,s.y-y)>s.r+20)),n3=L3.pts.length,after=C.extend(L3,d3,40,150),n3b=L3.pts.length;
      ok(r3==='spike'&&!!L3.broken&&L3.broken.why==='spike'&&L3.broken.tw===1&&L3.broken.x===330&&L3.broken.y===100&&own3&&after===null&&n3b===n3,'only the twin touches a spike → the line breaks (why spike, tw 1); your own line was nowhere near it; nothing more is added after that',JSON.stringify({r3,broken:L3.broken,own3}));
      // mi1：只圈左上那群（0～2）→ 雙胞胎圈到右上那群（3～5）；拿掉鏡子就只有 0～2
      const d1=D('mi1'),circle=(def,x,y,R)=>{const L=C.newLine(def);for(let i=0;i<=36;i++){const a=i/36*Math.PI*2*0.97;C.extend(L,def,x+Math.cos(a)*R,y+Math.sin(a)*R);}return L;};
      const e1=C.evaluate(circle(d1,88,150,40),C.newState(d1)),nm={...d1,mirror:undefined},e0=C.evaluate(circle(nm,88,150,40),C.newState(nm));
      ok(e1.ok&&e1.caught.slice().sort((a,b)=>a-b).join()==='0,1,2,3,4,5'&&e0.ok&&e0.caught.slice().sort((a,b)=>a-b).join()==='0,1,2','gummies only inside the twin loop are caught too (union); without the mirror the same loop catches only its own group',JSON.stringify({mirror:e1.caught,none:e0.caught}));
      // mi5 改一份：剪剪蟲搬到 (268,240)（只在雙胞胎圈裡）→ cutIn；搬到 (268,200)、自己的線經過 (92,200) → 雙胞胎線碰到剪剪蟲 → 斷
      const d5=D('mi5'),dA={...d5,cutter:{speed:0,path:[[268,240]],dir:0}},sA=C.newState(dA),LA=circle(dA,92,240,40),hitA=C.cutterHits(LA,sA),eA=C.evaluate(LA,sA);
      const dB={...d5,cutter:{speed:0,path:[[268,200]],dir:0}},sB=C.newState(dB),LB=C.newLine(dB);let hitB=false;for(let x=40;x<=140&&!hitB;x+=8){C.extend(LB,dB,x,200);hitB=C.cutterHits(LB,sB);}
      const ownB=LB.pts.every(([x,y])=>Math.hypot(x-268,y-200)>C.CUT_R+20);
      ok(!hitA&&!eA.ok&&eA.why==='cutIn'&&hitB&&!!LB.broken&&LB.broken.why==='cut'&&LB.broken.tw===1&&ownB,'snipper only inside the twin loop → caught the snipper (cutIn); only the twin line crosses the snipper → cut (tw 1)',JSON.stringify({hitA,eA,hitB,broken:LB.broken}));});

    // 29f 設計規則（bot）
    await safe('29f design rule',async()=>{const {spawn}=require('child_process');const run=S=>new Promise(res=>{let o='';const c=spawn('node',[path.join(__dirname,'loop_bot.js'),'1000',S],{env:{...process.env,ISLE:'mirror',WITHIN:'1',PATCH:''}});
        c.stdout.on('data',d=>o+=d);c.on('close',()=>res(o.trim().split('\n').filter(l=>l.startsWith('{')).map(l=>JSON.parse(l))));});
      const [P,N,K]=await Promise.all(['patient','now','careless'].map(run));const TEACH=['mi1','mi2'],rows=[],bad=[];
      for(const r of P){const n=N.find(x=>x.key===r.key),k=K.find(x=>x.key===r.key),L=r.stars[0],bar=TEACH.includes(r.key)?25:10,worst=j=>Math.min(r.within[j],n.within[j],k.within[j]);
        rows.push(`${r.key}:N${L} worst ${worst(L)}%/${L>1?worst(L-1):'-'}% patient ${r.within[L]}% now ${n.within[L]}% careless ${k.within[L]}%`);
        if(!(worst(L)>=bar&&(L===1||worst(L-1)<bar)&&r.within[L]>=90&&r.stars[1]===L+2&&LIMM[r.key]===L))bad.push(r.key);}
      ok(P.length===6&&N.length===6&&K.length===6&&bad.length===0,'mirror design rule: each limit N is the smallest N where the worst of the three bots clears ≥10% (teaching rooms 25%); the mirror-wise bot ≥90%; stars [N, N+2]',JSON.stringify({rows,bad}));});

    // 29g 看得到（讀畫素）
    await safe('29g pixels',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':OPEN8()}});await p.click('#bPlay');await toMapReady(p);
      await toRoomM(p,5);await poll(p,()=>GL.banner===0,null,8000);await frames(p,3);
      // 量的位置（0.11.0 整合時實測）：地板量右上（282,196）、左下（110,452）——示範圈、示範的手、軟糖、刺都碰不到；鏡子量鏡框裡偏藍的那一邊（離中線 5），每面鏡子量兩個地方取平均（鏡子上慢慢滑過的小星星剛好經過其中一個也不會變白）
      const avg=(a,c)=>a.map((v,i)=>(v+c[i])/2|0);
      const floor=await patch(p,282,196,8),floor2=await patch(p,110,452,8),vband=avg(await patch(p,175,300,3),await patch(p,185,140,3)),hband=avg(await patch(p,300,235,3),await patch(p,60,245,3));
      await p.evaluate(()=>GL.go(0));await poll(p,()=>JI.cur==='loop'&&GL.room===0&&GL.flow==='play');await frames(p,5);const mint=await patch(p,40,430,60);
      const pinkFloor=c=>c[0]>=235&&c[0]>=c[2]&&c[0]-c[1]>=8&&c[2]-c[1]>=4,glass=c=>c[2]>=c[0]+15&&c[2]>=225;
      ok(pinkFloor(floor)&&pinkFloor(floor2)&&glass(vband)&&glass(hband)&&mint[1]>=mint[2]&&mint[1]>mint[0]&&!pinkFloor(mint)&&p._errs.length===0,
        'mirror room look: pale pink floor, a bluish glass band for each mirror (mi6: vertical and horizontal); the loop island stays mint',JSON.stringify({floor,floor2,vband,hband,mint}));
      // 雙胞胎線：mi1 在左上畫半圈不放開 → 鏡子右邊畫出粉紅色的線（GL.twins 的點上）
      await toRoomM(p,0);await poll(p,()=>GL.banner===0,null,8000);
      const arc=[];for(let i=0;i<=14;i++){const a=Math.PI*0.6+i/14*Math.PI*1.1;arc.push([88+Math.cos(a)*44,250+Math.sin(a)*44]);}
      await press(p,arc);await poll(p,()=>GL.drawing&&GL.line&&GL.line.pts.length>6);await frames(p,3);
      const tw=await p.evaluate(()=>({n:GL.mirror.twins,T:GL.twins(),own:GL.line.pts}));const mid=tw.T[0][Math.floor(tw.T[0].length/2)],om=tw.own[Math.floor(tw.own.length/2)];
      const twinC=await patch(p,mid[0],mid[1],2),ownC=await patch(p,om[0],om[1],2);
      await p.screenshot({path:`${OUT}/mirror-twin-line.png`});
      const mirrored=tw.T.length===1&&tw.T[0].length===tw.own.length&&tw.T[0].every((q,i)=>q[0]===360-tw.own[i][0]&&q[1]===tw.own[i][1]);
      await p.mouse.up();await poll(p,()=>!GL.drawing);
      ok(tw.n===1&&mirrored&&twinC[0]>=200&&twinC[0]-twinC[1]>=50&&twinC[2]-twinC[1]>=20&&Math.abs(ownC[0]-twinC[0])+Math.abs(ownC[1]-twinC[1])+Math.abs(ownC[2]-twinC[2])>=60&&p._errs.length===0,
        'while drawing, the twin line is drawn in pink on the other side of the mirror (exact mirror image of your line), in a different colour from your own',JSON.stringify({n:tw.n,mirrored,twinC,ownC,mid,om}));
      // 雙胞胎的筆尖靠近刺：mi3 右上的刺（330,100）。自己在左邊往 (60,100) 畫 → 雙胞胎筆尖在 (300,100)
      await toRoomM(p,2);await poll(p,()=>GL.banner===0,null,8000);await frames(p,3);
      // 量刺的右半邊（x 312～358）：雙胞胎線在 x=300、筆尖的點半徑 8，不會掉進這個框；框裡只有刺和它發亮的光圈
      const box=await p.evaluate(()=>{const a=GL.toScreen(312,74),z=GL.toScreen(358,126);return {x:a.x,y:a.y,w:z.x-a.x,h:z.y-a.y};});const B0=await grab(p,box);await frames(p,10);const B0b=await grab(p,box);
      const far=await p.evaluate(()=>({...GL.mirror}));
      await press(p,[[60,170],[60,150],[60,130],[60,112],[60,100]]);await poll(p,()=>GL.drawing);await frames(p,3);const near=await p.evaluate(()=>({...GL.mirror,broken:!!(GL.line&&GL.line.broken)}));
      // 光圈會一明一暗（透明度 0.2～0.9，一輪 0.45 秒）：剛好抓到最暗那一下時，跟沒發亮的畫面差不到門檻（0.11.0 整合時 13 次裡有 1 次 dGlow 0）。
      //   → 一直抓到差夠多為止、最多 2 秒（好幾輪），記最大的那一張（不是固定等一下就看）
      let dGlow=0;{const t0=Date.now();while(Date.now()-t0<2000){const B1=await grab(p,box);dGlow=Math.max(dGlow,diff(B1,B0));if(dGlow>=40)break;await frames(p,2);}}
      await p.screenshot({path:`${OUT}/mirror-spike-glow.png`});
      await p.mouse.up();await poll(p,()=>!GL.drawing);await frames(p,3);const after=await p.evaluate(()=>({...GL.mirror}));
      const dSame=diff(B0b,B0);
      ok(far.spikeGlow===0&&near.spikeGlow===1&&near.ghost===1&&!near.broken&&near.twins===1&&dGlow>=40&&dSame<=8&&after.spikeGlow===0&&after.ghost===0&&p._errs.length===0,
        'when the twin\'s pen tip gets near a spike, that spike glows and its mirror ghost is drawn on your side (and the screen really changes there); gone after letting go',JSON.stringify({far,near,after,dGlow,dSame}));});

    // 29h 文字
    await safe('29h texts',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':OPEN8()}});await p.click('#bPlay');await toMapReady(p);
      const en=await p.evaluate(()=>[0,1,2,3,4,5].map(i=>ISLANDS.mirror.name(i)));
      await toRoomM(p,0);await frames(p,3);const fEn=await poll(p,()=>GL.hint&&GL.fit.hint>0&&{fit:GL.fit,hint:GL.hint,hud:document.getElementById('hRoom').textContent},null,6000);
      await p.screenshot({path:`${OUT}/mirror-room1-en.png`});
      await p.click('#bMap');await toMapReady(p);await toggleLang(p);await poll(p,()=>document.documentElement.lang==='zh-Hant');
      const zh=await p.evaluate(()=>[0,1,2,3,4,5].map(i=>ISLANDS.mirror.name(i)));
      await toRoomM(p,0);await frames(p,3);const fZh=await poll(p,()=>GL.fit.hint>0&&{fit:GL.fit,hint:GL.hint,hud:document.getElementById('hRoom').textContent},null,6000);
      await p.screenshot({path:`${OUT}/mirror-room1-zh.png`});
      const cjk=/[\u3000-\u9fff\uff00-\uffef]/;
      ok(en.join('|')==='Mirror, mirror|Lying-down mirror|Mind the twin|Almost twins|Snipper on the mirror|Two mirrors'&&zh.join('|')==='鏡子鏡子|躺下來的鏡子|小心雙胞胎|差一點的雙胞胎|鏡子上的剪剪蟲|兩面鏡子'&&en.every(x=>!cjk.test(x))&&zh.every(x=>cjk.test(x))
        &&!!fEn&&fEn.hint&&fEn.fit.hint<=fEn.fit.hintMax&&fEn.fit.name<=fEn.fit.field&&fEn.hud==='Room 1/6'&&!!fZh&&fZh.fit.hint<=fZh.fit.hintMax&&fZh.fit.name<=fZh.fit.field&&fZh.hud==='第 1/6 間'&&p._errs.length===0,
        'mirror texts: 6 room names in en and zh-Hant (no CJK in English); room 1 shows the mirror hint (demo loop + twin) and it fits; room names fit',JSON.stringify({en,zh,fEn,fZh}));});

    // 30a 全新紀錄
    await safe('30a fresh save',async()=>{const p=await open(b,{width:412,height:915},'');await p.click('#bPlay');await toMapReady(p);
      const m=await p.evaluate(()=>({gate:JI.rule.rooms+JI.rule.after('mirror'),lk:JI.locked('mirror'),ids:JI.layout.ids.join(),btns:document.querySelectorAll('.isl-btn').length}));
      await p.evaluate(()=>{JI.enter('mirror',0);GL.go(0,'mirror');});await frames(p,10);const refused=await p.evaluate(()=>({cur:JI.cur,flow:JI.flow,mirror:localStorage.getItem('jfgame.mirror')}));
      if(refused.cur){await p.evaluate(()=>document.getElementById('bMap').click());await toMapReady(p);}   // 沒擋住（壞掉時）：先回地圖，後面照樣量、照樣記 FAIL
      await hop(p,'mirror');const c=await cardInfo(p);await p.screenshot({path:`${OUT}/mirror-map-locked.png`});
      await p.click('#cGo');const back=await poll(p,()=>JI.flow==='map'&&JI.at!=='mirror'&&JI.at,null,4000);
      const q=await open(b,{width:412,height:915},'?lang=zh-Hant');await q.click('#bPlay');await toMapReady(q);await hop(q,'mirror');const cz=await cardInfo(q);
      ok(m.gate==='4pipe'&&m.lk&&m.ids==='fling,loop,wind,door,cookie,drift,pipe,mirror,film,buddy'&&m.btns===10&&refused.cur===null&&refused.flow==='map'&&refused.mirror===null&&c.isl==='mirror'&&c.locked&&c.pill==='🔒'&&c.name==='Mirror Island'&&c.how===LOCKHOW('Pipe Island',0)&&c.go==='Go to Fling Island'&&c.rn==='★ 0/180'&&back==='fling'
        &&cz.name==='鏡子島'&&cz.how===LOCKHOWZ('糖管島',0)&&cz.pill==='🔒'&&['鏡子島','鏡子'].includes(cz.pname)&&cz.go==='去彈彈島'&&p._errs.length===0&&q._errs.length===0,
        'fresh save: Mirror Island is the 8th island, locked behind Pipe Island (pill, card, JI.enter and GL.go refused, nothing saved); the big button takes you to Fling Island; ★ 0/180 (en / zh-Hant)',JSON.stringify({m,refused,c,back,cz}));});

    // 30b「門檻差一點 → 到了」：0.25.0 起開島改成「前一座過 4 間」，九座島一起在第 49 節測

    // 30c 0.10.x 的紀錄（mapN 7）
    await safe('30c 0.10.x saves',async()=>{const hub=HUBM({mapN:7,opened:30,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},got:LOOKS_ALL,seen:LOOKS_ALL,hat:'crown'});
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':hub}});
      // 0.13.0：v0 改用 27c 的量法（在按「開始」的點擊處理裡記，flow 要已經是 map）。10 座島之後鏡子島從第 6～8 幀進畫面變成第 5 幀（在頁面裡逐幀量的，isle10-design/v0probe.js；兩版第一個地圖幀都是 cam.y 0、不在畫面裡），toMapReady 回來之後才讀，第三輪負載下 1 支讀到 true。
      await p.evaluate(s=>{const f=new Function('id','return ('+s+')(id)');document.getElementById('bPlay').addEventListener('click',()=>{window.__v0={flow:JI.flow,mirror:f('mirror'),y:JI.cam.y};});},INVIEW.toString());
      await p.click('#bPlay');await toMapReady(p);const V0=await p.evaluate(()=>window.__v0||null),v0=!V0||V0.flow!=='map'||V0.mirror;
      const ce=await poll(p,()=>JI.cele&&{q:JI.celeQ.map(c=>c.id+':'+c.kind).join(),fresh:JI.fresh.join(),total:JI.total()},null,4000);
      const seen=await poll(p,([s])=>JI.cele&&JI.cele.id==='mirror'&&new Function('id','return ('+s+')(id)')('mirror')&&{y:JI.cam.y,max:JI.cam.max},[INVIEW.toString()],4000);
      const h1=await hubSave(p);const done=await poll(p,([s])=>!JI.cele&&new Function('id','return ('+s+')(id)')('fling'),[INVIEW.toString()],20000);   // 0.12.0：兩座新島 → 16 秒；0.13.0：三座 → 20 秒
      ok(!!ce&&ce.q==='mirror:open'&&ce.fresh==='mirror,film,buddy'&&ce.total===90&&!v0&&!!seen&&seen.y>0&&h1.mapN===10&&h1.unlocked.mirror===1&&h1.unlocked.film===1&&h1.unlocked.buddy===1&&h1.unlocked.pipe===1&&h1.unlocked.drift===1&&!!done&&p._errs.length===0,   // 0.13.0：★90 ≥ 80 → 手牽手島也是新的島；0.12.0：★90 ≥ 70 → 果凍膜島也是新的島
        '0.10.x save (mapN 7, ★90): the first map celebrates only the new Mirror Island (and, since 0.12.0 / 0.13.0, Jelly Film and Buddy Island; Drift and Pipe Island are not celebrated again); the camera moves down to show it, then back to the hero',JSON.stringify({v0:V0,ce,seen,mapN:h1.mapN,unl:h1.unlocked}));
      await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await frames(p,30);
      const r2=await p.evaluate(()=>({cele:JI.cele,q:JI.celeQ.length,lk:JI.locked('mirror')}));
      ok(!r2.cele&&r2.q===0&&!r2.lk&&p._errs.length===0,'after reload: Mirror Island is open and not celebrated again',JSON.stringify(r2));
      const q=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL59,'jfgame.hub':HUBM({mapN:7,cleared:{fling:1,wind:1,door:1},got:LOOKS59,seen:LOOKS59})}});
      await q.click('#bPlay');await toMapReady(q);await frames(q,20);const r4=await q.evaluate(()=>({total:JI.total(),lk:JI.locked('mirror'),cele:JI.cele,q:JI.celeQ.length}));const h4=await hubSave(q);
      ok(r4.total===59&&r4.lk&&!r4.cele&&r4.q===0&&h4.mapN===10&&!h4.unlocked.mirror&&!h4.unlocked.film&&!h4.unlocked.buddy&&q._errs.length===0,'0.10.x save (mapN 7) at ★59: Mirror Island stays locked, no celebration; the hub now remembers the 10-island map (0.13.0)',JSON.stringify({r4,mapN:h4.mapN}));});

    // 30d 跳過去、聲音、卡片、配色
    await safe('30d hop, music, card',async()=>{const hub=HUBM({opened:30,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1},got:LOOKS_ALL,seen:LOOKS_ALL,hat:'crown'});
      const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':hub}});
      await p.click('#bPlay');await toMapReady(p);await frames(p,10);
      // 先跳到漂漂島（圈圈引擎放漂漂島的歌）
      await hop(p,'drift');const dr=await poll(p,()=>GLAUDIO.theme==='drift'&&(GLAUDIO.stats()||{}).state==='running'&&GLAUDIO.theme,null,6000);
      const sea=await p.evaluate(()=>{const cv=document.getElementById('cv');for(let y=JI.cam.top+40;y<JI.cam.bottom-20;y+=6)for(const x of [innerWidth/2,innerWidth/2-24,innerWidth/2+24])if(document.elementFromPoint(x,y)===cv)return {x,y};return null;});
      const max=await p.evaluate(()=>JI.cam.max);
      if(sea){await p.mouse.move(sea.x,sea.y);await p.mouse.down();for(let k=1;k<=10;k++)await p.mouse.move(sea.x,sea.y-k*(max+40)/10);await p.mouse.up();}
      const vis=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('mirror'),[INVIEW.toString()],3000);
      const cnt=()=>p.evaluate(()=>{const g=(GLAUDIO.stats()||{counts:{}}).counts,f=(JFAUDIO.stats()||{counts:{}}).counts;return {touch:g.touch||0,gStick:g.stick||0,stick:f.stick||0};});
      const a0=await cnt();await p.click('#iMirror');const landed=await poll(p,()=>JI.flow==='map'&&JI.at==='mirror',null,4000);await frames(p,3);const a1=await cnt();
      const mus=await poll(p,()=>{const s=GLAUDIO.stats();return s&&s.theme==='loop'&&s.state==='running'&&s;},null,6000);const n0=mus&&mus.scheduled;
      const n1=(await poll(p,n0=>{const s=GLAUDIO.stats();return s&&s.scheduled>n0&&s.scheduled;},n0||0,10000))||await p.evaluate(()=>GLAUDIO.stats().scheduled),au=await p.evaluate(()=>JI.audio());
      const sw=mus?mus.switchLog.map(s=>s.from+'>'+s.to).join():'';
      ok(dr==='drift'&&!!sea&&max>0&&!!vis&&!!landed&&a1.touch===a0.touch+1&&a1.stick===a0.stick&&a1.gStick===a0.gStick&&!!mus&&mus.musicOn&&/drift>loop$/.test(sw)&&n1>n0&&au.mirror.state==='running'&&au.pipe.state!=='running'&&p._errs.length===0,
        'hop to Drift Island (drift song), then drag the map down to Mirror Island and tap it: the loop engine\'s landing sound (touch, not stick); the music switches back to the Loop Island song (no new song in 0.11.0) and keeps scheduling notes',
        JSON.stringify({dr,sea,max,vis:!!vis,a0,a1,theme:mus&&mus.theme,sw,n0,n1,au:au.mirror,errs:p._errs}));
      const c=await cardInfo(p);await p.screenshot({path:`${OUT}/mirror-card.png`});const P=await pal(p);
      const D=P.out.mirror,others=['fling','loop','wind','door','cookie','drift','pipe'].map(k=>P.out[k]),minOf=k=>Math.min(...others.map(o=>o[k]));
      const palOK=P.card===D.sh1&&D.sh1!==P.out.sea.sh1&&others.every(o=>o.sh1!==D.sh1)&&D.rgb[0]>D.rgb[2]+30&&D.rgb[0]>D.rgb[1]+60&&['txt1','txt2','note','ink'].every(k=>D[k]>=minOf(k)&&D[k]>=4.5);
      ok(c.isl==='mirror'&&!c.locked&&c.name==='Mirror Island'&&c.how==='The mirror copies your loop: catch gummies on both sides at once'&&c.t==='N_____'&&c.go==='Play room 1'&&c.pill==='★ 0/18'&&c.rn==='★ 90/180'&&palOK&&p._errs.length===0,
        'Mirror Island card: name, how-to, 6 room tiles (room 1 next), its own rose colours on the card; text contrast ≥4.5 and at least as good as the lowest of the other seven islands',
        JSON.stringify({c,card:P.card,mirror:D,min:Object.fromEntries(['txt1','txt2','note','ink'].map(k=>[k,minOf(k)])),sea:P.out.sea.sh1}));
      await p.click('#cGo');await poll(p,()=>JI.cur==='mirror'&&GL.key==='mi1'&&GL.flow==='play');await p.waitForTimeout(800);const inRoom=await p.evaluate(()=>{const s=GLAUDIO.stats();return {theme:s.theme,state:s.state,isl:document.body.dataset.isl};});
      ok(inRoom.theme==='loop'&&inRoom.state==='running'&&inRoom.isl==='mirror'&&p._errs.length===0,'inside a mirror room the Loop Island song keeps playing',JSON.stringify({inRoom,errs:p._errs}));});

    // 30e 地圖上的裝飾（讀畫素）：每座島的島面（橢圓）裡，「粉紅鏡框」「淡藍鏡面」「銀白帶粉紫的島面」各佔多少
    await safe('30e map decoration',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':OPEN8()}});await p.click('#bPlay');await toMapReady(p);await frames(p,5);
      const R={};
      for(const id of ISLES){await p.evaluate(id=>JI.camTo(id),id);await frames(p,3);
        R[id]=await p.evaluate(id=>{const cv=document.getElementById('cv'),k=cv.width/innerWidth,P=JI.layout.pos[id],IR=JI.layout.IR;
          const x0=Math.round((P.x-IR*0.75)*k),y0=Math.round((P.y-IR*0.6)*k),W=Math.round(IR*1.5*k),Hh=Math.round(IR*0.95*k),d=cv.getContext('2d').getImageData(x0,y0,W,Hh).data;let frame=0,glass=0,top=0,n=0;
          for(let j=0;j<Hh;j++)for(let i=0;i<W;i++){const dx=(i/k-IR*0.75)/(IR*0.75),dy=(j/k-IR*0.5)/(IR*0.5);if(dx*dx+dy*dy>1)continue;n++;const o=(j*W+i)*4,r=d[o],g=d[o+1],bb=d[o+2];
            if(r>=240&&g>=125&&g<=165&&bb>=185&&bb<=220)frame++;
            if(bb>=235&&g>=200&&r>=150&&r<=215&&g-r>=22&&bb-g>=8)glass++;
            if(r>=228&&g>=214&&bb>=232&&r-g>=7&&bb-g>=10&&Math.abs(r-bb)<=10)top++;}
          return {frame:+(frame/n*100).toFixed(1),glass:+(glass/n*100).toFixed(1),top:+(top/n*100).toFixed(1)};},id);}
      await p.evaluate(()=>JI.camTo('mirror'));await frames(p,3);await p.screenshot({path:`${OUT}/mirror-map-deco.png`});
      const others=ISLES.filter(k=>k!=='mirror');
      // 門檻（0.11.0 整合時實測 412×915 dsf 2）：鏡子島 鏡框 1.5%、鏡面 7.7%、島面 72%；其他七座島 鏡框 0、島面 0。
      //   鏡面的淡藍色跟風車島的天藍島面（#d3ecff）同一區顏色（風車島量到 83.7%）→ 「其他島沒有」只看鏡框和島面；鏡面只要求鏡子島有
      ok(R.mirror.frame>=1&&R.mirror.glass>=4&&R.mirror.top>=40&&others.every(k=>R[k].frame<=0.3&&R[k].top<=3)&&p._errs.length===0,
        'Mirror Island has its own look on the map: a pink-framed mirror with light-blue glass on a silvery pink-lilac top; no other island has the pink frame or the pink-lilac top',JSON.stringify(R));});

    // 30f 極端螢幕
    await safe('30f extreme screens',async()=>{const rows=[],bad=[];
      for(const [nm,w,h] of [['w280',280,653],['tablet',820,1180],['landscape',915,412]]){
        const p=await open(b,{width:w,height:h},'',{seed:{'jfgame.hub':OPEN8()}});await p.click('#bPlay');await toMapReady(p);
        await p.evaluate(()=>JI.camTo('mirror'));await frames(p,4);
        const r=await p.evaluate(([s])=>{const f=new Function('id','return ('+s+')(id)'),R=e=>{const q=e.getBoundingClientRect();return {left:q.left,top:q.top,right:q.right,bottom:q.bottom};};
          const pill=R(document.querySelector('#iMirror .pill')),card=R(document.getElementById('card')),pills=[...document.querySelectorAll('.isl-btn:not(#iMirror) .pill')].map(R).filter(q=>q.bottom>0&&q.top<innerHeight);
          const ov=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
          return {inV:f('mirror'),pillIn:pill.left>=-0.5&&pill.top>=-0.5&&pill.right<=innerWidth+0.5&&pill.bottom<=innerHeight+0.5,pillCard:ov(pill,card),pillPill:pills.some(q=>ov(q,pill)),IR:JI.layout.IR};},[INVIEW.toString()]);
        const hopped=await hop(p,'mirror')&&await poll(p,()=>JI.at==='mirror'&&JI.flow==='map',null,4000);
        const nm2=await p.evaluate(()=>{const e=document.getElementById('cName');return {t:e.textContent,fit:e.scrollWidth<=e.clientWidth+1};});
        rows.push(`${nm}: IR ${r.IR} in view ${r.inV} pill ${r.pillIn?'in':'OUT'}${r.pillCard?' UNDER CARD':''}${r.pillPill?' OVERLAPS':''} hop ${!!hopped} name "${nm2.t}" ${nm2.fit?'fits':'CLIPPED'}`);
        if(!r.inV||!r.pillIn||r.pillCard||r.pillPill||!hopped||nm2.t!=='Mirror Island'||!nm2.fit||p._errs.length)bad.push(nm);
        await p.screenshot({path:`${OUT}/mirror-map-${nm}.png`});await p.context().close();}
      ok(bad.length===0,'extreme screens (280 wide, tablet, landscape): scrolled to Mirror Island it is whole on screen (not under the card), its pill is on screen and overlaps no other pill; tapping it lands there and the card name fits',JSON.stringify({rows,bad}));});
  }

  // 31) 切回來不跳小節（jelly 0.11.1）：resume() 之後音訊時鐘先走，ctx.state 要等主執行緒輪到一個工作才變 running（Chromium 不忙時時鐘也已經先走了一整塊 20 ms）。
  //     0.10.1 以前兩套引擎的 tick 都寫 `ctx.state!=='running'` 就不排：主執行緒忙時這段落差（12/21 量到 38～119 ms）比排好的量還長 → 時鐘追過排程器 →
  //     realign 跳到下一個小節線（最多約 2.1 秒沒音樂；第 6 節極端負載約 3/100 次紅、stateLag>0 就是這個）。0.11.1 兩套引擎的 tick 都改成只擋 'closed'
  //     （hold、分頁藏起來＝suspend：時鐘不走，最多排到「停住那一刻＋LOOK」＝一直在跑時本來就先排好的量，醒來才響）。
  //     確定性的量法：init script 把落差放大——resume() 之後 state 一直回報 'suspended'，直到音訊時鐘從按 resume() 那一刻又走了 LAG 秒（預設 1 秒，
  //     比任何一首歌「排好的量」最多 0.53 秒都長；時鐘照走；resume() 的 promise 也等到那時候才 resolve，跟 Chromium 一樣跟 state 變 running 在同一個工作）。
  //     凍住時的領先量比 LAG 長時（極端負載下停住前剛好 realign 跳到下一個小節線，12/21 極端負載下量到 0.8～2.3 秒），那次的落差自動拉長成「凍住時的領先量＋0.3 秒」：
  //     不然落差裡根本輪不到下一格，舊的寫法也會過＝這一種情況白跑（沉默的綠）。
  //     LAG31=秒 可以換落差（邊角測試用；0＝不注入；< 0.3 秒時不要求看到 3 次 tick）。四種情況：
  //       a. 彈系引擎：圈圈島 → 風車島（醒來＋換歌）　b. 彈系引擎：分頁藏起來 → 回來
  //       c. 圈圈型引擎：風車島 → 漂漂島（醒來＋換歌）d. 圈圈型引擎：分頁藏起來 → 回來
  //     每一種都看：
  //       ① 落差裡（state 還寫 suspended、時鐘已經在走）排程器每一次被叫到，排完的下一格都還領先「這次 tick 開始時的時鐘」≥ 100 ms（LOOK 是 130 ms；
  //          舊的寫法這段時間不排，領先量一路掉到負的）
  //       ② 落差裡排程器真的往前排了格子：最後一次 tick 之後的「下一格」比第一次 tick 之前的晚 ≥ 100 ms（一格最短 150 ms；舊的寫法一格都不排，只差 ±1 ms 的捨入）。
  //          落差裡有輪到一格時才要求（凍住時的下一格在落差結束前 150 ms 以前；落差會自動拉長，所以只要落差裡有 tick 就一定輪得到）。
  //          排了幾個音（notesInLag）只記錄、不當門檻：那幾格剛好都是休止符時就是 0（LAG 0.4 秒時漂漂島量到過）
  //       ③ 醒來之後的每一次 late 都要是「計時器真的沒輪到」，不然 FAIL：排程器每次 tick 都排到「時鐘＋130 ms」，所以只有兩次 tick 的空檔比這個長才會晚。
  //          tick 裡記到的：晚掉的量 ≤ 跟上一次 tick 的空檔 − 80 ms（130 ms 減掉 50 ms 的容許：音訊時鐘一塊約 20 ms 的跳動＋誤差）；
  //          tick 之外記到的（醒來的 .then(realign)）：跟上一次 tick 的空檔 ≥ 80 ms。記到的 late 總數＝stats().late 的增加量。
  //          舊的寫法是落差裡 tick 照樣在跑、只是不排 → 12/21 量到空檔 18～268 ms、晚掉 300～1900 ms（看落差多長），晚掉的都比空檔大，差得很遠。
  //          （第 6 節用「探針停 ≥100 ms」歸因；12/21 第三輪（6 支同時跑＋節流 6 倍）量到探針看不到的空檔：一個 180 ms 的 tick 空檔裡 10 ms 探針最長只停 92 ms
  //            ——兩段長工作中間探針插得進去、tick 插不進去。所以這一節直接量 tick 本身的空檔；探針停多久留在 info.stalls[].stall 當參考）
  //       ④ a、c：新歌從醒來後第一個還沒排的格子開始＝沒有跳小節。停住時時鐘凍住，所以那一格在時鐘上的位置＝醒來前的 stats().ahead（±2 ms）
  //          （③ 有被放行的 late 時不看：那是計時器沒輪到、realign 跳到下一個小節線）
  //     量的工具也驗：落差真的注入了（state 寫 suspended 的期間時鐘走了 ≥ 這次的落差），而且引擎在落差裡至少被叫到 3 次
  {
    const LAG=process.env.LAG31!==undefined?+process.env.LAG31:1;
    const P31=`(()=>{const W=window,A=W.AudioContext;if(!A)return;const LAG=${LAG},R=W.__p31={on:false,rec:false,ctx:[],eng:{},n:{},log:[],ev:[],tk:[],probe:[],watch:null,lastLate:0};
      const d=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'state'),real=c=>d.get.call(c),api=n=>n==='fl'?W.JFAUDIO:W.GLAUDIO;
      const inLag=c=>c.__lu!==undefined&&real(c)==='running'&&c.currentTime<c.__lu;
      Object.defineProperty(A.prototype,'state',{configurable:true,get(){return inLag(this)?'suspended':real(this);}});
      const rs=A.prototype.resume,ss=A.prototype.suspend;
      A.prototype.resume=function(){const c=this;if(!R.on||real(c)==='running'||c.__lu!==undefined)return rs.call(c);
        const s=api(c.__nm)&&api(c.__nm).stats(),fz=s&&s.ahead>0?s.ahead/1000:0;   // 凍住時的領先量（停住時時鐘不走）
        const e={nm:c.__nm,at:c.currentTime,end:null,lag:LAG>0?Math.max(LAG,fz+0.3):0};c.__lu=e.at+e.lag;c.__e=e;R.log.push(e);
        return rs.call(c).then(()=>new Promise(r=>{const f=()=>{if(c.__lu===undefined||real(c)==='running'&&c.currentTime>=c.__lu){e.end=c.currentTime;c.__lu=undefined;r();}else setTimeout(f,4);};f();}));};
      A.prototype.suspend=function(){this.__lu=undefined;if(this.__e&&this.__e.end===null)this.__e.end=this.currentTime;return ss.call(this);};
      W.AudioContext=class extends A{constructor(...a){super(...a);R.ctx.push(this);}};
      const si=W.setInterval.bind(W);
      W.setInterval=function(fn,ms,...r){if(ms!==25||typeof fn!=='function')return si(fn,ms,...r);
        const used=Object.values(R.eng),nm=['fl','gl'].find(n=>!used.includes(n)&&api(n)&&api(n).stats()),c=R.ctx[R.ctx.length-1];R.eng[used.length]=nm;R.n[nm]=0;if(c)c.__nm=nm;let prev=0;
        return si(function(){const t=performance.now();R.n[nm]++;
          if(!R.rec||R.watch!==nm||!c){prev=t;return fn.apply(this,arguments);}
          const E=api(nm),s0=E.stats(),ct=c.currentTime,e=c.__e,win=!!e&&e.end===null&&ct>e.at+1e-4&&c.state!=='running';
          if(s0.late>R.lastLate)R.ev.push({t,from:prev||t,d:s0.late-R.lastLate,kind:'between',behind:null});
          const res=fn.apply(this,arguments),s1=E.stats(),ct1=c.currentTime;
          if(s1.late>s0.late)R.ev.push({t,from:prev||t,d:s1.late-s0.late,kind:'tick',behind:-s0.ahead});
          R.tk.push({t:Math.round(t),ms:Math.round(performance.now()-t),ct:+ct.toFixed(4),ct1:+ct1.toFixed(4),win,a0:s0.ahead,a1:s1.ahead,dn:s1.scheduled-s0.scheduled});R.lastLate=s1.late;prev=t;return res;},ms,...r);};
      let last=performance.now();si(()=>{const t=performance.now();if(t-last>=50)R.probe.push([last,t]);last=t;},10);})();`;
    const p=await open(b,{width:412,height:915},'?dev=1',{unlock:true,init:P31});
    const AP={fl:'JFAUDIO',gl:'GLAUDIO'};
    // 引擎在跑、已經過了開機那一下：至少 tick 過 3 次，而且下一格在 450 ms 內（停住時領先量就凍在這裡）
    const steady=nm=>poll(p,([nm,A])=>{const R=window.__p31,s=window[A].stats();return R&&R.n[nm]>=3&&s&&s.state==='running'&&s.ahead>=0&&s.ahead<=450&&{ahead:s.ahead};},[nm,AP[nm]],15000);
    const tabHide=async()=>{await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
      await poll(p,()=>{const a=JI.audio();return a.fling.state==='suspended'&&a.loop.state==='suspended';},null,3000);};
    const tabShow=()=>p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    // 一種情況：nm＝要醒來的引擎；pre＝它在停住或藏起來之前的狀態（steady 的結果）；act＝讓它醒來的動作；sw＝要換到的歌
    const lagCase=async(nm,pre,act,sw)=>{const A=AP[nm];
      // 開始量的那一刻：在跑的引擎（b、d）要排在時鐘前面（0～450 ms）。極端負載下 steady() 之後到這裡之間 tick 可能又被餓了幾百 ms、還沒醒來就已經落後（12/21 第三輪量到 −230 ms），
      //   那不是這一節要量的東西 → 等到一個排在前面的時刻再開始（同一個工作裡檢查＋開始記錄）。停住的引擎（a、c）領先量凍住，照原樣開始
      const s0=await poll(p,([A,nm])=>{const R=__p31,s=window[A].stats();if(s.state==='running'&&!(s.ahead>=0&&s.ahead<=450))return null;
        R.watch=nm;R.lastLate=s.late;R.L0=s.late;R.ev=[];R.tk=[];R.log=[];R.on=true;R.rec=true;return {ahead:s.ahead,late:s.late,theme:s.theme,state:s.state};},[A,nm],15000);
      if(!s0)return {pre:false,pass:false,info:'engine never got ahead of the clock before the case'};
      await act();
      const end=await poll(p,nm=>{const R=__p31,e=R.log.find(x=>x.nm===nm);return e&&e.end!==null&&{n:R.n[nm]};},nm,20000);
      const more=!!end&&!!await poll(p,([nm,n])=>__p31.n[nm]>=n+20,[nm,end.n],20000);   // 落差結束之後再讓它 tick 20 次（舊的寫法在這裡才發現晚了）
      // 要換歌的（a、c）再等到真的換過去：換歌發生在排程器排到下一格的時候，極端負載下 realign 跳到下一個小節線（下一格 1.4 秒後）時 20 次 tick 還不夠
      //   （12/21 節流 6 倍量到一次：四次 late 都是 tick 空檔 235～1154 ms、量完時還沒換）。等不到就照樣量、④ FAIL
      if(more&&sw)await poll(p,([A,sw])=>window[A].stats().theme===sw,[A,sw],20000);
      const r=await p.evaluate(([A,nm])=>{const R=__p31;R.on=false;R.rec=false;const s=window[A].stats();
        return {e:R.log.find(x=>x.nm===nm)||null,log:R.log.length,ev:R.ev,tk:R.tk,probe:R.probe,late:s.late,L0:R.L0,theme:s.theme,swl:s.switchLog};},[A,nm]);
      // 這次 tick 排完之後的下一格（時鐘上的位置＝tick 之後的時鐘＋stats().ahead）領先「tick 開始那一刻的時鐘」多少 ms。
      //   用 tick 開始的時鐘：tick 裡要當場算一個還沒預先算好的音時（漂漂島剛換歌常見），時鐘會在 tick 裡面走掉幾十 ms，那不是排程器沒排
      const lead=x=>Math.round(x.a1+(x.ct1-x.ct)*1000);
      const W=r.tk.filter(x=>x.win),why=r.ev.map(e=>({kind:e.kind,d:e.d,win:Math.round(e.t-e.from),behind:e.behind,stall:Math.round(Math.max(0,...r.probe.map(([a,z])=>Math.min(z,e.t)-Math.max(a,e.from))))}));
      const bad=why.filter(e=>e.kind==='tick'?!(e.behind<=e.win-80):e.win<80),rec=r.ev.reduce((a,e)=>a+e.d,0),swl=r.swl[r.swl.length-1];
      const o={pre:!!pre,more,tool:!!r.e&&r.e.end!==null&&r.e.end-r.e.at>=r.e.lag-0.005&&W.length>=(LAG>=0.3?3:0),
        ahead:W.every(x=>lead(x)>=100),late:bad.length===0&&rec===r.late-r.L0,
        sw:!sw||!!swl&&swl.to===sw&&r.theme===sw&&!!r.e&&(Math.abs((swl.t-r.e.at)*1000-s0.ahead)<=2||why.length>0&&bad.length===0)};
      // ② 下一格的位置（音訊時鐘上）：第一次落差 tick 之前＝凍住時排到哪裡（停住時時鐘不走，所以減掉醒來的時鐘＝凍住時的領先量），最後一次之後＝排到哪裡。
      //    凍住時的下一格在落差結束前 150 ms 以前＝落差裡一定輪得到（平常領先 ≤ 450 ms；停住前剛好被卡住、realign 跳到下一個小節線時會領先到 2 秒多，那時落差已經自動拉長）
      const S0=W.length?W[0].ct+W[0].a0/1000:null,SK=W.length?W[W.length-1].ct1+W[W.length-1].a1/1000:null;
      o.due=S0!==null&&!!r.e&&S0-r.e.at<r.e.lag-0.15;o.adv=S0!==null?Math.round((SK-S0)*1000):null;
      o.pass=o.pre&&o.more&&o.tool&&o.ahead&&(!o.due||o.adv>=100)&&o.late&&o.sw;
      o.info={before:s0,lag:r.e&&{at:+r.e.at.toFixed(3),injected:Math.round(r.e.lag*1000),clock:r.e.end!==null?Math.round((r.e.end-r.e.at)*1000):null},winTicks:W.length,minLeadInLag:W.length?Math.min(...W.map(lead)):null,minAheadAfterTick:W.length?Math.min(...W.map(x=>x.a1)):null,slowestTickMs:W.length?Math.max(...W.map(x=>x.ms)):null,
        notesInLag:W.reduce((a,x)=>a+x.dn,0),lateAfter:r.late-r.L0,recorded:rec,stalls:why,switchAt:sw&&swl&&r.e?{to:swl.to,afterWake:Math.round((swl.t-r.e.at)*1000),expected:s0.ahead}:null,theme:r.theme};
      return o;};
    await p.click('#bPlay');await toMapReady(p);
    const f0=await steady('fl');                                    // 彈系引擎（彈彈島）在跑、穩定
    await hop(p,'loop');const g0=await steady('gl');               // 圈圈型引擎第一次啟動（開機那一下不在這一節的範圍）；彈系引擎停住
    const A1=await lagCase('fl',f0,()=>hop(p,'wind'),'wind');      // a. 彈系引擎醒來＋換成風車島的歌
    ok(A1.pass,`fling-type engine waking up (Loop → Windmill island) keeps scheduling while ctx.state still says suspended (at least ${LAG*1000} ms injected): no skipped bar`,JSON.stringify({...A1,info:A1.info}));
    const f1=await steady('fl');
    const B1=await lagCase('fl',f1,async()=>{await tabHide();await tabShow();});   // b. 分頁藏起來 → 回來
    ok(B1.pass,`fling-type engine, tab back in front (at least ${LAG*1000} ms injected): no skipped bar`,JSON.stringify({...B1,info:B1.info}));
    const C1=await lagCase('gl',g0,()=>hop(p,'drift'),'drift');    // c. 圈圈型引擎醒來＋換成漂漂島的歌
    ok(C1.pass,`loop-type engine waking up (Windmill → Drift island) keeps scheduling while ctx.state still says suspended (at least ${LAG*1000} ms injected): no skipped bar`,JSON.stringify({...C1,info:C1.info}));
    const g1=await steady('gl');
    const D1=await lagCase('gl',g1,async()=>{await tabHide();await tabShow();});   // d. 分頁藏起來 → 回來
    ok(D1.pass,`loop-type engine, tab back in front (at least ${LAG*1000} ms injected): no skipped bar`,JSON.stringify({...D1,info:D1.info}));
    ok(p._errs.length===0,'no errors while waking engines with a late ctx.state',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 32) 第 9 座島：果凍膜島（0.12.0，彈系；新東西「果凍膜」：只讓果凍往一個方向穿過去——往膜上箭頭的方向飛就穿過去；從另一邊撞上去＝黏在那一面（像奶油糖）。
  //     膜沒有狀態、沒有時機：同一個方向、同一個速度永遠一樣）。用 ?dev=1&isle=film&room=N 或 JF.go(i,'film') 進去
  //     a. 開發用入口 ?dev=1&isle=film&room=3（不看 ★70 門檻）；沒有 dev 就停在標題
  //     b. 從地圖的卡片開始，六間依序用真的滑鼠拖拉（每一下放手的角度／力道都跟求解器路線一樣）、N 下內三星；「完成」回地圖、英雄在果凍膜島、全破慶祝；紀錄只寫在 jfgame.film
  //     c. 存檔各自獨立：玩果凍膜島時 0.9.x 的 jfgame.fling、0.10.x 的 jfgame.pipe 一個位元組都不變；JF.stats('film') 只有 f1～f6；果凍膜島、糖管島各自暫停、各自接著玩
  //     d. 確定性＋只能單向：六條路線在頁面裡兩次、node 一次，每一步逐位元一樣；圓心每一次穿過膜都是往箭頭的方向（反方向一次都沒有）；
  //        每一間都真的穿過膜（第 6 間三片都穿過）；每一次停下來時碰著膜，圓心都在出口那一面外側（只有出口那一面接得住）
  //     e. 設計規則（求解器＋bot，不開瀏覽器、每次一樣）：N＝max(三星最少幾下＋2, K=40 新手 bot 過門檻的最小 n)；每顆星 ≥35%（教學房 50%）；
  //        膜換成奶油糖（NOFILM＝兩面都黏、哪邊都穿不過）8 下內六間都拿不到三星（第 1、2、4、5、6 間連過關都不行）
  //     f. 看得到（讀畫素）：膜是半透明的果凍色（跟奶油糖、房間底色都分得開，模擬色盲也分得開）；出口那一面有深紫藍的粗邊；白色箭頭、黏黏的邊每幀都畫；
  //        拉著瞄準時預覽線穿過膜、在另一邊接著畫；穿過去的那一下膜上有漣漪（JF.film.pass／ripple）
  //     g. 聲音：穿過膜＝叮（ui）、落在膜上＝黏住（stick）；文字：六間的名字 en／zh-Hant（英文沒有中日韓字、房間標題放得下）；同一間彈 5 次之後有提示圈
  {
    // 每一小節包在 safe() 裡：丟例外 → 記成 FAIL、收掉還開著的分頁，接著跑下一小節（第 25、27、30 節同一招；故意弄壞時不會整支當掉）
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const LIMF={f1:4,f2:5,f3:5,f4:4,f5:6,f6:5};   // history.md 的表
    const KF=SETS.film;
    const LOOKS_ALL={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1};
    const FLS=o=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const FL72=FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]));
    const PIPE18=FLS(all3(SETS.pipe));
    const HUBF=o=>JSON.stringify({v:1,at:'fling',opened:9,pick:['fling'],hops:12,cleared:{},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1},seen:{},got:{},hat:'',mapN:10,...o});   // 0.13.0：mapN 9 → 10（★90 的紀錄用 mapN 9 會先慶祝手牽手島）
    const OPEN9=o=>JSON.stringify({...JSON.parse(HUB_OPEN),mapN:9,...o});
    const norm=a=>((a+180)%360+360)%360-180;
    // 真的滑鼠（第 26 節同一支）：力道最小 0.125（0.12 剛好拉 10 px，在「取消」的邊上）
    const mouseShot=async(p,a,pw)=>{const L=await p.evaluate(()=>JF.layout),d=await p.evaluate(([a,pw])=>JF.pullFor(a,pw),[a,Math.max(pw,0.125)]);
      await p.mouse.move(L.DRAG.x,L.DRAG.y);await p.mouse.down();for(let k=1;k<=8;k++)await p.mouse.move(L.DRAG.x+d.dx*k/8,L.DRAG.y+d.dy*k/8);await p.mouse.up();};
    const patch=(p,x,y,w,h)=>p.evaluate(([x,y,w,h])=>{const c=document.getElementById('cv'),k=c.width/innerWidth,L=JF.layout,X=Math.round((L.RX+x*L.SC)*k),Y=Math.round((L.RY+y*L.SC)*k),W=Math.max(1,Math.round(w*L.SC*k)),Hh=Math.max(1,Math.round(h*L.SC*k)),
      d=c.getContext('2d').getImageData(X,Y,W,Hh).data;let r=0,g=0,bb=0;for(let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];bb+=d[i+2];}const n=d.length/4;return [Math.round(r/n),Math.round(g/n),Math.round(bb/n)];},[x,y,w,h]);
    const scr=(p,x,y,w,h)=>p.evaluate(([x,y,w,h])=>{const L=JF.layout;return {x:L.RX+x*L.SC,y:L.RY+y*L.SC,w:w*L.SC,h:h*L.SC};},[x,y,w,h]);
    const cardInfo=p=>p.evaluate(()=>({name:document.getElementById('cName').textContent,how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,isl:document.getElementById('card').dataset.isl,
      locked:document.getElementById('card').classList.contains('locked'),t:[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''),
      pill:document.querySelector('#iFilm .pill i').textContent,pname:document.querySelector('#iFilm .pill b').textContent,rn:document.getElementById('rN').textContent}));
    const toRoom=(p,i,key)=>p.evaluate(i=>JF.go(i,'film'),i).then(()=>poll(p,key=>JI.cur==='film'&&JF.key===key&&JF.state.mode==='stuck'&&JF.state.launches===0,key));

    // 32a 開發用入口
    await safe('32a dev entry',async()=>{const p=await open(b,{width:412,height:915},'?dev=1&isle=film&room=3');
      const r=await poll(p,()=>JI.cur==='film'&&JF.flow==='play'&&JF.key==='f3'&&{flow:JI.flow,isl:document.body.dataset.isl,title:!document.getElementById('ovStart').classList.contains('hide'),hud:document.getElementById('hRoom').textContent,locked:JI.locked('film'),films:JF.film.films});
      const q=await open(b,{width:412,height:915},'?isle=film&room=3');await q.waitForTimeout(300);const r2=await q.evaluate(()=>({flow:JI.flow,cur:JI.cur}));
      ok(!!r&&r.isl==='film'&&!r.title&&r.hud==='Room 3/6'&&r.locked&&r.films===2&&r2.flow==='title'&&!r2.cur&&p._errs.length===0&&q._errs.length===0,
        'jelly film island dev entry: ?dev=1&isle=film&room=3 opens room 3 (2 films) although the island is still locked (★0 < 70); without dev the title stays',JSON.stringify({r,r2,errs:[p._errs,q._errs]}));});

    // 32b 六間三星（真的滑鼠）
    await safe('32b six rooms, real mouse',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':OPEN9({at:'film'})}});
      await p.click('#bPlay');await toMapReady(p);const c0=await cardInfo(p);await p.click('#cGo');const rooms=[];
      for(let i=0;i<6;i++){const key=KF[i];
        await poll(p,key=>JI.cur==='film'&&JF.key===key&&JF.state.mode==='stuck'&&JF.state.launches===0,key);
        const goal=await p.evaluate(()=>({t:JF.goalText,limit:JF.limit,hud:document.getElementById('hRoom').textContent,isl:document.body.dataset.isl}));const shots=[];
        for(const [a,pw] of ROUTES[key]){await poll(p,()=>JF.state.mode==='stuck');await mouseShot(p,a,pw);await waitRest(p);const s=await p.evaluate(()=>JF.lastShot);
          shots.push(!!s&&s.src==='screen'&&Math.abs(s.deg-norm(a))<0.01&&Math.abs(s.p-Math.max(pw,0.125))<0.001?1:0);}
        const won=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
        const s=await p.evaluate(()=>({l:JF.state.launches,got:JF.state.got,on:document.querySelectorAll('#sStars i.on').length,next:document.getElementById('bNext').textContent,pass:JF.film.pass}));
        rooms.push({key,...goal,won:!!won,shots:shots.join(''),...s});if(i===5)await p.screenshot({path:`${OUT}/film-won-f6.png`});
        await p.click('#bNext');}
      const back=await poll(p,()=>JI.flow==='map');
      const r=await p.evaluate(()=>({at:JI.at,card:document.getElementById('card').dataset.isl,q:JI.celeQ.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')).join(),cleared:JI.stats().cleared.film,
        best:['f1','f2','f3','f4','f5','f6'].map(k=>JF.stats('film').rooms[k].best).join(''),fling:localStorage.getItem('jfgame.fling'),pipe:localStorage.getItem('jfgame.pipe'),film:!!localStorage.getItem('jfgame.film'),stars:JI.stars('film')}));
      ok(c0.isl==='film'&&c0.go==='Play room 1'&&c0.t==='N_____'&&rooms.length===6&&rooms.every((x,i)=>x.won&&x.got===7&&x.on===3&&x.limit===LIMF[x.key]&&x.l<=x.limit&&/^1+$/.test(x.shots)&&x.pass>=1&&x.t===`All 3 ★ · up to ${x.limit} flings`&&x.hud===`Room ${i+1}/6`&&x.isl==='film'&&x.next===(i<5?'Next':'Finish')),
        'jelly film island: all 6 rooms from the card, real mouse drags (released angle/power = the solver route), 3 stars within N in every room, passing through a film in every room',JSON.stringify(rooms));
      ok(!!back&&r.at==='film'&&r.card==='film'&&r.q==='film:clear'&&r.cleared===1&&r.best==='333333'&&r.stars===18&&r.fling===null&&r.pipe===null&&r.film&&p._errs.length===0,
        'jelly film island: Finish goes back to the map with the hero on Jelly Film Island, cleared celebration + flag; 6 × 3 stars saved under jfgame.film only (jfgame.fling / jfgame.pipe never written)',JSON.stringify({...r,errs:p._errs}));});

    // 32c 存檔、暫停各自獨立
    await safe('32c separate saves',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL72,'jfgame.pipe':PIPE18,'jfgame.hub':HUBF({unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1},cleared:{fling:1,wind:1,door:1,cookie:1,pipe:1},got:LOOKS_ALL,seen:LOOKS_ALL})}});
      await p.click('#bPlay');await toMapReady(p);const raw0=await p.evaluate(()=>({fling:localStorage.getItem('jfgame.fling'),pipe:localStorage.getItem('jfgame.pipe')}));
      // 果凍膜島第 2 間：彈一下（往右穿過膜、撞棉花糖彈回來、黏在膜的出口面）→ 回地圖（暫停）
      await toRoom(p,1,'f2');await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.f2[0]);await waitRest(p);const F0=await p.evaluate(()=>JSON.stringify(JF.state));
      await p.click('#bMap');await toMapReady(p);
      const mid=await p.evaluate(()=>({fling:localStorage.getItem('jfgame.fling'),pipe:localStorage.getItem('jfgame.pipe'),filmRaw:localStorage.getItem('jfgame.film'),keys:Object.keys(localStorage).filter(k=>k.startsWith('jfgame.')).sort().join()}));const fv=JSON.parse(mid.filmRaw||'null');
      // 糖管島第 2 間：彈一下 → 回地圖（暫停）
      await p.evaluate(()=>JF.go(1,'pipe'));await poll(p,()=>JI.cur==='pipe'&&JF.key==='p2'&&JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.p2[0]);await waitRest(p);
      const P0=await p.evaluate(()=>JSON.stringify(JF.state));await p.click('#bMap');await toMapReady(p);
      const aft=await p.evaluate(()=>({fling:localStorage.getItem('jfgame.fling'),pipe:JSON.parse(localStorage.getItem('jfgame.pipe')),filmRaw:localStorage.getItem('jfgame.film')}));
      const fl=await p.evaluate(()=>({film:[ISLANDS.film.flow,ISLANDS.film.room],pipe:[ISLANDS.pipe.flow,ISLANDS.pipe.room]}));
      await hop(p,'film');const goFilm=await p.textContent('#cGo');await p.click('#cGo');await poll(p,()=>JI.cur==='film'&&JF.flow==='play');const F1=await p.evaluate(()=>JSON.stringify(JF.state));
      await p.click('#bMap');await toMapReady(p);await p.evaluate(()=>JI.enter('pipe','resume'));await poll(p,()=>JI.cur==='pipe'&&JF.flow==='play');const P1=await p.evaluate(()=>JSON.stringify(JF.state));
      await p.click('#bMap');await toMapReady(p);
      const st=await p.evaluate(()=>({legacy:Object.keys(JF.stats().rooms),pipe:Object.keys(JF.stats('pipe').rooms),own:Object.keys(JF.stats('film').rooms),p2own:JF.stats('film').rooms.p2,f2leg:JF.stats().rooms.f2,f2pipe:JF.stats('pipe').rooms.f2,stars:JI.stars('film'),total:JI.total()}));
      ok(raw0.fling===FL72&&raw0.pipe===PIPE18&&mid.fling===FL72&&mid.pipe===PIPE18&&!!fv&&JSON.stringify(Object.keys(fv))==='["v","plays","sec","rooms","input","visits"]'&&fv.visits.film===1&&fv.v===3&&Object.keys(fv.rooms).join()==='f1,f2,f3,f4,f5,f6'&&fv.rooms.f2.tries===1&&fv.input.key===1
        &&mid.keys==='jfgame.film,jfgame.fling,jfgame.hub,jfgame.pipe'&&aft.filmRaw===mid.filmRaw&&aft.fling===FL72&&aft.pipe.rooms.p2.tries===3&&st.legacy.length===24&&!st.legacy.some(k=>/^f\d$/.test(k))&&st.pipe.join()==='p1,p2,p3,p4,p5,p6'&&st.own.join()==='f1,f2,f3,f4,f5,f6'
        &&st.p2own===undefined&&st.f2leg===undefined&&st.f2pipe===undefined&&st.stars===0&&st.total===90,
        'jelly film save is separate: jfgame.film (same format as the fling save, only f1–f6); playing it leaves the 0.9.x jfgame.fling and the 0.10.x jfgame.pipe byte for byte the same, and playing Pipe Island leaves jfgame.film the same',
        JSON.stringify({sameFling:mid.fling===FL72,samePipe:mid.pipe===PIPE18,keys:mid.keys,film:fv&&{keys:Object.keys(fv),rooms:Object.keys(fv.rooms),f2:fv.rooms.f2,input:fv.input},p2:aft.pipe.rooms.p2,st}));
      ok(fl.film[0]==='paused'&&fl.film[1]===1&&fl.pipe[0]==='paused'&&fl.pipe[1]===1&&goFilm==='Continue room 2'&&F0===F1&&P0===P1&&JSON.parse(F0).launches===1&&JSON.parse(F0).mode==='stuck'&&p._errs.length===0,
        'jelly film island and pipe island pause separately: film room 2 and pipe room 2 both resume exactly where they were',JSON.stringify({fl,goFilm,f:F0===F1,p:P0===P1,errs:p._errs}));});

    // 32d 確定性＋只能單向（不靠畫面：直接跑核心）
    //   方向（cos／sin）在 node 算一次、同一組數字交給頁面和 node（第 26 節的教訓：Math.cos 在 node 跟 Chromium 可能差最後 1 位＝餵進去的東西不一樣）
    await safe('32d physics',async()=>{const vm=require('vm'),cx={};vm.createContext(cx);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','fling-core.js.part'),'utf8'),cx);const NC=cx.JFCORE;
      const RUN=(C,key,shots)=>{const def=C.ROOMS.find(r=>r.key===key),room=C.buildRoom(def),st=C.newState(room),F=room.solid.map((b,i)=>[b,i]).filter(([b])=>b.t==='m'),ends=[],cross=[],stops=[];let h=0,steps=0;
        const mix=s=>{for(let i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))>>>0;};
        // 膜的中線：圓心從一邊換到另一邊（而且在膜的長度範圍裡）＝穿過一次；dir 是穿過去的方向（＋＝順著箭頭）
        const side=(b,x,y)=>{const v=C.DIRV[b.dir];return v[1]?(y-(b.y+b.h/2))*v[1]:(x-(b.x+b.w/2))*v[0];};
        const span=(b,x,y)=>{const v=C.DIRV[b.dir];return v[1]?x>=b.x&&x<=b.x+b.w:y>=b.y&&y<=b.y+b.h;};
        for(const [ax,ay,pw] of shots){if(st.mode!=='stuck')break;C.launch(st,ax,ay,pw);let n=0;
          while(st.mode==='fly'&&n<240*12){const x0=st.x,y0=st.y;C.step(st,room,null);n++;steps++;mix(st.x+','+st.y+','+st.vx+','+st.vy+';');
            for(const [b,i] of F){const s0=side(b,x0,y0),s1=side(b,st.x,st.y);if((s0<0)!==(s1<0)&&span(b,(x0+st.x)/2,(y0+st.y)/2))cross.push({i,ok:s1>s0});}}
          ends.push([st.x,st.y,st.vx,st.vy,st.mode,st.got]);
          if(st.mode==='stuck')for(const [b,i] of F){const nx=Math.max(b.x,Math.min(st.x,b.x+b.w)),ny=Math.max(b.y,Math.min(st.y,b.y+b.h));if(Math.hypot(st.x-nx,st.y-ny)<=C.R+0.01){const v=C.DIRV[b.dir],fx=v[0]>0?b.x+b.w:b.x,fy=v[1]>0?b.y+b.h:b.y;
            stops.push({i,out:+((st.x-fx)*v[0]+(st.y-fy)*v[1]).toFixed(3)});}}}
        return {won:st.mode==='won',got:st.got,launches:st.launches,steps,hash:h,ends,cross,stops,films:F.length};};
      const p=await open(b,{width:412,height:915},'');const DIRS=Object.fromEntries(KF.map(k=>[k,ROUTES[k].map(([a,pw])=>{const r=a*Math.PI/180;return [Math.cos(r),Math.sin(r),pw];})]));
      const inPage=await p.evaluate(([src,ks,R])=>{const f=eval('('+src+')');return ks.map(k=>[JSON.stringify(f(JFCORE,k,R[k])),JSON.stringify(f(JFCORE,k,R[k]))]);},[RUN.toString(),KF,DIRS]);
      const inNode=KF.map(k=>JSON.stringify(RUN(NC,k,DIRS[k]))),same=KF.map((k,i)=>inPage[i][0]===inPage[i][1]&&inPage[i][0]===inNode[i]),res=inNode.map(s=>JSON.parse(s));
      ok(same.every(Boolean)&&res.every((r,i)=>r.won&&r.got===7&&r.launches<=LIMF[KF[i]]),'jelly film physics is deterministic: every route (same launch directions) gives the same positions step by step, twice in the page and once in node, bit for bit; each route wins with 3 stars within N',
        JSON.stringify({same,r:res.map((r,i)=>KF[i]+':'+r.steps+' steps #'+r.hash+' '+(r.won?'won':'-')+' ★'+r.got+' '+r.launches+'/'+LIMF[KF[i]])}));
      const cr=res.map((r,i)=>KF[i]+': '+r.films+' film(s), crossed '+r.cross.map(c=>c.i+(c.ok?'+':'-')).join(' ')+' · stops on a film '+(r.stops.map(s=>s.i+'@'+s.out).join(' ')||'none'));
      const f6=res[5],ids6=[...new Set(f6.cross.map(c=>c.i))];
      ok(res.every(r=>r.cross.length>=1&&r.cross.every(c=>c.ok)&&r.stops.every(s=>s.out>=0))&&res.some(r=>r.stops.length>0)&&ids6.length===3&&p._errs.length===0,
        'one way only: in every route the jelly\'s centre crosses a film only in the arrow direction (never backwards), every room really goes through a film (room 6 through all three), and every time it comes to rest on a film it sits outside the exit face',JSON.stringify(cr));});

    // 32e 設計規則（求解器＋bot）
    await safe('32e design rule',async()=>{const {spawn}=require('child_process');
      const sp=(args,env)=>new Promise(res=>{let o='';const c=spawn('node',[path.join(__dirname,'design.js'),...args.map(String)],{env:{...process.env,PATCH:'',NOPIPE:'',NOFILM:'',...env}});
        c.stdout.on('data',d=>o+=d);c.on('close',()=>res(o.trim().split('\n').filter(l=>l.startsWith('{')).map(l=>JSON.parse(l))));});
      const RN=[31,32,33,34,35,36];   // 果凍膜島＝第 31～36 間（bot 的種子是 999＋房間號）
      const [lim,...rest]=await Promise.all([sp(['limit3',...RN],{K:'40',TR:'2000'}),...RN.map(r=>sp(['solve',r],{DEPTH:'6'})),...RN.map(r=>sp(['solve',r],{NOFILM:'1',DEPTH:'8'}))]);
      const sol=rest.slice(0,6).map(x=>x[0]),noF=rest.slice(6).map(x=>x[0]),rows=[],bad=[];
      lim.forEach((r,i)=>{const bar=['f1','f2'].includes(r.key)?25:10,ns=Object.keys(r.three).map(Number).sort((a,b)=>a-b),nBar=ns.find(n=>r.three[n]>=bar),m=sol[i]&&sol[i].minAll,nf=noF[i];
        const want=Math.max(m+2,nBar),winOK=r.key==='f3'?true:!!nf&&nf.minWin===null;   // 第 3 間：膜換成奶油糖還能鑽進罐子（不拿星星），但拿不到三星
        const okk=r.key===KF[i]&&m!==null&&nBar!==undefined&&r.limit===want&&r.limit===LIMF[r.key]&&r.three[r.limit]>=bar&&Math.min(...r.star)>=(bar===25?50:35)&&!!nf&&nf.minAll===null&&winOK;
        rows.push(`${r.key}: N ${r.limit} = max(${m}+2, ${nBar}) · ${r.three[r.limit]}% (bar ${bar}) · stars ${r.star.join('/')} · films as toffee: ${nf&&nf.minAll===null?(nf.minWin===null?'unsolvable':'no 3 stars (win in '+nf.minWin+')'):'3 STARS POSSIBLE'}`);if(!okk)bad.push(r.key);});
      ok(lim.length===6&&sol.every(Boolean)&&noF.length===6&&bad.length===0,'jelly film design rule: N = max(solver 3-star minimum + 2, smallest n where the K=40 novice bot clears ≥10% / teaching rooms 25%); every star ≥35% (teaching 50%); with the films turned into plain toffee no room can be 3-starred in 8 flings (rooms 1, 2, 4, 5, 6 cannot even be won)',
        JSON.stringify({rows,bad}));});

    // 32f 看得到（讀畫素）
    await safe('32f drawing',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':OPEN9()}});await p.click('#bPlay');await toMapReady(p);
      // 先小跳一下再重來：拉一次之後「拖拉提示」（手指＋弧線）就不畫了，不會蓋到要量的地方
      await toRoom(p,0,'f1');await p.evaluate(()=>JF.shoot(270,0.2));await waitRest(p);await toRoom(p,0,'f1');await poll(p,()=>JF.banner===0,null,8000);await frames(p,3);
      // 第 1 間：膜 (12,300)–(250,310) 往上穿（出口＝上面那一面 y 300）；右邊的奶油糖架子 (262,300)–(348,310)；膜底下 y 330 是房間底色。膜的那一塊選在兩個箭頭中間（x 154～168）
      const film=await patch(p,154,304,14,2.4),toffee=await patch(p,280,304,40,2.4),bg=await patch(p,150,330,60,10),face=await patch(p,154,299.4,14,1.2),c1=await p.evaluate(()=>JF.film);
      await p.screenshot({path:`${OUT}/film-f1.png`});
      await frames(p,6);const c1b=await p.evaluate(()=>JF.film);
      const D=(a,z)=>Math.round(Math.hypot(a[0]-z[0],a[1]-z[1],a[2]-z[2]));
      const CVD={deut:[[0.367322,0.860646,-0.227968],[0.280085,0.672501,0.047413],[-0.01182,0.04294,0.968881]],prot:[[0.152286,1.052583,-0.204868],[0.114503,0.786281,0.099216],[-0.003882,-0.048116,1.051998]]};
      const sim=(c,m)=>m.map(r=>Math.max(0,Math.min(255,r[0]*c[0]+r[1]*c[1]+r[2]*c[2]))),cvd={};for(const k in CVD)cvd[k]={toffee:D(sim(film,CVD[k]),sim(toffee,CVD[k])),bg:D(sim(film,CVD[k]),sim(bg,CVD[k]))};
      const isFace=c=>c[2]>c[0]+50&&c[2]>c[1]+60&&c[0]<150;
      ok(D(film,toffee)>=60&&D(film,bg)>=30&&film[2]>film[1]+10&&isFace(face)&&!isFace(toffee)&&Object.values(cvd).every(x=>x.toffee>=40&&x.bg>=20)&&c1.n===1&&c1.films===1&&c1.face===1&&c1.arrow>=6&&c1b.n===1&&c1b.arrow===c1.arrow,
        'the jelly film is drawn (pixels): a see-through jelly colour clearly different from the toffee shelf and the room background (also for colour-blind eyes, simulated); a dark violet line on the exit face; arrows and the sticky edge every frame',
        JSON.stringify({film,toffee,bg,face,cvd,c1,c1b}));
      // 預覽線：第 1 間第 1 下（往上穿過膜、落回膜的上面＝黏在出口那一面）。拉著不放時，膜正上方那一小塊（房間 x 60～110、y 266～297：
      //   預覽點的最高那一段＋落點的虛線圈；拖拉用的圈圈／把手在 x 150 以右、星星在 (130,240)、膜的出口面在 y 300，都不在這一塊裡）有東西；放回原點＝取消，那一塊就沒了。
      //   第一版量的是 (30,200)–(180,290) 那一大塊，結果量到的是拖拉的把手（不是預覽線），改小（0.12.0 寫測試時抓到）
      //   核心的預覽也穿過膜（膜上面有點、落點在膜上面）、不改真的狀態
      const box=await scr(p,60,266,50,31),L=await p.evaluate(()=>JF.layout),d=await p.evaluate(([a,pw])=>JF.pullFor(a,pw),ROUTES.f1[0]);
      const A0=await grab(p,box);
      await p.mouse.move(L.DRAG.x,L.DRAG.y);await p.mouse.down();for(let k=1;k<=8;k++)await p.mouse.move(L.DRAG.x+d.dx*k/8,L.DRAG.y+d.dy*k/8);
      await frames(p,4);const A=await grab(p,box);await frames(p,10);const A2=await grab(p,box);await p.screenshot({path:`${OUT}/film-f1-preview.png`});
      for(let k=7;k>=0;k--)await p.mouse.move(L.DRAG.x+d.dx*k/8,L.DRAG.y+d.dy*k/8);await p.mouse.up();await frames(p,5);
      const B=await grab(p,box),rel=await p.evaluate(()=>({l:JF.state.launches,mode:JF.state.mode})),shown=diff(A,B),steady=diff(A,A2),before=diff(A0,B);
      const core=await p.evaluate(([a,pw])=>{const C=JFCORE,room=C.buildRoom(C.ROOMS.find(r=>r.key==='f1')),st=C.newState(room),s0=JSON.stringify(st),r=a*Math.PI/180,pv=C.preview(st,room,Math.cos(r),Math.sin(r),pw,0);
        return {above:pv.pts.filter(q=>q[1]<300).length,end:pv.end&&[+pv.end.x.toFixed(1),+pv.end.y.toFixed(1)],same:JSON.stringify(st)===s0};},ROUTES.f1[0]);
      ok(shown>=15&&steady<=8&&before<=8&&rel.l===0&&rel.mode==='stuck'&&core.above>=3&&!!core.end&&core.end[1]<300&&core.same,'aiming up at the film: the preview goes through it and lands on top of it (pixels just above the film appear while pulling, steady while holding, gone after cancelling; the core preview has points above the film, ends above it and leaves the real state alone)',
        JSON.stringify({shown,steady,before,rel,core}));
      // 穿過去的那一下：每一幀記下漣漪
      await p.evaluate(()=>{window.__fr=[];(function g(){const f=JF.film;__fr.push([f.pass,f.ripples,f.ripple]);if(__fr.length<1500&&(JF.state.launches===0||JF.state.mode==='fly'))requestAnimationFrame(g);})();});
      await mouseShot(p,...ROUTES.f1[0]);await waitRest(p);const S=await p.evaluate(()=>window.__fr),pass=Math.max(...S.map(x=>x[0])),rip=S.filter(x=>x[1]>0&&x[2]>0).length;
      const after=await poll(p,()=>JF.film.ripples===0&&JF.film,null,4000);
      ok(pass===1&&rip>=1&&!!after&&after.pass===1&&p._errs.length===0,'passing through the film: one pass, a ripple drawn on the film for a moment, then it fades',JSON.stringify({frames:S.length,pass,rip,after,errs:p._errs}));});

    // 32g 聲音、文字、提示圈
    await safe('32g sound, texts, hint',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':OPEN9()}});await p.click('#bPlay');await toMapReady(p);
      await toRoom(p,0,'f1');const cnt=()=>p.evaluate(()=>{const c=(JFAUDIO.stats()||{counts:{}}).counts;return {ui:c.ui||0,launch:c.launch||0,stick:c.stick||0,wind:c.wind||0};});
      const k0=await cnt();await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.f1[0]);await waitRest(p);const k1=await cnt();const st=await p.evaluate(()=>({mode:JF.state.mode,y:JF.state.y,ny:JF.state.ny}));
      ok(k1.launch===k0.launch+1&&k1.ui===k0.ui+1&&k1.stick===k0.stick+1&&k1.wind===k0.wind&&st.mode==='stuck'&&st.ny===-1&&Math.abs(st.y-(300-14))<0.01,'jelly film sounds: one fling up through the film = launch + a soft ding when passing (ui) + stick when landing on top of it (the exit face catches you)',JSON.stringify({k0,k1,st}));
      const W=names=>p.evaluate(names=>{const c=document.createElement('canvas').getContext('2d');c.font='900 26px ui-rounded,system-ui,sans-serif';return Math.round(Math.max(...names.map(s=>c.measureText(s).width)));},names);
      const en=await p.evaluate(()=>[0,1,2,3,4,5].map(i=>ISLANDS.film.name(i))),wEn=await W(en);
      await p.click('#bMap');await toMapReady(p);await toggleLang(p);await poll(p,()=>document.documentElement.lang==='zh-Hant');
      const zh=await p.evaluate(()=>[0,1,2,3,4,5].map(i=>ISLANDS.film.name(i))),wZh=await W(zh);const cjk=/[\u3000-\u9fff\uff00-\uffef]/;
      ok(en.join('|')==='Up through|Sticky side|In and out|Ride the wind up|Button room|All the way round'&&zh.join('|')==='往上穿過去|黏黏的那一面|進去再出來|坐風上樓|開關小房間|繞一大圈'&&en.every(x=>!cjk.test(x))&&zh.every(x=>cjk.test(x))&&wEn<=336&&wZh<=336,
        'jelly film room names in en and zh-Hant (no CJK in English); the room title fits inside the walls (≤ 336 of 360 at the banner size)',JSON.stringify({en,zh,wEn,wZh}));
      await toggleLang(p);await poll(p,()=>document.documentElement.lang==='en');
      // 提示圈：同一間彈 5 次（第 1 間最多 4 下 → 用完按「重新開始」，第 5 下照算）；每一下往上小跳、落回地板
      await toRoom(p,0,'f1');const h0=await p.evaluate(()=>JF.hint);let n=0;
      for(let k=0;k<5;k++){if(k===4)await retry(p);await poll(p,()=>JF.state.mode==='stuck'&&!JF.out&&JF.flow==='play',null,10000);if(await p.evaluate(()=>JF.shoot(270,0.2)))n++;await waitRest(p);}
      const h1=await poll(p,()=>JF.hint,null,4000);await p.screenshot({path:`${OUT}/film-f1-hint.png`});
      ok(!h0&&n===5&&!!h1&&p._errs.length===0,'jelly film room 1: the hint ring comes after 5 flings in the same room',JSON.stringify({h0,n,h1,errs:p._errs}));});
  }

  // 33) 果凍膜島放上地圖（0.12.0）：第 9 座島、門檻 ★70
  //     a. 全新紀錄：第 9 座（最後一座）、名牌「🔒」、卡片「在鏡子島過 4 間」、JI.enter／JF.go 都進不去、jfgame.film 沒有寫；大按鈕帶你去彈彈島；★ 0/162（英／中）
  //     b. 差一間 → 開島：0.25.0 起九座島一起在第 49 節測
  //     c. 0.11.x 的紀錄（mapN 8）：★90 → 第一次打開地圖只慶祝果凍膜島（漂漂島、糖管島、鏡子島不再慶祝）、鏡頭移過去再回來；重新整理不再慶祝；★69 → 照鎖、不慶祝，記下 mapN 9
  //     d. 先跳到糖管島（放糖果門島的歌），再用滑鼠拖地圖捲過去、點果凍膜島：彈系的落地音效（stick）、音樂換成風車島的歌（0.12.0 不加新歌，見 history.md）、聲音真的有在排程；
  //        卡片名字／說明／房間磚、萊姆黃綠配色（字的對比照 0.9.0 的量法：不輸其他八座島裡最低的、而且 ≥4.5）；進第 1 間音樂照樣是風車島的歌
  //     e. 地圖上的裝飾（讀畫素）：只有果凍膜島有淡紫的果凍膜＋萊姆黃綠的島面
  //     f. 極端螢幕（280 寬、平板、橫向）：捲到果凍膜島時島整顆在畫面裡（不被卡片蓋住）、名牌在畫面裡、不跟別的名牌重疊；點得到、卡片名字不被切掉
  {
    // 每一小節包在 safe() 裡：丟例外 → 記成 FAIL、收掉還開著的分頁，接著跑下一小節（第 25、27、30 節同一招；故意弄壞時不會整支當掉）
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const LOOKS_ALL={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1},LOOKS56={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1};
    const FLS=o=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
    const LPS=a=>JSON.stringify({v:1,plays:9,sec:600,rooms:a.map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:b?2:0,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:9,pen:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const FL72=FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]));
    const FL68=FLS({...all3([...SETS.fling,...SETS.wind,...SETS.door,'c1','c2','c3','c4']),c5:2});   // 22×3＋2＝★68；再加糖管島第 1 間 ★1＝★69；餅乾島第 5 間（c5）補成三星＝★70
    const PIPE1=FLS({p1:1});
    const HUBF=o=>JSON.stringify({v:1,at:'fling',opened:9,pick:['fling'],hops:12,cleared:{},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1},seen:{},got:{},hat:'',mapN:10,...o});   // 0.13.0：mapN 9 → 10（★90 的紀錄用 mapN 9 會先慶祝手牽手島）
    const OPEN9=o=>JSON.stringify({...JSON.parse(HUB_OPEN),mapN:9,...o});
    const cardInfo=p=>p.evaluate(()=>({name:document.getElementById('cName').textContent,how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,isl:document.getElementById('card').dataset.isl,
      locked:document.getElementById('card').classList.contains('locked'),t:[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''),
      pill:document.querySelector('#iFilm .pill i').textContent,pname:document.querySelector('#iFilm .pill b').textContent,rn:document.getElementById('rN').textContent}));
    const hubSave=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('jfgame.hub')));
    const inV=(p,id)=>p.evaluate(([id,s])=>new Function('id','return ('+s+')(id)')(id),[id,INVIEW.toString()]);
    const pal=p=>p.evaluate(()=>{const hex=s=>{s=s.trim();if(s[0]==='#'){const h=s.length===4?s.slice(1).split('').map(x=>x+x).join(''):s.slice(1);return [0,2,4].map(i=>parseInt(h.substr(i,2),16));}return s.match(/[\d.]+/g).slice(0,3).map(Number);};
      const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);});return 0.2126*r+0.7152*g+0.0722*b;},cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
      const out={},d=document.createElement('div');document.body.appendChild(d);
      for(const id of ['sea','fling','loop','wind','door','cookie','drift','pipe','mirror','film']){d.dataset.isl=id;const S=getComputedStyle(d),v=k=>hex(S.getPropertyValue(k));
        out[id]={sh1:S.getPropertyValue('--sh1').trim(),rgb:v('--sh1'),txt1:+cr(v('--txt'),v('--sh1')).toFixed(2),txt2:+cr(v('--txt'),v('--sh2')).toFixed(2),note:+cr(v('--note'),v('--sh2')).toFixed(2),ink:+cr(v('--ink'),v('--b1')).toFixed(2)};}
      d.remove();return {out,card:getComputedStyle(document.getElementById('card')).getPropertyValue('--sh1').trim()};});

    // 33a 全新紀錄
    await safe('33a fresh save',async()=>{const p=await open(b,{width:412,height:915},'');const sub=await p.textContent('#tSub');await p.click('#bPlay');await toMapReady(p);
      const m=await p.evaluate(()=>({gate:JI.rule.rooms+JI.rule.after('film'),lk:JI.locked('film'),ids:JI.layout.ids.join(),btns:document.querySelectorAll('.isl-btn').length}));
      await p.evaluate(()=>{JI.enter('film',0);JF.go(0,'film');});await frames(p,10);const refused=await p.evaluate(()=>({cur:JI.cur,flow:JI.flow,film:localStorage.getItem('jfgame.film')}));
      if(refused.cur){await p.evaluate(()=>document.getElementById('bMap').click());await toMapReady(p);}   // 沒擋住（壞掉時）：先回地圖，後面照樣量、照樣記 FAIL
      await hop(p,'film');const c=await cardInfo(p);await p.screenshot({path:`${OUT}/film-map-locked.png`});
      await p.click('#cGo');const back=await poll(p,()=>JI.flow==='map'&&JI.at!=='film'&&JI.at,null,4000);
      const q=await open(b,{width:412,height:915},'?lang=zh-Hant');const subZh=await q.textContent('#tSub');await q.click('#bPlay');await toMapReady(q);await hop(q,'film');const cz=await cardInfo(q);
      ok(m.gate==='4mirror'&&m.lk&&m.ids==='fling,loop,wind,door,cookie,drift,pipe,mirror,film,buddy'&&m.btns===10&&refused.cur===null&&refused.flow==='map'&&refused.film===null&&c.isl==='film'&&c.locked&&c.pill==='🔒'&&c.name==='Jelly Film Island'&&c.how===LOCKHOW('Mirror Island',0)&&c.go==='Go to Fling Island'&&c.rn==='★ 0/180'&&back==='fling'
        &&cz.name==='果凍膜島'&&cz.how===LOCKHOWZ('鏡子島',0)&&cz.pill==='🔒'&&['果凍膜島','果凍膜'].includes(cz.pname)&&cz.go==='去彈彈島'&&cz.rn==='★ 0/180'&&sub==='10 islands · 60 rooms'&&subZh==='10 座島 · 60 個房間'&&p._errs.length===0&&q._errs.length===0,
        'fresh save: Jelly Film Island is the 9th island, locked behind Mirror Island (pill, card, JI.enter and JF.go refused, nothing saved); the big button takes you to Fling Island; ★ 0/180; subtitle 10 islands · 60 rooms (en / zh-Hant; 0.13.0)',JSON.stringify({sub,subZh,m,refused,c,back,cz}));});

    // 33b「門檻差一點 → 到了」：0.25.0 起開島改成「前一座過 4 間」，九座島一起在第 49 節測

    // 33c 0.11.x 的紀錄（mapN 8）
    await safe('33c 0.11.x saves',async()=>{const hub=HUBF({mapN:8,opened:30,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},got:LOOKS_ALL,seen:LOOKS_ALL,hat:'crown'});
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':hub}});
      // 0.13.0：v0 改用 27c 的量法（在按「開始」的點擊處理裡記，flow 要已經是 map）。10 座島之後鏡頭的目標更下面：果凍膜島從 0.12.0 的第 40～42 幀進畫面，變成第 9～10 幀（在頁面裡逐幀量的，isle10-design/v0probe.js），toMapReady 回來之後才讀，負載下會讀到 true。
      await p.evaluate(s=>{const f=new Function('id','return ('+s+')(id)');document.getElementById('bPlay').addEventListener('click',()=>{window.__v0={flow:JI.flow,film:f('film'),y:JI.cam.y};});},INVIEW.toString());
      await p.click('#bPlay');await toMapReady(p);const V0=await p.evaluate(()=>window.__v0||null),v0=!V0||V0.flow!=='map'||V0.film;
      const ce=await poll(p,()=>JI.cele&&{q:JI.celeQ.map(c=>c.id+':'+c.kind).join(),fresh:JI.fresh.join(),total:JI.total()},null,4000);
      const seen=await poll(p,([s])=>JI.cele&&JI.cele.id==='film'&&new Function('id','return ('+s+')(id)')('film')&&{y:JI.cam.y,max:JI.cam.max},[INVIEW.toString()],4000);
      const h1=await hubSave(p);const done=await poll(p,([s])=>!JI.cele&&new Function('id','return ('+s+')(id)')('fling'),[INVIEW.toString()],16000);   // 0.13.0：兩座新島 → 16 秒
      ok(!!ce&&ce.q==='film:open'&&ce.fresh==='film,buddy'&&ce.total===90&&!v0&&!!seen&&seen.y>0&&h1.mapN===10&&h1.unlocked.film===1&&h1.unlocked.buddy===1&&h1.unlocked.mirror===1&&h1.unlocked.pipe===1&&h1.unlocked.drift===1&&!!done&&p._errs.length===0,
        '0.11.x save (mapN 8, ★90): the first map celebrates only the new Jelly Film Island (and, since 0.13.0, Buddy Island; Drift, Pipe and Mirror Island are not celebrated again); the camera moves down to show it, then back to the hero',JSON.stringify({v0:V0,ce,seen,mapN:h1.mapN,unl:h1.unlocked}));
      await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await frames(p,30);
      const r2=await p.evaluate(()=>({cele:JI.cele,q:JI.celeQ.length,lk:JI.locked('film')}));
      ok(!r2.cele&&r2.q===0&&!r2.lk&&p._errs.length===0,'after reload: Jelly Film Island is open and not celebrated again',JSON.stringify(r2));
      const q=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL68,'jfgame.pipe':PIPE1,'jfgame.hub':HUBF({mapN:8,cleared:{fling:1,wind:1,door:1},got:LOOKS56,seen:LOOKS56})}});
      await q.click('#bPlay');await toMapReady(q);await frames(q,20);const r4=await q.evaluate(()=>({total:JI.total(),lk:JI.locked('film'),cele:JI.cele,q:JI.celeQ.length}));const h4=await hubSave(q);
      ok(r4.total===69&&r4.lk&&!r4.cele&&r4.q===0&&h4.mapN===10&&!h4.unlocked.film&&!h4.unlocked.buddy&&q._errs.length===0,'0.11.x save (mapN 8) at ★69: Jelly Film Island stays locked, no celebration; the hub now remembers the 10-island map (0.13.0)',JSON.stringify({r4,mapN:h4.mapN}));});

    // 33d 跳過去、聲音、卡片、配色
    await safe('33d hop, music, card',async()=>{const hub=HUBF({opened:30,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1},got:LOOKS_ALL,seen:LOOKS_ALL,hat:'crown'});
      const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':hub}});
      await p.click('#bPlay');await toMapReady(p);await frames(p,10);
      // 先跳到糖管島（彈系引擎放糖果門島的歌）
      await hop(p,'pipe');const pp=await poll(p,()=>JFAUDIO.theme==='door'&&(JFAUDIO.stats()||{}).state==='running'&&JFAUDIO.theme,null,6000);
      const sea=await p.evaluate(()=>{const cv=document.getElementById('cv');for(let y=JI.cam.top+40;y<JI.cam.bottom-20;y+=6)for(const x of [innerWidth/2,innerWidth/2-24,innerWidth/2+24])if(document.elementFromPoint(x,y)===cv)return {x,y};return null;});
      const max=await p.evaluate(()=>JI.cam.max);
      if(sea){await p.mouse.move(sea.x,sea.y);await p.mouse.down();for(let k=1;k<=10;k++)await p.mouse.move(sea.x,sea.y-k*(max+40)/10);await p.mouse.up();}
      const vis=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('film'),[INVIEW.toString()],3000);
      const cnt=()=>p.evaluate(()=>{const g=(GLAUDIO.stats()||{counts:{}}).counts,f=(JFAUDIO.stats()||{counts:{}}).counts;return {touch:g.touch||0,gStick:g.stick||0,stick:f.stick||0};});
      const a0=await cnt();await p.click('#iFilm');const landed=await poll(p,()=>JI.flow==='map'&&JI.at==='film',null,4000);await frames(p,3);const a1=await cnt();
      const mus=await poll(p,()=>{const s=JFAUDIO.stats();return s&&s.theme==='wind'&&s.state==='running'&&s;},null,6000);const n0=mus&&mus.scheduled;
      const n1=(await poll(p,n0=>{const s=JFAUDIO.stats();return s&&s.scheduled>n0&&s.scheduled;},n0||0,10000))||await p.evaluate(()=>JFAUDIO.stats().scheduled),au=await p.evaluate(()=>JI.audio());
      const sw=mus?mus.switchLog.map(s=>s.from+'>'+s.to).join():'';
      ok(pp==='door'&&!!sea&&max>0&&!!vis&&!!landed&&a1.stick===a0.stick+1&&a1.touch===a0.touch&&a1.gStick===a0.gStick&&!!mus&&mus.musicOn&&/door>wind$/.test(sw)&&n1>n0&&au.film.state==='running'&&au.mirror.state!=='running'&&p._errs.length===0,
        'hop to Pipe Island (Candy Door song), then drag the map down to Jelly Film Island and tap it: the fling engine\'s landing sound (stick, not touch); the music switches to the Windmill Island song (no new song in 0.12.0) and keeps scheduling notes',
        JSON.stringify({pp,sea,max,vis:!!vis,a0,a1,theme:mus&&mus.theme,sw,n0,n1,au:au.film,errs:p._errs}));
      const c=await cardInfo(p);await p.screenshot({path:`${OUT}/film-card.png`});const P=await pal(p);
      const D=P.out.film,others=['fling','loop','wind','door','cookie','drift','pipe','mirror'].map(k=>P.out[k]),minOf=k=>Math.min(...others.map(o=>o[k]));
      // 萊姆黃綠：綠 > 紅 > 藍，而且紅比藍多很多（糖管島的青蘋果綠紅比藍少；餅乾島的金黃紅比綠多）
      const palOK=P.card===D.sh1&&D.sh1!==P.out.sea.sh1&&others.every(o=>o.sh1!==D.sh1)&&D.rgb[1]>D.rgb[0]+10&&D.rgb[0]>D.rgb[2]+40&&['txt1','txt2','note','ink'].every(k=>D[k]>=minOf(k)&&D[k]>=4.5);
      ok(c.isl==='film'&&!c.locked&&c.name==='Jelly Film Island'&&c.how==='Fly through jelly film one way — the other side is sticky'&&c.t==='N_____'&&c.go==='Play room 1'&&c.pill==='★ 0/18'&&c.rn==='★ 90/180'&&palOK&&p._errs.length===0,
        'Jelly Film Island card: name, how-to, 6 room tiles (room 1 next), its own lime colours on the card; text contrast ≥4.5 and at least as good as the lowest of the other eight islands',
        JSON.stringify({c,card:P.card,film:D,min:Object.fromEntries(['txt1','txt2','note','ink'].map(k=>[k,minOf(k)])),sea:P.out.sea.sh1}));
      await p.click('#cGo');await poll(p,()=>JI.cur==='film'&&JF.key==='f1'&&JF.flow==='play');await p.waitForTimeout(800);const inRoom=await p.evaluate(()=>{const s=JFAUDIO.stats();return {theme:s.theme,state:s.state,isl:document.body.dataset.isl};});
      ok(inRoom.theme==='wind'&&inRoom.state==='running'&&inRoom.isl==='film'&&p._errs.length===0,'inside a jelly film room the Windmill Island song keeps playing',JSON.stringify({inRoom,errs:p._errs}));});

    // 33e 地圖上的裝飾（讀畫素）：每座島的島面（橢圓）裡，「淡紫的果凍膜」「萊姆黃綠的島面」各佔多少
    await safe('33e map decoration',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':OPEN9()}});await p.click('#bPlay');await toMapReady(p);await frames(p,5);
      const R={};
      for(const id of ISLES){await p.evaluate(id=>JI.camTo(id),id);await frames(p,3);
        R[id]=await p.evaluate(id=>{const cv=document.getElementById('cv'),k=cv.width/innerWidth,P=JI.layout.pos[id],IR=JI.layout.IR;
          const x0=Math.round((P.x-IR*0.75)*k),y0=Math.round((P.y-IR*0.6)*k),W=Math.round(IR*1.5*k),Hh=Math.round(IR*0.95*k),d=cv.getContext('2d').getImageData(x0,y0,W,Hh).data;let film=0,top=0,n=0;
          for(let j=0;j<Hh;j++)for(let i=0;i<W;i++){const dx=(i/k-IR*0.75)/(IR*0.75),dy=(j/k-IR*0.5)/(IR*0.5);if(dx*dx+dy*dy>1)continue;n++;const o=(j*W+i)*4,r=d[o],g=d[o+1],bb=d[o+2];
            if(bb>=235&&r>=170&&r<=225&&g>=160&&g<=205&&bb-g>=50&&r-g>=5)film++;
            if(r>=215&&g>=228&&bb>=100&&bb<=180&&g-bb>=70&&r-bb>=60&&g>=r)top++;}
          return {film:+(film/n*100).toFixed(1),top:+(top/n*100).toFixed(1)};},id);}
      await p.evaluate(()=>JI.camTo('film'));await frames(p,3);await p.screenshot({path:`${OUT}/film-map-deco.png`});
      const others=ISLES.filter(k=>k!=='film');
      ok(R.film.film>=1&&R.film.top>=40&&others.every(k=>R[k].film<=0.3&&R[k].top<=3)&&p._errs.length===0,
        'Jelly Film Island has its own look on the map: a lilac jelly film on a lime top; no other island has the lilac film or the lime top',JSON.stringify(R));});

    // 33f 極端螢幕
    await safe('33f extreme screens',async()=>{const rows=[],bad=[];
      for(const [nm,w,h] of [['w280',280,653],['tablet',820,1180],['landscape',915,412]]){
        const p=await open(b,{width:w,height:h},'',{seed:{'jfgame.hub':OPEN9()}});await p.click('#bPlay');await toMapReady(p);
        await p.evaluate(()=>JI.camTo('film'));await frames(p,4);
        const r=await p.evaluate(([s])=>{const f=new Function('id','return ('+s+')(id)'),R=e=>{const q=e.getBoundingClientRect();return {left:q.left,top:q.top,right:q.right,bottom:q.bottom};};
          const pill=R(document.querySelector('#iFilm .pill')),card=R(document.getElementById('card')),pills=[...document.querySelectorAll('.isl-btn:not(#iFilm) .pill')].map(R).filter(q=>q.bottom>0&&q.top<innerHeight);
          const ov=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
          return {inV:f('film'),pillIn:pill.left>=-0.5&&pill.top>=-0.5&&pill.right<=innerWidth+0.5&&pill.bottom<=innerHeight+0.5,pillCard:ov(pill,card),pillPill:pills.some(q=>ov(q,pill)),IR:JI.layout.IR};},[INVIEW.toString()]);
        const hopped=await hop(p,'film')&&await poll(p,()=>JI.at==='film'&&JI.flow==='map',null,4000);
        const nm2=await p.evaluate(()=>{const e=document.getElementById('cName');return {t:e.textContent,fit:e.scrollWidth<=e.clientWidth+1};});
        rows.push(`${nm}: IR ${r.IR} in view ${r.inV} pill ${r.pillIn?'in':'OUT'}${r.pillCard?' UNDER CARD':''}${r.pillPill?' OVERLAPS':''} hop ${!!hopped} name "${nm2.t}" ${nm2.fit?'fits':'CLIPPED'}`);
        if(!r.inV||!r.pillIn||r.pillCard||r.pillPill||!hopped||nm2.t!=='Jelly Film Island'||!nm2.fit||p._errs.length)bad.push(nm);
        await p.screenshot({path:`${OUT}/film-map-${nm}.png`});await p.context().close();}
      ok(bad.length===0,'extreme screens (280 wide, tablet, landscape): scrolled to Jelly Film Island it is whole on screen (not under the card), its pill is on screen and overlaps no other pill; tapping it lands there and the card name fits',JSON.stringify({rows,bad}));});
  }

  // 34) 換歌那一拍要的好幾個音，不在同一個工作裡一口氣當場算完（jelly 0.11.2；32、33 留給第 9 座島）。
  //     以前：換到餅乾島，前奏第一格要四個音（低音 b41＋電鋼琴 h57 h60 h64）。預先算音雖然一要求就排、排最前面，但一片 3 ms、片與片空 8 ms、跳島中先停，
  //       下一拍之前常常算不完 → 25 ms 排程計時器在同一個工作裡當場一口氣算完（測試組 12/21 第 28 節 trace：節流 4 倍 CPU 53～73 ms）。
  //       引擎的 demandMs 是「一個音」的最大值，所以第 28 節舊的量法看不到「同一個工作好幾個音」。
  //     現在：要求換島那一刻，新歌第一格的音放進急件清單（warm.uj）；排程器碰到還沒算好的音先記著（warm.defer），照原本的時間等急件工作一片一片算好再放，
  //       快來不及才當場算（warm.forced）——一個工作最多當場算一個音（warm.burst＝一個 tick／急件工作當場算的最多幾個）。
  //     量的是引擎自己數的東西（跟機器快慢無關）、a～d 不節流：
  //     a. 要求的那一刻（JF.go 回來、還沒換歌）：餅乾島第一格還沒算好的三個電鋼琴音已經在急件清單（uj＝3；低音 b41 在開機那一批裡，已經算好）
  //     b. 預先算音暫停（JFAUDIO.busy(true)，跟跳島中一樣）到換過去之後第 2 小節的第一格也排了：換歌那一拍、第 2 小節第一格（兩個新的電鋼琴音 h67 h70）都要用還沒算好的音——
  //        每一個工作（25 ms 排程計時器、急件工作、音效）最多當場算一個音（PRE_MARK 包住每一個工作數 warm.demand 的增加，舊版也量得到；引擎自己數的 burst ≤ 1）——這兩條什麼情況都要過；
  //        排程器真的把音記著等（defer ≥ 2）、急件每片 ≤ 16384＋1024 個取樣（當場算的那個音不算在片裡）、沒有音晚放（lateN 0）、沒有「快來不及只好當場算」（forced 0：
  //        這裡不節流，急件工作幾十 ms 就算完三個音，離下一拍再近也來得及）——整台機器 CPU 滿了（閒置 < 25%，同第 24h／28 節的 PRE_BUSY）時 lateN、forced 只記錄
  //        （照估計的速度快來不及就當場算，是保險、不是 bug；那時一個工作也只當場算一個，就是 e 釘住的）
  //        量的工具也驗：包住的工作記到的當場算加起來＝引擎數的 demand（沒漏掉別條路）
  //     c. 換歌那一拍放的音跟以前一樣：switchLog 的換歌時間 T 開始的正好是四個音——長度 floor(sr×0.95)（低音）＋floor(sr×1.1)×3（電鋼琴），
  //        時間 T、T、T+0.005、T+0.010（AudioBufferSourceNode.start 的參數）；叫 start 的那一刻音訊時鐘還沒走到那個時間（沒有晚放；CPU 滿了只記錄）
  {
    const STARTS=`window.__ST=[];window.__STon=false;(()=>{const os=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(w,...a){try{if(window.__STon&&this.buffer)window.__ST.push([w,this.buffer.length,this.buffer.sampleRate,this.context.currentTime]);}catch(e){}return os.call(this,w,...a);};})();`;
    const p=await open(b,{width:412,height:915},'?dev=1',{unlock:true,init:STARTS});
    await PRE_MARK(p,'JFAUDIO',['sfx','stretch']);   // 開機前裝（25 ms 計時器、急件的 MessageChannel 都是開始之後才建）
    await p.click('#bPlay');await toMapReady(p);
    const idle=await poll(p,()=>{const s=JFAUDIO.stats();return s&&s.warm&&s.warm.left===0&&{theme:s.theme,uj:s.warm.uj};},null,90000);   // 開機那一批先算完
    const c0=PRE_CPU();
    const at=await p.evaluate(()=>{JFAUDIO.busy(true);JFAUDIO.warmReset();PRE_ON();window.__STon=true;const b0=JFAUDIO.stats().bars;JF.go(0,'cookie');const s=JFAUDIO.stats();
      return {b0,theme:s.theme,pending:s.pending,uj:s.warm.uj,left:s.warm.left};});
    // 等：換到餅乾島、之後又排了兩個小節線（第 1、2 小節的第一格），PQ 跟急件清單都清空（上限 30 秒，等多久不是門檻）
    const w=await poll(p,b0=>{const s=JFAUDIO.stats(),L=s.switchLog,e=L[L.length-1];if(!(e&&e.to==='cookie'&&s.theme==='cookie'&&s.bars>=b0+2&&!s.warm.pq&&!s.warm.uj))return null;   // 舊版沒有 pq／uj（undefined）＝不用等
      PRE_OFF();window.__STon=false;JFAUDIO.busy(false);return {T:e.t,warm:s.warm,late:s.late,skipped:s.skipped,maxd:window.PRE_MAXD,sumd:window.PRE_SUMD,st:window.__ST.slice()};},at.b0,30000);
    const c1=PRE_CPU(),cpu=PRE_BUSY(c0,c1);
    if(!w)await p.evaluate(()=>{window.__STon=false;JFAUDIO.busy(false);});
    ok(!!idle&&at.theme!=='cookie'&&at.pending==='cookie'&&at.uj===3,'the moment Cookie Island is asked for, the three not-yet-rendered notes of its first beat are already in the urgent list (before the song switches on the next beat)',JSON.stringify({idle,at}));
    const W=w&&w.warm,tool=!!w&&w.sumd===W.demand,clean=!!W&&W.lateN===0&&W.forced===0;
    ok(!!W&&W.defer>=2&&W.uSlices>0&&W.uMaxN>0&&W.uMaxN<=16384+1024&&w.maxd<=1&&W.burst<=1&&tool&&(clean||cpu.busy),
      'switching songs while pre-rendering is paused: no task renders more than one note on demand; notes not ready wait in order and are rendered in short urgent slices (≤16384+1024 samples), none starts late or has to be rendered on demand (CPU not full)',
      JSON.stringify({W:W&&{defer:W.defer,urg:W.urg,uSlices:W.uSlices,uMaxN:W.uMaxN,uMaxMs:+(W.uMaxMs||0).toFixed(1),forced:W.forced,lateN:W.lateN,lateMs:+(W.lateMs||0).toFixed(1),burst:W.burst,demand:W.demand,demandN:W.demandN,rate:W.rate,slices:W.slices},
        maxPerTask:w&&w.maxd,marked:w&&w.sumd,tool,clean,cpu,late:w&&w.late,skipped:w&&w.skipped}));
    let F=null;
    if(w){const T=w.T,sr=(w.st[0]||[0,0,44100])[2],X=w.st.filter(x=>x[0]>=T-0.001&&x[0]<=T+0.02).map(x=>({dt:Math.round((x[0]-T)*1e4)/10,n:x[1],early:+((x[0]-x[3])*1000).toFixed(1)})).sort((a,b)=>a.dt-b.dt||a.n-b.n);
      const want=[{dt:0,n:Math.floor(sr*0.95)},{dt:0,n:Math.floor(sr*1.1)},{dt:5,n:Math.floor(sr*1.1)},{dt:10,n:Math.floor(sr*1.1)}].sort((a,b)=>a.dt-b.dt||a.n-b.n);
      F={sr,got:X,want,same:X.length===4&&X.every((x,i)=>x.dt===want[i].dt&&x.n===want[i].n),onTime:X.every(x=>x.early>=0)};
      // 整台 CPU 滿了：來不及的音晚一點放（引擎的保險，lateN 有記；12/25 閒置 0% 時晚了 47 ms），不會落在 T～T+20 ms 裡 → 少的那幾個要真的在 1 秒內晚放出來（start 的時間＝當下的音訊時鐘），長度也要對；不見了照樣是紅的
      const miss=want.slice(),over=X.filter(x=>{const i=miss.findIndex(m=>m.dt===x.dt&&m.n===x.n);if(i>=0)miss.splice(i,1);return i<0;}).map(x=>x.n);
      over.push(...w.st.filter(x=>x[0]>T+0.02&&x[0]<T+1&&x[0]-x[3]<0.003).map(x=>x[1]));F.lateOk=miss.length>0&&miss.every(m=>{const i=over.indexOf(m.n);if(i>=0)over.splice(i,1);return i>=0;});}
    ok(!!F&&(F.same&&F.onTime||cpu.busy&&(F.same||F.lateOk)),'the first beat after the switch is the same four notes at the same times as before (bass at T, electric piano at T, T+5 ms, T+10 ms), each started before its time (CPU not full)',JSON.stringify({F,cpu}));
    //     f.（製作人整合 0.11.2 時補）記著等過的音，照原本的時間放：第 2 小節第一格（h67 h70，b 的情況下一定是記著等、急件算好才放）跟離線算圖（render：不經過 tick、不會等）
    //        的同一格一模一樣（離小節線的位移到 0.1 ms、取樣數）。叫 start 時已經晚了的音（start 的時間＝當下的音訊時鐘）只數個數、不比時間——CPU 沒滿時不能有。
    //        為什麼要這一項：c 只看換歌那一拍，急件常常在換歌前就算好，那幾個音根本沒經過「記著等」。整合時把「等過的音晚 30 ms 放」弄壞，c 兩次只抓到一次。
    let G=null;
    if(w){const L=await p.evaluate(async()=>{const s=JFAUDIO.stats(),BAR=s.barLen,m={idle:!!s.idle,reed:!!s.reed,calm:!!s.calm};window.__ST=[];window.__STon=true;
        try{await JFAUDIO.render(0.05+BAR+0.6,{theme:'cookie',segs:[{until:0.05+BAR+0.6,...m}]});}finally{window.__STon=false;}return {BAR,m,st:window.__ST.slice()};});
      const pick=(S,t0)=>S.filter(x=>x[0]>=t0-0.001&&x[0]<=t0+0.02).map(x=>({dt:Math.round((x[0]-t0)*1e4)/10,n:x[1],late:Math.abs(x[0]-x[3])<0.001})).sort((a,b)=>a.dt-b.dt||a.n-b.n);
      const o0=Math.min(...L.st.map(x=>x[0])),want=pick(L.st,o0+L.BAR).map(({dt,n})=>({dt,n})),got=pick(w.st,w.T+L.BAR),bag=want.map(x=>x.dt+':'+x.n);
      const match=got.filter(x=>!x.late).every(x=>{const i=bag.indexOf(x.dt+':'+x.n);if(i<0)return false;bag.splice(i,1);return true;});
      G={BAR:L.BAR,mode:L.m,want,got,late:got.filter(x=>x.late).length,same:want.length>=2&&got.length===want.length&&match};}
    ok(!!G&&G.same&&(G.late===0||cpu.busy),'notes that had to wait for their render still start at their original times: the second bar\'s first beat matches an offline render exactly (none late, CPU not full)',JSON.stringify({G,cpu}));
    ok(p._errs.length===0,'no errors while switching songs with pre-rendering paused',JSON.stringify(p._errs));
    await p.context().close();
  }
  //     e. 最壞的情況（決定性）：急件工作一直輪不到（把引擎 MessageChannel 的訊息先扣著＝主執行緒被別的工作佔住、要求完馬上就換歌），預先算音也停著（busy）
  //        → 換歌那一拍、第 2 小節第一格要的音全部只能「快來不及才當場算」。開機那一批算完才節流 4 倍：引擎估的合成速度是沒節流時量的，
  //        當場算一個音實際花的時間比估的長 → 算完一個，下一個一定也快來不及——以前的做法（同一個工作把快來不及的全算完）在這裡一定會一個工作算兩個以上（0.11.2 初版量到 3 個、66 ms）。
  //        要過：真的走了當場算（forced ≥ 2）、每個工作最多一個（引擎的 burst ≤ 1、PRE_MARK 每個工作數到的 ≤ 1）、量的工具對得上、沒有錯誤。
  //        這一段不看準不準時：急件工作被扣著，一個 tick（25 ms 一次）只算一個，後面的音可能晚放——正常情況急件工作會緊接著算（b、c 看準時）
  {
    const HOLD=`window.__HOLDPM=false;window.__PMQ=[];(()=>{const op=MessagePort.prototype.postMessage;MessagePort.prototype.postMessage=function(...a){if(window.__HOLDPM){window.__PMQ.push([this,a]);return;}return op.apply(this,a);};
      window.__PMFLUSH=()=>{window.__HOLDPM=false;const q=window.__PMQ.splice(0);q.forEach(([pt,a])=>op.apply(pt,a));return q.length;};})();`;
    const p=await open(b,{width:412,height:915},'?dev=1',{unlock:true,init:HOLD});
    await PRE_MARK(p,'JFAUDIO',['sfx','stretch']);
    await p.click('#bPlay');await toMapReady(p);
    const idle=await poll(p,()=>{const s=JFAUDIO.stats();return s&&s.warm&&s.warm.left===0&&{theme:s.theme,rate:s.warm.rate};},null,90000);
    const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});const c0=PRE_CPU();
    const at=await p.evaluate(()=>{JFAUDIO.busy(true);JFAUDIO.warmReset();PRE_ON();window.__HOLDPM=true;const b0=JFAUDIO.stats().bars;JF.go(0,'cookie');const s=JFAUDIO.stats();
      return {b0,theme:s.theme,pending:s.pending,uj:s.warm.uj};});
    const w=await poll(p,b0=>{const s=JFAUDIO.stats(),L=s.switchLog,e=L[L.length-1];if(!(e&&e.to==='cookie'&&s.theme==='cookie'&&s.bars>=b0+2&&!s.warm.pq))return null;   // 舊版沒有 pq＝不用等
      PRE_OFF();const held=window.__PMQ.length;window.__PMFLUSH();JFAUDIO.busy(false);return {warm:s.warm,held,late:s.late,maxd:window.PRE_MAXD,sumd:window.PRE_SUMD};},at.b0,60000);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});const cpu=PRE_BUSY(c0,PRE_CPU());
    if(!w)await p.evaluate(()=>{window.__PMFLUSH();JFAUDIO.busy(false);});
    const W=w&&w.warm,tool=!!w&&w.sumd===W.demand;
    ok(!!idle&&at.pending==='cookie'&&!!W&&W.forced>=2&&W.burst<=1&&w.maxd<=1&&tool&&p._errs.length===0,
      'worst case (urgent work never gets a turn, pre-rendering paused, CPU throttled 4×): the notes the switch needs are rendered on demand, but never more than one per task',
      JSON.stringify({idle,at,W:W&&{defer:W.defer,forced:W.forced,burst:W.burst,urg:W.urg,uSlices:W.uSlices,lateN:W.lateN,lateMs:+(W.lateMs||0).toFixed(1),demand:W.demand,demandN:W.demandN,demandMs:+(W.demandMs||0).toFixed(1),rate:W.rate},
        held:w&&w.held,maxPerTask:w&&w.maxd,marked:w&&w.sumd,tool,cpu,late:w&&w.late,errs:p._errs}));
    await p.context().close();
  }

  // 42) 急件清單的順序、木琴猜「現在的和弦」（測試組補洞：01-team 第 25 條。0.15.1 整合時製作人弄壞兩種，第 39、34 節都沒抓到；放在 34 後面＝同一條急件清單）
  //     a. 換歌＋跳島：落地的 stick 要用的音（重擊、黏住、木琴）排在新歌第一格的音後面（0.15.1 的 E.prep 用 push：新歌第一格下一拍就要響）。
  //        弄壞成「排最前面」（UJ.unshift）時，第 34 節只數「當場算了幾個」、第 39 節只看落地，都看不到順序——新歌第一格會晚三個音的計算時間（節流 4 倍約 40 ms）。
  //        情境：英雄在彈彈島、引擎在跑、開機那一批停著（重擊／黏住／木琴都還沒算），真的點餅乾島（換歌＋落地都要排急件）。
  //        決定性（不靠機率）：點之前先停住 25 ms 排程計時器（init script 包 setInterval；停著＝不排新的格、PQ 不會再進東西、也不會「快來不及只好當場算」），
  //        等 PQ／急件清單清空才點；之後只有急件工作在算、一個接一個照清單的順序 → 算完的順序（引擎 put 的 createBuffer）＝急件清單的順序。
  //        開機那一批從頭停著（開始前 busy(true)，再包 JFAUDIO.busy 釘住：hub 落地時的 busy(false) 也當成 true），不靠時機。
  //        用 buffer 長度分辨：重擊 floor(sr×0.25)、黏住 floor(sr×0.24)、木琴照 S_marimba 的長度（60～98 每個音一種長度）＝落地的音；其他＝新歌的音
  //        （餅乾島第一格：低音 floor(sr×0.95)、電鋼琴 floor(sr×1.1)；跟木琴的長度都不一樣）。
  //        要過：prep 之後、落地之前算完的音，第一個是新歌的音、新歌的音全部在落地的音前面；落地前急件清單已經清空的話，新歌的音個數＝prep 前清單裡的個數、落地的音 ≥ 2 個。
  //        CPU 滿了、落地之前一個都還沒算完才只記錄（同 39b 的規則）。
  //     b. 同一首歌的兩座島互跳（糖果門 → 糖管：不換歌、引擎在跑、開機那一批釘住停著）：木琴的候選要有「現在的和弦」。
  //        chordsAhead 從排程器的位置往前走（排程器領先現在約 0.13 秒），落地（0.75 秒後）還在現在這個和弦裡的話，只有「現在的和弦」那個候選對得上。
  //        弄壞成不放現在的和弦時第 39 節看不到：39 測的都是冷引擎（還沒有現在的和弦）或換歌（落地在新歌裡）。
  //        決定性：時間點照歌的資料算（JFAUDIO._themes＋stats() 的 startShift.at／barLen：起點、小節長、這首歌從第幾小節循環；不換歌、跳小節也照時間對齊），
  //        挑「這個小節後半的和弦」跟「下一小節第一個和弦」木琴音不一樣的那一刻，在頁面裡照音訊時鐘等到和弦剛換（0.005～0.1 秒後）才叫 JI.hopTo（＝點島的 onclick；39 是真的點）。
  //        落地後驗情境真的發生：真的放的木琴（buffer 長度）＝現在那個和弦的音、落地在下一個和弦之前、要求的那一刻排程器已經排過這個和弦（ahead > 0）、
  //        開機那一批一片都沒算過（warm.slices＝0：木琴音只會由這一跳的急件算——不然「早就算好了」也會是 0）。
  //        沒發生（掉幀掉到落地晚了、錯過那一刻）＝換一頁再來，最多 3 頁；3 頁都沒發生＝紅（沒測到就不能算過）。
  //        判準同 39b：急件清單清空了還得當場算＝猜錯，不管 CPU 都紅；CPU 滿了、落地時急件還沒算完才只記錄。
  //     c、d（jelly 0.16.1）：在地圖上閒著時，還沒建的那一套引擎先建好（不開始、不出聲），點擊那一下就不用建引擎、不用當場算 ui 音；先建好的引擎放出來的音跟以前一模一樣（做法寫在 c、d 上面）
  {
    const HUB42=at=>JSON.stringify({v:1,at,opened:1,pick:['fling'],hops:0,cleared:{},mapN:10,unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1}});
    const P42=`(()=>{const W=window,R=W.__p42={cb:[],on:false,tick:false,pin:true,inJ:false,jac:null,cur:false,st:[],pr:[],sx:[]};
      const cb=BaseAudioContext.prototype.createBuffer;BaseAudioContext.prototype.createBuffer=function(ch,n){if(R.on&&ch===1&&(!R.jac||this===R.jac))R.cb.push(n);return cb.apply(this,arguments);};
      const si=W.setInterval;W.setInterval=function(f,d,...a){if(d===25&&typeof f==='function'){const g=f;f=function(){if(R.tick)return;return g.apply(this,arguments);};}return si.call(this,f,d,...a);};
      const os=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(w,...a){try{if(R.inJ)R.jac=this.context;if(R.cur&&this.buffer)R.st.push(this.buffer.length);}catch(e){}return os.call(this,w,...a);};
      let A=null;Object.defineProperty(W,'JFAUDIO',{configurable:true,get(){return A;},set(v){A=v;
        const bz=A.busy;A.busy=function(v){return bz.call(this,R.pin?true:v);};
        const sx=A.sfx;A.sfx=function(n){const s0=A.stats(),d0=s0&&s0.warm?s0.warm.demand:0,u0=s0&&s0.warm?s0.warm.uj:null,k=R.st.length,c0=R.jac?R.jac.currentTime:null;
          if(n==='stick'){R.on=false;R.cur=true;}R.inJ=true;
          try{return sx.apply(this,arguments);}finally{R.inJ=false;R.cur=false;if(n==='stick'){const s1=A.stats();R.sx.push({dem:s1.warm.demand-d0,uj0:u0,uj:s1.warm.uj,c0,st:R.st.slice(k)});R.tick=false;}}};
        if(A.prep){const pr=A.prep;A.prep=function(n,s){const s0=A.stats(),u0=s0&&s0.warm?s0.warm.uj:null,k0=R.cb.length,c0=R.jac?R.jac.currentTime:null,ah=s0?s0.ahead:null;
          try{return pr.apply(this,arguments);}finally{const s1=A.stats();R.pr.push({n,u0,u1:s1&&s1.warm?s1.warm.uj:null,k0,c0,ah});}};}}});})();`;
    const mlen=(m,sr)=>Math.floor(sr*Math.min(1.5,0.45+300/(440*Math.pow(2,(m-69)/12))));   // S_marimba 的長度
    const kind=(n,sr)=>{if(n===Math.floor(sr*0.25))return 'th';if(n===Math.floor(sr*0.24))return 'su';for(let m=60;m<=98;m++)if(n===mlen(m,sr))return 'm'+m;return 'song';};
    const inView=(p,id)=>p.evaluate(([id,IV])=>{if(!new Function('id','return ('+IV+')(id)')(id))JI.camTo(id);},[id,INVIEW.toString()]);
    const boot=async at=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB42(at)},init:P42});
      await p.evaluate(()=>JFAUDIO.busy(true));await p.click('#bPlay');await toMapReady(p);   // 開機那一批從頭就停著（之後 hub 叫的 busy(false) 也被釘住）
      const run=await poll(p,()=>{const s=JFAUDIO.stats();return s&&s.bars>=1&&s.state==='running'&&!!__p42.jac&&{theme:s.theme,left:s.warm.left};},null,8000);return {p,run};};
    // a. 換歌＋跳島：急件清單的順序
    {const {p,run}=await boot('fling');await inView(p,'cookie');await frames(p,2);
      await p.evaluate(()=>{__p42.tick=true;});   // 先停排程計時器，再等 PQ／急件清單清空（急件工作自己會算完）
      const idle=await poll(p,()=>{const s=JFAUDIO.stats();return s.warm.pq===0&&s.warm.uj===0&&{slices:s.warm.slices,theme:s.theme,left:s.warm.left};},null,15000);
      await p.evaluate(()=>{__p42.on=true;});const c0=PRE_CPU();
      await p.click(BTN.cookie);
      const L=await poll(p,()=>__p42.sx[0]||null,null,15000);const cpu=PRE_BUSY(c0,PRE_CPU());
      const r=await p.evaluate(()=>({cb:__p42.cb.slice(),pr:__p42.pr.find(x=>x.n==='stick')||null,sr:__p42.jac?__p42.jac.sampleRate:null,theme:JFAUDIO.stats().theme}));
      const q=r.pr,C=q?r.cb.slice(q.k0).map(n=>kind(n,r.sr)):[],song=C.filter(k=>k==='song').length,fs=C.findIndex(k=>k!=='song'),ls=C.lastIndexOf('song');
      const drained=!!L&&L.uj0===0,order=C.length>0&&C[0]==='song'&&(fs<0||ls<fs),full=!drained||(!!q&&song===q.u0&&C.length-song>=2);
      ok(!!run&&!!idle&&idle.slices===0&&idle.theme==='fling'&&!!q&&q.u0>=3&&!!L&&(order&&full||C.length===0&&cpu.busy)&&p._errs.length===0,
        '42a a hop that also switches songs: the new song\'s first-beat notes are rendered before the landing\'s stick sounds (urgent list order; scheduler paused, so completion order = list order)',
        JSON.stringify({run,idle,u0:q&&q.u0,u1:q&&q.u1,done:C,drained,order,full,landing:L&&{dem:L.dem,uj0:L.uj0,uj:L.uj},theme:r.theme,cpu,errs:p._errs}));
      await p.context().close();}
    // b. 同一首歌的兩座島互跳：和弦剛換時要求跳島，落地還在這個和弦裡
    //    在頁面裡跑：照音訊時鐘等到目標那一刻（錯過就換下一個目標），叫 JI.hopTo；回傳目標的時間、兩個和弦的木琴音
    const AT42=({to,maxWait})=>new Promise(res=>{const A=JFAUDIO,R=__p42,ac=R.jac,s=A.stats(),th=A._themes[s.theme],S=th.song,bt=60/th.bpm,BAR=s.barLen;
      const off=k=>Math.floor(k/2)*bt+(k%2?th.sw*bt:0),half=off(th.ns/2),L=s.switchLog||[],org=L.length?L[L.length-1].t:s.startShift.at;
      const idx=n=>n<S.length?n:th.loopAt+(n-th.loopAt)%(S.length-th.loopAt);
      const mk=pcs=>{const Ld=[];for(let m=60;m<=98;m++)if(pcs.includes(m%12))Ld.push(m);const i=Ld.findIndex(m=>m>=72);return Ld[i<0?0:i];};   // 跟 climbTone 同一個算法（climb＝0）
      let n=Math.max(0,Math.floor((ac.currentTime-org)/BAR));
      const pick=()=>{for(;;n++){const tm=org+n*BAR+half;if(tm<ac.currentTime+0.02)continue;const X=S[idx(n)].ch[1],Y=S[idx(n+1)].ch[0];if(mk(X)!==mk(Y))return {n,bar:idx(n),tm,mx:mk(X),my:mk(Y)};}};
      let T=pick();const t0=performance.now();
      const f=()=>{const now=ac.currentTime;if(now>T.tm+0.1){n++;T=pick();}
        if(now>=T.tm+0.005&&now<=T.tm+0.1){const s1=A.stats(),ah=s1.ahead,sl=s1.warm.slices;JI.hopTo(to);res({...T,at:now,ah,sl,half,BAR,org,sr:ac.sampleRate,theme:s.theme});return;}
        if(performance.now()-t0>maxWait){res(null);return;}requestAnimationFrame(f);};
      requestAnimationFrame(f);});
    const B42=[];let BV=null;
    for(let k=0;k<3&&!BV;k++){const {p,run}=await boot('door');await inView(p,'pipe');await frames(p,2);
      const c0=PRE_CPU(),T=run&&run.theme==='door'?await p.evaluate(AT42,{to:'pipe',maxWait:20000}):null;
      const L=T?await poll(p,()=>__p42.sx[0]||null,null,15000):null;const cpu=PRE_BUSY(c0,PRE_CPU());
      const q=await p.evaluate(()=>__p42.pr.find(x=>x.n==='stick')||null);
      const land=!!L&&L.c0!==null?+(L.c0+0.005-T.tm).toFixed(3):null,mar=!!L&&L.st.length===3?L.st[2]:null;
      const valid=!!T&&T.sl===0&&!!q&&q.ah>0&&!!L&&mar===mlen(T.mx,T.sr)&&mar!==mlen(T.my,T.sr)&&land!==null&&land<T.half-0.002;
      const rec={try:k+1,T:T&&{bar:T.bar,mx:T.mx,my:T.my,late:+(T.at-T.tm).toFixed(3),ah:T.ah,sl:T.sl,half:+T.half.toFixed(3)},prep:q&&{u0:q.u0,u1:q.u1,ah:q.ah},landAfterChange:land,marimba:mar,
        dem:L&&L.dem,uj:L&&L.uj,valid,cpu,pass:valid&&(L.dem===0||cpu.busy&&L.uj>0),errs:p._errs.slice()};
      B42.push(rec);if(valid)BV=rec;await p.context().close();}
    ok(!!BV&&BV.pass&&B42.every(x=>x.errs.length===0),'42b two islands sharing a song (Candy Door → Candy Pipe, engine running): a hop asked right after a chord change and landing in that same chord renders nothing on demand (the marimba for the current chord was queued)',JSON.stringify(B42));
    // c. 0.16.1：在地圖上閒著，還沒建的那一套引擎先建好（不開始、不出聲）；之後點擊那一下不再建引擎、不再當場算按鈕的「叮」
    //    情境：英雄在圈圈島（圈圈型引擎在跑、彈系引擎還沒建），什麼都不做；等彈系引擎建好、它的第一個 ui 音也一片一片算好，再真的點風車島。
    //    決定性：看個數和狀態（建了幾個 AudioContext、是不是在點擊的那一個工作裡、當場算了幾個音、排了幾格、放了幾個音），不看毫秒。
    //      「要等現在這套引擎開機那一批算完」也是決定性的：開機前就把圈圈型引擎的預先算音停住（busy(true)，再包 GLAUDIO.busy 釘住），在地圖上閒 3 秒（至少 40 幀）→ 不能建；放開之後才建。
    //    要過：停住時一次都沒建；建的那一刻在地圖上、沒在跳、圈圈型引擎開機那一批已經算完；建好之後沒開始（started＝false、held、AudioContext suspended）、
    //      還是彈彈島的歌（還不知道會跳去哪）、沒排任何一格、沒放任何一個音、沒被 resume 過；
    //      點風車島：點擊裡沒有新的 AudioContext、ui 音當場算 0 個而且真的放了；落地後是風車島的歌、沒有「換歌」（switchLog 是空的＝當成第一首）、在跑
    const P42C=`(()=>{const W=window,R=W.__p42c={ctxs:[],acClk:0,clk:false,jac:null,st:0,res:0,pre:[],ui:[],glPin:true};
      let G=null;Object.defineProperty(W,'GLAUDIO',{configurable:true,get(){return G;},set(v){G=v;const bz=G.busy;G.busy=function(v){return bz.call(this,R.glPin?true:v);};}});
      const K0=W.AudioContext;if(K0){W.AudioContext=class extends K0{constructor(...a){super(...a);R.ctxs.push(this);if(R.clk)R.acClk++;}};
        const rs=K0.prototype.resume;K0.prototype.resume=function(){if(this===R.jac)R.res++;return rs.apply(this,arguments);};}
      document.addEventListener('click',()=>{R.clk=true;},true);W.addEventListener('click',()=>{R.clk=false;});
      const os=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(){try{if(R.jac&&this.context===R.jac)R.st++;}catch(e){}return os.apply(this,arguments);};
      let A=null;Object.defineProperty(W,'JFAUDIO',{configurable:true,get(){return A;},set(v){A=v;
        if(A.prebuild){const pb=A.prebuild;A.prebuild=function(){const n0=R.ctxs.length,g=W.GLAUDIO&&W.GLAUDIO.stats(),rec={flow:W.JI?W.JI.flow:null,hop:W.JI?!!W.JI.hop:null,gl:g?g.warm.left:null};
          const r=pb.apply(this,arguments);rec.ret=r;if(R.ctxs.length>n0)R.jac=R.ctxs[R.ctxs.length-1];R.pre.push(rec);return r;};}
        const sx=A.sfx;A.sfx=function(n){const s0=A.stats(),d0=s0?s0.warm.demand:null,k=R.st;
          try{return sx.apply(this,arguments);}finally{if(n==='ui'){const s1=A.stats();R.ui.push({dem:s1&&d0!==null?s1.warm.demand-d0:null,clk:R.clk,played:R.st-k});}}};}});})();`;
    {const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB42('loop')},init:P42C});
      await p.evaluate(()=>GLAUDIO.busy(true));await p.click('#bPlay');await toMapReady(p);await inView(p,'wind');
      await frames(p,40);const tw=Date.now();while(Date.now()-tw<3000)await p.waitForTimeout(100);   // 圈圈型引擎開機那一批停著，在地圖上閒 3 秒以上
      const paused=await p.evaluate(()=>({built:!!JFAUDIO.stats(),pre:__p42c.pre.length,left:GLAUDIO.stats().warm.left,flow:JI.flow}));
      await p.evaluate(()=>{__p42c.glPin=false;GLAUDIO.busy(false);});
      const built=await poll(p,()=>{const s=JFAUDIO.stats(),R=__p42c;return s&&s.warm.left===0&&R.pre.length>0&&{state:s.state,held:JFAUDIO.held,bars:s.bars,scheduled:s.scheduled,
        sfx:Object.values(s.counts).reduce((a,b)=>a+b,0),cached:s.cached,theme:s.theme,au:JI.audio().fling,st:R.st,res:R.res,acs:R.ctxs.length,acClk:R.acClk,pre:R.pre.slice()};},null,60000);
      const susp=built?await poll(p,()=>JFAUDIO.stats().state==='suspended',null,4000):null;
      await frames(p,2);const c0=PRE_CPU();
      await p.click(BTN.wind);
      const L=await poll(p,()=>{const s=JFAUDIO.stats();return JI.flow==='map'&&JI.at==='wind'&&s.state==='running'&&s.bars>=1&&{theme:s.theme,sw:s.switchLog.length,switches:s.switches,au:JI.audio().fling};},null,15000);
      const r=await p.evaluate(()=>({acs:__p42c.ctxs.length,acClk:__p42c.acClk,ui:__p42c.ui.slice()}));const cpu=PRE_BUSY(c0,PRE_CPU());
      const q=built&&built.pre[0],u=r.ui[0];
      ok(!paused.built&&paused.pre===0&&paused.left>0&&paused.flow==='map'&&!!built&&built.pre.length===1&&q.ret===true&&q.flow==='map'&&q.hop===false&&q.gl===0&&!!susp&&built.au.started===false&&built.held===true&&built.theme==='fling'
        &&built.bars===0&&built.scheduled===0&&built.sfx===0&&built.st===0&&built.res===0&&built.acs===2&&built.cached>=1&&p._errs.length===0,
        '42c idle on the map (hero on the loop island): the fling-type engine is built ahead (only once the loop engine\'s boot batch is done), not started, silent: nothing scheduled, nothing played, its AudioContext suspended',
        JSON.stringify({paused,built,susp:!!susp,errs:p._errs}));
      ok(!!built&&!!L&&r.acs===built.acs&&r.acClk===built.acClk&&r.ui.length===1&&u.clk===true&&u.dem===0&&u.played>=1&&L.theme==='wind'&&L.sw===0&&L.switches===0&&L.au.started===true&&p._errs.length===0,
        '42c then a real tap on Windmill: no AudioContext is created in the tap, the tap\'s "ui" sound is not rendered on demand (and plays), and the Windmill song starts as the first song (no switch)',
        JSON.stringify({acs:r.acs,acClk:r.acClk,ui:r.ui,landed:L,cpu,errs:p._errs}));
      await p.context().close();}
    // d. 先建好的引擎放出來的音，跟點擊裡當場建的引擎一模一樣（0.16.1 只改「什麼時候建」）。兩套引擎各一組：
    //      英雄在圈圈島、真的點餅乾島（彈系引擎；先建時是彈彈島的歌，點了才換成餅乾島的歌）；英雄在彈彈島、真的點漂漂島（圈圈型引擎；先建時是圈圈島的歌）。
    //    每組兩頁：cold＝不准先建（init script 把 prebuild 換成什麼都不做＝以前那條路）；pre＝等先建好、ui 音算好。
    //    決定性：點島那一刻起畫面停住（init script 包 requestAnimationFrame：點島之後的幀都不跑）——英雄停在跳島的第一幀、不會落地（落地會改 mood、放音效），
    //      只剩音樂排程（25 ms 計時器、急件工作）在走，mood 從頭到尾是 calm；等音訊時鐘走到起點後 1.2 秒（漂漂島的歌很稀，等 4 秒）。
    //    比的是被叫起來那套引擎的 AudioContext 上每一個音（AudioBufferSourceNode.start）：buffer 的雜湊、playbackRate、那個音自己的音量、往輸出走的路（同 LOOP090 的量法），
    //      照放的順序（PQ 照排的順序放，所以順序是決定性的）比兩頁共同的前 N 個（N ≥ 6）；ui 音（sfx 裡放的）另外比。
    //      先建好的那一頁，點擊裡的「叮」要當場算 0 個（兩套引擎都驗：42c 只驗彈系；整合時弄壞圈圈型先算的音，當時整套沒有一項會紅）。
    //      離起點幾秒（start 的時間）只比兩頁都準時的音——晚放的音 playNow 會用「現在」（start 的時間＝叫 start 那一刻的 currentTime，頁面裡一個一個標出來），那是 CPU 的事，不是音的事。
    //      （第一版用 stats() 的 late／warm.lateN 判斷「有沒有晚放」：圈圈型引擎沒有 lateN，高負載下以前那條路晚放的音被拿去比時間，假紅過——量的工具自己的洞）
    const P42D=`(()=>{const W=window,R=W.__p42d={ctxs:[],arm:false,fz:false,q:[],L:[],ui:[],inS:false,off:false,pre:0,dem:[]};
      const K0=W.AudioContext;if(K0)W.AudioContext=class extends K0{constructor(...a){super(...a);R.ctxs.push(this);}};
      const raf=W.requestAnimationFrame.bind(W);W.requestAnimationFrame=f=>raf(t=>{if(R.fz){R.q.push(f);return;}f(t);});
      document.addEventListener('click',()=>{if(R.arm)R.fz=true;},true);   // 只有點島那一下（測試先 arm；開始鈕那一下不停）
      const fnv=(h,x)=>{h^=x;return Math.imul(h,16777619)>>>0;},H=new WeakMap(),hb=b=>{let h=H.get(b);if(h===undefined){h=0x811c9dc5>>>0;const u=new Uint32Array(b.getChannelData(0).buffer);for(let i=0;i<u.length;i++)h=fnv(h,u[i]);h=b.length+':'+h.toString(16);H.set(b,h);}return h;};
      const oc=AudioNode.prototype.connect;AudioNode.prototype.connect=function(d,...a){if(!this.__to)this.__to=d;return oc.call(this,d,...a);};
      const sig=n=>{const o=[];for(let k=0;n&&k<4;k++){if(n instanceof GainNode&&n.gain.value===1){n=n.__to;k--;continue;}
        if(n instanceof GainNode)o.push('g'+n.gain.value.toFixed(4));else if(n instanceof BiquadFilterNode)o.push('f'+n.frequency.value);else if(typeof StereoPannerNode!=='undefined'&&n instanceof StereoPannerNode)o.push('p'+n.pan.value.toFixed(3));else{o.push(n.constructor.name);break;}n=n.__to;}return o.join('>');};
      const os=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(w,...a){try{const j=R.ctxs[1];if(j&&this.context===j&&this.buffer){const v=this.__to;
        const e=[+(+w).toFixed(6),hb(this.buffer),this.playbackRate.value,v&&v.gain?+v.gain.value.toFixed(6):null,sig(v&&v.__to),+w<=j.currentTime+1e-6?1:0];(R.inS?R.ui:R.L).push(e);}}catch(x){}return os.call(this,w,...a);};   // 最後一欄：晚放（start 的時間就是現在）
      const hook=name=>{let A=null;Object.defineProperty(W,name,{configurable:true,get(){return A;},set(v){A=v;
        if(A.prebuild){const pb=A.prebuild;A.prebuild=function(){if(R.off)return false;const r=pb.apply(this,arguments);if(r)R.pre++;return r;};}
        const sx=A.sfx;A.sfx=function(n){const s0=R.arm&&n==='ui'?A.stats():null;R.inS=true;try{return sx.apply(this,arguments);}finally{R.inS=false;if(s0)R.dem.push(A.stats().warm.demand-s0.warm.demand);}};}});};
      hook('JFAUDIO');hook('GLAUDIO');})();`;
    const D42=[];
    for(const [at,to,eng,th,win] of [['loop','cookie','JFAUDIO','cookie',1.2],['fling','drift','GLAUDIO','drift',4]]){const G={at,to,th};
      for(const mode of ['cold','pre']){const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB42(at)},init:P42D});
        if(mode==='cold')await p.evaluate(()=>{__p42d.off=true;});
        await p.click('#bPlay');await toMapReady(p);await inView(p,to);
        const ready=mode==='pre'?await poll(p,e=>{const s=window[e].stats();return s&&s.warm.left===0&&__p42d.pre===1&&s.state==='suspended';},eng,60000):await frames(p,2);
        const before=await p.evaluate(e=>{__p42d.arm=true;return {built:!!window[e].stats(),pre:__p42d.pre};},eng);
        await p.click(BTN[to]);
        const done=await poll(p,([e,w])=>{const s=window[e].stats(),j=__p42d.ctxs[1];return !!s&&!!j&&s.state==='running'&&j.currentTime>=s.startShift.at+w&&{at:s.startShift.at,shift:s.startShift.n,theme:s.theme,late:s.late,lateN:s.warm.lateN||0,forced:s.warm.forced||0,flow:JI.flow,frozen:__p42d.q.length};},[eng,win],20000);
        const r=await p.evaluate(()=>({L:__p42d.L.slice(),ui:__p42d.ui.slice(),dem:__p42d.dem.slice()}));
        G[mode]={dem:r.dem,ready:!!ready,before,done,L:done?r.L.map(e=>[+(e[0]-done.at).toFixed(4),...e.slice(1)]):[],ui:r.ui.map(e=>e.slice(1,5)),errs:p._errs.slice()};await p.context().close();}
      const C=G.cold,P=G.pre;G.N=Math.min(C.L.length,P.L.length);G.timed=0;G.late=[C.L.filter(e=>e[5]).length,P.L.filter(e=>e[5]).length];G.diff=null;
      for(let i=0;i<G.N&&!G.diff;i++){const a=C.L[i],c=P.L[i],both=!a[5]&&!c[5];if(both)G.timed++;if(a.slice(1,5).join('|')!==c.slice(1,5).join('|')||both&&a[0]!==c[0])G.diff={i,cold:a,pre:c};}
      G.uiSame=C.ui.length===1&&P.ui.length===1&&C.ui[0].join('|')===P.ui[0].join('|');
      G.pass=C.ready&&!C.before.built&&P.ready&&P.before.built&&P.before.pre===1&&!!C.done&&!!P.done&&C.done.theme===th&&P.done.theme===th&&C.done.flow==='hop'&&P.done.flow==='hop'
        &&G.N>=6&&!G.diff&&G.uiSame&&P.dem.length===1&&P.dem[0]===0&&C.errs.length===0&&P.errs.length===0;
      D42.push(G);}
    ok(D42.every(G=>G.pass),'42d an engine built ahead sounds exactly like one built in the tap (both engines: loop island → Cookie, Fling → Drift; screen frozen from the tap, mood calm throughout): every note on its AudioContext (buffer hash, rate, its own gain, the path to the output; the start time too for notes on time in both) and the tap\'s "ui" sound are the same (and with the engine built ahead that "ui" is not rendered on demand)',
      JSON.stringify(D42.map(G=>({to:G.to,pass:G.pass,dem:[G.cold.dem,G.pre.dem],N:G.N,timed:G.timed,late:G.late,diff:G.diff,uiSame:G.uiSame,cold:{before:G.cold.before,done:G.cold.done,n:G.cold.L.length,ui:G.cold.ui,first:G.cold.L.slice(0,2)},pre:{before:G.pre.before,done:G.pre.done,n:G.pre.L.length,ui:G.pre.ui,first:G.pre.L.slice(0,2)},errs:[...G.cold.errs,...G.pre.errs]}))));
  }

  // 35) 第 10 座島：手牽手島（0.13.0，圈圈型；新東西「手牽手的軟糖」：同一組（中間一條糖繩）要整組都在同一個圈裡才抓得到；
  //     只圈到一部分＝那一組被糖繩拉住、留在原地（這一圈其他軟糖照樣抓）。房間完全靜止（跟鏡子島一樣 still），沒有亂數、沒有要等的時機）。
  //     用 ?dev=1&isle=buddy&room=N 或 GL.go(i,'buddy') 進去
  //     a. 開發用入口 ?dev=1&isle=buddy&room=4（不看 ★80 門檻）；沒有 dev 就停在標題
  //     b. 從地圖的卡片開始，六間依序用真的滑鼠照求解器的路線畫（SOL：design/jelly-fling/history.md 0.13.0 的求解器，長圈＝凸包往外推 m、彎的長圈＝香腸形），
  //        N 圈內三星；預覽亮起來的＝放手抓到的＝解答說會抓到的（逐顆比對）；軟糖從頭到尾沒動；「完成」回地圖、英雄在手牽手島、全破慶祝＋旗子；紀錄只寫在 jfgame.buddy
  //     c. 真觸控（CDP，Pixel 7）：第 4 間（彎過剪剪蟲）照解答用手指畫（筆尖在手指上方 PEN_UP）→ N 圈內三星
  //     d. 存檔、暫停各自獨立：jfgame.buddy 跟圈圈島同一個格式；玩手牽手島時 jfgame.loop／jfgame.drift／jfgame.mirror 一個位元組都不變；手牽手島和鏡子島各自暫停、各自接著玩
  //     e. 確定性：每一間在頁面裡、node 裡各跑 10 秒（600 步），軟糖跟開始時逐位元相同；解答在 node 的 GLCORE 裡也是 N 圈內抓完；真的頁面放著 60 幀不動；畫線時 GL.hold、時間不走
  //     f. 規則（node 的 GLCORE，每次一樣）：只圈到一對的一隻＝held（沒抓到、那一隻記在 held）；一對整組圈到＝抓到；同一圈裡別的軟糖照抓、只有拆開的那一組被拉住；
  //        三隻一串只圈到兩隻＝那兩隻都被拉住；被拉住的不會被 capture；舊房間（沒有 links）evaluate 的結果、newState 的欄位跟以前一樣（沒有 held／links）
  //     g. 設計規則（tools/loop_bot.js，ISLE=buddy、每種打法 1000 回、固定種子）：N＝三種打法裡最差的那種 N 圈內抓完 ≥10%（教學房 bu1、bu2 ≥25%）的最小 N；
  //        懂糖繩的 bot（patient）在 N 圈內 ≥90%；stars[1]＝N＋2；求解器的最少圈數（SOL 的長度）≤ N
  //     h. 看得到（讀畫素）：地板是奶油色＋淡紅格子（跟圈圈島的薄荷綠、鏡子島的粉紅分得開；格子交叉的地方比空白的地方紅）；糖繩真的畫在兩隻好朋友中間（往下垂）；
  //        同一組同一個顏色、沒牽手的跟每一組都不同色（GL.hix）；畫線時預覽會拆開一組 → 那條糖繩拉直（GL.buddy.taut＋直線上的畫素變成糖繩的顏色）；
  //        放手＝被拉住：lastLoop.why 'held'、算一圈、統計記在「沒圈到」（存檔格式不變）、那幾隻抖一下（GL.buddy.tug）、軟糖的位置沒變
  //     i. 文字：六間的名字 en／zh-Hant（英文沒有中日韓字、房間名放得下）；第 1 間的提示（手牽手的提示文字＋長圈示範）有出現、放得下
  {
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const LIMB={bu1:2,bu2:2,bu3:4,bu4:3,bu5:3,bu6:4};   // history.md 0.13.0 的表
    // 求解器的路線（design 工具 solve.js：BFS、每一圈離軟糖中心 ≥9、離刺 ≥r+9、離剪剪蟲 ≥CUT_R+11；圈＝把那幾隻的凸包往外推 m（hull）或沿著折線往兩邊推 m 的香腸形（saus），畫 0.97 圈）
    //   bu3、bu4、bu6 懂糖繩的人比上限少 1 圈就夠（上限是三種 bot 裡最差的那種定的）；每一圈下面的註解＝這一圈抓到的軟糖
    const SOL={bu1:[['hull',[[226,320],[282,356],[290,296],[214,384]],18],['hull',[[96,140],[160,160],[116,206]],18]],   // 3～6（一對＋兩隻）、0～2
      bu2:[['hull',[[78,130],[282,130],[180,156]],18],['hull',[[100,262],[252,392],[190,310]],18]],                        // 隔很遠的一對＋中間那隻（拉長的圈）×2
      bu3:[['saus',[[70,160],[150,105],[230,160]],18],['hull',[[120,330],[280,260]],27],['hull',[[290,340]],18]],          // 往上彎過刺、順便包住上面那隻；胖一點的長圈把刺整顆包進去；最後一隻
      bu4:[['hull',[[90,380],[270,380],[180,420]],18],['saus',[[100,220],[180,150],[260,220]],22]],                         // 下面那對＋中間那隻；往上彎過剪剪蟲（不能把牠圈進來）
      bu5:[['hull',[[80,150],[80,262],[190,262],[150,200]],18],['hull',[[250,130],[300,200]],18],['hull',[[260,380],[130,400]],18]],   // 三隻一串＋角落那隻；一對；兩隻
      bu6:[['hull',[[250,170],[300,240],[230,290],[130,250]],18],['hull',[[60,360],[230,420],[290,400]],18],['hull',[[70,130],[190,104]],27]]};   // 三隻一串＋一隻；隔很遠的一對＋一隻；中間有刺的一對
    const KEYS=['bu1','bu2','bu3','bu4','bu5','bu6'],J0=x=>JSON.stringify(x);
    // 圈的形狀 → 點（房間座標）。跟求解器同一份算法（design 的 shapes.js／saus.js，step 7、0.97 圈）；頁面、node、真滑鼠都用這一份點
    const BUSH=`(()=>{
      const hull2=P=>{P=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(P.length<3)return P;const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
        const lo=[],up=[];for(const p of P){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);}
        for(let i=P.length-1;i>=0;i--){const p=P[i];while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p);}up.pop();lo.pop();return lo.concat(up);};
      const cut97=O=>{let tot=0;for(let i=1;i<O.length;i++)tot+=Math.hypot(O[i][0]-O[i-1][0],O[i][1]-O[i-1][1]);let acc=0;const out=[O[0]];
        for(let i=1;i<O.length;i++){acc+=Math.hypot(O[i][0]-O[i-1][0],O[i][1]-O[i-1][1]);if(acc>tot*0.97)break;out.push(O[i]);}return out;};
      const sausage=(P,m,step)=>{const O=[],n=P.length,d=[],nv=[];
        for(let i=0;i<n-1;i++){const dx=P[i+1][0]-P[i][0],dy=P[i+1][1]-P[i][1],l=Math.hypot(dx,dy)||1;d.push([dx/l,dy/l]);nv.push([-dy/l,dx/l]);}
        const arc=(cx,cy,t0,dt)=>{const k=Math.max(1,Math.ceil(Math.abs(dt)*m/step));for(let j=0;j<=k;j++){const t=t0+dt*j/k;O.push([cx+Math.cos(t)*m,cy+Math.sin(t)*m]);}};
        const ang=v=>Math.atan2(v[1],v[0]),turn=(u0,u1)=>Math.atan2(u0[0]*u1[1]-u0[1]*u1[0],u0[0]*u1[0]+u0[1]*u1[1]);
        const isect=(a,da,b,db)=>{const den=da[0]*db[1]-da[1]*db[0];if(Math.abs(den)<1e-9)return [(a[0]+b[0])/2,(a[1]+b[1])/2];const t=((b[0]-a[0])*db[1]-(b[1]-a[1])*db[0])/den;return [a[0]+da[0]*t,a[1]+da[1]*t];};
        const side=sg=>{const idx=sg>0?[...Array(n-1).keys()]:[...Array(n-1).keys()].reverse();
          idx.forEach((i,k)=>{const a=sg>0?P[i]:P[i+1],b=sg>0?P[i+1]:P[i],N=nv[i].map(v=>v*sg*m),A=[a[0]+N[0],a[1]+N[1]],B=[b[0]+N[0],b[1]+N[1]];if(k===0)O.push(A);
            if(k<idx.length-1){const j=idx[k+1],u0=nv[i].map(v=>v*sg),u1=nv[j].map(v=>v*sg),tt=turn(u0,u1),dirA=sg>0?d[i]:d[i].map(v=>-v),dirB=sg>0?d[j]:d[j].map(v=>-v),inner=(dirA[0]*dirB[1]-dirA[1]*dirB[0])>0;
              if(inner){const nb=sg>0?P[j]:P[j+1],Nb=nv[j].map(v=>v*sg*m);O.push(isect(A,dirA,[nb[0]+Nb[0],nb[1]+Nb[1]],dirB));}else{O.push(B);arc(b[0],b[1],ang(u0),tt);}}else O.push(B);});};
        side(1);const e=P[n-1];arc(e[0],e[1],ang(nv[n-2]),-Math.PI);side(-1);const s=P[0];arc(s[0],s[1],ang(nv[0].map(v=>-v)),-Math.PI);
        const R=[O[0]];let carry=0;for(let i=1;i<O.length;i++){const [x0,y0]=O[i-1],[x1,y1]=O[i],L=Math.hypot(x1-x0,y1-y0);let t=0;while(carry+L-t>=step){t+=step-carry;carry=0;const u=t/L;R.push([x0+(x1-x0)*u,y0+(y1-y0)*u]);}carry+=L-t;}return R;};
      const shapePts=(s,step)=>{step=step||7;
        if(typeof s[0]==='number'){const [x,y,R]=s,P=[];for(let i=0;i<=36;i++){const a=i/36*Math.PI*2*0.97;P.push([x+Math.cos(a)*R,y+Math.sin(a)*R]);}return P;}
        if(s[0]==='saus')return cut97(sausage(s[1],s[2],step));
        const m=s[2],H=hull2(s[1].map(p=>[p[0],p[1]])),O=[];
        if(H.length===1){const [x,y]=H[0];for(let i=0;i<=36;i++){const a=i/36*Math.PI*2*0.97;O.push([x+Math.cos(a)*m,y+Math.sin(a)*m]);}return O;}
        const n=H.length,nrm=(a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;return [dy/l,-dx/l];};
        let A=0;for(let i=0;i<n;i++){const a=H[i],b=H[(i+1)%n];A+=a[0]*b[1]-b[0]*a[1];}const Hs=A>0?H:H.slice().reverse();
        const seg=[];for(let i=0;i<n;i++){const a=Hs[i],b=Hs[(i+1)%n],[nx,ny]=nrm(a,b);seg.push({a,b,nx,ny});}
        for(let i=0;i<n;i++){const s0=seg[(i+n-1)%n],s1=seg[i],v=s1.a;let t0=Math.atan2(s0.ny,s0.nx),t1=Math.atan2(s1.ny,s1.nx);while(t1<t0)t1+=Math.PI*2;
          const k=Math.max(1,Math.ceil((t1-t0)*m/step));for(let j=0;j<=k;j++){const t=t0+(t1-t0)*j/k;O.push([v[0]+Math.cos(t)*m,v[1]+Math.sin(t)*m]);}
          const L=Math.hypot(s1.b[0]-s1.a[0],s1.b[1]-s1.a[1]),kk=Math.floor(L/step);for(let j=1;j<kk;j++){const u=j/kk;O.push([s1.a[0]+(s1.b[0]-s1.a[0])*u+s1.nx*m,s1.a[1]+(s1.b[1]-s1.a[1])*u+s1.ny*m]);}}
        return cut97(O);};
      return shapePts;})()`;
    const shapePts=eval(BUSH);
    const LPS=a=>JSON.stringify({v:1,plays:9,sec:600,rooms:a.map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:b?2:0,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:9,pen:0}});
    const OPEN10=o=>JSON.stringify({...JSON.parse(HUB_OPEN),mapN:10,...o});
    const cardInfo=p=>p.evaluate(()=>({name:document.getElementById('cName').textContent,how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,isl:document.getElementById('card').dataset.isl,
      locked:document.getElementById('card').classList.contains('locked'),t:[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''),
      pill:document.querySelector('#iBuddy .pill i').textContent,pname:document.querySelector('#iBuddy .pill b').textContent,rn:document.getElementById('rN').textContent}));
    const toRoomB=(p,i)=>p.evaluate(i=>GL.go(i,'buddy'),i).then(()=>poll(p,i=>JI.cur==='buddy'&&GL.room===i&&GL.flow==='play',i));
    const patch=(p,x,y,n)=>p.evaluate(([x,y,n])=>{const c=document.getElementById('cv'),k=c.width/innerWidth,a=GL.toScreen(x-n/2,y-n/2),z=GL.toScreen(x+n/2,y+n/2),w=Math.max(1,Math.round((z.x-a.x)*k)),h=Math.max(1,Math.round((z.y-a.y)*k)),d=c.getContext('2d').getImageData(Math.round(a.x*k),Math.round(a.y*k),w,h).data;let r=0,g=0,bb=0;for(let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];bb+=d[i+2];}const m=d.length/4;return [r/m|0,g/m|0,bb/m|0];},[x,y,n||4]);
    // 真的滑鼠：照著房間座標的點一個一個移過去（每一點等 8 ms，跟 mouseCircle 一樣）；hold＝不放開。回傳放手前一刻的預覽
    const mouseShape=async(p,pts,o)=>{o=o||{};const S=await p.evaluate(P=>P.map(([x,y])=>GL.toScreen(x,y)),pts);
      await p.mouse.move(S[0].x,S[0].y);await p.mouse.down();for(const s of S.slice(1)){await p.mouse.move(s.x,s.y);await p.waitForTimeout(o.wait||8);}
      const pv=await p.evaluate(()=>GL.preview);if(o.hold)return pv;await p.mouse.up();return pv;};
    const vmC=()=>{const vm=require('vm'),cx={};vm.createContext(cx);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','loop-core.js.part'),'utf8'),cx);return cx.GLCORE;};
    const GLCORE_AT=Object.fromEntries(vmC().ROOMS.filter(r=>KEYS.includes(r.key)).map(r=>[r.key,r.at]));
    // 一圈（點）在核心裡畫出來 → 抓到哪些（有抓到就 capture）
    const coreLoop=(C,def,st,P)=>{const L=C.newLine(def);for(const [x,y] of P){C.extend(L,def,x,y);if(L.broken||C.cutterHits(L,st))return {broken:L.broken||'cut'};}
      const ev=C.evaluate(L,st);if(ev.ok)C.capture(st,ev.caught);return ev;};
    const SOLP=Object.fromEntries(KEYS.map(k=>[k,SOL[k].map(s=>shapePts(s))]));

    // 35a 開發用入口
    await safe('35a dev entry',async()=>{const p=await open(b,{width:412,height:915},'?dev=1&isle=buddy&room=4');
      const r=await poll(p,()=>JI.cur==='buddy'&&GL.flow==='play'&&GL.key==='bu4'&&{flow:JI.flow,isl:document.body.dataset.isl,title:!document.getElementById('ovStart').classList.contains('hide'),hud:document.getElementById('hRoom').textContent,locked:JI.locked('buddy'),still:!!GL.def.still,links:JSON.stringify(GL.def.links)});
      const q=await open(b,{width:412,height:915},'?isle=buddy&room=4');await q.waitForTimeout(300);const r2=await q.evaluate(()=>({flow:JI.flow,cur:JI.cur}));
      ok(!!r&&r.isl==='buddy'&&!r.title&&r.hud==='Room 4/6'&&r.locked&&r.still&&r.links==='[[0,1],[3,5]]'&&r2.flow==='title'&&!r2.cur&&p._errs.length===0&&q._errs.length===0,
        'buddy island dev entry: ?dev=1&isle=buddy&room=4 opens room 4 although the island is still locked (★0 < 80); without dev the title stays',JSON.stringify({r,r2,errs:[p._errs,q._errs]}));});

    // 35b 六間三星（真的滑鼠、照求解器的路線）
    await safe('35b six rooms, real mouse',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':OPEN10({at:'buddy'})}});
      await p.click('#bPlay');await toMapReady(p);const c0=await cardInfo(p);await p.click('#cGo');const rooms=[];
      for(let i=0;i<6;i++){const key=KEYS[i];
        await poll(p,([i,key])=>JI.cur==='buddy'&&GL.room===i&&GL.key===key&&GL.flow==='play'&&GL.loops===0,[i,key]);
        const g0=await p.evaluate(()=>JSON.stringify(GL.state.g.map(a=>[a.x,a.y])));
        // 解答說每一圈會抓到誰：在頁面的 GLCORE 裡、同一間的新狀態上依序算一次（不碰真的狀態）
        const want=await p.evaluate(([S,src])=>{const f=eval('('+src+')'),C=GLCORE,d=GL.def,st=C.newState(d);return S.map(P=>{const ev=f(C,d,st,P);return ev.ok&&ev.caught.length?ev.caught.slice().sort((a,b)=>a-b).join():'x';});},[SOLP[key],coreLoop.toString()]);
        const got=[];let exact=0;
        for(let j=0;j<SOLP[key].length;j++){const pv=await mouseShape(p,SOLP[key][j]);await poll(p,()=>!GL.drawing);const last=await p.evaluate(()=>GL.lastLoop);
          const pc=pv&&pv.ok?[...pv.caught].sort((a,b)=>a-b).join():'-';got.push([want[j],pc,last&&last.caught,last&&last.held]);
          if(pv&&pv.ok&&pc===want[j]&&last.caught===want[j].split(',').length&&last.held===0&&(pv.held||[]).length===0)exact++;}
        const won=await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
        const s=await p.evaluate(()=>({limit:GL.limit,loops:GL.loops,stars:document.querySelectorAll('#sStars i.on').length,hud:document.getElementById('hRoom').textContent,next:document.getElementById('bNext').textContent,isl:document.body.dataset.isl,g:JSON.stringify(GL.state.g.map(a=>[a.x,a.y]))}));
        const atOK=g0===JSON.stringify(GLCORE_AT[key])&&s.g===g0;
        rooms.push({key,won:!!won,exact,n:SOLP[key].length,limit:s.limit,loops:s.loops,stars:s.stars,hud:s.hud,next:s.next,isl:s.isl,still:atOK,got});
        if(i===3)await p.screenshot({path:`${OUT}/buddy-won-bu4.png`});
        await p.click('#bNext');}
      const back=await poll(p,()=>JI.flow==='map');
      const r=await p.evaluate(()=>({at:JI.at,card:document.getElementById('card').dataset.isl,q:JI.celeQ.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')).join(),cleared:JI.stats().cleared.buddy,
        best:GL.stats('buddy').rooms.map(R=>R.best).join(''),loop:localStorage.getItem('jfgame.loop'),drift:localStorage.getItem('jfgame.drift'),mirror:localStorage.getItem('jfgame.mirror'),buddy:!!localStorage.getItem('jfgame.buddy'),stars:JI.stars('buddy')}));
      ok(c0.isl==='buddy'&&c0.go==='Play room 1'&&c0.t==='N_____'&&rooms.length===6&&rooms.every((x,i)=>x.won&&x.exact===x.n&&x.limit===LIMB[x.key]&&x.loops<=x.limit&&x.stars===3&&x.hud===`Room ${i+1}/6`&&x.isl==='buddy'&&x.still&&x.next===(i<5?'Next':'Finish')),
        'buddy island: all 6 rooms from the card with a real mouse along the solver\'s loops (stretched and bent), 3 stars within N; preview = caught = what the solution says; nobody held; the gummies never move',JSON.stringify(rooms));
      await p.waitForTimeout(400);await p.screenshot({path:`${OUT}/buddy-cleared-map.png`});
      ok(!!back&&r.at==='buddy'&&r.card==='buddy'&&r.q==='buddy:clear'&&r.cleared===1&&r.best==='333333'&&r.stars===18&&r.loop===null&&r.drift===null&&r.mirror===null&&r.buddy&&p._errs.length===0,
        'buddy island: Finish goes back to the map with the hero on Buddy Island, cleared celebration + flag; 6 × 3 stars saved under jfgame.buddy only',JSON.stringify({...r,errs:p._errs}));});

    // 35c 真觸控（CDP）：第 4 間（彎過剪剪蟲）
    await safe('35c real touch',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2.625,touch:true,mobile:true,seed:{'jfgame.hub':OPEN10()}});
      await p.tap('#bPlay');await toMapReady(p);await toRoomB(p,3);await poll(p,()=>GL.banner===0,null,8000);
      const cdp=await p.context().newCDPSession(p);const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});const L=await p.evaluate(()=>GL.layout);
      const rows=[];
      for(const P of SOLP.bu4){const S=await p.evaluate(P=>P.map(([x,y])=>GL.toScreen(x,y)),P);
        await T('touchStart',[{x:S[0].x,y:S[0].y+L.PEN_UP,id:1}]);for(const s of S.slice(1)){await T('touchMove',[{x:s.x,y:s.y+L.PEN_UP,id:1}]);await p.waitForTimeout(8);}
        const pv=await p.evaluate(()=>GL.preview);await T('touchEnd',[]);await poll(p,()=>!GL.drawing);rows.push({pv:pv&&pv.ok?pv.caught.slice().sort((a,b)=>a-b).join():'-',last:await p.evaluate(()=>GL.lastLoop)});}
      const won=await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide')&&{loops:GL.loops,stars:document.querySelectorAll('#sStars i.on').length},null,4000);
      const inp=await p.evaluate(()=>GL.stats('buddy').input);
      ok(!!won&&won.loops===2&&won.stars===3&&rows[0].pv==='3,4,5'&&rows[1].pv==='0,1,2'&&rows.every(r=>r.last&&r.last.held===0)&&inp.touch===2&&p._errs.length===0,
        'real touch (Pixel 7, CDP): room 4 drawn with a finger along the solution (pen above the finger) — the loop bends round the snipper, 3 stars in 2 loops; counted as touch input',JSON.stringify({rows,won,inp}));});

    // 35d 存檔、暫停各自獨立
    await safe('35d separate saves',async()=>{const LOOP0=LPS([3,3,0,0,0,0]),DRIFT0=LPS([3,0,0,0,0,0]),MIR0=LPS([3,3,3,0,0,0]);
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.loop':LOOP0,'jfgame.drift':DRIFT0,'jfgame.mirror':MIR0,'jfgame.hub':OPEN10()}});await p.click('#bPlay');await toMapReady(p);
      // 手牽手島第 2 間：照解答圈第 1 圈 → 回地圖（暫停）。先凍住（第 23 節同一招）
      await p.evaluate(()=>GL.freeze(true));await toRoomB(p,1);await mouseShape(p,SOLP.bu2[0]);await poll(p,()=>!GL.drawing);
      const B0=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t,key:GL.key}));
      await p.click('#bMap');await toMapReady(p);
      const mid=await p.evaluate(()=>({loop:localStorage.getItem('jfgame.loop'),drift:localStorage.getItem('jfgame.drift'),mirror:localStorage.getItem('jfgame.mirror'),buddy:JSON.parse(localStorage.getItem('jfgame.buddy')),keys:Object.keys(localStorage).filter(k=>k.startsWith('jfgame.')).sort().join()}));
      // 鏡子島第 3 間：照鏡子島解答的第 1 圈（第 29 節的 SOL.mi3[0]）→ 回地圖（暫停）
      await p.evaluate(()=>{GL.freeze(true);GL.go(2,'mirror');});await poll(p,()=>JI.cur==='mirror'&&GL.room===2&&GL.flow==='play');await mouseCircle(p,107,162,62.6);await poll(p,()=>!GL.drawing);
      const M0=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t,key:GL.key}));
      await p.click('#bMap');await toMapReady(p);
      const fl=await p.evaluate(()=>({buddy:[ISLANDS.buddy.flow,ISLANDS.buddy.room],mirror:[ISLANDS.mirror.flow,ISLANDS.mirror.room]}));
      await hop(p,'buddy');const goB=await p.textContent('#cGo');await p.click('#cGo');await poll(p,()=>JI.cur==='buddy'&&GL.flow==='play');
      const B1=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t,key:GL.key}));
      await p.click('#bMap');await toMapReady(p);await p.evaluate(()=>JI.enter('mirror','resume'));await poll(p,()=>JI.cur==='mirror'&&GL.flow==='play');
      const M1=await p.evaluate(()=>JSON.stringify({loops:GL.loops,alive:GL.state.g.map(a=>a.alive),t:GL.state.t,key:GL.key}));
      await p.click('#bMap');await toMapReady(p);
      const aft=await p.evaluate(()=>({loop:localStorage.getItem('jfgame.loop'),drift:localStorage.getItem('jfgame.drift'),st:GL.stats('buddy'),mirSt:GL.stats('mirror').rooms.map(R=>R.best).join('')}));
      const bv=mid.buddy;
      ok(mid.loop===LOOP0&&mid.drift===DRIFT0&&mid.mirror===MIR0&&!!bv&&JSON.stringify(Object.keys(bv))==='["v","plays","sec","rooms","input"]'&&bv.v===1&&bv.rooms.length===6&&JSON.stringify(Object.keys(bv.rooms[1]))==='["tries","wins","best","fewest","replays","loops","empty","snip","spike","big"]'
        &&bv.rooms[1].tries===1&&bv.rooms[1].loops===1&&bv.plays===1&&mid.keys==='jfgame.buddy,jfgame.drift,jfgame.hub,jfgame.loop,jfgame.mirror'&&aft.loop===LOOP0&&aft.drift===DRIFT0&&aft.mirSt==='333000'&&aft.st.rooms.length===6,
        'buddy save is separate: jfgame.buddy (same format as the loop save, same room fields); playing it leaves jfgame.loop, jfgame.drift and jfgame.mirror byte for byte the same',JSON.stringify({sameLoop:mid.loop===LOOP0,sameDrift:mid.drift===DRIFT0,sameMirror:mid.mirror===MIR0,keys:mid.keys,buddy:bv&&{keys:Object.keys(bv),n:bv.rooms.length,r2:bv.rooms[1]}}));
      ok(fl.buddy[0]==='paused'&&fl.buddy[1]===1&&fl.mirror[0]==='paused'&&fl.mirror[1]===2&&goB==='Continue room 2'&&B0===B1&&JSON.parse(B0).loops===1&&JSON.parse(B0).key==='bu2'&&M0===M1&&JSON.parse(M0).key==='mi3'&&JSON.parse(M0).loops===1&&p._errs.length===0,
        'buddy island and mirror island pause separately: buddy room 2 and mirror room 3 (one loop each) both resume exactly where they were',JSON.stringify({fl,goB,b:B0===B1,m:M0===M1,errs:p._errs}));});

    // 35e 確定性＋靜止
    await safe('35e still and deterministic',async()=>{const NC=vmC();
      const runN=(C,key,n)=>{const def=C.ROOMS.find(r=>r.key===key),st=C.newState(def),s0=JSON.stringify({g:st.g,cut:st.cut});for(let i=0;i<n;i++)C.step(st,def);return [s0,JSON.stringify({g:st.g,cut:st.cut}),+st.t.toFixed(3)];};
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':OPEN10()}});await p.click('#bPlay');await toMapReady(p);
      const keys=await p.evaluate(()=>GLCORE.SETS.buddy);
      const inPage=await p.evaluate(([ks,src])=>{const f=eval('('+src+')');return ks.map(k=>f(GLCORE,k,600));},[keys,runN.toString()]);
      const rows=keys.map((k,i)=>{const n=runN(NC,k,600);return {k,still:n[0]===n[1]&&inPage[i][0]===inPage[i][1],same:n[1]===inPage[i][1],t:n[2]};});
      const at=keys.map(k=>{const d=NC.ROOMS.find(r=>r.key===k);return JSON.stringify(NC.newState(d).g.map(a=>[a.x,a.y]))===JSON.stringify(d.at);});
      ok(keys.join()===KEYS.join()&&rows.every(r=>r.still&&r.same&&r.t===10)&&at.every(Boolean),'buddy rooms stand still: after 10 s (600 steps) every gummy (and the snipper) is exactly where it started, in the page and in node, bit for bit; they start at the room data',JSON.stringify({rows,at}));
      const sol=KEYS.map(k=>{const def=NC.ROOMS.find(r=>r.key===k),st=NC.newState(def);let n=0,bad='';for(const P of SOLP[k]){const ev=coreLoop(NC,def,st,P);n++;if(!ev.ok||(ev.held||[]).length)bad=JSON.stringify(ev);}return {k,n,left:st.left,N:def.stars[0],bad};});
      ok(sol.every(s=>s.left===0&&s.n<=s.N&&!s.bad),'the solution loops catch every gummy within N in node\'s GLCORE too (same points as the real mouse), nobody held',JSON.stringify(sol));
      await toRoomB(p,3);const a0=await p.evaluate(()=>({g:JSON.stringify(GL.state.g.map(a=>[a.x,a.y])),c:JSON.stringify([GL.state.cut.x,GL.state.cut.y]),t:GL.state.t}));await frames(p,60);
      const a1=await p.evaluate(()=>({g:JSON.stringify(GL.state.g.map(a=>[a.x,a.y])),c:JSON.stringify([GL.state.cut.x,GL.state.cut.y]),t:GL.state.t}));
      const S=await p.evaluate(P=>P.map(([x,y])=>GL.toScreen(x,y)),[[40,460],[70,450],[100,440]]);await p.mouse.move(S[0].x,S[0].y);await p.mouse.down();for(const s of S.slice(1))await p.mouse.move(s.x,s.y);
      await poll(p,()=>GL.drawing);const h0=await p.evaluate(()=>({t:GL.state.t,hold:GL.hold}));await frames(p,20);const h1=await p.evaluate(()=>({t:GL.state.t,hold:GL.hold}));
      await p.mouse.up();await poll(p,()=>!GL.drawing);await frames(p,10);const h2=await p.evaluate(()=>({t:GL.state.t,hold:GL.hold}));
      ok(a0.g===a1.g&&a0.c===a1.c&&a1.t>a0.t&&a0.g===JSON.stringify(GLCORE_AT.bu4)&&h0.hold&&h1.hold&&h0.t===h1.t&&!h2.hold&&h2.t>h1.t&&p._errs.length===0,
        'in the real page a buddy room stays still for 60 frames (time runs, nothing moves); drawing holds it (GL.hold, time stops), letting go starts it again',JSON.stringify({moved:a0.g!==a1.g,t:[a0.t,a1.t],h:[h0,h1,h2]}));});

    // 35f 規則（node 的 GLCORE）
    await safe('35f buddy rule',async()=>{const C=vmC(),D=k=>C.ROOMS.find(r=>r.key===k);
      const circle=(x,y,R)=>{const P=[];for(let i=0;i<=36;i++){const a=i/36*Math.PI*2*0.97;P.push([x+Math.cos(a)*R,y+Math.sin(a)*R]);}return P;};
      const evAt=(k,P,st)=>{const d=D(k);st=st||C.newState(d);const L=C.newLine(d);for(const [x,y] of P){C.extend(L,d,x,y);if(L.broken)break;}return {ev:C.evaluate(L,st),st,d};};
      const J=x=>JSON.stringify(x);
      const one=evAt('bu1',circle(96,140,30)).ev,pair=evAt('bu1',circle(128,170,60)).ev,mixed=evAt('bu5',circle(110,240,62)),chain=evAt('bu5',circle(80,206,70)).ev,empty=evAt('bu2',circle(180,100,20)).ev;
      // 被拉住的不會被 capture：mixed 那一圈抓到 5、1 被拉住 → capture 之後 5 不在、0～2 都還在
      C.capture(mixed.st,mixed.ev.caught);const left=mixed.st.g.filter(a=>a.alive).map(a=>a.id).join();
      ok(J(one)==='{"ok":true,"why":"held","caught":[],"held":[0]}'&&J(pair)==='{"ok":true,"why":null,"caught":[0,1,2],"held":[]}'&&J(mixed.ev)==='{"ok":true,"why":null,"caught":[5],"held":[1]}'&&left==='0,1,2,3,4,6,7'
        &&J(chain)==='{"ok":true,"why":"held","caught":[],"held":[0,1]}'&&J(empty)==='{"ok":true,"why":"empty","caught":[],"held":[]}',
        'buddy rule: one of a pair alone is held (nothing caught); the whole pair is caught; in the same loop other gummies are still caught and only the split group is held (and not captured); two of a three-chain → both held; a loop round just the rope catches nothing',J({one,pair,mixed:mixed.ev,left,chain,empty}));
      // 舊房間：沒有 links → evaluate 的結果、newState 的欄位跟以前一樣
      const r1=D('r1'),s1=C.newState(r1),L1=C.newLine(r1);for(const [x,y] of circle(180,240,80))C.extend(L1,r1,x,y);const e1=C.evaluate(L1,s1);
      const mi=D('mi1'),sm=C.newState(mi),Lm=C.newLine(mi);for(const [x,y] of circle(88,150,40))C.extend(Lm,mi,x,y);const em=C.evaluate(Lm,sm);
      ok(Object.keys(e1).join()==='ok,why,caught'&&Object.keys(em).join()==='ok,why,caught'&&Object.keys(s1).join()==='t,g,cut,rnd,left'&&Object.keys(sm).join()==='t,g,cut,rnd,left'&&Object.keys(C.newState(D('bu1'))).join()==='t,g,cut,rnd,left,links',
        'old rooms are unchanged by the rule: their evaluate result has no held field and their state no links field (only buddy rooms have them)',J({e1:Object.keys(e1),em:Object.keys(em),s1:Object.keys(s1)}));});

    // 35g 設計規則（bot）
    await safe('35g design rule',async()=>{const {spawn}=require('child_process');const run=S=>new Promise(res=>{let o='';const c=spawn('node',[path.join(__dirname,'loop_bot.js'),'1000',S],{env:{...process.env,ISLE:'buddy',WITHIN:'1',PATCH:''}});
        c.stdout.on('data',d=>o+=d);c.on('close',()=>res(o.trim().split('\n').filter(l=>l.startsWith('{')).map(l=>JSON.parse(l))));});
      const [P,N,K]=await Promise.all(['patient','now','careless'].map(run));const TEACH=['bu1','bu2'],rows=[],bad=[];
      for(const r of P){const n=N.find(x=>x.key===r.key),k=K.find(x=>x.key===r.key),L=r.stars[0],bar=TEACH.includes(r.key)?25:10,worst=j=>Math.min(r.within[j],n.within[j],k.within[j]);
        rows.push(`${r.key}:N${L} worst ${worst(L)}%/${L>1?worst(L-1):'-'}% patient ${r.within[L]}%/${L>1?r.within[L-1]:'-'}% now ${n.within[L]}% careless ${k.within[L]}% solver ${SOL[r.key].length}`);
        if(!(worst(L)>=bar&&(L===1||worst(L-1)<bar||r.within[L-1]<90)&&r.within[L]>=90&&r.stars[1]===L+2&&LIMB[r.key]===L&&SOL[r.key].length<=L))bad.push(r.key);}
      ok(P.length===6&&N.length===6&&K.length===6&&bad.length===0,'buddy design rule: each limit N is the smallest N where the worst of the three bots clears ≥10% (teaching rooms 25%) and the rope-wise bot ≥90%; stars [N, N+2]; the solver needs ≤ N loops',JSON.stringify({rows,bad}));});

    // 35h 看得到（讀畫素）＋被拉住
    await safe('35h pixels and held',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':OPEN10()}});await p.click('#bPlay');await toMapReady(p);
      await toRoomB(p,5);await poll(p,()=>GL.banner===0,null,8000);await frames(p,3);
      // 地板：沒有格子的地方（45,45）＝奶油色；直條橫條交叉的地方（75,75）比較紅。這兩個地方示範的長圈、手、軟糖、刺都碰不到（bu6 最上面的軟糖在 y 104）
      //   門檻（0.13.0 實測 412×915 dsf 2）：空白 (254,248,238)、交叉 (248,212,205)；圈圈島薄荷綠 (224,246,241)；鏡子島 mi6 的粉紅 (250,237,246)
      //   奶油色跟鏡子島的粉紅差在「綠比藍多」（奶油 +10、粉紅 −9），跟薄荷綠差在紅（254 對 224）
      const plain=await patch(p,45,45,8),cross=await patch(p,75,75,8);
      await p.evaluate(()=>GL.go(0));await poll(p,()=>JI.cur==='loop'&&GL.room===0&&GL.flow==='play');await frames(p,5);const mint=await patch(p,40,430,60);
      await p.evaluate(()=>GL.go(5,'mirror'));await poll(p,()=>JI.cur==='mirror'&&GL.room===5&&GL.flow==='play');await poll(p,()=>GL.banner===0,null,8000);await frames(p,5);const pink=await patch(p,282,196,8);
      const cream=c=>c[0]>=245&&c[1]>=228&&c[2]>=210&&c[1]-c[2]>=5&&c[0]-c[2]>=8&&c[0]-c[2]<=40;
      ok(cream(plain)&&cross[0]>=235&&(cross[0]-cross[1])-(plain[0]-plain[1])>=12&&!cream(mint)&&!cream(pink)&&p._errs.length===0,
        'buddy room look: a cream picnic-cloth floor with pale red checks (the crossings redder than the plain squares); different from the mint loop island and the pink mirror island',JSON.stringify({plain,cross,mint,pink}));
      // 顏色：同一組同色、沒牽手的跟每一組都不同色（bu6：三組＋兩隻）
      await toRoomB(p,5);const hx=await p.evaluate(()=>GL.def.links.map(G=>G.map(i=>GL.hix(i)))),hs=await p.evaluate(()=>[7,8].map(i=>GL.hix(i)));
      const gh=hx.map(G=>G[0]);
      ok(hx.every(G=>G.every(h=>h===G[0]))&&new Set(gh).size===gh.length&&hs.every(h=>!gh.includes(h)),'each buddy group shares one colour; groups differ; gummies without a buddy never share a group\'s colour',JSON.stringify({hx,hs}));
      // 糖繩：bu2 上面那一對（78,130）～（282,130）隔 204：鬆的時候往下垂（垂下來的曲線上是糖繩、兩隻中間的直線上是地板）。
      //   取 u＝0.2、0.3、0.4、0.6、0.7、0.8 六個點（u＝0.5 那裡下面是中間那隻軟糖）；每個點 6×6 的平均：糖繩＝紅 ≥200、綠 ≤175（地板綠 ≥195；糖繩上的白色虛線會讓少數點變淡）
      //   0.13.0 實測（每一輪 6 個點、5 輪）：鬆的時候曲線 30/30、直線 0/30；拉直的時候直線 25/30、曲線 0/30
      await toRoomB(p,1);await poll(p,()=>GL.banner===0,null,8000);await frames(p,3);
      const U=[0.2,0.3,0.4,0.6,0.7,0.8],isRope=c=>c[0]>=200&&c[1]<=175;
      const ropeAt=async sag=>{let n=0;for(const u of U)if(isRope(await patch(p,78+204*u,130+2*u*(1-u)*sag,6)))n++;return n;};
      const r0=await p.evaluate(()=>({...GL.buddy})),s0={curve:await ropeAt(22),line:await ropeAt(0)};
      // 圈只包住左邊那一隻（不放開）→ 預覽：那一對會被拆開 → 糖繩拉直（GL.buddy.taut 1）
      const half=[];for(let i=0;i<=30;i++){const a=i/30*Math.PI*2*0.95;half.push([78+Math.cos(a)*30,130+Math.sin(a)*30]);}
      const pv=await mouseShape(p,half,{hold:true});await frames(p,3);const r1=await p.evaluate(()=>({...GL.buddy})),s1={curve:await ropeAt(22),line:await ropeAt(0)};
      await p.screenshot({path:`${OUT}/buddy-taut.png`});
      const st0=await p.evaluate(()=>({g:JSON.stringify(GL.state.g.map(a=>[a.x,a.y,a.alive])),empty:GL.stats('buddy').rooms[1].empty}));
      await p.mouse.up();await poll(p,()=>!GL.drawing);const tug=await poll(p,()=>GL.buddy.tug>=1&&{...GL.buddy},null,3000);   // 放手之後的下一幀才畫得到抖動（放手那一刻 GL.buddy 還是放手前那一幀的）
      const r2=await p.evaluate(()=>({last:GL.lastLoop,loops:GL.loops,g:JSON.stringify(GL.state.g.map(a=>[a.x,a.y,a.alive])),empty:GL.stats('buddy').rooms[1].empty,hs:document.getElementById('hStatus').textContent}));
      await p.screenshot({path:`${OUT}/buddy-held.png`});
      ok(r0.ropes===2&&r0.taut===0&&s0.curve>=5&&s0.line<=1&&!!pv&&pv.ok&&pv.why==='held'&&J0(pv.held)==='[0]'&&r1.taut===1&&s1.line>=4&&s1.curve<=1&&p._errs.length===0,
        'ropes are drawn between buddies and sag; while a loop would split a pair (preview held) that rope pulls straight — the rope pixels move from the sagging curve onto the straight line',JSON.stringify({r0,s0,pv,r1,s1}));
      ok(r2.last&&r2.last.why==='held'&&r2.last.caught===0&&r2.last.held===1&&r2.last.counted&&r2.loops===1&&!!tug&&tug.tug===1&&tug.taut===1&&r2.g===st0.g&&r2.empty===st0.empty+1&&/Last loop!/.test(r2.hs)&&p._errs.length===0,
        'letting go: the split pair is held — counts as a loop (Last loop!), saved as "missed" (no new save field), the held gummy tugs towards its buddy, nobody moves or disappears',JSON.stringify({...r2,tug}));});

    // 35i 文字
    await safe('35i texts',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':OPEN10()}});await p.click('#bPlay');await toMapReady(p);
      const en=await p.evaluate(()=>[0,1,2,3,4,5].map(i=>ISLANDS.buddy.name(i)));
      await toRoomB(p,0);await frames(p,3);const fEn=await poll(p,()=>GL.hint&&GL.fit.hint>0&&{fit:GL.fit,hint:GL.hint,hud:document.getElementById('hRoom').textContent},null,6000);
      await p.screenshot({path:`${OUT}/buddy-room1-en.png`});
      await p.click('#bMap');await toMapReady(p);await toggleLang(p);await poll(p,()=>document.documentElement.lang==='zh-Hant');
      const zh=await p.evaluate(()=>[0,1,2,3,4,5].map(i=>ISLANDS.buddy.name(i)));
      await toRoomB(p,0);await frames(p,3);const fZh=await poll(p,()=>GL.fit.hint>0&&{fit:GL.fit,hint:GL.hint,hud:document.getElementById('hRoom').textContent},null,6000);
      await p.screenshot({path:`${OUT}/buddy-room1-zh.png`});
      const cjk=/[\u3000-\u9fff\uff00-\uffef]/;
      ok(en.join('|')==='Hold hands|Stretch the loop|Spike in the middle|Round the snipper|Three friends|Everybody together'&&zh.join('|')==='手牽手|把圈拉長|中間有刺|繞過剪剪蟲|三個好朋友|大家手牽手'&&en.every(x=>!cjk.test(x))&&zh.every(x=>cjk.test(x))
        &&!!fEn&&fEn.hint&&fEn.fit.hint<=fEn.fit.hintMax&&fEn.fit.name<=fEn.fit.field&&fEn.hud==='Room 1/6'&&!!fZh&&fZh.fit.hint<=fZh.fit.hintMax&&fZh.fit.name<=fZh.fit.field&&fZh.hud==='第 1/6 間'&&p._errs.length===0,
        'buddy texts: 6 room names in en and zh-Hant (no CJK in English); room 1 shows the buddy hint (text + a stretched demo loop) and it fits; room names fit',JSON.stringify({en,zh,fEn,fZh}));});
  }

  // 36) 手牽手島放上地圖（0.13.0）：第 10 座島（SLOTS 最後一格）、門檻 ★80
  //     a. 全新紀錄：第 10 座（最後一座）、名牌「🔒」、卡片「在果凍膜島過 4 間」、JI.enter／GL.go 都進不去、jfgame.buddy 沒有寫；大按鈕帶你去彈彈島；★ 0/180；副標題 10 座島 · 60 個房間（英／中）
  //     b. 差一間 → 開島：0.25.0 起九座島一起在第 49 節測
  //     c. 0.12.x 的紀錄（mapN 9）：★90 → 第一次打開地圖只慶祝手牽手島（漂漂島、糖管島、鏡子島、果凍膜島不再慶祝）、鏡頭移過去再回來；重新整理不再慶祝；★79 → 照鎖、不慶祝，記下 mapN 10
  //     d. 先跳到漂漂島（放漂漂島的歌），再用滑鼠拖地圖捲過去、點手牽手島：圈圈引擎的落地音效（touch）、音樂換回圈圈島的歌（0.13.0 不加新歌，見 history.md）、聲音真的有在排程；
  //        卡片名字／說明／房間磚、莓果紅配色（字的對比照 0.9.0 的量法：不輸其他九座島裡最低的、而且 ≥4.5）；進第 1 間音樂照樣是圈圈島的歌
  //     e. 地圖上的裝飾（讀畫素）：只有手牽手島有紅白格子野餐布＋淡珊瑚色的島面
  //     f. 各種螢幕（280 寬、iPhone、Pixel、平板、橫向、桌機 1920×1080）：捲到手牽手島時島整顆在畫面裡（不被卡片蓋住）、名牌在畫面裡、不跟別的名牌重疊；點得到、卡片名字不被切掉
  {
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const LOOKS_ALL={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1};
    const FLS=o=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
    const LPS=a=>JSON.stringify({v:1,plays:9,sec:600,rooms:a.map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:b?2:0,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:9,pen:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const FL72=FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]));
    const FL68=FLS({...all3([...SETS.fling,...SETS.wind,...SETS.door,'c1','c2','c3','c4']),c5:2});   // 22×3＋2＝★68（33 節同一份）
    const PIPE11=FLS({p1:3,p2:3,p3:3,p4:2});   // ★11 → 一共 ★79；餅乾島第 5 間（c5）補成三星＝★80（餅乾島第 6 間是 0，所以不會順便全破）
    const HUBB=o=>JSON.stringify({v:1,at:'fling',opened:9,pick:['fling'],hops:12,cleared:{},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1},seen:LOOKS_ALL,got:LOOKS_ALL,hat:'',mapN:10,...o});   // ★79 以上星星路的造型全都拿到了（最多 ★72）：got／seen 全滿，才不會多出造型的慶祝
    const OPEN10=o=>JSON.stringify({...JSON.parse(HUB_OPEN),mapN:10,...o});
    const cardInfo=p=>p.evaluate(()=>({name:document.getElementById('cName').textContent,how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,isl:document.getElementById('card').dataset.isl,
      locked:document.getElementById('card').classList.contains('locked'),t:[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''),
      pill:document.querySelector('#iBuddy .pill i').textContent,pname:document.querySelector('#iBuddy .pill b').textContent,rn:document.getElementById('rN').textContent}));
    const hubSave=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('jfgame.hub')));
    const inV=(p,id)=>p.evaluate(([id,s])=>new Function('id','return ('+s+')(id)')(id),[id,INVIEW.toString()]);
    const pal=p=>p.evaluate(()=>{const hex=s=>{s=s.trim();if(s[0]==='#'){const h=s.length===4?s.slice(1).split('').map(x=>x+x).join(''):s.slice(1);return [0,2,4].map(i=>parseInt(h.substr(i,2),16));}return s.match(/[\d.]+/g).slice(0,3).map(Number);};
      const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);});return 0.2126*r+0.7152*g+0.0722*b;},cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
      const out={},d=document.createElement('div');document.body.appendChild(d);
      for(const id of ['sea','fling','loop','wind','door','cookie','drift','pipe','mirror','film','buddy']){d.dataset.isl=id;const S=getComputedStyle(d),v=k=>hex(S.getPropertyValue(k));
        out[id]={sh1:S.getPropertyValue('--sh1').trim(),rgb:v('--sh1'),txt1:+cr(v('--txt'),v('--sh1')).toFixed(2),txt2:+cr(v('--txt'),v('--sh2')).toFixed(2),note:+cr(v('--note'),v('--sh2')).toFixed(2),ink:+cr(v('--ink'),v('--b1')).toFixed(2)};}
      d.remove();return {out,card:getComputedStyle(document.getElementById('card')).getPropertyValue('--sh1').trim()};});

    // 36a 全新紀錄
    await safe('36a fresh save',async()=>{const p=await open(b,{width:412,height:915},'');const sub=await p.textContent('#tSub');await p.click('#bPlay');await toMapReady(p);
      const m=await p.evaluate(()=>({gate:JI.rule.rooms+JI.rule.after('buddy'),lk:JI.locked('buddy'),ids:JI.layout.ids.join(),btns:document.querySelectorAll('.isl-btn').length}));
      await p.evaluate(()=>{JI.enter('buddy',0);GL.go(0,'buddy');});await frames(p,10);const refused=await p.evaluate(()=>({cur:JI.cur,flow:JI.flow,buddy:localStorage.getItem('jfgame.buddy')}));
      if(refused.cur){await p.evaluate(()=>document.getElementById('bMap').click());await toMapReady(p);}   // 沒擋住（壞掉時）：先回地圖，後面照樣量、照樣記 FAIL
      await hop(p,'buddy');const c=await cardInfo(p);await p.screenshot({path:`${OUT}/buddy-map-locked.png`});
      await p.click('#cGo');const back=await poll(p,()=>JI.flow==='map'&&JI.at!=='buddy'&&JI.at,null,4000);
      const q=await open(b,{width:412,height:915},'?lang=zh-Hant');const subZh=await q.textContent('#tSub');await q.click('#bPlay');await toMapReady(q);await hop(q,'buddy');const cz=await cardInfo(q);
      ok(m.gate==='4film'&&m.lk&&m.ids==='fling,loop,wind,door,cookie,drift,pipe,mirror,film,buddy'&&m.btns===10&&refused.cur===null&&refused.flow==='map'&&refused.buddy===null&&c.isl==='buddy'&&c.locked&&c.pill==='🔒'&&c.name==='Buddy Island'&&c.how===LOCKHOW('Jelly Film Island',0)&&c.go==='Go to Fling Island'&&c.rn==='★ 0/180'&&back==='fling'
        &&cz.name==='手牽手島'&&cz.how===LOCKHOWZ('果凍膜島',0)&&cz.pill==='🔒'&&['手牽手島','手牽手'].includes(cz.pname)&&cz.go==='去彈彈島'&&cz.rn==='★ 0/180'&&sub==='10 islands · 60 rooms'&&subZh==='10 座島 · 60 個房間'&&p._errs.length===0&&q._errs.length===0,
        'fresh save: Buddy Island is the 10th (last) island, locked behind Jelly Film Island (pill, card, JI.enter and GL.go refused, nothing saved); the big button takes you to Fling Island; ★ 0/180; subtitle 10 islands · 60 rooms (en / zh-Hant)',JSON.stringify({sub,subZh,m,refused,c,back,cz}));});

    // 36b「門檻差一點 → 到了」：0.25.0 起開島改成「前一座過 4 間」，九座島一起在第 49 節測

    // 36c 0.12.x 的紀錄（mapN 9）
    await safe('36c 0.12.x saves',async()=>{const hub=HUBB({mapN:9,opened:30,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},hat:'crown'});
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':hub}});
      // 0.13.0：v0 改用 27c 的量法（在按「開始」的點擊處理裡記，flow 要已經是 map）。我自己的 36c 一開始也用舊量法：手牽手島要第 43 幀才進畫面，窗很寬，但一樣是競態，一起改。
      await p.evaluate(s=>{const f=new Function('id','return ('+s+')(id)');document.getElementById('bPlay').addEventListener('click',()=>{window.__v0={flow:JI.flow,buddy:f('buddy'),y:JI.cam.y};});},INVIEW.toString());
      await p.click('#bPlay');await toMapReady(p);const V0=await p.evaluate(()=>window.__v0||null),v0=!V0||V0.flow!=='map'||V0.buddy;
      const ce=await poll(p,()=>JI.cele&&{q:JI.celeQ.map(c=>c.id+':'+c.kind).join(),fresh:JI.fresh.join(),total:JI.total()},null,4000);
      const seen=await poll(p,([s])=>JI.cele&&JI.cele.id==='buddy'&&new Function('id','return ('+s+')(id)')('buddy')&&{y:JI.cam.y,max:JI.cam.max},[INVIEW.toString()],4000);
      const h1=await hubSave(p);const done=await poll(p,([s])=>!JI.cele&&new Function('id','return ('+s+')(id)')('fling'),[INVIEW.toString()],12000);
      ok(!!ce&&ce.q==='buddy:open'&&ce.fresh==='buddy'&&ce.total===90&&!v0&&!!seen&&seen.y>0&&h1.mapN===10&&h1.unlocked.buddy===1&&h1.unlocked.film===1&&h1.unlocked.mirror===1&&h1.unlocked.pipe===1&&h1.unlocked.drift===1&&!!done&&p._errs.length===0,
        '0.12.x save (mapN 9, ★90): the first map celebrates only the new Buddy Island (Drift, Pipe, Mirror and Jelly Film Island are not celebrated again); the camera moves down to show it, then back to the hero',JSON.stringify({v0:V0,ce,seen,mapN:h1.mapN,unl:h1.unlocked}));
      await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await frames(p,30);
      const r2=await p.evaluate(()=>({cele:JI.cele,q:JI.celeQ.length,lk:JI.locked('buddy')}));
      ok(!r2.cele&&r2.q===0&&!r2.lk&&p._errs.length===0,'after reload: Buddy Island is open and not celebrated again',JSON.stringify(r2));
      const q=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL68,'jfgame.pipe':PIPE11,'jfgame.hub':HUBB({mapN:9,cleared:{fling:1,wind:1,door:1}})}});
      await q.click('#bPlay');await toMapReady(q);await frames(q,20);const r4=await q.evaluate(()=>({total:JI.total(),lk:JI.locked('buddy'),cele:JI.cele,q:JI.celeQ.length}));const h4=await hubSave(q);
      ok(r4.total===79&&r4.lk&&!r4.cele&&r4.q===0&&h4.mapN===10&&!h4.unlocked.buddy&&q._errs.length===0,'0.12.x save (mapN 9) at ★79: Buddy Island stays locked, no celebration; the hub now remembers the 10-island map',JSON.stringify({r4,mapN:h4.mapN}));});

    // 36d 跳過去、聲音、卡片、配色
    await safe('36d hop, music, card',async()=>{const hub=HUBB({opened:30,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1},hat:'crown'});
      const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':hub}});
      await p.click('#bPlay');await toMapReady(p);await frames(p,10);
      // 先跳到漂漂島（圈圈引擎放漂漂島的歌）
      await hop(p,'drift');const dr=await poll(p,()=>GLAUDIO.theme==='drift'&&(GLAUDIO.stats()||{}).state==='running'&&GLAUDIO.theme,null,6000);
      const sea=await p.evaluate(()=>{const cv=document.getElementById('cv');for(let y=JI.cam.top+40;y<JI.cam.bottom-20;y+=6)for(const x of [innerWidth/2,innerWidth/2-24,innerWidth/2+24])if(document.elementFromPoint(x,y)===cv)return {x,y};return null;});
      const max=await p.evaluate(()=>JI.cam.max);
      if(sea){await p.mouse.move(sea.x,sea.y);await p.mouse.down();for(let k=1;k<=10;k++)await p.mouse.move(sea.x,sea.y-k*(max+40)/10);await p.mouse.up();}
      const vis=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('buddy'),[INVIEW.toString()],3000);
      const cnt=()=>p.evaluate(()=>{const g=(GLAUDIO.stats()||{counts:{}}).counts,f=(JFAUDIO.stats()||{counts:{}}).counts;return {touch:g.touch||0,gStick:g.stick||0,stick:f.stick||0};});
      const a0=await cnt();await p.click('#iBuddy');const landed=await poll(p,()=>JI.flow==='map'&&JI.at==='buddy',null,4000);await frames(p,3);const a1=await cnt();
      const mus=await poll(p,()=>{const s=GLAUDIO.stats();return s&&s.theme==='loop'&&s.state==='running'&&s;},null,6000);const n0=mus&&mus.scheduled;
      const n1=(await poll(p,n0=>{const s=GLAUDIO.stats();return s&&s.scheduled>n0&&s.scheduled;},n0||0,10000))||await p.evaluate(()=>GLAUDIO.stats().scheduled),au=await p.evaluate(()=>JI.audio());
      const sw=mus?mus.switchLog.map(s=>s.from+'>'+s.to).join():'';
      ok(dr==='drift'&&!!sea&&max>0&&!!vis&&!!landed&&a1.touch===a0.touch+1&&a1.stick===a0.stick&&a1.gStick===a0.gStick&&!!mus&&mus.musicOn&&/drift>loop$/.test(sw)&&n1>n0&&au.buddy.state==='running'&&au.film.state!=='running'&&p._errs.length===0,
        'hop to Drift Island (drift song), then drag the map down to Buddy Island and tap it: the loop engine\'s landing sound (touch, not stick); the music switches back to the Loop Island song (no new song in 0.13.0) and keeps scheduling notes',
        JSON.stringify({dr,sea,max,vis:!!vis,a0,a1,theme:mus&&mus.theme,sw,n0,n1,au:au.buddy,errs:p._errs}));
      const c=await cardInfo(p);await p.screenshot({path:`${OUT}/buddy-card.png`});const P=await pal(p);
      const D=P.out.buddy,others=['fling','loop','wind','door','cookie','drift','pipe','mirror','film'].map(k=>P.out[k]),minOf=k=>Math.min(...others.map(o=>o[k]));
      // 莓果紅：紅比綠、比藍都多很多（鏡子島的玫瑰紅藍比較多：紅只比藍多 52；糖果門島的橘紅綠比較多：紅只比綠多 68）
      const palOK=P.card===D.sh1&&D.sh1!==P.out.sea.sh1&&others.every(o=>o.sh1!==D.sh1)&&D.rgb[0]>D.rgb[1]+80&&D.rgb[0]>D.rgb[2]+80&&['txt1','txt2','note','ink'].every(k=>D[k]>=minOf(k)&&D[k]>=4.5);
      ok(c.isl==='buddy'&&!c.locked&&c.name==='Buddy Island'&&c.how==='Buddies hold hands: loop them together to catch them'&&c.t==='N_____'&&c.go==='Play room 1'&&c.pill==='★ 0/18'&&c.rn==='★ 90/180'&&palOK&&p._errs.length===0,
        'Buddy Island card: name, how-to, 6 room tiles (room 1 next), its own berry-red colours on the card; text contrast ≥4.5 and at least as good as the lowest of the other nine islands',
        JSON.stringify({c,card:P.card,buddy:D,min:Object.fromEntries(['txt1','txt2','note','ink'].map(k=>[k,minOf(k)])),sea:P.out.sea.sh1}));
      await p.click('#cGo');await poll(p,()=>JI.cur==='buddy'&&GL.key==='bu1'&&GL.flow==='play');await p.waitForTimeout(800);const inRoom=await p.evaluate(()=>{const s=GLAUDIO.stats();return {theme:s.theme,state:s.state,isl:document.body.dataset.isl};});
      ok(inRoom.theme==='loop'&&inRoom.state==='running'&&inRoom.isl==='buddy'&&p._errs.length===0,'inside a buddy room the Loop Island song keeps playing',JSON.stringify({inRoom,errs:p._errs}));});

    // 36e 地圖上的裝飾（讀畫素）：每座島的島面（橢圓）裡，「格子布的紅格」「淡珊瑚色的島面」各佔多少
    await safe('36e map decoration',async()=>{const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.hub':OPEN10()}});await p.click('#bPlay');await toMapReady(p);await frames(p,5);
      const R={};
      for(const id of ISLES){await p.evaluate(id=>JI.camTo(id),id);await frames(p,3);
        R[id]=await p.evaluate(id=>{const cv=document.getElementById('cv'),k=cv.width/innerWidth,P=JI.layout.pos[id],IR=JI.layout.IR;
          const x0=Math.round((P.x-IR*0.75)*k),y0=Math.round((P.y-IR*0.6)*k),W=Math.round(IR*1.5*k),Hh=Math.round(IR*0.95*k),d=cv.getContext('2d').getImageData(x0,y0,W,Hh).data;let cloth=0,top=0,n=0;
          for(let j=0;j<Hh;j++)for(let i=0;i<W;i++){const dx=(i/k-IR*0.75)/(IR*0.75),dy=(j/k-IR*0.5)/(IR*0.5);if(dx*dx+dy*dy>1)continue;n++;const o=(j*W+i)*4,r=d[o],g=d[o+1],bb=d[o+2];
            if(r>=215&&g>=90&&g<=170&&bb>=95&&bb<=175&&r-g>=60&&Math.abs(g-bb)<=14)cloth++;
            if(r>=235&&g>=170&&g<=215&&bb>=155&&bb<=200&&r-g>=35&&g-bb>=4&&g-bb<=24)top++;}
          return {cloth:+(cloth/n*100).toFixed(1),top:+(top/n*100).toFixed(1)};},id);}
      await p.evaluate(()=>JI.camTo('buddy'));await frames(p,3);await p.screenshot({path:`${OUT}/buddy-map-deco.png`});
      const others=ISLES.filter(k=>k!=='buddy');
      // 門檻（0.13.0 實測 412×915 dsf 2）：手牽手島 紅格 10.9%、島面 72.1%；其他九座島 兩種都是 0
      ok(R.buddy.cloth>=4&&R.buddy.top>=40&&others.every(k=>R[k].cloth<=0.3&&R[k].top<=3)&&p._errs.length===0,
        'Buddy Island has its own look on the map: a red-and-white checked picnic cloth on a pale coral top; no other island has the red checks or the coral top',JSON.stringify(R));});

    // 36f 各種螢幕
    await safe('36f screens',async()=>{const rows=[],bad=[];
      for(const [nm,w,h] of [['w280',280,653],['iphone',390,844],['pixel',412,915],['tablet',820,1180],['landscape',915,412],['desktop',1920,1080]]){
        const p=await open(b,{width:w,height:h},'',{seed:{'jfgame.hub':OPEN10()}});await p.click('#bPlay');await toMapReady(p);
        const v0=await inV(p,'buddy'),max=await p.evaluate(()=>JI.cam.max);
        await p.evaluate(()=>JI.camTo('buddy'));await frames(p,4);
        const r=await p.evaluate(([s])=>{const f=new Function('id','return ('+s+')(id)'),R=e=>{const q=e.getBoundingClientRect();return {left:q.left,top:q.top,right:q.right,bottom:q.bottom};};
          const pill=R(document.querySelector('#iBuddy .pill')),card=R(document.getElementById('card')),pills=[...document.querySelectorAll('.isl-btn:not(#iBuddy) .pill')].map(R).filter(q=>q.bottom>0&&q.top<innerHeight);
          const ov=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
          return {inV:f('buddy'),pillIn:pill.left>=-0.5&&pill.top>=-0.5&&pill.right<=innerWidth+0.5&&pill.bottom<=innerHeight+0.5,pillCard:ov(pill,card),pillPill:pills.some(q=>ov(q,pill)),IR:JI.layout.IR};},[INVIEW.toString()]);
        const hopped=await hop(p,'buddy')&&await poll(p,()=>JI.at==='buddy'&&JI.flow==='map',null,4000);
        const nm2=await p.evaluate(()=>{const e=document.getElementById('cName');return {t:e.textContent,fit:e.scrollWidth<=e.clientWidth+1};});
        rows.push(`${nm}: IR ${r.IR} max ${max} start ${v0?'in view':'scroll'} in view ${r.inV} pill ${r.pillIn?'in':'OUT'}${r.pillCard?' UNDER CARD':''}${r.pillPill?' OVERLAPS':''} hop ${!!hopped} name "${nm2.t}" ${nm2.fit?'fits':'CLIPPED'}`);
        // 一打開地圖（英雄在彈彈島）手牽手島不在畫面裡的螢幕，地圖一定要能捲（max>0）
        if(!r.inV||!r.pillIn||r.pillCard||r.pillPill||!hopped||nm2.t!=='Buddy Island'||!nm2.fit||(!v0&&!(max>0))||p._errs.length)bad.push(nm);
        await p.screenshot({path:`${OUT}/buddy-map-${nm}.png`});await p.context().close();}
      ok(bad.length===0,'screens (280 wide, iPhone, Pixel, tablet, landscape, desktop 1920×1080): scrolled to Buddy Island it is whole on screen (not under the card), its pill is on screen and overlaps no other pill; tapping it lands there and the card name fits',JSON.stringify({rows,bad}));});
  }

  // 37) 開機的第一小節不會被跳掉（jelly 0.12.1；35、36 留給第 10 座島）。
  //     以前：按「開始」才建 AudioContext、startMusic(那一刻＋0.15 秒)；同一個點擊工作接著當場算 ui 音、畫地圖，結束後畫面先畫一兩幀，CPU 很慢時第一次排程 tick
  //       晚到起點之後（12/21 trace：節流 4～6 倍＋負載 8～14，第一次 tick 落後起點 39～201 ms；門檻 30 ms）→ realign 把它當成「落後」、跳到下一個小節線
  //       ＝ 前奏第一小節整個沒了、2.1～2.5 秒沒音樂（01-team 第 16 條：節流 4 倍＋負載 8 2/4、6 倍 4/4）。兩套引擎同一行、同一個問題。
  //     現在：還一格都沒排就落後的話，整首的起點挪到「那一刻＋0.12 秒」（stats().startShift），從第一小節第一格開始；不算 late。之後的落後照舊跳到下一個小節線。
  //     確定性的量法：把「點擊工作剩下的部分」放大——包住 API.start（引擎第一次建起來的那一次），回來之後在同一個工作裡空轉到音訊時鐘超過起點 LAG
  //       （預設 0.4 秒，LAG37=秒 可以換；比門檻 30 ms 大很多）→ 第一次 tick 一定晚到起點之後 ≥ LAG，不靠機器忙不忙。
  //     a. 彈系引擎在彈彈島冷開機　b. 圈圈型引擎在圈圈島冷開機　c. 彈系引擎在餅乾島冷開機（第一格四個音都還沒算，走 0.11.2 的「記著等」）　d. 圈圈型引擎在漂漂島冷開機
  //     每一種看：
  //       ① 量的工具：第一次 tick 開始時已經落後起點 ≥ LAG − 5 ms（真的注入了）
  //       ② 沒有跳小節：排完第一小節（第二小節第一格也排了、記著等的音都放了）之前 late 都是 0；起點只挪一次（startShift.n＝1），挪到「第一次 tick 的時鐘＋100～200 ms」
  //       ③ 第一小節就是前奏的第一小節：從挪過去的起點開始的那一小節，排程 tick／急件工作放的音（離起點的位移到 0.1 ms、取樣數）跟離線算圖（render：不經過 tick）的
  //          第一小節一模一樣；叫 start 時已經晚了的音（start 的時間＝當下的音訊時鐘）只比取樣數、不比時間——CPU 沒滿時不能有
  //     e. 對齊拍子的音效跟著挪過去的起點走（引擎裡 origin 跟 barStart 一起挪）：a 那一頁放一次過關的 jar（兩拍的解決句對齊「下一拍」），
  //        解決句的第一個音離挪過去的起點正好整數拍（±0.002 拍）
  //     f. 已經開始之後的落後照舊跳到下一個小節線（只有「還一格都沒排」才挪）：a 那一頁排完第一小節之後，主執行緒空轉到落後 ≥ 0.4 秒 →
  //        下一次 tick late＋1、startShift 不變（n 跟 at 都一樣）、排程器又排到時鐘前面
  //     g. 第一次 tick 沒有晚（落後 ≤ 29 ms；ahead 是整數 ms，30 可能是 30.4＝引擎會挪，算「不一定」）的時候什麼都不變：第一個音就在原本的起點（±1 ms；叫 start 時已經過了的不比時間：開機時第一格的音還沒算好，算完才放，0.12.0 也一樣）、
  //        late 0、起點不挪（startShift.n＝0、at＝from）。機器很忙、第一次 tick 自己晚了的話就是 a 的情況：late 0、第一個音在原本的起點＋落後量＋0.3 秒以內（記錄是哪一種）
  //     e、f、g 看的是行為：引擎退回 0.12.0 時（沒有 startShift）照樣要過——這三項管的是「修正有沒有副作用」，修正本身由 a～d 釘住
  //     e、f、g 兩套引擎各測一次（整合時補：只測彈系引擎的時候，「圈圈型引擎挪了起點、origin 沒跟著挪」和「圈圈型引擎沒落後也挪」兩種弄壞都抓不到）：
  //       彈系＝a 那一頁、過關的 jar；圈圈型＝b 那一頁、全部抓到的 catch（一拍手鼓過門＋下一拍解決句，過門的第一個音對齊拍子；圈圈島對齊四分音符）
  {
    const LAG=process.env.LAG37!==undefined?+process.env.LAG37:0.4;
    const P37=`(()=>{const W=window,A=W.AudioContext;if(!A)return;const R=W.__p37={ctx:[],tk:[],st:[],mode:null,spin:null};const api=n=>n==='fl'?W.JFAUDIO:W.GLAUDIO;
      W.AudioContext=class extends A{constructor(...a){super(...a);R.ctx.push(this);}};
      const os=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(w,...a){try{if(this.buffer)R.st.push({w:w||0,n:this.buffer.length,ct:this.context.currentTime,off:this.context instanceof OfflineAudioContext,mode:R.mode});}catch(e){}return os.call(this,w,...a);};
      const MC=W.MessageChannel;if(MC)W.MessageChannel=class extends MC{constructor(){super();const pt=this.port1,d=Object.getOwnPropertyDescriptor(MessagePort.prototype,'onmessage');let h=null;
        Object.defineProperty(pt,'onmessage',{configurable:true,get(){return h;},set(f){h=f;d.set.call(pt,function(e){const m=R.mode;R.mode='lane';try{return f.call(this,e);}finally{R.mode=m;}});}});}};
      const si=W.setInterval.bind(W),used=[];
      W.setInterval=function(fn,ms,...r){if(ms!==25||typeof fn!=='function')return si(fn,ms,...r);
        const nm=['fl','gl'].find(n=>!used.includes(n)&&api(n)&&api(n).stats()),c=R.ctx[R.ctx.length-1];used.push(nm);let n=0;
        return si(function(){const E=api(nm),s0=E.stats(),ct0=c?c.currentTime:null;const m=R.mode;R.mode='tick';let res;try{res=fn.apply(this,arguments);}finally{R.mode=m;}
          const s1=E.stats(),sh=s=>s.startShift?s.startShift.n:null;
          if(R.tk.length<4000)R.tk.push({nm,n:n++,t:performance.now(),ct0,ct1:c?c.currentTime:null,a0:s0.ahead,a1:s1.ahead,l0:s0.late,l1:s1.late,sh0:sh(s0),sh1:sh(s1)});return res;},ms,...r);};})();`;
    const HUB_AT=isle=>JSON.stringify({...JSON.parse(HUB_OPEN),at:isle});
    const NM={JFAUDIO:'fl',GLAUDIO:'gl'};
    // 冷開機一次：isle＝英雄所在的島（存檔的 at），A＝那座島的引擎，spin＝要不要把點擊工作放大
    const boot=async(isle,A,spin)=>{
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB_AT(isle)},init:P37});
      await poll(p,()=>JI.flow==='title');
      if(spin)await p.evaluate(([A,LAG])=>{const API=window[A],o=API.start;API.start=function(...a){const first=!API.stats();const r=o.apply(this,a);const s=API.stats();
        if(first&&s){const t0=performance.now();let x=s;while(x.ahead>-LAG*1000&&performance.now()-t0<8000)x=API.stats();window.__p37.spin={ms:Math.round(performance.now()-t0),ahead:x.ahead};}return r;};},[A,LAG]);
      const c0=PRE_CPU();
      await p.click('#bPlay');await toMapReady(p);
      // 排完第一小節：第二小節的第一格也排了（bars ≥ 2），彈系引擎記著等的音也都放了（pq 0；圈圈型引擎沒有 pq）
      const w=await poll(p,([A,nm])=>{const s=window[A].stats();if(!(s&&s.bars>=2&&!(s.warm&&s.warm.pq)))return null;const R=window.__p37;
        return {s:{late:s.late,bars:s.bars,shift:s.startShift||null,BAR:s.barLen,theme:s.theme,idle:!!s.idle,calm:!!s.calm,reed:!!s.reed,musicOn:s.musicOn},
          tk1:R.tk.find(x=>x.nm===nm)||null,st:R.st.filter(x=>!x.off&&(x.mode==='tick'||x.mode==='lane')),spin:R.spin};},[A,NM[A]],30000);
      const cpu=PRE_BUSY(c0,PRE_CPU());
      return {p,w,cpu};};
    // ③：挪過去的起點開始的那一小節 vs 離線算圖的第一小節（render 的起點是 0.05 秒）
    const firstBar=async(p,A,w)=>{const S=w.s,at=S.shift?S.shift.at:null;
      const off=await p.evaluate(async([A,S])=>{const R=window.__p37,n0=R.st.length,sec=0.05+S.BAR+0.3;
        await window[A].render(sec,{theme:S.theme,segs:[{until:sec,idle:S.idle,reed:S.reed,calm:S.calm}]});return R.st.slice(n0).filter(x=>x.off);},[A,S]);
      const want=off.filter(x=>x.w>=0.05-0.001&&x.w<0.05+S.BAR-0.001).map(x=>({dt:Math.round((x.w-0.05)*1e4)/10,n:x.n})).sort((a,b)=>a.dt-b.dt||a.n-b.n);
      const got=at===null?[]:w.st.filter(x=>x.w>=at-0.001&&x.w<at+S.BAR-0.001).map(x=>({dt:Math.round((x.w-at)*1e4)/10,n:x.n,late:x.w-x.ct<=0.001})).sort((a,b)=>a.dt-b.dt||a.n-b.n);
      const bag=want.map(x=>x.dt+':'+x.n);let match=got.filter(x=>!x.late).every(x=>{const i=bag.indexOf(x.dt+':'+x.n);if(i<0)return false;bag.splice(i,1);return true;});
      const nb=bag.map(k=>+k.split(':')[1]);match=match&&got.filter(x=>x.late).every(x=>{const i=nb.indexOf(x.n);if(i<0)return false;nb.splice(i,1);return true;});
      const from=w.tk1?w.tk1.ct0+w.tk1.a0/1000:null,mus=w.st.map(x=>x.w),first=mus.length?Math.min(...mus):null;
      return {want:want.length,got:got.length,late:got.filter(x=>x.late).length,same:want.length>=2&&got.length===want.length&&match,
        firstNoteAfterStartMs:first!==null&&from!==null?Math.round((first-from)*1000):null,diff:got.length!==want.length||!match?{want:want.slice(0,12),got:got.slice(0,12)}:undefined};};
    const judge=(w,fb,cpu)=>{const S=w&&w.s,t=w&&w.tk1;if(!S||!t)return {pass:false,info:{w:!!w,tk1:!!t}};
      const tool=t.a0<=-(LAG*1000-5)&&!!w.spin&&w.spin.ahead<=-(LAG*1000-5);
      const lead=S.shift&&t.ct0!==null?Math.round((S.shift.at-t.ct0)*1000):null,noSkip=S.late===0&&!!S.shift&&S.shift.n===1&&lead!==null&&lead>=100&&lead<=200;
      const notes=fb.same&&(fb.late===0||cpu.busy);
      return {pass:tool&&noSkip&&notes,info:{tool,noSkip,notes,firstTickBehind:-t.a0,spin:w.spin,late:S.late,shift:S.shift&&{n:S.shift.n,ms:S.shift.ms},leadAfterFirstTick:lead,theme:S.theme,bar:+S.BAR.toFixed(3),firstBar:fb,cpu}};};
    const CASES=[['a','fling','JFAUDIO','fling-type engine, cold boot on Fling Island'],['b','loop','GLAUDIO','loop-type engine, cold boot on Loop Island'],
                 ['c','cookie','JFAUDIO','fling-type engine, cold boot on Cookie Island (first beat waits for its notes)'],['d','drift','GLAUDIO','loop-type engine, cold boot on Drift Island']];
    for(const [k,isle,A,name] of CASES){
      const {p,w,cpu}=await boot(isle,A,true);let fb={same:false};if(w)fb=await firstBar(p,A,w);const J=judge(w,fb,cpu);
      ok(J.pass,`37${k} ${name}: the first scheduler tick comes ${LAG*1000} ms after the music's start point, yet the first bar is not skipped (start moves once, first bar = offline render's first bar)`,JSON.stringify(J.info));
      if(k==='a'||k==='b'){const FL=A==='JFAUDIO',ET=FL?'fling-type':'loop-type';
        // e. 對齊拍子的音效跟著挪過去的起點走
        let G=null;
        if(w&&w.tk1){const from=w.tk1.ct0+w.tk1.a0/1000;   // 原本的起點（第一次 tick 之前還一格都沒排：下一格＝起點；ahead 是整數 ms → ±0.5 ms）
          G=await p.evaluate(([A,FL])=>{const R=window.__p37,n0=R.st.length,s=window[A].stats(),ct=R.ctx[0].currentTime;
            if(FL)window[A].sfx('jar',{stars:1});else window[A].sfx('catch',{n:1,left:0,stars:1});   // 圈圈型：當下的咕嚕、拇指琴都在 ct+0.1 之前；過門第一個音＝下一拍－一拍 ≥ ct+0.1
            const xs=R.st.slice(n0).filter(x=>!x.off&&x.mode===null&&x.w>=ct+(FL?0.18:0.1)-0.002),r=xs.length?Math.min(...xs.map(x=>x.w)):null;
            return {r,shift:s.startShift||null,BEAT:s.beatLen||s.barLen/4,n:xs.length,theme:s.theme};},[A,FL]);
          const at=G.shift?G.shift.at:from,tol=G.shift?0.002:0.003;   // 舊引擎沒有 startShift：起點沒挪，用推回去的原本起點
          G.beats=G.r!==null?+((G.r-at)/G.BEAT).toFixed(4):null;G.beatsFromOld=G.r!==null?+((G.r-from)/G.BEAT).toFixed(4):null;
          G.pass=G.theme===(FL?'fling':'loop')&&G.n>=4&&G.beats!==null&&Math.abs(G.beats-Math.round(G.beats))<=tol;}
        ok(!!G&&G.pass,`37e (${ET}) beat-aligned sound effects follow the moved start point (the ${FL?'win jingle':'all-caught fill'} lands a whole number of beats after it)`,JSON.stringify(G));
        // f. 已經開始之後的落後照舊跳小節
        let E=null;
        if(w){const sp=await p.evaluate(A=>{const API=window[A],t0=performance.now();let s=API.stats();const N0=window.__p37.tk.length;
            while(s.ahead>-400&&performance.now()-t0<8000)s=API.stats();return {ahead:s.ahead,late:s.late,shift:s.startShift,N0};},A);
          const t=await poll(p,([nm,N0])=>window.__p37.tk.slice(N0).find(x=>x.nm===nm)||null,[NM[A],sp.N0],10000);
          const s=await p.evaluate(A=>window[A].stats().startShift||null,A);
          E={spunTo:sp.ahead,tick:t&&{behind:-t.a0,late:t.l1-t.l0,aheadAfter:t.a1,shiftN:t.sh1},shiftBefore:sp.shift,shiftAfter:s,
            pass:sp.ahead<=-395&&!!t&&t.l1===t.l0+1&&t.a1>=0&&(!sp.shift||t.sh1===sp.shift.n&&!!s&&s.n===sp.shift.n&&s.at===sp.shift.at)};}   // 舊引擎沒有 startShift：只看照舊跳小節
        ok(!!E&&E.pass,`37f (${ET}) once the first bar has started, falling behind still jumps to the next bar line as before (late +1, start point unchanged)`,JSON.stringify(E));
      }
      ok(p._errs.length===0,`37${k} no errors`,JSON.stringify(p._errs));
      await p.context().close();
    }
    for(const [gi,gA,ET] of [['fling','JFAUDIO','fling-type'],['loop','GLAUDIO','loop-type']]){  // g. 第一次 tick 沒有晚：什麼都不變（兩套引擎各一次）
      const {p,w}=await boot(gi,gA,false);const S=w&&w.s,t=w&&w.tk1;let F=null;
      if(S&&t){const behind=-t.a0,onTime=behind<=29,   // 12/21 第三輪：behind 是 stats().ahead 四捨五入到整數 ms，30＝真的 29.5～30.5；引擎的門檻是 >30.0 就挪 → 30 算「不一定」，走下面那條（挪不挪都可以，只看 late 0、第一個音在 tick 之後 0.3 秒內）
        from=t.ct0+t.a0/1000,x=w.st.length?w.st.reduce((m,y)=>y.w<m.w?y:m):null,
          first=x?Math.round((x.w-from)*1e4)/10:null,clamped=!!x&&x.w-x.ct<=0.001;   // 第一個音離原本的起點幾 ms；clamped＝叫 start 時已經過了（第一格的音開機時還沒算好、當場算／記著等算完才放，時間就是當下）
        F={behind,onTime,late:S.late,shift:S.shift,firstNoteMs:first,clamped,
          pass:S.late===0&&first!==null&&(onTime?(Math.abs(first)<=3.5||clamped)&&(!S.shift||S.shift.n===0&&S.shift.at===S.shift.from):first<=behind+300)};}   // 3.5：ct0 和 a0 是分兩次讀音樂時鐘，中間可能跳一格（128 個取樣＝2.9 ms；12/25 滿載時量到 -3）。真的挪起點至少 30 ms，下面 shift 那條也會抓。機器很忙、第一次 tick 自己晚了：第一個音在 tick 之後 0.3 秒內（沒有跳小節）
      ok(!!F&&F.pass,`37g (${ET}) when the first tick is on time (≤29 ms behind, rounded) nothing changes: the start point does not move (a busy machine whose first tick is late takes the 37a path)`,JSON.stringify(F));
      ok(p._errs.length===0,`37g (${ET}) no errors`,JSON.stringify(p._errs));
      await p.context().close();
    }
  }

  // 38) 試玩紀錄移到開發面板（jelly 0.14.0；35、36 是第 10 座島、37 是音樂）。試玩紀錄是給負責人和團隊看試玩用的，正式版的小朋友不該看到。
  //     「看不到」的定義：一般玩家（網址沒有 dev 參數）的卡片上根本沒有 #notes 這個元素——不佔版面、不在無障礙樹裡（ariaSnapshot）、
  //       body 裡沒有任何一個文字節點或屬性（aria-label、title…）含有試玩紀錄的字（script／style 裡的字典不算：那是程式碼，不是畫面上的字）。
  //     開發模式＝?dev=1（跟左上角 fps 小框 #dev 同一個開關）：卡片最下面一塊，跟 0.13.0 一模一樣（同一個位置、同一個樣式、同一段字）。
  //     a. 6 種螢幕 × en（全新紀錄）／zh-Hant（全部打開）：一般玩家沒有 #notes、DOM 和無障礙樹裡沒有紀錄的字；卡片只剩名字／說明／房間／大按鈕四樣；
  //        主要按鈕和 6 格房間不用捲（卡片 scrollTop 0）就整格在卡片裡、在畫面裡、≥44 px。同一個螢幕開 dev：紀錄在卡片最下面（房間和大按鈕下面），
  //        捲到它就看得到第一行、捲到底整塊的底部也在卡片裡；直向的卡片 dev 比一般玩家高（印出兩個高度＝拿掉之後矮了多少；橫向卡片本來就是整條高，不比）
  //     b. 紀錄照記、存檔格式不變：假時鐘（暫停；時間只靠 runFor 前進＝每次一樣，不受機器忙不忙影響），一般玩家和 dev 各跑同一串操作
  //        （切中文 → 開始 → 彈彈島第 1 間照路線三星 → 再玩一次 → 地圖 → 跳圈圈島 → 第 1 間畫一圈 → 地圖 → 跳風車島（鎖著）→ 切英文 → 重新整理 → 開始 → 跳回彈彈島）：
  //        jfgame.* 中途、最後都逐位元組相同；最後那份的雜湊＝0.13.0（1ee959c 的 index.html）跑同一串的雜湊（用這一節跑 0.13.0 量的）；
  //        一般玩家那頁每一步（標題、地圖、跳島途中、房間裡、結算、鎖著的島、重新整理後）都沒有紀錄的字
  //     c. dev 的內容跟以前一樣：b 那串裡站在鎖著的風車島（中文）、最後（英文）、最後切中文，三個時間點 #notes 的字＝0.13.0 同一個時間點的字（逐字）；
  //        每一步都剛好一個 #notes；12 px、pre-line、一行標題＋每座島一行；英文沒有中日韓字
  {
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const crypto=require('crypto'),NW38=v=>{const h=JSON.parse(v),w=JSON.stringify(h.nw);delete h.nw;delete h.g;delete h.unlocked.loop;return [JSON.stringify(h),w];},   // 0.23.0 起地圖存檔多一欄 nw（剛開、還沒去過的島），0.25.0 起多 g 和 unlocked.loop（圈圈島也要開）：拿掉它們，其他每一個位元組還是要跟 0.13.0 一樣
      H38=o=>crypto.createHash('sha256').update(JSON.stringify(Object.keys(o).sort().map(k=>[k,k==='jfgame.hub'?NW38(o[k])[0]:o[k]]))).digest('hex').slice(0,16);
    const MARK=['Playtest notes','試玩紀錄','replays of cleared rooms','過關後重玩','hops between islands','在島之間跳了'];
    const SEEN=M=>{const o={el:document.querySelectorAll('#notes').length,txt:[],attr:[]};
      const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);for(let n;(n=w.nextNode());){const pe=n.parentElement;if(pe&&pe.closest('script,style'))continue;if(M.some(m=>n.nodeValue.includes(m)))o.txt.push(n.nodeValue.slice(0,40));}
      for(const e of document.body.querySelectorAll('*'))for(const a of e.attributes)if(M.some(m=>a.value.includes(m)))o.attr.push((e.id||e.tagName)+'@'+a.name);
      return o;};
    const clean=s=>!!s&&s.el===0&&!s.txt.length&&!s.attr.length;
    const aria=async p=>{const t=await p.locator('body').ariaSnapshot();return MARK.filter(m=>t.includes(m));};
    // 卡片：大按鈕、6 格房間在卡片捲到最上面時整格看得到；有 #notes 的話：在它們下面、捲到它看得到第一行、捲到底看得到底
    const CARD=()=>{const c=document.getElementById('card'),R=c.getBoundingClientRect(),ct=R.top+c.clientTop,cb=ct+c.clientHeight;
      const inC=q=>q.top>=ct-0.5&&q.bottom<=cb+0.5&&q.left>=R.left-0.5&&q.right<=R.right+0.5&&q.top>=-0.5&&q.bottom<=innerHeight+0.5&&q.left>=-0.5&&q.right<=innerWidth+0.5;
      const off=e=>e.getBoundingClientRect().top-ct+c.scrollTop;   // 在卡片內容裡的位置（跟捲到哪裡無關）
      c.scrollTop=0;const go=document.getElementById('cGo'),gr=go.getBoundingClientRect(),T=[...document.querySelectorAll('#cRooms button')],tr=T.map(e=>e.getBoundingClientRect());
      const o={kids:[...c.children].map(e=>e.id).join(),h:Math.round(R.height),top:Math.round(R.top),scroll:c.scrollHeight>c.clientHeight+1,wide:JI.layout.wide,
        fit:inC(gr)&&gr.height>=44&&T.length===6&&tr.every(inC)&&Math.min(...tr.map(q=>Math.min(q.width,q.height)))>=44,go:Math.round(gr.height),tile:Math.round(Math.min(...tr.map(q=>Math.min(q.width,q.height))))};
      const n=document.getElementById('notes');
      if(n){const cs=getComputedStyle(n),below=off(n)>=off(go)+gr.height-0.5&&off(n)>=Math.max(...T.map(e=>off(e)+e.getBoundingClientRect().height))-0.5;
        c.scrollTop=off(n);const a=n.getBoundingClientRect(),first=a.top>=ct-0.5&&a.top+18<=cb+0.5;   // 不用 scrollIntoView：它也會去捲 body／html
        c.scrollTop=c.scrollHeight;const z=n.getBoundingClientRect(),last=z.bottom<=cb+0.5&&z.bottom>=ct;c.scrollTop=0;
        o.notes={h:Math.round(a.height),below,first,last,display:cs.display,vis:cs.visibility,fs:cs.fontSize,ws:cs.whiteSpace,lines:n.textContent.split('\n').length,len:n.textContent.length};}
      return o;};
    const NL=1+ISLES.length;   // 一行標題＋每座島一行
    // 0.13.0（1ee959c 的 index.html）跑 b 那串操作量到的（用這一節的程式跑 0.13.0：它的一般玩家頁本來就有紀錄，所以 a 和 b 的「看不到」會紅，存檔雜湊和 dev 的字照樣量得到）。
    //   以後多一座島（mapN、每座島一行）或改了紀錄的欄位，這幾個值要重量——那是「改過的既有期望」，要寫進 history
    const GOLD38={hash:"14c7670c6baff344",
      locked:"試玩紀錄（只存在這台裝置）：開了 1 次 · 每次第一座進的島：彈彈 · 在島之間跳了 2 次\n彈彈島：進島 1 次 · 過關後重玩 1 次 · 彈彈系的島共 0.1 分鐘 · 在畫面上拖 0 次、拉果凍 0 次、鍵盤 2 次\n圈圈島：進島 1 次 · 0.0 分鐘 · 過關後重玩 0 次 · 畫了 1 圈（沒圈到 0、被剪斷 0、碰到尖刺 0）· 一次圈 5 隻以上 0 次 · 觸控／滑鼠／觸控筆 0/1/0\n風車島：進島 0 次 · 過關後重玩 0 次\n糖果門島：進島 0 次 · 過關後重玩 0 次\n餅乾島：進島 0 次 · 過關後重玩 0 次\n漂漂島：進島 0 次 · 0.0 分鐘 · 過關後重玩 0 次 · 畫了 0 圈（沒圈到 0、被剪斷 0、碰到尖刺 0）· 一次圈 5 隻以上 0 次 · 觸控／滑鼠／觸控筆 0/0/0\n糖管島：進島 0 次 · 過關後重玩 0 次\n鏡子島：進島 0 次 · 0.0 分鐘 · 過關後重玩 0 次 · 畫了 0 圈（沒圈到 0、被剪斷 0、碰到尖刺 0）· 一次圈 5 隻以上 0 次 · 觸控／滑鼠／觸控筆 0/0/0\n果凍膜島：進島 0 次 · 過關後重玩 0 次\n手牽手島：進島 0 次 · 0.0 分鐘 · 過關後重玩 0 次 · 畫了 0 圈（沒圈到 0、被剪斷 0、碰到尖刺 0）· 一次圈 5 隻以上 0 次 · 觸控／滑鼠／觸控筆 0/0/0",
      en:"Playtest notes (kept only on this device) · opened 2 times · first island each time: Fling · hops between islands: 3\nFling Island: visits 1 · replays of cleared rooms 1 · 0.1 min on the fling islands · drags on the screen 0, on the jelly 0, keyboard 2\nLoop Island: visits 1 · 0.0 min · replays of cleared rooms 0 · loops 1 (missed 0, snipped 0, popped 0) · catches of 5+: 0 · touch/mouse/pen 0/1/0\nWindmill Island: visits 0 · replays of cleared rooms 0\nCandy Door Island: visits 0 · replays of cleared rooms 0\nCookie Island: visits 0 · replays of cleared rooms 0\nDrift Island: visits 0 · 0.0 min · replays of cleared rooms 0 · loops 0 (missed 0, snipped 0, popped 0) · catches of 5+: 0 · touch/mouse/pen 0/0/0\nPipe Island: visits 0 · replays of cleared rooms 0\nMirror Island: visits 0 · 0.0 min · replays of cleared rooms 0 · loops 0 (missed 0, snipped 0, popped 0) · catches of 5+: 0 · touch/mouse/pen 0/0/0\nJelly Film Island: visits 0 · replays of cleared rooms 0\nBuddy Island: visits 0 · 0.0 min · replays of cleared rooms 0 · loops 0 (missed 0, snipped 0, popped 0) · catches of 5+: 0 · touch/mouse/pen 0/0/0",
      zh:"試玩紀錄（只存在這台裝置）：開了 2 次 · 每次第一座進的島：彈彈 · 在島之間跳了 3 次\n彈彈島：進島 1 次 · 過關後重玩 1 次 · 彈彈系的島共 0.1 分鐘 · 在畫面上拖 0 次、拉果凍 0 次、鍵盤 2 次\n圈圈島：進島 1 次 · 0.0 分鐘 · 過關後重玩 0 次 · 畫了 1 圈（沒圈到 0、被剪斷 0、碰到尖刺 0）· 一次圈 5 隻以上 0 次 · 觸控／滑鼠／觸控筆 0/1/0\n風車島：進島 0 次 · 過關後重玩 0 次\n糖果門島：進島 0 次 · 過關後重玩 0 次\n餅乾島：進島 0 次 · 過關後重玩 0 次\n漂漂島：進島 0 次 · 0.0 分鐘 · 過關後重玩 0 次 · 畫了 0 圈（沒圈到 0、被剪斷 0、碰到尖刺 0）· 一次圈 5 隻以上 0 次 · 觸控／滑鼠／觸控筆 0/0/0\n糖管島：進島 0 次 · 過關後重玩 0 次\n鏡子島：進島 0 次 · 0.0 分鐘 · 過關後重玩 0 次 · 畫了 0 圈（沒圈到 0、被剪斷 0、碰到尖刺 0）· 一次圈 5 隻以上 0 次 · 觸控／滑鼠／觸控筆 0/0/0\n果凍膜島：進島 0 次 · 過關後重玩 0 次\n手牽手島：進島 0 次 · 0.0 分鐘 · 過關後重玩 0 次 · 畫了 0 圈（沒圈到 0、被剪斷 0、碰到尖刺 0）· 一次圈 5 隻以上 0 次 · 觸控／滑鼠／觸控筆 0/0/0"};
    // a.
    for(const [nm,w,h] of [['fold',280,653],['iphone',390,844],['pixel7',412,915],['tablet',768,1024],['landscape',844,390],['fhd',1920,1080]])for(const lang of ['en','zh-Hant'])
      await safe(`38a ${nm} ${lang}`,async()=>{
        const p=await open(b,{width:w,height:h},'?lang='+lang,{unlock:lang!=='en'});await p.click('#bPlay');await toMapReady(p);await frames(p,2);
        const s=await p.evaluate(SEEN,MARK),ar=await aria(p),g=await p.evaluate(CARD);
        const d=await open(b,{width:w,height:h},'?lang='+lang+'&dev=1',{unlock:lang!=='en'});await d.click('#bPlay');await toMapReady(d);await frames(d,2);
        const ds=await d.evaluate(SEEN,MARK),dar=await aria(d),dg=await d.evaluate(CARD),N=dg.notes;
        if(nm==='pixel7'||nm==='fold'){await p.screenshot({path:`${OUT}/notes38-${nm}-${lang}-player.png`});await d.screenshot({path:`${OUT}/notes38-${nm}-${lang}-dev.png`});}
        ok(clean(s)&&!ar.length&&g.kids==='cName,cHow,cRooms,cGo'&&g.fit&&p._errs.length===0,
          `38a ${nm} ${w}x${h} ${lang}: a player's card has no playtest notes (no #notes, no notes text in the DOM or the accessibility tree); the big button and all 6 rooms show without scrolling the card`,
          JSON.stringify({seen:s,aria:ar,card:g,errs:p._errs.slice(0,2)}));
        ok(ds.el===1&&ds.txt.length>=1&&dar.length>=2&&dg.kids==='cName,cHow,cRooms,cGo,notes'&&dg.fit&&!!N&&N.below&&N.first&&N.last&&N.display!=='none'&&N.vis==='visible'&&N.lines===NL&&(dg.wide||dg.h>g.h)&&d._errs.length===0,
          `38a ${nm} ${w}x${h} ${lang}: with ?dev=1 the notes are at the bottom of the card (below the rooms and the big button), reachable by scrolling the card; in portrait the player's card is shorter`,
          JSON.stringify({playerH:g.h,devH:dg.h,shorter:dg.h-g.h,playerScroll:g.scroll,devScroll:dg.scroll,wide:dg.wide,notes:N,aria:dar,errs:d._errs.slice(0,2)}));
      });
    // b. c.
    const T0=Date.UTC(2026,11,21);
    const seq=async q=>{const ctx=await b.newContext({viewport:{width:412,height:915}}),p=await ctx.newPage(),errs=[];
      p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
      await p.goto('file://'+path.join(OUT,'blank.html'));await p.evaluate(h=>localStorage.setItem('jfgame.hub',h),JSON.stringify({v:1,at:'fling',opened:0,pick:[],hops:0,cleared:{},mapN:10,g:1,unlocked:{loop:1}}));   // 0.25.0：這一段要進圈圈島 → 先開著（風車島還是鎖著）
      await p.clock.install({time:T0});await p.goto(HTML+q);await poll(p,()=>!!window.JI);await p.clock.pauseAt(T0+5000);
      const run=ms=>p.clock.runFor(ms),until=async(fn,arg)=>{for(let i=0;i<120;i++){if(await p.evaluate(fn,arg))return true;await run(100);}return false;};
      const click=sel=>p.evaluate(s=>document.querySelector(s).click(),sel),log=[],seen={},txt={};
      const look=async k=>{seen[k]=await p.evaluate(SEEN,MARK);};
      const LS=()=>p.evaluate(()=>{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('jfgame.'))o[k]=localStorage.getItem(k);}return o;});
      const notes=()=>p.evaluate(()=>{const n=document.getElementById('notes');return n?{t:n.textContent,h:Math.round(n.getBoundingClientRect().height),locked:document.getElementById('card').classList.contains('locked'),isl:document.getElementById('card').dataset.isl}:null;});
      // 0.16.0 語言鈕打開選單、再點語言（假時鐘：兩下都是同步的 click）；英文 → 繁中，其他 → 英文
      const tog=async sel=>{const l=await p.evaluate(()=>document.documentElement.lang);await click(sel);await click(`#lgList button[data-lang="${l==='en'?'zh-Hant':'en'}"]`);};
      await look('title');await tog('#bLangT');await run(100);
      await click('#bPlay');log.push(await until(()=>JI.flow==='map'));await run(1000);await look('map');
      await click('#cGo');log.push(await until(()=>JI.cur==='fling'&&JF.state&&JF.state.mode==='stuck'));await look('room');
      for(const [a,pw] of ROUTES.r1){log.push(await until(()=>JF.state.mode==='stuck'));log.push(await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]));log.push(await until(()=>JF.state.mode!=='fly'));}
      log.push(await until(()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide')));await look('sheet');
      await click('#bAgain');log.push(await until(()=>JF.state.mode==='stuck'));await run(500);
      await click('#bMap');log.push(await until(()=>JI.flow==='map'));await run(1000);
      await p.evaluate(()=>JI.camTo('loop'));await click('#iLoop');log.push(await p.evaluate(()=>JI.flow==='hop'));await look('hop');log.push(await until(()=>JI.flow==='map'&&JI.at==='loop'));await run(500);
      await click('#cGo');log.push(await until(()=>JI.cur==='loop'&&GL.flow==='play'));await run(300);await p.evaluate(()=>GL.freeze(true));
      {const L=await p.evaluate(()=>GL.layout),c=await p.evaluate(()=>GL.toScreen(180,240)),r=70*L.SC;await p.mouse.move(c.x+r,c.y);await p.mouse.down();
        for(let i=1;i<=36;i++){const a=i/36*Math.PI*2*0.97;await p.mouse.move(c.x+Math.cos(a)*r,c.y+Math.sin(a)*r);await run(16);}await p.mouse.up();await run(1500);}
      log.push(await p.evaluate(()=>GL.loops===1));await look('loop');
      await click('#bMap');log.push(await until(()=>JI.flow==='map'));await run(500);
      await p.evaluate(()=>JI.camTo('wind'));await click('#iWind');log.push(await until(()=>JI.flow==='map'&&JI.at==='wind'));await run(500);
      log.push(await p.evaluate(()=>JI.locked('wind')&&document.getElementById('card').classList.contains('locked')));await look('locked');txt.locked=await notes();
      await tog('#bLang');await run(300);await look('lang');
      const mid=await LS();
      await p.reload();await poll(p,()=>!!window.JI);await p.clock.pauseAt(T0+600000);await look('reload');
      await click('#bPlay');log.push(await until(()=>JI.flow==='map'));await run(500);
      await p.evaluate(()=>JI.camTo('fling'));await click('#iFling');log.push(await until(()=>JI.flow==='map'&&JI.at==='fling'));await run(500);await look('end');
      const end=await LS(),ar=await aria(p);txt.en=await notes();
      await tog('#bLang');await run(300);txt.zh=await notes();await look('endZh');
      const st=await p.evaluate(()=>{const n=document.getElementById('notes');if(!n)return null;const cs=getComputedStyle(n);return {fs:cs.fontSize,ws:cs.whiteSpace};});
      await ctx.close();return {log,errs,seen,mid,end,aria:ar,txt,st};};
    let P=null,D=null;
    await safe('38b records',async()=>{P=await seq('');D=await seq('?dev=1');
      const k=Object.keys(P.end).sort().join(),hp=H38(P.end),E=k2=>JSON.parse(P.end[k2]),hub=E('jfgame.hub'),fl=E('jfgame.fling'),lp=E('jfgame.loop');
      const spot=hub.opened===2&&JSON.stringify(hub.pick)==='["fling"]'&&hub.hops===3&&hub.at==='fling'&&fl.rooms.r1.tries===2&&fl.rooms.r1.wins===1&&fl.rooms.r1.best===3&&fl.rooms.r1.replays===1&&fl.visits.fling===1&&lp.rooms[0].loops===1&&lp.rooms[0].tries===1;
      ok(P.log.every(x=>x===true)&&D.log.every(x=>x===true)&&!P.errs.length&&!D.errs.length,'38b the same steps run in a player page and a dev page under a paused fake clock (won room 1, replayed it, drew a loop, hopped to a locked island, reloaded)',JSON.stringify({player:P.log,dev:D.log,errs:[...P.errs,...D.errs].slice(0,2)}));
      ok(JSON.stringify(P.mid)===JSON.stringify(D.mid)&&JSON.stringify(P.end)===JSON.stringify(D.end)&&k==='jfgame.fling,jfgame.hub,jfgame.lang,jfgame.loop'&&hp===GOLD38.hash&&NW38(P.end['jfgame.hub'])[1]==='{}'&&spot,
        '38b records are still kept and the save format is unchanged: player and dev saves are byte-identical (mid-way and at the end) and hash the same as 0.13.0 after the same steps (apart from the one new field nw, empty here)',JSON.stringify({keys:k,hash:hp,want:GOLD38.hash,spot,bytes:Object.fromEntries(Object.entries(P.end).map(([a,v])=>[a,v.length])),hub:P.end['jfgame.hub']}));
      const bad=Object.entries(P.seen).filter(([,s])=>!clean(s)).map(([k3,s])=>k3+':'+JSON.stringify(s));
      ok(Object.keys(P.seen).length===11&&!bad.length&&!P.aria.length,'38b a player never sees the notes: title, map, room, result sheet, mid-hop, loop room, locked island card, language switch, after reload, end (DOM and accessibility tree)',JSON.stringify({bad,aria:P.aria}));
    });
    await safe('38c dev notes',async()=>{if(!D)throw new Error('38b did not run');
      const one=Object.entries(D.seen).filter(([,s])=>s.el!==1).map(([k3])=>k3),cjk=/[\u3000-\u9fff\uff00-\uffef]/,T=D.txt;
      ok(!!T.locked&&T.locked.locked&&T.locked.isl==='wind'&&T.locked.h>20&&T.locked.t===GOLD38.locked&&!!T.en&&T.en.t===GOLD38.en&&!cjk.test(T.en.t)&&!!T.zh&&T.zh.t===GOLD38.zh&&T.zh.t.split('\n').length===NL,
        '38c with ?dev=1 the notes read exactly as in 0.13.0 at the same moments (on the locked Windmill Island card in Chinese, at the end in English, after switching to Chinese); no CJK in English',
        JSON.stringify({locked:T.locked&&T.locked.t,en:T.en&&T.en.t,zh:T.zh&&T.zh.t}));
      ok(!one.length&&!!D.st&&D.st.fs==='12px'&&D.st.ws==='pre-line'&&D.aria.length>=2,'38c with ?dev=1 there is exactly one #notes at every step (12 px, one line per island), and it is in the accessibility tree',JSON.stringify({notOne:one,st:D.st,aria:D.aria}));
    });
  }

  // 40) 存檔備份碼（jelly 0.15.0；39 留給音樂組）：地圖頂端的齒輪 → 設定面板，裡面只有「複製我的備份碼」「用備份碼救回進度」。
  //     碼＝所有 jfgame.* 存檔（用前綴列舉；jfgame.lang 不包），格式 JF1-<FNV 7 字>-<LZW＋base64url>（見 hub.js.part）。這一節用一支獨立寫的編碼器（JFCODE）照格式做碼，
  //     所以格式也一起釘住：遊戲按「複製」給的碼＝JFCODE 對同一份存檔做的碼（一個字都不差）。存檔都是寫死的（MKS），沒有亂數、沒有時間。
  //     a. 匯出→換一台（另一份進度）→匯入：真的點齒輪／複製／救回／檢查／取代；碼＝剪貼簿＝文字框＝JI.backup.make()；確認畫面的兩行數字對；
  //        救回之後 jfgame.*（不含 jfgame.lang）逐位元組＝第一台；這台多的 jfgame.mirror 刪掉；jfgame.lang、別的遊戲的鍵（jellyislands.*、goo-*）一個字都沒動；
  //        地圖（★ 數、每個名牌、卡片、英雄站的島、帽子）馬上＝第一台；重新整理之後還是（存檔只有 opened +1）
  //     b. 壞碼：改一個字（資料、中間、檢查碼）、少後面 12 字、只有前半、少前面、空白、亂打、GOO BLASTER 的碼、JF2、新版遊戲做的碼、45 萬字、貼兩次、全小寫、
  //        碼以外的符號、檢查碼對但資料是亂的、資料解得開但不是存檔、存檔裡有 jfgame. 以外的鍵 → 每一個都給對的那句話、停在貼碼那一步、存檔逐位元組不變、沒有錯誤；
  //        前面多「My code:」、中間插換行和空白、看不見的字 → 認得（再按取消）
  //     c. 確認前取消＝不變：碼的進度比較少 → 黃色的提醒、焦點先停在「取消」；按取消／Esc／點面板外面 → 存檔和地圖都不變；碼比較多、一樣多 → 沒有提醒
  //     d. 複製的退路：剪貼簿被拒絕、1.5 秒沒回應、沒有 navigator.clipboard 而且 execCommand 也不行 → 「沒辦法自動複製」＋文字框裡整段碼已經選好；
  //        沒有 navigator.clipboard 但 execCommand 可以 → 複製好了（按下去那一刻選的正是整段碼）；選取跑掉之後點一下文字框 → 整段又選好
  //     e. 版面：6 種螢幕 × en／zh-Hant（★180 的紀錄，星星路按鈕最寬）：齒輪 ≥44、在畫面內、不疊；把齒輪拿掉（display:none）星星路／語言／音樂／音效鈕的位置一模一樣（＝沒有搬）；
  //        齒輪在頂端一排語言鈕左邊；頂端放不下（280 寬兩種語言、390 寬的中文）就在第二排音效鈕正下方、地圖可視區從它下面開始（ROW2）；齒輪不會把別的按鈕擠出畫面；
  //        面板五個步驟（main／copy＋退路訊息／paste＋錯誤／ask＋提醒／done）：面板在畫面內、沒有橫向捲動、按鈕 ≥44、字沒被切、互不重疊、每一樣捲得到；英文沒有中日韓字
  //     f. 島裡、標題畫面沒有齒輪；跳島途中按齒輪沒反應；星星路開著打不開設定、設定開著打不開星星路、不能跳島、拖／滾輪不捲地圖；Tab 走不出面板（後面 inert）；Esc 關掉、焦點回到齒輪
  //     g. 齒輪換排：390 寬英文在頂端、換中文到第二排、換回英文回頂端、轉成 412 寬中文也回頂端；每一步每座島捲到中間都整顆在齒輪下面（MAPSCAN）、英雄的島在可視區、島的大小不變
  //     h. （整合時補）齒輪放哪一排跟玩家有幾顆星無關：★6、★180 在 330～430 寬每一格同一排（英文 ≤340 寬拿掉皇冠圖示，頂端又放得下＝本來就不是單調的）
  //     i. （整合時補）0.9.0 的舊紀錄做的碼：確認畫面寫的 ★／開島數＝救回之後地圖上的（星星夠、第一次開地圖才開的島也算進去）
  {
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const J1=JSON.stringify,CJK=/[\u3000-\u9fff\uff00-\uffef]/;
    const onlyJF=o=>Object.fromEntries(Object.keys(o).filter(k=>k.startsWith('jfgame.')&&k!=='jfgame.lang').sort().map(k=>[k,o[k]]));
    // 寫死的存檔（「已經安頓好」＝遊戲開機、打開地圖不會再改它：開島、造型、全破旗子、mapN 都跟星星數一致）
    const LKS=[['bow',5],['leaf',12],['party',20],['flower',30],['prop',42],['crown',56],['gold',72],['rainbow',180]];
    const FR=(v,i)=>({tries:2+i,wins:v?1:0,best:v,fewest:v?2+i%3:0,replays:i%2,pops:i%3}),LR=(v,i)=>({tries:1+i,wins:v?1:0,best:v,fewest:v?1+i%2:0,replays:0,loops:3+i,empty:i%2,snip:0,spike:i%3?0:1,big:0});
    const MKS=(best,o)=>{o=o||{};const S={},tot=Object.values(best).flat().reduce((a,v)=>a+v,0),leg={v:3,plays:7,sec:321.5,rooms:{},input:{screen:12,jelly:3,key:1},visits:{fling:4}};
      for(const id of ['fling','wind','door','cookie'])SETS[id].forEach((k,i)=>{leg.rooms[k]=FR((best[id]||[])[i]||0,i);});S['jfgame.fling']=J1(leg);
      for(const id of ['pipe','film'])if(best[id]){const r={};SETS[id].forEach((k,i)=>{r[k]=FR(best[id][i]||0,i);});S['jfgame.'+id]=J1({v:3,plays:2,sec:60,rooms:r,input:{screen:4,jelly:0,key:0},visits:{[id]:2}});}
      for(const id of ['loop','drift','mirror','buddy'])if(best[id])S['jfgame.'+id]=J1({v:1,plays:3,sec:90.25,rooms:[0,1,2,3,4,5].map(i=>LR(best[id][i]||0,i)),input:{touch:5,mouse:2,pen:0}});
      const unlocked={},got={},cleared={},wn=id=>(best[id]||[]).filter(v=>v>0).length;ISLES.forEach((id,i)=>{if(i&&(wn(ISLES[i-1])>=4||wn(id)))unlocked[id]=1;});for(const [k,n] of LKS)if(tot>=n)got[k]=1;
      for(const id in best)if(best[id].length===6&&best[id].every(v=>v>0))cleared[id]=1;
      S['jfgame.hub']=J1({v:1,at:o.at||'fling',opened:3,pick:['fling'],hops:5,cleared,mapN:10,g:1,unlocked,seen:{...got},got,hat:o.hat||'',...(tot>=180?{fin:1}:{})});   // 0.28.0：全破的紀錄＝已經看過結尾（結尾自己在第 50 節測）
      return Object.assign(S,o.extra||{});};
    const all3=()=>Object.fromEntries(ISLES.map(id=>[id,[3,3,3,3,3,3]]));
    // S1＝要備份的進度（★44、開 4 座島、站在圈圈島、戴派對帽，外加一個以後的島可能會有的 jfgame.future：中文、emoji、引號、換行、逗號都有）
    const S1=MKS({fling:[3,3,3,3,3,3],loop:[3,3,2,3,0,0],wind:[3,3,3,0,0,0],door:[3,3,0,0,0,0]},{at:'loop',hat:'party',extra:{'jfgame.future':'ä€😀 "raw" \\n\n12,3\nJF1-x'}});
    // S0＝另一台（★6、只開 1 座島；多一個 S1 沒有的 jfgame.mirror：救回之後要不見）
    const S0=MKS({fling:[3,3,0,0,0,0],mirror:[0,0,0,0,0,0]},{hat:'bow'});
    const SF=MKS(all3(),{at:'buddy',hat:'gold'});   // ★180：星星路按鈕的字最長
    const OTHER={'jellyislands.hub':'{"v":1,"at":"door"}','goo-blaster-save':'{"progress":9,"coins":120}'};
    const C1=JFCODE(onlyJF(S1)),C0=JFCODE(onlyJF(S0));
    const LS=p=>p.evaluate(()=>{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);o[k]=localStorage.getItem(k);}return o;});
    const SCREEN=p=>p.evaluate(()=>({rN:document.getElementById('rN').textContent,pills:[...document.querySelectorAll('.isl-btn')].map(e=>e.dataset.isl+':'+e.querySelector('i').textContent+(e.classList.contains('locked')?'L':'')+(e.classList.contains('here')?'H':'')).join('|'),
      card:document.getElementById('cName').textContent,go:document.getElementById('cGo').textContent,rooms:[...document.querySelectorAll('#cRooms button')].map(e=>e.textContent).join(','),at:JI.at,total:JI.total(),hat:JI.hat,lang:document.documentElement.lang}));
    const STEP=p=>p.evaluate(()=>({open:JI.backup.open,step:JI.backup.step,msg:JI.backup.msg,txt:document.getElementById('kMsg').textContent,cls:document.getElementById('kMsg').className}));
    const gear=async p=>{await p.click('#bSet');return poll(p,()=>JI.backup.open&&JI.backup.step==='main');};
    const toPaste=async p=>{await p.click('#kRestore');return poll(p,()=>JI.backup.step==='paste');};
    const check=async(p,code)=>{await p.evaluate(()=>{const s=document.getElementById('kMsg');s.textContent='';});await p.fill('#kCode',code);await p.click('#kCheck');
      return poll(p,()=>JI.backup.step==='ask'||JI.backup.step==='paste'&&!!document.getElementById('kMsg').textContent,null,10000);};
    const clip=k=>`(()=>{const c={writeText:t=>{window.__clip=t;return ${k==='ok'?'Promise.resolve()':k==='no'?'Promise.reject(new Error("denied"))':'new Promise(()=>{})'};}};try{Object.defineProperty(Navigator.prototype,'clipboard',{configurable:true,get:()=>c});}catch(e){}})()`;
    const NOCLIP=ex=>`(()=>{try{Object.defineProperty(Navigator.prototype,'clipboard',{configurable:true,get:()=>undefined});}catch(e){}document.execCommand=function(c){const a=document.activeElement;window.__exec={c,sel:a&&a.value!==undefined?a.value.slice(a.selectionStart,a.selectionEnd):null};return ${ex?'true':'false'};};})()`;
    const T40=(L,k,...a)=>(L==='zh-Hant'?ZH40:EN40)[k].replace(/\{(\d)\}/g,(m,i)=>a[i]);
    const HUBSRC=fs.readFileSync(path.join(__dirname,'..','hub.js.part'),'utf8'),pick=re=>{const m=HUBSRC.match(re);return m?m[1]:'';};
    const DICT=lang=>{const blk=lang==='en'?pick(/\n en:\{([\s\S]*?)\n 'zh-Hant':/):pick(/\n 'zh-Hant':\{([\s\S]*?)\n (?:'zh-Hans':|\};)/),o={};
      for(const m of blk.matchAll(/(\w+):(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g))o[m[1]]=(m[2]!==undefined?m[2]:m[3]).replace(/\\(.)/g,'$1');return o;};
    const EN40=DICT('en'),ZH40=DICT('zh-Hant'),JI_EN=()=>{const m=HUBSRC.match(/pvTxt:'((?:[^'\\]|\\.)*)'/);return {pvTxt:m[1].replace(/\\n/g,'\n').replace(/\\(.)/g,'$1')};};
    let A1=null;   // a 的第一台存檔（給 c 用）

    await safe('40a export and restore',async()=>{
      // 第一台：S1＋別的遊戲的鍵；存的語言是中文，但網址指定英文（看語言有沒有被帶走）
      const p=await open(b,{width:412,height:915},'?lang=en',{seed:{...S1,...OTHER,'jfgame.lang':'zh-Hant'},init:clip('ok')});
      await p.click('#bPlay');await toMapReady(p);await frames(p,3);
      const scr1=await SCREEN(p),A=await LS(p);A1=A;
      const settled=J1(onlyJF(A))===J1(onlyJF({...S1,'jfgame.hub':J1({...JSON.parse(S1['jfgame.hub']),opened:4,nw:{}})}));   // nw：0.23.0 起記「剛開、還沒去過的島」
      const g=await gear(p),f0=await p.evaluate(()=>document.activeElement&&document.activeElement.id);
      await p.click('#kCopy');await poll(p,()=>JI.backup.step==='copy'&&!!JI.backup.msg,null,10000);
      const c=await p.evaluate(()=>({clip:window.__clip,ta:document.getElementById('kCode').value,ro:document.getElementById('kCode').readOnly,make:JI.backup.make(),msg:JI.backup.msg,txt:document.getElementById('kMsg').textContent}));
      const code=c.ta;
      ok(!!g&&f0==='kCopy'&&settled&&c.msg==='bkCopied'&&c.txt===EN40.bkCopied&&code===c.clip&&code===c.make.code&&c.ro&&/^JF1-[0-9A-Z]{7}-[A-Za-z0-9_-]+$/.test(code)&&code===JFCODE(onlyJF(A))&&code!==JFCODE({...onlyJF(A),'jfgame.lang':'zh-Hant'})&&p._errs.length===0,
        '40a "Copy my backup code": the code on the clipboard = the one in the box = JI.backup.make() = an independent encoder\'s code for every jfgame.* key except jfgame.lang (format pinned)',
        J1({gear:!!g,focus:f0,settled,msg:c.msg,len:code.length,same:[code===c.clip,code===c.make.code,code===JFCODE(onlyJF(A))],head:code.slice(0,24),errs:p._errs.slice(0,2)}));
      const pf=await open(b,{width:412,height:915},'?lang=en',{seed:SF});await pf.click('#bPlay');await toMapReady(pf);const fullCode=await pf.evaluate(()=>JI.backup.make().code);
      console.log('INFO 40a code lengths: '+J1({S1_44stars:code.length,S0_6stars:C0.length,full_180stars:fullCode.length,fresh:JFCODE({'jfgame.hub':'{"v":1,"at":"fling","opened":1,"pick":[],"hops":0,"cleared":{},"mapN":10,"unlocked":{},"seen":{},"got":{},"hat":""}'}).length}));
      // 第二台：S0＋另一組別的遊戲的鍵；沒有存語言
      const OTHER2={'jellyislands.hub':'{"v":1,"at":"wind"}','goo-blaster-save':'{"progress":2}'};
      const q=await open(b,{width:412,height:915},'',{seed:{...S0,...OTHER2}});
      await q.click('#bPlay');await toMapReady(q);await frames(q,3);const before=await SCREEN(q);
      await gear(q);await toPaste(q);const f1=await q.evaluate(()=>document.activeElement&&document.activeElement.id);
      await check(q,code);const ask=await q.evaluate(()=>({step:JI.backup.step,code:document.getElementById('kCodeV').textContent,now:document.getElementById('kNowV').textContent,less:!document.getElementById('kLess').classList.contains('hide'),q:document.getElementById('kQ').textContent,focus:document.activeElement&&document.activeElement.id}));
      ok(f1==='kCode'&&ask.step==='ask'&&ask.code===T40('en','bkProg',44,4,10)&&ask.now===T40('en','bkProg',6,1,10)&&!ask.less&&ask.q===EN40.bkAsk&&ask.focus==='kNo'&&before.total===6,
        '40a the confirm screen shows the code\'s progress (★44, 4 of 10 islands) next to this device\'s (★6, 1 of 10), no warning (the code has more), focus waits on Cancel',J1(ask));
      await q.click('#kYes');await poll(q,()=>JI.backup.step==='done');await frames(q,3);
      const B=await LS(q),scr2=await SCREEN(q),dn=await STEP(q),iv=await q.evaluate(IV=>new Function('id','return ('+IV+')(id)')(JI.at),INVIEW.toString());
      const same=J1(onlyJF(B))===J1(onlyJF(A)),keep=Object.keys(OTHER2).every(k=>B[k]===OTHER2[k])&&!('jfgame.lang' in B)&&!('jfgame.mirror' in B)&&Object.keys(B).length===Object.keys(onlyJF(A)).length+2;
      ok(same&&keep&&dn.msg==='bkDone'&&dn.txt===EN40.bkDone&&dn.cls==='ok',
        '40a after "Replace my progress": every jfgame.* key is byte-for-byte the first device\'s; the extra jfgame.mirror is gone; jfgame.lang and other games\' keys are untouched',
        J1({same,keep,keys:Object.keys(B).sort(),msg:dn.msg,diff:Object.keys({...onlyJF(A),...onlyJF(B)}).filter(k=>A[k]!==B[k])}));
      ok(J1(scr2)===J1(scr1)&&scr2.at==='loop'&&scr2.total===44&&scr2.hat==='party'&&iv&&q._errs.length===0,
        '40a the map changes at once: ★ count, every island name tag, the card, where the hero stands (Loop Island, in view) and the hat = the first device',J1({now:scr2,want:scr1,inView:iv,errs:q._errs.slice(0,2)}));
      // 重新整理：先確定瀏覽器那邊收到了（另一頁讀得到新的群島紀錄）再重新整理
      const r=await q.context().newPage();await r.goto('file://'+path.join(OUT,'blank.html'));const seen=await poll(r,h=>localStorage.getItem('jfgame.hub')===h,A['jfgame.hub'],8000);await r.close();
      await q.reload();await poll(q,()=>!!window.JI);await q.click('#bPlay');await toMapReady(q);await frames(q,3);
      const C2=await LS(q),scr3=await SCREEN(q),h3=JSON.parse(C2['jfgame.hub']),hA=JSON.parse(A['jfgame.hub']);
      const rest=Object.keys(onlyJF(A)).filter(k=>k!=='jfgame.hub').every(k=>C2[k]===A[k])&&J1({...h3,opened:0})===J1({...hA,opened:0})&&h3.opened===hA.opened+1;
      ok(!!seen&&rest&&J1(scr3)===J1(scr1)&&q._errs.length===0,'40a after reloading the page the restored progress is still there (only the hub\'s "opened" count went up by one, as on every start)',J1({seen:!!seen,rest,scr:scr3.rN,at:scr3.at}));
    });

    await safe('40b bad codes',async()=>{
      const p=await open(b,{width:412,height:915},'',{seed:{...S0,...OTHER}});await p.click('#bPlay');await toMapReady(p);
      const L0=await LS(p),T0=await p.evaluate(()=>JI.total());await gear(p);await toPaste(p);
      const mut=(s,i)=>s.slice(0,i)+(s[i]==='A'?'B':'A')+s.slice(i+1),fakeData='A'.repeat(300);
      const BAD=[['one letter changed near the end',mut(C1,C1.length-20),'bkBroken'],['one letter changed in the middle',mut(C1,C1.length>>1),'bkBroken'],['one letter changed in the check code',mut(C1,6),'bkBroken'],
        ['the last 12 letters missing',C1.slice(0,-12),'bkBroken'],['only the first half',C1.slice(0,C1.length>>1),'bkBroken'],['the first 30 letters missing',C1.slice(30),'bkBad'],
        ['empty','','bkEmpty'],['only spaces and new lines','  \n\t \n  ','bkEmpty'],['random words','I love jelly 123','bkBad'],['a GOO BLASTER backup code','GOO1-0A1B2C-eyJwcm9ncmVzcyI6MywiY29pbnMiOjEwfQ==','bkOther'],
        ['a newer code format (JF2)','JF2-'+C1.slice(4),'bkNew'],['a code made by a newer game (0.99.0)',JFCODE(onlyJF(S1),'0.99.0'),'bkNew'],['far too long (450,000 letters)','A'.repeat(450000),'bkLong'],
        ['the code pasted twice',C1+C1,'bkBroken'],['all lower-case',C1.toLowerCase(),'bkBad'],['symbols outside the code alphabet',C1.slice(0,-5)+'!@#$%','bkBroken'],
        ['right check code, garbage data','JF1-'+FNV(fakeData)+'-'+fakeData,'bkBroken'],['decodes fine but is not a save',RAW('hello jelly'),'bkBroken'],
        ['a save with a key outside jfgame.',RAW('jelly-fling 1 '+BUILD+'\n9,1\ngoo.save1X'),'bkBroken']];
      const res=[];
      for(const [nm,code,want] of BAD){await check(p,code);const s=await STEP(p),L=await LS(p),t=await p.evaluate(()=>JI.total());
        res.push({nm,ok:s.step==='paste'&&s.msg===want&&s.txt===EN40[want]&&s.cls==='err'&&J1(L)===J1(L0)&&t===T0,got:s.step==='ask'?'ACCEPTED':s.msg});
        // 壞碼被收下了（不該發生）：按取消回到貼碼那一步，繼續檢查下一個（才看得到是哪幾個溜過去，不會卡在找不到文字框）
        if(s.step==='ask'){await p.click('#kNo');await poll(p,()=>JI.backup.step==='main');}if(await p.evaluate(()=>JI.backup.step)!=='paste')await toPaste(p);}
      const bad=res.filter(x=>!x.ok);
      ok(!bad.length&&p._errs.length===0,`40b ${BAD.length} kinds of bad code are refused with the right friendly message (damaged / not a Wobble Isles code / empty / another game / newer version / too long), the panel stays on the paste step, the save is byte-for-byte unchanged, no errors`,
        J1({bad,errs:p._errs.slice(0,2),n:res.length}));
      const GOOD=[['"My code:" in front, a new line and spaces every 50 letters','My code: '+C1.replace(/(.{50})/g,'$1\n  ')+'  \n'],['invisible zero-width characters and a tab','\u200B'+C1.slice(0,40)+'\uFEFF\t'+C1.slice(40)+'\u2060']];
      const gres=[];for(const [nm,code] of GOOD){await check(p,code);const s=await STEP(p),v=await p.evaluate(()=>document.getElementById('kCodeV').textContent);gres.push({nm,ok:s.step==='ask'&&v===T40('en','bkProg',44,4,10)});
        await p.click('#kNo');await poll(p,()=>JI.backup.step==='main');await toPaste(p);}
      const L1=await LS(p);
      ok(gres.every(x=>x.ok)&&J1(L1)===J1(L0),'40b a code with extra words in front, line breaks, spaces or invisible characters (as messaging apps do) is still read; Cancel leaves the save unchanged',J1(gres));
    });

    await safe('40c cancel',async()=>{
      const p=await open(b,{width:412,height:915},'',{seed:{...S1,...OTHER}});await p.click('#bPlay');await toMapReady(p);await frames(p,3);
      const L0=await LS(p),s0=await SCREEN(p),R=[];
      const ask=async code=>{if(!await p.evaluate(()=>JI.backup.open))await gear(p);await toPaste(p);await check(p,code);
        return p.evaluate(()=>({step:JI.backup.step,code:document.getElementById('kCodeV').textContent,now:document.getElementById('kNowV').textContent,less:!document.getElementById('kLess').classList.contains('hide'),lessTxt:document.getElementById('kLess').textContent,focus:document.activeElement&&document.activeElement.id}));};
      const a1=await ask(C0);await p.click('#kNo');await poll(p,()=>JI.backup.step==='main');const m1=await STEP(p);
      R.push({k:'cancel',ok:a1.step==='ask'&&a1.less&&a1.lessTxt===EN40.bkLess&&a1.code===T40('en','bkProg',6,1,10)&&a1.now===T40('en','bkProg',44,4,10)&&a1.focus==='kNo'&&m1.msg==='bkKept'&&m1.txt===EN40.bkKept,a1,m1:m1.msg});
      const a2=await ask(C0);await p.keyboard.press('Escape');await poll(p,()=>!JI.backup.open);const f2=await p.evaluate(()=>document.activeElement&&document.activeElement.id);R.push({k:'Esc',ok:a2.step==='ask'&&f2==='bSet',f2});
      const a3=await ask(C0);await p.mouse.click(4,4);await poll(p,()=>!JI.backup.open);R.push({k:'click outside',ok:a3.step==='ask'});
      const L1=await LS(p),s1=await SCREEN(p);
      ok(R.every(x=>x.ok)&&J1(L1)===J1(L0)&&J1(s1)===J1(s0)&&p._errs.length===0,'40c a code with LESS progress shows the yellow warning and focus waits on Cancel; Cancel, Esc and a click outside the panel all leave the save and the map exactly as they were',
        J1({R:R.map(x=>({k:x.k,ok:x.ok})),a1,same:[J1(L1)===J1(L0),J1(s1)===J1(s0)],errs:p._errs.slice(0,2)}));
      const own=await p.evaluate(()=>JI.backup.make().code),a4=await ask(own),a5=(await p.click('#kNo'),await ask(JFCODE(onlyJF(SF))));await p.click('#kNo');
      ok(a4.step==='ask'&&!a4.less&&a4.code===a4.now&&a5.step==='ask'&&!a5.less&&a5.code===T40('en','bkProg',180,10,10)&&J1(await LS(p))===J1(L0),'40c the same progress (this device\'s own code) or more progress: no warning',J1({a4,a5}));
    });

    await safe('40d clipboard fallbacks',async()=>{
      const R=[];
      for(const [nm,init,want,selWant] of [['clipboard refuses',clip('no'),'bkManual',true],['clipboard never answers (1.5 s)',clip('hang'),'bkManual',true],
          ['no navigator.clipboard, execCommand fails',NOCLIP(false),'bkManual',true],['no navigator.clipboard, execCommand copies',NOCLIP(true),'bkCopied',false]]){
        const p=await open(b,{width:412,height:915},'',{seed:{...S1},init});await p.click('#bPlay');await toMapReady(p);await gear(p);
        await p.click('#kCopy');await poll(p,()=>JI.backup.step==='copy'&&!!JI.backup.msg,null,12000);
        const s=await p.evaluate(()=>{const t=document.getElementById('kCode');return {msg:JI.backup.msg,txt:document.getElementById('kMsg').textContent,cls:document.getElementById('kMsg').className,focus:document.activeElement===t,ss:t.selectionStart,se:t.selectionEnd,len:t.value.length,
          sel:String(getSelection()),vis:!t.classList.contains('hide'),ro:t.readOnly,code:t.value===JI.backup.make().code,exec:window.__exec||null};});
        const selOK=s.focus&&s.ss===0&&s.se===s.len&&s.len>100;
        // 選取跑掉了（手機上常見）：點一下文字框 → 整段又選好
        await p.evaluate(()=>{const t=document.getElementById('kCode');t.setSelectionRange(0,0);t.blur();});await p.click('#kCode');
        s.re=await p.evaluate(()=>{const t=document.getElementById('kCode');return document.activeElement===t&&t.selectionStart===0&&t.selectionEnd===t.value.length;});
        R.push({nm,ok:s.msg===want&&s.txt===EN40[want]&&s.vis&&s.ro&&s.code&&(selWant?selOK&&s.cls==='warn':s.cls==='ok')&&s.re&&(!s.exec||s.exec.c==='copy'&&s.exec.sel!==null&&s.exec.sel.length===s.len)&&p._errs.length===0,s:{msg:s.msg,focus:s.focus,ss:s.ss,se:s.se,len:s.len,re:s.re,exec:s.exec&&{c:s.exec.c,sel:s.exec.sel&&s.exec.sel.length}}});
        await p.context().close();}
      ok(R.every(x=>x.ok),'40d when the clipboard refuses, never answers, or does not exist (and execCommand fails): "copy it by hand" and the whole code is already selected in the box; with execCommand only: copied (the selection at that moment was the whole code); a tap on the box selects the whole code again',J1(R.map(x=>({nm:x.nm,ok:x.ok,...x.s}))));
    });

    // e：面板五個步驟的版面（PANEL 在頁面裡跑）
    const PANEL=()=>{const box=document.querySelector('#set .box'),B=box.getBoundingClientRect(),W=innerWidth,H=innerHeight,bad=[];
      const els=[...box.querySelectorAll('h2,h3,p,button,textarea,.cmp')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');
      if(B.left<-0.5||B.top<-0.5||B.right>W+0.5||B.bottom>H+0.5)bad.push('box out');if(box.scrollWidth>box.clientWidth+1)bad.push('box scrolls sideways');
      for(const e of els){const n=e.id||e.tagName;if(e.tagName!=='TEXTAREA'&&e.scrollWidth>e.clientWidth+1)bad.push('clipped '+n);
        if(e.tagName==='BUTTON'){const r=e.getBoundingClientRect();if(r.width<44||r.height<44)bad.push('small '+n);}
        e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),b2=box.getBoundingClientRect();
        if(r.left<b2.left-0.5||r.right>b2.right+0.5||r.top<b2.top-0.5||r.bottom>b2.bottom+0.5||r.top<-0.5||r.bottom>H+0.5)bad.push('not reachable '+n);}
      box.scrollTop=0;const R=els.filter(e=>/BUTTON|TEXTAREA/.test(e.tagName)||/^k(Msg|Less|Q|Why)$/.test(e.id)).map(e=>[e.id,e.getBoundingClientRect()]);
      for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i][1],c=R[j][1];if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1)bad.push('overlap '+R[i][0]+'/'+R[j][0]);}
      const txt=box.innerText+' '+[...box.querySelectorAll('[aria-label],[placeholder]')].map(e=>(e.getAttribute('aria-label')||'')+' '+(e.getAttribute('placeholder')||'')).join(' ');
      return {bad,cjk:/[\u3000-\u9fff\uff00-\uffef]/.test(txt),n:els.length,scroll:box.scrollHeight>box.clientHeight+1,step:document.getElementById('set').dataset.step,box:[Math.round(B.width),Math.round(B.height)]};};
    const HUDCHK=()=>{const q=id=>document.getElementById(id),J=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height};},ids=['bRoad','bSet','bLang','bSnd'];
      const vis=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent).map(e=>e.id),R=Object.fromEntries(ids.map(id=>[id,J(q(id))])),g=q('bSet');
      g.style.display='none';const R2=Object.fromEntries(ids.filter(id=>id!=='bSet').map(id=>[id,J(q(id))]));g.style.display='';
      const moved=Object.keys(R2).filter(id=>['l','t','r','b'].some(k=>Math.abs(R[id][k]-R2[id][k])>0.5));
      const ov=(a,c)=>a.l<c.r-1&&c.l<a.r-1&&a.t<c.b-1&&c.t<a.b-1,pairs=[];for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)if(ov(R[ids[i]],R[ids[j]]))pairs.push(ids[i]+'/'+ids[j]);
      const inV=r=>r.l>=-0.5&&r.t>=-0.5&&r.r<=innerWidth+0.5&&r.b<=innerHeight+0.5,rb=q('bRoad'),G=R.bSet,S=R.bSnd,L=JI.layout;
      // 齒輪的位置：頂端一排（跟語言鈕同一排、在它左邊）或第二排（音效鈕正下方、可視區從齒輪下面開始）
      const row1=!L.hud2&&Math.abs(G.t-R.bLang.t)<0.5&&G.r<=R.bLang.l+0.5,row2=L.hud2&&!L.wide&&G.t>=S.b+2&&G.l<S.r&&S.l<G.r&&L.view.t>=G.b;
      g.style.display='none';const out0=ids.filter(id=>id!=='bSet'&&!inV(J(q(id))));g.style.display='';
      return {vis:vis.join(),moved,pairs,small:ids.filter(id=>R[id].w<44||R[id].h<44),out:ids.filter(id=>!inV(R[id])),out0,clip:rb.scrollWidth>rb.clientWidth+1,row1,row2,hud2:L.hud2,label:g.getAttribute('aria-label'),g:R.bSet,vt:L.view.t};};
    // 齒輪在哪一排（這台容器的字型量的；寫死在這裡＝設計決定，見 history）：280 寬 → 第二排；其他 → 頂端一排。
    //   0.16.0 改：語言鈕變成固定 44 px 的地球鈕，iPhone 寬（390）的中文也放得進頂端一排了（0.15.0 是 'iphone zh-Hant':1）。量到的換排寬度（11 種語言一樣）：313～340、356 以上＝頂端一排
    //   0.22.0 改：音樂、音效兩顆合成一顆聲音鈕，少一顆 → 266 px 以上都是頂端一排（字放大的手機仍可能換到第二排，40g、40h 用 256 寬走那條路）
    const ROW2={};
    for(const [nm,w,h] of [['w280',280,653],['iphone',390,844],['pixel7',412,915],['tablet',768,1024],['landscape',844,390],['fhd',1920,1080]])for(const lang of ['en','zh-Hant']){
      await safe(`40e ${nm} ${lang}`,async()=>{
        const p=await open(b,{width:w,height:h},'?lang='+lang,{seed:{...SF},init:clip('no')});await p.click('#bPlay');await toMapReady(p);await frames(p,2);
        const hd=await p.evaluate(HUDCHK);
        // out：齒輪自己要在畫面內，而且不能把別的按鈕擠出去（out＝out0）。280 寬中文 ★≥10 時音效鈕右邊本來就會超出畫面幾 px（0.14.0 就這樣，不是這一版造成的，另外回報）
        const hudOK=hd.vis==='bRoad,bSet,bLang,bSnd'&&!hd.moved.length&&!hd.pairs.length&&!hd.small.length&&!hd.out.includes('bSet')&&J1(hd.out)===J1(hd.out0)&&!hd.clip&&(ROW2[nm+' '+lang]?hd.row2:hd.row1)&&hd.label===T40(lang,'set');
        if(hd.out0.length)console.log(`INFO 40e ${nm} ${lang}: already off screen without the gear (0.14.0 too): ${hd.out0.join()}`);
        const S=[];const shot=async k=>{if(nm==='pixel7'||nm==='w280')await p.screenshot({path:`${OUT}/backup-${nm}-${lang}-${k}.png`});};
        if(nm==='pixel7'||nm==='w280')await shot('map');
        await gear(p);S.push(await p.evaluate(PANEL));await shot('main');
        await p.click('#kCopy');await poll(p,()=>JI.backup.step==='copy'&&!!JI.backup.msg,null,10000);S.push(await p.evaluate(PANEL));await shot('copy');
        await toPaste(p);await check(p,C1.slice(0,-12));S.push(await p.evaluate(PANEL));await shot('error');
        await check(p,C0);S.push(await p.evaluate(PANEL));await shot('ask');
        await p.click('#kYes');await poll(p,()=>JI.backup.step==='done');S.push(await p.evaluate(PANEL));await shot('done');
        const steps=S.map(s=>s.step).join(),bad=S.filter(s=>s.bad.length).map(s=>s.step+':'+s.bad.join(';')),cjk=S.map(s=>s.cjk);
        ok(hudOK&&steps==='main,copy,paste,ask,done'&&!bad.length&&(lang==='en'?cjk.every(x=>!x):cjk.every(Boolean))&&p._errs.length===0,
          `40e ${nm} ${w}x${h} ${lang}: the gear is ≥44 px, on screen, not overlapping, ${ROW2[nm+' '+lang]?'in a second row under the sound button (the map view starts below it)':'in the top row right before the language button'}, and removing it leaves Star Road / language / sound exactly where they were; the settings panel fits in all 5 steps (nothing clipped, overlapping or unreachable${lang==='en'?', no CJK':''})`,
          J1({hud:{moved:hd.moved,pairs:hd.pairs,small:hd.small,out:hd.out,out0:hd.out0,clip:hd.clip,vis:hd.vis,row1:hd.row1,row2:hd.row2,vt:hd.vt,g:[Math.round(hd.g.l),Math.round(hd.g.t),Math.round(hd.g.w)]},steps,bad,cjk,scroll:S.map(s=>s.scroll?1:0).join(''),box:S[3].box,errs:p._errs.slice(0,2)}));
      });
    }

    await safe('40f where the gear is',async()=>{
      const p=await open(b,{width:412,height:915},'',{seed:{...S1}});
      const g=()=>p.evaluate(()=>{const e=document.getElementById('bSet');return {shown:!!e.offsetParent,disp:getComputedStyle(e).display,open:JI.backup.open};});
      const title=await g();await p.click('#bPlay');await toMapReady(p);const map=await g();
      const R={title,map};
      for(const id of ['fling','loop']){await hop(p,id);await p.click('#cRooms button');await poll(p,id=>JI.flow==='isle'&&JI.cur===id,id);await frames(p,2);R[id]=await g();
        R[id+'Open']=await p.evaluate(()=>{JI.openSet();return JI.backup.open;});await p.click('#bMap');await toMapReady(p);}
      // 跳島途中按齒輪：沒反應
      R.hop=await p.evaluate(()=>{JI.camTo('wind');JI.hopTo('wind');const f=JI.flow;document.getElementById('bSet').click();return {open:JI.backup.open,flow:f};});await poll(p,()=>JI.flow==='map'&&JI.at==='wind');
      // 星星路開著：打不開設定；設定開著：打不開星星路、不能跳島、拖／滾輪不捲地圖
      await p.click('#bRoad');await poll(p,()=>JI.road);R.road=await p.evaluate(()=>{JI.openSet();return JI.backup.open;});await p.click('#rClose');await poll(p,()=>!JI.road);
      await gear(p);const cam0=await p.evaluate(()=>JI.cam.y);
      R.block=await p.evaluate(()=>{JI.openRoad();JI.hopTo('fling');return {road:JI.road,flow:JI.flow,at:JI.at};});
      // 面板外面（遮罩上）滾輪、拖：地圖不捲（拖完放開在遮罩上＝點外面，面板關掉是對的；再打開）
      await p.mouse.move(200,90);await p.mouse.wheel(0,600);await p.mouse.move(200,140);await p.mouse.down();await p.mouse.move(200,40,{steps:6});await p.mouse.up();await frames(p,4);
      R.cam=await p.evaluate(c0=>Math.abs(JI.cam.y-c0)<0.5&&JI.cam.max>0,cam0);if(!await p.evaluate(()=>JI.backup.open))await gear(p);
      const tabs=[];for(let i=0;i<14;i++){await p.keyboard.press('Tab');tabs.push(await p.evaluate(()=>{const a=document.activeElement;return !a||a===document.body?'body':a.closest('#set')?'set':(a.id||a.className||a.tagName);}));}
      await p.keyboard.press('Escape');await poll(p,()=>!JI.backup.open);R.esc=await p.evaluate(()=>({open:JI.backup.open,focus:document.activeElement&&document.activeElement.id,inert:['hud','isles','card'].some(id=>document.getElementById(id).inert)}));
      const out=tabs.filter(t=>t!=='set'&&t!=='body');
      ok(!R.title.shown&&R.map.shown&&!R.fling.shown&&R.fling.disp==='none'&&!R.loop.shown&&!R.flingOpen&&!R.loopOpen&&!R.hop.open&&!R.road&&!R.block.road&&R.block.flow==='map'&&R.block.at==='wind'&&R.cam&&!out.length&&tabs.includes('set')&&!R.esc.open&&R.esc.focus==='bSet'&&!R.esc.inert&&p._errs.length===0,
        '40f no gear on the title screen or inside an island; pressing it mid-hop does nothing; Star Road and Settings never open together; while Settings is open you cannot hop, drag or wheel the map, and Tab stays in the panel; Esc closes it and focus returns to the gear',
        J1({R,tabs,errs:p._errs.slice(0,2)}));
    });

    await safe('40g gear row follows screen size, not language',async()=>{
      // 0.16.0 改（0.15.0 是「390 寬換中文 → 第二排」：那時 English 鈕比較寬）：語言鈕固定 44 px，換語言不會換排。
      //   390 寬：英文 → 繁中 → 英文 → 日文都在頂端一排；轉到 256 寬（0.22.0 起頂端少一顆鈕，要這麼窄才放不下；以前是 350）→ 第二排，換俄文還是第二排；轉到 412 → 回頂端一排。
      //   每一步：每座島捲到中間時整顆在齒輪下面（MAPSCAN 用頂端按鈕最低的底當上緣）、英雄站的島在可視區、島的大小不變
      const p=await open(b,{width:390,height:844},'?lang=en',{seed:{...S1}});await p.click('#bPlay');await toMapReady(p);await frames(p,2);
      const st=async k=>{const r=await p.evaluate(([MS,IV])=>{const m=new Function('return ('+MS+')()')(),g=document.getElementById('bSet').getBoundingClientRect();
        return {hud2:JI.layout.hud2,vt:JI.layout.view.t,IR:JI.layout.IR,g:[Math.round(g.left),Math.round(g.top)],bad:m.bad.slice(0,3),iv:new Function('id','return ('+IV+')(id)')(JI.at)};},[MAPSCAN.toString(),INVIEW.toString()]);r.k=k;return r;};
      const R=[await st('en 390')];
      await pickLang(p,'zh-Hant');await frames(p,2);R.push(await st('zh 390'));
      await pickLang(p,'en');await frames(p,2);R.push(await st('en 390 again'));
      await pickLang(p,'ja');await frames(p,2);R.push(await st('ja 390'));
      await p.setViewportSize({width:256,height:844});await poll(p,()=>innerWidth===256);await frames(p,3);R.push(await st('ja 256'));
      await pickLang(p,'ru');await frames(p,2);R.push(await st('ru 256'));
      await pickLang(p,'zh-Hant');await p.setViewportSize({width:412,height:915});await poll(p,()=>innerWidth===412);await frames(p,3);R.push(await st('zh 412'));
      const want=[false,false,false,false,true,true,false];
      ok(R.every((r,i)=>r.hud2===want[i]&&!r.bad.length&&r.iv&&r.vt===(want[i]?106:56))&&R[0].IR===R[1].IR&&R[0].IR===R[3].IR&&p._errs.length===0,
        '40g the gear row depends on the screen width only (0.16.0: the language button is a fixed 44 px globe): 390 wide = top row in English, Chinese and Japanese; 256 wide = second row in Japanese and Russian; 412 = top row; the map view starts below the gear, every island centred is fully below it, the hero\'s island stays in view, islands keep their size',
        J1({R,errs:p._errs.slice(0,2)}));
    });

    // h、i 是整合時補的（製作人的弄壞表：這兩樣弄壞之後 a～g、edge 第 35 節照樣全綠）
    await safe('40j privacy page',async()=>{
      // 0.20.0：Play 規定隱私政策在遊戲裡也要看得到。給小孩玩的遊戲 → 只有文字，沒有任何對外連結。
      //   「什麼都不蒐集」要一直是真的：整個 index.html 沒有連網的呼叫、沒有網址；實際打開、玩一間、翻設定，瀏覽器一個網路請求都沒有
      const p=await open(b,{width:412,height:915},'');const req=[];p.on('request',q=>{if(!/^(file|data|blob):/.test(q.url()))req.push(q.url().slice(0,80));});
      await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await p.evaluate(()=>JF.go(0,'fling'));await poll(p,()=>JI.cur==='fling'&&JF.key==='r1'&&JF.state.mode==='stuck');const won=await route(p,'r1');await p.click('#bMap');await toMapReady(p);
      const sv0=J1(await LS(p));await gear(p);const PV=()=>p.evaluate(()=>({step:JI.backup.step,sub:document.getElementById('kSub').textContent,why:[...document.getElementById('kWhy').querySelectorAll('span')].map(e=>e.textContent),btn:[...document.querySelectorAll('#set button')].filter(e=>e.offsetParent).map(e=>e.id).join(),ta:!document.getElementById('kCode').classList.contains('hide'),focus:document.activeElement&&document.activeElement.id}));
      const m0=await PV();await p.keyboard.press('Tab');await p.focus('#kPriv');await p.keyboard.press('Enter');await poll(p,()=>JI.backup.step==='priv');const v=await PV();await p.keyboard.press('Enter');await poll(p,()=>JI.backup.step==='main');const m1=await PV();
      await p.click('#kCopy');await poll(p,()=>!!JI.backup.msg,null,10000);const cp=await PV();await p.keyboard.press('Escape');await poll(p,()=>!JI.backup.open);const sv1=J1(await LS(p));
      const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'),net=html.match(/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|<a[\s>]|window\.open|location\.(?:href|assign|replace)|https?:\/\/|\bimport\s*\(|new Image\b/g)||[];
      const want=JI_EN().pvTxt;
      ok(m0.btn==='kCopy,kRestore,kClose,kPriv'&&m0.why.length===1&&m0.why[0]===EN40.bkWhy&&v.sub==='Privacy Policy'&&v.btn==='kBack'&&!v.ta&&v.focus==='kBack'&&J1(v.why)===J1(want.split('\n'))&&v.why.length===5&&/collects nothing/.test(v.why[0])&&/demjaholding@gmail\.com$/.test(v.why[4])
        &&m1.step==='main'&&m1.focus==='kPriv'&&m1.why[0]===EN40.bkWhy&&!/kPriv/.test(cp.btn)&&sv0===sv1&&p._errs.length===0,'40j settings → Privacy: five short lines for parents and a Back button, nothing else; keyboard works, focus comes back, saves are not touched',J1({m0,v,m1,cp:cp.btn,same:sv0===sv1,errs:p._errs.slice(0,2)}));
      // 0.28.2：Google 使用者資料政策原文要「明確標示是隱私權政策」、App 裡可以是連結或文字 → 按鈕和標題 11 種語言都要是「隱私權政策」這個詞，不能只寫「隱私」
      const PVW={en:/^Privacy Policy$/,'zh-Hant':/^隱私權政策$/,'zh-Hans':/^隐私政策$/,ja:/ポリシー$/,ko:/처리방침$/,de:/erklärung$/,fr:/^Politique /,es:/^Política /,it:/^Informativa /,'pt-BR':/^Política /,ru:/^Политика /};const pvL={};
      for(const l of Object.keys(PVW)){const q=await open(b,{width:320,height:568},'?lang='+l);await q.click('#bPlay');await toMapReady(q);await gear(q);const btn=await q.evaluate(()=>{const e=document.getElementById('kPriv'),r=e.getBoundingClientRect(),x=document.querySelector('#set .box').getBoundingClientRect(),g=document.createRange();g.selectNodeContents(e);return {t:e.textContent,in:r.left>=x.left&&r.right<=x.right,one:new Set([...g.getClientRects()].map(y=>Math.round(y.top))).size===1};});await q.evaluate(()=>document.getElementById('kPriv').click());await poll(q,()=>JI.backup.step==='priv');
        const h=await q.evaluate(()=>{const e=document.getElementById('kSub'),r=document.createRange();r.selectNodeContents(e);const c=[...r.getClientRects()],x=document.querySelector('#set .box').getBoundingClientRect();return {t:e.textContent,lines:c.length,in:c.every(y=>y.left>=x.left&&y.right<=x.right)};});pvL[l]={btn,h,ok:PVW[l].test(btn.t)&&btn.t===h.t&&btn.in&&btn.one&&h.in&&h.lines===1&&!q._errs.length};await q.context().close();}
      ok(Object.values(pvL).every(x=>x.ok),'40j the button and the page title say "privacy policy" in all 11 languages, on one line, inside the panel on the smallest phone (320 px)',J1(Object.entries(pvL).filter(([,x])=>!x.ok)));
      ok(!!won&&req.length===0&&net.length===0,'40j "collects nothing" is true: no network call, no link and no web address anywhere in index.html, and not one network request while playing a room and using the settings',J1({won:!!won,req,net:net.slice(0,5)}));
      const pol=fs.readFileSync(path.join(__dirname,'..','privacy.html'),'utf8');
      ok(/<title>Privacy Policy — Wobble Isles<\/title>/.test(pol)&&/lang="zh-Hant"/.test(pol)&&pol.includes('demjaholding@gmail.com')&&/We collect nothing/.test(pol)&&/我們什麼都不蒐集/.test(pol)&&/Last updated: \d+ \w+ 20\d\d/.test(pol)&&!/<script|<img|<iframe|<form/i.test(pol),'40j the policy page for the store (privacy.html): English and Chinese, names the game and the contact, no script or form',pol.length);
    });
    await safe('40h gear row does not depend on how many stars you have',async()=>{
      // 齒輪放哪一排，量的時候星星數用最長的「★ 180/180」（hub.js.part 的 gearRow）：玩家從 ★6 一路玩到 ★180，齒輪不會在某一顆星突然換排。
      //   resize 事件是下一次畫面更新才發（innerWidth 會先變）：轉完等兩幀才讀，不然讀到的是上一格的排（第一次寫的時候就踩到：同一份程式跑兩次，換排的那一格差 2～4 px）。
      //   做法：★6 和 ★180 兩份紀錄，同一串螢幕寬（240～340，每 2 px〔0.22.0 以前是 330～430〕；兩種語言換排的那一格都在裡面）一格一格轉，兩份每一格的排一模一樣；而且這串寬度裡真的有換排（不然這項沒在測東西）
      const R={};
      for(const lang of ['en','zh-Hant'])for(const [nm,seed] of [['s6',S0],['s180',SF]]){
        const p=await open(b,{width:430,height:844},'?lang='+lang,{seed:{...seed}});await p.click('#bPlay');await toMapReady(p);await frames(p,2);
        const row=[];for(let w=240;w<=340;w+=2){await p.setViewportSize({width:w,height:844});await poll(p,w=>innerWidth===w,w);await frames(p,2);row.push(await p.evaluate(()=>JI.layout.hud2?1:0));}
        R[lang+' '+nm]={row:row.join(''),rN:await p.evaluate(()=>document.getElementById('rN').textContent),errs:p._errs.slice(0,2)};await p.context().close();}
      const flips=k=>/01|10/.test(R[k].row);
      ok(['en','zh-Hant'].every(l=>R[l+' s6'].row===R[l+' s180'].row&&flips(l+' s6'))&&Object.values(R).every(r=>!r.errs.length),
        '40h the gear\'s row at every width from 240 to 340 px is the same with ★6 and with ★180 (it is measured with the longest star text), in both languages; the sweep does cross the point where it changes row',J1(R));
    });

    await safe('40i an old save\'s code: the confirm screen\'s numbers = what you get',async()=>{
      // 0.9.0 以前的紀錄（群島紀錄沒有 mapN＝看過 5 座島）、★72：漂漂島～果凍膜島的星星早就夠了，但還沒開（第一次打開地圖才開、慶祝）。
      //   確認畫面「碼裡」那一行要算到這幾座（跟開機一樣），所以救回之後打開地圖看到的 ★ 數和開島數＝確認畫面寫的；而且這幾座真的是在地圖上才開的（排了慶祝）
      const OLD={...MKS({fling:[3,3,3,3,3,3],wind:[3,3,3,3,3,3],door:[3,3,3,3,3,3],cookie:[3,3,3,3,3,3]}),
        'jfgame.hub':J1({v:1,at:'fling',opened:2,pick:['fling'],hops:1,cleared:{fling:1,wind:1,door:1,cookie:1},unlocked:{wind:1,door:1,cookie:1}})};
      const code=JFCODE(onlyJF(OLD),'0.9.0');
      const p=await open(b,{width:412,height:915},'?lang=en',{seed:{...S0}});await p.click('#bPlay');await toMapReady(p);await frames(p,2);
      await gear(p);await toPaste(p);await check(p,code);
      const ask=await p.evaluate(()=>({step:JI.backup.step,code:document.getElementById('kCodeV').textContent}));
      await p.click('#kYes');await poll(p,()=>JI.backup.step==='done');
      const now=await p.evaluate(()=>JI.backup.now()),q=await p.evaluate(()=>[JI.celeQ.map(c=>c.id+':'+c.kind).join(),...JI.fresh]);
      const want=T40('en','bkProg',72,9,10);
      ok(ask.step==='ask'&&ask.code===want&&T40('en','bkProg',now.stars,now.open,10)===want&&J1(q)===J1(['drift:open','drift','pipe','mirror','film'])&&p._errs.length===0,
        '40i a code from a 0.9.0 save (★72, four islands whose stars are enough but that open on the first map visit): the confirm screen says "★ 72 · 9 of 10 islands open", and after restoring the map has exactly that (one "New island!" for the first, a red dot on all four)',
        J1({ask,want,now,q,errs:p._errs.slice(0,2)}));
    });
  }

  // 39) 跳島落地的 stick 不在畫地圖的那一幀裡當場算（jelly 0.15.1，音樂組做的時候叫 0.13.1；38、40 是介面組）。
  //     以前：落地那一下 hub 叫 sfx('stick')（重擊 th＋黏住 su＋木琴 climbTone），走 E.sfx、不經過排程器（預先算音／急件）。彈系引擎剛被這一跳叫起來
  //       （英雄從圈圈型的島跳過來），或開機那一批還沒算到 th／su（排在那一批最後面）時，跳島中預先算音又是停的 → 三個音在落地那一幀（rAF）裡當場算
  //       （音樂組 12/21：Pixel 7 節流 4 倍，從圈圈島跳到彈系島，落地那一幀裡 stick 當場算 3 個音 37～62 ms、整個工作 56～91 ms、12/12 次是 longtask；見 history.md 0.15.1）。
  //     現在：hopTo 一要求跳島就叫 prep('stick',HOP_T)：還沒算好的 th、su、落地時可能用到的木琴音（照排程器的路往前走，那段時間的和弦各一個）放進急件，
  //       跳島的 0.75 秒裡一片一片算好（急件不管跳島中的 busy）；落地時照原本的時間、原本的音放。
  //     量的是引擎自己數的東西（warm.demand＝當場算了幾個音、warm.uj＝急件清單裡幾個），不節流、真的點地圖上的島：
  //     a. 要求跳島的那一刻（英雄在圈圈島、彈系引擎就是被這一跳叫起來的；彈彈／風車／糖果門／餅乾四首歌）：落地要用的音已經在急件清單（prep 回來時 uj ≥ 3：th、su、至少一個木琴音）
  //     b. 落地那一下 sfx('stick') 當場算 0 個音、急件清單已經清空（上面四種＋「引擎在跑、要換到糖果門島的歌、開機那一批一直停著」：木琴音要照換過去的歌猜）。
  //        整台機器 CPU 滿了（PRE_BUSY）只記錄——急件 0.75 秒內算不完就照以前當場算，不會更糟
  //     c. 落地的聲音跟以前一樣：sfx('stick') 裡面叫了三個 start，時間 t、t＋4 ms、t＋10 ms；重擊、黏住的取樣跟 d（以前那條路：當場算）逐一相同（整個 buffer 的校驗和），
  //        木琴音如果是同一個音（長度一樣）也要相同
  //     d. 最壞的情況（決定性；也是量的工具的驗證）：急件工作一直輪不到（扣住引擎的 MessageChannel）→ 落地照以前當場算（demand 至少增加 2：su、木琴不會被音樂先算到），
  //        照樣放三個音、沒有錯誤
  {
    const HUB39=at=>JSON.stringify({v:1,at,opened:1,pick:['fling'],hops:0,cleared:{},mapN:10,unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1}});
    const P39=`(()=>{const W=window,R=W.__p39={st:[],sx:[],pr:[],cur:false,hold:false,pmq:[]};
      const os=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(w,...a){try{R.ac=this.context;if(R.cur&&this.buffer){const d=this.buffer.getChannelData(0);let s=0,q=0;for(let i=0;i<d.length;i++){s+=d[i];q+=Math.abs(d[i]);}
        R.st.push({w,ct:this.context.currentTime,n:this.buffer.length,ck:s.toFixed(7)+'/'+q.toFixed(7)});}}catch(e){}return os.call(this,w,...a);};
      const op=MessagePort.prototype.postMessage;MessagePort.prototype.postMessage=function(...a){if(R.hold){R.pmq.push([this,a]);return;}return op.apply(this,a);};
      W.__p39flush=()=>{R.hold=false;const q=R.pmq.splice(0);q.forEach(([pt,a])=>op.apply(pt,a));return q.length;};
      let A=null;Object.defineProperty(W,'JFAUDIO',{configurable:true,get(){return A;},set(v){A=v;
        const sx=A.sfx;A.sfx=function(n){const s0=A.stats(),d0=s0&&s0.warm?s0.warm.demand:0,k=R.st.length,c0=R.ac?R.ac.currentTime:null;R.cur=n==='stick';
          try{return sx.apply(this,arguments);}finally{R.cur=false;if(n==='stick'){const s1=A.stats();R.sx.push({dem:s1.warm.demand-d0,uj:s1.warm.uj,pq:s1.warm.pq,theme:s1.theme,c0,st:R.st.slice(k)});}}};
        if(A.prep){const pr=A.prep;A.prep=function(n,s){try{return pr.apply(this,arguments);}finally{const st=A.stats();R.pr.push({n,s,uj:st&&st.warm?st.warm.uj:null,c0:R.ac?R.ac.currentTime:null});}};}}});})();`;
    // 一頁：英雄站在 at，（pre）之後真的點 to 跳過去，等落地那一下的 stick
    async function land39(at,to,o){o=o||{};const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB39(at)},init:P39});
      if(o.pause)await p.evaluate(()=>JFAUDIO.busy(true));   // 開機那一批一直停著（hub 落地時會 busy(false)）
      await p.click('#bPlay');await toMapReady(p);
      if(o.pause)await poll(p,()=>{const s=JFAUDIO.stats();return s&&s.bars>=1;},null,8000);   // 引擎在跑（排了第一小節）才跳：換歌走「下一拍」那條路
      const pre=await p.evaluate(()=>({jf:!!JFAUDIO.stats(),at:JI.at}));
      if(o.hold)await p.evaluate(()=>{__p39.hold=true;});
      const c0=PRE_CPU();const hopped=await hop(p,to);
      const L=await poll(p,()=>__p39.sx.length?__p39.sx[0]:null,null,15000);const cpu=PRE_BUSY(c0,PRE_CPU());
      const held=o.hold?await p.evaluate(()=>__p39flush()):0;const pr=await p.evaluate(()=>__p39.pr.slice());
      return {p,pre,hopped:!!hopped,L,pr,cpu,held};}
    const R39={},errs=[];
    for(const to of ['fling','wind','door','cookie']){const r=await land39('loop',to);R39[to]=r;errs.push(...r.p._errs);await r.p.context().close();}
    {const r=await land39('fling','door',{pause:true});R39.pend=r;errs.push(...r.p._errs);await r.p.context().close();}
    {const r=await land39('loop','wind',{hold:true});R39.hold=r;errs.push(...r.p._errs);await r.p.context().close();}
    const A=['fling','wind','door','cookie'].map(k=>{const r=R39[k],q=r.pr.find(x=>x.n==='stick');return {to:k,cold:!r.pre.jf,from:r.pre.at,uj:q?q.uj:null,pass:!r.pre.jf&&r.pre.at==='loop'&&r.hopped&&!!q&&q.uj>=3};});
    ok(A.every(x=>x.pass),'39a the moment a hop to a fling-type island is asked for (its engine just started by that hop), the landing\'s not-yet-rendered sounds (thud, suck, marimba) are already in the urgent list',JSON.stringify(A));
    const B=['fling','wind','door','cookie','pend'].map(k=>{const r=R39[k],L=r.L,q=r.pr.find(x=>x.n==='stick'),hopS=L&&q&&L.c0!==null&&q.c0!==null?+(L.c0-q.c0).toFixed(3):null;
      return {to:k,dem:L&&L.dem,uj:L&&L.uj,theme:L&&L.theme,hopS,cpu:r.cpu,pass:!!L&&!!q&&(L.dem===0||r.cpu.busy&&L.uj>0||hopS>1.25)};});   // 急件清單清空了還得當場算＝猜錯（不管 CPU）；CPU 滿了、急件還沒算完才放行；落地比要求晚 1.25 秒以上（猜的範圍外）也放行
    ok(B.every(x=>x.pass)&&R39.pend.pr.some(x=>x.n==='stick'),'39b landing renders no sound on demand: the stick\'s sounds were rendered in urgent slices during the hop (cold engine × 4 songs, and a running engine switching songs with pre-rendering paused; CPU full → recorded only)',JSON.stringify(B));
    // 每個音離設計的時間晚幾 ms：設計＝sfx 一進來的音訊時鐘 c0＋5 ms（E.sfx 的 t）＋0／4／10 ms。晚了＝叫 start 時已經過了那個時間（playNow 的 max(at, 現在)）。
    //   容許 3 ms：這個 Chromium 的音訊時鐘一步 2.9 ms（128 個取樣），偶爾一次跳 5.8～11.6 ms（12/21 量的），不是當場算造成的
    const H=R39.hold,HL=H.L,ck=L=>L&&L.st.length===3&&L.c0!==null?L.st:null,lateMs=(L,s)=>s.map((x,i)=>Math.round((x.w-(L.c0+0.005+[0,0.004,0.01][i]))*1e5)/100);
    const C=['fling','wind','door','cookie','pend','hold'].map(k=>{const L=R39[k].L,s=ck(L),lt=s&&lateMs(L,s);return {to:k,n:s&&s.map(x=>x.n),lateMs:lt,cpu:R39[k].cpu,
      pass:!!s&&(lt.every(v=>Math.abs(v)<=3)||k==='hold'||R39[k].cpu.busy)};});   // d（以前那條路）只記錄
    const hs=ck(HL),ws=ck(R39.wind.L);
    const same=!!hs&&!!ws&&hs[0].ck===ws[0].ck&&hs[1].ck===ws[1].ck&&hs[0].n===ws[0].n&&hs[1].n===ws[1].n&&(hs[2].n!==ws[2].n||hs[2].ck===ws[2].ck);
    ok(C.every(x=>x.pass)&&same,'39c the landing sounds as designed: three notes at t, t+4 ms, t+10 ms (each within 3 ms, CPU not full); the thud and suck (and the marimba when it is the same note) are sample-for-sample the ones rendered on demand',JSON.stringify({C,same,marimbaSameNote:!!hs&&!!ws&&hs[2].n===ws[2].n}));
    ok(!!HL&&HL.dem>=2&&!!hs&&H.hopped,'39d worst case (urgent work never gets a turn): the landing falls back to rendering on demand as before (the measure sees it: demand +2 or more) and still plays all three notes',JSON.stringify({dem:HL&&HL.dem,starts:hs&&hs.length,lateMs:hs&&lateMs(HL,hs),held:H.held,pr:H.pr}));   // held：扣住的訊息（沒有 prep 的版本可能一個都沒有：音樂第一格都走 tick 裡的保險，PQ 沒剩下）
    ok(errs.length===0,'39e no errors while hopping to fling-type islands',JSON.stringify(errs));
  }

  // 41) 11 種語言（jelly 0.16.0；39 是音樂、40 是存檔備份碼）。預設英文、永遠不看系統語言；語言鈕打開選單（11 個語言名用各自的文字寫）。
  //     a. 字典（不開瀏覽器，直接讀三個 .part 的 const L）：每種語言的 key＝en 的 key（不少、不多）、沒有空字串、頭尾沒空白、{0}{1}… 跟 en 一樣；
  //        跟英文一字不差的只能是白名單（標題 Wobble Isles、★ 數字、OK、逗號冒號）；非中日韓語言的字典裡沒有中日韓字、韓文沒有漢字假名、日文沒有韓文、
  //        简中沒有繁體字、繁中沒有简体字、日文沒有简体字（抽樣字表）；中日韓字典裡的拉丁字母只有 Ctrl／C／Mac（「按 Ctrl+C（Mac 按 ⌘C）」）。
  //        頁面上 JI.i18n.dict／JF.L10N／GL.L10N＝讀到的字典；三份畫布字型表一樣；語言清單＝這 11 個
  //        遊戲名（0.18.1 改名 Wobble Isles）：三本字典每種語言都沒有舊名字（Jelly Fling／ゼリーフリング／젤리 플링）；備份碼的兩句話用的名字＝那種語言的標題；做好的網頁 <title>＝英文標題
  //     b. 畫面上的字種（跟 c 同一批頁面收集）：DOM 文字＋屬性（aria-label、title、placeholder）＋畫布上畫過的每一段字（fillText／strokeText）＋document.title：
  //        非中日韓語言沒有任何中日韓字；中日韓語言沒有「兩個以上的英文字連在一起」（＝一句英文；Ctrl+C 這種不算）；韓文沒有漢字假名、日文沒有韓文。
  //        語言選單裡的 11 個語言名有自己的 lang（「日本語」是日文），不算在畫面語言裡
  //     c. 版面：11 種語言 × 280×653、412×915、844×390 × ★0／★180：標題（一行：日文的舊名ゼリーフリング在 280 寬曾斷成兩行）、地圖頂端列（≥44、在畫面內、不疊、星星路按鈕的字沒被切）、
  //        島的卡片、地圖（MAPSCAN：名牌不出畫面不疊、每座島看得到）、語言選單、星星路面板、島裡的頂端列（房間名、狀態字不被切）＋畫布上的房間名／目標／提示字放得進房間、
  //        過關面板、設定面板每一步（main／copy＋「沒辦法自動複製」／paste＋錯誤／ask（★180 有「進度比較少」的提醒）／done）：字沒被切、在畫面內（捲得到）、按鈕 ≥44、不疊
  //     d. 真的觸控（hasTouch）：點地球鈕 → 選單 → 點 Deutsch → 換好、存起來（jfgame.lang='de'）→ 重新整理還是德文；標題畫面點語言鈕 → 選日本語 → 標題是日文、按開始進地圖還是日文
  //     e. ?lang= 每一種都認得（html lang、標題、開始鈕、document.title）、大小寫／底線不計較；認不得 → 英文；舊存檔 'en'／'zh-Hant' 照樣有效、存檔亂寫 → 英文；
  //        瀏覽器語言是日文（locale ja-JP、navigator.languages）也是英文；?lang= 不會改掉存檔
  //     f. 選單開著：不能跳島（點島、JI.hopTo）、拖／滾輪不捲地圖、星星路和設定打不開；Tab 走不出選單；方向鍵在選項間走；Esc 關、焦點回地球鈕；點外面關、語言不變；
  //        跳島途中按地球鈕沒反應；島裡沒有地球鈕；選單開著被直接送進島（測試掛鉤）→ 選單收起來
  //     g. 頂端列跟語言無關：11 種語言 × ★180 × 280～430 寬（每 2 px）：按鈕 ≥44、在畫面內、不疊、星星路按鈕的字沒被切；齒輪放哪一排 11 種語言每一格都一樣
  //        （0.14.0 的「280 寬中文 ★10 以上音效鈕超出右邊」也在這裡：280 寬每種語言音效鈕都在畫面內）
  //     h. 島上頂端列的字（房間名、還能彈／圈幾次）用大數字量：不比英文寬超過 15%，或放得進 280 寬的空間
  {
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const J1=JSON.stringify;
    const LANGS=['en','zh-Hant','zh-Hans','ja','ko','de','fr','es','it','pt-BR','ru'],CJKL=['zh-Hant','zh-Hans','ja','ko'];
    // 中日韓字（漢字、假名、韓文、全形符號）；韓文、假名、漢字分開看
    const CJK=/[\u1100-\u11ff\u2e80-\u2fdf\u3000-\u30ff\u3130-\u318f\u31f0-\u31ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/,
      HANGUL=/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/,KANA=/[\u3040-\u30ff\u31f0-\u31ff]/,HAN=/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
    // 繁／简抽樣字表：同一個字的兩種寫法（一對一對，只收「另一邊不會用到」的字；只、里、几、游、制、种 這種兩邊都會用的不收）。
    //   日文（新字體）不會用的简体字另外一張：来、会、画、点、学、区、写、声、条、虫、断 日文也這樣寫，不收
    const PAIRS='們们 這这 島岛 間间 開开 進进 過过 個个 來来 還还 從从 關关 時时 會会 對对 說说 彈弹 凍冻 圖图 鑰钥 風风 門门 樂乐 聲声 碼码 備备 請请 讓让 顆颗 張张 選选 擇择 離离 畫画 點点 兩两 條条 環环 戲戏 錄录 設设 記记 醬酱 蟲虫 鏡镜 層层 變变 讀读 複复 貼贴 壞坏 斷断 發发 現现 寫写 試试 學学 問问 題题 處处 實实 際际 區区 應应 該该 經经 轉转 頭头 車车 圈圈'.split(' ').filter(p=>p[0]!==p[1]);
    const TRADONLY=PAIRS.map(p=>p[0]),SIMPONLY=PAIRS.map(p=>p[1]),JA_NO=[...'们这岛间开进过个还从关时对说弹冻图钥风门乐码备请让颗张选择离两环戏录设记酱镜层变读复贴坏发现试问题处实际应该经转头车'];
      const PROPER={pvTxt:['App','Android','Google','GitHub','IP','DemjaStudio','demjaholding','gmail','com'],bkWhyApp:['App']};   // 0.20.0 隱私那一頁：中日韓文裡只准這幾個專有名詞
    const SAME_OK={title:l=>!CJKL.includes(l),stars:()=>true,lockPill:()=>true,need:()=>true,sep:()=>true,colon:()=>true,close:()=>true};
    const grab=f=>{const s=fs.readFileSync(path.join(__dirname,'..',f),'utf8');const i=s.indexOf('const L={');let d=0,j=i+8;
      for(;j<s.length;j++){const c=s[j];if(c==='{')d++;else if(c==='}'){d--;if(d===0)break;}else if(c==="'"||c==='"'||c==='`'){const q=c;j++;while(s[j]!==q){if(s[j]==='\\')j++;j++;}}}
      return new Function('return ('+s.slice(i+8,j+1)+')')();};
    const D41={hub:grab('hub.js.part'),fling:grab('fling.js.part'),loop:grab('loop.js.part')};
    // 0.28.1（負責人 12/26 換聯絡信箱）：遊戲裡 11 種語言和 privacy.html 兩種語言寫的是同一個信箱，每種語言剛好一個、放在最後；網頁的 mailto 和看到的字一樣
    {const ML=/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,pg=fs.readFileSync(path.join(__dirname,'..','privacy.html'),'utf8'),pm=pg.match(ML)||[],per=Object.fromEntries(Object.entries(D41.hub).map(([l,o])=>[l,o.pvTxt.match(ML)||[]]));
      ok(Object.keys(per).length===11&&pm.length===4&&new Set(pm).size===1&&(pg.match(/<a href="mailto:([^"]+)">\1<\/a>/g)||[]).length===2&&Object.entries(per).every(([l,m])=>m.length===1&&m[0]===pm[0]&&D41.hub[l].pvTxt.endsWith(m[0])),
        '41 the privacy contact is the same address in all 11 languages and on the policy page (English and Chinese, link and text)',J1({page:pm,per}));}
    const PAR=s=>[...s.matchAll(/\{(\d)\}/g)].map(m=>m[1]).sort().join('');

    await safe('41a dictionaries',async()=>{
      const bad=[],cnt={};
      for(const [mod,L] of Object.entries(D41)){
        const langs=Object.keys(L);if(J1(langs)!==J1(LANGS))bad.push(mod+' languages '+langs.join());
        const en=Object.keys(L.en);cnt[mod]=en.length;
        for(const l of LANGS){const d=L[l]||{},ks=Object.keys(d);
          const miss=en.filter(k=>!(k in d)),extra=ks.filter(k=>!en.includes(k));if(miss.length)bad.push(`${mod} ${l} missing ${miss.join()}`);if(extra.length)bad.push(`${mod} ${l} extra ${extra.join()}`);
          for(const k of ks){const v=d[k];if(typeof v!=='string'||!v.trim()){bad.push(`${mod} ${l} ${k} empty`);continue;}
            if(v!==v.trim()&&k!=='sep'&&k!=='colon')bad.push(`${mod} ${l} ${k} spaces at the ends`);   // sep／colon 是分隔符號，本來就帶空白
            if(k in L.en&&PAR(v)!==PAR(L.en[k]))bad.push(`${mod} ${l} ${k} params ${PAR(v)}≠${PAR(L.en[k])}`);
            if(l!=='en'&&v===L.en[k]&&!(SAME_OK[k]&&SAME_OK[k](l)))bad.push(`${mod} ${l} ${k} same as English: ${v}`);
            if(!CJKL.includes(l)&&CJK.test(v))bad.push(`${mod} ${l} ${k} has CJK: ${v}`);
            if(l==='ko'&&(HAN.test(v)||KANA.test(v)))bad.push(`${mod} ko ${k} has Han/Kana`);
            if(l==='ja'&&HANGUL.test(v))bad.push(`${mod} ja ${k} has Hangul`);
            if(/^zh/.test(l)&&(HANGUL.test(v)||KANA.test(v)))bad.push(`${mod} ${l} ${k} has Hangul/Kana`);
            if(l==='zh-Hans'&&TRADONLY.some(c=>v.includes(c)))bad.push(`${mod} zh-Hans ${k} traditional: ${TRADONLY.filter(c=>v.includes(c)).join('')}`);
            if(l==='zh-Hant'&&SIMPONLY.some(c=>v.includes(c)))bad.push(`${mod} zh-Hant ${k} simplified: ${SIMPONLY.filter(c=>v.includes(c)).join('')}`);
            if(l==='ja'&&JA_NO.some(c=>v.includes(c)))bad.push(`${mod} ja ${k} simplified: ${JA_NO.filter(c=>v.includes(c)).join('')}`);
            if(CJKL.includes(l)){const lat=(v.match(/[A-Za-z]+/g)||[]).filter(w=>!['Ctrl','C','Mac',...(PROPER[k]||[])].includes(w));if(lat.length)bad.push(`${mod} ${l} ${k} latin: ${lat.join(' ')}`);}}}}
      // 遊戲名：沒有舊名字、備份碼的話裡的名字＝標題、網頁 <title>＝英文標題
      for(const [mod,L] of Object.entries(D41))for(const l of LANGS)for(const [k,v] of Object.entries(L[l]||{}))if(/jelly\s*-?fling|ゼリーフリング|젤리\s*플링/i.test(v))bad.push(`${mod} ${l} ${k} old name: ${v}`);
      for(const l of LANGS)for(const k of ['bkBad','bkNew'])if(!D41.hub[l][k].includes(D41.hub[l].title))bad.push(`hub ${l} ${k} does not say the title ${D41.hub[l].title}`);
      const HT=(fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<title>([^<]*)<\/title>/)||[])[1];if(HT!==D41.hub.en.title||HT!=='Wobble Isles')bad.push('page title '+HT);
      // 頁面上用的就是這三本字典；三份畫布字型表一樣；語言清單＝11 種
      const p=await open(b,{width:412,height:915},'');
      const pg=await p.evaluate(()=>({langs:JI.i18n.langs,names:JI.i18n.names,short:JI.i18n.short,hub:JSON.stringify(JI.i18n.dict),fling:JSON.stringify(JF.L10N),loop:JSON.stringify(GL.L10N),
        f:[JSON.stringify(JI.i18n.fonts),JSON.stringify(JF.fonts),JSON.stringify(GL.fonts)],lang:document.documentElement.lang}));
      const same=pg.hub===J1(D41.hub)&&pg.fling===J1(D41.fling)&&pg.loop===J1(D41.loop),fonts=pg.f[0]===pg.f[1]&&pg.f[1]===pg.f[2];
      const names=LANGS.every(l=>pg.names[l]&&pg.short[l]&&pg.short[l].length<=2);
      ok(!bad.length&&same&&fonts&&names&&J1(pg.langs)===J1(LANGS)&&pg.lang==='en'&&p._errs.length===0,
        `41a every language has every key of English (hub ${cnt.hub}, fling ${cnt.fling}, loop ${cnt.loop}), no extra or empty ones, the same {0}{1} params; no CJK outside zh/ja/ko, no Hangul in ja/zh, no Han/Kana in ko, no traditional characters in zh-Hans and no simplified ones in zh-Hant/ja; only the allowed strings equal English; the page uses exactly these dictionaries`,
        J1({bad:bad.slice(0,12),n:bad.length,same,fonts,names,langs:pg.langs,errs:p._errs.slice(0,2)}));
    });

    // ---- b／c：同一批頁面 ----
    // ★180 的紀錄（全部三星、全部島開、站在手牽手島、戴金冠）
    const SF41=(()=>{const FR=v=>({tries:2,wins:1,best:v,fewest:2,replays:0,pops:0}),LR=v=>({tries:1,wins:1,best:v,fewest:1,replays:0,loops:3,empty:0,snip:0,spike:0,big:0});
      const S={},leg={v:3,plays:7,sec:321.5,rooms:{},input:{screen:12,jelly:3,key:1},visits:{fling:4}};
      for(const id of ['fling','wind','door','cookie'])SETS[id].forEach(k=>{leg.rooms[k]=FR(3);});S['jfgame.fling']=J1(leg);
      for(const id of ['pipe','film']){const r={};SETS[id].forEach(k=>{r[k]=FR(3);});S['jfgame.'+id]=J1({v:3,plays:2,sec:60,rooms:r,input:{screen:4,jelly:0,key:0},visits:{[id]:2}});}
      for(const id of ['loop','drift','mirror','buddy'])S['jfgame.'+id]=J1({v:1,plays:3,sec:90.25,rooms:[0,1,2,3,4,5].map(()=>LR(3)),input:{touch:5,mouse:2,pen:0}});
      const all={};for(const id of ['wind','door','cookie','drift','pipe','mirror','film','buddy'])all[id]=1;const got={};for(const k of ['bow','leaf','party','flower','prop','crown','gold','rainbow'])got[k]=1;
      const cl={};for(const id of ISLES)cl[id]=1;
      S['jfgame.hub']=J1({v:1,at:'buddy',opened:3,pick:['fling'],hops:5,cleared:cl,mapN:10,unlocked:all,seen:{...got},got,hat:'gold',fin:1});return S;})();
    // 畫布上畫過的字（fillText／strokeText 包一層記下來；不碰 localStorage）
    const CAP=`(()=>{const S=window.__ct=new Set();for(const P of [CanvasRenderingContext2D.prototype,typeof OffscreenCanvasRenderingContext2D!=='undefined'?OffscreenCanvasRenderingContext2D.prototype:null])if(P)for(const f of ['fillText','strokeText']){const o=P[f];P[f]=function(t,...a){try{S.add(String(t));}catch(e){}return o.call(this,t,...a);};}})()`;
    const NOCLIP41=`(()=>{const c={writeText:()=>Promise.reject(new Error('denied'))};try{Object.defineProperty(Navigator.prototype,'clipboard',{configurable:true,get:()=>c});}catch(e){}document.execCommand=()=>false;})()`;
    // 頁面上的字：body 裡的文字節點（不含 script／style、不含 lang 跟頁面不一樣的那一段＝選單裡的語言名）＋屬性＋畫布上畫過的＋document.title
    const TXT=()=>{const L=document.documentElement.lang,o=[];const own=e=>{const x=e&&e.closest('[lang]');return !x||x.getAttribute('lang')===L;};
      const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);for(let n;(n=w.nextNode());){const pe=n.parentElement;if(!pe||pe.closest('script,style')||!own(pe))continue;if(n.nodeValue.trim())o.push(n.nodeValue);}
      for(const e of document.body.querySelectorAll('[aria-label],[title],[placeholder],[alt]'))if(own(e))for(const a of ['aria-label','title','placeholder','alt']){const v=e.getAttribute(a);if(v)o.push(v);}
      o.push(document.title);for(const t of window.__ct||[])o.push(t);return o;};
    // 一個容器裡的字：被切（元素的內容比自己寬）、跑出畫面或被會裁切的祖先切到（先捲到看得到）、按鈕 <44、互相重疊
    //   skip：不量「被切／重疊」的那一塊（280 寬卡片的 6 格房間：格子本來就比卡片寬 8 px、相鄰兩格疊 1.7 px——0.15.0 一模一樣、裡面只有數字和星星，跟語言無關，另外回報）
    const BOXCHK=([sel,skip])=>{const box=document.querySelector(sel);if(!box)return {bad:['no '+sel]};const W=innerWidth,H=innerHeight,bad=[],sk=e=>!!skip&&!!e.closest(skip);
      const vis=e=>{if(!e.getClientRects().length)return false;const cs=getComputedStyle(e);return cs.visibility!=='hidden'&&cs.display!=='none'&&+cs.opacity>0;};
      const nm=e=>(e.id||e.tagName+(e.dataset&&(e.dataset.lang||e.dataset.look)?'['+(e.dataset.lang||e.dataset.look)+']':''));
      const els=[box,...box.querySelectorAll('*')].filter(e=>!e.closest('svg')&&vis(e));
      for(const e of els){const cs=getComputedStyle(e);if(e.tagName==='CANVAS')continue;
        if(cs.display!=='inline'&&e.tagName!=='TEXTAREA'&&e.clientWidth>0&&e.scrollWidth>e.clientWidth+1&&!sk(e))bad.push('clipped '+nm(e)+' '+e.scrollWidth+'>'+e.clientWidth);
        if(e.tagName==='BUTTON'){const r=e.getBoundingClientRect();if(r.width<43.5||r.height<43.5)bad.push('small '+nm(e)+' '+Math.round(r.width)+'x'+Math.round(r.height));}}
      const w=document.createTreeWalker(box,NodeFilter.SHOW_TEXT);
      for(let n;(n=w.nextNode());){if(!n.nodeValue.trim())continue;const pe=n.parentElement;if(!pe||pe.closest('svg')||!vis(pe))continue;
        pe.scrollIntoView({block:'nearest',inline:'nearest'});const rg=document.createRange();rg.selectNodeContents(n);
        const clips=[];for(let a=pe;a&&a!==document.documentElement;a=a.parentElement){const cs=getComputedStyle(a);if(cs.overflowX!=='visible'||cs.overflowY!=='visible')clips.push(a.getBoundingClientRect());}
        for(const q of rg.getClientRects()){if(q.width<0.5)continue;
          if(q.left<-0.5||q.right>W+0.5||q.top<-1.5||q.bottom>H+1.5)bad.push('off screen '+nm(pe)+': '+n.nodeValue.slice(0,24));
          else if(clips.some(c=>q.left<c.left-0.5||q.right>c.right+0.5||q.top<c.top-2||q.bottom>c.bottom+2))bad.push('cut '+nm(pe)+': '+n.nodeValue.slice(0,24));}}
      const R=els.filter(e=>/^(BUTTON|H1|H2|H3|P|TEXTAREA)$/.test(e.tagName)).map(e=>[e,e.getBoundingClientRect()]);
      for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const [a,A]=R[i],[c,C]=R[j];if(a.contains(c)||c.contains(a)||sk(a)&&sk(c))continue;
        if(A.left<C.right-1&&C.left<A.right-1&&A.top<C.bottom-1&&C.top<A.bottom-1)bad.push('overlap '+nm(a)+'/'+nm(c));}
      for(const e of [box,...box.querySelectorAll('*')])if(e.scrollTop)e.scrollTop=0;
      return {bad:[...new Set(bad)].slice(0,8)};};
    // 頂端列：看得到的按鈕 ≥44、在畫面內、兩兩不疊；星星路按鈕的字沒被切；島裡：房間名、狀態字沒被切（不出現 …）
    const HUD41=()=>{const W=innerWidth,bad=[],bs=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent),R=bs.map(e=>[e.id,e.getBoundingClientRect()]);
      for(const [id,r] of R){if(r.width<43.5||r.height<43.5)bad.push('small '+id);if(r.left<-0.5||r.right>W+0.5||r.top<-0.5)bad.push('out '+id+' '+Math.round(r.right));}
      for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const A=R[i][1],C=R[j][1];if(A.left<C.right-1&&C.left<A.right-1&&A.top<C.bottom-1&&C.top<A.bottom-1)bad.push('overlap '+R[i][0]+'/'+R[j][0]);}
      const rb=document.getElementById('bRoad');if(rb.offsetParent&&rb.scrollWidth>rb.clientWidth+1)bad.push('road clipped');
      if(document.body.classList.contains('isle')){for(const id of ['hRoom','hStatus']){const e=document.getElementById(id);if(e.scrollWidth>e.clientWidth+1)bad.push(id+' cut: '+e.textContent);}
        const info=document.getElementById('hInfo').getBoundingClientRect();for(const [id,r] of R)if(info.left<r.right-1&&r.left<info.right-1)bad.push('info under '+id);
        const st=document.getElementById('hStars').getBoundingClientRect();const tw=e=>{const r=document.createRange();r.selectNodeContents(document.getElementById(e));return r.getBoundingClientRect();},hit=r=>r.left<st.right-1&&st.left<r.right-1&&r.top<st.bottom-1&&st.top+2<r.bottom-1;if(hit(tw('hRoom'))||hit(tw('hStatus')))bad.push('info under stars');for(const [id,r] of R)if(hit(r))bad.push('stars under '+id);}
      return {bad,ids:bs.map(e=>e.id).join(),hud2:JI.layout.hud2};};
    // 畫布上的字放得進房間：房間名／目標（房間寬扣兩邊 8 單位）、說明字（自己的寬度上限）、飄起來的字
    const FITCHK=g=>{const E=g==='GL'?GL:JF,F=E.fit,fw=(360-16)*E.layout.SC+0.5,bad=[];
      for(const k of ['name','goal','max'])if(F[k]>fw)bad.push(k+' '+Math.round(F[k])+'>'+Math.round(fw));if(F.hintMax&&F.hint>F.hintMax+0.5)bad.push('hint '+Math.round(F.hint)+'>'+Math.round(F.hintMax));return {bad,F};};
    const R41={};   // 'lang|vp|stars' → 結果
    const code0=await (async()=>{const p=await open(b,{width:412,height:915},'');const c=await p.evaluate(()=>JI.backup.make());await p.context().close();return c.ok?c.code:null;})();
    const VPS=[['w280',280,653],['pixel7',412,915],['land',844,390]];
    const combo=async(lang,[vn,w,h],star)=>{const key=`${lang}|${vn}|${star?180:0}`,R={key,bad:{},txt:[]};const B=(k,v)=>{if(v&&v.bad&&v.bad.length)R.bad[k]=v.bad;};
      const p=await open(b,{width:w,height:h},'?lang='+lang,{seed:star?{...SF41}:{'jfgame.hub':JSON.stringify({v:1,at:'fling',opened:0,pick:[],hops:0,cleared:{},mapN:10,g:1,unlocked:{loop:1}})},init:CAP+';'+NOCLIP41});
      const T=async()=>{R.txt.push(...await p.evaluate(TXT));};
      B('title',await p.evaluate(BOXCHK,['#ovStart']));
      B('title1',await p.evaluate(()=>{const e=document.getElementById('tTitle'),r=document.createRange();r.selectNodeContents(e);const n=new Set([...r.getClientRects()].map(q=>Math.round(q.top))).size;return {bad:n>1?['title on '+n+' lines']:[]};}));await T();
      await p.click('#bPlay');await toMapReady(p);await frames(p,3);
      const hd=await p.evaluate(HUD41);B('hud',hd);R.hud2=hd.hud2;B('card',await p.evaluate(BOXCHK,['#card',vn==='w280'?'#cRooms':null]));B('map',await p.evaluate(MAPSCAN));await T();
      // 語言選單
      await p.click('#bLang');await poll(p,()=>JI.i18n.open);
      const mn=await p.evaluate(BOXCHK,['#lgm .box']);const opts=await p.evaluate(()=>[...document.querySelectorAll('#lgList button')].map(e=>e.dataset.lang+(e.getAttribute('aria-pressed')==='true'?'*':'')).join());
      if(opts!==['en','zh-Hant','zh-Hans','ja','ko','de','fr','es','it','pt-BR','ru'].map(l=>l+(l===lang?'*':'')).join())mn.bad.push('options '+opts);B('menu',mn);await T();
      await p.keyboard.press('Escape');await poll(p,()=>!JI.i18n.open);
      // 星星路
      await p.click('#bRoad');await poll(p,()=>JI.road);B('road',await p.evaluate(BOXCHK,['#road .box']));await T();await p.click('#rClose');await poll(p,()=>!JI.road);
      // 島裡：彈系第 1 間（頂端列、橫幅、目標、說明字）→ 打完 → 過關面板；圈圈系第 1 間（頂端列、房間名、說明字）
      await p.evaluate(()=>JF.go(0,'fling'));await poll(p,()=>JI.cur==='fling'&&JF.key==='r1'&&JF.state.mode==='stuck');await frames(p,3);
      B('isleHud fling',await p.evaluate(HUD41));B('canvas fling',await p.evaluate(FITCHK,'JF'));await T();
      if(!await route(p,'r1'))R.bad.sheet=['route r1 did not win'];else{await frames(p,2);B('sheet',await p.evaluate(BOXCHK,['#sheet']));await T();}
      await p.click('#bMap');await toMapReady(p);
      await p.evaluate(()=>GL.go(0,'loop'));await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');await p.evaluate(()=>GL.freeze(true));await frames(p,3);
      B('isleHud loop',await p.evaluate(HUD41));B('canvas loop',await p.evaluate(FITCHK,'GL'));await T();
      for(const [w,g] of [['pop','JF'],['stars','JF'],['out','JF'],['out','GL']]){   // 0.21.0 失敗面板四種說法（真的失敗的流程在第 45 節；這裡直接叫同一個面板量版面）
        await p.evaluate(([w,g])=>{const D=(g==='JF'?JF:GL).L10N[document.documentElement.lang],t=(k,n)=>D[k].replace('{0}',n);JI.fail(...(w==='pop'?[t('pop'),t('popSub')]:w==='stars'?[t('miss',3),t('missSub')]:g==='JF'?[t('out'),t('goalMax',13)]:[t('out'),t('max',12)]));},[w,g]);
        await poll(p,()=>!document.getElementById('fAgain').disabled);await frames(p,2);B('fail '+w+' '+g,await p.evaluate(BOXCHK,['#fail']));await T();await p.evaluate(()=>JI.failHide());}
      await p.click('#bSnd');await poll(p,()=>JI.snd.open);B('sound',await p.evaluate(BOXCHK,['#snd .box']));await T();await p.click('#vAll');await frames(p,2);B('sound muted',await p.evaluate(BOXCHK,['#snd .box']));await T();await p.click('#vAll');await p.click('#vClose');   // 0.22.0 聲音面板：開著、全部靜音
      await p.click('#bMap');await toMapReady(p);await frames(p,2);
      // 設定面板每一步
      const S=[];const pan=async k=>{const r=await p.evaluate(BOXCHK,['#set .box']);S.push(k);if(r.bad.length)R.bad['set '+k]=r.bad;await T();};
      await p.click('#bSet');await poll(p,()=>JI.backup.open&&JI.backup.step==='main');await pan('main');
      await p.click('#kPriv');await poll(p,()=>JI.backup.step==='priv');await pan('priv');await p.click('#kBack');await poll(p,()=>JI.backup.step==='main');
      await p.click('#kCopy');await poll(p,()=>JI.backup.step==='copy'&&!!JI.backup.msg,null,10000);await pan('copy:'+await p.evaluate(()=>JI.backup.msg));
      await p.click('#kRestore');await poll(p,()=>JI.backup.step==='paste');await p.fill('#kCode','JF1-AAAAAAA-xyz');await p.click('#kCheck');
      await poll(p,()=>JI.backup.step==='paste'&&!!document.getElementById('kMsg').textContent,null,10000);await pan('paste:'+await p.evaluate(()=>JI.backup.msg));
      await p.fill('#kCode',code0);await p.click('#kCheck');await poll(p,()=>JI.backup.step==='ask',null,10000);
      await pan('ask'+(await p.evaluate(()=>!document.getElementById('kLess').classList.contains('hide')&&getComputedStyle(document.getElementById('kLess')).display!=='none')?'+less':''));
      await p.click('#kYes');await poll(p,()=>JI.backup.step==='done',null,10000);await pan('done');
      R.steps=S.join(' ');R.errs=p._errs.slice(0,2);await p.context().close();R41[key]=R;return R;};
    const pool=async(jobs,n)=>{let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<jobs.length){const j=jobs[i++];await j().catch(e=>{console.log('INFO 41 job threw',String(e&&e.message||e).slice(0,200));});}}));};
    await safe('41c layout',async()=>{
      const jobs=[];for(const lang of LANGS)for(const vp of VPS)for(const star of [0,1])jobs.push(()=>combo(lang,vp,star));
      await pool(jobs,4);
      for(const lang of LANGS)for(const vp of VPS){const r0=R41[`${lang}|${vp[0]}|0`],r1=R41[`${lang}|${vp[0]}|180`];
        const okk=r=>!!r&&!Object.keys(r.bad).length&&!r.errs.length&&/^main priv copy:bkManual paste:bk\w+ ask(\+less)? done$/.test(r.steps);
        ok(okk(r0)&&okk(r1)&&/\+less/.test(r1.steps),   // 兩份都打過第 1 間才進設定：碼（全新的）比較少 → 確認畫面有黃色提醒（最長的那一步）
          `41c ${lang} ${vp[1]}x${vp[2]} ★0/★180: title (one line), map top bar, island card, map pills, language menu, Star Road, the island top bar and the room's canvas text (fling and loop), the clear sheet, the fail panel (4 reasons), the sound panel (on and muted) and all 6 settings steps fit: nothing cut, off screen, overlapping or under 44 px`,
          J1({'★0':r0&&{bad:r0.bad,steps:r0.steps,errs:r0.errs},'★180':r1&&{bad:r1.bad,steps:r1.steps,errs:r1.errs}}).slice(0,900));}
    });
    await safe('41b scripts on screen',async()=>{
      const LAT2=/[A-Za-z]{2,}[ '’-]+[A-Za-z]{2,}/;   // 兩個以上的英文字連在一起＝一句英文
      for(const lang of LANGS){const all=[...new Set(LANGS.length&&Object.values(R41).filter(r=>r.key.startsWith(lang+'|')).flatMap(r=>r.txt))],bad=[];
        for(const t of all){if(!CJKL.includes(lang)){if(CJK.test(t))bad.push(t);}
          else{if(LAT2.test(t.replace(/Ctrl\+C|⌘C|Mac/g,'')))bad.push(t);if(lang==='ko'&&(HAN.test(t)||KANA.test(t)))bad.push(t);if(lang==='ja'&&HANGUL.test(t))bad.push(t);if(/^zh/.test(lang)&&(HANGUL.test(t)||KANA.test(t)))bad.push(t);}}
        const n=Object.values(R41).filter(r=>r.key.startsWith(lang+'|')).length;
        ok(n===6&&all.length>=40&&!bad.length,`41b ${lang}: ${CJKL.includes(lang)?'no English sentence (two or more English words in a row; "Ctrl+C / Mac" allowed), no other CJK script':'no CJK character'} anywhere on screen — DOM text, aria-label/title/placeholder, document.title and every string drawn on a canvas (${all.length} strings from 6 runs)`,
          J1({runs:n,strings:all.length,bad:bad.slice(0,6)}));}
    });

    await safe('41h island top-bar words are not longer than English',async()=>{
      // 島上頂端列的字（房間名、狀態字）用大數字（12 次、🍬 18/20）量：每種語言不比英文長超過 15%，或放得進 280 寬的空間（英文自己在 280 寬、大數字時也會出現 …，那是 0.15.0 就有的）
      const p=await open(b,{width:280,height:653},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);await p.evaluate(()=>GL.go(0,'loop'));await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');await frames(p,2);
      const r=await p.evaluate(LANGS=>{const st=document.getElementById('hStatus'),rm=document.getElementById('hRoom'),c=document.createElement('canvas').getContext('2d'),F=JF.L10N,G=GL.L10N;
        const font=e=>{const s=getComputedStyle(e);return `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;},o={avail:st.clientWidth,availR:rm.clientWidth,bad:[]};const W={};
        for(const l of LANGS){document.documentElement.lang=l;const T=(D,k,...a)=>D[l][k].replace(/\{(\d)\}/g,(m,i)=>a[i]);
          const S={'fling.left':T(F,'left',12),'fling.flings':T(F,'flings',12),'fling.left1':T(F,'left1'),'fling.fling1':T(F,'fling1'),'loop.status':T(G,'status',12,18,20),'loop.status1':T(G,'status1',0,18,20),'loop.left':T(G,'left',12,18,20),'loop.left1':T(G,'left1',0,18,20)};
          c.font=font(st);W[l]={};for(const k in S)W[l][k]=c.measureText(S[k]).width;c.font=font(rm);W[l].room=c.measureText(T(F,'room',6,6)).width;W[l].lroom=c.measureText(T(G,'room',6,6)).width;}
        document.documentElement.lang='en';
        for(const l of LANGS)for(const k in W[l]){const lim=Math.max(/room/.test(k)?o.availR:o.avail,W.en[k]*1.15);if(W[l][k]>lim+0.5)o.bad.push(`${l} ${k} ${Math.round(W[l][k])}>${Math.round(lim)}`);}
        return o;},LANGS);
      ok(!r.bad.length&&r.avail>=100&&p._errs.length===0,`41h island top bar at 280 wide (status ${r.avail} px, room ${r.availR} px): every language's room name and fling/loop counters (with 12 / 🍬 18/20) are no wider than English +15% or fit the space`,J1({bad:r.bad,errs:p._errs.slice(0,2)}));
    });

    await safe('41d real touch picks a language and it stays',async()=>{
      const ctx=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});const p=await ctx.newPage();p._errs=[];p.on('pageerror',e=>p._errs.push(e.message));
      await p.goto('file://'+path.join(OUT,'blank.html'));await p.evaluate(()=>localStorage.clear());
      await p.goto(HTML);await poll(p,()=>!!window.JI);
      const t0=await p.evaluate(()=>({play:document.getElementById('bPlay').textContent,n:document.getElementById('bLangTN').textContent,lab:document.getElementById('bLangT').getAttribute('aria-label')}));
      await p.tap('#bLangT');const o1=await poll(p,()=>JI.i18n.open&&document.activeElement&&document.activeElement.dataset.lang);
      await p.tap('#lgList button[data-lang="ja"]');await poll(p,()=>!JI.i18n.open&&document.documentElement.lang==='ja');
      const t1=await p.evaluate(()=>({title:document.getElementById('tTitle').textContent,play:document.getElementById('bPlay').textContent,n:document.getElementById('bLangTN').textContent,focus:document.activeElement&&document.activeElement.id}));
      await p.tap('#bPlay');await toMapReady(p);const m1=await p.evaluate(()=>({card:document.getElementById('cName').textContent,c:document.getElementById('bLangC').textContent,lab:document.getElementById('bLang').getAttribute('aria-label')}));
      await p.tap('#bLang');await poll(p,()=>JI.i18n.open);await p.tap('#lgList button[data-lang="de"]');await poll(p,()=>!JI.i18n.open&&document.documentElement.lang==='de');
      const m2=await p.evaluate(()=>({card:document.getElementById('cName').textContent,c:document.getElementById('bLangC').textContent,focus:document.activeElement&&document.activeElement.id,hud2:JI.layout.hud2}));
      const dur=await (async()=>{const q=await ctx.newPage();await q.goto('file://'+path.join(OUT,'blank.html'));const v=await poll(q,()=>localStorage.getItem('jfgame.lang')==='de',null,4000);await q.close();return !!v;})();
      await p.reload();await poll(p,()=>!!window.JI);const r=await p.evaluate(()=>({lang:document.documentElement.lang,play:document.getElementById('bPlay').textContent,n:document.getElementById('bLangTN').textContent,doc:document.title}));
      ok(t0.play==='Play'&&t0.n==='English'&&t0.lab==='Language: English'&&!!o1&&t1.title==='ウォブルアイルズ'&&t1.play==='あそぶ'&&t1.n==='日本語'&&t1.focus==='bLangT'&&m1.card==='ぽんぽん島'&&m1.c==='日'&&m1.lab==='言語：日本語'
        &&m2.card==='Schleuder-Insel'&&m2.c==='DE'&&m2.focus==='bLang'&&dur&&r.lang==='de'&&r.play==='Spielen'&&r.n==='Deutsch'&&r.doc==='Wobble Isles'&&p._errs.length===0,
        '41d real touch: title language button → menu (focus on the current language) → 日本語: the title is Japanese, Play keeps it on the map; globe button → Deutsch: switched, focus back on the globe, saved as jfgame.lang=de and still German after a reload',
        J1({t0,o1,t1,m1,m2,dur,r,errs:p._errs.slice(0,2)}));
      await ctx.close();
    });

    await safe('41e ?lang= and saved languages',async()=>{
      const R=[],H=D41.hub;
      for(const l of LANGS){const p=await open(b,{width:412,height:915},'?lang='+l);
        R.push({l,ok:await p.evaluate(([l,play,title])=>document.documentElement.lang===l&&document.getElementById('bPlay').textContent===play&&document.getElementById('tTitle').textContent===title&&document.title===title&&JI.i18n.lang===l,[l,H[l].play,H[l].title]),errs:p._errs.length});
        await p.context().close();}
      const C=[];const one=async(q,seed,want,init)=>{const p=await open(b,{width:412,height:915},q,{seed,init});const g=await p.evaluate(()=>({l:document.documentElement.lang,s:localStorage.getItem('jfgame.lang')}));
        C.push({q,seed:seed&&seed['jfgame.lang'],want,got:g.l,saved:g.s,ok:g.l===want&&(!seed||g.s===seed['jfgame.lang'])&&p._errs.length===0});await p.context().close();};
      await one('?lang=PT-br',null,'pt-BR');await one('?lang=zh_hans',null,'zh-Hans');await one('?lang=ZH-HANT',null,'zh-Hant');await one('?lang=xx',null,'en');await one('?lang=pt',null,'en');
      await one('',{'jfgame.lang':'zh-Hant'},'zh-Hant');await one('',{'jfgame.lang':'en'},'en');await one('',{'jfgame.lang':'ko'},'ko');await one('',{'jfgame.lang':'klingon'},'en');await one('',{'jfgame.lang':''},'en');
      await one('?lang=fr',{'jfgame.lang':'ja'},'fr');await one('?lang=',{'jfgame.lang':'it'},'it');await one('?lang=xx',{'jfgame.lang':'ru'},'en');
      // 瀏覽器／系統語言是日文：還是英文
      const ctx=await b.newContext({viewport:{width:412,height:915},locale:'ja-JP'});await ctx.addInitScript(()=>{try{Object.defineProperty(Navigator.prototype,'languages',{get:()=>['ja-JP','ja']});Object.defineProperty(Navigator.prototype,'language',{get:()=>'ja-JP'});}catch(e){}});
      const p=await ctx.newPage();await p.goto('file://'+path.join(OUT,'blank.html'));await p.evaluate(()=>localStorage.clear());await p.goto(HTML);await poll(p,()=>!!window.JI);
      const sys=await p.evaluate(()=>({l:document.documentElement.lang,play:document.getElementById('bPlay').textContent,nav:navigator.language}));await ctx.close();
      ok(R.every(r=>r.ok&&!r.errs)&&C.every(c=>c.ok)&&sys.l==='en'&&sys.play==='Play'&&sys.nav==='ja-JP',
        '41e every ?lang= of the 11 works (html lang, title, Play, document.title); case and _ do not matter; unknown → English; saved en / zh-Hant (from 0.15.0) / ko work, a garbage saved value → English; ?lang= wins over the save but does not overwrite it; a Japanese browser still starts in English',
        J1({bad:R.filter(r=>!r.ok||r.errs),C:C.filter(c=>!c.ok),sys}));
    });

    await safe('41f the language menu blocks the map',async()=>{
      const p=await open(b,{width:412,height:915},'',{seed:{...SF41}});await p.click('#bPlay');await toMapReady(p);await frames(p,2);
      const R={};
      // 跳島途中按地球鈕：沒反應
      R.hop=await p.evaluate(()=>{JI.camTo('fling');JI.hopTo('fling');const f=JI.flow;document.getElementById('bLang').click();return {open:JI.i18n.open,flow:f};});await poll(p,()=>JI.flow==='map'&&JI.at==='fling');
      await p.click('#bLang');await poll(p,()=>JI.i18n.open);R.focus=await p.evaluate(()=>document.activeElement&&document.activeElement.dataset.lang);
      const cam0=await p.evaluate(()=>JI.cam.y);
      R.block=await p.evaluate(()=>{JI.hopTo('loop');JI.openRoad();JI.openSet();return {flow:JI.flow,at:JI.at,road:JI.road,set:JI.backup.open,open:JI.i18n.open};});
      // 選單外面（遮罩上）滾輪：地圖不捲；選單開著時點到的是遮罩不是島
      await p.mouse.move(200,880);await p.mouse.wheel(0,600);await frames(p,4);R.cam=await p.evaluate(c0=>Math.abs(JI.cam.y-c0)<0.5&&JI.cam.max>0,cam0);
      R.hit=await p.evaluate(()=>{const q=JI.layout.pos.loop;const e=document.elementFromPoint(q.x,q.y);return !!e&&!!e.closest('#lgm')&&!e.closest('.isl-btn');});
      const tabs=[];for(let i=0;i<16;i++){await p.keyboard.press('Tab');tabs.push(await p.evaluate(()=>{const a=document.activeElement;return !a||a===document.body?'body':a.closest('#lgm')?'lgm':(a.id||a.tagName);}));}
      // 方向鍵：從第一個往右一個、往下一排、End、Home
      await p.focus('#lgList button[data-lang="en"]');const K=[];for(const k of ['ArrowRight','ArrowDown','End','Home','ArrowUp']){await p.keyboard.press(k);K.push(await p.evaluate(()=>document.activeElement.dataset.lang));}
      await p.keyboard.press('Escape');await poll(p,()=>!JI.i18n.open);R.esc=await p.evaluate(()=>({focus:document.activeElement&&document.activeElement.id,inert:['hud','isles','card','ovStart'].some(id=>document.getElementById(id).inert),lang:document.documentElement.lang}));
      // 點外面：關、語言不變
      await p.click('#bLang');await poll(p,()=>JI.i18n.open);await p.mouse.click(6,880);await poll(p,()=>!JI.i18n.open);R.out=await p.evaluate(()=>document.documentElement.lang);
      // 關閉鈕
      await p.click('#bLang');await poll(p,()=>JI.i18n.open);await p.click('#lgClose');await poll(p,()=>!JI.i18n.open);
      // 選單開著被直接送進島 → 收起來；島裡沒有地球鈕、打不開
      await p.click('#bLang');await poll(p,()=>JI.i18n.open);await p.evaluate(()=>JF.go(0,'fling'));await poll(p,()=>JI.cur==='fling');
      R.isle=await p.evaluate(()=>{const o=JI.i18n.open,s=!!document.getElementById('bLang').offsetParent;JI.openLang();return {o,s,o2:JI.i18n.open,inert:document.getElementById('hud').inert};});
      const out=tabs.filter(t=>t!=='lgm'&&t!=='body');
      ok(!R.hop.open&&R.hop.flow==='hop'&&R.focus==='en'&&R.block.flow==='map'&&R.block.at==='fling'&&!R.block.road&&!R.block.set&&R.block.open&&R.cam&&R.hit&&!out.length&&tabs.includes('lgm')
        &&J1(K)===J1(['zh-Hant','ja','ru','en','en'])&&R.esc.focus==='bLang'&&!R.esc.inert&&R.esc.lang==='en'&&R.out==='en'&&!R.isle.o&&!R.isle.s&&!R.isle.o2&&!R.isle.inert&&p._errs.length===0,
        '41f mid-hop the globe does nothing; while the menu is open you cannot hop, scroll the map, or open Star Road / Settings, taps land on the menu, Tab stays in it, arrows move between languages; Esc / outside / close button close it without changing the language and focus returns to the globe; entering an island closes it, and there is no globe inside an island',
        J1({R,tabs,K,errs:p._errs.slice(0,2)}));
    });

    await safe('41g the top bar does not depend on the language',async()=>{
      const R={};
      await pool(LANGS.map(lang=>async()=>{const p=await open(b,{width:430,height:844},'?lang='+lang,{seed:{...SF41}});await p.click('#bPlay');await toMapReady(p);await frames(p,2);
        const row=[],bad=[];for(let w=280;w<=430;w+=2){await p.setViewportSize({width:w,height:844});await poll(p,w=>innerWidth===w,w);await frames(p,2);
          const h=await p.evaluate(HUD41);row.push(h.hud2?1:0);if(h.bad.length)bad.push(w+': '+h.bad.join(';'));if(h.ids!=='bRoad,bSet,bLang,bSnd')bad.push(w+' ids '+h.ids);}
        R[lang]={row:row.join(''),bad:bad.slice(0,4),rN:await p.evaluate(()=>document.getElementById('rN').textContent),errs:p._errs.slice(0,2)};await p.context().close();}),4);
      const en=R.en&&R.en.row;
      ok(LANGS.every(l=>R[l]&&!R[l].bad.length&&R[l].row===en&&R[l].rN==='★ 180/180'&&!R[l].errs.length)&&/^0+$/.test(en||''),
        '41g 11 languages × ★180 × 280–430 px (every 2 px): top-bar buttons ≥44, on screen, not overlapping, the Star Road count not cut (the 0.14.0 "sound button 1–12 px off the right edge at 280 in Chinese" is gone); 0.22.0: one sound button instead of two, so the gear stays in the top row at every one of these widths, in every language',
        J1({en,diff:LANGS.filter(l=>R[l]&&R[l].row!==en),bad:Object.fromEntries(LANGS.filter(l=>!R[l]||R[l].bad.length||R[l].errs.length).map(l=>[l,R[l]]))}));
    });
  }

  // 43) App 版的原生存檔（jelly 0.17.0；store.js.part）。包成 App 之後 WebView 的 localStorage 可能被系統清掉 → 外殼的 Preferences 才是真正的存檔、localStorage 只是快取。
  //     Preferences 用假的外掛模擬：資料放在 Node 這邊（清掉 localStorage、重新整理都還在，跟真的一樣），每個呼叫都是非同步。「重新打開 App」＝重新整理同一頁。
  //     a. 網頁版（沒有外殼）：不多寫任何鍵、「開始」一直能按
  //     b. App：過一間、換語言 → Preferences 裡那一份跟 localStorage 逐字一樣；localStorage 整個清掉再打開 → 星星、語言、站在哪座島都回來，localStorage 也補回來
  //     c. 寫進 Preferences 之前就被關掉（set 卡住）→ 再打開用 localStorage 的（比較新）、補寫回去；localStorage 被還原成舊的 → 用 Preferences 的
  //     d. 用備份碼救回（刻意換成比較少的進度）→ Preferences 也換掉：清掉 localStorage 再打開是救回的進度，不會混回舊的
  //     e. 讀完之前「開始」不能按（用座標真的點也沒用），讀完才能按、進度已經是對的
  //     f. 讀得很慢（6 秒，0.18.2）：localStorage 被清掉 → 等到它回答，進度是對的（不是 0 顆星）；localStorage 還在 → 4 秒就能玩、進度也是對的
  {
    const nat43=()=>({db:{},get:0,set:0,mode:'ok',delay:0});
    const openN=async(N,q)=>{const ctx=await b.newContext({viewport:{width:412,height:915}});
      await ctx.exposeFunction('__ng',async k=>{N.get++;if(N.delay)await new Promise(r=>setTimeout(r,N.delay));return Object.prototype.hasOwnProperty.call(N.db,k)?N.db[k]:null;});
      await ctx.exposeFunction('__ns',async(k,v)=>{N.set++;if(N.mode==='setHang')return new Promise(()=>{});N.db[k]=v;});
      await ctx.addInitScript(`window.Capacitor={Plugins:{Preferences:{get:({key})=>window.__ng(key).then(value=>({value})),set:({key,value})=>window.__ns(key,value)}}};`);
      const p=await ctx.newPage();p._errs=[];p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
      await p.goto(HTML+(q||''));await poll(p,()=>!!window.JI);return p;};
    const boot=async p=>{await p.reload();await poll(p,()=>!!window.JI);return p.evaluate(async()=>({ready:await Promise.race([JFSTORE.ready,new Promise(r=>setTimeout(()=>r('never'),15000))]),dis:document.getElementById('bPlay').disabled,stars:JI.stars('fling'),lang:document.documentElement.lang,play:document.getElementById('bPlay').textContent,at:JI.at}));};
    const LS=p=>p.evaluate(()=>{const m={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('jfgame.')&&k[7]!=='~')m[k]=localStorage.getItem(k);}return m;});
    const DB=N=>{try{return JSON.parse(N.db.jfgame);}catch(e){return null;}},same=(a,c)=>!!a&&!!c&&JSON.stringify(Object.entries(a).sort())===JSON.stringify(Object.entries(c).sort());
    const synced=async(p,N)=>{const t0=Date.now();for(;;){const d=DB(N),l=await LS(p),g=await p.evaluate(()=>JFSTORE.debug);if(d&&!g.dirty&&d.rev===g.rev&&same(d.m,l))return d;if(Date.now()-t0>8000)return null;await p.waitForTimeout(50);}};
    const win=async(p,i,key)=>{await p.evaluate(i=>JI.enter('fling',i),i);if(!await poll(p,i=>JI.flow==='isle'&&JF.flow==='play',i))return false;for(const [a,pw] of ROUTES[key]){await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]);await poll(p,()=>JF.state.mode!=='fly',null,12000);}
      const r=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,6000);await p.evaluate(()=>JI.toMap());await toMapReady(p);return !!r;};
    // 0.20.0 設定裡的說明：App 的進度不在瀏覽器裡 → 換一句，11 種語言都不說「瀏覽器」
    {const N=nat43(),p=await openN(N);await p.evaluate(()=>JFSTORE.ready);await p.click('#bPlay');await toMapReady(p);await p.click('#bSet');await poll(p,()=>JI.backup.open);
      const r=await p.evaluate(()=>{const D=JI.i18n.dict,w=document.getElementById('kWhy').textContent;return {w,same:w===D.en.bkWhyApp,bad:Object.keys(D).filter(l=>/browser|navigat|navegador|瀏覽器|浏览器|ブラウザ|브라우저|браузер/i.test(D[l].bkWhyApp)||!/browser|navigat|navegador|瀏覽器|浏览器|ブラウザ|브라우저|браузер/i.test(D[l].bkWhy)),n:Object.keys(D).length};});
      ok(r.same&&!r.bad.length&&r.n===11&&p._errs.length===0,'43 in the app the backup page says the progress is on this device, not in "this browser" (all 11 languages; the web version still says browser)',JSON.stringify({...r,errs:p._errs}));await p.context().close();}
    // a
    {const p=await open(b,{width:412,height:915},'',{});const dis0=await p.evaluate(()=>document.getElementById('bPlay').disabled);await p.click('#bPlay');await toMapReady(p);const w=await win(p,0,'r1');
      const r=await p.evaluate(async()=>({ready:await Promise.race([JFSTORE.ready,new Promise(r=>setTimeout(()=>r('never'),15000))]),native:JFSTORE.native,keys:Object.keys(localStorage).filter(k=>k.startsWith('jfgame')).sort(),stars:JI.stars('fling')}));
      ok(!dis0&&w&&r.ready==='web'&&r.native===false&&r.stars===3&&r.keys.every(k=>!k.includes('~')&&k!=='jfgame')&&p._errs.length===0,'43a on the web (no app shell): the start button works at once and saving writes nothing but the same jfgame.* keys as before',JSON.stringify({dis0,w,r,errs:p._errs}));
      await p.context().close();}
    // b～d（同一台手機，一路接著玩）
    {const N=nat43(),p=await openN(N);await p.click('#bPlay');await toMapReady(p);const w=await win(p,0,'r1');await pickLang(p,'ja');await hop(p,'loop');
      const d1=await synced(p,N),old=await p.evaluate(()=>({...localStorage}));
      ok(w&&!!d1&&d1.m['jfgame.lang']==='ja'&&Object.keys(d1.m).every(k=>k.startsWith('jfgame.')&&k[7]!=='~')&&JSON.parse(d1.m['jfgame.fling']).rooms.r1.best===3,'43b in the app, every save is also written to the native store (the whole progress, letter for letter the same as localStorage; language included)',JSON.stringify({w,rev:d1&&d1.rev,keys:d1&&Object.keys(d1.m),sets:N.set}));
      await p.evaluate(()=>localStorage.clear());const B1=await boot(p),back=same(await LS(p),d1&&d1.m);await p.click('#bPlay');const m1=await toMapReady(p);const gl=await p.evaluate(()=>JI.at);
      ok(B1.ready==='native'&&!B1.dis&&B1.stars===3&&B1.lang==='ja'&&B1.at==='loop'&&back&&!!m1&&gl==='loop','43b localStorage wiped by the system, app opened again: stars, language and the island you stood on are back, and localStorage is filled in again',JSON.stringify({B1,back,gl}));
      N.mode='setHang';const w2=await win(p,1,'r2');const mid=DB(N);const B2=await boot(p);N.mode='ok';
      // 重新打開那一次的補寫也被卡住（mode 在 boot 之後才改回來）→ 下一次存檔、或下一次打開會補上
      const B3=await boot(p),d3=await synced(p,N);
      ok(w2&&JSON.parse(mid.m['jfgame.fling']).rooms.r2.best===0&&B2.ready==='push'&&B2.stars===6&&B3.ready==='push'&&B3.stars===6&&!!d3&&JSON.parse(d3.m['jfgame.fling']).rooms.r2.best===3,'43c app killed before the native write finished: the newer localStorage copy is used and written to the native store later',JSON.stringify({w2,B2,B3,rev:[mid&&mid.rev,d3&&d3.rev]}));
      const s0=N.set,B4=await boot(p),s1=N.set;
      await p.evaluate(o=>{localStorage.clear();for(const k in o)localStorage.setItem(k,o[k]);},old);const B5=await boot(p);
      ok(B4.ready==='same'&&B4.stars===6&&s1===s0&&B5.ready==='native'&&B5.stars===6,'43c nothing changed since last time: nothing is written; an old localStorage copy (restored by the system) loses to the newer native one',JSON.stringify({B4,sets:[s0,s1],B5}));
      await p.click('#bPlay');await toMapReady(p);const code=await p.evaluate(()=>{const c=JI.backup.make();return {...c,keys:JI.backup.read(c.code).keys};});const w3=await win(p,2,'r3'),n9=await p.evaluate(()=>JI.stars('fling'));
      await p.click('#bSet');await p.click('#kRestore');await p.fill('#kCode',code.code||'');await p.click('#kCheck');await p.click('#kYes');const n6=await poll(p,()=>JI.stars('fling')===6&&6);
      const d6=await synced(p,N);await p.evaluate(()=>localStorage.clear());const B6=await boot(p);
      ok(code.ok&&code.keys.every(k=>!k.includes('~'))&&w3&&n9===9&&n6===6&&!!d6&&JSON.parse(d6.m['jfgame.fling']).rooms.r3.best===0&&B6.ready==='native'&&B6.stars===6&&p._errs.length===0,'43d restoring a backup code replaces the native copy too: localStorage wiped afterwards, the restored progress comes back (not the replaced one)',JSON.stringify({keys:code.keys,w3,n9,n6,rev:d6&&d6.rev,B6,errs:p._errs}));
      // e. 讀得慢
      await p.evaluate(()=>localStorage.clear());N.delay=1500;await p.reload();await poll(p,()=>!!window.JI);
      const q0=await p.evaluate(()=>{const e=document.getElementById('bPlay'),r=e.getBoundingClientRect();return {dis:e.disabled,x:r.left+r.width/2,y:r.top+r.height/2,st:JFSTORE.debug.state};});
      await p.mouse.click(q0.x,q0.y);const f0=await p.evaluate(()=>({flow:JI.flow,st:JFSTORE.debug.state}));
      const en=await poll(p,()=>!document.getElementById('bPlay').disabled&&{stars:JI.stars('fling'),lang:document.documentElement.lang});await p.mouse.click(q0.x,q0.y);const m2=await toMapReady(p);N.delay=0;
      ok(q0.dis&&q0.st==='wait'&&f0.flow==='title'&&f0.st==='wait'&&!!en&&en.stars===6&&en.lang==='ja'&&!!m2&&p._errs.length===0,'43e while the native store is still being read the start button does nothing; once it is read the progress is already right and the button works',JSON.stringify({q0,f0,en,m2,errs:p._errs}));
      // f. 讀得很慢（Android 模擬器上真的超過 4 秒）
      await synced(p,N);await p.evaluate(()=>localStorage.clear());N.delay=6000;const F1=await boot(p),f1=await p.evaluate(()=>JFSTORE.debug);await synced(p,N);const F2=await boot(p),f2=await p.evaluate(()=>JFSTORE.debug),n2=N.set;
      const f3=await poll(p,()=>JFSTORE.debug.ms!==null&&JFSTORE.debug,null,9000);await p.evaluate(()=>JFSTORE.set('jfgame.lang','ja'));await p.waitForTimeout(500);const f4=await p.evaluate(()=>JFSTORE.debug.state),n4=N.set;N.delay=0;   // 太晚到的回答不算：這一次照樣不用、不寫 Preferences
      ok(F1.ready==='native'&&F1.stars===6&&!F1.dis&&f1.ms>=5900&&f1.why===''&&F2.ready==='off'&&F2.stars===6&&!F2.dis&&f2.why==='timeout'&&!!f3&&f3.ms>=5900&&f3.state==='off'&&f4==='off'&&n4===n2&&p._errs.length===0,'43f the native store answers after 6 s: with localStorage wiped the game waits for it (right stars, not 0); with localStorage still there it starts after 4 s, also with the right stars, and the late answer is ignored',JSON.stringify({F1,f1,F2,f2,f3,f4,sets:[n2,n4],errs:p._errs}));
      await p.context().close();}
  }

  // 44) App 版的返回鍵（jelly 0.18.0；hub.js.part 的 goBack）。Capacitor 的外殼把 Android 返回鍵整個吃掉，沒有人聽就哪裡按都沒反應。
  //     用假的 App 外掛：__back()＝按一下返回鍵、__min＝App 縮到背景幾次。
  //     a. 島上（玩到一半、過關畫面）→ 回地圖，星星留著；跳島中按了不算；地圖、標題 → 縮到背景，回來還能玩
  //     b. 面板一次退一層：星星路、語言（標題、地圖）→ 關；設定：貼碼 → 第一頁 → 關；確認畫面 → 取消（進度不變）→ 關。都不會跑出 App
  //     c. 小孩連按 6 下：只退到地圖；停一下再按才會離開
  {
    const ctx=await b.newContext({viewport:{width:412,height:915}});
    await ctx.addInitScript(`window.__min=0;window.__cb=[];window.__back=()=>{for(const f of window.__cb)f({canGoBack:false});};window.Capacitor={Plugins:{App:{addListener:(n,f)=>{if(n==='backButton')window.__cb.push(f);return Promise.resolve({remove(){}});},minimizeApp:()=>{window.__min++;return Promise.resolve();}}}};`);
    const p=await ctx.newPage();p._errs=[];p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
    await p.goto(HTML);await poll(p,()=>!!window.JI);
    const back=()=>p.evaluate(()=>{__back();return {flow:JI.flow,min:__min,road:JI.road,set:JI.backup.open,step:JI.backup.step,lang:JI.i18n.open};}),gap=()=>p.waitForTimeout(800);
    // 標題
    const n0=await p.evaluate(()=>__cb.length);await p.click('#bLangT');await poll(p,()=>JI.i18n.open);const t1=await back();await gap();const t2=await back();
    await p.click('#bPlay');const tm=await toMapReady(p);
    ok(n0===1&&!t1.lang&&t1.flow==='title'&&t1.min===0&&t2.min===1&&t2.flow==='title'&&!!tm,'44a app back button on the title: closes the language list first, then puts the app in the background; coming back, the start button still works',JSON.stringify({n0,t1,t2,tm}));
    // 島上：拉到一半、過關畫面
    await p.evaluate(()=>JI.enter('fling',0));await poll(p,()=>JI.flow==='isle'&&JF.state.mode==='stuck');const L=await p.evaluate(()=>JF.layout);
    await p.mouse.move(L.DRAG.x,L.DRAG.y);await p.mouse.down();await p.mouse.move(L.DRAG.x-40,L.DRAG.y+80);const r1=await back();await p.mouse.up();
    await p.evaluate(()=>JI.enter('fling',0));await poll(p,()=>JI.flow==='isle'&&JF.state.mode==='stuck');
    for(const [a,pw] of ROUTES.r1){await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]);await poll(p,()=>JF.state.mode!=='fly',null,12000);}
    const won=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,6000);await gap();const r2=await back();
    const q2=await p.evaluate(()=>({sheet:!document.getElementById('sheet').classList.contains('hide'),stars:JI.stars('fling'),save:JSON.parse(localStorage.getItem('jfgame.fling')).rooms.r1.best}));
    ok(r1.flow==='map'&&r1.min===1&&!!won&&r2.flow==='map'&&r2.min===1&&!q2.sheet&&q2.stars===3&&q2.save===3,'44a inside a room (while pulling, and on the finished screen) back goes to the map; the stars are kept; the app stays open',JSON.stringify({r1,won:!!won,r2,q2}));
    // 跳島中 → 不算；落地之後 → 離開
    await gap();await p.evaluate(()=>JI.camTo('loop'));await p.click(BTN.loop);const h0=await p.evaluate(()=>JI.flow),h1=await back();const land=await poll(p,()=>JI.flow==='map'&&JI.at==='loop');await gap();const h2=await back();
    ok(h0==='hop'&&h1.flow==='hop'&&h1.min===1&&!!land&&h2.flow==='map'&&h2.min===2,'44a back while hopping does nothing (the hero still lands on the next island); on the map it puts the app in the background',JSON.stringify({h0,h1,land,h2}));
    // b 面板
    await gap();await p.click('#bRoad');await poll(p,()=>JI.road);const b1=await back();
    await p.click('#bLang');await poll(p,()=>JI.i18n.open);const b2=await back();
    await p.click('#bSet');await poll(p,()=>JI.backup.open);const b3=await back();
    await p.click('#bSet');await p.click('#kRestore');await poll(p,()=>JI.backup.step==='paste');const b4=await back(),b5=await back();
    const code=await p.evaluate(()=>JI.backup.make().code),sv=await p.evaluate(()=>JSON.stringify({...localStorage}));
    await p.click('#bSet');await p.click('#kRestore');await p.fill('#kCode',code);await p.click('#kCheck');await poll(p,()=>JI.backup.step==='ask');const b6=await back(),sv2=await p.evaluate(()=>JSON.stringify({...localStorage})),b7=await back();
    await gap();await p.click('#bSet');await p.click('#kPriv');await poll(p,()=>JI.backup.step==='priv');const b8=await back(),b9=await back();   // 0.20.0 隱私那一頁
    const inert=await p.evaluate(()=>['hud','isles','card'].some(i=>document.getElementById(i).inert));
    ok(!b1.road&&!b2.lang&&!b3.set&&b4.set&&b4.step==='main'&&!b5.set&&b6.set&&b6.step==='main'&&sv===sv2&&!b7.set&&b8.set&&b8.step==='main'&&!b9.set&&!inert&&[b1,b2,b3,b4,b5,b6,b7,b8,b9].every(x=>x.min===2&&x.flow==='map'),'44b panels go back one step at a time (star road, languages, settings; the paste, confirm and privacy steps go back to the first page and change nothing) and never leave the app',JSON.stringify({b1,b2,b3,b4,b5,b6,b7,b8,b9,sv:sv===sv2,inert}));
    // c 連按
    await p.evaluate(()=>JI.enter('fling',0));await poll(p,()=>JI.flow==='isle');await gap();
    const c1=await p.evaluate(()=>{for(let i=0;i<6;i++)__back();return {flow:JI.flow,min:__min};});await gap();const c2=await back();
    ok(c1.flow==='map'&&c1.min===2&&c2.min===3&&p._errs.length===0,'44c mashing back six times in a room only goes to the map; the next press after a pause leaves the app',JSON.stringify({c1,c2,errs:p._errs}));
    await ctx.close();
  }

  // 45) 失敗面板（jelly 0.21.0；負責人 12/23：「果凍死掉不要立即重來，應該出現選項」）：
  //     a. 四種失敗（碰到刺、次數用完、星星沒拿齊、圈圈系圈數用完）：面板說為什麼、選項是「回地圖」「重新開始」；等 3 秒不會自己重來、這段時間彈不出去／畫不出線；
  //        跳出來的那一刻兩顆按鈕都還不能按（手指本來就在點，不可以誤按）；「重新開始」＝全新的這一間、嘗試 +1
  //     b. 「回地圖」→ 地圖，卡片「繼續第 N 間」進去是全新的這一間；c. 面板開著時：頂端的重來、鍵盤 R、頂端的地圖、鍵盤 M、App 返回鍵都照樣有用，面板都會收掉
  //     d. 過關不會跳失敗面板；最後一下剛好過關也不會
  {
    const NOW=()=>({open:!document.getElementById('fail').classList.contains('hide'),t:document.getElementById('fTitle').textContent,i:document.getElementById('fInfo').textContent,b:[...document.querySelectorAll('#fail button')].map(e=>e.textContent).join('|'),
      lost:JF.lost||GL.lost,flow:JI.flow,sheet:!document.getElementById('sheet').classList.contains('hide'),r:[...document.querySelectorAll('#fail button')].every(e=>{const q=e.getBoundingClientRect();return q.width>=44&&q.height>=44&&q.left>=0&&q.right<=innerWidth&&q.bottom<=innerHeight;}),focus:document.activeElement&&document.activeElement.id});
    // 面板一出現就記下按鈕能不能按（MutationObserver：同一個工作結束時就看，不靠輪詢）
    const WATCH=()=>{window.__f=[];new MutationObserver(()=>{const f=document.getElementById('fail');if(!f.classList.contains('hide'))window.__f.push(document.getElementById('fAgain').disabled&&document.getElementById('fMap').disabled);}).observe(document.getElementById('fail'),{attributes:true,attributeFilter:['class']});};
    const p=await open(b,{width:390,height:844},'',{unlock:true});await p.evaluate(WATCH);await p.click('#bPlay');await toMapReady(p);
    const JG=async i=>{await p.evaluate(i=>JF.go(i,'fling'),i);await poll(p,()=>JI.cur==='fling'&&JF.flow==='play'&&JF.state.mode==='stuck'&&JF.state.launches===0);};
    const shot=async(a,w)=>{await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,w])=>JF.shoot(a,w),[a,w]);await waitRest(p);};
    const lose={pop:async()=>{await JG(3);await shot(180,0.7);},out:async()=>{await JG(3);for(let i=0;i<4;i++)await shot(270,0.12);},stars:async()=>{await JG(0);await shot(279,0.8);},
      loop:async()=>{await p.evaluate(()=>GL.go(0));await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');await p.evaluate(()=>GL.freeze(true));for(let i=0;i<2;i++){await mouseCircle(p,60,60,24);await poll(p,()=>!GL.drawing);}}};
    const WANT={pop:['Pop!','Spikes pop the jelly. Steer around them!'],out:['Out of flings!','All 3 ★ · up to 4 flings'],stars:['Missing 3 ★!','Grab all 3 ★, then the jar'],loop:['Out of loops!','Catch all in 2 loops']},R={};
    const tries=k=>p.evaluate(k=>k==='loop'?GL.stats().rooms[0].tries:JF.stats().rooms[k==='stars'?'r1':'r4'].tries,k);
    for(const k of Object.keys(WANT)){await lose[k]();const o={up:!!await failed(p)};o.t0=await tries(k);o.a=await p.evaluate(NOW);
      await p.waitForTimeout(3000);if(k==='loop')await mouseCircle(p,200,60,24);o.shot=await p.evaluate(k=>k==='loop'?GL.loops>2||!!GL.line:JF.shoot(270,0.5),k);o.b=await p.evaluate(NOW);o.t1=await tries(k);
      if(k==='pop')await p.screenshot({path:`${OUT}/fail-pop.png`});
      await retry(p);o.fresh=!!await poll(p,k=>k==='loop'?GL.flow==='play'&&GL.loops===0&&!GL.out:JF.flow==='play'&&JF.state.mode==='stuck'&&JF.state.launches===0&&JF.state.got===0,k,3000);o.t2=await tries(k);o.shut=await p.evaluate(NOW);R[k]=o;}
    const guard=await p.evaluate(()=>window.__f.slice());
    ok(Object.keys(WANT).every(k=>{const o=R[k];return o.up&&o.a.t===WANT[k][0]&&o.a.i===WANT[k][1]&&o.a.b==='Back to map|Try again'&&o.a.r&&!o.a.sheet&&o.a.focus==='fAgain'&&o.a.lost===(k==='loop'?'out':k)
      &&!o.shot&&o.b.open&&JSON.stringify({...o.a,focus:0})===JSON.stringify({...o.b,focus:0})&&o.t1===o.t0&&o.fresh&&o.t2===o.t0+1&&!o.shut.open&&o.shut.flow==='isle';})&&p._errs.length===0,
      '45a fail panel: spikes, out of flings, missing stars and out of loops each say why and offer "Back to map" / "Try again"; nothing restarts by itself (3 s), no fling or line meanwhile; "Try again" = a fresh room, one more try',JSON.stringify(R));
    ok(guard.length===4&&guard.every(Boolean),'45a the buttons cannot be hit in the moment the panel pops up',JSON.stringify(guard));
    // b. 回地圖
    await lose.pop();await failed(p);await p.click('#fMap');await toMapReady(p);const m1=await p.evaluate(()=>({open:!document.getElementById('fail').classList.contains('hide'),go:document.getElementById('cGo').textContent}));
    await p.click('#cGo');const m2=await poll(p,()=>JI.cur==='fling'&&JF.key==='r4'&&JF.flow==='play'&&JF.state.mode==='stuck'&&JF.state.launches===0);await p.waitForTimeout(1200);const m3=await p.evaluate(NOW);
    ok(!m1.open&&m1.go==='Continue room 4'&&!!m2&&!m3.open&&p._errs.length===0,'45b "Back to map": the panel is gone, the card continues the same room as a fresh one, the panel does not come back',JSON.stringify({m1,m2,m3}));
    // c. 面板開著時的其他出口
    const C={};for(const [n,act,want] of [['restart',()=>p.click('#bRestart'),'isle'],['R',()=>p.keyboard.press('r'),'isle'],['map',()=>p.click('#bMap'),'map'],['M',()=>p.keyboard.press('m'),'map'],['back',()=>p.evaluate(()=>JI.goBack()),'map']]){
      await lose.pop();await failed(p);await act();const s=await poll(p,w=>JI.flow===w&&document.getElementById('fail').classList.contains('hide')&&(w==='map'||JF.flow==='play'&&JF.state.mode==='stuck'),want,3000);C[n]=!!s;if(want==='isle'){await p.click('#bMap');await toMapReady(p);}}
    ok(Object.values(C).every(Boolean)&&p._errs.length===0,'45c with the panel open the top-bar restart, R, the map button, M and the Android back button still work and close it',JSON.stringify(C));
    // d. 最後一下過關（r4：先小跳 2 下，再照三星路線 2 下＝第 4 下）
    const n0=await p.evaluate(()=>window.__f.length);await JG(3);await shot(270,0.12);await shot(270,0.12);for(const [a,w] of ROUTES.r4)await shot(a,w);
    const won=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,5000);await p.waitForTimeout(1200);const d=await p.evaluate(NOW);
    ok(!!won&&!d.open&&d.sheet&&await p.evaluate(()=>window.__f.length)===n0&&p._errs.length===0,'45d winning on the last fling shows the clear sheet, never the fail panel',JSON.stringify(d));
    await p.context().close();
  }

  // 46) 聲音面板（jelly 0.22.0；負責人 12/23：地圖上那兩顆「好像功能設錯」＋每一間裡要不要有聲音鈕）：
  //     以前：喇叭那顆只關音效、音樂照放；關掉遊戲再打開又恢復有聲音；房間裡沒有任何聲音鈕。
  //     a. 地圖：一顆喇叭鈕 → 面板；「全部靜音」＝兩套引擎都真的沒有聲音（實際輸出 0），喇叭圖示打叉、存起來；「打開聲音」＝回到靜音前的音量
  //     b. 兩條音量各管各的、實際輸出跟著變小；兩條都 0 ＝靜音；這時按「打開聲音」＝回到 100；靜音中拉一條＝只打開那一條
  //     c. 房間裡（兩種引擎）：同一顆鈕、同一個面板；開著＝暫停（果凍停在半空、軟糖不動、R／M／空白鍵不作用），關掉接著飛；正在拉的時候打不開
  //     d. 關掉遊戲再打開：音量還在（引擎還沒建之前就讀好）；存檔的字壞掉、數字離譜 → 有聲音（100），不出錯
  //     e. 備份碼不包音量；救回別人的進度，自己的音量不變
  //     f. Esc／返回鍵／點外面／「好」都只關面板（不離開房間、不離開 App）；失敗面板開著時也能調，關掉後失敗面板還在；跳島途中打不開
  //     g. 房間頂端列（多了一顆鈕）：60 間 × 11 種語言 × 7 種寬度（280～412）：按鈕 ≥44、不重疊、間數和剩幾次的字沒被切
  {
    const J=o=>JSON.stringify(o),near=(a,b)=>Math.abs(a-b)<0.005,pw=v=>Math.pow(v/100,1.5);
    const ST=p=>p.evaluate(()=>{const g=i=>document.getElementById(i),f=JFAUDIO.stats(),l=GLAUDIO.stats();return {open:JI.snd.open,now:JI.snd.now,off:g('bSnd').classList.contains('off'),icon:[...document.querySelectorAll('#bSnd path')].filter(e=>getComputedStyle(e).display!=='none').length,all:g('vAllT').textContent,
      v:[+g('vMus').value,+g('vSfx').value],t:[g('vMusN').textContent,g('vSfxN').textContent],f:f&&[f.musV,f.sfxV],l:l&&[l.musV,l.sfxV],ls:localStorage.getItem('jfgame.snd'),flow:JI.flow,focus:document.activeElement&&document.activeElement.id};});
    // 真的聽：接下來 ms 毫秒裡輸出的最大值（兩套引擎）
    const HEAR=(p,ms)=>p.evaluate(ms=>new Promise(res=>{let m=0;const t0=performance.now(),k=setInterval(()=>{m=Math.max(m,JFAUDIO.meter(),GLAUDIO.meter());if(performance.now()-t0>ms){clearInterval(k);res(+m.toFixed(4));}},10);}),ms);
    const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);await poll(p,()=>JFAUDIO.stats()&&JFAUDIO.stats().bars>=2,null,15000);
    const h0=await HEAR(p,2600),one=await p.evaluate(()=>[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent).map(e=>e.id).join()),a0=await ST(p);
    await p.click('#bSnd');const a1=await ST(p);await p.screenshot({path:`${OUT}/sound-map.png`});await p.click('#vAll');const a2=await ST(p);await p.waitForTimeout(700);const h1=await HEAR(p,2600);await p.click('#vClose');
    await hop(p,'loop');await poll(p,()=>GLAUDIO.stats()&&GLAUDIO.stats().bars>=1,null,15000);await p.waitForTimeout(500);const h2=await HEAR(p,1500),a3=await ST(p);
    ok(one==='bRoad,bSet,bLang,bSnd'&&!a0.off&&a0.icon===3&&a1.open&&a1.all==='Mute everything'&&J(a1.v)==='[100,100]'&&J(a1.f)==='[1,1]'&&h0>0.1&&a2.off&&a2.icon===2&&a2.all==='Turn sound on'&&J(a2.f)==='[0,0]'&&J(a2.v)==='[0,0]'&&J(a2.t)==='["0","0"]'&&a2.ls==='{"v":1,"m":100,"s":100,"off":1}'
      &&h1<0.0005&&J(a3.l)==='[0,0]'&&h2<0.0005&&!a3.open&&p._errs.length===0,'46a one sound button on the map: "Mute everything" silences music AND sound effects in both engines (measured output 0), crosses out the icon and is saved',J({one,h0,h1,h2,a1,a2,a3}));
    // b. 音量
    await p.click('#bSnd');await p.click('#vAll');const b0=await ST(p);await p.fill('#vMus','40');const b1=await ST(p);await p.fill('#vSfx','70');const b2=await ST(p);await p.click('#vAll');const b3=await ST(p);await p.click('#vAll');const b4=await ST(p);
    await p.fill('#vMus','0');await p.fill('#vSfx','0');const b5=await ST(p);await p.click('#vAll');const b6=await ST(p);await p.click('#vAll');await p.fill('#vSfx','50');const b7=await ST(p);await p.click('#vAll');await p.click('#vAll');const b8=await ST(p);
    await p.fill('#vSfx','0');await p.fill('#vMus','100');await p.waitForTimeout(500);const q1=await HEAR(p,5000);await p.fill('#vMus','40');await p.waitForTimeout(500);const q2=await HEAR(p,5000);
    ok(J(b0.l)==='[1,1]'&&near(b1.l[0],pw(40))&&b1.l[1]===1&&near(b2.l[0],pw(40))&&near(b2.l[1],pw(70))&&near(b2.f[0],pw(40))&&J(b3.l)==='[0,0]'&&J(b4.v)==='[40,70]'&&near(b4.l[1],pw(70))&&b5.off&&b5.all==='Turn sound on'&&J(b6.v)==='[100,100]'&&!b6.off
      &&J(b7.v)==='[0,50]'&&!b7.off&&J(b8.v)==='[0,50]'&&q1>0.1&&q2>0.005&&q2<q1*0.55&&p._errs.length===0,'46b music and sound effects each have their own volume, in both engines and in the real output; both at 0 = muted, "Turn sound on" always brings sound back; pulling one slider up while muted turns on just that one',J({b0,b1,b2,b3,b4,b5,b6,b7,b8,q1,q2}));
    await p.context().close();
    // c. 房間裡
    {const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);await p.evaluate(()=>JF.go(0,'fling'));await poll(p,()=>JI.cur==='fling'&&JF.state.mode==='stuck');
      const s0=await p.evaluate(()=>[JF.state.x,JF.state.y]),T=await p.evaluate(()=>JF.layout.DRAG);
      await p.mouse.move(T.x,T.y);await p.mouse.down();await p.mouse.move(T.x-40,T.y+60,{steps:4});await frames(p,2);const busy=await p.evaluate(()=>{JI.openSnd();return JI.snd.open;});await p.mouse.move(T.x,T.y,{steps:4});await p.mouse.up();await frames(p,2);
      const l0=await p.evaluate(()=>[JF.state.x,JF.state.y,JF.state.launches,JF.state.mode]);
      const P=()=>p.evaluate(()=>[JF.state.x,JF.state.y,JF.state.vx,JF.state.vy,JF.state.launches,JF.state.mode,JF.flow]);
      // 真的手指：按下喇叭那一刻果凍在飛（同一個工作裡發射＋打開，飛行中一定打得開）
      const air=await p.evaluate(()=>{JF.shoot(279,0.8);return new Promise(r=>setTimeout(()=>{document.getElementById('bSnd').click();r([JF.state.mode,JI.snd.open]);},120));});
      const c1=await P();for(const k of ['r','m'])await p.keyboard.press(k);await p.waitForTimeout(1500);const c2=await P(),f1=await p.evaluate(()=>[JI.flow,JI.snd.open]);await p.screenshot({path:`${OUT}/sound-room.png`});
      await p.click('#vClose');await frames(p,4);const c3=await P();
      ok(!busy&&J(l0.slice(0,2))===J(s0)&&l0[2]===0&&air[0]==='fly'&&air[1]&&J(c1)===J(c2)&&c1[5]==='fly'&&f1[0]==='isle'&&f1[1]&&(c3[0]!==c2[0]||c3[1]!==c2[1])&&p._errs.length===0,
        '46c in a fling room: opening the sound panel freezes the jelly in mid-air (1.5 s), R and M do nothing meanwhile, closing it continues the same flight; it does not open while you are pulling',J({busy,s0,l0,air,c1,c2,f1,c3}));
      await p.evaluate(()=>GL.go(0));await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');await p.waitForTimeout(300);const G=()=>p.evaluate(()=>GL.state.g.map(g=>[g.x,g.y].map(v=>+v.toFixed(3))).join('|'));
      const g0=await G();await p.waitForTimeout(400);const g1=await G();await p.click('#bSnd');const g2=await G();await p.waitForTimeout(1200);const g3=await G();await p.keyboard.press('Escape');await p.waitForTimeout(400);const g4=await G(),e=await ST(p);
      ok(g0!==g1&&g2===g3&&g4!==g3&&!e.open&&e.flow==='isle'&&e.focus==='bSnd'&&p._errs.length===0,'46c in a loop room: the gummies stop while the panel is open and move again after Esc; Esc does not leave the room',J({moving:g0!==g1,frozen:g2===g3,again:g4!==g3,e}));
      // f. 出口
      const F={};await p.click('#bSnd');F.back=await p.evaluate(()=>{JI.goBack();return [JI.snd.open,JI.flow];});await p.click('#bSnd');await p.mouse.click(20,800);F.out=await p.evaluate(()=>[JI.snd.open,JI.flow]);
      await p.evaluate(()=>JF.go(3,'fling'));await poll(p,()=>JI.cur==='fling'&&JF.key==='r4'&&JF.state.mode==='stuck');await p.evaluate(()=>JF.shoot(180,0.7));await failed(p);await p.click('#bSnd');F.over=await p.evaluate(()=>{const r=document.getElementById('vAll').getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!t&&!!t.closest('#snd');});
      await p.click('#vAll');await p.click('#vClose');F.fail=await p.evaluate(()=>[JI.snd.open,!document.getElementById('fail').classList.contains('hide'),JI.snd.silent]);await retry(p);F.again=!!await poll(p,()=>JF.flow==='play'&&JF.state.mode==='stuck'&&JF.state.launches===0,null,3000);
      await p.click('#bSnd');await p.evaluate(()=>JI.toMap());await toMapReady(p);F.map=await p.evaluate(()=>[JI.snd.open,document.getElementById('hud').inert]);
      F.hop=await p.evaluate(()=>{JI.hopTo('loop');const f=JI.flow;JI.openSnd();return [f,JI.snd.open];});await poll(p,()=>JI.flow==='map'&&JI.at==='loop');await p.click('#bSnd');F.block=await p.evaluate(()=>{JI.hopTo('fling');JI.openRoad();return [JI.flow,JI.at,JI.road];});
      const tabs=[];for(let i=0;i<8;i++){await p.keyboard.press('Tab');tabs.push(await p.evaluate(()=>{const a=document.activeElement;return !a||a===document.body?'body':a.closest('#snd')?'snd':a.id||a.tagName;}));}
      ok(J(F.back)==='[false,"isle"]'&&J(F.out)==='[false,"isle"]'&&F.over&&J(F.fail)==='[false,true,true]'&&F.again&&J(F.map)==='[false,false]'&&J(F.hop)==='["hop",false]'&&J(F.block)==='["map","loop",false]'&&tabs.every(t=>t==='snd'||t==='body')&&tabs.includes('snd')&&p._errs.length===0,
        '46f back button / tap outside only close the panel; it works on top of the fail panel (which is still there after); leaving the room closes it; it does not open mid-hop, and nothing else opens or hops behind it; Tab stays in it',J({F,tabs}));
      await p.context().close();}
    // d. 重新打開；壞掉的設定
    {const R={};for(const [k,v] of Object.entries({keep:'{"v":1,"m":30,"s":60,"off":0}',mute:'{"v":1,"m":30,"s":60,"off":1}',bad:'{oops',num:'{"v":1,"m":-5,"s":900,"off":0}',str:'{"m":"50","s":null}',arr:'[1,2]',nul:'null'})){
        const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.snd':v}});await p.click('#bPlay');await toMapReady(p);await poll(p,()=>!!JFAUDIO.stats());R[k]={...await ST(p),errs:p._errs.slice(0,2)};
        if(k==='mute'){await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await poll(p,()=>!!JFAUDIO.stats());R.mute2=await ST(p);await allSnd(p);R.mute3=await ST(p);}await p.context().close();}
      ok(near(R.keep.f[0],pw(30))&&near(R.keep.f[1],pw(60))&&!R.keep.off&&R.mute.off&&J(R.mute.f)==='[0,0]'&&R.mute2.off&&J(R.mute2.f)==='[0,0]'&&J(R.mute3.v)==='[30,60]'&&!R.mute3.off&&['bad','num','str','arr','nul'].every(k=>J(R[k].v)==='[100,100]'&&!R[k].off&&!R[k].errs.length)&&!R.keep.errs.length&&!R.mute.errs.length,
        '46d volumes and mute survive closing the game (the engine starts with them, not a note at full volume first); a damaged setting = normal volume, no error',J(R));}
    // e. 備份碼
    {const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.snd':'{"v":1,"m":30,"s":60,"off":0}'}});await p.click('#bPlay');await toMapReady(p);
      const e=await p.evaluate(()=>{const c=JI.backup.make(),r=JI.backup.read(c.code);return {ok:c.ok,keys:Object.keys(r.m)};});
      await p.click('#bSet');const code=await p.evaluate(()=>JI.backup.make().code);await p.click('#kRestore');await p.fill('#kCode',code);await p.click('#kCheck');await poll(p,()=>JI.backup.step==='ask');await p.click('#kYes');await poll(p,()=>JI.backup.step==='done');const s=await ST(p);
      ok(e.ok&&e.keys.length>0&&!e.keys.includes('jfgame.snd')&&s.ls==='{"v":1,"m":30,"s":60,"off":0}'&&J(s.v)==='[30,60]'&&p._errs.length===0,'46e the backup code does not carry the volume, and restoring a code leaves this device\'s volume alone',J({e,s}));await p.context().close();}
    // g. 房間頂端列
    {const bad=[];let n=0;const HUD=()=>{const W=innerWidth,o=[],bs=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent),R=bs.map(e=>[e.id,e.getBoundingClientRect()]);
        for(const [id,r] of R)if(r.width<43.5||r.height<43.5||r.left<-0.5||r.right>W+0.5||r.top<-0.5)o.push('size/out '+id);
        for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const A=R[i][1],C=R[j][1];if(A.left<C.right-1&&C.left<A.right-1&&A.top<C.bottom-1&&C.top<A.bottom-1)o.push('overlap '+R[i][0]+'/'+R[j][0]);}
        for(const id of ['hRoom','hStatus']){const e=document.getElementById(id);if(e.scrollWidth>e.clientWidth+1)o.push(id+' cut: '+e.textContent);}
        const S=document.getElementById('hStars').getBoundingClientRect(),tw=e=>{const r=document.createRange();r.selectNodeContents(document.getElementById(e));return r.getBoundingClientRect();},hit=r=>r.left<S.right-1&&S.left<r.right-1&&r.top<S.bottom-1&&S.top+2<r.bottom-1;for(const k of ['hRoom','hStatus'])if(hit(tw(k)))o.push(k+'/stars');for(const [id,r] of R)if(hit(r))o.push('stars/'+id);
        return {o,ids:bs.map(e=>e.id).join()};};
      const langs=['en','zh-Hant','zh-Hans','ja','ko','de','fr','es','it','pt-BR','ru'];let i=0;
      await Promise.all([0,1,2,3].map(async()=>{while(i<langs.length){const l=langs[i++],p=await open(b,{width:312,height:653},'?lang='+l,{unlock:true});await p.click('#bPlay');await toMapReady(p);
        for(const id of await p.evaluate(()=>JI.layout.ids))for(let r=0;r<6;r++){await p.evaluate(([id,r])=>JI.enter(id,r),[id,r]);for(const w of [280,312,341,360,381,390,412]){await p.setViewportSize({width:w,height:653});await poll(p,w=>innerWidth===w,w);const h=await p.evaluate(HUD);n++;if(h.o.length||h.ids!=='bMap,bRestart,bSnd')bad.push(`${l} ${id}${r+1} ${w}: ${h.o.join(';')} ${h.ids}`);}}
        if(p._errs.length)bad.push(l+' '+p._errs[0]);await p.context().close();}}));
      ok(n===4620&&!bad.length,'46g the room top bar with the extra button: 60 rooms × 11 languages × 7 widths (280–412): every button ≥44 and in one row, nothing overlaps, room number and "left" text not cut, stars clear of both',J({n,bad:bad.slice(0,8),k:bad.length}));}
  }

  // 47) 新造型／新的島出現的時機（jelly 0.23.0；負責人 12/23：「new look 跟 new island 出現的時機非常怪異」）
  //     以前：★5 的蝴蝶結在第 2 間就拿到，每一間的面板卻只說「回地圖看看」；玩完 6 間回地圖才一口氣排隊播 4 段（約 11 秒），離開地圖還會留到下次補播。
  //     a. 全新紀錄一路玩彈彈島：每一間的面板只說「這一間」拿到的，拿到的當下頭上就戴著；同一間再贏一次不重複說
  //     b. 地圖一次最多說一件事：全破一次（≤3 秒）；玩家一點島、一開面板、一進房間就收掉，回來不補播
  //     c. 面板還沒看到就回地圖 → 地圖上說一次，之後不再說；d. 舊紀錄（沒有 nw 欄位、nw 壞掉）正常；小紅點存得住、跳過去就沒了、重新整理也不再亮
  //     e. 面板的版面：11 種語言 × 直向／橫向／280 寬，同時拿到新島＋新造型（最長的島名、造型名）：都在畫面內、不重疊、字沒被切，小圖在面板裡
  {
    const J=o=>JSON.stringify(o),p=await open(b,{width:412,height:915},'',{});await p.click('#bPlay');await toMapReady(p);await p.click('#cGo');const A=[];
    for(const key of ['r1','r2','r3','r4','b1','b2']){await poll(p,key=>JF.key===key&&JF.flow==='play'&&JF.state.mode==='stuck',key);await route(p,key);A.push([await gotNew(p),await p.evaluate(()=>JI.hat),await p.evaluate(()=>JI.locked('loop')?0:1)].join(' '));
      if(key==='r4'){await p.waitForTimeout(600);await p.screenshot({path:`${OUT}/sheet-new.png`});await p.click('#bAgain');await poll(p,()=>JF.key==='r4'&&JF.flow==='play'&&JF.state.mode==='stuck');await route(p,'r4');A.push('again:'+await gotNew(p));}
      await p.click('#bNext');}
    await toMapReady(p);const t0=await p.evaluate(()=>performance.now()),q0=await p.evaluate(()=>JI.celeQ.map(c=>c.id+':'+c.kind).join());
    // 頁面裡每一幀記：播過哪些、什麼時候停
    const log=await p.evaluate(()=>new Promise(res=>{const k=[],t=performance.now();const f=()=>{const c=JI.cele?JI.cele.id+':'+JI.cele.kind:'-';if(k[k.length-1]!==c)k.push(c);if(performance.now()-t<6000)requestAnimationFrame(f);else res(k);};f();}));
    ok(J(A)===J([' 0'.replace(' ','  '),'New look: Bow! bow 0',' bow 0','New island!:Loop Island|New look: Sprout! leaf 1','again:',' leaf 1',' leaf 1'])&&q0==='fling:clear'&&J(log)===J(['fling:clear','-'])&&p._errs.length===0,
      '47a a fresh save through Sling Island: each clear sheet says only what that room just earned, and you wear it at once; winning the room again does not repeat it; back on the map one celebration only, nothing replayed afterwards',J({A,q0,log}));
    // d. 小紅點
    const D=()=>p.evaluate(()=>({fresh:JI.fresh.join(),dots:[...document.querySelectorAll('.isl-btn.new')].map(e=>e.id).join(),lab:document.getElementById('iLoop').getAttribute('aria-label'),cele:!!JI.cele}));
    const d0=await D();await durable(p,'jfgame.hub',H=>H&&H.nw&&H.nw.loop===1);await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await frames(p,10);const d1=await D();await hop(p,'loop');const d2=await D();await durable(p,'jfgame.hub',H=>H&&H.nw&&!H.nw.loop);
    await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await hop(p,'fling');const d3=await D();
    ok(d0.fresh==='loop'&&d0.dots==='iLoop'&&d0.lab==='Loop Island ★ 0/18 · New island!'&&J({...d1,cele:0})===J({...d0,cele:0})&&!d1.cele&&d2.fresh===''&&d2.dots===''&&d2.lab==='Loop Island ★ 0/18'&&d3.dots===''&&!d3.cele&&p._errs.length===0,
      '47d the new island keeps a red dot (and says so to screen readers) across a restart, until you hop there; never again after that',J({d0,d1,d2,d3}));
    await p.context().close();
    // b、c
    const F9={};for(const k of ['r1','r2','r3'])F9[k]={tries:1,wins:1,best:3,fewest:2,replays:0,pops:0};
    const SEED={'jfgame.fling':JSON.stringify({v:3,plays:1,sec:0,rooms:F9,input:{screen:0,jelly:0,key:0}})};const R={};
    for(const [k,act] of [['none',null],['hop',q=>q.click('#iWind')],['road',q=>q.click('#bRoad')],['snd',q=>q.click('#bSnd')],['set',q=>q.click('#bSet')],['lang',q=>q.click('#bLang')],['room',q=>q.click('#cGo')]]){
      const q=await open(b,{width:412,height:915},'',{seed:SEED});await q.click('#bPlay');await toMapReady(q);await q.evaluate(()=>JF.go(3,'fling'));await poll(q,()=>JF.key==='r4'&&JF.state.mode==='stuck');const out=await quickOut(q,ROUTES.r4);
      const c0=await q.evaluate(()=>JI.celeQ.map(c=>c.id+':'+c.kind).join()+' '+JI.hat+' '+JI.fresh.join());await frames(q,3);if(act){await act(q);await frames(q,3);}
      const c1=await q.evaluate(()=>!!JI.cele&&!document.getElementById('fx').classList.contains('hide'));if(k==='room'){await poll(q,()=>JI.flow==='isle');await q.click('#bMap');await toMapReady(q);}else if(k==='road'){await q.click('#rClose');}else if(act&&k!=='hop')await q.keyboard.press('Escape');
      if(k==='none')await poll(q,()=>!JI.cele,null,6000);await poll(q,()=>JI.flow==='map');await frames(q,4);const c2=await q.evaluate(()=>!!JI.cele);R[k]={out,c0,c1,c2,errs:q._errs.length};await q.context().close();}
    ok(Object.values(R).every(r=>r.out&&r.c0==='loop:open leaf loop'&&!r.c2&&!r.errs)&&Object.keys(R).length===7&&Object.keys(R).every(k=>R[k].c1===(k==='none')),
      '47b/c leaving before the clear sheet appears: the map says it once ("New island!", the look is already worn); hopping, opening any panel (Star Road, sound, settings, language) or entering a room ends it, and it is not replayed',J(R));
    // b2. 面板已經說過了才回地圖 → 地圖上不再說一次（小紅點還在）
    {const q=await open(b,{width:412,height:915},'',{seed:SEED});await q.click('#bPlay');await toMapReady(q);await q.evaluate(()=>JF.go(3,'fling'));await poll(q,()=>JF.key==='r4'&&JF.state.mode==='stuck');await route(q,'r4');const said=await gotNew(q);await frames(q,4);
      await q.click('#bMap');const ce=await q.evaluate(()=>new Promise(res=>{const k=[];let n=0;const f=()=>{k.push(JI.flow==='map'&&JI.cele?JI.cele.kind:'');if(++n<40)requestAnimationFrame(f);else res([...new Set(k)].join());};f();}));const z=await q.evaluate(()=>JI.flow+' '+JI.hat+' '+JI.fresh.join());
      ok(said==='New island!:Loop Island|New look: Sprout!'&&ce===''&&z==='map leaf loop'&&q._errs.length===0,'47b2 the clear sheet already said it, then back to the map: the map does not say it again (the red dot stays)',J({said,ce,z}));await q.context().close();}
    // d. 壞掉的 nw
    {const bad=[];for(const v of ['{"v":1,"at":"fling","pick":[],"cleared":{},"unlocked":{"wind":1},"nw":[1],"mapN":10}','{"v":1,"at":"fling","pick":[],"cleared":{},"unlocked":{"wind":1},"nw":"x","mapN":10}','{"v":1,"at":"fling","pick":[],"cleared":{},"unlocked":{"wind":1},"nw":{"door":1,"nope":1},"mapN":10}','{"v":1,"at":"fling","pick":[],"cleared":{},"unlocked":{"wind":1},"mapN":10}']){
        const q=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':v}});await q.click('#bPlay');await toMapReady(q);await frames(q,5);const r=await q.evaluate(()=>[document.querySelectorAll('.isl-btn.new').length,!!JI.cele]);if(r[0]||r[1]||q._errs.length)bad.push([v,r,q._errs[0]]);await q.context().close();}
      ok(!bad.length,'47d a hub record without or with a damaged "new" list: no dots on locked islands, no celebration, no error',J(bad));}
    // e. 版面
    {const bad=[];let n=0;const langs=['en','zh-Hant','zh-Hans','ja','ko','de','fr','es','it','pt-BR','ru'];let i=0;const F=JSON.stringify({v:3,plays:1,sec:0,rooms:{},input:{screen:0,jelly:0,key:0}});
      const CHK=()=>{const W=innerWidth,H=innerHeight,o=[],S=document.getElementById('sheet').getBoundingClientRect(),els=['sTitle','sStars','sInfo','sNew','sRoad','bAgain','bNext'].map(k=>document.getElementById(k)),R=els.map(e=>e.getBoundingClientRect());
        if(S.top<0||S.bottom>H+0.5)o.push('sheet '+Math.round(S.top));els.forEach((e,i)=>{const r=R[i];if(r.left<-0.5||r.right>W+0.5||r.top<S.top||r.bottom>H+0.5)o.push('out '+e.id);if(e.scrollWidth>e.clientWidth+1)o.push('cut '+e.id);});
        for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i],c=R[j];if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1)o.push(els[i].id+'/'+els[j].id);}
        const N=document.getElementById('sNew').getBoundingClientRect();for(const c of document.querySelectorAll('#sNew canvas')){const r=c.getBoundingClientRect();if(r.width<30||r.left<N.left-1||r.right>N.right+1||r.top<N.top-1||r.bottom>N.bottom+1)o.push('picture not in the sheet');
          const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let k=0;for(let i=3;i<d.length;i+=4)if(d[i]>200)k++;if(k<c.width*c.height*0.2)o.push('empty picture');}
        for(const e of document.querySelectorAll('#sNew>div,#sNew span'))if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')o.push('cut '+e.textContent);return {o,t:document.getElementById('sNew').innerText.replace(/\n+/g,' ')};};
      await Promise.all([0,1,2,3].map(async()=>{while(i<langs.length){const l=langs[i++];
        // ★39、風車島過了 3 間 → 過第 4 間三星 ★42：糖果門島（英文最長的島名）＋螺旋槳帽（★42，最長的造型名）
        const seed={'jfgame.fling':JSON.stringify({v:3,plays:1,sec:0,rooms:Object.fromEntries([...SETS.fling,...SETS.wind.slice(0,3),...SETS.cookie.slice(0,4)].map(k=>[k,{tries:1,wins:1,best:3,fewest:2,replays:0,pops:0}])),input:{screen:0,jelly:0,key:0}}),
          'jfgame.hub':JSON.stringify({v:1,at:'fling',opened:1,pick:['fling'],hops:0,cleared:{},unlocked:{loop:1,wind:1,cookie:1,drift:1},mapN:10,g:1,got:{bow:1,leaf:1,party:1,flower:1},seen:{bow:1,leaf:1,party:1,flower:1},hat:''})};
        const q=await open(b,{width:412,height:915},'?lang='+l,{seed});await q.click('#bPlay');await toMapReady(q);await q.evaluate(()=>JF.go(3,'wind'));await poll(q,()=>JF.key==='w2'&&JF.state.mode==='stuck');await route(q,'w2');await q.waitForTimeout(800);
        for(const [w,h] of [[412,915],[280,653],[320,568],[740,360],[1180,820]]){await q.setViewportSize({width:w,height:h});await poll(q,w=>innerWidth===w,w);await frames(q,2);const r=await q.evaluate(CHK);n++;if(r.o.length||(l!=='en'&&/New (look|island)/.test(r.t)))bad.push(l+' '+w+' '+r.o.join(';')+' '+r.t);if(l==='ru'&&w===280||l==='de'&&w===740)await q.screenshot({path:`${OUT}/sheet-new-${l}-${w}.png`});}
        const two=await q.evaluate(()=>document.querySelectorAll('#sNew>div').length);if(two!==2)bad.push(l+' shows '+two+' things');if(q._errs.length)bad.push(l+' '+q._errs[0]);await q.context().close();}}));
      ok(n===55&&!bad.length,'47e clear sheet with a new island AND a new look, 11 languages × 5 screens: everything on screen, nothing cut or overlapping, both pictures drawn inside the sheet',J({n,bad:bad.slice(0,8)}));}
  }

  // 48) 島全破後，卡片的大按鈕帶你去下一座島（jelly 0.24.0）：以前是「從第 1 間再玩一次」——小朋友剛玩完，最大顆的按鈕卻叫他重來
  //     a. 真的點：跳到那座島、卡片換成那座島；島上還有房間沒過、暫停中的島都跟以前一樣（go／cont）；全破的島 1～6 每一格照樣能重玩
  //     b. 去哪一座：石頭路上下一座「開著、還有房間沒過」的島；走到底從頭找；鎖著的不去；全部玩完＝「從第 1 間再玩一次」
  //     c. 11 種語言 × 280／320／412／740×360，十個島名都放得下（大按鈕在卡片裡、字沒被切、≥44）
  {
    const J=o=>JSON.stringify(o),mk=(at,un,open)=>{const FR=v=>({tries:2,wins:1,best:v,fewest:2,replays:0,pops:0}),LR=v=>v?{tries:1,wins:1,best:v,fewest:1,replays:0,loops:3,empty:0,snip:0,spike:0,big:0}:{tries:0,wins:0,best:0,fewest:0,replays:0,loops:0,empty:0,snip:0,spike:0,big:0};
      const S={},full=id=>!un.includes(id),R={};for(const id of ['fling','wind','door','cookie'])if(full(id))SETS[id].forEach(k=>{R[k]=FR(3);});S['jfgame.fling']=J({v:3,plays:7,sec:300,rooms:R,input:{screen:9,jelly:0,key:0},visits:{}});
      for(const id of ['pipe','film'])if(full(id))S['jfgame.'+id]=J({v:3,plays:2,sec:60,rooms:Object.fromEntries(SETS[id].map(k=>[k,FR(3)])),input:{screen:4,jelly:0,key:0},visits:{}});
      for(const id of ['loop','drift','mirror','buddy'])if(full(id))S['jfgame.'+id]=J({v:1,plays:3,sec:90,rooms:[0,1,2,3,4,5].map(()=>LR(3)),input:{touch:5,mouse:2,pen:0}});
      const all={};for(const id of open||ISLES.filter(i=>i!=='fling'))all[id]=1;const cl={};for(const id of ISLES)if(full(id))cl[id]=1;const got={};for(const k of ['bow','leaf','party','flower','prop','crown','gold'])got[k]=1;
      S['jfgame.hub']=J({v:1,at,opened:9,pick:[],hops:9,mapN:10,g:1,cleared:cl,unlocked:all,got,seen:{...got},hat:'crown',fin:1});return S;};
    {
      const p=await open(b,{width:390,height:844},'',{seed:mk('fling',ISLES.filter(i=>i!=='fling'),['wind'])});await p.click('#bPlay');await toMapReady(p);
      const at=()=>p.evaluate(()=>({at:JI.at,flow:JI.flow,isl:document.getElementById('card').dataset.isl,go:document.getElementById('cGo').textContent}));
      const a=await at();await p.waitForTimeout(500);await p.screenshot({path:`${OUT}/next-island.png`});await p.click('#cGo');await poll(p,()=>JI.flow==='map'&&JI.at==='loop'&&!JI.hop);const b1=await at();
      await hop(p,'fling');await p.click('#cRooms button:nth-child(1)');const re=await poll(p,()=>JI.cur==='fling'&&JF.room===0&&JF.flow==='play');await p.click('#bMap');await toMapReady(p);const c=await at();
      ok(a.go==='Loop Island →'&&b1.at==='loop'&&b1.isl==='loop'&&b1.go==='Play room 1'&&!!re&&c.go==='Continue room 1'&&p._errs.length===0,'48a a finished island: the big button hops to the next island (its card shows up, "Play room 1"); finished rooms can still be replayed from their tiles, a paused room still says Continue',J({a,b1,re:!!re,c}));
      await p.context().close();
    }
    {
      const bad=[],seen=[];for(const [at,un,op,want] of [['fling',['wind','buddy'],null,'Windmill Island →'],['wind',['fling','loop','film'],null,'Jelly Film Island →'],['buddy',['loop','door'],null,'Loop Island →'],['loop',['wind','door','cookie','drift','pipe','mirror','film','buddy'],['wind','door','cookie'],'Windmill Island →'],['cookie',[],null,'Play again from room 1'],['door',['door','loop'],null,'Play room 1']]){
        const p=await open(b,{width:390,height:844},'',{seed:mk(at,un,op)});await p.click('#bPlay');await toMapReady(p);const g=await p.evaluate(()=>[JI.at,document.getElementById('cGo').textContent]);seen.push(g.join(':'));if(g[0]!==at||g[1]!==want||p._errs.length)bad.push([at,un,g,want]);await p.context().close();}
      ok(!bad.length&&seen.length===6,'48b which island: the next one along the path that is open and unfinished, wrapping around; everything finished = "Play again from room 1"; an unfinished island keeps "Play room N"',J({bad,seen}));
    }
    {
      let n=0;const bad=[],LL=['en','zh-Hant','zh-Hans','ja','ko','de','fr','es','it','pt-BR','ru'];let li=0;
      await Promise.all([0,1].map(async()=>{while(li<LL.length){const l=LL[li++],p=await open(b,{width:280,height:653},'?lang='+l,{seed:mk('fling',['loop'])});await p.click('#bPlay');await toMapReady(p);
        for(const [w,h] of [[280,653],[320,568],[412,915],[740,360]]){await p.setViewportSize({width:w,height:h});await poll(p,w=>innerWidth===w,w);
          const r=await p.evaluate(ids=>{const go=document.getElementById('cGo'),C=document.getElementById('card').getBoundingClientRect(),nm=k=>JI.i18n.dict[JI.i18n.lang][k],real=go.textContent,o=[];
            if(real!==nm('loop')+' →')o.push('text '+real);
            for(const k of ids){go.textContent=nm(k)+' →';const g=go.getBoundingClientRect(),t=document.createRange();t.selectNodeContents(go);const q=t.getBoundingClientRect();if(g.left<C.left+4||g.right>C.right-4||g.height<44||g.bottom>innerHeight||q.left<g.left+4||q.right>g.right-4||q.height>go.clientHeight||go.scrollWidth>go.clientWidth)o.push(k+' '+go.textContent+' '+Math.round(q.width)+'/'+Math.round(g.width));}
            go.textContent=real;return o;},ISLES);n+=ISLES.length;if(r.length)bad.push(l+' '+w+': '+r.join('; '));}
        if(p._errs.length)bad.push(l+' errs '+p._errs.join());await p.context().close();}}));
      ok(n===440&&!bad.length,'48c the island name + arrow fits the big button: 11 languages × 4 screens × 10 names',J({n,bad:bad.slice(0,8)}));
    }
  }

  // 49) 前一座島過 4 間，才開下一座（jelly 0.25.0；負責人 12/24：「為什麼彈彈島還沒過關，圈圈島就開啟了？」→「改成過 4 間開下一座」）
  //     a. 九座島都照同一條規則：前一座過了 3 間＝鎖著（名牌 🔒 3/4、卡片說去哪一座、進不去、大按鈕帶你去那一座；重玩過關的房間不算新的一間）→
  //        真的把第 4 間玩過關：面板說新的島、地圖上開著＋小紅點、沒有補播；再下一座的名牌從「🔒」變「🔒 0/4」；重新整理還是開著
  //     b. 0.24.0 以前的舊紀錄（沒有 g）：玩過的人圈圈島照樣開著；用星星開的島照樣開著（星星剛好夠、還沒看到地圖的也算）；沒進過任何一間的紀錄＝新規則；
  //        換過一次之後（g＝1）就只看新規則，不會因為星星多了又開島；壞掉的 g 不當機
  //     c. 舊的備份碼：確認畫面說的「開了幾座島」＝救回之後真的開著的
  //     d. 11 種語言 × 280／320／412／740×360：卡片上最長的那句（九座島名都換過）都放得下、不蓋到按鈕；名牌的字沒被切
  {
    const J=o=>JSON.stringify(o),FR={tries:2,wins:1,best:3,fewest:2,replays:0,pops:0},LR=v=>v?{tries:1,wins:1,best:v,fewest:1,replays:0,loops:3,empty:0,snip:0,spike:0,big:0}:{tries:0,wins:0,best:0,fewest:0,replays:0,loops:0,empty:0,snip:0,spike:0,big:0};
    // won＝{島:過了幾間}（從第 1 間開始算，三星）→ 一份紀錄
    const mk=(won,hub)=>{const S={},R={};for(const id of ['fling','wind','door','cookie'])SETS[id].slice(0,won[id]||0).forEach(k=>{R[k]=FR;});if(Object.keys(R).length)S['jfgame.fling']=J({v:3,plays:7,sec:300,rooms:R,input:{screen:9,jelly:0,key:0}});
      for(const id of ['pipe','film'])if(won[id])S['jfgame.'+id]=J({v:3,plays:2,sec:60,rooms:Object.fromEntries(SETS[id].slice(0,won[id]).map(k=>[k,FR])),input:{screen:4,jelly:0,key:0}});
      for(const id of ['loop','drift','mirror','buddy'])if(won[id])S['jfgame.'+id]=J({v:1,plays:3,sec:90,rooms:[0,1,2,3,4,5].map(i=>LR(i<won[id]?3:0)),input:{touch:5,mouse:2,pen:0}});
      const got={};for(const k of ['bow','leaf','party','flower','prop','crown','gold'])got[k]=1;if(hub)S['jfgame.hub']=J({v:1,at:'fling',opened:9,pick:['fling'],hops:9,mapN:10,cleared:{},unlocked:{},got,seen:{...got},hat:'',...hub});return S;};
    const lkd=q=>q.evaluate(()=>JI.layout.ids.filter(i=>JI.locked(i)).join()),pl=(q,id)=>q.evaluate(id=>document.querySelector('.isl-btn[data-isl="'+id+'"] .pill i').textContent,id);
    const BTNID=id=>BTN[id].slice(1);
    // 把一座島的第 4 間真的玩過關（彈系照路線；漂漂島照求解器；圈圈島、鏡子島用滑鼠畫圈）
    const play4=async(q,id)=>{if(SETS[id]){const key=SETS[id][3];await q.evaluate(id=>JF.go(3,id),id);await poll(q,([id,key])=>JI.cur===id&&JF.key===key&&JF.state.mode==='stuck',[id,key]);return !!await route(q,key);}
      await q.evaluate(id=>GL.go(3,id),id);await poll(q,id=>JI.cur===id&&GL.room===3&&GL.flow==='play',id);if(id!=='drift')await q.evaluate(()=>GL.freeze(true));   // 停住再畫：機器忙的時候軟糖會在找到圈法和畫完之間走掉
      if(id==='drift')await driftPlay(q);
      else if(id==='mirror'){for(const [x,y,R] of [[99,144,62.6],[94,354,62.6]]){await mouseCircle(q,x,y,R);await poll(q,()=>!GL.drawing);}}
      else for(let k=0;k<6&&await q.evaluate(()=>GL.state.left>0&&GL.flow==='play');k++){const B=await q.evaluate(B=>{const K=Math.ceil(GL.state.left/Math.max(1,GL.limit-GL.loops));for(let i=0;i<300;i++){const b=eval(B);if(b&&b.ids.length>=K)return b;GL.advance(0.1);}return eval(B);},BEST);if(!B)break;await mouseCircle(q,B.x,B.y,B.R);await poll(q,()=>!GL.drawing);}
      await q.evaluate(()=>GL.freeze(false));return !!await poll(q,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,6000);};
    const NM=await (async()=>{const q=await open(b,{width:412,height:915},'');const d=await q.evaluate(()=>JI.i18n.dict.en);await q.context().close();return d;})();
    // a.
    {let i=1;const out=[];await Promise.all([0,1,2].map(async()=>{while(i<ISLES.length){const k=i++,id=ISLES[k],prev=ISLES[k-1],next=ISLES[k+1],won={},un={};for(let j=0;j<k-1;j++)won[ISLES[j]]=4;won[prev]=3;for(let j=1;j<k;j++)un[ISLES[j]]=1;
        const q=await open(b,{width:412,height:915},'',{seed:mk(won,{unlocked:un,g:1})}),r={id};
        try{await q.click('#bPlay');await toMapReady(q);r.lk0=await lkd(q)===ISLES.slice(k).join();r.pill0=await pl(q,id);r.next0=next?await pl(q,next):'🔒';
          await hop(q,id);r.card=await q.evaluate(()=>document.getElementById('cHow').textContent+'|'+document.getElementById('cGo').textContent);await q.evaluate(id=>{JI.enter(id,0);},id);await frames(q,4);r.in0=await q.evaluate(()=>JI.cur);
          if(r.in0)await q.evaluate(()=>JI.toMap());else{await q.click('#cGo');r.go=!!await poll(q,x=>JI.flow==='map'&&JI.at===x,prev,5000);}
          r.won=await play4(q,prev);r.said=await gotNew(q);await q.click('#bMap');await toMapReady(q);await frames(q,3);
          Object.assign(r,await q.evaluate(([id,bi])=>({lk1:JI.locked(id),fresh:JI.fresh.join(),dot:document.getElementById(bi).classList.contains('new'),cele:!!JI.cele}),[id,BTNID(id)]));r.pill1=await pl(q,id);r.next1=next?await pl(q,next):'';
          await durable(q,'jfgame.hub',new Function('H','return !!H&&!!H.unlocked&&H.unlocked.'+id+'===1'));await q.reload();await poll(q,()=>!!window.JI);await q.click('#bPlay');await toMapReady(q);await frames(q,3);r.lk2=await lkd(q)===ISLES.slice(k+1).join();r.cele2=await q.evaluate(()=>!!JI.cele);
        }catch(e){r.err=String(e).slice(0,160);}
        r.ok=r.lk0&&r.pill0==='🔒 3/4'&&r.next0==='🔒'&&r.card===LOCKHOW(NM[prev],3)+'|Go to '+NM[prev]&&!r.in0&&r.go&&r.won&&r.said==='New island!:'+NM[id]&&!r.lk1&&r.fresh===id&&r.dot&&!r.cele&&r.pill1==='★ 0/18'&&r.next1===(next?'🔒 0/4':'')&&r.lk2&&!r.cele2&&!q._errs.length&&!r.err;
        out.push(r);await q.context().close();}}));
      for(const id of ISLES.slice(1)){const r=out.find(x=>x.id===id);ok(!!r&&r.ok,`49a ${NM[id]}: locked at 3/4 (pill, card, cannot enter, button goes to the island before it); clearing that 4th room opens it on the clear sheet, red dot on the map, the island after it now counts, still open after a restart`,J(r));}}
    // 重玩過關的房間不算新的一間；跳著過的 4 間也算（舊紀錄可能是任何 4 間）
    {const q=await open(b,{width:412,height:915},'',{seed:mk({fling:3},{g:1})});await q.click('#bPlay');await toMapReady(q);for(const key of ['r1','r2']){await q.evaluate(k=>JF.go(k,'fling'),SETS.fling.indexOf(key));await poll(q,key=>JF.key===key&&JF.state.mode==='stuck'&&JF.flow==='play',key);await route(q,key);await q.click('#bMap');await toMapReady(q);}
      const r=await q.evaluate(()=>({lk:JI.locked('loop'),rep:JF.stats().rooms.r1.wins+JF.stats().rooms.r2.wins})),pp=await pl(q,'loop');await q.context().close();
      const S=mk({},{g:1});S['jfgame.fling']=J({v:3,plays:7,sec:300,rooms:{r1:FR,r3:{...FR,best:1},b1:{...FR,best:1},b2:FR},input:{screen:9,jelly:0,key:0}});const z=await open(b,{width:412,height:915},'',{seed:S});await z.click('#bPlay');await toMapReady(z);const r2=await z.evaluate(()=>({lk:JI.locked('loop'),lw:JI.locked('wind'),cele:!!JI.cele,t:JI.total()}));await z.context().close();
      ok(r.lk&&r.rep===4&&pp==='🔒 3/4'&&!r2.lk&&r2.lw&&!r2.cele&&r2.t===8,'49a2 replaying cleared rooms does not count; any four cleared rooms do, however few stars',J({r,pp,r2}));}
    // b. 舊紀錄
    {const T=[   // [名字, 過了幾間, 群島紀錄, 鎖著的島, 要不要慶祝]
        ['0.24.0 player who only tried room 1','{}',{pick:['fling'],got:{},seen:{}},'wind,door,cookie,drift,pipe,mirror,film,buddy',''],
        ['0.24.0 player, 2 rooms of Loop Island','{"loop":2}',{pick:['loop'],got:{bow:1},seen:{bow:1}},'wind,door,cookie,drift,pipe,mirror,film,buddy',''],
        ['0.24.0 player at ★51 with Pipe Island open by stars','{"fling":6,"wind":6,"door":5}',{unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1}},'mirror,film,buddy',''],
        ['0.22.0 player who quit before the map: ★42, stars were enough for Drift Island','{"fling":6,"wind":6,"door":2}',{unlocked:{wind:1,door:1,cookie:1}},'pipe,mirror,film,buddy',''],
        ['0.24.0 record that never entered a room','{}',{pick:[],got:{},seen:{},opened:3},'loop,wind,door,cookie,drift,pipe,mirror,film,buddy',''],
        ['0.25.0 player at ★54: stars alone open nothing','{"fling":6,"loop":3,"wind":6,"door":3}',{unlocked:{loop:1,wind:1,door:1},g:1},'cookie,drift,pipe,mirror,film,buddy',''],
        ['damaged g','{"fling":2}',{g:'x'},'loop,wind,door,cookie,drift,pipe,mirror,film,buddy','']];const res=[];
      for(const [nm,won,hub,want,ce] of T){const q=await open(b,{width:412,height:915},'',{seed:mk(JSON.parse(won),hub)});await q.click('#bPlay');await toMapReady(q);await frames(q,5);const a=await lkd(q),c=await q.evaluate(()=>JI.cele?JI.cele.id:'');
        const g=await q.evaluate(()=>JSON.parse(localStorage.getItem('jfgame.hub')).g);await durable(q,'jfgame.hub',H=>!!H&&!!H.g);await q.reload();await poll(q,()=>!!window.JI);await q.click('#bPlay');await toMapReady(q);await frames(q,5);const a2=await lkd(q);res.push({nm,ok:a===want&&a2===want&&c===ce&&!!g&&!q._errs.length,a,a2,c,g});await q.context().close();}
      ok(res.length===7&&res.every(x=>x.ok),'49b old records keep every island they had open (Loop Island for anyone who has played, islands opened by stars), quietly; an untouched record and every 0.25.0 record follow the new rule; the same after a restart',J(res.filter(x=>!x.ok).length?res.filter(x=>!x.ok):res.map(x=>x.nm)));}
    // c. 舊的備份碼
    {const res=[];for(const [won,hub,n] of [[{loop:2},{pick:['loop']},2],[{fling:6,wind:6,door:5},{unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1}},7],[{fling:6,wind:6,door:2},{unlocked:{wind:1,door:1,cookie:1}},6],[{fling:4,loop:4,wind:1},{g:1,unlocked:{loop:1,wind:1}},3],[{fling:3},{g:1},1]]){
        const src=mk(won,hub),q=await open(b,{width:412,height:915},'');await q.click('#bPlay');await toMapReady(q);const code=JFCODE(src),pr=await q.evaluate(c=>{const r=JI.backup.read(c);return r.ok&&r.progress;},code);
        await q.click('#bSet');await q.click('#kRestore');await q.fill('#kCode',code);await q.click('#kCheck');await poll(q,()=>JI.backup.step==='ask');await q.click('#kYes');await poll(q,()=>JI.backup.step==='done');const now=await q.evaluate(()=>JI.backup.now());res.push({n,pr,now,ok:!!pr&&pr.open===n&&now.open===n&&pr.stars===now.stars&&!q._errs.length});await q.context().close();}
      ok(res.length===5&&res.every(x=>x.ok),'49c backup codes, old and new: "islands open" on the confirm screen is what you really get after restoring',J(res));}
    // d. 版面
    {const bad=[],LL=['en','zh-Hant','zh-Hans','ja','ko','de','fr','es','it','pt-BR','ru'];let li=0,n=0;
      await Promise.all([0,1,2].map(async()=>{while(li<LL.length){const l=LL[li++],p=await open(b,{width:280,height:653},'?lang='+l,{seed:mk({fling:3},{at:'loop',g:1})});await p.click('#bPlay');await toMapReady(p);
        for(const [w,h] of [[280,653],[320,568],[412,915],[740,360]]){await p.setViewportSize({width:w,height:h});await poll(p,w=>innerWidth===w,w);await frames(p,2);
          const r=await p.evaluate(ids=>{const $=i=>document.getElementById(i),D=JI.i18n.dict[JI.i18n.lang],o=[],F=(t,...a)=>t.replace(/\{(\d)\}/g,(m,i)=>a[i]);const how=$('cHow'),go=$('cGo'),h0=how.textContent,g0=go.textContent;
            if(h0!==F(D.lockMsg,D.fling,3,4))o.push('how '+h0);if(g0!==F(D.lockGo,D.fling))o.push('go '+g0);if(/\{|undefined/.test(h0+g0))o.push('hole');
            for(const k of ids){how.textContent=F(D.lockMsg,D[k],3,4);go.textContent=F(D.lockGo,D[k]);const C=$('card').getBoundingClientRect(),H=how.getBoundingClientRect(),G=go.getBoundingClientRect(),N=$('cName').getBoundingClientRect();
              if(H.left<C.left||H.right>C.right||C.top<0||C.bottom>innerHeight+0.5||H.bottom>G.top+0.5&&G.left<H.right&&H.left<G.right&&G.top<H.bottom||N.bottom>H.top+2&&N.top<H.bottom&&N.left<H.right&&H.left<N.right)o.push(k+' how');
              if(G.left<C.left+4||G.right>C.right-4||G.bottom>innerHeight||G.height<44||go.scrollWidth>go.clientWidth||how.scrollWidth>how.clientWidth+1)o.push(k+' go '+Math.round(G.width));}
            how.textContent=h0;go.textContent=g0;for(const e of document.querySelectorAll('.isl-btn .pill i'))if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')o.push('pill '+e.textContent);return o;},ISLES.slice(0,9));n+=9;if(r.length)bad.push(l+' '+w+': '+r.join('; '));
          if(w===280&&(l==='ru'||l==='de')||w===740&&l==='fr')await p.screenshot({path:`${OUT}/locked-${l}-${w}.png`});}
        if(p._errs.length)bad.push(l+' errs '+p._errs.join());await p.context().close();}}));
      ok(n===396&&!bad.length,'49d the locked card in 11 languages × 4 screens × 9 island names: the sentence and the button stay inside the card, nothing cut or overlapping',J({n,bad:bad.slice(0,8)}));}
  }

  // 50) 結尾（jelly 0.28.0；負責人 12/25：「已經獲得了所有的星星，但是好像沒有過關的結尾」）
  //     a. 真的打完第 60 間：過關面板說「新造型：彩虹果凍」→ 完成 → 遊行 10 座島 → 派對 → 繼續玩 → 地圖；面板說過的新造型不再說一次；重新整理不再播
  //     b. 舊紀錄（全破、沒看過）：打開地圖就播，這時才說新造型；星星路多一顆「再看一次」，重看不改造型、不說新造型
  //     c. 還差一顆星（59 間三星、1 間兩星）：不播、沒有重看鈕
  //     d. 點一下跳過（剛開始 0.6 秒不算）、返回鍵一次退一層、播到一半關掉遊戲 → 下次重播、轉螢幕
  //     e. 11 種語言 × 6 種螢幕：面板在畫面裡、按鈕 ≥44、字沒被切；舞台和彩虹不超出、不被面板蓋住
  //     f. 畫面上真的有六色彩虹、十隻不同顏色的果凍；房間裡的彩虹果凍也是六色
  //     g. 減少動態效果＝直接派對；用備份碼救回全破的紀錄＝關掉設定面板才播
  {
    const safe50=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const J=o=>JSON.stringify(o),full=(best,hub)=>{const B=id=>(best||{})[id]||[3,3,3,3,3,3],FR=v=>({tries:3,wins:v?1:0,best:v,fewest:v?2:0,replays:0,pops:0}),LR=v=>({tries:3,wins:v?1:0,best:v,fewest:v?1:0,replays:0,loops:3,empty:0,snip:0,spike:0,big:0});
      const S={},R={};for(const id of ['fling','wind','door','cookie'])SETS[id].forEach((k,i)=>{R[k]=FR(B(id)[i]);});S['jfgame.fling']=J({v:3,plays:7,sec:300,rooms:R,input:{screen:9,jelly:0,key:0},visits:{}});
      for(const id of ['pipe','film'])S['jfgame.'+id]=J({v:3,plays:2,sec:60,rooms:Object.fromEntries(SETS[id].map((k,i)=>[k,FR(B(id)[i])])),input:{screen:4,jelly:0,key:0},visits:{}});
      for(const id of ['loop','drift','mirror','buddy'])S['jfgame.'+id]=J({v:1,plays:3,sec:90,rooms:B(id).map(LR),input:{touch:5,mouse:2,pen:0}});
      const all={},cl={},got={};for(const id of ISLES){if(id!=='fling')all[id]=1;if(B(id).every(v=>v))cl[id]=1;}for(const k of ['bow','leaf','party','flower','prop','crown','gold'])got[k]=1;
      S['jfgame.hub']=J({v:1,at:'wind',opened:9,pick:['fling'],hops:9,mapN:10,g:1,cleared:cl,unlocked:all,got,seen:{...got},hat:'gold',...hub});return S;};
    const F=q=>q.evaluate(()=>({flow:JI.flow,fin:JI.fin&&{n:JI.fin.n,party:JI.fin.party},seen:JI.stats().fin||0,hat:JI.hat,cele:JI.celeQ.length,panel:!document.getElementById('fin').classList.contains('hide')&&!document.getElementById('fin').classList.contains('wait'),
      look:document.getElementById('nLook').textContent,go:document.getElementById('nGo').disabled,hud:getComputedStyle(document.getElementById('hud')).display,card:document.getElementById('card').classList.contains('hide'),isles:document.getElementById('isles').classList.contains('hide')}));
    const party=q=>poll(q,()=>JI.fin&&JI.fin.party&&!document.getElementById('nGo').disabled,null,30000),skip=async q=>{await poll(q,()=>JI.fin&&JI.fin.T>0.65);await q.mouse.click(100,100);return party(q);};
    await safe50('50a the real 60th room',async()=>{
      const p=await open(b,{width:412,height:915},'',{seed:full({film:[3,3,3,3,3,0]},{at:'film'})});await p.click('#bPlay');await toMapReady(p);const f0=await F(p);
      await p.click('#cGo');await poll(p,()=>JF.flow==='play'&&JF.key==='f6'&&JF.state.mode==='stuck');const won=await route(p,'f6');const nw=await gotNew(p);const sheet=await p.evaluate(()=>[JI.total(),JI.hat,document.getElementById('sRoad').textContent]);
      await p.click('#bNext');await poll(p,()=>JI.flow==='fin');const cnt=()=>p.evaluate(()=>{const s=window.JFAUDIO.stats().counts;return [s.star||0,s.jar||0];}),c0=await cnt(),f1=await F(p);
      const ns=await p.evaluate(()=>new Promise(r=>{const o=[],f=()=>{const F=JI.fin;if(!F)return r(o);if(!o.length||o[o.length-1][0]!==F.n)o.push([F.n,+(F.T-(F.n?F.land[F.n-1]:0)).toFixed(2)]);if(F.party)return r(o);requestAnimationFrame(f);};f();}));
      const mid=await F(p);await party(p);const f2=await F(p),c1=await cnt(),txt=await p.evaluate(()=>[...document.querySelectorAll('#fin h2,#fin p,#fin button')].map(e=>e.textContent));await p.screenshot({path:`${OUT}/ending-party.png`});
      await p.click('#nGo');await toMapReady(p);const f3=await F(p),go=await p.evaluate(()=>[document.getElementById('cGo').textContent,JI.at,JI.stats().cleared.film]);
      await durable(p,'jfgame.hub',H=>H&&H.fin===1);await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(300);const f4=await F(p);
      ok(!!f0&&f0.flow==='map'&&!f0.fin&&won&&nw==='New look: Rainbow jelly!'&&sheet[0]===180&&sheet[1]==='rainbow'&&sheet[2]==='Star Road: all looks reached'&&f1.flow==='fin'&&f1.hud==='none'&&f1.card&&f1.isles&&!f1.seen&&!f1.panel&&f1.cele===0
        &&ns.map(x=>x[0]).join()==='0,1,2,3,4,5,6,7,8,9,10'&&mid.seen===1&&f2.panel&&f2.look===''&&txt[0]==='You did it!'&&txt[1].replace(/\u00a0/g,' ')==='10 islands, 60 rooms, 180 stars. All yours!'&&txt[4]==='Keep playing'&&c1[0]-c0[0]===10&&c1[1]-c0[1]===1
        &&f3.flow==='map'&&!f3.fin&&!f3.panel&&f3.hud!=='none'&&!f3.card&&!f3.isles&&f3.cele===0&&go[0]==='Play again from room 1'&&go[1]==='film'&&go[2]===1&&f4.flow==='map'&&!f4.fin&&f4.seen===1&&p._errs.length===0&&p._reqs.length===0,
        '50a really playing the 60th room: the clear sheet gives the rainbow jelly, Finish starts the ending (one note per island, 10 islands, one cheer), the look is not announced twice, Keep playing returns to the map, and it does not play again after a reload',J({f0,won,nw,sheet,f1,ns,mid,f2,txt,c0,c1,f3,go,f4,errs:p._errs}));});
    await safe50('50b old full save',async()=>{
      const p=await open(b,{width:390,height:844},'',{seed:full()});const t0=await p.evaluate(()=>JI.flow);await p.click('#bPlay');await skip(p);const f1=await F(p);await p.keyboard.press('Enter');await toMapReady(p);
      await p.click('#bRoad');const rd=await p.evaluate(()=>{const g=document.getElementById('rFin').getBoundingClientRect();return {vis:g.width>0,h:g.height,txt:document.getElementById('rFin').textContent,lk:document.querySelectorAll('#rLooks button.lk').length,n:document.querySelectorAll('#rLooks button').length,nw:document.getElementById('bRoad').classList.contains('new')};});
      await p.click('#rLooks button[data-look=crown]');await p.click('#rFin');await poll(p,()=>JI.flow==='fin');const f2=await F(p),road=await p.evaluate(()=>JI.road);await skip(p);const f3=await F(p);await p.keyboard.press('Escape');await toMapReady(p);const f4=await F(p);
      const last=await p.evaluate(()=>{const l=JI.looks();return [l[l.length-1].k,l[l.length-1].n,document.getElementById('rN').textContent];});
      ok(t0==='title'&&f1.look==='New look: Rainbow jelly!'&&f1.hat==='rainbow'&&f1.seen===1&&rd.vis&&rd.h>=44&&rd.txt==='Watch the ending'&&rd.lk===0&&rd.n===9&&!rd.nw&&f2.flow==='fin'&&!road&&f2.hat==='crown'&&f3.look===''&&f3.hat==='crown'&&f4.flow==='map'&&f4.hat==='crown'&&last[0]==='rainbow'&&last[2]==='★ '+last[1]+'/'+last[1]&&p._errs.length===0,
        '50b a save that already had every star gets the ending when the map opens (this time it does announce the look); Star Road has "Watch the ending", which keeps the look you wear; the last look needs exactly every star',J({t0,f1,rd,f2,road,f3,f4,last,errs:p._errs}));});
    await safe50('50c one star short',async()=>{const p=await open(b,{width:390,height:844},'',{seed:full({loop:[3,3,2,3,3,3]})});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(400);const f=await F(p);await p.click('#bRoad');
      const r=await p.evaluate(()=>[JI.total(),document.getElementById('rFin').offsetParent===null,document.getElementById('rNext').textContent,document.querySelectorAll('#rLooks button.lk').length]);
      ok(f.flow==='map'&&!f.fin&&!f.seen&&r[0]===179&&r[1]&&r[2]==='Next look at ★ 180 — 1 more ★'&&r[3]===1&&p._errs.length===0,'50c 60 rooms done but 179 stars: no ending, no replay button, Star Road says one more star',J({f,r}));});
    await safe50('50d skip, back, quit, rotate',async()=>{
      const seed=full(),p=await open(b,{width:390,height:844},'',{seed});await p.click('#bPlay');await poll(p,()=>JI.flow==='fin');
      const early=await p.evaluate(()=>{const T=JI.fin.T;JI.finTap();return [T,JI.fin.party];});await poll(p,()=>JI.fin.T>1.2);await durable(p,'jfgame.hub',H=>H&&H.hat==='rainbow'&&!H.fin);await p.reload();await poll(p,()=>!!window.JI);const s1=await p.evaluate(()=>JI.stats().fin||0);
      await p.click('#bPlay');const again=!!await poll(p,()=>JI.flow==='fin'&&JI.fin.T>0.7);
      const refuse=await p.evaluate(()=>{const at=JI.at;JI.hopTo('fling');JI.openRoad();JI.openSet();JI.openSnd();JI.openLang();JI.enter('fling',0);return [JI.at===at,JI.flow,JI.modal];});
      const b1=await p.evaluate(()=>[JI.goBack(),JI.flow,JI.fin.party]),b2=await p.evaluate(()=>[JI.goBack(),JI.flow]);await party(p);   // 剛跳出來的 0.45 秒：按返回不算
      const g=[];for(const [w,h] of [[844,390],[390,844]]){await p.setViewportSize({width:w,height:h});await poll(p,w=>innerWidth===w&&JI.layout.VW===w,w);await frames(p,3);g.push(await p.evaluate(()=>{const s=JI.fin.stage,f=document.getElementById('fin').getBoundingClientRect(),W=innerWidth>innerHeight*1.15;const c=document.getElementById('cv'),k=c.width/innerWidth;let red=0;for(const a of [1.3,1.4,1.5,1.6,1.7]){const d=c.getContext('2d').getImageData(Math.round((s.x+Math.cos(a*Math.PI)*s.S*1.16)*k),Math.round((s.y-s.S*0.05+Math.sin(a*Math.PI)*s.S*1.16)*k),1,1).data;if(Math.abs(d[0]-255)+Math.abs(d[1]-111)+Math.abs(d[2]-125)<24)red++;}
          return [W?s.w<=f.left+1:s.h<=f.top+1,s.x-s.S*1.16>=-1,s.x+s.S*1.16<=s.w+1,s.S>60,red>=3];}).then(a=>a.every(Boolean)));}   // red：轉完以後彩虹真的畫在新的位置（派對的背景是存成一張圖的，要重畫）
      const b3=await p.evaluate(()=>[JI.goBack(),JI.flow,JI.stats().fin]);const b4=await p.evaluate(()=>JI.goBack());await p.waitForTimeout(800);const b5=await p.evaluate(()=>JI.goBack());
      ok(early[0]<0.6&&!early[1]&&s1===0&&again&&refuse[0]&&refuse[1]==='fin'&&!refuse[2]&&b1[0]&&b1[1]==='fin'&&b1[2]&&b2[0]&&b2[1]==='fin'&&g.every(Boolean)&&b3[0]&&b3[1]==='map'&&b3[2]===1&&b4===true&&b5===false&&p._errs.length===0,
        '50d a tap in the first 0.6 s does nothing; quitting half-way plays it again next time; nothing else opens during it; Back goes parade → party → map → leave the app; rotating keeps the stage beside the panel and redraws the rainbow there',J({early,s1,again,refuse,b1,b2,g,b3,b4,b5,errs:p._errs}));});
    await safe50('50e layout',async()=>{
      let n=0;const bad=[],LL=['en','zh-Hant','zh-Hans','ja','ko','de','fr','es','it','pt-BR','ru'];let li=0;
      await Promise.all([0,1,2].map(async()=>{while(li<LL.length){const l=LL[li++],p=await open(b,{width:280,height:653},'?lang='+l,{seed:full()});await p.click('#bPlay');await skip(p);
        for(const [w,h] of [[280,653],[320,568],[412,915],[820,1180],[740,360],[915,412]]){await p.setViewportSize({width:w,height:h});await poll(p,w=>innerWidth===w&&JI.layout.VW===w,w);await frames(p,2);n++;
          const r=await p.evaluate(()=>{const o=[],E=document.getElementById('fin'),f=E.getBoundingClientRect(),s=JI.fin.stage,W=innerWidth>innerHeight*1.15,txt=[...E.querySelectorAll('h2,p,button')].filter(e=>e.textContent);
            if(txt.length!==5)o.push('texts '+txt.length);if(/\{\d\}|undefined/.test(E.textContent))o.push('hole '+E.textContent);
            if(f.left<-1||f.right>innerWidth+1||f.top<-1||f.bottom>innerHeight+1||E.scrollHeight>E.clientHeight+1)o.push('panel '+[f.left,f.top,f.right,f.bottom,E.scrollHeight-E.clientHeight].map(Math.round));
            for(const e of txt){const t=document.createRange();t.selectNodeContents(e);const q=t.getBoundingClientRect(),g=e.getBoundingClientRect();if(q.left<f.left+4||q.right>f.right-4||q.bottom>innerHeight||q.right>g.right+1||q.left<g.left-1)o.push((e.id)+' '+Math.round(q.width)+'/'+Math.round(g.width));}
            const g=document.getElementById('nGo').getBoundingClientRect();if(g.height<44||g.bottom>innerHeight)o.push('button '+Math.round(g.height));
            if(s.x-s.S*1.16<-1||s.x+s.S*1.16>s.w+1||s.y-s.S*1.21<-1||s.y+s.S*1.04>s.h+2||(W?s.w>f.left+1:s.h>f.top+1)||s.S*0.135<11)o.push('stage '+J2(s));return o;function J2(x){return JSON.stringify(x);}});
          if(r.length)bad.push(l+' '+w+': '+r.join('; '));}
        if(l==='de'||l==='zh-Hant'){await p.screenshot({path:`${OUT}/ending-${l}.png`});}
        await p.setViewportSize({width:320,height:568});await p.keyboard.press('Escape');await toMapReady(p);
        for(const [w,h] of [[280,653],[412,915],[740,360]]){await p.setViewportSize({width:w,height:h});await poll(p,w=>innerWidth===w,w);await p.evaluate(()=>{JI.closeRoad();JI.openRoad();});n++;
          const r=await p.evaluate(()=>{const o=[],B=document.querySelector('#road .box'),x=B.getBoundingClientRect();if(B.scrollWidth>B.clientWidth+1)o.push('road wide');for(const i of ['rFin','rClose']){const e=document.getElementById(i);e.scrollIntoView({block:'nearest'});const g=e.getBoundingClientRect(),t=document.createRange();t.selectNodeContents(e);const q=t.getBoundingClientRect();
            if(g.height<44||g.left<x.left||g.right>x.right||g.bottom>innerHeight||q.left<g.left+2||q.right>g.right-2)o.push(i+' '+Math.round(q.width)+'/'+Math.round(g.width));}
            for(const e of document.querySelectorAll('#rLooks b'))if(e.scrollWidth>e.clientWidth+1)o.push('look '+e.textContent);return o;});
          if(r.length)bad.push(l+' road '+w+': '+r.join('; '));}
        if(p._errs.length)bad.push(l+' errs '+p._errs.join());await p.context().close();}}));
      ok(n===99&&!bad.length,'50e 11 languages × 6 screens: the ending panel fits, no text is cut, the button is ≥44 and on screen, the stage and rainbow stay clear of the panel; 11 × 3: Star Road with its new button and 9 looks fits',J({n,bad:bad.slice(0,8)}));});
    await safe50('50f pixels',async()=>{
      const RB=[[255,111,125],[255,179,71],[255,228,92],[127,224,138],[92,198,255],[181,140,255]],near=(d,i,c,t)=>Math.abs(d[i]-c[0])<=t&&Math.abs(d[i+1]-c[1])<=t&&Math.abs(d[i+2]-c[2])<=t;
      const p=await open(b,{width:412,height:915},'',{seed:full()});await p.click('#bPlay');await skip(p);await p.waitForTimeout(300);
      const r=await p.evaluate(RB=>{const c=document.getElementById('cv'),x=c.getContext('2d'),s=JI.fin.stage,k=c.width/innerWidth,w=s.S*0.085,hit=RB.map(()=>0);
        for(let i=0;i<6;i++)for(let a=1.2;a<1.8;a+=0.05){const R=s.S*1.16-i*w,d=x.getImageData(Math.round((s.x+Math.cos(a*Math.PI)*R)*k),Math.round((s.y-s.S*0.05+Math.sin(a*Math.PI)*R)*k),1,1).data;if(Math.abs(d[0]-RB[i][0])+Math.abs(d[1]-RB[i][1])+Math.abs(d[2]-RB[i][2])<24)hit[i]++;}
        const PAL=['#ff8fc0','#3fd6a0','#62c4ff','#ff9a3d','#f2c14a','#7f8df6','#86d95a','#d79be0','#cfdc3c','#ff7a6b'].map(h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))),q=x.getImageData(0,Math.round((s.y-s.S*0.7)*k),c.width,Math.round(s.S*1.6*k)).data,cnt=PAL.map(()=>0);
        for(let i=0;i<q.length;i+=4)PAL.forEach((c,j)=>{if(Math.abs(q[i]-c[0])+Math.abs(q[i+1]-c[1])+Math.abs(q[i+2]-c[2])<14)cnt[j]++;});return {hit,cnt};},RB);
      await p.keyboard.press('Escape');await toMapReady(p);await p.evaluate(()=>JI.enter('fling',0));await poll(p,()=>JF.flow==='play'&&JF.state.mode==='stuck');await p.waitForTimeout(400);
      const j=await p.evaluate(()=>{const l=JF.layout,s=JF.state,r=JFCORE.R*l.SC,X=l.RX+s.x*l.SC,Y=l.RY+s.y*l.SC,c=document.getElementById('cv'),k=c.width/innerWidth,d=c.getContext('2d').getImageData(Math.round((X-r)*k),Math.round((Y-r)*k),Math.round(2*r*k),Math.round(2*r*k)).data,H=new Set();
        for(let i=0;i<d.length;i+=4){const a=Math.max(d[i],d[i+1],d[i+2]),m=Math.min(d[i],d[i+1],d[i+2]);if(a-m<70)continue;let h=a===d[i]?((d[i+1]-d[i+2])/(a-m)+6)%6:a===d[i+1]?(d[i+2]-d[i])/(a-m)+2:(d[i]-d[i+1])/(a-m)+4;H.add(Math.floor(h*2));}return {hues:H.size,hat:JI.hat};});
      ok(r.hit.every((n,i)=>n>=(i<5?8:3))&&r.cnt.every(n=>n>=12)&&j.hat==='rainbow'&&j.hues>=7&&p._errs.length===0,'50f on the canvas: all 6 rainbow colours on the arch (the innermost one is partly behind the island), all 10 friends in their own colour, and the jelly inside a room is really rainbow (≥7 of 12 hues)',J({r,j,errs:p._errs}));});
    await safe50('50h last star in a middle room',async()=>{
      const out=[];for(const [id,best] of [['fling',[2,3,3,3,3,3]],['loop',[2,3,3,3,3,3]]]){
        const p=await open(b,{width:412,height:915},'',{seed:full({[id]:best},{at:id})});await p.click('#bPlay');await toMapReady(p);const n0=await p.evaluate(()=>JI.total());await p.evaluate(id=>JI.enter(id,0),id);
        if(id==='fling'){await poll(p,()=>JF.flow==='play'&&JF.state.mode==='stuck');await route(p,'r1');}
        else{await poll(p,()=>GL.flow==='play');await p.evaluate(()=>GL.freeze(true));for(let k=0;k<6&&await p.evaluate(()=>GL.state.left>0&&GL.flow==='play');k++){const B=await p.evaluate(B=>{for(let i=0;i<300;i++){const b=eval(B);if(b&&b.ids.length>=GL.state.left)return b;GL.advance(0.1);}return eval(B);},BEST);if(!B)break;await mouseCircle(p,B.x,B.y,B.R);await poll(p,()=>!GL.drawing);}await p.evaluate(()=>GL.freeze(false));}
        await poll(p,()=>!document.getElementById('sheet').classList.contains('hide'),null,9000);const s=await p.evaluate(()=>[JI.total(),document.getElementById('bNext').textContent,JI.hat]);
        await p.click('#bNext');await p.waitForTimeout(100);const f=await p.evaluate(()=>[JI.flow,document.getElementById('sheet').classList.contains('hide')]);if(f[0]==='fin'){await skip(p);await p.click('#nGo');await toMapReady(p);}
        await p.evaluate(id=>JI.enter(id,0),id);await p.waitForTimeout(200);out.push([id,n0,...s,...f,await p.evaluate(()=>[JI.flow,JI.total()]),p._errs.length]);await p.context().close();}
      ok(out.length===2&&out.every(o=>o[1]===179&&o[2]===180&&o[3]==='Finish'&&o[4]==='rainbow'&&o[5]==='fin'&&o[6]&&o[7][0]==='isle'&&o[8]===0),'50h the last star collected by going back to room 1 (jar type and loop type): the button says Finish, not Next, and goes straight to the ending; afterwards rooms can be played again',J(out));});
    await safe50('50g reduced motion, restore',async()=>{
      const p=await open(b,{width:390,height:844},'',{seed:full()});await p.emulateMedia({reducedMotion:'reduce'});await p.click('#bPlay');const f=await poll(p,()=>JI.fin&&{T:JI.fin.T,party:JI.fin.party});await party(p);await p.click('#nGo');await toMapReady(p);const code=await p.evaluate(()=>JI.backup.make().code);
      const c2=await p.evaluate(()=>{const h=JSON.parse(localStorage.getItem('jfgame.hub'));delete h.fin;localStorage.setItem('jfgame.hub',JSON.stringify(h));const c=JI.backup.make().code;return c;});
      const go=async(c,q)=>{await q.click('#bPlay');await toMapReady(q);await q.click('#bSet');await q.click('#kRestore');await q.fill('#kCode',c);await q.click('#kCheck');await q.click('#kYes');await poll(q,()=>JI.backup.step==='done');await q.waitForTimeout(300);const a=await F(q);await q.click('#kClose');await q.waitForTimeout(300);return [a.flow,a.seen,(await F(q)).flow,await q.evaluate(()=>[JI.total(),document.getElementById('set').classList.contains('hide'),document.getElementById('hud').inert])];};
      const q1=await open(b,{width:390,height:844},''),r1=await go(code,q1),q2=await open(b,{width:390,height:844},''),r2=await go(c2,q2);
      ok(f.party&&r1[0]==='map'&&r1[1]===1&&r1[2]==='map'&&r1[3][0]===180&&r2[0]==='map'&&r2[1]===0&&r2[2]==='fin'&&r2[3][1]&&!r2[3][2]&&[p,q1,q2].every(x=>!x._errs.length),
        '50g reduced motion goes straight to the party; a restored code that has seen the ending does not replay it, one that has not plays it only after the settings panel is closed',J({f,r1,r2,errs:[p._errs,q1._errs,q2._errs]}));});
  }
  // 10) 效能（CPU 節流 4 倍、dsf 1）：地圖上（浪花＋英雄在六座島之間跳（0.9.0 起含漂漂島；地圖會捲，目的地不在畫面裡就先 JI.camTo 過去），戴著會轉的螺旋槳帽）；兩種島各畫一次最重的情況
  //     0.11.0：加鏡子島 mi6（兩面鏡子、畫線時 3 條雙胞胎線）；0.12.0：加果凍膜島 f6（三片膜、拉著不放時預覽線穿過膜）；0.13.0：加手牽手島 bu6（4 條糖繩、預覽拆開一組時糖繩拉直＋閃）
  if(process.env.SKIP_PERF)console.log('SKIP perf (parallel run)');else{
    const p=await open(b,{width:412,height:915},'?dev=1',{unlock:true,init:`try{if(!sessionStorage.getItem('hat')){sessionStorage.setItem('hat','1');const H=JSON.parse(localStorage.getItem('jfgame.hub'));H.got={prop:1};H.seen={prop:1};H.hat='prop';localStorage.setItem('jfgame.hub',JSON.stringify(H));}}catch(e){}`});
    await p.click('#bPlay');await toMapReady(p);
    const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>JI.perfReset());
    const t0=Date.now();let k=0;while(Date.now()-t0<3500){const id=['loop','wind','door','cookie','drift','fling'][k++%6];await p.evaluate(id=>{const q=JI.layout.pos[id],c=JI.cam,IR=JI.layout.IR;if(!(q&&q.y-IR>=c.top&&q.y+IR+24<=c.bottom))JI.camTo(id);},id);await p.click(BTN[id]).catch(()=>{});await p.waitForTimeout(450);}
    const w=await p.evaluate(()=>JI.perfWindow());await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    ok(w.fps>=30&&w.jsMean<8&&(await p.evaluate(()=>JI.hat))==='prop','CPU x4 map with hops, dsf 1',JSON.stringify({fps:+w.fps.toFixed(0),jsMean:+w.jsMean.toFixed(2),jsP95:+w.jsP95.toFixed(2),frames:w.frames}));
    // 0.8.0：地圖可以捲動——10 格（?dev=1&slots=10 的佔位島）上下拖曳捲動、放手有慣性（每幀貼世界圖層＋畫面大小的海）
    {const q=await open(b,{width:412,height:915},'?dev=1&slots=10',{unlock:true});await q.click('#bPlay');await toMapReady(q);
      const cq=await q.context().newCDPSession(q),mx=await q.evaluate(()=>JI.cam.max);
      const sea=await q.evaluate(()=>{const cv=document.getElementById('cv');for(let y=JI.cam.top+40;y<JI.cam.bottom-40;y+=6)for(const x of [innerWidth/2,innerWidth/2-24,innerWidth/2+24])if(document.elementFromPoint(x,y)===cv)return {x,y};return null;});
      await cq.send('Emulation.setCPUThrottlingRate',{rate:4});await q.evaluate(()=>JI.perfReset());
      const ys=[];let d=0;const t4=Date.now();
      while(sea&&Date.now()-t4<3500){await q.mouse.move(sea.x,sea.y);await q.mouse.down();for(let i=1;i<=12;i++){await q.mouse.move(sea.x,sea.y+(d%2?1:-1)*i*14);await q.waitForTimeout(16);}await q.mouse.up();await q.waitForTimeout(120);ys.push(Math.round(await q.evaluate(()=>JI.cam.y)));d++;}
      const sw=await q.evaluate(()=>JI.perfWindow());await cq.send('Emulation.setCPUThrottlingRate',{rate:1});
      const span=ys.length?Math.max(...ys)-Math.min(0,...ys):0;   // 真的有捲：拖上去再拖下來，鏡頭走過的範圍（一開始在 0）
      ok(!!sea&&mx>200&&span>=100&&sw.fps>=30&&sw.jsMean<8,'CPU x4 map, 10 slots, drag scrolling, dsf 1',JSON.stringify({fps:+sw.fps.toFixed(0),jsMean:+sw.jsMean.toFixed(2),jsP95:+sw.jsP95.toFixed(2),frames:sw.frames,max:mx,camYs:ys,span,drags:d}));
      await q.context().close();}
    // 0.28.0：結尾——遊行一段、派對一段（十一隻果凍＋彩虹＋光芒＋彩花，整個畫面都在動）
    {const q=await open(b,{width:412,height:915},'?dev=1',{unlock:true});await q.click('#bPlay');await toMapReady(q);await q.waitForTimeout(400);const cq=await q.context().newCDPSession(q);await cq.send('Emulation.setCPUThrottlingRate',{rate:4});
      await q.evaluate(()=>{JI.finale();JI.perfReset();});await q.waitForTimeout(3500);const pa=await q.evaluate(()=>[JI.perfWindow(),JI.fin.n,JI.fin.party]);await q.evaluate(()=>JI.finTap());await q.waitForTimeout(500);await q.evaluate(()=>JI.perfReset());await q.waitForTimeout(3500);
      const pb=await q.evaluate(()=>[JI.perfWindow(),JI.fin.n,JI.fin.party]);await cq.send('Emulation.setCPUThrottlingRate',{rate:1});const z=v=>({fps:+v[0].fps.toFixed(0),jsMean:+v[0].jsMean.toFixed(2),jsP95:+v[0].jsP95.toFixed(2),n:v[1],party:v[2]});
      ok(pa[0].fps>=30&&pa[0].jsMean<8&&pa[1]>=4&&!pa[2]&&pb[0].fps>=30&&pb[0].jsMean<8&&pb[2],'CPU x4 ending: parade and party, dsf 1',JSON.stringify({parade:z(pa),party:z(pb)}));await q.context().close();}
    // 圈圈島：先畫好一條很長的 8 字形（最壞情況）再節流量
    await toMapReady(p);await hop(p,'loop');await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');
    const P=[];for(let i=0;i<=120;i++){const s=i/120*Math.PI*2;P.push(await p.evaluate(([x,y])=>GL.toScreen(x,y),[180+85*Math.sin(s),240+45*Math.sin(2*s)]));}
    await p.mouse.move(P[0].x,P[0].y);await p.mouse.down();for(const q of P.slice(1))await p.mouse.move(q.x,q.y);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>GL.perfReset());
    const e=P[P.length-1];let m=0;const t1=Date.now();while(Date.now()-t1<3000){m++;await p.mouse.move(e.x+(m%2?5:-5),e.y+(m%3)*3);await p.waitForTimeout(16);}
    const r=await p.evaluate(()=>({w:GL.perfWindow(),pts:GL.line?GL.line.pts.length:0}));await p.mouse.up();await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    ok(r.w.fps>=30&&r.w.jsMean<8&&r.pts>=100,'CPU x4 loop island, long figure-8 line, dsf 1',JSON.stringify({fps:+r.w.fps.toFixed(0),jsMean:+r.w.jsMean.toFixed(2),jsP95:+r.w.jsP95.toFixed(2),pts:r.pts}));
    // 彈彈島：拉著不放（每幀算預覽線）
    await p.click('#bMap');await toMapReady(p);await hop(p,'fling');await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.state.mode==='stuck');
    const L=await p.evaluate(()=>JF.layout);await p.mouse.move(L.DRAG.x,L.DRAG.y);await p.mouse.down();
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>JF.perfReset());
    let n=0;const t2=Date.now();while(Date.now()-t2<3000){n++;const a=n/10;await p.mouse.move(L.DRAG.x-60*Math.cos(a),L.DRAG.y+90+40*Math.sin(a));await p.waitForTimeout(16);}
    const fw=await p.evaluate(()=>JF.perfWindow());await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});await p.mouse.up();
    ok(fw.fps>=30&&fw.jsMean<8,'CPU x4 fling island, pulling with preview, dsf 1',JSON.stringify({fps:+fw.fps.toFixed(0),jsMean:+fw.jsMean.toFixed(2),jsP95:+fw.jsP95.toFixed(2)}));
    // 風（每幀畫氣流線、預覽線也要算風）最多的 r7（風車島第 3 間）；風＋開關＋門＋棉花糖全部都有的 r12（糖果門島第 6 間）；兩台風扇的 w3（風車島第 6 間）；餅乾最多的 c6（餅乾島第 6 間，0.7.0 起）
    //   0.10.0：管子最多的 p6（糖管島第 6 間：兩根管子＋餅乾＋流向箭頭，預覽線穿過管子）
    //   0.12.0：膜最多的 f6（果凍膜島第 6 間：三片膜＋每片的箭頭與黏黏的邊＋開關＋門＋棉花糖，預覽線穿過膜）
    for(const [id,ri,key] of [['wind',2,'r7'],['door',5,'r12'],['wind',5,'w3'],['cookie',5,'c6'],['pipe',5,'p6'],['film',5,'f6']]){
      await p.evaluate(([ri,id])=>JF.go(ri,id),[ri,id]);await poll(p,key=>JF.key===key&&JF.state.mode==='stuck',key);
      await p.mouse.move(L.DRAG.x,L.DRAG.y);await p.mouse.down();
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>JF.perfReset());
      let n2=0;const t3=Date.now();while(Date.now()-t3<3000){n2++;const a=n2/10;await p.mouse.move(L.DRAG.x+50*Math.cos(a),L.DRAG.y+90+40*Math.sin(a));await p.waitForTimeout(16);}
      const w2=await p.evaluate(()=>JF.perfWindow());await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});await p.mouse.up();
      ok(w2.fps>=30&&w2.jsMean<8,`CPU x4 ${id} room ${ri+1} (${key}), pulling with preview, dsf 1`,JSON.stringify({fps:+w2.fps.toFixed(0),jsMean:+w2.jsMean.toFixed(2),jsP95:+w2.jsP95.toFixed(2),prev:+w2.prevMean.toFixed(2)}));
    }
    // 0.9.0 漂漂島：水道＋漩渦＋會動的箭頭最多的 dr6（0.19.0：停著的時候最重——箭頭＋漩渦＋9 條預告的小泡泡；水流的時候不畫預告）
    await p.evaluate(()=>GL.go(5,'drift'));await poll(p,()=>JI.cur==='drift'&&GL.key==='dr6'&&GL.flow==='play');
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>GL.perfReset());await p.waitForTimeout(3000);
    const dw=await p.evaluate(()=>GL.perfWindow());await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    ok(dw.fps>=30&&dw.jsMean<8,'CPU x4 drift room 6 (dr6), arrows and preview bubbles, dsf 1',JSON.stringify({fps:+dw.fps.toFixed(0),jsMean:+dw.jsMean.toFixed(2),jsP95:+dw.jsP95.toFixed(2)}));
    // 0.11.0 鏡子島：兩面鏡子的 mi6（一條線＝4 個圈：每幀畫自己的線＋3 條雙胞胎線＋預覽＋鏡子上的小星星），畫著一條長長的弧不放、筆尖一直動
    await p.evaluate(()=>GL.go(5,'mirror'));await poll(p,()=>JI.cur==='mirror'&&GL.key==='mi6'&&GL.flow==='play');
    const MP=[];for(let i=0;i<=60;i++){const s=i/60*Math.PI*2*0.85;MP.push(await p.evaluate(([x,y])=>GL.toScreen(x,y),[96+58*Math.cos(s),116+58*Math.sin(s)]));}
    await p.mouse.move(MP[0].x,MP[0].y);await p.mouse.down();for(const q of MP.slice(1))await p.mouse.move(q.x,q.y);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>GL.perfReset());
    const me=MP[MP.length-1];let mm=0;const t5=Date.now();while(Date.now()-t5<3000){mm++;await p.mouse.move(me.x+(mm%2?4:-4),me.y+(mm%3)*2);await p.waitForTimeout(16);}
    const mw=await p.evaluate(()=>({w:GL.perfWindow(),tw:GL.mirror.twins,pts:GL.line?GL.line.pts.length:0}));await p.mouse.up();await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    ok(mw.w.fps>=30&&mw.w.jsMean<8&&mw.tw===3&&mw.pts>=30,'CPU x4 mirror room 6 (mi6), drawing with 3 twin lines, dsf 1',JSON.stringify({fps:+mw.w.fps.toFixed(0),jsMean:+mw.w.jsMean.toFixed(2),jsP95:+mw.w.jsP95.toFixed(2),twins:mw.tw,pts:mw.pts}));
    // 0.13.0 手牽手島：糖繩最多的 bu6（9 隻、3 組、4 條糖繩＋2 顆刺），畫著一條圈住三隻一串裡的兩隻（2、3）的弧不放、筆尖一直動 → 預覽一直是「被拉住」、那一組的 2 條糖繩拉直＋閃
    await p.evaluate(()=>GL.go(5,'buddy'));await poll(p,()=>JI.cur==='buddy'&&GL.key==='bu6'&&GL.flow==='play');
    const BP=[];for(let i=0;i<=60;i++){const s=i/60*Math.PI*2*0.85;BP.push(await p.evaluate(([x,y])=>GL.toScreen(x,y),[275+55*Math.cos(s),205+55*Math.sin(s)]));}
    await p.mouse.move(BP[0].x,BP[0].y);await p.mouse.down();for(const q of BP.slice(1))await p.mouse.move(q.x,q.y);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>GL.perfReset());
    const be=BP[BP.length-1];let bm=0,taut=0;const t6=Date.now();while(Date.now()-t6<3000){bm++;await p.mouse.move(be.x+(bm%2?4:-4),be.y+(bm%3)*2);await p.waitForTimeout(16);if(bm%20===0)taut=Math.max(taut,await p.evaluate(()=>GL.buddy.taut));}
    const bw=await p.evaluate(()=>({w:GL.perfWindow(),bud:GL.buddy,pv:GL.preview&&GL.preview.why,pts:GL.line?GL.line.pts.length:0}));await p.mouse.up();await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    ok(bw.w.fps>=30&&bw.w.jsMean<8&&bw.bud.ropes===4&&Math.max(taut,bw.bud.taut)===2&&bw.pv==='held'&&bw.pts>=30,'CPU x4 buddy room 6 (bu6), drawing a loop that splits a group (4 ropes, 2 pulled straight), dsf 1',JSON.stringify({fps:+bw.w.fps.toFixed(0),jsMean:+bw.w.jsMean.toFixed(2),jsP95:+bw.w.jsP95.toFixed(2),bud:bw.bud,taut,pv:bw.pv,pts:bw.pts}));
    await p.context().close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed${fail?' → '+fails.join(' | '):''}`);
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
