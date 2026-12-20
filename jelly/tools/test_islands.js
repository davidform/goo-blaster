// 《果凍彈彈》正式版的瀏覽器測試：真的開 Chromium 跑遊戲（從試玩版⑤的測試搬過來）。
// 用法：node tools/test_islands.js [輸出資料夾]　（逐項印 PASS/FAIL，最後一行是總結；有 FAIL 就回傳非 0；SKIP_PERF=1 跳過效能）
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const BUILD=fs.readFileSync(path.join(__dirname,'..','hub.js.part'),'utf8').match(/const BUILD='([^']+)'/)[1];   // 標題畫面要顯示的版本號
const HTML='file://'+path.resolve(__dirname,'..','index.html');
const OUT=process.argv[2]||'/tmp/ji-test';fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'blank.html'),'<!DOCTYPE html><title>blank</title>');
// 彈系三座島的三星路線（角度°、力道），用房間的 key 存——r1～r4 跟 proto/jelly-fling/tools/test_proto.js 同一組；
// r5～r12（試玩版④）、b1／b2／w1／w2／w3／d1（試玩版⑤）來自 tools/design.js solve 的 exampleAll
const ROUTES={r1:[[272,0.9],[280,0.72]],r2:[[296,0.78],[248,0.66]],r3:[[284,0.72],[252,0.54],[312,0.54]],r4:[[272,0.78],[240,0.66]],
  r5:[[285,0.64],[48,0.48]],r6:[[0,1],[87,0.96]],r7:[[288,0.96],[114,0.88],[276,0.64]],r8:[[267,0.84],[294,0.56]],r9:[[273,0.8],[285,0.88],[198,0.96],[54,0.64]],
  r10:[[255,0.96],[141,0.4],[306,0.88],[258,0.52]],r11:[[0,0.12],[282,0.92],[231,0.72],[39,0.32]],r12:[[300,0.68],[237,0.96],[258,0.72]],
  b1:[[0,0.24],[285,0.8],[183,0.96],[273,0.96]],b2:[[219,0.96],[252,0.44]],w1:[[270,0.68],[21,0.68],[312,0.6]],w2:[[330,0.8],[171,0.36],[300,0.76]],
  w3:[[177,0.12],[108,0.64],[300,0.96]],d1:[[0,0.24],[267,0.72],[300,0.64],[195,0.32]],
  // 餅乾島（0.7.0，關卡設計組 isle5-routes.json：tools/design.js solve 的 exampleAll，DEPTH=6）
  c1:[[273,0.84],[315,1],[273,0.64]],c2:[[276,0.88],[135,0.84],[282,0.72]],c3:[[0,0.68],[291,0.8],[249,0.56]],c4:[[243,0.88],[285,0.64],[207,1],[27,0.12]],
  c5:[[0,1],[228,0.92],[0,0.12],[27,0.76]],c6:[[216,0.28],[9,0.92],[114,0.24],[18,0.48],[240,0.12]]};
const SETS={fling:['r1','r2','r3','r4','b1','b2'],wind:['r5','r6','r7','w2','w1','w3'],door:['r8','r9','d1','r10','r11','r12'],cookie:['c1','c2','c3','c4','c5','c6']};
const ISLES=['fling','loop','wind','door','cookie'],BTN={fling:'#iFling',loop:'#iLoop',wind:'#iWind',door:'#iDoor',cookie:'#iCookie'};
// 已經打開全部島的群島紀錄（只在這個分頁第一次載入時放進去，重新整理不會蓋掉）
const UNLOCK=`try{if(!sessionStorage.getItem('ul')){sessionStorage.setItem('ul','1');localStorage.setItem('jfgame.hub',JSON.stringify({v:1,at:'fling',opened:0,pick:[],hops:0,cleared:{},unlocked:{wind:1,door:1,cookie:1}}));}}catch(e){}`;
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
async function hop(p,id){if(await p.evaluate(()=>JI.at)===id)return true;await p.click(BTN[id]);return poll(p,id=>JI.flow==='map'&&JI.at===id,id,4000);}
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
    ok(t.title==='Jelly Fling'&&t.doc==='Jelly Fling'&&t.sub==='5 islands · 30 rooms'&&t.ver==='v'+BUILD&&!/prototype|試玩/i.test(t.all)&&t.lang==='en','title screen: Jelly Fling, version shown, no prototype wording, prototype language not used',JSON.stringify(t));
    await p.click('#bPlay');await toMapReady(p);
    const m=await p.evaluate(()=>({total:JI.total(),lw:JI.locked('wind'),ld:JI.locked('door'),at:JI.at,hat:JI.hat}));
    ok(m.total===0&&m.lw&&m.ld&&m.at==='fling'&&m.hat==='','prototype save is not read: fresh start',JSON.stringify(m));
    await p.evaluate(()=>JF.go(0,'fling'));await poll(p,()=>JI.cur==='fling'&&JF.key==='r1'&&JF.state.mode==='stuck');
    const won=await route(p,'r1');await p.click('#bMap');await toMapReady(p);
    await p.click('#bLang');await poll(p,()=>document.getElementById('cName').textContent==='彈彈島');
    const k=await p.evaluate(()=>{const ks=[];for(let i=0;i<localStorage.length;i++)ks.push(localStorage.key(i));const J=x=>{try{return JSON.parse(localStorage.getItem(x))}catch(e){return null}};
      return {keys:ks.sort().join(),r1:(J('jfgame.fling')||{rooms:{}}).rooms.r1,hubAt:(J('jfgame.hub')||{}).at,lang:localStorage.getItem('jfgame.lang'),protoF:localStorage.getItem('jellyislands.fling'),protoH:localStorage.getItem('jellyislands.hub'),protoL:localStorage.getItem('jellyislands.lang'),zhTitle:document.getElementById('hRoom').textContent};});
    ok(!!won&&k.r1&&k.r1.best===3&&k.hubAt==='fling'&&k.lang==='zh-Hant'&&k.protoF===proto&&k.protoH===protoHub&&k.protoL==='zh-Hant'&&k.zhTitle==='果凍彈彈'&&/jfgame\.fling/.test(k.keys)&&/jfgame\.hub/.test(k.keys)&&p._errs.length===0,
      'progress saved under jfgame.*; prototype records untouched; zh title 果凍彈彈',JSON.stringify(k).slice(0,400));
    await p.context().close();
  }

  // 1) 各種螢幕 × 2 語言：標題、地圖（五座島在畫面內、不被卡片蓋住、名牌兩兩不重疊、主要按鈕不用捲就看得到、頂端按鈕不互相擠）、每座島的頂端列
  //    英文用全新紀錄（風車島、糖果門島、餅乾島鎖著：名牌是 🔒 ★ 10／20／30），中文用全部都開的紀錄；0.7.0 起再檢查島之間不重疊（ISLE_GAP）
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
    const mapOK=m.pills.length===5&&m.pills.every(r=>inside(r,m.W,m.H)&&!overlap(r,m.card))&&pairs.every(Boolean)&&m.isl.every(r=>!overlap({left:r.left+r.width*0.2,right:r.right-r.width*0.2,top:r.top+r.height*0.2,bottom:r.bottom-r.height*0.2},m.card))
      &&inside(m.go,m.W,m.H)&&m.go.bottom<=m.card.bottom+0.5&&m.go.height>=44&&m.hud.length===4&&m.hud.every(r=>r.width>=44&&r.height>=44&&inside(r,m.W,m.H))&&hudPairs.every(Boolean)&&!m.clip&&m.rooms===6&&m.tile>=44
      &&m.lk===(lang==='en'?'wind,door,cookie':'');
    ok(t.min>=44&&t.inside&&t.verOK&&mapOK,`map ${nm} ${lang}`,JSON.stringify({ver:t.ver,verOK:t.verOK,IR:m.IR,cam:m.cam,go:Math.round(m.go.bottom),card:[Math.round(m.card.top),Math.round(m.card.bottom)],clip:m.clip,rooms:m.rooms,tile:Math.round(m.tile),hud:m.hud.length,locked:m.lk}));
    const gap=await p.evaluate(ISLE_GAP);
    ok(gap.n===5&&gap.bad.length===0,`map ${nm} ${lang}: five islands, no island / name / stepping stone on top of another island, every stone path shows 2+ stones`,JSON.stringify(gap));
    if(lang==='en'||nm==='pixel')await p.screenshot({path:`${OUT}/map-${lang}-${nm}.png`});
    for(const id of lang==='en'?['fling','loop']:ISLES){
      await hop(p,id);
      await p.click('#cGo');await poll(p,id=>JI.flow==='isle'&&JI.cur===id,id);await p.waitForTimeout(120);
      const r=await p.evaluate(()=>{const btn=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect()),hs=document.getElementById('hStatus'),hr=document.getElementById('hRoom');
        return {n:btn.length,min:Math.min(...btn.map(r=>Math.min(r.width,r.height))),inside:btn.every(r=>r.right<=innerWidth&&r.left>=0),clip:hs.scrollWidth>hs.clientWidth+1||hr.scrollWidth>hr.clientWidth+1,isl:document.body.dataset.isl};});
      ok(r.n===2&&r.min>=44&&r.inside&&!r.clip&&r.isl===id,`HUD on ${id} ${nm} ${lang}`,JSON.stringify(r));   // 島上只有地圖鈕＋重來（星星路按鈕只在地圖上）
      if(nm==='pixel'&&lang==='zh-Hant')await p.screenshot({path:`${OUT}/isle-${id}-${nm}.png`});
      await p.click('#bMap');await toMapReady(p);
    }
    ok(p._errs.length===0&&p._reqs.length===0,`no errors / no network ${nm} ${lang}`,JSON.stringify({e:p._errs.slice(0,2),r:p._reqs.slice(0,2)}));
    await p.context().close();
  }

  // 2) 全新紀錄，三座彈系島 18 間全部用求解器路線三星通關（每座最後一間「完成」回地圖）：
  //    彈彈島全破 → 慶祝全破＋開風車島（★10）＋蝴蝶結（★5）＋小嫩芽（★12）依序排隊；風車島全破 → 開糖果門島（★20）＋開餅乾島（★30）＋派對帽＋小花；糖果門島 → 螺旋槳帽；
  //    0.7.0 餅乾島（第 5 座）六間也照路線三星 → 全破＋皇冠（★56）＋金色果凍（★72，星星路最後一個）
  //    造型一走到就戴上（最後一個）；結算面板有「離下一個造型還差幾顆」
  {
    const p=await open(b,{width:412,height:915},'?lang=zh-Hant');await p.click('#bPlay');await toMapReady(p);
    const plan=[['fling',[['fling','clear'],['wind','open'],['fling','hat','bow'],['fling','hat','leaf']],'leaf'],
                ['wind',[['wind','clear'],['door','open'],['cookie','open'],['wind','hat','party'],['wind','hat','flower']],'flower'],
                ['door',[['door','clear'],['door','hat','prop']],'prop'],
                ['cookie',[['cookie','clear'],['cookie','hat','crown'],['cookie','hat','gold']],'gold']];
    let total=0;
    for(const [id,want,hat] of plan){
      await hop(p,id);ok(!(await p.evaluate(id=>JI.locked(id),id)),`${id} island is open when we get there`);
      await p.click('#cGo');await poll(p,id=>JI.flow==='isle'&&JI.cur===id&&JF.flow==='play',id);
      for(let i=0;i<6;i++){const key=SETS[id][i];
        await poll(p,([i,key])=>JF.room===i&&JF.key===key&&JF.state.mode==='stuck',[i,key]);
        const won=await route(p,key);total+=3;
        const s=await p.evaluate(()=>({got:JF.state.got,on:document.querySelectorAll('#sStars i.on').length,road:document.getElementById('sRoad').textContent,hud:document.getElementById('hRoom').textContent}));
        const nx=[5,12,20,30,42,56,72].find(n=>n>total),unseen=[5,12,20,30,42,56,72].some(n=>n<=total&&n>total-3*(i+1));   // 這一趟還沒回過地圖：走到了但還沒慶祝
        const road=unseen?'🎁 拿到新造型了！回地圖看看':'星星路：再 '+(nx-total)+' 顆 ★ 就有新造型';
        ok(won&&s.got===7&&s.on===3&&s.road===road&&s.hud===`第 ${i+1}/6 間`,`${id} room ${i+1} (${key}): 3-star route`,JSON.stringify(s));
        if(i===5&&(id==='door'||id==='cookie'))await p.screenshot({path:`${OUT}/fling-won-${id}6.png`});
        await p.click('#bNext');
      }
      const back=await poll(p,id=>JI.flow==='map'&&JI.cele&&JI.cele.id===id,id);
      const r=await p.evaluate(id=>({q:JI.celeQ,pill:document.querySelector('#i'+id[0].toUpperCase()+id.slice(1)+' .pill i').textContent,go:document.getElementById('cGo').textContent,cleared:JI.stats().cleared[id],rn:document.getElementById('rN').textContent,hat:JI.hat}),id);
      const q=r.q.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')).join(),wq=want.map(w=>w.join(':')).join();
      ok(back&&q===wq&&r.pill==='★ 18/18'&&r.go==='從第 1 間再玩一次'&&r.cleared===1&&r.rn===`★ ${total}/90`&&r.hat===hat,`${id} island cleared → celebrations queue, flag, new looks worn`,JSON.stringify({...r,q}));
      if(id==='fling'){await p.waitForTimeout(500);await p.screenshot({path:`${OUT}/map-cleared-fling.png`});}
      await poll(p,()=>!JI.cele,null,16000);
    }
    await p.screenshot({path:`${OUT}/map-four-cleared.png`});
    // 再玩一次＝第 1 間、算重玩；這次不再慶祝（只有第一次全破）
    await hop(p,'fling');await p.click('#cGo');await poll(p,()=>JI.flow==='isle'&&JF.room===0&&JF.key==='r1');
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
    const p=await open(b,{width:412,height:915},'',{dsf:2});await p.click('#bPlay');await toMapReady(p);await hop(p,'loop');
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
    const p=await open(b,{width:412,height:915});await p.click('#bPlay');await toMapReady(p);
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
  {
    const p=await open(b,{width:412,height:915},'?dev=1',{unlock:true});
    const a0=await p.evaluate(()=>JI.audio());
    await p.click('#bPlay');await toMapReady(p);const a1=await poll(p,()=>{const a=JI.audio();return a.fling.state==='running'&&a;});
    await p.click('#iLoop');const mid=await p.evaluate(()=>JI.audio());await poll(p,()=>JI.flow==='map');
    const a2=await poll(p,()=>{const a=JI.audio();return a.loop.state==='running'&&a.fling.state==='suspended'&&a;});
    ok(!a0.fling.started&&!a0.loop.started&&a1&&!a1.loop.started&&mid.fling.held&&a2,'one engine at a time (title → map → hop)',JSON.stringify({a1,a2}));
    await p.click('#bMusic');await p.click('#bSfx');
    const tg=await p.evaluate(()=>({f:[JFAUDIO.stats()],l:GLAUDIO.stats()}));
    await p.click('#cGo');await poll(p,()=>JI.cur==='loop');
    const st=await p.evaluate(()=>({l:GLAUDIO.stats(),hidden:[...document.querySelectorAll('#bMusic,#bSfx')].every(e=>!e.offsetParent)}));
    ok(st.l.musicOn===false&&st.l.sfxOn===false&&st.hidden,'music/sfx toggles reach the island engine; toggles live on the map',JSON.stringify({m:st.l.musicOn,s:st.l.sfxOn}));
    await p.click('#bMap');await toMapReady(p);await p.click('#bMusic');await p.click('#bSfx');
    await hop(p,'fling');await p.click('#cGo');await poll(p,()=>JI.cur==='fling');
    const f=await p.evaluate(()=>JFAUDIO.stats());
    ok(f.musicOn&&f.sfxOn,'toggles back on reach the other engine too');
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    const h=await poll(p,()=>{const a=JI.audio();return a.fling.state==='suspended'&&a.loop.state==='suspended'&&a;},null,3000);
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    const v=await poll(p,()=>{const a=JI.audio();return a.fling.state==='running'&&a;},null,3000);await p.waitForTimeout(400);
    const v2=await p.evaluate(()=>JI.audio());
    ok(h&&v&&v2.loop.state==='suspended','hidden tab: both stop; back: only the current island resumes',JSON.stringify(v2));
    await p.waitForTimeout(1500);const s=await p.evaluate(()=>JFAUDIO.stats());
    ok(s.late===0&&s.skipped===0&&s.bars>=1,'fling music keeps time after switching',JSON.stringify({late:s.late,skip:s.skipped,voicesPeak:s.peak,bars:s.bars}));   // stats().peak 是同時發聲數，不是音量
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
    await p.goto(HTML);await poll(p,()=>!!window.JI);
    await p.click('#bLangT');await p.click('#bPlay');await toMapReady(p);await hop(p,'loop');await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');
    await p.evaluate(()=>GL.freeze(true));
    for(let k=0;k<6&&await p.evaluate(()=>GL.state.left>0&&GL.flow==='play');k++){const best=await p.evaluate(B=>{const K=Math.ceil(GL.state.left/Math.max(1,GL.limit-GL.loops));for(let i=0;i<300;i++){const b=eval(B);if(b&&b.ids.length>=K)return b;GL.advance(0.1);}return eval(B);},BEST);if(!best)break;await mouseCircle(p,best.x,best.y,best.R);await poll(p,()=>!GL.drawing);}
    await poll(p,()=>GL.flow==='won');await p.click('#bMap');await toMapReady(p);
    const before=await p.evaluate(()=>({stars:JI.stars('loop')}));
    await p.reload();await poll(p,()=>!!window.JI);
    const r=await p.evaluate(()=>({lang:document.documentElement.lang,play:document.getElementById('bPlay').textContent,at:JI.at,stars:JI.stars('loop')}));
    await p.click('#bPlay');await toMapReady(p);await hop(p,'fling');await p.click('#cGo');await poll(p,()=>JI.cur==='fling');await p.click('#bMap');await toMapReady(p);
    const h=await p.evaluate(()=>({...JI.stats(),notes:document.getElementById('notes').textContent}));
    ok(r.lang==='zh-Hant'&&r.play==='開始'&&r.at==='loop'&&r.stars===before.stars&&r.stars>=1,'reload keeps language, stars and where the hero stands',JSON.stringify(r));
    ok(h.opened===2&&JSON.stringify(h.pick)==='["loop","fling"]'&&h.hops===2&&h.notes.includes('每次第一座進的島：圈圈、彈彈'),'first island per session is recorded and shown',JSON.stringify({opened:h.opened,pick:h.pick,hops:h.hops}));
    await p.screenshot({path:`${OUT}/map-notes.png`});
    ok(errs.length===0,'no errors across reload',JSON.stringify(errs));
    await ctx.close();
  }

  // 8) 跳島：點自己所在的島＝跳一下不換島；跳的途中按「開始」不會進島；連點另一座島只跳一次
  {
    const p=await open(b,{width:412,height:915});await p.click('#bPlay');await toMapReady(p);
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

  // 11) 星星開島：全新紀錄時風車島（★10）、糖果門島（★20）鎖著——名牌寫要幾顆、卡片說還差幾顆、進不去、大按鈕帶你去拿星星；
  //     星星夠了回地圖才開（慶祝一次）；造型走到也一起排隊慶祝；重新整理後不再慶祝
  {
    const p=await open(b,{width:412,height:915},'?lang=zh-Hant');await p.click('#bPlay');await toMapReady(p);
    const r0=await p.evaluate(()=>({pw:document.querySelector('#iWind .pill i').textContent,pd:document.querySelector('#iDoor .pill i').textContent,lw:JI.locked('wind'),ld:JI.locked('door')}));
    await hop(p,'wind');
    const c=await p.evaluate(()=>({how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,tiles:getComputedStyle(document.getElementById('cRooms')).display,locked:document.getElementById('card').classList.contains('locked')}));
    await p.waitForTimeout(300);await p.screenshot({path:`${OUT}/map-locked-wind.png`});
    await p.evaluate(()=>JI.enter('wind',0));const f=await p.evaluate(()=>({flow:JI.flow,cur:JI.cur}));
    if(f.flow==='isle')await p.evaluate(()=>JI.toMap());   // 擋不住的話先回地圖，讓後面的檢查照常跑完（不要整支當掉）
    await p.click('#cGo');const h=await poll(p,()=>JI.flow==='map'&&JI.at==='fling',null,4000);
    ok(r0.pw==='🔒 ★ 10'&&r0.pd==='🔒 ★ 20'&&r0.lw&&r0.ld&&c.how==='再拿 10 顆 ★ 就能打開這座島'&&c.go==='去彈彈島拿星星'&&c.tiles==='none'&&c.locked&&f.flow==='map'&&f.cur===null&&h,
      'locked islands: pill shows the gate, card explains, cannot enter, big button takes you to the stars',JSON.stringify({r0,c,f}));
    // 9 顆：還沒開，只走到蝴蝶結（★5）
    await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.key==='r1'&&JF.state.mode==='stuck');
    for(const key of ['r1','r2','r3']){await poll(p,key=>JF.key===key&&JF.state.mode==='stuck',key);await route(p,key);if(key!=='r3')await p.click('#bNext');}
    await p.click('#bMap');await toMapReady(p);
    const r1=await p.evaluate(()=>({q:JI.celeQ.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')),lw:JI.locked('wind'),hat:JI.hat}));
    await hop(p,'wind');const how=await p.textContent('#cHow');await poll(p,()=>!JI.cele,null,8000);
    ok(r1.q.join()==='fling:hat:bow'&&r1.lw&&r1.hat==='bow'&&how==='再拿 1 顆 ★ 就能打開這座島','9 stars: still locked, one more to go; the bow is reached and worn',JSON.stringify({...r1,how}));
    // 第 10～12 顆：回地圖時開島＋小嫩芽（★12），開島先慶祝
    await hop(p,'fling');await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.key==='r4'&&JF.state.mode==='stuck');await route(p,'r4');
    await p.click('#bMap');await toMapReady(p);
    const r2=await p.evaluate(()=>({q:JI.celeQ.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')),lw:JI.locked('wind'),pw:document.querySelector('#iWind .pill i').textContent,hat:JI.hat}));
    await p.waitForTimeout(700);await p.screenshot({path:`${OUT}/map-wind-opens.png`});
    await poll(p,()=>!JI.cele,null,8000);await hop(p,'wind');
    const c2=await p.evaluate(()=>({go:document.getElementById('cGo').textContent,tiles:document.querySelectorAll('#cRooms button').length,locked:document.getElementById('card').classList.contains('locked')}));
    ok(r2.q.join()==='wind:open,fling:hat:leaf'&&!r2.lw&&r2.pw==='★ 0/18'&&r2.hat==='leaf'&&c2.go==='開始第 1 間'&&c2.tiles===6&&!c2.locked,'12 stars: windmill island opens with a celebration, sprout worn',JSON.stringify({...r2,...c2}));
    await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(200);
    const r3=await p.evaluate(()=>({cele:JI.cele,lw:JI.locked('wind'),ld:JI.locked('door'),hat:JI.hat,got:JI.looks().filter(l=>l.got).map(l=>l.k).join()}));
    ok(!r3.cele&&!r3.lw&&r3.ld&&r3.hat==='leaf'&&r3.got==='bow,leaf','after reload: no repeat celebration, island stays open, look kept',JSON.stringify(r3));
    ok(p._errs.length===0,'no errors around island gates',JSON.stringify(p._errs));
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
    ok(r0.rn==='★ 0/90'&&!r0.nw&&r0.hat===''&&pan.n===8&&pan.lk===7&&pan.on==='plain'&&pan.next==='下一個造型在 ★ 5，還差 5 顆'&&pan.marks===7&&pan.min>=44&&pan.inV
      &&pan.need==='戴著|★ 5|★ 12|★ 20|★ 30|★ 42|★ 56|★ 72'&&h1===''&&at==='fling'&&closed,'star road: every look and its ★ visible from the start; locked looks cannot be worn',JSON.stringify({r0,pan,h1,at}));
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
    ok(r0.nw&&!r0.cele&&r0.looks==='bow,leaf'&&r0.hat===''&&r0.label.includes('有新造型')&&!r1.nw&&r1.seen==='bow,leaf'&&r1.lk===5&&r1.next==='下一個造型在 ★ 20，還差 8 顆'&&r2.hat==='leaf'&&r2.on==='leaf'&&r2.small==='戴著',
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
    const read=()=>p.evaluate(()=>({pills:['iFling','iLoop','iWind','iDoor','iCookie'].map(i=>document.querySelector('#'+i+' .pill i').textContent).join('|'),
      locked:['wind','door','cookie'].filter(k=>JI.locked(k)).join(),cleared:JSON.stringify(JI.stats().cleared),cele:JI.cele,looks:JI.looks().filter(l=>l.got).map(l=>l.k).join(),nw:document.getElementById('bRoad').classList.contains('new'),
      go:document.getElementById('cGo').textContent,loopRooms:GL.stats().rooms.length,keys:Object.keys(JF.stats().rooms).length,r5:JF.stats().rooms.r5.best,plays:JF.stats().plays,v:JF.stats().v}));
    const r=await read();
    // 0.7.0：只有四座島的舊紀錄 → 第 5 座（餅乾島）照門檻鎖著（23 顆 < 30）、彈系紀錄補成 24 間
    const want={pills:'★ 11/18|★ 6/18|★ 4/18|★ 2/18|🔒 ★ 30',locked:'cookie',cleared:'{}',cele:null,looks:'bow,leaf,party',nw:true,go:'Play room 4',loopRooms:6,keys:24,r5:3,plays:5,v:3};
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
    const LIM={r1:4,r2:6,r3:13,r4:4,b1:7,b2:8,r5:4,r6:4,r7:5,w2:5,w1:5,w3:12,r8:5,r9:10,d1:6,r10:8,r11:8,r12:5,c1:6,c2:5,c3:5,c4:6,c5:6,c6:7};   // 0.5.0 三顆星才過關：用會撿星星的 bot 重新量過；0.5.1 w1 12→5；0.5.3 前 2 間也有上限；0.7.0 餅乾島（關卡設計組量的，history.md）
    const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    const d=await p.evaluate(()=>{const o={};for(const r of JFCORE.ROOMS)o[r.key]=r.limit||0;return {lim:o,sets:JF.sets};});
    const bad=[];for(const id of ['fling','wind','door','cookie'])d.sets[id].forEach((k,i)=>{const n=d.lim[k];
      if(n!==LIM[k])bad.push(k+': limit '+n+' expected '+LIM[k]);
      if(!(ROUTES[k].length<=n))bad.push(k+': 3-star route needs '+ROUTES[k].length+' > '+n);});
    ok(bad.length===0&&Object.keys(d.lim).filter(k=>d.lim[k]).length===24,'step limits: every room has N as designed (teaching rooms too), every 3-star route fits in N',JSON.stringify(bad.length?bad:d.lim));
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
    const back=await poll(p,()=>!JF.out&&JF.state.launches===0&&JF.state.mode==='stuck',null,6000);
    const after=await p.evaluate(()=>({tries:JF.stats().rooms.r4.tries,best:JF.stats().rooms.r4.best,flow:JF.flow,x:Math.round(JF.state.x),y:Math.round(JF.state.y)})),hsBack=await hs();
    ok(seen.map(x=>x.t).join('|')==='4 flings left|3 flings left|2 flings left|Last fling!'&&!seen[2].last&&seen[3].last&&!!out&&!during.again&&during.banner===0&&during.launches===4&&during2===4&&hsOut.t==='0 flings left'
      &&o1===o0+1&&!!back&&after.tries===tries0+1&&after.best===0&&after.flow==='play'&&after.x===318&&after.y===454&&hsBack.t==='4 flings left'&&!hsBack.last&&p._errs.length===0,
      'out of flings: counter, last fling in yellow, no more flings, sound, then the room starts over',JSON.stringify({seen,during,during2,hsOut,out:[o0,o1],after,hsBack}));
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
    // b. r4（第 4 間，N＝2、12 隻）
    await enter(3);
    const tries0=await p.evaluate(()=>GL.stats().rooms[3].tries),o0=await outs();
    const seen=[await H()],E=[];for(let i=0;i<1;i++){E.push(await empty());seen.push(await H());}
    E.push(await empty());const out=await poll(p,()=>GL.out,null,3000);
    const during=await p.evaluate(()=>({banner:GL.banner,loops:GL.loops}));const hsOut=await H(),o1=await outs();
    const e2=await p.evaluate(EMPTY);await mouseCircle(p,e2.x,e2.y,e2.R);const blocked=await p.evaluate(()=>({loops:GL.loops,drawing:GL.drawing,line:!!GL.line}));
    await p.screenshot({path:`${OUT}/loop-limit-out.png`});
    const back=await poll(p,()=>!GL.out&&GL.loops===0&&GL.state.left===12,null,6000);
    const after=await p.evaluate(()=>({tries:GL.stats().rooms[3].tries,best:GL.stats().rooms[3].best,flow:GL.flow})),hsBack=await H();
    ok(E.every(e=>e.why==='empty'&&e.n1===e.n0+1&&e.m>4)&&seen.map(x=>x.t).join('|')==='2 loops left · 🍬 0/12|Last loop! · 🍬 0/12'
      &&!seen[0].last&&seen[1].last&&!!out&&during.banner===0&&during.loops===2&&hsOut.t==='0 loops left · 🍬 0/12'&&o1===o0+1&&blocked.loops===2&&!blocked.drawing&&!blocked.line
      &&!!back&&after.tries===tries0+1&&after.best===0&&after.flow==='play'&&hsBack.t==='2 loops left · 🍬 0/12'&&!hsBack.last&&p._errs.length===0,
      'out of loops: counter, last loop in yellow, no new line, sound, then the room starts over',JSON.stringify({E,seen,during,hsOut,outs:[o0,o1],blocked,after,hsBack}));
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
    await enter(0);const u0=await H();await empty();await empty();const uo=await poll(p,()=>GL.out,null,3000);
    const u=await p.evaluate(()=>({limit:GL.limit,loops:GL.loops,out:GL.out}));
    ok(u.limit===2&&u.loops===2&&!!uo&&u0.t==='2 loops left · 🍬 0/6','room 1 has a limit too (2 loops)',JSON.stringify({u0,u}));
    await poll(p,()=>!GL.out&&GL.loops===0,null,6000);
    // e. 用完的那一刻回地圖、再進來（圈圈島是整個暫停，不是快照）
    await p.click('#bMap');await toMapReady(p);await enter(3);for(let i=0;i<2;i++)await empty();await poll(p,()=>GL.out,null,3000);
    await p.click('#bMap');await toMapReady(p);await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');
    const e1=await poll(p,()=>!GL.out&&GL.loops===0&&GL.state.left===12,null,6000);await p.evaluate(()=>GL.freeze(true));const e3=await empty();
    ok(!!e1&&e3.n1===1&&e3.why==='empty','leaving during out of loops: comes back to a fresh room that can be played',JSON.stringify(e3));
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
    const zl=(await tiles(q))[2].label;await q.click('#bLang');await poll(q,()=>document.documentElement.lang==='en');const el=(await tiles(q))[2].label;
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
    const r0=await R('r1'),o0=await outs();await shots([[279,0.8]]);const m0=await poll(p,()=>JF.out&&JF.outWhy==='stars'&&{msg:JF.outMsg,got:JF.state.got,mode:JF.state.mode,flow:JF.flow,banner:JF.banner},null,3000);
    const blk=await p.evaluate(()=>({shot:JF.shoot(270,0.5),launches:JF.state.launches}));await p.keyboard.press('ArrowUp');await p.keyboard.press('Space');
    const blk2=await p.evaluate(()=>({launches:JF.state.launches,sheet:!document.getElementById('sheet').classList.contains('hide')})),o1=await outs(),rIn=await R('r1');
    await p.waitForTimeout(400);await p.screenshot({path:`${OUT}/stars-miss.png`});
    const back=await poll(p,()=>!JF.out&&JF.state.mode==='stuck'&&JF.state.launches===0&&JF.state.got===0,null,6000);const r1=await R('r1');
    ok(g1==='All 3 ★ · up to 4 flings'&&!!m0&&m0.msg==='Missing 3 ★!'&&m0.got===0&&m0.mode==='won'&&m0.flow==='play'&&m0.banner===0&&!blk.shot&&blk.launches===1&&blk2.launches===1&&!blk2.sheet
      &&o1===o0+1&&rIn.wins===0&&!!back&&r1.tries===r0.tries+1&&r1.wins===0&&r1.best===0&&p._errs.length===0,
      'jar without stars: not a win, "Missing 3 ★", no flinging meanwhile, then the room starts over',JSON.stringify({g1,m0,blk,blk2,outs:[o0,o1],r0,r1}));
    // c. 1 顆、2 顆
    await shots([[279,0.84]]);const m1=await poll(p,()=>JF.out&&{msg:JF.outMsg,got:JF.state.got},null,3000);await poll(p,()=>!JF.out&&JF.state.launches===0,null,6000);
    await shots([[273,0.8],[276,0.76]]);const m2=await poll(p,()=>JF.out&&{msg:JF.outMsg,got:JF.state.got},null,3000);await poll(p,()=>!JF.out&&JF.state.launches===0,null,6000);
    const bits=g=>(g&1)+(g>>1&1)+(g>>2&1);
    ok(!!m1&&bits(m1.got)===1&&m1.msg==='Missing 2 ★!'&&!!m2&&bits(m2.got)===2&&m2.msg==='Missing 1 ★!'&&(await R('r1')).wins===0,'jar with 1 or 2 stars: "Missing 2 ★" / "Missing 1 ★", still not a win',JSON.stringify({m1,m2}));
    // e. 三顆星進罐子＝過關
    await shots(ROUTES.r1);const w1=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,5000);
    const ww=await p.evaluate(()=>({stars:document.querySelectorAll('#sStars i.on').length,R:JF.stats().rooms.r1,out:JF.out}));
    ok(!!w1&&ww.stars===3&&ww.R.wins===1&&ww.R.best===3&&!ww.out,'all 3 stars then the jar: a 3-star win',JSON.stringify(ww));
    await p.click('#bMap');await toMapReady(p);
    // d. 有上限的房間（r4，N＝4）：2 顆 ★ 第 2 下進罐子 → 還差 1 顆
    await p.evaluate(()=>JF.go(3,'fling'));await poll(p,()=>JF.key==='r4'&&JF.state.mode==='stuck');const g4=await p.evaluate(()=>JF.goalText);
    await shots([[264,0.92],[249,0.72]]);const m4=await poll(p,()=>JF.out&&{why:JF.outWhy,msg:JF.outMsg,l:JF.state.launches},null,3000);
    // f. 進罐子（沒拿齊）的那一刻回地圖、再進來
    await p.click('#bMap');await toMapReady(p);await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.flow==='play');
    const f1=await poll(p,()=>!JF.out&&JF.state.mode==='stuck'&&JF.state.launches===0,null,6000);const f2=await p.evaluate(()=>({key:JF.key,shot:JF.shoot(270,0.12),wins:JF.stats().rooms.r4.wins}));
    ok(g4==='All 3 ★ · up to 4 flings'&&!!m4&&m4.why==='stars'&&m4.msg==='Missing 1 ★!'&&m4.l===2&&!!f1&&f2.key==='r4'&&f2.shot&&f2.wins===0&&p._errs.length===0,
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
    const parts=await Promise.all([[1,2,3,4,5,6],[7,8,9,10,11,12],[13,14,15,16,17,18],[19,20,21,22,23,24]].map(run));const all=parts.flat();
    const TEACH0=['r1','r2','r5','r6','r8','r9','c1','c2'],lim=all.filter(r=>r.limit>0),bad=lim.filter(r=>!(r.three[r.limit]>=(TEACH0.includes(r.key)?25:10)));
    ok(all.length===24&&lim.length===24&&bad.length===0,'design rule: in every room a careful novice gets 3 stars within N at least 10% of the time (teaching rooms 25%)',
      JSON.stringify({rooms:all.length,limited:lim.map(r=>r.key+':'+r.limit+'='+r.three[r.limit]+'%'),bad:bad.map(r=>r.key)}));
    // 0.5.2：每顆星都要拿得到（0.5.1 的 w1、0.5.2 的 r6 都是「一顆星藏起來」：三星比例給再多下都上不去）。
    //   全部房間每顆星 ≥35% 的回合拿得到；每座島前 2 間（教學房間）≥50%。
    const TEACH=['r1','r2','r5','r6','r8','r9','c1','c2'],hid=all.filter(r=>Math.min(...r.star)<(TEACH.includes(r.key)?50:35));
    ok(hid.length===0,'no hidden star: every star in at least 35% of the novice rounds (teaching rooms 50%)',JSON.stringify({low:hid.map(r=>r.key+':'+r.star.join('/')),r6:(all.find(r=>r.key==='r6')||{}).star}));
    const w=all.find(r=>r.key==='w1');
    ok(!!w&&w.limit===5&&w.three[5]>=10&&Math.min(...w.star)>=50,'wind room 5 (w1): every star is reachable for the novice (each star in at least half of the rounds)',JSON.stringify(w&&{limit:w.limit,n5:w.three[5],star:w.star}));
  }

  // 19) 每座島自己的音樂：彈系的島共用一套引擎，但彈彈島／風車島／糖果門島／餅乾島各放各的歌（圈圈島本來就是另一套）。
  //     離線部分全部是確定性的（固定種子、離線算圖），不是機率性的驗收。
  //     0.7.1：加餅乾島的歌和「喀滋」音效。餅乾島還沒接到地圖上的測試刻意不寫（hub 呼叫 island('cookie') 由 0.7.0 負責），這裡只驗引擎。
  {
    const p=await open(b,{width:390,height:844});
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
    await q.click('#bMap');await toMapReady(q);await q.click('#bMusic');
    await hop(q,'loop');await poll(q,()=>JI.audio().loop.state==='running'&&JI.audio().fling.state==='suspended');
    await hop(q,'door');const l3=await poll(q,()=>{const a=JI.audio(),s=JFAUDIO.stats();return a.fling.state==='running'&&a.loop.state==='suspended'&&s.theme==='door'&&s;},null,4000);
    await q.click('#bMusic');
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
  //     a. ★29 的舊紀錄：地圖上有第 5 座島（名牌「🔒 ★ 30」、在畫面內），卡片說「再拿 1 顆」、進不去
  //     b. 把差的那一顆補上（★30）→ 回地圖：開島慶祝（同時走到 ★30 的小花）；重新整理不再慶祝
  //     c. 六間依序解鎖：每次回地圖只有「過了的＋下一間」開著、點鎖住的不會進去；每間目標寫「最多彈 N 次」，三星路線在 N 下內三星過關（真的在頁面上彈）
  //     d. 餅乾的畫法（讀畫素，拿掉畫法就變紅）：完整的＝奶油黃＋巧克力豆；黏著時有裂痕、瞄準時變虛線；跳走那一下碎塊往下掉；
  //        之後原位置只剩淡淡的屑（不是整塊，也不是什麼都沒有）；按重來＝餅乾回來
  //     e. 碎掉之後回地圖（暫停）再回來：還是碎的、不會再碎一次（不會再噴一次碎塊）
  {
    // 紀錄用 o.seed 放（不用 init script）：這一節要重新整理、還要開空白頁確認寫進去了；init script 版本實測三種壞法都會把玩過的紀錄蓋回 ★29：
    //   ① 空白頁＝新分頁、sessionStorage 是空的，init script 在那裡也會跑；② 重新整理那一刻偶爾讀不到 sessionStorage；
    //   ③ init script 一碰 localStorage，新文件偶爾整個看到空的那一份（見 open() 的說明）
    const R29={};for(const k of ['r1','r2','r3','r4','b1','b2','r5','r6','r7'])R29[k]={tries:1,wins:1,best:3,fewest:2,replays:0,pops:0};R29.w2={tries:1,wins:1,best:2,fewest:3,replays:0,pops:0};
    const p=await open(b,{width:412,height:915},'',{dsf:2,seed:{'jfgame.fling':JSON.stringify({v:3,plays:1,sec:0,rooms:R29,input:{screen:0,jelly:0,key:0}})}});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(150);
    const a0=await p.evaluate(()=>{const e=document.querySelector('#iCookie'),r=e&&e.querySelector('.pill').getBoundingClientRect();
      return {btn:!!e,pill:e&&e.querySelector('.pill i').textContent,name:e&&e.querySelector('.pill b').textContent,inV:!!r&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,total:JI.total(),locked:JI.locked('cookie'),gate:JI.gate.cookie,cele:JI.cele,rn:document.getElementById('rN').textContent};});
    await hop(p,'cookie');const a1=await p.evaluate(()=>({how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,locked:document.getElementById('card').classList.contains('locked'),isl:document.getElementById('card').dataset.isl}));
    await p.evaluate(()=>JI.enter('cookie',0));const a2=await p.evaluate(()=>({flow:JI.flow,cur:JI.cur}));if(a2.flow==='isle')await p.evaluate(()=>JI.toMap());
    ok(a0.btn&&a0.inV&&a0.pill==='🔒 ★ 30'&&a0.total===29&&a0.locked&&a0.gate===30&&!a0.cele&&a0.rn==='★ 29/90'&&a1.how==='Collect 1 more ★ to open this island'&&a1.locked&&a1.isl==='cookie'&&a2.flow==='map'&&!a2.cur,
      'cookie island on the map: 29 stars = still locked (gate 30), one more to go, cannot enter',JSON.stringify({a0,a1,a2}));
    // b. 風車島第 4 間（w2）補成三星 → ★30
    await p.evaluate(()=>JF.go(3,'wind'));await poll(p,()=>JI.cur==='wind'&&JF.key==='w2'&&JF.state.mode==='stuck');const wonW2=await route(p,'w2');
    await p.click('#bMap');await toMapReady(p);
    const b0=await p.evaluate(()=>({q:JI.celeQ.map(c=>c.id+':'+c.kind+(c.arg?':'+c.arg:'')).join(),locked:JI.locked('cookie'),pill:document.querySelector('#iCookie .pill i').textContent,total:JI.total()}));
    await p.waitForTimeout(600);await p.screenshot({path:`${OUT}/map-cookie-opens.png`});await poll(p,()=>!JI.cele,null,10000);
    ok(!!wonW2&&b0.total===30&&b0.q==='cookie:open,wind:hat:flower'&&!b0.locked&&b0.pill==='★ 0/18','30 stars: cookie island opens with a celebration (the flower at ★30 is reached too)',JSON.stringify(b0));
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
  //     a. 5 種螢幕（Pixel 7 dsf 2.625、iPhone、280 寬、平板、橫向）× 英／中 × 全新紀錄（三座鎖著）／全開 × 5 座真島／10 格（?dev=1&slots=10，後 5 格是假的佔位島）：
  //        每座島捲到它時整顆看得到、每段跳石路置中時 ≥2 顆整顆露出而且沒有被名牌蓋到、名牌不壓別的島（MAPSCAN）；平板 5 座島不捲；打開地圖時英雄的島在可視區
  //     b. 正式畫面（沒有 dev）：?slots=10 沒有用、只有 5 個島按鈕、沒有 JI.mapSlots
  //     c. 滑鼠：拖曳會捲、夾在範圍內、滾輪會捲；點島（手抖 3 px）照樣跳島、不算拖；從島上開始拖＝捲、放手不跳島（拖回原位放手也不算點）
  //     d. 真觸控（CDP）：手指拖會捲；滑完馬上（< 400 ms）點島照樣跳島（第一版用時間窗吃掉拖曳後的點擊，這裡紅過）；從島上開始拖不跳島
  //     e. 跳島時鏡頭跟著英雄移到目的地（畫面外的島）：每幀往同一個方向、中間有好幾格、落地那一幀已經到位；點到半個露出來的島＝置中
  //     f. 重新整理後英雄的島在可視區（10 格、英雄在最後一格；正式的 5 座島在 320×568 會捲的畫面）；捲走之後進島再回地圖＝回到英雄的島
  //     g. 鍵盤 Tab 到畫面外的島＝鏡頭移過去；Enter 跳過去（佔位島不吃 Tab）
  //     h. 開新島的慶祝：那座島在畫面外 → 鏡頭先移過去給孩子看，慶祝完回英雄的島
  //     i. 捲動時不重畫世界圖層、島按鈕的 top 不變（只改 #isles 的 transform，不重排版面）
  {
    const sum=[];
    for(const [nm,w,h,o0] of [['pixel7',412,915,{dsf:2.625,touch:true,mobile:true}],['iphone',390,844,{}],['w280',280,653,{}],['tablet',820,1180,{}],['landscape',915,412,{}]])
      for(const lang of ['en','zh-Hant'])for(const open_ of [false,true])for(const n of [5,10]){
        const p=await open(b,{width:w,height:h},'?lang='+lang+(n===10?'&dev=1&slots=10':''),{...o0,unlock:open_});
        await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(80);
        const s=await p.evaluate(MAPSCAN);
        const x=await p.evaluate(INVIEW_ID=>({btn:document.querySelectorAll('.isl-btn').length,ph:document.querySelectorAll('.isl-btn[data-ph]').length,at:JI.at,atIn:(new Function('return '+INVIEW_ID))()('fling'),lk:[...document.querySelectorAll('.isl-btn.locked:not([data-ph])')].map(e=>e.dataset.isl).join()}),INVIEW.toString());
        const good=s.bad.length===0&&s.n===n&&x.btn===n&&x.ph===n-5&&x.atIn&&x.lk===(open_?'':'wind,door,cookie')&&(nm!=='tablet'||n!==5||s.max===0)&&p._errs.length===0;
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
    ok(r.btn===5&&r.ph===0&&r.hook==='undefined'&&r.ids==='fling,loop,wind,door,cookie'&&r.st===4&&r2.btn===5&&r2.hook==='function'&&r2.ids===r.ids&&p._errs.length===0,
      'release build: only the 5 real islands on the map (no placeholder islands, slots param ignored without dev)',JSON.stringify({r,r2}));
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
    const p=await open(b,{width:412,height:915},'?dev=1&slots=10&first=5',{unlock:true});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(100);
    const IV=id=>p.evaluate(new Function('id','return ('+INVIEW.toString()+')(id)'),id);
    const s0=await p.evaluate(()=>({cam:JI.cam.y,max:JI.cam.max,at:JI.at})),f0=await IV('fling'),k0=await IV('cookie');
    await p.evaluate(()=>{window.__s=[];(function f(){__s.push([JI.hop?JI.hop.t:-1,JI.cam.y]);if(__s.length<400)requestAnimationFrame(f);})();});
    await p.evaluate(()=>JI.hopTo('cookie'));await poll(p,()=>JI.flow==='map'&&JI.at==='cookie',null,6000);await frames(p,4);
    const s=await p.evaluate(()=>__s),end=await p.evaluate(()=>JI.cam.y),k1=await IV('cookie');
    const during=s.filter(x=>x[0]>=0),firstAfter=s.find((x,i)=>x[0]<0&&i>0&&s[i-1][0]>=0);
    const mono=during.every((x,i)=>i===0||x[1]>=during[i-1][1]-0.01),mids=new Set(during.map(x=>Math.round(x[1])).filter(v=>v>Math.round(s0.cam)+2&&v<Math.round(end)-2)).size;
    ok(s0.at==='fling'&&s0.cam>0&&f0&&!k0&&k1&&end>s0.cam+100&&mono&&mids>=3&&!!firstAfter&&Math.abs(firstAfter[1]-end)<=1&&p._errs.length===0,
      'hop to an island off screen: the camera moves with the hero (one direction, in steps, already there on landing)',JSON.stringify({s0,f0,k0,k1,end,frames:during.length,mids,mono,firstAfter}));
    // 點一座只露出一半的島：照樣跳，落地後在可視區中間
    //   風車島（第 8 格）：捲到它的島心在可視區底下 12 px，只露出上半
    await p.evaluate(()=>{const P=JI.layout.pos.wind,c=JI.cam;JI.camTo(c.y+(P.y-(c.bottom-12)));});await frames(p,2);
    const dp=await p.evaluate(()=>JI.layout.pos.wind);const dIn=await IV('wind');
    await p.mouse.click(dp.x,dp.y-10);await poll(p,()=>JI.flow==='map'&&JI.at==='wind',null,4000);await frames(p,3);
    const d1=await IV('wind'),pc=await p.evaluate(()=>{const P=JI.layout.pos.wind,c=JI.cam,IR=JI.layout.IR;return {off:+Math.abs((P.y-IR*1.05+P.y+IR+24)/2-(c.top+c.bottom)/2).toFixed(2),y:c.y,max:c.max};});
    ok(!dIn&&d1&&pc.off<=1&&pc.y<pc.max&&p._errs.length===0,'tapping a half-visible island hops there and centres it',JSON.stringify({dIn,d1,pc}));
    await p.context().close();
  }
  {
    // f. 重新整理後英雄的島在可視區
    const hubAt=at=>JSON.stringify({v:1,at,opened:0,pick:[],hops:0,cleared:{},unlocked:{wind:1,door:1,cookie:1}});
    const IVs='return ('+INVIEW.toString()+')(id)';
    for(const [nm,w,h,q] of [['10 slots, hero on slot 10',412,915,'?dev=1&slots=10&first=5'],['5 islands on 320x568 (scrolls)',320,568,'']]){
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
    // h. 開新島的慶祝：餅乾島（第 5 格）在 Pixel 10 格的畫面外 → 鏡頭先移過去，慶祝完回彈彈島（英雄）
    //    ★29：彈彈島 5 間（15）＋風車島 4 間（12）＋糖果門島第 1 間 2 星；打彈彈島第 6 間（b2）三星 → ★32：彈彈島全破、餅乾島打開、小花
    const R29={};for(const k of ['r1','r2','r3','r4','b1','r5','r6','r7','w2'])R29[k]={tries:1,wins:1,best:3,fewest:2,replays:0,pops:0};R29.r8={tries:1,wins:1,best:2,fewest:3,replays:0,pops:0};
    const p=await open(b,{width:412,height:915},'?dev=1&slots=10',{seed:{'jfgame.fling':JSON.stringify({v:3,plays:1,sec:0,rooms:R29,input:{screen:0,jelly:0,key:0}})}});
    await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(100);
    const IVs='return ('+INVIEW.toString()+')(id)',k0=await p.evaluate(new Function('id',IVs),'cookie'),t0=await p.evaluate(()=>({total:JI.total(),lk:JI.locked('cookie'),cam:JI.cam.y}));
    await p.evaluate(()=>JF.go(5,'fling'));await poll(p,()=>JF.key==='b2'&&JF.state.mode==='stuck');const won=await route(p,'b2');await p.click('#bNext');
    const op=await poll(p,()=>JI.flow==='map'&&JI.cele&&JI.cele.kind==='open'&&JI.cele.id==='cookie',null,12000);
    const seen=await poll(p,new Function('id',IVs+'&&JI.cele&&JI.cele.kind==="open"'),'cookie',3000);
    await poll(p,()=>!JI.cele,null,16000);const back=await poll(p,()=>JI.cam.y<=0.5&&JI.cam,null,4000);
    ok(t0.total===29&&t0.lk&&t0.cam===0&&!k0&&!!won&&!!op&&!!seen&&!!back&&p._errs.length===0,'new island opens off screen: the camera goes to show it, then comes back to the hero',JSON.stringify({t0,k0,won:!!won,op:!!op,seen:!!seen,back:back&&back.y}));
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

  // 10) 效能（CPU 節流 4 倍、dsf 1）：地圖上（浪花＋英雄在五座島之間跳（0.7.0 起含餅乾島），戴著會轉的螺旋槳帽）；兩種島各畫一次最重的情況
  if(process.env.SKIP_PERF)console.log('SKIP perf (parallel run)');else{
    const p=await open(b,{width:412,height:915},'?dev=1',{unlock:true,init:`try{if(!sessionStorage.getItem('hat')){sessionStorage.setItem('hat','1');const H=JSON.parse(localStorage.getItem('jfgame.hub'));H.got={prop:1};H.seen={prop:1};H.hat='prop';localStorage.setItem('jfgame.hub',JSON.stringify(H));}}catch(e){}`});
    await p.click('#bPlay');await toMapReady(p);
    const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>JI.perfReset());
    const t0=Date.now();let k=0;while(Date.now()-t0<3500){await p.click(BTN[['loop','wind','door','cookie','fling'][k++%5]]).catch(()=>{});await p.waitForTimeout(450);}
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
    for(const [id,ri,key] of [['wind',2,'r7'],['door',5,'r12'],['wind',5,'w3'],['cookie',5,'c6']]){
      await p.evaluate(([ri,id])=>JF.go(ri,id),[ri,id]);await poll(p,key=>JF.key===key&&JF.state.mode==='stuck',key);
      await p.mouse.move(L.DRAG.x,L.DRAG.y);await p.mouse.down();
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>JF.perfReset());
      let n2=0;const t3=Date.now();while(Date.now()-t3<3000){n2++;const a=n2/10;await p.mouse.move(L.DRAG.x+50*Math.cos(a),L.DRAG.y+90+40*Math.sin(a));await p.waitForTimeout(16);}
      const w2=await p.evaluate(()=>JF.perfWindow());await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});await p.mouse.up();
      ok(w2.fps>=30&&w2.jsMean<8,`CPU x4 ${id} room ${ri+1} (${key}), pulling with preview, dsf 1`,JSON.stringify({fps:+w2.fps.toFixed(0),jsMean:+w2.jsMean.toFixed(2),jsP95:+w2.jsP95.toFixed(2),prev:+w2.prevMean.toFixed(2)}));
    }
    await p.context().close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed${fail?' → '+fails.join(' | '):''}`);
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
