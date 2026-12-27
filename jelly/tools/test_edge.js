// 第二輪：邊角案例（極端螢幕、跳島途中轉向、儲存被擋、沒有音訊、壞掉的紀錄、觸控、狂點、沒全破的島按完成…）
// 用法：node tools/test_edge.js [輸出資料夾]
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),DS=require('./drift_solve.js');   // DS：漂漂島的求解器（跟遊戲同一套 GLCORE）
const BUILD=fs.readFileSync(path.join(__dirname,'..','hub.js.part'),'utf8').match(/const BUILD='([^']+)'/)[1];
const HTML='file://'+path.resolve(__dirname,'..','index.html');
const OUT=process.argv[2]||'/tmp/ji-edge';fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'blank.html'),'<!DOCTYPE html><title>blank</title>');
const ROUTES={r1:[[272,0.9],[280,0.72]],r2:[[296,0.78],[248,0.66]],r3:[[297,0.48],[279,0.48]],r4:[[272,0.78],[240,0.66]],
  r5:[[285,0.64],[48,0.48]],r6:[[0,1],[87,0.96]],r7:[[288,0.96],[114,0.88],[276,0.64]],r8:[[267,0.84],[294,0.56]],r9:[[273,0.8],[285,0.88],[198,0.96],[54,0.64]],
  r10:[[255,0.96],[141,0.4],[306,0.72]],r11:[[0,0.12],[282,0.92],[231,0.72],[39,0.32]],r12:[[300,0.68],[237,0.96],[258,0.72]],
  b1:[[0,0.24],[285,0.8],[183,0.96],[273,0.96]],b2:[[219,0.96],[252,0.44]],w1:[[270,0.68],[21,0.68],[312,0.6]],w2:[[330,0.8],[171,0.36],[300,0.76]],
  w3:[[177,0.12],[108,0.64],[300,0.96]],d1:[[0,0.24],[267,0.72],[300,0.64],[195,0.32]],
  // 餅乾島（0.7.0，關卡設計組 isle5-routes.json）
  c1:[[273,0.84],[315,1],[273,0.64]],c2:[[276,0.88],[135,0.84],[282,0.72]],c3:[[0,0.68],[291,0.8],[249,0.56]],c4:[[243,0.88],[285,0.64],[207,1],[27,0.12]],
  c5:[[0,1],[228,0.92],[0,0.12],[27,0.76]],c6:[[216,0.28],[9,0.92],[114,0.24],[18,0.48],[240,0.12]],
  // 果凍膜島（0.12.0，tools/design.js solve 的 exampleAll，DEPTH=6）
  f1:[[279,0.6],[324,0.68]],f2:[[303,0.72],[276,0.76]],f3:[[0,0.12],[282,0.64],[276,0.84]],f4:[[246,0.64],[279,0.64]],f5:[[0,0.52],[267,0.88],[321,0.36]],f6:[[306,0.68],[276,0.92],[219,0.56]]};
const SETS={fling:['r1','r2','r3','r4','b1','b2'],wind:['r5','r6','r7','w2','w1','w3'],door:['r8','r9','d1','r10','r11','r12'],cookie:['c1','c2','c3','c4','c5','c6'],pipe:['p1','p2','p3','p4','p5','p6'],film:['f1','f2','f3','f4','f5','f6']};
const ISLES=['fling','loop','wind','door','cookie','drift','pipe','mirror','film','buddy'],BTN={fling:'#iFling',loop:'#iLoop',wind:'#iWind',door:'#iDoor',cookie:'#iCookie',drift:'#iDrift',pipe:'#iPipe',mirror:'#iMirror',film:'#iFilm',buddy:'#iBuddy'};   // 0.9.0：漂漂島放上地圖；0.10.0：糖管島；0.11.0：鏡子島；0.12.0：果凍膜島；0.13.0：手牽手島
const UNLOCK=`try{if(!sessionStorage.getItem('ul')){sessionStorage.setItem('ul','1');localStorage.setItem('jfgame.hub',JSON.stringify({v:1,at:'fling',opened:0,pick:[],hops:0,cleared:{},unlocked:{loop:1,wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1}}));}}catch(e){}`;   // 0.10.0 加 pipe（跟 test_islands 一樣）；0.11.0 加 mirror；0.12.0 加 film；0.13.0 加 buddy
// 0.9.0 漂漂島有門檻（★40）：GL.go(i,'drift') 跟 JF.go 一樣會被鎖擋住 → 要直接進漂漂島房間的測試先放這份「全部打開」的群島紀錄（用 o.seed）
const HUB_OPEN=JSON.stringify({v:1,at:'fling',opened:0,pick:[],hops:0,cleared:{},unlocked:{loop:1,wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1}});   // 0.10.0 加 pipe；0.11.0 加 mirror；0.12.0 加 film；0.13.0 加 buddy
// 彈系島的紀錄：{key:best}（wins＝有星就算過）
const flingSave=o=>`try{if(!sessionStorage.getItem('fs')){sessionStorage.setItem('fs','1');localStorage.setItem('jfgame.fling',JSON.stringify({v:3,plays:1,sec:0,rooms:Object.fromEntries(Object.entries(${JSON.stringify(o)}).map(([k,b])=>[k,{tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:0,jelly:0,key:0}}));}}catch(e){}`;
let pass=0,fail=0;const fails=[];
function ok(c,name,info){if(c){pass++;console.log('PASS',name,info||'');}else{fail++;fails.push(name);console.log('FAIL',name,info||'');}}
async function poll(p,fn,arg,ms){const t0=Date.now();for(;;){const v=await p.evaluate(fn,arg).catch(()=>null);if(v)return v;if(Date.now()-t0>(ms||8000))return null;await p.waitForTimeout(40);}}
async function open(b,vp,q,o){o=o||{};
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:o.dsf||1,hasTouch:!!o.touch,isMobile:!!o.mobile});
  if(o.unlock)await ctx.addInitScript(UNLOCK);if(o.init)await ctx.addInitScript(o.init);
  const p=await ctx.newPage();p._errs=[];p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
  // o.seed＝{key:字串}：先在同一個 file:// 來源的空白頁載完之後寫進 localStorage，再開遊戲（0.7.0）。
  //   不用 init script 放紀錄的原因（0.7.0 整合時實測，同一批各 50 次）：init script 在 document start 碰 localStorage，
  //   這份文件有 5/50（重新整理）～10/50（新分頁）會整個看到「空的另一份」localStorage；init script 不碰 localStorage 時 0/50
  if(o.seed){await p.goto('file://'+path.join(OUT,'blank.html'));await p.evaluate(S=>{for(const k in S)localStorage.setItem(k,S[k]);},o.seed);}
  await p.goto(HTML+(q||''));await poll(p,()=>!!window.JI);return p;}
const toMapReady=p=>poll(p,()=>JI.flow==='map');
// 等頁面真的跑過 n 幀（遊戲主迴圈也是 requestAnimationFrame：排在它後面的第 n 個 rAF＝遊戲至少又跑了 n 幀）。平行跑掉幀時，固定等幾毫秒可能一幀都沒跑（0.7.0：「繼續」之後馬上量，量不到會再碎一次的 bug）
const frames=(p,n)=>p.evaluate(n=>new Promise(r=>{let k=0;const f=()=>{if(++k>=n)r(k);else requestAnimationFrame(f);};requestAnimationFrame(f);}),n);
// 0.9.0：6 座島每種測試螢幕都會捲，目的地不在畫面裡就先捲過去再點（跟孩子一樣：先滑過去才點得到）
// 0.16.0 換語言：語言鈕打開選單、點那個語言（0.15.0 以前是「點一下＝英文⇄繁中」）。toggleLang＝舊測試的「點一下語言鈕」：英文 → 繁中，其他 → 英文
async function pickLang(p,l,from){await p.click(from||'#bLang');await poll(p,()=>!!(JI.i18n&&JI.i18n.open));await p.click(`#lgList button[data-lang="${l}"]`);
  return poll(p,l=>!JI.i18n.open&&document.documentElement.lang===l,l);}
async function toggleLang(p,from){const cur=await p.evaluate(()=>document.documentElement.lang);return pickLang(p,cur==='en'?'zh-Hant':'en',from);}
async function hop(p,id){if(await p.evaluate(()=>JI.at)===id)return true;
  await p.evaluate(([id,IV])=>{if(!new Function('id','return ('+IV+')(id)')(id))JI.camTo(id);},[id,INVIEW.toString()]);
  await p.click(BTN[id]);return poll(p,id=>JI.flow==='map'&&JI.at===id,id,4000);}
// 0.23.0 過關面板上「這一間拿到的」（新的島、新造型）：'New island!:Windmill Island|New look: Bow!'（沒有＝空字串）；面板沒開＝null
const gotNew=p=>p.evaluate(()=>document.getElementById('sheet').classList.contains('hide')?null:[...document.querySelectorAll('#sNew>div')].map(e=>e.innerText.trim().replace(/\s*\n\s*/g,':')).join('|'));
// 0.23.0 b2 照路線打，最後一下進罐子的那一刻（面板還沒跳出來）就按「地圖」
const quickHat=async p=>{for(const [a,w] of ROUTES.b2){await poll(p,()=>JF.flow==='play'&&JF.state.mode==='stuck');await p.evaluate(([a,w])=>JF.shoot(a,w),[a,w]);await waitRest(p);}await p.evaluate(()=>document.getElementById('bMap').click());};
// 0.22.0 聲音面板：allSnd＝按喇叭 → 按最上面那顆（全部靜音／打開聲音）→ 關；vol＝把一條音量拉到 v（'vMus' 音樂、'vSfx' 音效；0～100）
const allSnd=async p=>{await p.click('#bSnd');await p.click('#vAll');await p.click('#vClose');};
const vol=async(p,id,v)=>{await p.click('#bSnd');await p.fill('#'+id,String(v));await p.click('#vClose');};
// 0.21.0 失敗面板（碰到刺、次數用完、星星沒拿齊）：不會自己重來。failed＝等它跳出來、按鈕能按了，回傳標題／提示／原因；retry＝再按「重新開始」
const failed=(p,ms)=>poll(p,()=>{const g=i=>document.getElementById(i),f=g('fail');return !f.classList.contains('hide')&&!g('fAgain').disabled&&{t:g('fTitle').textContent,i:g('fInfo').textContent,why:JF.lost||GL.lost};},null,ms||8000);
const retry=async(p,ms)=>{const r=await failed(p,ms);if(r){await p.click('#fAgain');await poll(p,()=>document.getElementById('fail').classList.contains('hide'));}return r;};
const waitRest=p=>poll(p,()=>JF.state.mode!=='fly',null,12000);
async function flingRoom(p,key){for(const [a,pw] of ROUTES[key]){await poll(p,()=>JF.state.mode==='stuck');if(!await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]))return false;await waitRest(p);}
  return poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);}
// 地圖版面：六個名牌（0.7.0 起五個、0.9.0 起六個）在畫面內、兩兩不重疊、不被卡片蓋住；島跟島（中心距 ≥ 2 個半徑）、名牌跟別的島、跳石跟別的島都不疊（gap）；卡片主要按鈕看得到；頂端的按鈕不互相擠、星星路按鈕的字沒被切掉
const MAPCHK=()=>{const J=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,h:r.height,w:r.width}},card=J(document.getElementById('card')),go=J(document.getElementById('cGo'));
  const pills=[...document.querySelectorAll('.isl-btn .pill')].map(J),ov=(a,b)=>a.l<b.r-1&&b.l<a.r-1&&a.t<b.b-1&&b.t<a.b-1,inV=r=>r.l>=-0.5&&r.t>=-0.5&&r.r<=innerWidth+0.5&&r.b<=innerHeight+0.5;
  // 0.8.0 地圖會捲：「名牌在畫面內、不被卡片蓋住」是捲到那座島時量（捲不動的畫面＝原地量，跟 0.7.x 一樣）；兩兩不重疊用同一個捲動位置量（pills）
  const cam0=JI.cam.y,seen=[...document.querySelectorAll('.isl-btn')].map(e=>{JI.camTo(e.dataset.isl);return J(e.querySelector('.pill'));});JI.camTo(cam0);
  const hud=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent).map(J),rb=document.getElementById('bRoad');let pairs=true,hp=true;
  for(let i=0;i<pills.length;i++)for(let j=i+1;j<pills.length;j++)if(ov(pills[i],pills[j]))pairs=false;
  for(let i=0;i<hud.length;i++)for(let j=i+1;j<hud.length;j++)if(ov(hud[i],hud[j]))hp=false;
  const P=JI.layout.pos,ids=Object.keys(P),IR=JI.layout.IR,gap=[];
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)if(Math.hypot(P[ids[i]].x-P[ids[j]].x,P[ids[i]].y-P[ids[j]].y)<2*IR)gap.push(ids[i]+'~'+ids[j]);
  for(const e of document.querySelectorAll('.isl-btn')){const r=e.querySelector('.pill').getBoundingClientRect();for(const k of ids){if(k===e.dataset.isl)continue;
    const nx=Math.max(r.left,Math.min(r.right,P[k].x)),ny=Math.max(r.top,Math.min(r.bottom,P[k].y));if(Math.hypot(nx-P[k].x,(ny-P[k].y)/0.86)<IR*0.75)gap.push('pill '+e.dataset.isl+'>'+k);}}
  JI.stones().forEach((S,i)=>S.forEach(([x,y])=>ids.forEach((k,j)=>{if(j!==i&&j!==i+1&&Math.hypot(x-P[k].x,y-P[k].y)<IR*1.05)gap.push('stone '+i+'>'+k);})));
  // 0.7.2 每段跳石路至少 2 顆整顆露出來（中心＋四個邊點 elementFromPoint 都打到畫布；透明的島按鈕本身不算蓋住）——同 test_islands 的 ISLE_GAP
  //   0.8.0 每一段先捲到正中間再數
  const cv=document.getElementById('cv'),see=(x,y)=>{const e=document.elementFromPoint(x,y);return e===cv||!!e&&e.classList.contains('isl-btn');};
  const cr0=JI.cam.r,shown=JI.stones().map((S0,i)=>{if(S0.length)JI.camTo(S0.reduce((a,s)=>a+s[1],0)/S0.length+cr0-(JI.cam.top+JI.cam.bottom)/2);
    return JI.stones()[i].filter(([x,y])=>[[0,0],[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dy])=>see(x+dx*IR*0.1,y+dy*IR*0.065))).length;});
  JI.camTo(cam0);
  shown.forEach((v,i)=>{if(v<2)gap.push('path '+i+' shows '+v);});
  return {shown:shown.join(),ok:ids.length===10&&gap.length===0&&pills.length===10&&seen.every(r=>inV(r)&&!ov(r,card))&&pairs&&inV(go)&&go.b<=card.b+0.5&&hud.length===4&&hp&&hud.every(r=>inV(r)&&r.w>=44&&r.h>=44)&&rb.scrollWidth<=rb.clientWidth+1,IR:JI.layout.IR,wide:JI.layout.wide,cam:JI.cam.max,pairs,hp,gap};};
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

  // 1) 極端螢幕：地圖與兩座島的頂端列
  for(const [nm,w,h] of [['fold',280,653],['se1',320,568],['square',600,600],['fhd',1920,1080],['ultrawide',2560,1080],['short-wide',740,360]]){
    for(const lang of ['en','zh-Hant']){
      const p=await open(b,{width:w,height:h},'?lang='+lang,{unlock:true});
      // 標題畫面的版本號（0.1.0 起）：在畫面內、不壓到任何按鈕或文字（橫向矮螢幕最擠）
      const v=await p.evaluate(()=>{const vr=document.getElementById('tVer').getBoundingClientRect(),o=[...document.querySelectorAll('#ovStart button,#ovStart h1,#ovStart p:not(#tVer)')].map(e=>e.getBoundingClientRect());
        return {txt:document.getElementById('tVer').textContent,ok:vr.height>0&&vr.top>=0&&vr.bottom<=innerHeight&&vr.left>=0&&vr.right<=innerWidth&&!o.some(r=>vr.left<r.right-1&&r.left<vr.right-1&&vr.top<r.bottom-1&&r.top<vr.bottom-1),gap:Math.round(vr.top-Math.max(...o.map(r=>r.bottom)))};});
      ok(v.ok&&v.txt==='v'+BUILD,`version label ${nm} ${w}x${h} ${lang}`,JSON.stringify(v));
      if(lang==='en'&&(nm==='fold'||nm==='short-wide'))await p.screenshot({path:`${OUT}/title-${nm}.png`});
      await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(100);
      const m=await p.evaluate(MAPCHK);
      if(lang==='en')await p.screenshot({path:`${OUT}/map-${nm}.png`});
      let hudOK=true;const info=[];
      for(const id of ISLES){await hop(p,id);await p.click('#cGo');await poll(p,id=>JI.cur===id,id);await p.waitForTimeout(80);
        const r=await p.evaluate(()=>{const hs=document.getElementById('hStatus'),btn=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect());
          return {clip:hs.scrollWidth>hs.clientWidth+1,min:Math.min(...btn.map(r=>Math.min(r.width,r.height))),fits:btn.every(r=>r.right<=innerWidth&&r.left>=0)};});
        if(r.min<44||!r.fits||(w>=320&&r.clip))hudOK=false;info.push(r);
        await p.click('#bMap');await toMapReady(p);}
      ok(m.ok&&hudOK&&p._errs.length===0,`viewport ${nm} ${w}x${h} ${lang}`,JSON.stringify({IR:m.IR,cam:m.cam,wide:m.wide,pairs:m.pairs,hp:m.hp,gap:m.gap,info}));
      await p.context().close();
    }
  }

  // 2) 跳島跳到一半轉向：落地後英雄在新的島、版面換成橫向；3) 島上轉向再回地圖
  {
    const p=await open(b,{width:412,height:915},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    await p.click('#iLoop');await p.waitForTimeout(200);await p.setViewportSize({width:915,height:412});
    await toMapReady(p);const m=await p.evaluate(MAPCHK),at=await p.evaluate(()=>JI.at);
    ok(m.ok&&m.wide&&at==='loop'&&p._errs.length===0,'rotate mid-hop',JSON.stringify({...m,at}));
    await p.screenshot({path:`${OUT}/rotated-map.png`});
    await p.click('#cGo');await poll(p,()=>JI.cur==='loop');await p.setViewportSize({width:412,height:915});await p.waitForTimeout(150);
    await p.click('#bMap');await toMapReady(p);const m2=await p.evaluate(MAPCHK);
    ok(m2.ok&&!m2.wide&&p._errs.length===0,'rotate on an island, back to map',JSON.stringify(m2));
    await p.context().close();
  }

  // 4) localStorage 整個被擋（無痕、iframe）：一樣能玩、能回地圖
  {
    const p=await open(b,{width:390,height:844},'',{init:"Storage.prototype.getItem=function(){throw new Error('blocked')};Storage.prototype.setItem=function(){throw new Error('blocked')};"});
    await p.click('#bPlay');await toMapReady(p);await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.state.mode==='stuck');
    const w=await flingRoom(p,'r1');await p.click('#bNext');await poll(p,()=>JF.room===1);await p.click('#bMap');await toMapReady(p);await hop(p,'loop');
    await p.click('#bRoad');const road=await poll(p,()=>JI.road);await p.click('#rClose');
    ok(w&&road&&p._errs.length===0&&(await p.textContent('#iFling .pill i'))==='★ 3/18'&&(await p.textContent('#rN'))==='★ 3/180','storage blocked: still playable, star road opens',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 5) 沒有 Web Audio：安靜但可以玩、跳島、開關聲音
  {
    const p=await open(b,{width:390,height:844},'?dev=1',{unlock:true,init:'delete window.AudioContext;delete window.webkitAudioContext;'});
    await p.click('#bPlay');await toMapReady(p);await hop(p,'loop');await allSnd(p);await vol(p,'vMus',40);
    await p.click('#cGo');await poll(p,()=>JI.cur==='loop');await p.click('#bMap');await toMapReady(p);
    const a=await p.evaluate(()=>JI.audio());
    ok(p._errs.length===0&&a.fling.state===null&&a.loop.state===null,'no Web Audio: silent but playable',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 6) 壞掉的紀錄（群島、兩座島各一種壞法）→ 重設，不當機
  {
    const p=await open(b,{width:390,height:844},'',{init:"try{localStorage.setItem('jfgame.hub','{bad json');localStorage.setItem('jfgame.fling','{\"v\":2}');localStorage.setItem('jfgame.loop','{\"v\":1,\"rooms\":[1]}');}catch(e){}"});
    await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(()=>({h:JI.stats(),f:Object.keys(JF.stats().rooms).length,fv:JF.stats().v,l:GL.stats().rooms.length,pill:document.querySelector('#iLoop .pill i').textContent}));
    ok(r.h.v===1&&r.h.opened===1&&r.f===24&&r.fv===3&&r.l===6&&r.pill==='🔒 0/4'&&p._errs.length===0,'corrupt saves reset',JSON.stringify(r));
    await p.context().close();
  }

  // 7) 語言參數亂填 → 英文；在地圖上切語言，卡片／名牌／頂端立刻換、會記住；進島後房間名也是新語言
  {
    const p=await open(b,{width:390,height:844},'?lang=xx');
    ok((await p.textContent('#bPlay'))==='Play','bad lang param falls back to English');
    await p.click('#bPlay');await toMapReady(p);await toggleLang(p);
    const r=await p.evaluate(()=>({card:document.getElementById('cName').textContent,pill:document.querySelector('#iLoop .pill b').textContent,hud:document.getElementById('hRoom').textContent,go:document.getElementById('cGo').textContent,lang:document.documentElement.lang}));
    await p.click('#cGo');await poll(p,()=>JI.cur==='fling');const room=await p.textContent('#hRoom');
    await p.goto(HTML);await poll(p,()=>!!window.JI);const play=await p.textContent('#bPlay');
    ok(r.card==='彈彈島'&&r.pill==='圈圈島'&&r.hud==='果凍彈彈'&&r.go==='開始第 1 間'&&r.lang==='zh-Hant'&&room==='第 1/6 間'&&play==='開始','language switch on the map, remembered',JSON.stringify({...r,room,play}));
    await p.context().close();
  }

  // 8) 真觸控（CDP）：點島＝跳島；彈彈島在畫面任何地方拖＝發射；圈圈島筆尖在手指上方、圈得到
  {
    const p=await open(b,{width:412,height:915},'',{touch:true,mobile:true,unlock:true});await p.tap('#bPlay');await toMapReady(p);
    const cdp=await p.context().newCDPSession(p);const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
    const lp=await p.evaluate(()=>JI.layout.pos.loop);await p.touchscreen.tap(lp.x,lp.y);const h=await poll(p,()=>JI.flow==='map'&&JI.at==='loop',null,4000);
    await hop(p,'fling');await p.tap('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.state.mode==='stuck');
    const L=await p.evaluate(()=>JF.layout),x0=L.VW/2,y0=L.VH-60;   // 從房間下面的空白開始拖
    await T('touchStart',[{x:x0,y:y0,id:1}]);for(let k=1;k<=12;k++){await T('touchMove',[{x:x0+k*4,y:y0+k*9,id:1}]);await p.waitForTimeout(10);}
    await T('touchEnd',[]);const shot=await poll(p,()=>JF.lastShot);await waitRest(p);
    ok(h&&shot&&shot.src==='screen'&&shot.deg<-90,'touch: tap island hops; drag below the room flings',JSON.stringify(shot));
    await p.tap('#bMap');await toMapReady(p);await hop(p,'loop');await p.tap('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');await p.evaluate(()=>GL.freeze(true));
    const g=await p.evaluate(()=>{const a=GL.state.g[0];return [Math.max(50,Math.min(310,a.x)),Math.max(50,Math.min(430,a.y))];}),G=await p.evaluate(()=>GL.layout);
    const pts=[];for(let i=0;i<=24;i++){const a=i/24*Math.PI*2*0.97,s=await p.evaluate(([x,y])=>GL.toScreen(x,y),[g[0]+Math.cos(a)*34,g[1]+Math.sin(a)*34]);pts.push({x:s.x,y:s.y+G.PEN_UP,id:1});}
    await T('touchStart',[pts[0]]);for(const q of pts.slice(1)){await T('touchMove',[q]);await p.waitForTimeout(10);}await T('touchEnd',[]);
    const last=await poll(p,()=>!GL.drawing&&GL.lastLoop);
    ok(last&&last.caught>=1&&(await p.evaluate(()=>GL.stats().input.touch))===1,'touch: loop with pen offset catches',JSON.stringify(last));
    ok(p._errs.length===0,'no errors with touch',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 9) 跳島途中切到背景再回來：落地、只有目的地的引擎在跑
  {
    const p=await open(b,{width:412,height:915},'',{});await p.click('#bPlay');await toMapReady(p);
    await p.click('#iLoop');
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    await p.waitForTimeout(300);
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    await toMapReady(p);const a=await poll(p,()=>{const a=JI.audio();return a.loop.state==='running'&&a;},null,3000);
    ok(a&&a.fling.state==='suspended'&&JSON.stringify(await p.evaluate(()=>JI.at))==='"loop"','hidden tab mid-hop',JSON.stringify(a));
    await p.context().close();
  }

  // 10) 狂點：兩座島交替點 30 下＋進島／回地圖 10 次 → 不當機、最後只有一個引擎在跑、英雄站的島＝卡片的島
  {
    const p=await open(b,{width:412,height:915});await p.click('#bPlay');await toMapReady(p);
    for(let i=0;i<30;i++)await p.evaluate(i=>document.getElementById(i%2?'iFling':'iLoop').click(),i);
    for(let i=0;i<10;i++){await p.evaluate(()=>document.getElementById('cGo').click());await p.waitForTimeout(30);await p.evaluate(()=>document.getElementById('bMap').click());await p.waitForTimeout(30);}
    await poll(p,()=>JI.flow==='map',null,4000);await p.waitForTimeout(400);
    const r=await p.evaluate(()=>{const a=JI.audio();return {at:JI.at,card:document.getElementById('card').dataset.isl,running:['fling','loop'].filter(k=>a[k].state==='running'),flow:JI.flow};});   // 風車／糖果門跟彈彈島同一套引擎，這裡只看兩套
    ok(p._errs.length===0&&r.flow==='map'&&r.at===r.card&&r.running.length===1&&r.running[0]===r.at,'spam taps: consistent state',JSON.stringify(r));
    await p.context().close();
  }

  // 11) 沒全破的島按「完成」：不慶祝、不插旗，卡片指向第一間沒過的；Next 連點只回地圖一次
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await toMapReady(p);
    await p.evaluate(()=>JF.go(5,'fling'));await poll(p,()=>JI.cur==='fling'&&JF.room===5&&JF.key==='b2'&&JF.state.mode==='stuck');
    const w=await flingRoom(p,'b2');await p.dblclick('#bNext');await toMapReady(p);await p.waitForTimeout(200);
    const r=await p.evaluate(()=>({cele:JI.cele,cleared:JI.stats().cleared,go:document.getElementById('cGo').textContent,flow:JI.flow,f:JF.flow}));
    ok(w&&!r.cele&&!r.cleared.fling&&r.go==='Play room 1'&&r.flow==='map'&&r.f==='idle'&&p._errs.length===0,'finish on a partly cleared island',JSON.stringify(r));
    // 結算面板開著直接按地圖：過關照樣記下、卡片指向下一間
    await p.click('#cGo');await poll(p,()=>JF.room===0&&JF.state.mode==='stuck');await flingRoom(p,'r1');await p.click('#bMap');await toMapReady(p);
    ok((await p.textContent('#cGo'))==='Play room 2'&&(await p.textContent('#iFling .pill i'))==='★ 6/18','map from the win sheet keeps the win');
    await p.context().close();
  }

  // 12) 跳島動畫中不預先算音（一個音 5~40 ms，疊在動畫上會掉格；同批 A/B：CPU×4 跳島 38~40 → 47 fps）；落地後接著算
  //     背景音樂排到的音還是會當場算（音樂不能等），所以比的是「有暫停」vs「把暫停拿掉」同一段時間
  //     2026-12-20 改成數「片」不數「音」（測試：高負載下不再假紅）：以前比「跳島中多算了幾個音」（沒暫停那份要 ≥ 有暫停＋5），
  //       但沒暫停那份算得出幾個音要看 CPU 有多少空——12 支同時跑（負載 13～15）只剩 0～4 個、落地後固定等 1.2 秒也只多 2～6 個 → 同批 12/12 假紅；有暫停那份「當場算 ≤3 個」也跟牆鐘有關（跳島越慢，音樂走越多格）。
  //       現在每一幀記 stats().warm 的 slices（預先算音每算一片 +1；busy 時 step 一開頭就 return，不 +1）與 demand（音樂／音效當場算一個音 +1）：
  //       有暫停＝整段跳島 0 片（確定性的，跟機器快慢無關）、這段時間新算好的音全部是當場算的（cached 增加數＝demand 增加數）；
  //       把暫停拿掉的那份 ≥ 1 片＝證明這把尺看得到「跳島中在切片」（看不到就整項 FAIL，不會變成假綠）。
  //       落地後：輪詢到又切了 ≥ 5 片、多算好 > 5 個音（以前固定等 1.2 秒）
  {
    const grow=async off=>{const p=await open(b,{width:412,height:915});
      if(off)await p.evaluate(()=>{ISLANDS.fling.AU.busy=()=>{};ISLANDS.loop.AU.busy=()=>{};});
      await p.click('#bPlay');await toMapReady(p);
      // 每一幀在頁面裡記下（跳島進度, 已算好的音數, 預先算音的片數, 當場算的音數）——不用固定毫秒取樣，平行跑掉幀也量得準
      await p.evaluate(()=>{window.__s=[];(function f(){const h=JI.hop,a=GLAUDIO.stats();__s.push([h?h.t:-1,a?a.cached:-1,a?a.warm.slices:-1,a?a.warm.demand:-1]);if(__s.length<4000)requestAnimationFrame(f);})();});
      await p.click('#iLoop');await toMapReady(p);const land=await p.evaluate(()=>{const a=GLAUDIO.stats();return {c:a.cached,s:a.warm.slices};});
      const resumed=await poll(p,L=>{const a=GLAUDIO.stats();return a.warm.slices>=L.s+5&&a.cached-L.c>5&&{slices:a.warm.slices-L.s,cached:a.cached-L.c};},land,20000);
      const s=await p.evaluate(()=>__s);await p.context().close();
      const H=s.filter(x=>x[0]>=0),a=H[0],z=H[H.length-1];
      return {span:a&&z?+(z[0]-a[0]).toFixed(2):0,frames:H.length,slices:a&&z?z[2]-a[2]:null,cached:a&&z?z[1]-a[1]:null,demand:a&&z?z[3]-a[3]:null,after:resumed||null};};
    const on=await grow(false),off=await grow(true);
    ok(on.span>=0.4&&off.span>=0.4&&on.slices===0&&on.cached===on.demand&&off.slices>=1&&!!on.after,'audio prewarm waits during a hop, resumes after landing',JSON.stringify({paused:on,unpaused:off}));
    // b) 彈系引擎（JFAUDIO：彈彈島／風車島／糖果門島／餅乾島／糖管島共用）也一樣（0.10.1 加的；2026-12-21 補測試）。上面 a 是彈彈島跳到圈圈島、量的是圈圈型引擎，
    //    把彈系 step() 的 busy 檢查拿掉整套照樣綠（製作人 12/21 實測）→ 這一項專門量彈系引擎，做法跟 a 一樣數「片」。
    //    歌什麼時候排進去：點島 → hopTo() 裡 sound(id) → JFAUDIO.island(id) → E.theme(id) → warmTheme(id) 排進佇列，接著同一個點擊處理裡 busy(true)
    //      （先排、再停；step 最快 60 ms 後才輪到）→ 有暫停的那份，跳島中一片都不能切，跟機器快慢無關。
    //    從哪座島出發：彈彈島，而且等開機那一批（彈彈島＋音效）算完、佇列是空的，再跳到還沒去過的風車島——跳島中佇列裡只有「點的那一刻才排進去」的風車島的歌。
    //      ⚠ 跳到彈彈島量不到（它的音全在開機那一批，themeJobs('fling') 是空的，算完之後跳回去佇列一直是空的）；跳到去過的島也一樣（warmed 裡有了，不再排）。
    //    每一幀記 JFAUDIO.stats()：跳島進度、cached、warm.slices／demand／left、pending——
    //      有暫停：跳島第一幀佇列裡就有東西（left>0；pending 只記錄——排程器可能在第一幀之前就換過去了），整段跳島 0 片、這段時間新算好的音全是當場算的（cached 增加數＝demand 增加數）；
    //        落地那一刻佇列還有東西（看得到「接著算」），之後輪詢到又切了 ≥5 片、多算好 >5 個音，或佇列清空（上限 20 秒）。
    //      把彈系的暫停拿掉的那份（JFAUDIO.busy 換成空函式）跳島中 ≥1 片＝這把尺看得到「跳島中在切片」；看不到就整項 FAIL，不會變成假綠
    //    0.11.2：音樂要用、還沒算好的音改由急件工作分片算（warm.urg＝急件算好的音數；跳島中照樣會算，因為下一拍就要響——以前是當場一口氣算），
    //      所以「這段時間新算好的音」＝當場算的（demand）＋急件算好的（urg）；預先算音（slices）照樣 0 片。舊版沒有 urg＝0
    {
      const growF=async off=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB_OPEN}});
        if(off)await p.evaluate(()=>{JFAUDIO.busy=()=>{};});
        await p.click('#bPlay');await toMapReady(p);
        const idle=await poll(p,()=>{const s=JFAUDIO.stats();return s&&s.warm&&s.warm.left===0&&{theme:s.theme,cached:s.cached,slices:s.warm.slices};},null,90000);   // 開機那一批先算完（不節流）
        await p.evaluate(IV=>{if(!new Function('id','return ('+IV+')(id)')('wind'))JI.camTo('wind');},INVIEW.toString());
        await p.evaluate(()=>{window.__f=[];(function f(){const h=JI.hop,a=JFAUDIO.stats();__f.push([h?h.t:-1,a?a.cached:-1,a?a.warm.slices:-1,a?a.warm.demand:-1,a?a.warm.left:-1,a&&a.pending||'',a?a.warm.urg||0:-1]);if(__f.length<4000)requestAnimationFrame(f);})();});
        await p.click('#iWind');await toMapReady(p);const land=await p.evaluate(()=>{const a=JFAUDIO.stats();return {at:JI.at,c:a.cached,s:a.warm.slices,left:a.warm.left};});
        // 落地後：又切片了（≥5 片、多算好 >5 個音；佇列先清空也算——風車島這次只排 16 個左右，CPU 忙時跳島越久、當場算掉的越多）
        const resumed=await poll(p,L=>{const a=JFAUDIO.stats();return a.warm.slices>L.s&&(a.warm.left===0||a.warm.slices>=L.s+5&&a.cached-L.c>5)&&{slices:a.warm.slices-L.s,cached:a.cached-L.c,left:a.warm.left};},land,20000);
        const s=await p.evaluate(()=>__f),errs=p._errs.slice();await p.context().close();
        const H=s.filter(x=>x[0]>=0),a=H[0],z=H[H.length-1];
        return {idle:!!idle&&idle.theme==='fling',at:land.at,landLeft:land.left,span:a&&z?+(z[0]-a[0]).toFixed(2):0,frames:H.length,queued:a?a[4]:null,pending:a?a[5]:null,
          slices:a&&z?z[2]-a[2]:null,cached:a&&z?z[1]-a[1]:null,demand:a&&z?z[3]-a[3]:null,urg:a&&z?z[6]-a[6]:null,after:resumed||null,errs};};
      const on=await growF(false),off=await growF(true);
      ok(on.idle&&off.idle&&on.at==='wind'&&off.at==='wind'&&on.span>=0.4&&off.span>=0.4&&on.queued>0&&
        on.slices===0&&on.cached===on.demand+on.urg&&off.slices>=1&&on.landLeft>0&&!!on.after&&on.errs.length===0&&off.errs.length===0,
        'fling engine: hopping to an island whose song is not rendered yet queues it at once, but slices nothing during the hop; resumes after landing',JSON.stringify({paused:on,unpaused:off}));
    }
  }

  // 13) 全破的旗子不可以插在英雄站的位置（第一版圈圈島的旗桿從英雄頭後面冒出來；只有全破之後才看得到，所以測試沒抓到）
  {
    const p=await open(b,{width:412,height:915});
    // 旗桿＋旗面各一個框（整面旗當一個大框會誤判彈彈島）；英雄落地彈跳最高抬 0.18×IR。拿舊位置算：圈圈島每種大小都重疊 11～26 px
    const r=await p.evaluate(()=>{const {SPOT,FLAG}=JI.geo,bad=[];
      for(const IR of [34,40,46,53,60,71,84,100,120])for(const id of ['fling','loop','wind','door','cookie','drift','pipe','mirror','film']){/* 0.11.0 加鏡子島；0.12.0 加果凍膜島 */const hr=Math.max(12,Math.min(30,IR*0.26)),[sx,sy]=SPOT[id],[ox,oy,dir]=FLAG[id],fx=ox*IR,fy=oy*IR;
        const boxes=[[fx-0.03*IR,fx+0.03*IR,fy-0.1*IR,fy+0.4*IR],[Math.min(fx,fx+dir*0.32*IR),Math.max(fx,fx+dir*0.32*IR),fy-0.1*IR,fy+0.1*IR]];
        for(const lift of [0,0.18]){const cx=sx*IR,cy=sy*IR-lift*IR;
          for(const [x0,x1,y0,y1] of boxes){const nx=Math.max(x0,Math.min(x1,cx)),ny=Math.max(y0,Math.min(y1,cy));if(Math.hypot(nx-cx,ny-cy)<hr){bad.push({IR,id,lift});break;}}}}
      return bad;});
    ok(r.length===0,'cleared flag never overlaps the hero',JSON.stringify(r));
    await p.context().close();
  }

  // 14) 試玩版④的新機關（真的開頁面跑）：開關打開同色的門、門關著擋路、重來門又關上；風有事件有聲音；預覽線終點標出「會按到開關」
  {
    const p=await open(b,{width:412,height:915},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    const cnt=()=>p.evaluate(()=>{const s=ISLANDS.fling.AU.stats();return s?{...s.counts}:{};});
    // 開關（r8＝糖果門島第 1 間）：預覽線的終點就說會按到開關
    await p.evaluate(()=>JF.go(0,'door'));await poll(p,()=>JI.cur==='door'&&JF.key==='r8'&&JF.state.mode==='stuck');
    const pv=await p.evaluate(()=>{const C=JFCORE,room=C.buildRoom(C.ROOMS[7]),st=C.newState(room),r=267*Math.PI/180,e=C.preview(st,room,Math.cos(r),Math.sin(r),0.84,1).end;return e&&{kind:e.kind,btn:e.btn};});
    const c0=await cnt();
    await p.evaluate(()=>JF.shoot(267,0.84));await waitRest(p);await p.waitForTimeout(150);
    const s1=await p.evaluate(()=>({open:JF.state.open,mode:JF.state.mode}));const c1=await cnt();
    await p.click('#bRestart');await poll(p,()=>JF.state.launches===0);const s2=await p.evaluate(()=>JF.state.open);
    ok(pv&&pv.kind==='stick'&&pv.btn===1&&s1.open===1&&s1.mode==='stuck'&&(c1.button||0)===(c0.button||0)+1&&s2===0,'button opens its door, preview marks it, restart closes it',JSON.stringify({pv,s1,button:[c0.button||0,c1.button||0],s2}));
    // 門關著＝擋路：同一個位置、同一發，門開著進罐子、門關著黏在門上（純核心，跟畫面無關）
    const d=await p.evaluate(()=>{const C=JFCORE,room=C.buildRoom(C.ROOMS[7]),go=(st,a,pw)=>{const r=a*Math.PI/180;C.launch(st,Math.cos(r),Math.sin(r),pw);let n=0;while(st.mode==='fly'&&n++<2400)C.step(st,room,[]);return st;};
      const a=go(C.newState(room),267,0.84),b={...a,open:0},A=go({...a},294,0.56),B=go(b,294,0.56);return {pressed:a.open,openMode:A.mode,closedMode:B.mode,closedY:Math.round(B.y)};});
    ok(d.pressed===1&&d.openMode==='won'&&d.closedMode==='stuck'&&d.closedY<380,'closed candy door blocks the jar, open one does not',JSON.stringify(d));
    // 風（r5＝風車島第 1 間）：進到上升氣流有事件、有聲音，一路被送到天花板
    await p.evaluate(()=>JF.go(0,'wind'));await poll(p,()=>JI.cur==='wind'&&JF.key==='r5'&&JF.state.mode==='stuck');const w0=await cnt();
    await p.evaluate(()=>JF.shoot(285,0.64));await waitRest(p);const w1=await cnt();const y=await p.evaluate(()=>Math.round(JF.state.y));
    const nf=await p.evaluate(()=>{const C=JFCORE,def={...C.ROOMS[4],fans:[]},room=C.buildRoom(def),st=C.newState(room),r=285*Math.PI/180;C.launch(st,Math.cos(r),Math.sin(r),0.64);let n=0;while(st.mode==='fly'&&n++<2400)C.step(st,room,[]);return Math.round(st.y);});
    ok((w1.wind||0)>(w0.wind||0)&&y<60&&nf>200,'updraft carries the jelly to the ceiling (without it the same shot stays low)',JSON.stringify({wind:[w0.wind||0,w1.wind||0],y,noFan:nf}));
    ok(p._errs.length===0,'no errors with fans, buttons and doors',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 15) 舊的 4 間存檔（試玩版③玩過的人）：紀錄照 key 留著、補成 24 間（0.7.0 起；彈彈島 6 間）；以前插的全破旗子先收起來，卡片指向第 5 間
  {
    const old=JSON.stringify({v:2,plays:3,sec:120,rooms:[3,3,3,2].map(b=>({tries:2,wins:1,best:b,fewest:2,replays:0,pops:1})),input:{screen:9,jelly:1,key:0}});
    const hub=JSON.stringify({v:1,at:'fling',opened:4,pick:['fling'],hops:2,cleared:{fling:1}});
    const p=await open(b,{width:412,height:915},'',{init:`try{if(!sessionStorage.getItem('seeded')){localStorage.setItem('jfgame.fling',${JSON.stringify(old)});localStorage.setItem('jfgame.hub',${JSON.stringify(hub)});sessionStorage.setItem('seeded','1');}}catch(e){}`});
    await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(S=>({n:Object.keys(JF.stats().rooms).length,best:S.map(k=>JF.stats().rooms[k].best).join(''),plays:JF.stats().plays,cleared:JI.stats().cleared,pill:document.querySelector('#iFling .pill i').textContent,go:document.getElementById('cGo').textContent,tiles:document.querySelectorAll('#cRooms button').length,nx:[...document.querySelectorAll('#cRooms button')].findIndex(e=>e.classList.contains('nx')),locked:['wind','door','cookie','drift','pipe','mirror','film'].filter(k=>JI.locked(k)).join()}),SETS.fling);
    ok(r.n===24&&r.best==='333200'&&r.plays===3&&!r.cleared.fling&&r.pill==='★ 11/18'&&r.go==='Play room 5'&&r.tiles===6&&r.nx===4&&r.locked==='door,cookie,drift,pipe,mirror,film'&&p._errs.length===0,'old 4-room save moves to the 6-room fling island, flag waits for the new rooms; 11 stars opens Windmill (★10) silently',JSON.stringify(r));
    await p.reload();await poll(p,()=>!!window.JI);
    const r2=await p.evaluate(S=>({n:Object.keys(JF.stats().rooms).length,best:S.map(k=>JF.stats().rooms[k].best).join(''),cleared:JI.stats().cleared}),SETS.fling);
    ok(r2.n===24&&r2.best==='333200'&&!r2.cleared.fling,'grown save is kept after reload',JSON.stringify(r2));
    await p.context().close();
  }

  // 16) 開島的邊角（0.25.0：前一座過 4 間）：開機時彈彈島剛好過了 4 間 → 圈圈島直接開、不補慶祝，風車島照鎖；只玩過 r5 → 風車島玩過了就開著、糖果門島照鎖；
  //     群島紀錄裡的欄位壞掉（unlocked 是陣列、hat 是不存在的造型、戴著還沒走到的造型）→ 修好、不當機
  {
    const p=await open(b,{width:390,height:844},'',{init:flingSave({r1:3,r2:3,r3:3,r4:1})});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(200);
    const r=await p.evaluate(()=>({cele:JI.cele,ll:JI.locked('loop'),lw:JI.locked('wind'),ld:JI.locked('door'),lc:JI.locked('cookie'),total:JI.total(),looks:JI.looks().filter(l=>l.got).map(l=>l.k).join()}));
    ok(!r.cele&&!r.ll&&r.lw&&r.ld&&r.lc&&r.total===10&&r.looks==='bow'&&p._errs.length===0,'exactly 4 rooms cleared at boot: Loop Island open, no celebration, Windmill Island still locked (★10 no longer opens it)',JSON.stringify(r));
    await p.context().close();
  }
  {
    const p=await open(b,{width:390,height:844},'',{init:flingSave({r5:3})});await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(()=>({lw:JI.locked('wind'),ld:JI.locked('door'),lc:JI.locked('cookie'),total:JI.total()}));
    ok(!r.lw&&r.ld&&r.lc&&r.total===3,'island already played stays open although the island before it has no cleared room',JSON.stringify(r));
    await p.context().close();
  }
  {
    const hub=JSON.stringify({v:1,at:'door',opened:1,pick:[],hops:0,cleared:{},unlocked:[1,2],seen:'x',got:null,hat:'tophat'});
    const p=await open(b,{width:390,height:844},'',{init:`try{if(!sessionStorage.getItem('h')){sessionStorage.setItem('h','1');localStorage.setItem('jfgame.hub',${JSON.stringify(hub)});}}catch(e){}`});
    await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(()=>({at:JI.at,ld:JI.locked('door'),hat:JI.hat,card:document.getElementById('card').classList.contains('locked'),go:document.getElementById('cGo').textContent}));
    ok(r.at==='door'&&r.ld&&r.hat===''&&r.card&&r.go==='Go to Fling Island'&&p._errs.length===0,'broken hub fields repaired; standing on a locked island is fine',JSON.stringify(r));
    await p.context().close();
    const hub2=JSON.stringify({v:1,at:'fling',opened:1,pick:[],hops:0,cleared:{},hat:'crown',got:{crown:1},seen:{crown:1}});
    const q=await open(b,{width:390,height:844},'',{init:`try{if(!sessionStorage.getItem('h')){sessionStorage.setItem('h','1');localStorage.setItem('jfgame.hub',${JSON.stringify(hub2)});}}catch(e){}`});
    await q.click('#bPlay');await toMapReady(q);await q.click('#bRoad');await poll(q,()=>JI.road);
    const r2=await q.evaluate(()=>({hat:JI.hat,on:[...document.querySelectorAll('#rLooks button.on')].map(e=>e.dataset.look).join(),crownLocked:document.querySelector('#rLooks button[data-look=crown]').classList.contains('lk')}));
    // 「走到了」記在 got：自己改紀錄塞進去的皇冠會被當成走到了（試玩版不防作弊，只要不當機、不顯示錯亂）
    ok(r2.hat==='crown'&&r2.on==='crown'&&!r2.crownLocked&&q._errs.length===0,'hand-edited save: consistent, no crash',JSON.stringify(r2));
    await q.context().close();
  }

  // 16b) 欄位不齊的舊紀錄（彈彈島只有 best／wins；圈圈島有房間是 null、input 是數字）：不當機、試玩紀錄不出現 NaN、重玩次數照常累加
  //      0.14.0：試玩紀錄只在開發模式顯示 → 這一頁加 &dev=1 才讀得到 #notes（期望沒改；一般玩家看不到紀錄由 islands 第 38 節、edge 第 34 節管）
  {
    const fl=JSON.stringify({v:3,rooms:{r1:{best:3,wins:1},r2:{best:1,wins:1}},input:{}});
    const lp=JSON.stringify({v:1,rooms:[{best:2},null,{best:1,wins:1},{best:0},{best:0},{best:0}],input:5});
    const p=await open(b,{width:390,height:844},'?lang=zh-Hant&dev=1',{init:`try{if(!sessionStorage.getItem('m')){sessionStorage.setItem('m','1');localStorage.setItem('jfgame.fling',${JSON.stringify(fl)});localStorage.setItem('jfgame.loop',${JSON.stringify(lp)});}}catch(e){}`});
    await p.click('#bPlay');await toMapReady(p);
    await p.evaluate(()=>JF.go(0,'fling'));await poll(p,()=>JI.cur==='fling'&&JF.key==='r1'&&JF.state.mode==='stuck');
    const won=await flingRoom(p,'r1');await p.click('#bAgain');const rep=await poll(p,()=>JF.stats().rooms.r1.replays===1&&JF.state.mode==='stuck');
    await p.click('#bMap');await toMapReady(p);
    const r=await p.evaluate(()=>({notes:document.getElementById('notes').textContent,R:JF.stats().rooms.r1,plays:JF.stats().plays,loopPill:document.querySelector('#iLoop .pill i').textContent,lr:GL.stats().rooms.map(R=>R.best).join(''),lin:GL.stats().input}));
    ok(!!won&&!!rep&&!/NaN|undefined|null/.test(r.notes)&&r.R.tries===2&&r.R.replays===1&&Number.isFinite(r.plays)&&r.loopPill==='★ 3/18'&&r.lr==='201000'&&typeof r.lin==='object'&&p._errs.length===0,'records with missing fields: no NaN in notes, replays and tries count up',JSON.stringify(r).slice(0,400));
    await p.context().close();
  }

  // 17) 窄螢幕（280）＋橫向矮螢幕（740×360）：星星路面板在畫面內（太矮就捲動，「好」捲得到、按得到）；最長的英文慶祝字（New look: Propeller cap!）不跑出畫面
  for(const [nm,w,h] of [['fold',280,653],['short-wide',740,360]]){
    const p=await open(b,{width:w,height:h},'',{unlock:true,init:flingSave({r1:3,r2:3,r3:3,r4:3,b1:3,b2:1,r5:3,r6:3,r7:3,r8:3,r9:3,r10:3,r11:3,r12:3})});
    await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(150);
    await p.click('#bRoad');await poll(p,()=>JI.road);
    const r=await p.evaluate(()=>{const box=document.querySelector('#road .box'),R=box.getBoundingClientRect(),bs=[...document.querySelectorAll('#rLooks button')];
      return {inV:R.top>=-0.5&&R.bottom<=innerHeight+0.5&&R.left>=-0.5&&R.right<=innerWidth+0.5,scroll:box.scrollHeight>box.clientHeight+1,min:Math.min(...bs.map(e=>{const q=e.getBoundingClientRect();return Math.min(q.width,q.height);})),
        clip:bs.some(e=>e.scrollWidth>e.clientWidth+1)};});
    await p.screenshot({path:`${OUT}/road-${nm}.png`});
    await p.click('#rClose');const closed=await poll(p,()=>!JI.road);
    ok(r.inV&&r.min>=44&&!r.clip&&closed&&p._errs.length===0,`star road fits ${nm}`,JSON.stringify(r));
    // ★40 → 再拿 2 顆過 ★42：螺旋槳帽
    await p.evaluate(()=>JF.go(5,'fling'));await poll(p,()=>JF.key==='b2'&&JF.state.mode==='stuck');await quickHat(p);await toMapReady(p);   // 0.23.0：過關動畫還沒播完就回地圖 → 新造型在地圖上說
    const c=await poll(p,()=>JI.cele&&JI.cele.kind==='hat'&&JI.celeDraw&&JI.celeDraw.txt.startsWith('New look')&&JI.celeDraw);
    await p.waitForTimeout(250);await p.screenshot({path:`${OUT}/cele-hat-${nm}.png`});
    const hb=await p.evaluate(()=>document.getElementById('bRoad').getBoundingClientRect().bottom);
    ok(c&&c.txt==='New look: Propeller cap!'&&c.left>=0&&c.right<=w&&c.top>=hb&&(await p.evaluate(()=>JI.hat))==='prop',`long celebration text stays on screen, below the top buttons ${nm}`,JSON.stringify({...c,hb}));
    await p.context().close();
  }

  // 18) 步數上限的邊角（0.2.0）：極端螢幕、兩種語言，「還能彈 N 次」「最後一下！」不被切（280 寬允許省略號）；
  //     次數一定跟著「這一回」歸位：按重來、掉到刺上、過關後再玩一次
  for(const [nm,w,h] of [['fold',280,653],['se1',320,568],['short-wide',740,360],['fhd',1920,1080]])for(const lang of ['en','zh-Hant']){
    const p=await open(b,{width:w,height:h},'?lang='+lang,{unlock:true});await p.click('#bPlay');await toMapReady(p);
    await p.evaluate(()=>JF.go(3,'fling'));await poll(p,()=>JF.key==='r4'&&JF.state.mode==='stuck');
    const H=()=>p.evaluate(()=>{const e=document.getElementById('hStatus'),btn=[...document.querySelectorAll('#hud button')].filter(x=>x.offsetParent).map(x=>x.getBoundingClientRect());
      return {t:e.textContent,clip:e.scrollWidth>e.clientWidth+1,fits:btn.every(r=>r.right<=innerWidth&&r.left>=0)};});
    const a=await H();for(let i=0;i<3;i++){await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(()=>JF.shoot(270,0.12));await waitRest(p);}const c=await H();
    if(lang==='en'&&nm==='short-wide')await p.screenshot({path:`${OUT}/limit-${nm}.png`});
    ok(a.fits&&c.fits&&(w<320||(!a.clip&&!c.clip))&&/4/.test(a.t)&&(c.t==='Last fling!'||c.t==='最後一下！')&&p._errs.length===0,`step counter ${nm} ${w}x${h} ${lang}`,JSON.stringify({a,c}));
    await p.context().close();
  }
  {
    const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    await p.evaluate(()=>JF.go(3,'fling'));await poll(p,()=>JF.key==='r4'&&JF.state.mode==='stuck');
    const L=()=>p.evaluate(()=>({n:JF.state.launches,t:document.getElementById('hStatus').textContent,out:JF.out}));
    const tiny=async k=>{for(let i=0;i<k;i++){await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(()=>JF.shoot(270,0.12));await waitRest(p);}};
    await tiny(3);await p.click('#bRestart');await poll(p,()=>JF.state.launches===0);const r1=await L();
    await tiny(2);await p.evaluate(()=>JF.shoot(180,0.7));await retry(p);await poll(p,()=>JF.state.launches===0&&JF.state.mode==='stuck',null,6000);const r2=await L();const pops=await p.evaluate(()=>JF.stats().rooms.r4.pops);
    await tiny(1);for(const [a,pw] of [[272,0.78],[240,0.66]]){await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]);await waitRest(p);}
    await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);await p.click('#bAgain');await poll(p,()=>JF.flow==='play'&&JF.state.launches===0);const r3=await L();
    ok([r1,r2,r3].every(r=>r.n===0&&r.t==='4 flings left'&&!r.out)&&pops===1&&p._errs.length===0,'counter resets on restart, on spikes, and on try again',JSON.stringify({r1,r2,r3,pops}));
    await p.context().close();
  }

  // 19) 圈圈島步數上限的邊角（0.3.0）：極端螢幕、兩種語言，「還能圈 N 次 · 🍬」「最後一圈！」不被切（280 寬允許省略號）；
  //     次數跟著「這一回」歸位：按重來、過關後再玩一次；
  //     第 N 圈不是空圈而是「碰到刺斷掉」（另一條路徑 breakLine）也要用完；太短的斷線（< MIN_LEN）不算一圈、不會用完；
  //     第 N 圈圈到剪剪蟲（cutIn）也算用完
  {
    const EMPTY=`(()=>{const C=GLCORE,st=GL.state,d=GL.def,R=26;let best=null;
      for(let x=C.M+R+12;x<=C.W0-C.M-R-12;x+=10)for(let y=C.M+R+12;y<=C.H0-C.M-R-12;y+=10){
        let m=1e9;for(const a of st.g)if(a.alive)m=Math.min(m,Math.hypot(a.x-x,a.y-y)-R-C.GR);
        for(const s of d.spikes)m=Math.min(m,Math.abs(Math.hypot(s.x-x,s.y-y)-R)-s.r);
        if(st.cut)m=Math.min(m,Math.hypot(st.cut.x-x,st.cut.y-y)-R-C.CUT_R);
        if(!best||m>best.m)best={x,y,R,m};}
      return best;})()`;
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
    const scr=(p,x,y)=>p.evaluate(([x,y])=>GL.toScreen(x,y),[x,y]);
    const circle=async(p,x,y,R)=>{const L=await p.evaluate(()=>GL.layout),s=await scr(p,x,y),r=R*L.SC;
      await p.mouse.move(s.x+r,s.y);await p.mouse.down();
      for(let i=1;i<=36;i++){const a=i/36*Math.PI*2*0.97;await p.mouse.move(s.x+Math.cos(a)*r,s.y+Math.sin(a)*r);await p.waitForTimeout(8);}
      await p.mouse.up();await poll(p,()=>!GL.drawing);};
    const stroke=async(p,a,z,n)=>{const s=await scr(p,a[0],a[1]),e=await scr(p,z[0],z[1]);await p.mouse.move(s.x,s.y);await p.mouse.down();
      for(let i=1;i<=n;i++){await p.mouse.move(s.x+(e.x-s.x)*i/n,s.y+(e.y-s.y)*i/n);await p.waitForTimeout(8);}await p.mouse.up();await poll(p,()=>!GL.drawing);};
    const empty=async p=>{const e=await p.evaluate(EMPTY);await circle(p,e.x,e.y,e.R);return p.evaluate(()=>GL.lastLoop&&GL.lastLoop.why);};
    const enter=async(p,i)=>{await p.evaluate(i=>GL.go(i),i);await poll(p,i=>JI.cur==='loop'&&GL.room===i&&GL.flow==='play',i);await p.evaluate(()=>GL.freeze(true));};
    const H=p=>p.evaluate(()=>{const e=document.getElementById('hStatus'),btn=[...document.querySelectorAll('#hud button')].filter(x=>x.offsetParent).map(x=>x.getBoundingClientRect());
      return {t:e.textContent,last:e.classList.contains('last'),clip:e.scrollWidth>e.clientWidth+1,fits:btn.every(r=>r.right<=innerWidth&&r.left>=0)};});
    for(const [nm,w,h] of [['fold',280,653],['se1',320,568],['short-wide',740,360],['fhd',1920,1080]])for(const lang of ['en','zh-Hant']){
      const p=await open(b,{width:w,height:h},'?lang='+lang,{unlock:true});await p.click('#bPlay');await toMapReady(p);
      await enter(p,3);const a=await H(p);const why=[];for(let i=0;i<1;i++)why.push(await empty(p));const c=await H(p);
      if(lang==='en'&&nm==='short-wide')await p.screenshot({path:`${OUT}/loop-limit-${nm}.png`});
      const want=lang==='en'?['2 loops left · 🍬 0/12','Last loop! · 🍬 0/12']:['還能圈 2 次 · 🍬 0/12','最後一圈！ · 🍬 0/12'];   // 0.5.0：r4 上限＝三星門檻 2
      ok(a.fits&&c.fits&&(w<320||(!a.clip&&!c.clip))&&a.t===want[0]&&!a.last&&c.t===want[1]&&c.last&&why.join()==='empty'&&p._errs.length===0,`loop counter ${nm} ${w}x${h} ${lang}`,JSON.stringify({a,c,why}));
      await p.context().close();
    }
    const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    const L=()=>p.evaluate(()=>({n:GL.loops,t:document.getElementById('hStatus').textContent,out:GL.out,left:GL.state.left}));
    // 重來：空圈 1 次 → 重來 → 歸零
    await enter(p,3);await empty(p);const pre=await L();await p.click('#bRestart');await poll(p,()=>GL.loops===0&&GL.flow==='play');await p.evaluate(()=>GL.freeze(true));const r1=await L();
    // 過關後再玩一次：每圈至少要抓「剩下的 ÷ 還能圈幾次」才圈（三星門檻內抓完）
    for(let k=0;k<4&&await p.evaluate(()=>GL.state.left>0&&!GL.out);k++){
      const bb=await p.evaluate(B=>{const K=Math.ceil(GL.state.left/Math.max(1,GL.limit-GL.loops));for(let i=0;i<300;i++){const b=eval(B);if(b&&b.ids.length>=K)return b;GL.advance(0.1);}return eval(B);},BEST);
      if(!bb)break;await circle(p,bb.x,bb.y,bb.R);}
    await p.evaluate(()=>GL.freeze(false));
    const won=await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,6000);const wl=await L();
    await p.click('#bAgain');await poll(p,()=>GL.flow==='play'&&GL.loops===0&&GL.state.left===12);const r2=await L();
    ok(pre.n===1&&[r1,r2].every(r=>r.n===0&&r.t==='2 loops left · 🍬 0/12'&&!r.out)&&!!won&&wl.n<=2&&p._errs.length===0,'loop counter resets on restart and on try again',JSON.stringify({pre,r1,wl,r2}));
    // r3（N＝3、有刺）：空圈 2 次 → 太短的斷線（不算）→ 長的斷線＝第 3 圈 → 用完
    await p.click('#bMap');await toMapReady(p);await enter(p,2);
    const w4=[];for(let i=0;i<2;i++)w4.push(await empty(p));const s4=await L();
    await stroke(p,[146,236],[180,236],6);const sh=await p.evaluate(()=>({...GL.lastLoop,loops:GL.loops,out:GL.out}));await p.waitForTimeout(200);const shOut=await p.evaluate(()=>GL.out);
    await stroke(p,[60,236],[180,236],16);const lg=await p.evaluate(()=>({...GL.lastLoop,loops:GL.loops,out:GL.out,banner:GL.banner}));await retry(p);
    const back=await poll(p,()=>!GL.out&&GL.loops===0&&GL.state.left===GL.def.n,null,6000);
    ok(w4.join()==='empty,empty'&&s4.t==='Last loop! · 🍬 0/8'&&sh.why==='spike'&&!sh.counted&&sh.loops===2&&!sh.out&&!shOut
      &&lg.why==='spike'&&lg.counted&&lg.loops===3&&lg.out&&lg.banner===0&&!!back&&p._errs.length===0,'spike-broken line: too short does not count, a long one as the last loop runs out',JSON.stringify({s4,sh,lg}));
    // r5（N＝4、有剪剪蟲）：空圈 3 次 → 第 4 圈把剪剪蟲圈進去 → 用完
    await p.click('#bMap');await toMapReady(p);await enter(p,4);
    const w5=[];for(let i=0;i<3;i++)w5.push(await empty(p));
    const cut=await p.evaluate(()=>GL.state.cut&&{x:GL.state.cut.x,y:GL.state.cut.y});
    if(cut)await circle(p,Math.max(52,Math.min(308,cut.x)),Math.max(52,Math.min(428,cut.y)),40);
    const ci=await p.evaluate(()=>({...GL.lastLoop,loops:GL.loops,out:GL.out}));
    ok(w5.every(x=>x==='empty')&&!!cut&&ci.why==='cutIn'&&ci.counted&&ci.loops===4&&ci.out&&p._errs.length===0,'circling the snipper as the last loop runs out',JSON.stringify({w5,cut,ci}));
    await p.context().close();
  }

  // 20) 房間依序解鎖的邊角（0.4.0）：窄螢幕、橫向矮螢幕、兩種語言，鎖頭磚一樣 ≥44 px、不被切、在卡片裡；
  //     全破的島每一間都開著（「從第 1 間再玩一次」）；只有中間一間沒過（1～4、6 過了）→ 第 5 間是下一間、全部開著
  for(const [nm,w,h] of [['fold',280,653],['short-wide',740,360]])for(const lang of ['en','zh-Hant']){
    const p=await open(b,{width:w,height:h},'?lang='+lang,{unlock:true});await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(()=>{const card=document.getElementById('card').getBoundingClientRect(),bs=[...document.querySelectorAll('#cRooms button')];
      return {lk:bs.filter(e=>e.classList.contains('lk')).length,min:Math.min(...bs.map(e=>{const q=e.getBoundingClientRect();return Math.min(q.width,q.height);})),
        clip:bs.some(e=>e.scrollWidth>e.clientWidth+1||e.querySelector('b').scrollWidth>e.querySelector('b').clientWidth+1),
        inCard:bs.every(e=>{const q=e.getBoundingClientRect();return q.left>=card.left-0.5&&q.right<=card.right+0.5;})};});
    if(nm==='fold'&&lang==='en')await p.screenshot({path:`${OUT}/rooms-locked-${nm}.png`});
    ok(r.lk===5&&r.min>=44&&!r.clip&&r.inCard&&p._errs.length===0,`locked room tiles fit ${nm} ${w}x${h} ${lang}`,JSON.stringify(r));
    await p.context().close();
  }
  for(const [nm,save,want,go] of [['all',{r1:3,r2:3,r3:3,r4:3,b1:3,b2:3},'OOOOOO','Loop Island →'],['gap',{r1:3,r2:2,r3:1,r4:3,b2:3},'OOOONO','Play room 5']]){
    const p=await open(b,{width:390,height:844},'',{init:flingSave(save)});await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(()=>({t:[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''),go:document.getElementById('cGo').textContent}));
    ok(r.t===want&&r.go===go&&p._errs.length===0,`room order: ${nm}`,JSON.stringify(r));
    await p.context().close();
  }

  // 21) 三顆星才過關的邊角（0.5.0）：極端螢幕、兩種語言，房間裡的「3 顆 ★ · 最多彈 N 次」不比房間寬、失敗面板整個在畫面裡；
  //     失敗的那一刻（面板還沒跳出來）離開（掉到刺上、沒有次數了、星星沒拿齊進罐子）→ 回來是可以玩的新房間（0.4.0 以前掉刺這條會卡住）
  for(const [nm,w,h] of [['fold',280,653],['se1',320,568],['short-wide',740,360],['fhd',1920,1080]])for(const lang of ['en','zh-Hant']){
    const p=await open(b,{width:w,height:h},'?lang='+lang,{unlock:true});await p.click('#bPlay');await toMapReady(p);
    await p.evaluate(()=>JF.go(3,'door'));await poll(p,()=>JF.key==='r10'&&JF.state.mode==='stuck');await p.waitForTimeout(300);
    const g=await p.evaluate(()=>({t:JF.goalText,...JF.fit}));
    await p.click('#bMap');await toMapReady(p);await p.evaluate(()=>JF.go(0,'fling'));await poll(p,()=>JF.key==='r1'&&JF.state.mode==='stuck');
    await p.evaluate(()=>JF.shoot(279,0.8));const m=await failed(p,12000);await p.waitForTimeout(300);
    const f=await p.evaluate(()=>{const W=innerWidth,H=innerHeight,q=e=>{const r=e.getBoundingClientRect();return r.left>=-0.5&&r.right<=W+0.5&&r.top>=0&&r.bottom<=H+0.5&&e.scrollWidth<=e.clientWidth+1;};return ['fail','fTitle','fInfo','fMap','fAgain'].filter(i=>!q(document.getElementById(i)));});
    if(nm==='fold')await p.screenshot({path:`${OUT}/stars-miss-${nm}-${lang}.png`});
    ok(g.goal>0&&g.goal<=g.field&&!!m&&!f.length&&/8/.test(g.t)&&/3/.test(m.t)&&p._errs.length===0,`goal text and the fail panel fit ${nm} ${w}x${h} ${lang}`,JSON.stringify({g,m,f}));
    await p.context().close();
  }
  {
    const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    const leave=async()=>{await p.click('#bMap');await toMapReady(p);await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.flow==='play');
      const f=await poll(p,()=>JF.state.mode==='stuck'&&!JF.out&&JF.state.launches===0,null,4000);return {fresh:!!f,shot:await p.evaluate(()=>JF.shoot(270,0.12))};};
    await p.evaluate(()=>JF.go(3,'fling'));await poll(p,()=>JF.key==='r4'&&JF.state.mode==='stuck');
    await p.evaluate(()=>JF.shoot(180,0.7));await poll(p,()=>JF.state.mode==='pop',null,8000);const a1=await leave();await waitRest(p);
    await p.click('#bRestart');await poll(p,()=>JF.state.launches===0);
    for(let i=0;i<4;i++){await poll(p,()=>JF.state.mode==='stuck'&&!JF.out);await p.evaluate(()=>JF.shoot(270,0.12));await waitRest(p);}await poll(p,()=>JF.out,null,4000);const a2=await leave();await waitRest(p);
    await p.click('#bRestart');await poll(p,()=>JF.state.launches===0);
    for(const [a,pw] of [[264,0.92],[249,0.72]]){await poll(p,()=>JF.state.mode==='stuck'&&!JF.out);await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]);await waitRest(p);}
    await poll(p,()=>JF.out&&JF.outWhy==='stars',null,4000);const a3=await leave();
    ok([a1,a2,a3].every(x=>x.fresh&&x.shot)&&p._errs.length===0,'leaving while the room is starting over (pop, out of flings, missing stars): comes back fresh',JSON.stringify({a1,a2,a3}));
    await p.context().close();
  }

  // 22) 酥酥餅乾的物理邊角（0.7.0）：關卡設計組 isle5-edge.js 的 15 項原封搬進來，改成在合成後的 index.html 裡跑 JFCORE（測的是真的會出貨的那一份）
  //     小房間：兩塊橫的餅乾（id 0、1），黏在底下 → 往裡彈被擋＝不碎；預覽不改狀態；彈走才碎、之後穿得過去；擦過不算黏；碎掉不會再碎、不會動到別塊；重來全部回來
  {
    const p=await open(b,{width:390,height:844});
    const R=await p.evaluate(()=>{const C=JFCORE,out=[];const ok=(c,n,i)=>out.push([!!c,n,i===undefined?'':JSON.stringify(i)]);
      const dir=a=>[Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180)];
      const fly=(s,room)=>{let n=0;const ev=[];while(s.mode==='fly'&&n<240*9){C.step(s,room,ev);n++;}return ev;};
      const shoot=(s,room,a,p)=>{const [x,y]=dir(a);const r=C.launch(s,x,y,p);const ev=r?fly(s,room):[];return {r,ev};};
      const def={key:'t',start:[60,454],blocks:[C.box(20,300,120,16,'c'),C.box(240,300,60,16,'c')],jar:C.jar(150,392,60,76),stars:[[20,20],[30,20],[40,20]]};
      const room=C.buildRoom(def);
      ok(room.solid.filter(b=>b.t==='c').map(b=>b.ci).join()==='0,1','cookies get ids 0,1 in order');
      let s=C.newState(room);ok(s.crumb===0&&s.on===-1,'new state: nothing crumbled, not on a cookie');
      shoot(s,room,270,0.7);ok(s.mode==='stuck'&&s.on===0&&s.crumb===0&&Math.abs(s.y-330)<1,'fly up, stick under cookie 0 (on=0, not crumbled yet)',{y:s.y,on:s.on});
      const blocked=C.launch(s,0,-1,0.8);ok(!blocked&&s.crumb===0&&s.on===0&&s.mode==='stuck','fling into the cookie face is blocked and does NOT crumble it');
      const pv=C.preview(s,room,0,1,0.3,1);ok(s.crumb===0&&s.on===0&&s.mode==='stuck'&&pv.pts.length>0,'preview from a cookie leaves the real state untouched');
      shoot(s,room,90,0.2);ok(s.crumb===1&&s.on===-1&&s.mode==='stuck','fling off: cookie 0 crumbles, on=-1',{crumb:s.crumb,y:s.y});
      shoot(s,room,270,1);ok(s.mode==='stuck'&&s.y<300,'fly up again: passes where cookie 0 was, sticks higher (ceiling)',{y:+s.y.toFixed(1)});
      const s2=C.newState(room);shoot(s2,room,0,0.25);ok(s2.on===-1&&s2.crumb===0,'sliding on the caramel floor: on stays -1');
      shoot(s2,room,270,0.7);ok(s2.on===0,'stuck under cookie 0 again in a fresh round (newState restored it)');
      const s3=C.newState(room);s3.x=270;shoot(s3,room,270,0.7);ok(s3.on===1,'under cookie 1');shoot(s3,room,90,0.2);ok(s3.crumb===2,'only cookie 1 crumbles (bit 1)',{crumb:s3.crumb});
      const s4=C.newState(room);Object.assign(s4,{mode:'fly',x:80,y:329,vx:0,vy:200,fly:0});C.step(s4,room,null);ok(s4.mode==='fly'&&s4.on===-1&&s4.crumb===0,'grazing / non-sticking contact (moving away) never arms a cookie',{mode:s4.mode,on:s4.on});
      const def2={key:'t2',start:[60,454],blocks:[C.box(20,300,120,16,'c'),C.box(12,12,336,10,'k')],jar:C.jar(262,392,76,76),stars:[[20,40],[30,40],[40,40]]};
      const room2=C.buildRoom(def2);const s5=C.newState(room2);shoot(s5,room2,270,0.7);shoot(s5,room2,90,0.2);const e=shoot(s5,room2,270,1).ev;
      ok(s5.mode==='pop'&&e.some(v=>v.e==='pop'),'after the cookie is gone you can fly into the spikes above (pop)');ok(C.newState(room2).crumb===0,'restart brings every cookie back');
      const s6=C.newState(room);shoot(s6,room,270,0.7);shoot(s6,room,90,0.2);const c1=s6.crumb;shoot(s6,room,270,0.7);shoot(s6,room,90,0.3);ok(c1===1&&s6.crumb===1,'a crumbled cookie never crumbles twice / never flips other bits',{c1,c2:s6.crumb});
      return out;});
    for(const [c,n,i] of R)ok(c,'cookie core: '+n,i);
    ok(R.length===15&&p._errs.length===0,'cookie core: all 15 edge checks ran inside the composed page',JSON.stringify({n:R.length,errs:p._errs}));
    await p.context().close();
  }

  // 23) 餅乾島的存檔／開島／跳島／語言邊角（0.7.0）
  //   a. 0.6.0 全破的人（彈系 18 間全三星＝★54，群島紀錄只開了風車、糖果門）：開機時存檔長成 24 間、餅乾島直接開著
  //      （星星早就夠了 → 照 0.6.0 起的規則「開機時已經夠就直接開、不補慶祝」），三座島的全破旗子還在；卡片指向第 1 間；重新整理後一樣
  //      0.9.0：漂漂島（★40）是這份紀錄「上次看地圖之後才放上去的島」→ 不偷偷開，第一次看到地圖時慶祝「開新島」一次（餅乾島照樣不慶祝）；重新整理後不再慶祝
  //   b. 開機時糖果門島過了 3 間 → 鎖著（中文卡片「3／4」、大按鈕帶去糖果門島）；過了 4 間 → 直接開、不慶祝
  //   c. 跳島：糖果門島第 1 間打到一半 → 跳到餅乾島（音樂換回彈彈島的歌）→ 第 1 間碎了一塊之後離開 → 跳回糖果門島「繼續第 1 間」、音樂換成糖果門島的歌、
  //      接著打完 → 再跳回餅乾島「繼續第 1 間」：碎掉的還是碎的、不會再碎一次、接著打完三星
  //   d. 站在餅乾島上切語言：卡片名字、說明、名牌、房間名（讀屏）立刻換；英文模式不出現中文字；進房間後頂端是中文
  {
    const all18={};for(const k of [...SETS.fling,...SETS.wind,...SETS.door])all18[k]=3;
    const hub06=JSON.stringify({v:1,at:'door',opened:7,pick:['fling'],hops:9,cleared:{fling:1,wind:1,door:1},unlocked:{wind:1,door:1},seen:{bow:1,leaf:1,party:1,flower:1,prop:1},got:{bow:1,leaf:1,party:1,flower:1,prop:1},hat:'prop'});
    // 紀錄用 o.seed 放（不用 init script，見 open() 的說明）：這一節要重新整理
    const fl06={v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.keys(all18).map(k=>[k,{tries:2,wins:1,best:3,fewest:2,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}};
    const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':JSON.stringify(fl06),'jfgame.hub':hub06}});
    await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(250);
    const A=()=>p.evaluate(()=>({n:Object.keys(JF.stats().rooms).length,c:['c1','c2','c3','c4','c5','c6'].map(k=>JF.stats().rooms[k].best).join(''),total:JI.total(),locked:JI.locked('cookie'),unl:JI.stats().unlocked.cookie,
      cleared:Object.keys(JI.stats().cleared).sort().join(),cele:JI.cele,q:JI.celeQ.length,qs:JI.celeQ.map(c=>c.id+':'+c.kind).join(),pill:document.querySelector('#iCookie .pill i').textContent,hat:JI.hat}));
    const a0=await A();await hop(p,'cookie');
    const a1=await p.evaluate(()=>({go:document.getElementById('cGo').textContent,t:[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''),isl:document.getElementById('card').dataset.isl}));
    ok(a0.n===24&&a0.c==='000000'&&a0.total===54&&!a0.locked&&a0.unl===1&&a0.cleared==='door,fling,wind'&&a0.qs==='drift:open'&&a0.pill==='★ 0/18'&&a0.hat==='prop'&&a1.go==='Play room 1'&&a1.t==='N_____'&&a1.isl==='cookie'&&p._errs.length===0,
      '0.6.0 full-clear save: grows to 24 rooms, cookie island already open (no celebration; only the new Drift Island and, since 0.10.0, Pipe Island (★54 ≥ 50) are celebrated), old flags kept, card points to room 1',JSON.stringify({a0,a1}));
    await p.reload();await poll(p,()=>!!window.JI);await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(250);const a2=await A();
    ok(a2.n===24&&!a2.locked&&!a2.cele&&a2.q===0&&a2.total===54&&p._errs.length===0,'0.6.0 save after reload: same, no celebration (Drift Island was already celebrated)',JSON.stringify(a2));
    await p.context().close();
  }
  for(const [nm,want] of [['3',true],['4',false]]){
    const save={r1:3,r2:3,r3:3,r4:3,b1:3,b2:3,r8:3,r9:3,d1:3,...(want?{}:{r10:3})};
    const p=await open(b,{width:390,height:844},'?lang=zh-Hant',{init:flingSave(save)});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(200);
    await hop(p,'cookie');
    const r=await p.evaluate(()=>({total:JI.total(),locked:JI.locked('cookie'),cele:JI.cele,q:JI.celeQ.length,pill:document.querySelector('#iCookie .pill i').textContent,how:document.getElementById('cHow').textContent,go:document.getElementById('cGo').textContent,card:document.getElementById('card').classList.contains('locked'),rn:document.getElementById('rN').textContent}));
    const good=want?r.total===27&&r.locked&&r.card&&r.pill==='🔒 3/4'&&r.how==='在糖果門島過 4 間，這座島就會打開（3／4）'&&r.go==='去糖果門島'&&r.rn==='★ 27/180'
      :r.total===30&&!r.locked&&!r.card&&r.pill==='★ 0/18'&&r.how==='餅乾只能站一次：從上面跳走，它就碎掉了'&&r.go==='開始第 1 間'&&r.rn==='★ 30/180';
    ok(good&&!r.cele&&r.q===0&&p._errs.length===0,`${nm} rooms of Candy Door Island cleared at boot: cookie island ${want?'locked (one more to go)':'open, no celebration'} (zh-Hant)`,JSON.stringify(r));
    await p.context().close();
  }
  {
    const p=await open(b,{width:412,height:915},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
    const theme=id=>poll(p,id=>JFAUDIO.theme===id,id,6000);
    // 糖果門島第 1 間（r8）：第一發按到開關，然後回地圖（暫停）
    await hop(p,'door');await p.evaluate(()=>JF.go(0,'door'));await poll(p,()=>JI.cur==='door'&&JF.key==='r8'&&JF.state.mode==='stuck');
    await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.r8[0]);await waitRest(p);const d0=await p.evaluate(()=>({l:JF.state.launches,open:JF.state.open}));
    await p.click('#bMap');await toMapReady(p);
    // 跳到餅乾島第 1 間：前兩發（第二發從餅乾上跳走＝碎一塊），回地圖
    await hop(p,'cookie');await p.evaluate(()=>JF.go(0,'cookie'));await poll(p,()=>JI.cur==='cookie'&&JF.key==='c1'&&JF.state.mode==='stuck');const tc=await theme('cookie');const cr0=await p.evaluate(()=>JFAUDIO.stats().counts.crumb||0);
    for(const sh of ROUTES.c1.slice(0,2)){await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),sh);await waitRest(p);}
    const k0=await p.evaluate(()=>({l:JF.state.launches,crumb:JF.state.crumb,crumbles:JF.cookie.crumbles,body:document.body.dataset.isl}));
    const cr1=await poll(p,n=>{const c=JFAUDIO.stats().counts.crumb||0;return c>n&&c;},cr0,3000);   // 0.7.1：碎掉那一下放「喀滋」
    await p.click('#bMap');await toMapReady(p);
    // 跳回糖果門島：繼續第 1 間、糖果門島的歌、接著打完
    await hop(p,'door');const goD=await p.textContent('#cGo');await p.click('#cGo');await poll(p,()=>JI.cur==='door'&&JF.key==='r8'&&JF.state.mode==='stuck');const td=await theme('door');
    const d1=await p.evaluate(()=>({l:JF.state.launches,open:JF.state.open,body:document.body.dataset.isl}));
    await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.r8[1]);await waitRest(p);
    const wonD=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
    await p.click('#bMap');await toMapReady(p);
    // 再跳回餅乾島：繼續第 1 間，碎掉的還在碎、不再碎一次，打完
    await hop(p,'cookie');const goC=await p.textContent('#cGo');await p.click('#cGo');await poll(p,()=>JI.cur==='cookie'&&JF.key==='c1'&&JF.state.mode==='stuck');const tc2=await theme('cookie');await frames(p,12);const cr2=await p.evaluate(()=>JFAUDIO.stats().counts.crumb||0);
    const k1=await p.evaluate(()=>({l:JF.state.launches,crumb:JF.state.crumb,crumbles:JF.cookie.crumbles,frags:JF.cookie.frags,body:document.body.dataset.isl}));
    await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.c1[2]);await waitRest(p);
    const wonC=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);const g=await p.evaluate(()=>({got:JF.state.got,l:JF.state.launches}));
    const au=await p.evaluate(()=>{const a=JI.audio();return {cookie:a.cookie.state,door:a.door.state,loop:a.loop.state,cs:a.cookie.started};});
    ok(d0.l===1&&d0.open===1&&!!tc&&!!cr1&&cr1===cr0+1&&k0.l===2&&k0.crumb>0&&k0.body==='cookie'&&goD==='Continue room 1'&&!!td&&d1.l===1&&d1.open===1&&d1.body==='door'&&!!wonD,
      'hop door → cookie → door: door room continues where it was, music follows the island (cookie plays its own song; one crumble = one crunch sound)',JSON.stringify({d0,tc:!!tc,cr0,cr1,k0,goD,td:!!td,d1,wonD:!!wonD}));
    ok(goC==='Continue room 1'&&!!tc2&&cr2===cr1&&k1.l===2&&k1.crumb===k0.crumb&&k1.crumbles===k0.crumbles&&k1.frags===0&&k1.body==='cookie'&&!!wonC&&g.got===7&&g.l===3&&au.cookie==='running'&&au.cs&&p._errs.length===0,
      'back on cookie island: the crumbled cookie is still gone (no second crumble, no second crunch), the room finishes with 3 stars',JSON.stringify({goC,tc2:!!tc2,cr2,k1,wonC:!!wonC,g,au}));
    await p.context().close();
  }
  {
    const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);await hop(p,'cookie');
    const C=()=>p.evaluate(()=>({name:document.getElementById('cName').textContent,how:document.getElementById('cHow').textContent,pill:document.querySelector('#iCookie .pill b').textContent,
      aria:document.querySelector('#cRooms button').getAttribute('aria-label'),go:document.getElementById('cGo').textContent,lang:document.documentElement.lang}));
    const en=await C();await toggleLang(p);const zh=await C();
    await p.click('#cGo');await poll(p,()=>JI.cur==='cookie'&&JF.key==='c1'&&JF.state.mode==='stuck');const room=await p.evaluate(()=>({h:document.getElementById('hRoom').textContent,goal:JF.goalText}));
    await p.click('#bMap');await toMapReady(p);await toggleLang(p);const back=await C();
    const cjk=/[\u3000-\u9fff\uff00-\uffef]/;
    ok(en.name==='Cookie Island'&&['Cookie Island','Cookie'].includes(en.pill)&&en.how==='Cookies hold you only once: jump off and they crumble away'&&en.aria==='Room 1 · Cookie steps · ★ 0/3'&&!cjk.test(Object.values(en).join(''))
      &&zh.name==='餅乾島'&&['餅乾島','餅乾'].includes(zh.pill)&&zh.how==='餅乾只能站一次：從上面跳走，它就碎掉了'&&zh.aria==='第 1 間 · 餅乾跳石 · ★ 0/3'&&zh.go==='開始第 1 間'&&zh.lang==='zh-Hant'
      &&room.h==='第 1/6 間'&&room.goal==='3 顆 ★ · 最多彈 6 次'&&back.name==='Cookie Island'&&back.aria===en.aria&&p._errs.length===0,'language switch on cookie island: card, pill, room names and the room HUD follow',JSON.stringify({en,zh,room,back}));
    await p.context().close();
  }

  // 24) 地圖捲動的邊角（0.8.0）
  //   a. 10 格（?dev=1&slots=10）在極端螢幕 × 英／中：每座島捲到它時整顆看得到、每段跳石路置中 ≥2 顆整顆露出且不被名牌蓋到、名牌不壓別的島（MAPSCAN）
  //   b. 卡片上滾輪、從卡片開始拖：地圖不動；星星路面板開著：拖、滾輪都不動；跳島途中按下去拖：不搶鏡頭（照樣落在目的地正中間）
  //   c. 捲到最底再轉成橫向、再轉回直向：鏡頭回到英雄的島
  //   d. 網址亂填（slots=abc／99、first=-3／9）→ 夾住、不出錯；mapSlots(10) 再 mapSlots(5) → 佔位島全部拿掉
  //   e. 捲不動的畫面：拖、滾輪都不動；點島時手滑 15 px 照樣跳島（捲不動就不算拖）
  //      0.9.0：6 座島之後平板（820×1180）也會捲了 → 換成 1920×1080（6 座島照樣一個畫面放得下）
  for(const [nm,w,h] of [['fold',280,653],['se1',320,568],['square',600,600],['short-wide',740,360],['fhd',1920,1080],['ultrawide',2560,1080]])for(const lang of ['en','zh-Hant']){
    const p=await open(b,{width:w,height:h},'?dev=1&slots=10&lang='+lang,{unlock:true});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(80);
    const s=await p.evaluate(MAPSCAN);
    ok(s.n===10&&s.bad.length===0&&p._errs.length===0,`10 map slots on ${nm} ${w}x${h} ${lang}: every island fully visible when scrolled to, 2+ whole stones per path, no stone or island under a name`,JSON.stringify(s));
    if(lang==='en')await p.screenshot({path:`${OUT}/map10-${nm}.png`});
    await p.context().close();
  }
  {
    const p=await open(b,{width:412,height:915},'?dev=1&slots=10');await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(100);
    const cam=()=>p.evaluate(()=>JI.cam.y);
    const cn=await p.evaluate(()=>{const r=document.getElementById('cName').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
    await p.mouse.move(cn.x,cn.y);await p.mouse.wheel(0,300);await p.waitForTimeout(120);const a1=await cam();
    await p.mouse.down();for(let k=1;k<=8;k++)await p.mouse.move(cn.x,cn.y-15*k);await p.mouse.up();await p.waitForTimeout(120);const a2=await cam();
    const sea=await p.evaluate(()=>{const cv=document.getElementById('cv');for(let y=JI.cam.top+60;y<JI.cam.bottom-40;y+=6)if(document.elementFromPoint(innerWidth/2,y)===cv)return {x:innerWidth/2,y};return null;});
    await p.click('#bRoad');await poll(p,()=>JI.road);
    await p.mouse.move(sea.x,sea.y);await p.mouse.wheel(0,300);await p.mouse.down();for(let k=1;k<=8;k++)await p.mouse.move(sea.x,sea.y-15*k);await p.mouse.up();await p.waitForTimeout(120);const a3=await cam();
    await p.click('#rClose');await poll(p,()=>!JI.road);
    // 跳島途中按下去拖
    await p.evaluate(()=>JI.hopTo('wind'));await p.mouse.move(sea.x,sea.y);await p.mouse.down();for(let k=1;k<=8;k++){await p.mouse.move(sea.x,sea.y-20*k);await p.waitForTimeout(10);}
    await poll(p,()=>JI.flow==='map'&&JI.at==='wind',null,4000);await p.mouse.up();await frames(p,3);
    const hc=await p.evaluate(()=>{const P=JI.layout.pos.wind,c=JI.cam,IR=JI.layout.IR,want=Math.max(0,Math.min(c.max,c.r+(P.y-IR*1.05+P.y+IR+24)/2-(c.top+c.bottom)/2));return {y:c.y,want,drag:c.drag};});
    ok(a1===0&&a2===0&&a3===0&&!!sea&&Math.abs(hc.y-hc.want)<=1&&!hc.drag&&p._errs.length===0,'wheel or drag on the card, or with the star road open, leaves the map alone; a drag during a hop does not steal the camera',JSON.stringify({a1,a2,a3,hc}));
    // c. 捲到最底 → 轉橫向 → 轉回直向：鏡頭回到英雄的島（風車島）
    const IVs='return ('+INVIEW.toString()+')(id)';
    await p.evaluate(()=>JI.camTo(1e9));const e0=await p.evaluate(()=>({y:JI.cam.y,max:JI.cam.max}));
    await p.setViewportSize({width:915,height:412});await poll(p,()=>JI.layout.wide);await frames(p,3);
    const l1=await p.evaluate(new Function('id',IVs),'wind'),c1=await p.evaluate(()=>({y:JI.cam.y,max:JI.cam.max}));
    await p.evaluate(()=>JI.camTo(0));await p.setViewportSize({width:412,height:915});await poll(p,()=>!JI.layout.wide);await frames(p,3);
    const l2=await p.evaluate(new Function('id',IVs),'wind'),c2=await p.evaluate(()=>({y:JI.cam.y,max:JI.cam.max}));
    ok(e0.y===e0.max&&l1&&c1.y<=c1.max&&l2&&c2.y<=c2.max&&p._errs.length===0,'scrolled away, then rotate (and back): the hero island is on screen again',JSON.stringify({e0,l1,c1,l2,c2}));
    await p.context().close();
  }
  {
    const r=[];
    for(const q of ['?dev=1&slots=abc','?dev=1&slots=99','?dev=1&slots=10&first=-3','?dev=1&slots=10&first=9','?dev=1&slots=10&first=2']){   // 0.10.0：7 座真島 → 原本的 slots=7&first=2 已經沒有佔位島，改成 8 格；0.11.0：8 座 → 9 格；0.12.0：9 座 → 10 格（first 夾成 1）
      const p=await open(b,{width:390,height:844},q);await p.click('#bPlay');await toMapReady(p);
      r.push(await p.evaluate(()=>JI.layout.ids.map(k=>k.startsWith('slot')?'_':k[0]).join('')));
      if(q.endsWith('first=2')){const back=await p.evaluate(()=>{JI.mapSlots(10);const n10=document.querySelectorAll('.isl-btn').length;JI.mapSlots(5);return {n10,n5:document.querySelectorAll('.isl-btn').length,ph:document.querySelectorAll('[data-ph]').length,ids:JI.layout.ids.join(),st:JI.stones().length};});r.push(back);}
      if(p._errs.length)r.push(p._errs);await p.context().close();
    }
    // 0.9.0：真的島有 6 座（f l w d c d）→ slots 最少 6、first 最大 4、mapSlots(5) 也只能縮回 6 格（＝拿掉全部佔位島）
    //   0.10.0：7 座（f l w d c d p）→ slots 最少 7、first 最大 3、mapSlots(5) 只能縮回 7 格
    //   0.11.0：8 座（f l w d c d p m）→ slots 最少 8、first 最大 2、mapSlots(5) 只能縮回 8 格
    //   0.12.0：9 座（f l w d c d p m f）→ slots 最少 9、first 最大 1、mapSlots(5) 只能縮回 9 格
    //   0.13.0：10 座（f l w d c d p m f b）＝SLOTS 10 格全滿 → 不管參數怎麼填都是 10 座真島、沒有佔位島（first 夾成 0）
    ok(JSON.stringify(r)===JSON.stringify(['flwdcdpmfb','flwdcdpmfb','flwdcdpmfb','flwdcdpmfb','flwdcdpmfb',{n10:10,n5:10,ph:0,ids:'fling,loop,wind,door,cookie,drift,pipe,mirror,film,buddy',st:9}]),'dev slots param: junk values clamp, no errors; going back down removes every placeholder (10 real islands fill all 10 slots)',JSON.stringify(r));
  }
  {
    // 0.12.0：9 座島之後 1920×1080 也要捲（262 px）→ 捲不動的畫面換成 2560×1440（9 座島照樣一個畫面放得下）
    const p=await open(b,{width:2560,height:1440});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(100);
    const sea=await p.evaluate(()=>{const cv=document.getElementById('cv');for(let y=JI.cam.top+60;y<JI.cam.bottom-40;y+=6)if(document.elementFromPoint(innerWidth/2,y)===cv)return {x:innerWidth/2,y};return null;});
    await p.mouse.move(sea.x,sea.y);await p.mouse.down();for(let k=1;k<=8;k++)await p.mouse.move(sea.x,sea.y-20*k);const d=await p.evaluate(()=>JI.cam);await p.mouse.up();await p.mouse.wheel(0,200);await p.waitForTimeout(120);
    const c=await p.evaluate(()=>JI.cam),L=await p.evaluate(()=>JI.layout.pos.loop);
    await p.mouse.move(L.x,L.y);await p.mouse.down();await p.mouse.move(L.x+9,L.y+12);await p.mouse.up();const h=await poll(p,()=>JI.flow==='map'&&JI.at==='loop',null,4000);
    ok(c.max===0&&c.y===0&&!d.drag&&!!h&&p._errs.length===0,'2560x1440 with 10 islands: nothing to scroll, drags and the wheel do nothing, a tap that slides 15 px still hops',JSON.stringify({max:c.max,y:c.y,drag:d.drag,h:!!h}));
    await p.context().close();
  }

  // 25) 漂漂島的邊角（0.9.0）：
  //     a. 極端螢幕 × 兩種語言：頂端「還能圈 N 次 · 🍬」不被切（280 寬允許省略號）、按鈕在畫面內；房間名字、水流提示不超出場地；有畫水流箭頭
  //     b. 壞掉的漂漂島存檔（壞 JSON／房間數不對／版本不對）→ 全新的 6 間；圈圈島的存檔逐字不變
  //     c. 「沒有次數了」那 1.3 秒內離開、再進來 → 重來的新房間可以畫；d. 畫到一半按 Esc（取消這一筆）→ 不再停住、模擬繼續
  //     e. 停住時剪剪蟲不動，但線畫過牠一樣會斷（夠長就算一圈）；f. 開發用入口的參數亂填：room 超出範圍夾到 1～6、isle 亂填不理；isle=loop 也能用
  //     0.9.0 整合：漂漂島有門檻 ★40，GL.go 會被鎖擋住 → a／b／c 先放 HUB_OPEN；f 走開發用入口（不看門檻），不用改
  {
    const EMPTY=`(()=>{const C=GLCORE,st=GL.state,d=GL.def,R=26;let best=null;
      for(let x=C.M+R+12;x<=C.W0-C.M-R-12;x+=10)for(let y=C.M+R+12;y<=C.H0-C.M-R-12;y+=10){
        let m=1e9;for(const a of st.g)if(a.alive)m=Math.min(m,Math.hypot(a.x-x,a.y-y)-R-C.GR);
        for(const s of d.spikes)m=Math.min(m,Math.abs(Math.hypot(s.x-x,s.y-y)-R)-s.r);
        if(st.cut)m=Math.min(m,Math.hypot(st.cut.x-x,st.cut.y-y)-R-C.CUT_R);
        if(!best||m>best.m)best={x,y,R,m};}
      return best;})()`;
    const scr=(p,x,y)=>p.evaluate(([x,y])=>GL.toScreen(x,y),[x,y]);
    const circle=async(p,x,y,R)=>{const L=await p.evaluate(()=>GL.layout),s=await scr(p,x,y),r=R*L.SC;
      await p.mouse.move(s.x+r,s.y);await p.mouse.down();
      for(let i=1;i<=36;i++){const a=i/36*Math.PI*2*0.97;await p.mouse.move(s.x+Math.cos(a)*r,s.y+Math.sin(a)*r);await p.waitForTimeout(8);}
      await p.mouse.up();await poll(p,()=>!GL.drawing);};
    const empty=async p=>{await p.evaluate(()=>GL.flush());const e=await p.evaluate(EMPTY);await circle(p,e.x,e.y,e.R);return p.evaluate(()=>GL.lastLoop&&GL.lastLoop.why);};
    const enterD=async(p,i)=>{await p.evaluate(i=>{GL.freeze(true);GL.go(i,'drift');},i);await poll(p,i=>JI.cur==='drift'&&GL.room===i&&GL.flow==='play',i);};
    const H=p=>p.evaluate(()=>{const e=document.getElementById('hStatus'),btn=[...document.querySelectorAll('#hud button')].filter(x=>x.offsetParent).map(x=>x.getBoundingClientRect());
      return {t:e.textContent,last:e.classList.contains('last'),clip:e.scrollWidth>e.clientWidth+1,fits:btn.every(r=>r.right<=innerWidth&&r.left>=0),fit:GL.fit,arrows:GL.water.arrows,hint:GL.hint};});
    // g. h. 0.19.0：水還在流的時候就畫下一圈（用預告的位置規劃）→ 跟等水停了才畫一樣；水流到一半回地圖再回來＝流完停好的樣子
    const flowEdges=async p=>{
      const ring=async P=>{const Q=await p.evaluate(P=>P.map(q=>GL.toScreen(q[0],q[1])),P);await p.mouse.move(Q[0].x,Q[0].y);await p.mouse.down();for(const q of Q.slice(1))await p.mouse.move(q.x,q.y);await p.mouse.up();await poll(p,()=>!GL.drawing);};
      const st0=async()=>{const s=await p.evaluate(()=>({g:GL.state.g.map(a=>({...a})),cut:GL.state.cut&&{...GL.state.cut},left:GL.state.left}));return {t:0,rnd:()=>0.5,...s};},out=[];
      for(const i of [2,3,4,5]){await enterD(p,i);await p.evaluate(()=>GL.freeze(false));const def=DS.C.ROOMS.find(r=>r.key==='dr'+(i+1)),s=await st0(),path=DS.opt(def,s,3);
        let q=s;const plan=[];for(const ids of path){plan.push(DS.sets(def,q).find(t=>t.ids.join()===ids.join()));q=DS.after(def,q,ids);}   // 三圈都先規劃好，畫的時候完全不等
        const mid=[];for(const t of plan){await ring(t.P);mid.push(await p.evaluate(()=>[GL.lastLoop.caught,GL.water.push]));}
        const won=await poll(p,()=>GL.flow==='won',null,4000);out.push({k:def.key,won:!!won,want:path.map(a=>a.length).join(),got:mid.map(m=>m[0]).join(),fast:mid[0][1]>0});}
      ok(out.every(o=>o.won&&o.want===o.got&&o.fast),'drift: drawing the next loop while the water is still moving works on the spots the bubbles showed (rooms 3-6 cleared without waiting once)',JSON.stringify(out));
      await enterD(p,2);await p.evaluate(()=>GL.freeze(false));const s=await st0(),def=DS.C.ROOMS.find(r=>r.key==='dr3'),t=DS.sets(def,s)[0],want=DS.after(def,s,t.ids);await ring(t.P);const b0=await p.evaluate(()=>GL.water.push);
      await p.click('#bMap');await toMapReady(p);await p.evaluate(()=>JI.enter('drift','resume'));await poll(p,()=>JI.cur==='drift'&&GL.flow==='play');await frames(p,10);const z=await p.evaluate(()=>({push:GL.water.push,t:GL.state.t,ahead:GL.water.ahead,loops:GL.loops,g:GL.state.g.map(a=>[a.x,a.y,a.alive])}));
      const off=Math.max(...z.g.map((a,k)=>a[2]?Math.hypot(a[0]-want.g[k].x,a[1]-want.g[k].y):0));
      ok(b0>0&&z.push===0&&z.loops===1&&Math.abs(z.t-1.6)<1e-6&&z.ahead>0&&off<0.01&&p._errs.length===0,'drift: leaving for the map while the water moves, coming back: the push is finished and the room waits for you',JSON.stringify({b0,push:z.push,t:z.t,ahead:z.ahead,off}));};
    // a.
    for(const [nm,w,h] of [['fold',280,653],['se1',320,568],['short-wide',740,360],['fhd',1920,1080]])for(const lang of ['en','zh-Hant']){
      const p=await open(b,{width:w,height:h},'?lang='+lang,{seed:{'jfgame.hub':HUB_OPEN}});await p.click('#bPlay');await toMapReady(p);
      await enterD(p,1);await frames(p,3);const a=await H(p);const why=await empty(p);const c=await H(p);
      if(nm==='fold'||nm==='short-wide')await p.screenshot({path:`${OUT}/drift-${nm}-${lang}.png`});
      const want=lang==='en'?['2 loops left · 🍬 0/6','Last loop! · 🍬 0/6']:['還能圈 2 次 · 🍬 0/6','最後一圈！ · 🍬 0/6'];
      ok(a.fits&&c.fits&&(w<320||(!a.clip&&!c.clip))&&a.t===want[0]&&c.t===want[1]&&c.last&&why==='empty'&&a.fit.name>0&&a.fit.name<=a.fit.field&&a.hint&&a.fit.hint>0&&a.fit.hint<=a.fit.hintMax+0.5&&a.arrows>=10&&p._errs.length===0,
        `drift room 2 on ${nm} ${w}x${h} ${lang}: counter, room name and water hint fit`,JSON.stringify({a,c,why}));
      await p.context().close();}
    // b.
    {const OLD=JSON.stringify({v:1,plays:2,sec:40,rooms:[3,0,0,0,0,0].map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:2,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:2,pen:0}});
      const res=[];
      for(const bad of ['{bad json','{"v":1,"rooms":[1]}','{"v":2,"plays":1,"rooms":[],"input":{}}','[1,2,3]','null']){
        const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.loop':OLD,'jfgame.drift':bad,'jfgame.hub':HUB_OPEN}});await p.click('#bPlay');await toMapReady(p);
        const r0=await p.evaluate(()=>({d:GL.stats('drift'),loop:localStorage.getItem('jfgame.loop')}));
        await enterD(p,0);const r1=await p.evaluate(()=>{let d=null;try{d=JSON.parse(localStorage.getItem('jfgame.drift'));}catch(e){}return {d,loop:localStorage.getItem('jfgame.loop')};});
        res.push({bad,n:r0.d&&r0.d.rooms&&r0.d.rooms.length,v:r0.d&&r0.d.v,best:r0.d&&r0.d.rooms?r0.d.rooms.map(R=>R.best).join(''):'',loop0:r0.loop===OLD,loop1:r1.loop===OLD,tries:r1.d&&r1.d.rooms&&r1.d.rooms[0]&&r1.d.rooms[0].tries,plays:r1.d&&r1.d.plays,errs:p._errs.length});
        await p.context().close();}
      ok(res.every(r=>r.n===6&&r.v===1&&r.best==='000000'&&r.loop0&&r.loop1&&r.tries===1&&r.plays===1&&r.errs===0),'broken drift saves reset to a fresh 6-room record; the loop save stays byte for byte the same',JSON.stringify(res));}
    // c. d. e.
    {const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.hub':HUB_OPEN}});await p.click('#bPlay');await toMapReady(p);
      await enterD(p,1);const w=[await empty(p),await empty(p)];const o=await p.evaluate(()=>({out:GL.out,loops:GL.loops}));
      await p.click('#bMap');await toMapReady(p);const fl=await p.evaluate(()=>ISLANDS.drift.flow);
      await p.evaluate(()=>JI.enter('drift','resume'));const back=await poll(p,()=>JI.cur==='drift'&&!GL.out&&GL.loops===0&&GL.state.left===GL.def.n&&GL.flow==='play',null,8000);
      const w2=await empty(p);const a2=await p.evaluate(()=>({loops:GL.loops,out:GL.out}));
      ok(w.join()==='empty,empty'&&o.out&&o.loops===2&&fl==='paused'&&!!back&&w2==='empty'&&a2.loops===1&&!a2.out,'leaving the drift island during "out of loops" comes back to a fresh room you can draw in',JSON.stringify({w,o,fl,a2}));
      // d. 畫到一半按 Esc：取消這一筆、不再停住
      await p.evaluate(()=>GL.freeze(false));const s=await scr(p,180,440);await p.mouse.move(s.x,s.y);await p.mouse.down();await p.mouse.move(s.x+40,s.y-10);await poll(p,()=>GL.hold);
      const t0=await p.evaluate(()=>GL.state.t);const w0=await p.evaluate(()=>[GL.water.t,GL.loops]);await p.keyboard.press('Escape');const rel=await poll(p,()=>!GL.drawing&&!GL.hold);await frames(p,15);const t1=await p.evaluate(()=>GL.state.t),w1=await p.evaluate(()=>[GL.water.t,GL.loops]);await p.mouse.up();
      // 0.19.0：取消的線不算一圈 → 水不流（軟糖不動）、箭頭又開始慢慢走
      ok(!!rel&&t1===t0&&w1[0]>w0[0]&&w1[1]===w0[1]&&p._errs.length===0,'Esc while drawing on the drift island cancels the line: no loop used, the water does not move, the arrows drift again',JSON.stringify({t0,t1,w0,w1}));
      // e. dr5：剪剪蟲停住的時候線畫過牠 → 斷掉、夠長算一圈
      await enterD(p,4);await p.evaluate(()=>GL.freeze(false));await frames(p,5);
      // 先在空的地方按下去（房間停住）→ 讀剪剪蟲停在哪 → 從牠左下畫到右上
      const s5=await scr(p,180,440);await p.mouse.move(s5.x,s5.y);await p.mouse.down();await p.mouse.move(s5.x+6,s5.y);await poll(p,()=>GL.hold);
      const c=await p.evaluate(()=>({x:GL.state.cut.x,y:GL.state.cut.y}));const a=await scr(p,c.x-60,c.y+30),z=await scr(p,c.x+60,c.y-30);
      for(let i=1;i<=12;i++){await p.mouse.move(s5.x+6+(a.x-s5.x-6)*i/12,s5.y+(a.y-s5.y)*i/12);await p.waitForTimeout(8);}
      for(let i=1;i<=24;i++){await p.mouse.move(a.x+(z.x-a.x)*i/24,a.y+(z.y-a.y)*i/24);await p.waitForTimeout(8);}
      const cut=await poll(p,()=>GL.lastLoop&&GL.lastLoop.why==='cut'&&GL.lastLoop);await poll(p,()=>GL.water.push===0);const c2=await p.evaluate(()=>({x:GL.state.cut.x,y:GL.state.cut.y,loops:GL.loops,t:GL.state.t}));await p.mouse.up();
      // 0.19.0：線斷掉也算一圈 → 水流一段，剪剪蟲照牠的路線走 40×1.6＝64 單位
      ok(!!cut&&cut.counted&&c2.loops===1&&Math.abs(c2.t-1.6)<1e-6&&Math.abs(Math.hypot(c2.x-c.x,c2.y-c.y)-64)<0.5&&p._errs.length===0,'the snipper waits while you draw, a line drawn over it breaks and counts as a loop, then it walks exactly one push',JSON.stringify({c,c2,cut}));
      await flowEdges(p);
      await p.context().close();}
    // f.
    {const res=[];
      for(const [q,want] of [['?dev=1&isle=drift&room=99',['drift',5]],['?dev=1&isle=drift&room=abc',['drift',0]],['?dev=1&isle=drift&room=0',['drift',0]],['?dev=1&isle=bogus&room=2',[null,null]],['?dev=1&isle=loop&room=4',['loop',3]],['?dev=1&isle=constructor',[null,null]]]){
        const p=await open(b,{width:390,height:844},q);
        const r=want[0]?await poll(p,w=>JI.cur===w&&GL.flow==='play'&&{cur:JI.cur,room:GL.room},want[0],6000):(await p.waitForTimeout(400),await p.evaluate(()=>({cur:JI.cur,room:null,flow:JI.flow})));
        res.push({q,r,ok:!!(r&&r.cur===want[0]&&r.room===want[1]&&(want[0]||r.flow==='title')),errs:p._errs});await p.context().close();}
      ok(res.every(x=>x.ok&&x.errs.length===0),'dev entry parameters: room is clamped to 1~6, unknown islands are ignored, isle=loop works too',JSON.stringify(res));}
  }

  // 26) 漂漂島放上地圖的邊角（0.9.0）
  //   a. 開機時的星星門檻（0.8.1 的群島紀錄，沒有 mapN）：剛好 ★39 → 鎖著、不慶祝；剛好 ★40 → 第一次看到地圖慶祝「開新島」；
  //      群島紀錄已經是 0.9.0（mapN=6）時剛好 ★40 → 照 0.6.0 起的規則直接開、不補慶祝
  //   b. mapN 亂填（字串、負數、null、小數、物件、true、很大）→ 不當機；看過地圖之後一律記成 6、漂漂島開著；只有「很大」那種當成已經看過 6 座島（不慶祝）
  //   c. 6 座真島（沒有佔位島）× 極端螢幕 × 英／中 × 全新／全開：每座島捲到它時整顆看得到、每段跳石路 ≥2 顆整顆露出、名牌不壓別的島和跳石（MAPSCAN）
  //   d. 站在漂漂島上切語言：卡片名字、說明、名牌、房間磚（讀屏）立刻換；英文模式不出現中文字；進房間後頂端是中文
  //   e. 跳島跳到一半轉向、落在漂漂島：落地後英雄在漂漂島、版面換成橫向、鏡頭在漂漂島、落地音效走圈圈引擎
  //   f. 開機時英雄站在還鎖著的漂漂島上（手改的紀錄／以前用開發入口進過）：不當機、鏡頭在漂漂島、卡片鎖著、大按鈕帶去拿星星
  //   g. 開發用入口（?dev=1&isle=drift）不看門檻：全新紀錄也進得去；但 JI.enter／GL.go 照樣被鎖擋住；沒有 dev 就沒有 JI.devEnter；進去過也不會因此打開
  {
    // 每一小節包在 safe() 裡：丟例外（例如被測的東西壞了、按鈕等不到）→ 記成 FAIL、收掉還開著的分頁，接著跑下一小節，不會整支當掉（0.9.0 故意弄壞時抓到）
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const FLS=o=>JSON.stringify({v:3,plays:9,sec:900,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:9,jelly:0,key:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const S39=FLS({...all3([...SETS.fling,...SETS.wind]),r8:3}),S40=FLS({...all3([...SETS.fling,...SETS.wind]),r8:3,r9:1});
    const hub=o=>JSON.stringify({v:1,at:'fling',opened:5,pick:['fling'],hops:3,cleared:{fling:1,wind:1},unlocked:{wind:1,door:1,cookie:1},seen:{bow:1,leaf:1,party:1,flower:1},got:{bow:1,leaf:1,party:1,flower:1},hat:'',...o});
    const IVs=INVIEW.toString(),inV=(p,id)=>p.evaluate(([id,s])=>new Function('id','return ('+s+')(id)')(id),[id,IVs]);
    const boot=async(fl,h)=>{const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.fling':fl,'jfgame.hub':h}});await p.click('#bPlay');await toMapReady(p);
      const ce=await poll(p,()=>JI.cele&&JI.cele.id+':'+JI.cele.kind,null,1500);await frames(p,5);
      const r=await p.evaluate(()=>({total:JI.total(),lk:JI.locked('drift'),q:JI.celeQ.map(c=>c.id+':'+c.kind).join(),save:JSON.parse(localStorage.getItem('jfgame.hub'))}));
      r.ce=ce;r.mapN=r.save.mapN;r.unl=!!r.save.unlocked.drift;delete r.save;r.errs=p._errs.length;await p.context().close();return r;};
    // a.
    await safe('26a boot gate',async()=>{const a39=await boot(S39,hub({})),a40=await boot(S40,hub({})),n40=await boot(S40,hub({mapN:6}));
      ok(a39.total===39&&a39.lk&&!a39.ce&&a39.mapN===10&&!a39.unl&&a40.total===40&&!a40.lk&&a40.ce==='drift:open'&&a40.mapN===10&&a40.unl&&n40.total===40&&!n40.lk&&!n40.ce&&n40.unl&&!a39.errs&&!a40.errs&&!n40.errs,
        'boot with an 0.8.1 hub: ★39 keeps Drift Island locked; ★40 opens it with a celebration on the first map; a 0.9.0 hub at ★40 opens it quietly (the 0.6.0 rule)',JSON.stringify({a39,a40,n40}));});
    // b.
    await safe('26b junk mapN',async()=>{const res=[];
      for(const v of ['"x"','-1','null','2.5','3','{}','true','99','[6]']){const h=hub({}).slice(0,-1)+`,"mapN":${v}}`;const r=await boot(S40,h);
        const n=JSON.parse(v),want=typeof n==='number'&&n>=0&&n>=6?'quiet':'cele';res.push({v,want,ce:r.ce,mapN:r.mapN,unl:r.unl,errs:r.errs,ok:r.errs===0&&r.mapN===10&&r.unl&&!r.lk&&(want==='cele'?r.ce==='drift:open':!r.ce)});}
      ok(res.every(x=>x.ok),'junk mapN in the hub save: no crash; saved as 10 after the first map (0.13.0); Drift Island opens (celebrated unless mapN already says 6+)',JSON.stringify(res));});
    // c.
    for(const [nm,w,h] of [['fold',280,653],['se1',320,568],['square',600,600],['short-wide',740,360],['fhd',1920,1080],['ultrawide',2560,1080]])for(const lang of ['en','zh-Hant'])for(const open_ of [false,true]){
      await safe(`26c ${nm} ${lang} ${open_?'open':'fresh'}`,async()=>{
      const p=await open(b,{width:w,height:h},'?lang='+lang,{unlock:open_});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(60);
      const s=await p.evaluate(MAPSCAN);const lk=await p.evaluate(()=>[...document.querySelectorAll('.isl-btn.locked')].map(e=>e.dataset.isl).join());
      ok(s.n===10&&s.bad.length===0&&lk===(open_?'':'loop,wind,door,cookie,drift,pipe,mirror,film,buddy')&&p._errs.length===0,`10 real islands on ${nm} ${w}x${h} ${lang} ${open_?'all open':'fresh'}: every island fully visible when scrolled to, 2+ whole stones per path, no stone or island under a name`,JSON.stringify({...s,lk}));
      if(lang==='en'&&!open_&&(nm==='fold'||nm==='short-wide'))await p.screenshot({path:`${OUT}/map6-${nm}.png`});
      await p.context().close();});}
    // d.
    await safe('26d language',async()=>{const p=await open(b,{width:390,height:844},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);await hop(p,'drift');
      const C=()=>p.evaluate(()=>({name:document.getElementById('cName').textContent,how:document.getElementById('cHow').textContent,pill:document.querySelector('#iDrift .pill b').textContent,
        aria:document.querySelector('#cRooms button').getAttribute('aria-label'),go:document.getElementById('cGo').textContent,lang:document.documentElement.lang,all:document.getElementById('card').innerText+' '+[...document.querySelectorAll('.isl-btn')].map(e=>e.innerText+' '+e.getAttribute('aria-label')).join(' ')}));
      const cjk=/[\u3000-\u9fff\uff00-\uffef]/;const en=await C();await toggleLang(p);await frames(p,2);const zh=await C();
      await p.click('#cGo');await poll(p,()=>JI.cur==='drift'&&GL.flow==='play');const room=await p.evaluate(()=>document.getElementById('hRoom').textContent);
      await p.click('#bMap');await toMapReady(p);await toggleLang(p);await frames(p,2);const back=await C();
      ok(en.name==='Drift Island'&&en.how==='Watch where the water goes, then loop the gummies'&&['Drift Island','Drift'].includes(en.pill)&&en.aria==='Room 1 · Go with the flow · ★ 0/3'&&!cjk.test(en.all)
        &&zh.name==='漂漂島'&&['漂漂島','漂漂'].includes(zh.pill)&&zh.how==='看水往哪裡流，再把軟糖圈起來'&&zh.aria==='第 1 間 · 順著水流 · ★ 0/3'&&zh.go==='開始第 1 間'&&zh.lang==='zh-Hant'
        &&room==='第 1/6 間'&&back.name==='Drift Island'&&back.aria===en.aria&&!cjk.test(back.all)&&p._errs.length===0,'language switch on Drift Island: card, pill, room names and the room HUD follow; no CJK in English',JSON.stringify({en:{...en,all:undefined},zh:{...zh,all:undefined},room,back:{...back,all:undefined}}));
      await p.context().close();});
    // e.
    await safe('26e rotate mid-hop',async()=>{const p=await open(b,{width:412,height:915},'',{unlock:true});await p.click('#bPlay');await toMapReady(p);
      await p.evaluate(()=>JI.camTo('drift'));await p.click('#iDrift');await p.waitForTimeout(150);const mid=await p.evaluate(()=>JI.flow);await p.setViewportSize({width:915,height:412});
      const landed=await poll(p,()=>JI.flow==='map'&&JI.at==='drift',null,5000);const seen=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('drift'),[IVs],3000);
      const m=await p.evaluate(MAPCHK),t=await p.evaluate(()=>((GLAUDIO.stats()||{counts:{}}).counts.touch||0));
      ok(mid==='hop'&&!!landed&&!!seen&&m.ok&&m.wide&&t===1&&p._errs.length===0,'rotate mid-hop to Drift Island: lands there, landscape layout, camera on Drift Island, loop-engine landing sound',JSON.stringify({mid,landed:!!landed,seen:!!seen,t,m}));
      await p.screenshot({path:`${OUT}/rotated-drift.png`});await p.context().close();});
    // f.
    await safe('26f hero on locked drift',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':JSON.stringify({v:1,at:'drift',opened:2,pick:['fling'],hops:1,cleared:{},g:1})}});await p.click('#bPlay');await toMapReady(p);await frames(p,10);
      const r=await p.evaluate(()=>({at:JI.at,lk:JI.locked('drift'),card:document.getElementById('card').classList.contains('locked'),isl:document.getElementById('card').dataset.isl,go:document.getElementById('cGo').textContent,cele:JI.cele,cam:JI.cam.y}));const v=await inV(p,'drift');
      await p.click('#cGo');await poll(p,()=>JI.flow==='map'&&JI.at==='fling',null,5000);const h2=await p.evaluate(()=>({at:JI.at,flow:JI.flow}));
      ok(r.at==='drift'&&r.lk&&r.card&&r.isl==='drift'&&r.go==='Go to Fling Island'&&!r.cele&&r.cam>0&&v&&h2.at==='fling'&&h2.flow==='map'&&p._errs.length===0,'hero standing on a locked Drift Island at boot: camera on it, locked card, the big button hops to Fling Island',JSON.stringify({r,v,h2}));
      await p.context().close();});
    // g.
    await safe('26g dev entry',async()=>{const p=await open(b,{width:390,height:844},'?dev=1&isle=drift&room=2');const r=await poll(p,()=>JI.cur==='drift'&&GL.flow==='play'&&{room:GL.room,key:GL.key,lk:JI.locked('drift')},null,6000);
      await p.click('#bMap');await toMapReady(p);const back=await p.evaluate(()=>({at:JI.at,lk:JI.locked('drift'),card:document.getElementById('card').classList.contains('locked')}));
      const q=await open(b,{width:390,height:844},'?dev=1');await q.click('#bPlay');await toMapReady(q);const r2=await q.evaluate(()=>{JI.enter('drift',1);GL.go(1,'drift');return {dev:typeof JI.devEnter};});await frames(q,10);const c2=await q.evaluate(()=>({cur:JI.cur,flow:JI.flow}));
      const z=await open(b,{width:390,height:844},'');const r3=await z.evaluate(()=>typeof JI.devEnter);
      ok(!!r&&r.room===1&&r.key==='dr2'&&r.lk&&back.at==='drift'&&back.lk&&back.card&&r2.dev==='function'&&c2.cur===null&&c2.flow==='map'&&r3==='undefined'&&p._errs.length===0&&q._errs.length===0&&z._errs.length===0,
        'dev entry ignores the gate on a fresh save (and does not unlock it); JI.enter / GL.go still refuse; no JI.devEnter without dev',JSON.stringify({r,back,r2,c2,r3}));
      await p.context().close();await q.context().close();await z.context().close();});
  }

  // 27) 慶祝字不被名牌蓋住（0.9.2）：0.8.0 起「New island!」畫在地圖畫布上，上面那座島的名牌（DOM）疊在畫布上面 → 字被蓋住（0.9.1 量到只看得到 0～20%）
  //   a. 老玩家（★81、群島紀錄沒有 mapN）第一次看到 6 座島的地圖，慶祝「開新島」× 6 種螢幕：字畫在自己的小畫布 #fx（疊在名牌上面）、
  //      截圖真的看得到（字的黃色像素 ≥ 85%）、不壓任何名牌、不蓋英雄、整個在畫面內、在頂端按鈕下面、在卡片上面那一段；慶祝完 #fx 收起來
  //   b. 從餅乾島最後一間過關回地圖：全破慶祝（英雄站在那座島上）＋同時拿到的新帽子，一則一則看：每一則都看得到、在畫面內、不蓋英雄
  //   c. 慶祝到一半進島：#fx 立刻收起來，不會疊在房間畫面上
  //   d. （0.10.0）0.9.2 的玩家第一次看到 7 座島：只慶祝糖管島、字整個看得到（橫向時鏡頭要先移過去）
  {
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const FLS=o=>JSON.stringify({v:3,plays:9,sec:900,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:9,jelly:0,key:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const LPS=JSON.stringify({v:1,plays:1,sec:0,rooms:[0,1,2,3,4,5].map(()=>({best:3,wins:1,plays:1})),input:{touch:0,mouse:0,pen:0}});
    const OLD=k=>({'jfgame.fling':FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie])),'jfgame.loop':LPS,
      'jfgame.hub':JSON.stringify({v:1,at:'cookie',opened:3,pick:[],hops:5,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},unlocked:{wind:1,door:1,cookie:1}})});
    // 慶祝字完全不透明、鏡頭停好的那一刻量（t 0.5～1.9 秒）；回傳 null＝還沒到
    const CELECHK=()=>{const c=JI.cele,d=JI.celeDraw,fx=document.getElementById('fx');if(!c||!d||JI.hop||c.t<0.5||c.t>1.9)return null;
      if(JI.cam.drag||JI.cam.y!==(window.__cy??-1)){window.__cy=JI.cam.y;return null;}   // 0.10.0：鏡頭要完全停住（它最後 0.25 px 會直接對齊）；舊的「差 0.5 以內」在鏡頭快停時會量到移動中的字（橫向開糖管島：0.83）
      const J=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom};},ov=(a,b)=>a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b;
      const box={l:d.left-8,r:d.right+8,t:d.top,b:d.top+d.fs*1.2},F=J(fx),inF=F.l<=box.l+1&&F.r>=box.r-1&&F.t<=box.t+1&&F.b>=box.b-1;
      const pills=[...document.querySelectorAll('.isl-btn .pill')].filter(e=>ov(J(e),box)).map(e=>e.parentElement.dataset.isl);
      const L=JI.layout,P=L.pos[JI.at],S=JI.geo.SPOT[JI.at],r=Math.max(12,Math.min(30,L.IR*0.26)),hx=P.x+L.IR*S[0],hy=P.y+L.IR*S[1],hero=ov({l:hx-r,r:hx+r,t:hy-r*2.2,b:hy+r},box);
      const card=document.getElementById('card'),cT=card.classList.contains('hide')||L.wide?innerHeight:J(card).t,top=J(document.getElementById('bRoad')).b;
      const zFx=+getComputedStyle(fx).zIndex,zIs=+getComputedStyle(document.getElementById('isles')).zIndex;
      return {id:c.id,kind:c.kind,txt:d.txt,pick:c.spot&&c.spot.pick,fx:F,inF,shown:!fx.classList.contains('hide'),op:+fx.style.opacity,pills,hero,
        inV:box.l>=0&&box.r<=innerWidth&&box.t>=top&&box.b<=cT,z:zFx>zIs};};
    // 看得到多少：#fx 畫布上每一個「完全不透明的黃色字心」像素，截圖同一個位置是不是也是黃色（測試用 dsf 1、#fx 擺在整數像素 → 一個畫布像素＝一個畫面像素）
    const SEEN=async(p,F)=>{const buf=await p.screenshot({clip:{x:F.l,y:F.t,width:F.r-F.l,height:F.b-F.t}});
      return p.evaluate(async b64=>{const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();const fx=document.getElementById('fx'),W=fx.width,H=fx.height;
        if(img.width!==W||img.height!==H)return {want:0,seen:0,size:[img.width,img.height,W,H]};
        const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.drawImage(img,0,0);const s=g.getImageData(0,0,W,H).data,f=fx.getContext('2d').getImageData(0,0,W,H).data;
        const Y=(d,i)=>d[i]>225&&d[i+1]>195&&d[i+2]<150;let want=0,seen=0;for(let i=0;i<f.length;i+=4)if(f[i+3]===255&&Y(f,i)){want++;if(Y(s,i))seen++;}return {want,seen};},buf.toString('base64'));};
    // a.
    for(const [nm,w,h] of [['pixel',412,915],['iphone',390,844],['fold',280,653],['tablet',820,1180],['land',915,412],['fhd',1920,1080]])
      await safe('27a '+nm,async()=>{const p=await open(b,{width:w,height:h},'',{seed:OLD()});await p.click('#bPlay');await toMapReady(p);
        const m=await poll(p,CELECHK,null,9000);const v=m?await SEEN(p,m.fx):{want:0,seen:0};await p.screenshot({path:`${OUT}/cele-open-${nm}.png`});
        // 0.11.0：★90 → 漂漂島、糖管島、鏡子島三則「開新島」排在一起（每則 2.7 秒＋鏡頭移動），6 秒等不到全部放完 → 12 秒；0.12.0：多一則果凍膜島 → 16 秒；0.13.0：再多一則手牽手島 → 20 秒
        const gone=await poll(p,()=>!JI.cele&&document.getElementById('fx').classList.contains('hide'),null,20000);
        const R={...m,fx:undefined,...v,ratio:v.want>=200?+(v.seen/v.want).toFixed(3):0,gone:!!gone};
        ok(!!m&&m.id==='drift'&&m.kind==='open'&&m.txt==='New island!'&&m.shown&&m.inF&&m.z&&m.op===1&&R.ratio>=0.95&&m.pills.length===0&&!m.hero&&m.inV&&!!gone&&p._errs.length===0,
          `"New island!" is not hidden by island pills ${nm}: own layer above the pills, ≥95% of the text visible in a screenshot, no pill or hero under it, on screen, layer hidden afterwards`,JSON.stringify(R));});
    // d.（0.10.0）0.9.2 的玩家（群島紀錄 mapN:6、漂漂島已打開）第一次看到 7 座島：只慶祝糖管島；橫向時糖管島在畫面外 → 鏡頭先移過去，字照樣整個看得到
    const NEW7=()=>{const o=OLD();o['jfgame.hub']=JSON.stringify({...JSON.parse(o['jfgame.hub']),mapN:6,unlocked:{wind:1,door:1,cookie:1,drift:1}});return o;};
    for(const [nm,w,h] of [['pixel',412,915],['land',915,412]])
      await safe('27d '+nm,async()=>{const p=await open(b,{width:w,height:h},'',{seed:NEW7()});await p.click('#bPlay');await toMapReady(p);
        const m=await poll(p,CELECHK,null,9000);const v=m?await SEEN(p,m.fx):{want:0,seen:0};const q=await p.evaluate(()=>JI.celeQ.map(c=>c.id+':'+c.kind).join());
        const gone=await poll(p,()=>!JI.cele&&document.getElementById('fx').classList.contains('hide'),null,16000);   // 0.11.0：多一則鏡子島 → 9 秒；0.12.0：再多一則果凍膜島 → 12 秒；0.13.0：再多一則手牽手島 → 16 秒
        const st=await p.evaluate(()=>({mapN:JSON.parse(localStorage.getItem('jfgame.hub')).mapN,lk:JI.locked('pipe')}));
        const R={...m,fx:undefined,...v,ratio:v.want>=200?+(v.seen/v.want).toFixed(3):0,q,gone:!!gone,...st};
        ok(!!m&&m.id==='pipe'&&m.kind==='open'&&q==='pipe:open'&&m.shown&&m.op===1&&R.ratio>=0.95&&m.pills.length===0&&!m.hero&&m.inV&&!!gone&&st.mapN===10&&!st.lk&&p._errs.length===0,   // 0.11.0：★90 ≥ 60 → 鏡子島排在糖管島後面；0.12.0：★90 ≥ 70 → 果凍膜島再排後面
          `a 0.9.2 player (map of 6 islands seen) gets "New island!" for Pipe Island (then, since 0.11.0 / 0.12.0 / 0.13.0, Mirror, Jelly Film and Buddy Island; not Drift Island) ${nm}: fully visible, no pill or hero under it; the record now says 10 islands`,JSON.stringify(R));});
    // b.
    // ★69（彈系 54＋餅乾 15，圈圈島沒玩）→ 過了第 6 間 ★72＝金帽子的門檻：全破＋新帽子兩則慶祝排在一起
    //   0.10.0：mapN:99＝這份紀錄已經看過所有的島 → ★69 已過的新島（糖管島 ★50）開機時默默打開、不排「開新島」，這一節只看全破＋新帽子
    //   0.12.0：★69→★72 會跨過果凍膜島的門檻（★70）→ 佇列會變 cookie:clear,film:open,cookie:hat；這一節只看全破＋新帽子 → 紀錄裡果凍膜島先開著（「開新島」的字由第 31g 節量）
    //   0.23.0：新帽子在過關面板上就說了，地圖上只剩全破
    await safe('27b clear + hat',async()=>{const fl=all3([...SETS.fling,...SETS.wind,...SETS.door,'c1','c2','c3','c4','c5']);
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FLS(fl),'jfgame.hub':JSON.stringify({v:1,at:'cookie',opened:3,pick:[],hops:5,mapN:99,cleared:{fling:1,loop:1,wind:1,door:1},unlocked:{wind:1,door:1,cookie:1,drift:1,film:1},seen:{bow:1,leaf:1,party:1,flower:1,prop:1,crown:1},got:{bow:1,leaf:1,party:1,flower:1,prop:1,crown:1},hat:''})}});
      await p.click('#bPlay');await toMapReady(p);await p.evaluate(()=>JF.go(5,'cookie'));await poll(p,()=>JF.key==='c6'&&JF.state.mode==='stuck');
      const won=await flingRoom(p,'c6'),sn=await gotNew(p);await p.click('#bNext');await toMapReady(p);const q=await poll(p,()=>JI.celeQ.length&&JI.celeQ.map(c=>c.id+':'+c.kind).join(),null,4000);
      const got=[];for(let i=0;i<1;i++){const m=await poll(p,CELECHK,null,6000);if(!m)break;Object.assign(m,await SEEN(p,m.fx));m.ratio=m.want>=200?+(m.seen/m.want).toFixed(3):0;delete m.fx;got.push(m);
        await p.screenshot({path:`${OUT}/cele-${m.kind}.png`});await poll(p,k=>!JI.cele||JI.cele.kind!==k,m.kind,5000);}
      ok(!!won&&q==='cookie:clear'&&/^New look: /.test(sn||'')&&got.length===1&&got.every(m=>m.shown&&m.inF&&m.ratio>=0.95&&!m.hero&&m.inV)&&got[0].kind==='clear'&&p._errs.length===0,
        'clearing Cookie Island: the clear sheet says the new look; on the map the "cleared" text is fully visible, on screen and not over the hero',JSON.stringify({won:!!won,sn,q,got}));});
    // c.
    await safe('27c enter island mid-celebration',async()=>{const p=await open(b,{width:412,height:915},'',{seed:OLD()});await p.click('#bPlay');await toMapReady(p);
      const on=await poll(p,()=>JI.cele&&!document.getElementById('fx').classList.contains('hide'),null,6000);
      await p.evaluate(()=>JF.go(0,'cookie'));const r=await poll(p,()=>JI.cur==='cookie'&&JF.state.mode==='stuck'&&document.getElementById('fx').classList.contains('hide')&&'hidden',null,5000);
      ok(!!on&&r==='hidden'&&p._errs.length===0,'entering an island while "New island!" is showing hides the text layer at once',JSON.stringify({on:!!on,r}));});
  }

  // 28) 糖管島的邊角（0.10.0）（第 27 節留給 0.9.2 的「新的島！」字樣修正）
  //     a. 核心（在合成後的 index.html 裡跑 JFCORE）：舊房間沒有管子欄位；正進、斜進的邊（離中線 20 進、21 黏在杯緣）、往外走不吸、從出口倒著撞＝黏住；
  //        速度很小／最大都照原速出來；四個方向 × 四個方向的入口／出口；管子裡不撿星星、不吹風；兩根管子各走各的、接力；接成小圈／大圈都會破掉（不會一直轉）；
  //        很短的管子至少走 0.12 秒；預覽線穿過管子、不改真的狀態、小圈也會停；重來＝不在管子裡
  //     b. 壞掉／亂填的 jfgame.pipe → 不當機、壞的房間換成新的，好的留著；jfgame.fling 逐字不變；jfgame.fling 裡多出來的 p1～p6（例如開發版留下的）不算糖管島的星星、也不會被刪
  //     c. 在管子裡的時候：回地圖（暫停）再接著玩、轉螢幕、按 R 重來 → 結果跟沒打斷一樣／乾乾淨淨重來
  //     d. 開發用入口的參數亂填：room 超出範圍夾到 1～6；舊的島（cookie、fling）不理 isle；__proto__ 不當機；漂漂島的入口照舊
  //     e. 語言：糖管島的卡片、名牌、房間磚、房間頂端兩種語言都跟著換；英文沒有中日韓字；280 寬兩種語言卡片文字不超出
  //     f. 跳島跳到一半轉螢幕：落在糖管島、橫向版面、鏡頭在糖管島、彈系的落地音效
  //     g. 英雄站在還鎖著的糖管島（★0 的紀錄 at:'pipe'）：卡片是鎖著的、大按鈕帶你去彈彈島；h. 糖管島有過關紀錄但群島紀錄沒開：直接開（跟舊島一樣「玩過的島直接開著」）、不慶祝
  {
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const IVs=INVIEW.toString(),inV=(p,id)=>p.evaluate(([id,s])=>new Function('id','return ('+s+')(id)')(id),[id,IVs]);
    const FLS=o=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const FL72=FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]));
    const HUBP=o=>JSON.stringify({v:1,at:'fling',opened:3,pick:['fling'],hops:2,cleared:{},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1},mapN:9,...o});   // 0.11.0：mapN 7 → 8（★72 ≥ 60：mapN 7 的紀錄打開地圖會先慶祝鏡子島）；0.12.0：mapN 8 → 9（★72 ≥ 70，同理）
    const P2=[273,0.56];   // 糖管島第 2 間的第 1 下：往上丟、掉進朝上的入口、從右邊的出口出來、黏在右牆

    // a. 核心
    await safe('28a pipe core',async()=>{const p=await open(b,{width:390,height:844});
      const R=await p.evaluate(()=>{const C=JFCORE,out=[];const ok=(c,n,i)=>out.push([!!c,n,i===undefined?'':JSON.stringify(i)]);
        const J=o=>({key:'t',start:[60,454],blocks:[],jar:C.jar(262,392,76,76),stars:[[20,20],[30,20],[40,20]],...o});
        const fly=(st,o)=>Object.assign(st,{mode:'fly',fly:0,...o});
        const until=(room,st,f,max)=>{const ev=[];for(let n=0;n<(max||240*12)&&st.mode==='fly';n++){ev.length=0;C.step(st,room,ev);const e=ev.find(f);if(e)return {e,n:n+1};}return null;};
        const all=(room,st,max)=>{const ev=[],seen=[];let n=0;for(;n<(max||240*30)&&st.mode==='fly';n++){ev.length=0;C.step(st,room,ev);seen.push(...ev);}return {ev:seen,n};};
        const IN=e=>e.e==='pipe'&&e.io==='in',OUT=e=>e.e==='pipe'&&e.io==='out';
        // 1. 舊房間（0.12.0：沒有管子的房間＝24 間舊的＋6 間果凍膜島）
        const legacy=C.ROOMS.filter(r=>!r.pipes),keys0='x,y,vx,vy,mode,nx,ny,fly,launches,got,bounces,open,fan,crumb,on';
        ok(legacy.length===30&&C.ROOMS.length===36&&legacy.every(d=>{const rm=C.buildRoom(d);return rm.pipes.length===0&&!rm.solid.some(q=>q.t==='p')&&Object.keys(C.newState(rm)).join()===keys0;}),
          'the 30 rooms without pipes (24 old + 6 Jelly Film rooms since 0.12.0): no pipes, no pipe blocks, and their state has exactly the 0.9.1 fields (no pipe/pt/ps)');
        // A：入口 (100,300) 朝上（杯口 y 300～320），出口 (260,200) 朝右
        const A=C.buildRoom(J({pipes:[C.pipe(100,300,'u',260,200,'r',[[100,330],[230,330],[230,200]])]})),PA=A.pipes[0];
        let s=C.newState(A);fly(s,{x:100,y:250,vx:0,vy:300});const i2=until(A,s,IN),sp=s.ps,o2=until(A,s,OUT);
        ok(!!i2&&!!o2&&s.vx===sp&&s.vy===0&&s.x===260+C.R+1&&s.y===200&&s.pipe===-1&&s.mode==='fly'&&Math.abs(o2.n*C.DT-PA.T)<=C.DT+1e-9,
          'straight in from above: comes out just outside the exit face, moving right at exactly the entrance speed, after the pipe\'s ride time',{sp,v:[s.vx,s.vy],x:s.x,y:s.y,steps:o2&&o2.n,T:PA.T});
        const t20=C.newState(A);fly(t20,{x:120,y:270,vx:0,vy:200});const e20=until(A,t20,e=>e.e==='pipe'||e.e==='stick');
        const t21=C.newState(A);fly(t21,{x:121,y:270,vx:0,vy:200});const e21=until(A,t21,e=>e.e==='pipe'||e.e==='stick');
        ok(!!e20&&e20.e.e==='pipe'&&!!e21&&e21.e.e==='stick'&&t21.mode==='stuck'&&t21.pipe===-1,'mouth edge: 20 units off the middle still goes in; 21 units sticks to the rim (the rim is sticky like toffee)',{e20:e20&&e20.e.e,e21:e21&&e21.e.e});
        const aw=C.newState(A);fly(aw,{x:100,y:290,vx:0,vy:-200});const evA=[];C.step(aw,A,evA);
        ok(aw.pipe===-1&&!evA.some(IN)&&aw.mode==='fly','inside the mouth zone but moving away (up): not sucked in');
        const bk=C.newState(A);fly(bk,{x:310,y:200,vx:-300,vy:0});const eb=until(A,bk,e=>e.e==='pipe'||e.e==='stick');
        ok(!!eb&&eb.e.e==='stick'&&bk.mode==='stuck'&&bk.pipe===-1&&bk.nx===1,'flying into the exit backwards: sticks to the exit rim, never rides the pipe backwards (one way)',{e:eb&&eb.e.e,nx:bk.nx});
        const tn=C.newState(A);fly(tn,{x:100,y:287,vx:0,vy:1});const it=until(A,tn,IN),spT=tn.ps;until(A,tn,OUT);
        ok(!!it&&spT>0&&spT<10&&tn.vx===spT&&tn.vy===0&&isFinite(tn.x),'a tiny entrance speed (a few units/s): goes in and comes out at exactly that tiny speed (no NaN, no minimum)',{spT,v:[tn.vx,tn.vy]});
        const mx=C.newState(A);fly(mx,{x:100,y:200,vx:0,vy:C.VMAX});until(A,mx,IN);const spM=mx.ps;until(A,mx,OUT);
        ok(spM>=C.VMAX&&mx.vx===spM&&mx.vy===0,'full speed (VMAX and a little gravity): comes out at exactly the entrance speed',{spM});
        // 四個方向 × 四個方向：入口在 (180,260)、出口在 (80,90)
        const bad=[];for(const di of 'udlr')for(const dout of 'udlr'){const n=C.DIRV[di],rm=C.buildRoom(J({pipes:[C.pipe(180,260,di,80,90,dout,[])]})),q=C.newState(rm);
          fly(q,{x:180+n[0]*30,y:260+n[1]*30,vx:-n[0]*400,vy:-n[1]*400});const e1=until(rm,q,IN),v=q.ps,e2=until(rm,q,OUT),no=C.DIRV[dout];
          if(!e1||!e2||q.vx!==no[0]*v||q.vy!==no[1]*v||q.x!==80+no[0]*(C.R+1)||q.y!==90+no[1]*(C.R+1))bad.push(di+dout);}
        ok(bad.length===0,'every entrance direction × every exit direction (16): goes in from the open side and comes out the exit direction at the entrance speed',{bad});
        // 管子裡不撿星星：星星放在管身上（230,260）、出口外面（300,200）
        const SA=C.buildRoom(J({pipes:[C.pipe(100,300,'u',260,200,'r',[[100,330],[230,330],[230,200]])],stars:[[230,260],[300,200],[40,40]]}));
        const ss=C.newState(SA);fly(ss,{x:100,y:250,vx:0,vy:300});until(SA,ss,OUT);const gotOut=ss.got;all(SA,ss);
        ok(gotOut===0&&(ss.got&1)===0&&(ss.got&2)===2,'nothing is collected inside the pipe (a star on the tube stays), a star just past the exit is collected',{gotOut,got:ss.got});
        // 管子裡不吹風：入口那一條以外的管身整段在很強的上升氣流裡（入口、出口都在風外面）
        const FA=C.buildRoom(J({pipes:[C.pipe(100,300,'u',260,200,'r',[[100,330],[230,330],[230,200]])],fans:[C.fan(120,190,125,155,'u',900)]}));
        const fs_=C.newState(FA);fly(fs_,{x:100,y:250,vx:0,vy:300});const ev=[];let inS=null,wind=0;
        for(let n=0;n<240*6&&fs_.mode==='fly';n++){ev.length=0;C.step(fs_,FA,ev);for(const e of ev){if(IN(e))inS=fs_.ps;if(e.e==='wind'&&fs_.pipe>=0)wind++;}if(ev.some(OUT))break;}
        ok(inS!==null&&wind===0&&fs_.vx===inS&&fs_.vy===0,'no wind inside the pipe: a fan over the whole tube changes nothing; it comes out at exactly the entrance speed',{inS,v:[fs_.vx,fs_.vy],wind});
        // 兩根管子：各走各的、接力
        const TW=C.buildRoom(J({pipes:[C.pipe(100,300,'u',260,200,'r',[[100,330],[230,330],[230,200]]),C.pipe(300,300,'u',60,120,'r',[[300,340],[30,340],[30,120]])]}));
        const tw1=C.newState(TW);fly(tw1,{x:100,y:250,vx:0,vy:300});const a1=until(TW,tw1,IN),a2=until(TW,tw1,OUT);
        const tw2=C.newState(TW);fly(tw2,{x:300,y:250,vx:0,vy:300});const b1=until(TW,tw2,IN),b2=until(TW,tw2,OUT);
        ok(!!a1&&a1.e.i===0&&a2.e.i===0&&tw1.x===275&&tw1.y===200&&!!b1&&b1.e.i===1&&b2.e.i===1&&tw2.x===75&&tw2.y===120,'two pipes in one room: each entrance leads to its own exit',{a:[tw1.x,tw1.y],b:[tw2.x,tw2.y]});
        const CH=C.buildRoom(J({pipes:[C.pipe(100,300,'u',200,200,'r',[[100,330],[170,330],[170,200]]),C.pipe(240,200,'l',150,80,'u',[[270,200],[270,110],[150,110]])]}));
        const ch=C.newState(CH);fly(ch,{x:100,y:250,vx:0,vy:300});const ce=[];let ps1=null;
        for(let n=0;n<240*6&&ch.mode==='fly';n++){const ev2=[];C.step(ch,CH,ev2);for(const e of ev2)if(e.e==='pipe'){ce.push(e.io+e.i);if(IN(e)&&e.i===1)ps1=ch.ps;}if(ce.length===4)break;}
        ok(ce.join()==='in0,out0,in1,out1'&&ch.vx===0&&ch.vy===-ps1,'chained pipes (exit of pipe 1 faces the entrance of pipe 2): rides both in order, comes out of pipe 2 at exactly its entrance speed',{ce,ps1,v:[ch.vx,ch.vy]});
        // 接成一個圈：出口對著自己的入口（間隔 20＝一出來就又被吸進去；120＝飛一段才進去）
        const loops=[];for(const gap of [20,120]){const LP=C.buildRoom(J({pipes:[C.pipe(200+gap,200,'l',200,200,'r',[[200+gap+30,200],[200+gap+30,260],[170,260],[170,200]])]}));
          const q=C.newState(LP);fly(q,{x:200+gap-16,y:200,vx:500,vy:0});const r=all(LP,q,240*30);loops.push({gap,mode:q.mode,sec:+(r.n*C.DT).toFixed(2),rides:r.ev.filter(IN).length});}
        ok(loops.every(l=>l.mode==='pop'&&l.sec>C.MAXFLY&&l.sec<C.MAXFLY+1&&l.rides>3),'a pipe looped back into itself (tight and wide): keeps going round, then pops after MAXFLY like flying too long — never spins forever',loops);
        // 很短的管子
        const SH=C.buildRoom(J({pipes:[C.pipe(100,300,'u',160,300,'u',[])]}));const sh=C.newState(SH);fly(sh,{x:100,y:250,vx:0,vy:300});until(SH,sh,IN);const so=until(SH,sh,OUT);
        ok(SH.pipes[0].T===0.12&&!!so&&so.n>=Math.floor(0.12/C.DT),'a very short pipe still takes the minimum ride time (0.12 s), so the ride is visible',{T:SH.pipes[0].T,steps:so&&so.n});
        // 預覽
        const pv0=C.newState(A);Object.assign(pv0,{x:100,y:26,nx:0,ny:1});const before=JSON.stringify(pv0),pv=C.preview(pv0,A,0,1,0.3,0),inPipe=pv.pts.filter(q=>q[2]===1).length,after=pv.pts.slice(pv.pts.findIndex(q=>q[2]===1)).filter(q=>q[2]!==1);
        ok(JSON.stringify(pv0)===before&&inPipe>=3&&after.length>=2&&after.every(q=>q[0]>=260)&&!!pv.end&&pv.end.x>260,'preview: goes through the pipe (points inside are marked) and carries on past the exit; the real state is untouched',{inPipe,after:after.length,end:pv.end});
        const LP2=C.buildRoom(J({pipes:[C.pipe(220,200,'l',200,200,'r',[[250,200],[250,260],[170,260],[170,200]])]}));const lp=C.newState(LP2);Object.assign(lp,{x:214,y:200,nx:1,ny:0});   // 黏在出口杯口外面、往右一彈就進入口
        const t0=Date.now(),pl=C.preview(lp,LP2,1,0,0.3,0);ok(Date.now()-t0<500&&pl.pts.length<=Math.ceil(240*2.2/7)+2,'preview into a looped pipe stops by itself (bounded)',{pts:pl.pts.length,ms:Date.now()-t0});
        // 重來
        const md=C.newState(A);fly(md,{x:100,y:250,vx:0,vy:300});until(A,md,IN);const was=md.pipe,fresh=C.newState(A);
        ok(was===0&&fresh.pipe===-1&&fresh.pt===0&&fresh.ps===0&&fresh.mode==='stuck'&&!C.launch(md,1,0,0.5),'restart while inside a pipe gives a clean state (not in a pipe); you cannot launch while riding',{was});
        return out;});
      for(const [c,n,i] of R)ok(c,'pipe core: '+n,i);
      ok(R.length===17&&p._errs.length===0,'pipe core: all 17 edge checks ran inside the composed page',JSON.stringify({n:R.length,errs:p._errs}));});

    // b. 壞掉／亂填的 jfgame.pipe
    await safe('28b broken pipe saves',async()=>{const rows=[],bad=[];
      const goodP1={tries:1,wins:1,best:3,fewest:2,replays:0,pops:0};
      const CASES=[['bad json','{not json',0],['null','null',0],['array','[]',0],['string','"x"',0],['v2','{"v":2,"plays":1,"sec":0,"rooms":{},"input":{}}',0],['rooms array','{"v":3,"plays":1,"sec":0,"rooms":[],"input":{}}',0],
        ['junk fields','{"v":3,"plays":"x","sec":null,"rooms":{"p1":{"best":"3","wins":1},"p2":7},"input":{"screen":"x"}}',0],
        ['one good room',JSON.stringify({v:3,plays:-1,sec:'x',rooms:{p1:goodP1,p2:null,p9:{best:3,wins:1}},input:{screen:1,jelly:0,key:0}}),3]];
      for(const [nm,raw,stars] of CASES){const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.fling':FL72,'jfgame.pipe':raw,'jfgame.hub':HUBP({at:'pipe'})}});
        await p.click('#bPlay');await toMapReady(p);const s0=await p.evaluate(()=>({stars:JI.stars('pipe'),pill:document.querySelector('#iPipe .pill i').textContent,isl:document.getElementById('card').dataset.isl}));
        await p.evaluate(()=>JF.go(0,'pipe'));await poll(p,()=>JI.cur==='pipe'&&JF.key==='p1'&&JF.state.mode==='stuck');await p.click('#bMap');await toMapReady(p);
        const s1=await p.evaluate(()=>{let P=null;try{P=JSON.parse(localStorage.getItem('jfgame.pipe'))}catch(e){}return {fling:localStorage.getItem('jfgame.fling'),P};});
        const P=s1.P,okk=s0.stars===stars&&s0.pill===`★ ${stars}/18`&&!!P&&P.v===3&&['p1','p2','p3','p4','p5','p6'].every(k=>P.rooms[k]&&typeof P.rooms[k].best==='number')&&typeof P.plays==='number'&&typeof P.sec==='number'&&P.input&&typeof P.input.screen==='number'&&s1.fling===FL72&&p._errs.length===0;
        rows.push(`${nm}: ★${s0.stars} pill "${s0.pill}" saved ${P?'v'+P.v+' '+Object.keys(P.rooms).length+' rooms p1 '+(P.rooms.p1&&P.rooms.p1.best):'nothing'} fling ${s1.fling===FL72?'same':'CHANGED'}${p._errs.length?' ERR '+p._errs[0]:''}`);if(!okk)bad.push(nm);await p.context().close();}
      ok(bad.length===0,'broken or junk jfgame.pipe: no crash; broken rooms become fresh records, a good room keeps its stars; the next save is a valid v3 record with 6 numeric rooms; jfgame.fling stays byte for byte the same',JSON.stringify({rows,bad}));
      // jfgame.fling 裡多出來的 p1～p6
      const stray=FLS({...all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]),...all3(SETS.pipe)});
      const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.fling':stray,'jfgame.hub':HUBP({at:'pipe'})}});await p.click('#bPlay');await toMapReady(p);
      const r=await p.evaluate(()=>({stars:JI.stars('pipe'),total:JI.total(),pill:document.querySelector('#iPipe .pill i').textContent}));
      await p.evaluate(()=>JF.go(0,'pipe'));await poll(p,()=>JI.cur==='pipe'&&JF.key==='p1'&&JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),[0,0.68]);await waitRest(p);await p.click('#bMap');await toMapReady(p);
      const f1=await p.evaluate(()=>localStorage.getItem('jfgame.fling'));
      ok(r.stars===0&&r.total===72&&r.pill==='★ 0/18'&&f1===stray&&p._errs.length===0,'stray p1–p6 records inside jfgame.fling (e.g. from a dev build): not counted as Pipe Island stars, and left untouched',JSON.stringify(r));
      await p.context().close();});

    // c. 在管子裡的時候被打斷
    await safe('28c interrupted rides',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUBP({at:'pipe'})}});await p.click('#bPlay');await toMapReady(p);
      const toP2=async()=>{await p.evaluate(()=>JF.go(1,'pipe'));await poll(p,()=>JI.cur==='pipe'&&JF.key==='p2'&&JF.state.mode==='stuck'&&JF.state.launches===0);};
      // 不打斷的結果（頁面裡同一個方向直接跑核心）
      const want=await p.evaluate(([a,pw])=>{const C=JFCORE,r=a*Math.PI/180,room=C.buildRoom(C.ROOMS.find(d=>d.key==='p2')),st=C.newState(room);C.launch(st,Math.cos(r),Math.sin(r),pw);let n=0;while(st.mode==='fly'&&n<240*12){C.step(st,room,null);n++;}return [st.x,st.y,st.mode];},P2);
      // 管子裡按「地圖」（在同一段頁面程式裡：看到 pipe>=0 就按，不會錯過）
      await toP2();await p.evaluate(([a,pw])=>JF.shoot(a,pw),P2);
      const atLeave=await poll(p,()=>{if(JF.state.pipe>=0){const s={pipe:JF.state.pipe,pt:JF.state.pt};document.getElementById('bMap').click();return s;}return null;},null,4000);
      await toMapReady(p);const fl=await p.evaluate(()=>[ISLANDS.pipe.flow,ISLANDS.pipe.room]);const go=await p.textContent('#cGo');await p.click('#cGo');
      await poll(p,()=>JI.cur==='pipe'&&JF.flow==='play');const resumed=await p.evaluate(()=>({pipe:JF.state.pipe,mode:JF.state.mode}));await waitRest(p);const end1=await p.evaluate(()=>[JF.state.x,JF.state.y,JF.state.mode]);
      ok(!!atLeave&&fl[0]==='paused'&&fl[1]===1&&go==='Continue room 2'&&JSON.stringify(end1)===JSON.stringify(want)&&p._errs.length===0,
        'leaving for the map while inside a pipe: paused mid-ride; Continue picks the ride up and it ends exactly where an uninterrupted fling ends',JSON.stringify({atLeave,fl,go,resumed,end1,want}));
      // 飛在空中（會穿過管子）時轉螢幕
      await p.click('#bMap');await toMapReady(p);await toP2();await p.evaluate(([a,pw])=>JF.shoot(a,pw),P2);await poll(p,()=>JF.state.pipe>=0,null,4000);
      await p.setViewportSize({width:915,height:412});await waitRest(p);const end2=await p.evaluate(()=>[JF.state.x,JF.state.y,JF.state.mode]);
      await p.setViewportSize({width:412,height:915});await frames(p,3);
      ok(JSON.stringify(end2)===JSON.stringify(want)&&p._errs.length===0,'rotating the screen while the jelly rides the pipe: same result as without rotating',JSON.stringify({end2,want}));
      // 管子裡按 R（重來）
      await p.evaluate(()=>JF.go(1,'pipe'));await poll(p,()=>JF.key==='p2'&&JF.state.mode==='stuck'&&JF.state.launches===0);await p.evaluate(([a,pw])=>JF.shoot(a,pw),P2);
      const atR=await poll(p,()=>{if(JF.state.pipe>=0){dispatchEvent(new KeyboardEvent('keydown',{key:'r'}));return {was:true};}return null;},null,4000);await frames(p,5);
      const r=await p.evaluate(()=>({pipe:JF.state.pipe,mode:JF.state.mode,l:JF.state.launches,ride:JF.pipe.ride,x:JF.state.x,y:JF.state.y}));
      ok(!!atR&&r.pipe===-1&&r.mode==='stuck'&&r.l===0&&r.ride===0&&r.x===40&&r.y===454&&p._errs.length===0,'R (restart) while inside a pipe: back at the start, not in a pipe, nothing drawn riding',JSON.stringify(r));});

    // d. 開發用入口的參數
    await safe('28d dev params',async()=>{const rows=[],bad=[];
      for(const [q,want] of [['?dev=1&isle=pipe&room=99','p6'],['?dev=1&isle=pipe&room=-5','p1'],['?dev=1&isle=pipe&room=abc','p1'],['?dev=1&isle=pipe','p1'],['?dev=1&isle=cookie&room=3','title'],['?dev=1&isle=fling&room=2','title'],['?dev=1&isle=__proto__&room=1','title'],['?dev=1&isle=constructor&room=1','title'],['?dev=1&isle=drift&room=2','dr2']]){
        const p=await open(b,{width:390,height:844},q);await p.waitForTimeout(300);
        const r=await poll(p,w=>w==='title'?(JI.flow==='title'&&!JI.cur&&'title'):w.startsWith('dr')?(JI.cur==='drift'&&GL.key===w&&w):(JI.cur==='pipe'&&JF.key===w&&w),want,4000);const lk=await p.evaluate(()=>JI.locked('pipe'));
        rows.push(`${q} → ${r||'?'}`);if(r!==want||!lk||p._errs.length)bad.push(q);await p.context().close();}
      ok(bad.length===0,'dev entry params: room clamps to 1–6 for Pipe Island; the old fling islands ignore isle (as in 0.9.x); __proto__/constructor do not crash; the drift entry still works; Pipe Island stays locked',JSON.stringify({rows,bad}));});

    // e. 語言
    await safe('28e language',async()=>{const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.hub':HUBP({at:'pipe'})}});await p.click('#bPlay');await toMapReady(p);
      const C=()=>p.evaluate(()=>({name:document.getElementById('cName').textContent,how:document.getElementById('cHow').textContent,pill:document.querySelector('#iPipe .pill b').textContent,
        aria:document.querySelector('#cRooms button').getAttribute('aria-label'),go:document.getElementById('cGo').textContent,lang:document.documentElement.lang,all:document.getElementById('card').innerText+' '+[...document.querySelectorAll('.isl-btn')].map(e=>e.innerText+' '+e.getAttribute('aria-label')).join(' ')}));
      const cjk=/[\u3000-\u9fff\uff00-\uffef]/;const en=await C();await toggleLang(p);await frames(p,2);const zh=await C();
      await p.click('#cGo');await poll(p,()=>JI.cur==='pipe'&&JF.flow==='play');const room=await p.evaluate(()=>({hud:document.getElementById('hRoom').textContent,goal:JF.goalText}));
      await p.click('#bMap');await toMapReady(p);await toggleLang(p);await frames(p,2);const back=await C();
      ok(en.name==='Pipe Island'&&en.how==='Fling into a pipe: you shoot out the other end just as fast'&&['Pipe Island','Pipe'].includes(en.pill)&&en.aria==='Room 1 · Into the pipe · ★ 0/3'&&!cjk.test(en.all)
        &&zh.name==='糖管島'&&['糖管島','糖管'].includes(zh.pill)&&zh.how==='把果凍彈進管子：從另一頭出來，速度一樣快'&&zh.aria==='第 1 間 · 鑽進管子 · ★ 0/3'&&zh.go==='開始第 1 間'&&zh.lang==='zh-Hant'
        &&room.hud==='第 1/6 間'&&cjk.test(room.goal)&&back.name==='Pipe Island'&&back.aria===en.aria&&!cjk.test(back.all)&&p._errs.length===0,
        'language switch on Pipe Island: card, pill, room names and the room HUD follow; no CJK in English',JSON.stringify({en:{...en,all:undefined},zh:{...zh,all:undefined},room,back:{...back,all:undefined}}));
      await p.context().close();
      const rows=[],bad=[];
      for(const lang of ['en','zh-Hant']){const q=await open(b,{width:280,height:653},'?lang='+lang,{seed:{'jfgame.hub':HUBP({at:'pipe'})}});await q.click('#bPlay');await toMapReady(q);await frames(q,3);
        const f=await q.evaluate(()=>{const o={};for(const id of ['cName','cHow','cGo']){const e=document.getElementById(id),r=e.getBoundingClientRect();o[id]={fitW:e.scrollWidth<=e.clientWidth+1,fitH:e.scrollHeight<=e.clientHeight+1,inV:r.left>=-0.5&&r.right<=innerWidth+0.5&&r.bottom<=innerHeight+0.5};}return o;});
        rows.push(lang+' '+JSON.stringify(f));if(!Object.values(f).every(x=>x.fitW&&x.fitH&&x.inV)||q._errs.length)bad.push(lang);await q.context().close();}
      ok(bad.length===0,'Pipe Island card at 280 wide in both languages: name, how-to and the big button fit and stay on screen',JSON.stringify({rows,bad}));});

    // f. 跳島跳到一半轉螢幕
    await safe('28f rotate mid-hop',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUBP({})}});await p.click('#bPlay');await toMapReady(p);
      const f0=await p.evaluate(()=>((JFAUDIO.stats()||{counts:{}}).counts.stick||0));
      await p.evaluate(()=>JI.camTo('pipe'));await p.click('#iPipe');await p.waitForTimeout(150);const mid=await p.evaluate(()=>JI.flow);await p.setViewportSize({width:915,height:412});
      const landed=await poll(p,()=>JI.flow==='map'&&JI.at==='pipe',null,5000);const seen=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('pipe'),[IVs],3000);
      const m=await p.evaluate(MAPCHK),f1=await p.evaluate(()=>((JFAUDIO.stats()||{counts:{}}).counts.stick||0)),t=await p.evaluate(()=>((GLAUDIO.stats()||{counts:{}}).counts.touch||0));
      ok(mid==='hop'&&!!landed&&!!seen&&m.ok&&m.wide&&f1===f0+1&&t===0&&p._errs.length===0,'rotate mid-hop to Pipe Island: lands there, landscape layout, camera on Pipe Island, fling-engine landing sound',JSON.stringify({mid,landed:!!landed,seen:!!seen,f0,f1,t,m}));
      await p.screenshot({path:`${OUT}/rotated-pipe.png`});await p.context().close();});

    // g. 英雄站在還鎖著的糖管島；h. 有過關紀錄但沒開
    await safe('28g hero on locked pipe',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':JSON.stringify({v:1,at:'pipe',opened:2,pick:['fling'],hops:1,cleared:{},mapN:7,g:1})}});await p.click('#bPlay');await toMapReady(p);await frames(p,10);
      const r=await p.evaluate(()=>({at:JI.at,lk:JI.locked('pipe'),card:document.getElementById('card').classList.contains('locked'),isl:document.getElementById('card').dataset.isl,go:document.getElementById('cGo').textContent,cele:JI.cele}));
      await p.evaluate(()=>JI.enter('pipe',0));await frames(p,5);const c1=await p.evaluate(()=>({cur:JI.cur,flow:JI.flow}));
      await p.click('#cGo');await poll(p,()=>JI.flow==='map'&&JI.at==='fling',null,5000);const h2=await p.evaluate(()=>({at:JI.at,flow:JI.flow}));
      ok(r.at==='pipe'&&r.lk&&r.card&&r.isl==='pipe'&&r.go==='Go to Fling Island'&&!r.cele&&c1.cur===null&&c1.flow==='map'&&h2.at==='fling'&&p._errs.length===0,
        'hero standing on a still-locked Pipe Island (★0 save): the card is locked, entering is refused, the big button hops to Fling Island',JSON.stringify({r,c1,h2}));
      await p.context().close();
      const won=JSON.stringify({v:3,plays:1,sec:0,rooms:{p1:{tries:1,wins:1,best:3,fewest:2,replays:0,pops:0}},input:{screen:1,jelly:0,key:0}});
      const q=await open(b,{width:412,height:915},'',{seed:{'jfgame.pipe':won,'jfgame.hub':JSON.stringify({v:1,at:'fling',opened:2,pick:['fling'],hops:1,cleared:{},mapN:7})}});await q.click('#bPlay');await toMapReady(q);await frames(q,20);
      const r2=await q.evaluate(()=>({lk:JI.locked('pipe'),total:JI.total(),q:JI.celeQ.length,cele:JI.cele,stars:JI.stars('pipe')}));
      ok(!r2.lk&&r2.total===3&&r2.stars===3&&r2.q===0&&!r2.cele&&q._errs.length===0,'a Pipe Island record with a won room but a hub that never opened it (★3 < 50): opens without a celebration, like the old islands ("played islands stay open")',JSON.stringify(r2));
      await q.context().close();});
  }

  // 29) 鏡子島的邊角（0.11.0）（第 28 節是糖管島）
  //     a. 核心（在合成後的 index.html 裡跑 GLCORE）：兩面鏡子的 3 條雙胞胎座標；剛好在鏡子上的點照到自己；圈跨過鏡子（自己跟雙胞胎疊在一起）、軟糖剛好站在鏡子上
  //        → 抓到的＝「在任何一個圈裡」逐隻算出來的、同一隻只算一次、剩下的數字剛好少那麼多；只有斜對角的雙胞胎碰到刺 → 斷（tw:3）、之後再畫不加點；
  //        舊房間（圈圈島、漂漂島 12 間）的資料跟 0.10.1 逐字一樣（雜湊）、線物件沒有多欄位、有剪剪蟲的舊房間 dir 一樣是 0；舊房間跑 600 步的狀態跟 0.10.1 一樣（node，雜湊）
  //     b. 壞掉／亂填的 jfgame.mirror（壞 JSON、房間數不對、版本不對、陣列、null、房間是 null、欄位是字串）→ 不當機；壞的換成新的、好的留著；jfgame.loop／jfgame.drift 逐字不變；
  //        有過關紀錄但群島紀錄沒開鏡子島：直接開（跟舊島一樣「玩過的島直接開著」）、不慶祝
  //     c. 開發用入口的參數亂填：room 超出範圍夾到 1～6；isle 大小寫不對＝不認得；跟 lang 一起用也可以
  //     d. 極端螢幕 × 兩種語言（280 寬、320、橫向矮、1920）：頂端「還能圈 N 次 · 🍬」不被切（280 寬允許省略號）、按鈕在畫面內；房間名、鏡子提示不超出場地；
  //        圈一個空圈（自己跟雙胞胎都沒圈到、沒碰到東西）→「最後一圈！」
  //     e. 慶祝到一半轉螢幕（0.10.x 的紀錄第一次看到鏡子島）：轉成橫向後字照樣在畫面裡、放完收起來、鏡頭回英雄、地圖版面正常、記下 mapN 8
  //        （＋0.10.x 的玩家（mapN 7）看到的「新的島！」整個看得到、不被名牌蓋、不蓋英雄：第 27 節的量法，直向、橫向各一次）
  //     f. 畫到一半：切到背景再回來、按 M 回地圖再接著玩 → 沒有殘留的線或雙胞胎線、圈數沒有變、接著畫照樣抓得到；畫到一半轉螢幕 → 雙胞胎線還是自己那條線的鏡像
  //     g. 跳島跳到一半轉螢幕：落在鏡子島、橫向版面、鏡頭在鏡子島、圈圈引擎的落地音效；英雄站在還鎖著的鏡子島（★0 的紀錄 at:'mirror'）：卡片鎖著、進不去、大按鈕帶你去彈彈島
  {
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const IVs=INVIEW.toString(),inV=(p,id)=>p.evaluate(([id,s])=>new Function('id','return ('+s+')(id)')(id),[id,IVs]);
    const OPEN8=o=>JSON.stringify({...JSON.parse(HUB_OPEN),mapN:8,...o});
    const LPS=a=>JSON.stringify({v:1,plays:2,sec:40,rooms:a.map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:2,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:2,pen:0}});
    const FLS=o=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const FL72=FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]));
    const LOOKS_ALL={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1};
    const HUB7=()=>JSON.stringify({v:1,at:'fling',opened:30,pick:['fling'],hops:12,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1},seen:LOOKS_ALL,got:LOOKS_ALL,hat:'crown',mapN:7});   // 0.10.x 的老玩家
    const enterM=async(p,i)=>{await p.evaluate(i=>GL.go(i,'mirror'),i);return poll(p,i=>JI.cur==='mirror'&&GL.room===i&&GL.flow==='play',i);};
    const scr=(p,x,y)=>p.evaluate(([x,y])=>GL.toScreen(x,y),[x,y]);
    const circle=async(p,x,y,R)=>{const L=await p.evaluate(()=>GL.layout),s=await scr(p,x,y),r=R*L.SC;
      await p.mouse.move(s.x+r,s.y);await p.mouse.down();
      for(let i=1;i<=36;i++){const a=i/36*Math.PI*2*0.97;await p.mouse.move(s.x+Math.cos(a)*r,s.y+Math.sin(a)*r);await p.waitForTimeout(8);}
      await p.mouse.up();await poll(p,()=>!GL.drawing);};
    // 0.10.1（基準）用同一套算法算出來的舊房間指紋：資料、SETS、600 步之後的狀態（node 的 loop-core.js.part；Chromium 的 Math.sin 跟 node 差最後一位，所以 600 步的狀態只在 node 比）
    // 0.19.0：漂漂島的房間重擺過 → 分開釘：圈圈島 r1～r6 還是 0.10.1 的值（用 0.10.1、0.18.2 的舊程式各算過一次）；漂漂島釘 0.19.0 的值
    const OLD010={rooms:'e85bd046',sets:'aab1db06',step600:'958a5951',n:12,drift:'f14f6d7a',drift600:'401813f7'};   // 0.13.0：手牽手島的 bu1～bu6 加在鏡子島後面 → 「舊房間」也要排除 bu（比的還是同一批 12 間）
    const fnvS=`s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16);}`;

    // a. 核心
    await safe('29a mirror core',async()=>{const p=await open(b,{width:390,height:844},'');
      const r=await p.evaluate(F=>{const C=GLCORE,fnv=eval(F),D=k=>C.ROOMS.find(x=>x.key===k),o={};
        const circ=(x,y,R)=>{const P=[];for(let i=0;i<=36;i++){const a=i/36*Math.PI*2*0.97;P.push([x+Math.cos(a)*R,y+Math.sin(a)*R]);}return P;};
        const draw=(def,P)=>{const L=C.newLine(def);for(const [x,y] of P){C.extend(L,def,x,y);if(L.broken)break;}return L;};
        o.both=JSON.stringify(C.twinsOf({x:180,y:240},[[30,40],[180,240],[180,10]]));
        o.onAxis=JSON.stringify(C.twinsOf({x:180},[[180,77]]))+JSON.stringify(C.twinsOf({y:240},[[12,240]]))+JSON.stringify(C.twinsOf(null,[[1,2]]));
        // 圈跨過鏡子（mi1：自己的圈跟雙胞胎在中間疊在一起，各圈到一隻）、軟糖剛好站在鏡子上（mi2 右邊那 3 隻、mi6 正中間那 3 隻：自己跟雙胞胎都圈到 → 只算一次）
        const chk=(key,x,y,R)=>{const d=D(key),st=C.newState(d),L=draw(d,circ(x,y,R)),ev=C.evaluate(L,st),Ps=[L.pts,...C.twinsOf(d.mirror,L.pts)];
          const want=st.g.filter(a=>a.alive&&Ps.some(Q=>C.inside(Q,a.x,a.y))).map(a=>a.id).sort((a,b)=>a-b).join();
          const got=ev.ok?ev.caught.slice().sort((a,b)=>a-b):[];const left0=st.left;if(ev.ok)C.capture(st,ev.caught);
          return {key,ok:ev.ok,broken:!!L.broken,got:got.join(),want,uniq:new Set(got).size===got.length,dropped:left0-st.left};};
        o.cross=[chk('mi1',150,150,60),chk('mi6',180,240,40),chk('mi2',258,240,40),chk('mi6',150,240,60)];
        // mi6：自己在左上角 (26,32) 附近畫一小段 → 斜對角的雙胞胎在 (334,448)＝右下角的刺；左右、上下的雙胞胎都碰不到
        const d6=D('mi6'),L6=C.newLine(d6);const seq=[[70,32],[60,32],[50,32],[40,32],[30,32],[26,32]];let res='';for(const [x,y] of seq){res=C.extend(L6,d6,x,y)||res;if(L6.broken)break;}
        const n6=L6.pts.length;o.diag={res,broken:L6.broken,more:C.extend(L6,d6,26,60),grew:L6.pts.length!==n6};
        // 舊房間
        const old=C.ROOMS.filter(x=>!/^(mi|bu)\d$/.test(x.key));
        o.old={n:old.length,rooms:fnv(JSON.stringify(old.filter(x=>/^r\d$/.test(x.key)))),drift:fnv(JSON.stringify(old.filter(x=>/^dr\d$/.test(x.key)))),sets:fnv(JSON.stringify({loop:C.SETS.loop,drift:C.SETS.drift})),line:[...new Set(old.map(x=>Object.keys(C.newLine(x)).join()))].join(' / '),
          dir:old.filter(x=>x.cutter).map(x=>x.key+':'+C.newState(x).cut.dir).join(),still:old.filter(x=>x.still||x.mirror||x.hint).map(x=>x.key).join()};
        o.mirSet=C.SETS.mirror.join();
        return o;},fnvS);
      const vm=require('vm'),cx={};vm.createContext(cx);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','loop-core.js.part'),'utf8'),cx);const NC=cx.GLCORE,fnv=eval(fnvS);
      const old=NC.ROOMS.filter(x=>!/^(mi|bu)\d$/.test(x.key)),S600=re=>fnv(old.filter(x=>re.test(x.key)).map(x=>{const s=NC.newState(x);for(let i=0;i<600;i++)NC.step(s,x);return JSON.stringify(s);}).join('|')),step600=S600(/^r\d$/),drift600=S600(/^dr\d$/);
      ok(r.both===JSON.stringify([[[330,40],[180,240],[180,10]],[[30,440],[180,240],[180,470]],[[330,440],[180,240],[180,470]]])&&r.onAxis==='[[[180,77]]][[[12,240]]][]','core: two mirrors give 3 twins with the right coordinates; a point on the mirror maps onto itself; no mirror = no twin',JSON.stringify({both:r.both,onAxis:r.onAxis}));
      ok(r.cross.every(c=>c.ok&&!c.broken&&c.got===c.want&&c.uniq&&c.dropped===c.got.split(',').filter(Boolean).length&&c.got.length>0)&&r.cross[0].got==='1,4'&&r.cross[1].got==='12,13,14'&&r.cross[2].got==='6,7,8'&&r.cross[3].got==='12,13,14',
        'core: a loop across the mirror, and gummies standing on the mirror — caught = exactly the gummies inside any copy, each once; the count left goes down by exactly that',JSON.stringify(r.cross));
      ok(r.diag.res==='spike'&&!!r.diag.broken&&r.diag.broken.tw===3&&r.diag.broken.x===334&&r.diag.broken.y===448&&r.diag.more===null&&!r.diag.grew,'core: only the diagonal twin (two mirrors) touches the corner spike → broken with tw 3; drawing on afterwards adds nothing',JSON.stringify(r.diag));
      ok(r.old.n===OLD010.n&&r.old.rooms===OLD010.rooms&&r.old.sets===OLD010.sets&&step600===OLD010.step600&&r.old.drift===OLD010.drift&&drift600===OLD010.drift600&&r.old.line==='pts,len,ink,full,broken'&&r.old.dir==='r2:0,r5:0,r6:0,dr5:0,dr6:0'&&r.old.still===''&&r.mirSet==='mi1,mi2,mi3,mi4,mi5,mi6'&&p._errs.length===0,
        'old loop rooms are untouched since 0.10.1 and drift rooms since 0.19.0: room data and sets hash the same, 600 steps give the same state (node), line objects have no new field, old snippers still face 0',JSON.stringify({old:r.old,step600,drift600,want:OLD010}));});

    // b. 壞掉的 jfgame.mirror
    await safe('29b broken mirror saves',async()=>{const LOOP0=LPS([3,0,0,0,0,0]),DRIFT0=LPS([3,3,0,0,0,0]),res=[];
      const half=JSON.stringify({v:1,plays:'x',sec:-1,rooms:[{best:3,wins:1,tries:1},{best:'3'},null,[],{},{loops:'NaN'}],input:[]});
      for(const [bad,best,unl] of [['{bad json','000000',0],['{"v":1,"rooms":[1]}','000000',0],['{"v":2,"plays":1,"rooms":[],"input":{}}','000000',0],['[1,2,3]','000000',0],['null','000000',0],
          [JSON.stringify({v:1,plays:1,sec:0,rooms:[0,0,0,0,0,0,0,0].map(()=>({best:3,wins:1})),input:{}}),'000000',0],[half,'300000',1]]){
        const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.loop':LOOP0,'jfgame.drift':DRIFT0,'jfgame.mirror':bad,'jfgame.hub':JSON.stringify({v:1,at:'fling',opened:1,pick:[],hops:0,cleared:{},mapN:8})}});
        await p.click('#bPlay');await toMapReady(p);await frames(p,10);
        const r0=await p.evaluate(()=>({m:GL.stats('mirror'),lk:JI.locked('mirror'),q:JI.celeQ.length,cele:!!JI.cele,stars:JI.stars('mirror')}));
        if(!r0.lk){await enterM(p,0);await p.click('#bMap');await toMapReady(p);}
        const r1=await p.evaluate(()=>({loop:localStorage.getItem('jfgame.loop'),drift:localStorage.getItem('jfgame.drift'),m:GL.stats('mirror')}));
        const M=r0.m,okRec=!!M&&M.v===1&&Array.isArray(M.rooms)&&M.rooms.length===6&&M.rooms.every(R=>R&&Object.values(R).every(v=>typeof v==='number'&&isFinite(v)))&&typeof M.plays==='number'&&isFinite(M.plays);
        res.push({bad:bad.slice(0,40),best:M&&M.rooms?M.rooms.map(R=>R.best).join(''):'',okRec,lk:r0.lk,q:r0.q,cele:r0.cele,stars:r0.stars,loop:r1.loop===LOOP0,drift:r1.drift===DRIFT0,errs:p._errs.length,
          ok:okRec&&(M.rooms.map(R=>R.best).join('')===best)&&r0.lk===!unl&&r0.q===0&&!r0.cele&&r1.loop===LOOP0&&r1.drift===DRIFT0&&p._errs.length===0});
        await p.context().close();}
      ok(res.every(x=>x.ok),'broken or junk jfgame.mirror: no crash; bad records become a fresh 6-room record, good rooms are kept, junk numbers become 0; loop/drift saves stay byte for byte the same; a record with a won room opens Mirror Island quietly (★3 < 60)',JSON.stringify(res));});

    // c. 開發用入口的參數
    await safe('29c dev params',async()=>{const res=[];
      for(const [q,want] of [['?dev=1&isle=mirror&room=99',['mirror',5]],['?dev=1&isle=mirror&room=abc',['mirror',0]],['?dev=1&isle=mirror&room=-2',['mirror',0]],['?dev=1&isle=Mirror&room=2',[null,null]],['?dev=1&isle=mirror&room=3&lang=zh-Hant',['mirror',2,'第 3/6 間']]]){
        const p=await open(b,{width:390,height:844},q);
        const r=want[0]?await poll(p,w=>JI.cur===w&&GL.flow==='play'&&{cur:JI.cur,room:GL.room,hud:document.getElementById('hRoom').textContent},want[0],6000):(await p.waitForTimeout(400),await p.evaluate(()=>({cur:JI.cur,room:null,flow:JI.flow})));
        res.push({q,r,ok:!!(r&&r.cur===want[0]&&r.room===want[1]&&(want[0]||r.flow==='title')&&(!want[2]||r.hud===want[2])),errs:p._errs});await p.context().close();}
      ok(res.every(x=>x.ok&&x.errs.length===0),'mirror dev entry parameters: room clamped to 1~6, a wrongly capitalised island is ignored, works together with lang',JSON.stringify(res));});

    // d. 極端螢幕 × 兩種語言（mi3：12 隻、最多 2 圈）
    for(const [nm,w,h] of [['fold',280,653],['se1',320,568],['short-wide',740,360],['fhd',1920,1080]])for(const lang of ['en','zh-Hant'])
      await safe(`29d ${nm} ${lang}`,async()=>{const p=await open(b,{width:w,height:h},'?lang='+lang,{seed:{'jfgame.hub':OPEN8()}});await p.click('#bPlay');await toMapReady(p);
        await enterM(p,2);await frames(p,3);
        const H=()=>p.evaluate(()=>{const e=document.getElementById('hStatus'),btn=[...document.querySelectorAll('#hud button')].filter(x=>x.offsetParent).map(x=>x.getBoundingClientRect());
          return {t:e.textContent,last:e.classList.contains('last'),clip:e.scrollWidth>e.clientWidth+1,fits:btn.every(r=>r.right<=innerWidth&&r.left>=0),fit:GL.fit};});
        const a=await H();
        // 空圈：(60,250) 半徑 26，雙胞胎在 (300,250)——兩個圈都離軟糖、刺很遠
        await circle(p,60,250,26);const why=await p.evaluate(()=>GL.lastLoop&&GL.lastLoop.why);const c=await H();
        // 鏡子提示：第 1 間（剛進去會示範）
        await enterM(p,0);const hn=await poll(p,()=>GL.hint&&GL.fit.hint>0&&GL.fit,null,6000);
        if(nm==='fold'||nm==='short-wide')await p.screenshot({path:`${OUT}/mirror-${nm}-${lang}.png`});
        const want=lang==='en'?['2 loops left · 🍬 0/12','Last loop! · 🍬 0/12']:['還能圈 2 次 · 🍬 0/12','最後一圈！ · 🍬 0/12'];
        ok(a.fits&&c.fits&&(w<320||(!a.clip&&!c.clip))&&a.t===want[0]&&c.t===want[1]&&c.last&&why==='empty'&&a.fit.name>0&&a.fit.name<=a.fit.field&&!!hn&&hn.hint<=hn.hintMax+0.5&&p._errs.length===0,
          `mirror room 3 on ${nm} ${w}x${h} ${lang}: counter, room name fit; an empty loop (twin empty too) = last loop; room 1 mirror hint fits`,JSON.stringify({a,c,why,hint:hn&&{hint:hn.hint,max:hn.hintMax}}));});

    // e. 慶祝到一半轉螢幕；「新的島！」看得到（第 27 節的量法）
    await safe('29e rotate mid-celebration',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':HUB7()}});
      await p.click('#bPlay');await toMapReady(p);
      const on=await poll(p,()=>JI.cele&&JI.cele.id==='mirror'&&JI.cele.kind==='open'&&JI.cele.t>0.6&&!document.getElementById('fx').classList.contains('hide')&&JI.celeQ.length+' '+JI.fresh.join(),null,8000);   // 0.23.0：三座島同時打開（更新版本的老玩家）→ 只播第一座，三座都有小紅點
      await p.setViewportSize({width:915,height:412});
      const after=await poll(p,()=>{const c=JI.cele,fx=document.getElementById('fx');if(!JI.layout.wide||!c||fx.classList.contains('hide'))return null;const r=fx.getBoundingClientRect();
        return r.left>=-0.5&&r.top>=-0.5&&r.right<=innerWidth+0.5&&r.bottom<=innerHeight+0.5&&{id:c.id,t:+c.t.toFixed(2),fx:[Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]};},null,4000);
      const gone=await poll(p,()=>!JI.cele&&document.getElementById('fx').classList.contains('hide'),null,8000);
      const back=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('fling'),[IVs],4000);const m=await p.evaluate(MAPCHK);const h=await p.evaluate(()=>JSON.parse(localStorage.getItem('jfgame.hub')));
      await p.screenshot({path:`${OUT}/mirror-cele-rotated.png`});
      ok(on==='1 mirror,film,buddy'&&!!after&&after.id==='mirror'&&!!gone&&!!back&&m.ok&&m.wide&&h.mapN===10&&h.unlocked.mirror===1&&h.unlocked.film===1&&h.unlocked.buddy===1&&p._errs.length===0,'rotate to landscape in the middle of "New island!" for Mirror Island (three islands opened at once: one celebration, a red dot on all three): the text layer stays on screen, finishes and hides, the camera goes back to the hero, map layout OK, mapN 10',JSON.stringify({on,after,gone:!!gone,back:!!back,m:{ok:m.ok,wide:m.wide,gap:m.gap}}));
      // 「新的島！」整個看得到（量法照第 27 節：慶祝字完全不透明、鏡頭停好的那一刻；截圖同一個位置是黃色的比例）
      for(const [nm,w,hh] of [['pixel',412,915],['land',915,412]]){const q=await open(b,{width:w,height:hh},'',{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':HUB7()}});await q.click('#bPlay');await toMapReady(q);
        const M=await poll(q,()=>{const c=JI.cele,d=JI.celeDraw,fx=document.getElementById('fx');if(!c||!d||JI.hop||c.t<0.5||c.t>1.9)return null;
          if(JI.cam.drag||JI.cam.y!==(window.__cy??-1)){window.__cy=JI.cam.y;return null;}
          const J=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom};},ov=(a,b)=>a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b;
          const box={l:d.left-8,r:d.right+8,t:d.top,b:d.top+d.fs*1.2};
          const pills=[...document.querySelectorAll('.isl-btn .pill')].filter(e=>ov(J(e),box)).map(e=>e.parentElement.dataset.isl);
          const L=JI.layout,P=L.pos[JI.at],S=JI.geo.SPOT[JI.at],r=Math.max(12,Math.min(30,L.IR*0.26)),hx=P.x+L.IR*S[0],hy=P.y+L.IR*S[1],hero=ov({l:hx-r,r:hx+r,t:hy-r*2.2,b:hy+r},box);
          const card=document.getElementById('card'),cT=card.classList.contains('hide')||L.wide?innerHeight:J(card).t,top=J(document.getElementById('bRoad')).b;
          return {id:c.id,kind:c.kind,txt:d.txt,fx:J(fx),op:+fx.style.opacity,pills,hero,inV:box.l>=0&&box.r<=innerWidth&&box.t>=top&&box.b<=cT,q:JI.celeQ.map(x=>x.id+':'+x.kind).join()};},null,9000);
        let v={want:0,seen:0};if(M){const F=M.fx,buf=await q.screenshot({clip:{x:F.l,y:F.t,width:F.r-F.l,height:F.b-F.t}});
          v=await q.evaluate(async b64=>{const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();const fx=document.getElementById('fx'),W=fx.width,H=fx.height;
            if(img.width!==W||img.height!==H)return {want:0,seen:0,size:[img.width,img.height,W,H]};
            const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.drawImage(img,0,0);const s=g.getImageData(0,0,W,H).data,f=fx.getContext('2d').getImageData(0,0,W,H).data;
            const Y=(d,i)=>d[i]>225&&d[i+1]>195&&d[i+2]<150;let want=0,seen=0;for(let i=0;i<f.length;i+=4)if(f[i+3]===255&&Y(f,i)){want++;if(Y(s,i))seen++;}return {want,seen};},buf.toString('base64'));}
        await q.screenshot({path:`${OUT}/mirror-cele-open-${nm}.png`});
        const ratio=v.want>=200?+(v.seen/v.want).toFixed(3):0;
        ok(!!M&&M.id==='mirror'&&M.kind==='open'&&M.txt==='New island!'&&M.q==='mirror:open'&&M.op===1&&ratio>=0.95&&M.pills.length===0&&!M.hero&&M.inV&&q._errs.length===0,
          `a 0.10.x player (map of 7 islands seen) gets one "New island!" for Mirror Island (then, since 0.12.0 / 0.13.0, one for Jelly Film and one for Buddy Island) ${nm}: ≥95% of the text visible in a screenshot, no pill or hero under it, on screen`,JSON.stringify({...M,fx:undefined,...v,ratio}));
        await q.context().close();}});

    // f. 畫到一半：切到背景、回地圖、轉螢幕
    await safe('29f interrupted drawing',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':OPEN8()}});await p.click('#bPlay');await toMapReady(p);
      await enterM(p,3);await poll(p,()=>GL.banner===0,null,8000);
      const arc=[];for(let i=0;i<=16;i++){const a=i/16*Math.PI*1.2;arc.push(await scr(p,99+Math.cos(a)*50,144+Math.sin(a)*50));}
      const half=async()=>{await p.mouse.move(arc[0].x,arc[0].y);await p.mouse.down();for(const s of arc.slice(1)){await p.mouse.move(s.x,s.y);await p.waitForTimeout(8);}await poll(p,()=>GL.drawing&&GL.mirror.twins===1);};
      // 切到背景再回來（手機切到別的 App 時瀏覽器會送 pointercancel：這裡照樣送一個；放開滑鼠時已經沒有在畫的線 → 不算一圈）
      await half();await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));
        document.getElementById('cv').dispatchEvent(new PointerEvent('pointercancel',{pointerId:1,pointerType:'mouse',bubbles:true}));});await p.mouse.up();
      await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});await frames(p,10);
      const v1=await p.evaluate(()=>({drawing:GL.drawing,twins:GL.mirror.twins,loops:GL.loops,left:GL.state.left,flow:GL.flow}));
      // 按 M 回地圖（筆還按著）、放開、接著玩
      await half();await p.keyboard.press('m');await toMapReady(p);await p.mouse.up();const fl=await p.evaluate(()=>ISLANDS.mirror.flow);
      await p.evaluate(()=>JI.enter('mirror','resume'));await poll(p,()=>JI.cur==='mirror'&&GL.flow==='play');await frames(p,10);
      const v2=await p.evaluate(()=>({drawing:GL.drawing,twins:GL.mirror.twins,loops:GL.loops,left:GL.state.left,room:GL.room,line:!!(GL.line&&GL.line.pts.length&&!GL.line.broken&&GL.drawing)}));
      // 接著畫：解答的第 1 圈照樣抓到 6 隻（自己 3＋雙胞胎 3）
      await circle(p,99,144,62.6);const last=await p.evaluate(()=>({caught:GL.lastLoop&&GL.lastLoop.caught,loops:GL.loops,left:GL.state.left}));
      // 畫到一半轉螢幕：雙胞胎線還是自己那條線的鏡像
      await half();await p.setViewportSize({width:915,height:412});await frames(p,6);
      const s2=await scr(p,99+Math.cos(Math.PI*1.4)*50,144+Math.sin(Math.PI*1.4)*50);await p.mouse.move(s2.x,s2.y);await frames(p,3);
      const rot=await p.evaluate(()=>{const P=GL.line?GL.line.pts:[],T=GL.twins();return {n:P.length,drawing:GL.drawing,twins:GL.mirror.twins,mir:T.length===1&&T[0].length===P.length&&T[0].every((q,i)=>q[0]===360-P[i][0]&&q[1]===P[i][1]),wide:GL.layout.VW>GL.layout.VH};});
      await p.mouse.up();await poll(p,()=>!GL.drawing);
      ok(!v1.drawing&&v1.twins===0&&v1.loops===0&&v1.left===12&&fl==='paused'&&!v2.drawing&&v2.twins===0&&v2.loops===0&&v2.left===12&&v2.room===3&&!v2.line&&last.caught===6&&last.loops===1&&last.left===6&&rot.drawing&&rot.twins===1&&rot.mir&&rot.n>=10&&p._errs.length===0,
        'drawing interrupted (tab hidden, or M back to the map): no leftover line or twin, loop count unchanged, the next loop still catches both sides; rotating mid-draw keeps the twin an exact mirror of your line',JSON.stringify({v1,fl,v2,last,rot}));});

    // g. 跳島跳到一半轉螢幕；英雄站在還鎖著的鏡子島
    await safe('29g rotate mid-hop',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':OPEN8()}});await p.click('#bPlay');await toMapReady(p);
      const t0=await p.evaluate(()=>((GLAUDIO.stats()||{counts:{}}).counts.touch||0)),f0=await p.evaluate(()=>((JFAUDIO.stats()||{counts:{}}).counts.stick||0));
      await p.evaluate(()=>JI.camTo('mirror'));await p.click('#iMirror');await p.waitForTimeout(150);const mid=await p.evaluate(()=>JI.flow);await p.setViewportSize({width:915,height:412});
      const landed=await poll(p,()=>JI.flow==='map'&&JI.at==='mirror',null,5000);const seen=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('mirror'),[IVs],3000);
      const m=await p.evaluate(MAPCHK),t1=await p.evaluate(()=>((GLAUDIO.stats()||{counts:{}}).counts.touch||0)),f1=await p.evaluate(()=>((JFAUDIO.stats()||{counts:{}}).counts.stick||0));
      ok(mid==='hop'&&!!landed&&!!seen&&m.ok&&m.wide&&t1===t0+1&&f1===f0&&p._errs.length===0,'rotate mid-hop to Mirror Island: lands there, landscape layout, camera on Mirror Island, loop-engine landing sound',JSON.stringify({mid,landed:!!landed,seen:!!seen,t0,t1,f0,f1,m}));
      await p.screenshot({path:`${OUT}/rotated-mirror.png`});await p.context().close();
      const q=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':JSON.stringify({v:1,at:'mirror',opened:2,pick:['fling'],hops:1,cleared:{},mapN:8,g:1})}});await q.click('#bPlay');await toMapReady(q);await frames(q,10);
      const r=await q.evaluate(()=>({at:JI.at,lk:JI.locked('mirror'),card:document.getElementById('card').classList.contains('locked'),isl:document.getElementById('card').dataset.isl,go:document.getElementById('cGo').textContent,cele:JI.cele,cam:JI.cam.y}));const v=await inV(q,'mirror');
      await q.evaluate(()=>{JI.enter('mirror',0);GL.go(0,'mirror');});await frames(q,5);const c1=await q.evaluate(()=>({cur:JI.cur,flow:JI.flow}));
      await q.click('#cGo');await poll(q,()=>JI.flow==='map'&&JI.at==='fling',null,5000);const h2=await q.evaluate(()=>({at:JI.at,flow:JI.flow}));
      ok(r.at==='mirror'&&r.lk&&r.card&&r.isl==='mirror'&&r.go==='Go to Fling Island'&&!r.cele&&v&&c1.cur===null&&c1.flow==='map'&&h2.at==='fling'&&q._errs.length===0,
        'hero standing on a still-locked Mirror Island (★0 save): camera on it, locked card, entering is refused, the big button hops to Fling Island',JSON.stringify({r,v,c1,h2}));});
  }

  // 31) 果凍膜島的邊角（0.12.0）（第 30 節留給測試組）
  //     a. 核心（在合成後的 index.html 裡跑 JFCORE）：舊的 30 間房間資料跟 0.11.1 逐字一樣（雜湊）、狀態沒有多欄位；膜沒有自己的狀態；
  //        四個方向：順著箭頭飛＝穿過去（不黏、不減速）、反方向撞＝黏在出口那一面（圓心離出口面剛好一個半徑、法線朝出口）；
  //        往上跳、最高點剛好在膜裡 → 掉回來照樣穿回去（不會卡在膜裡、不會被吸到上面）；最高點的圓心剛好露出出口面 → 落在上面；
  //        貼著膜平飛（速度跟箭頭垂直）、在膜的厚度裡＝穿過去；最快的速度（VMAX）從出口那一面撞＝黏住、不會穿透；
  //        黏在膜上往膜裡面彈＝擋下來（跟奶油糖一樣）；預覽線穿過膜、不改真的狀態；在膜裡按重來＝乾乾淨淨
  //     b. 掃一遍（核心，固定的方向表，每次一樣）：六間 × 從起點 72 個方向 × 6 種力道，再從其中一些停下來的地方各 24 個方向 × 4 種力道：
  //        圓心穿過膜一次都沒有逆著箭頭、停下來碰著膜的時候圓心一定在出口面外側、沒有 NaN、每一下都會停（不超過 MAXFLY）
  //     c. 壞掉／亂填的 jfgame.film → 不當機、壞的房間換成新的，好的留著；jfgame.fling／jfgame.pipe 逐字不變；jfgame.fling、jfgame.pipe 裡多出來的 f1～f6 不算果凍膜島的星星、也不會被刪；
  //        果凍膜島有過關紀錄但群島紀錄沒開：直接開（跟舊島一樣「玩過的島直接開著」）、不慶祝
  //     d. 穿膜的那一刻被打斷：回地圖（暫停）再接著玩、轉螢幕 → 結果跟沒打斷一樣；按 R 重來 → 回起點、漣漪收掉
  //     e. 開發用入口的參數亂填：room 夾到 1～6；isle 大小寫不對＝不認得；糖管島的入口照舊；果凍膜島照樣鎖著
  //     f. 語言：卡片、名牌、房間磚、房間頂端兩種語言都跟著換；英文沒有中日韓字；280 寬兩種語言卡片文字不超出
  //     g. 0.11.x 的玩家（mapN 8）第一次看到 9 座島：「新的島！」只給果凍膜島、整個看得到、不被名牌蓋、不蓋英雄（第 27 節的量法，直向、橫向各一次）；慶祝到一半轉螢幕照樣在畫面裡
  //     h. 跳島跳到一半轉螢幕：落在果凍膜島、橫向版面、鏡頭在果凍膜島、彈系的落地音效；英雄站在還鎖著的果凍膜島（★0 的紀錄 at:'film'）：卡片鎖著、進不去、大按鈕帶你去彈彈島
  {
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const IVs=INVIEW.toString(),KF=SETS.film;
    const FLS=o=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
    const LPS=a=>JSON.stringify({v:1,plays:2,sec:40,rooms:a.map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:2,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:2,pen:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const FL72=FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie])),PIPE6=FLS({p1:3,p2:3});
    const LOOKS_ALL={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1};
    const OPEN9=o=>JSON.stringify({...JSON.parse(HUB_OPEN),mapN:9,...o});
    const HUB8=()=>JSON.stringify({v:1,at:'fling',opened:30,pick:['fling'],hops:12,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1},seen:LOOKS_ALL,got:LOOKS_ALL,hat:'crown',mapN:8});   // 0.11.x 的老玩家
    const F2=[303,0.72];   // 果凍膜島第 2 間的第 1 下：往右上穿過直的膜、撞右牆的棉花糖彈回來、黏在膜的出口面（右邊那一面）
    // 0.11.1（基準）用同一支算法算出來的舊房間指紋（tools 外的 isle9-proof/oldfp.js；改一個數字就會變——0.12.0 整合時驗過）：
    //   rooms＝前 30 間的資料（JSON）；runs＝每間 24 個方向 × 3 種力道單發跑到停的狀態（node 的 fling-core.js.part；方向先四捨五入到 12 位，頁面跟 node 的 cos 差最後一位也一樣）
    const OLD0111={n:30,rooms:'fe93c5db',runs:'4b7fc0cb'};
    // 0.26.0：r3（第 3 顆星、上限）和 r10（第 3 顆星）重擺了。把這三個值換回舊的，30 間必須跟 0.11.1 一模一樣＝別的什麼都沒動
    const BACK26=`(rs=>rs.map(r=>r.key==='r3'?{...r,limit:13,stars:[r.stars[0],r.stars[1],[236,160]]}:r.key==='r10'?{...r,stars:[r.stars[0],r.stars[1],[316,60]]}:r))`;
    const fnvS=`s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16);}`;

    // a. 核心
    await safe('31a film core',async()=>{const p=await open(b,{width:390,height:844});
      const R=await p.evaluate(A=>{const C=JFCORE,fnv=eval(A.F),out=[];const ok=(c,n,i)=>out.push([!!c,n,i===undefined?'':JSON.stringify(i)]);
        const J=o=>C.buildRoom({key:'t',start:[60,454],blocks:[],jar:C.jar(262,392,76,76),stars:[[20,20],[30,20],[40,20]],...o});
        const fly=(st,o)=>Object.assign(st,{mode:'fly',fly:0,...o});
        const run=(room,st,max)=>{const ev=[],seen=[];let n=0,maxStep=0;for(;n<(max||240*12)&&st.mode==='fly';n++){const x0=st.x,y0=st.y;ev.length=0;C.step(st,room,ev);seen.push(...ev);maxStep=Math.max(maxStep,Math.hypot(st.x-x0,st.y-y0));}return {ev:seen,n,maxStep};};
        // 1. 舊房間
        const old=eval(A.back)(C.ROOMS.filter(r=>!/^f\d$/.test(r.key))),keys0='x,y,vx,vy,mode,nx,ny,fly,launches,got,bounces,open,fan,crumb,on';
        const fr=C.ROOMS.filter(r=>/^f\d$/.test(r.key));
        ok(old.length===30&&fnv(JSON.stringify(old))===A.rooms&&!old.some(d=>C.buildRoom(d).solid.some(q=>q.t==='m'))&&C.ROOMS.length===36&&fr.map(r=>r.key).join()==='f1,f2,f3,f4,f5,f6'
          &&fr.every(d=>Object.keys(C.newState(C.buildRoom(d))).join()===keys0)&&JSON.stringify(C.film(1,2,3,4,'u'))==='{"x":1,"y":2,"w":3,"h":4,"t":"m","dir":"u"}',
          'the 30 old rooms hash the same as 0.11.1 (r3 and r10 with their stars put back: 0.26.0 moved nothing else) and have no film; the 6 film rooms come last, and a film room\'s state has exactly the old fields (a film keeps no state)',{n:old.length,h:fnv(JSON.stringify(old)),want:A.rooms});
        // 2. 四個方向：膜放在房間中間（直的 175～185、橫的 235～245）。順著箭頭＝穿過去；反方向＝黏在出口那一面
        const bad=[],stick=[];
        for(const d of 'udlr'){const v=C.DIRV[d],vert=!!v[0],f=vert?C.film(175,100,10,280,d):C.film(60,235,240,10,d),rm=J({blocks:[f]}),fx=v[0]>0?185:v[0]<0?175:180,fy=v[1]>0?245:v[1]<0?235:240;
          // 順著：從進口那一側 40 外面、往箭頭方向 600
          const a=C.newState(rm);fly(a,vert?{x:180-v[0]*40,y:240,vx:v[0]*600,vy:-200}:{x:180,y:240-v[1]*40,vx:0,vy:v[1]*600});const ra=run(rm,a,240*0.25);
          const passed=vert?(a.x-180)*v[0]>30:(a.y-240)*v[1]>30;if(!passed||ra.ev.some(e=>e.e==='stick')||a.mode!=='fly')bad.push(d+' pass '+JSON.stringify([a.x,a.y,a.mode]));
          // 反著：從出口那一側 40 外面、逆著箭頭 600
          const z=C.newState(rm);fly(z,vert?{x:180+v[0]*40,y:240,vx:-v[0]*600,vy:-100}:{x:180,y:240+v[1]*40,vx:0,vy:-v[1]*600});run(rm,z,240*0.5);
          const dist=vert?(z.x-fx)*v[0]:(z.y-fy)*v[1];stick.push(d+':'+z.mode+' '+(+dist.toFixed(6))+' n'+z.nx+','+z.ny);
          if(z.mode!=='stuck'||Math.abs(dist-C.R)>1e-6||z.nx!==v[0]||z.ny!==v[1])bad.push(d+' stick');}
        ok(bad.length===0,'four directions: flying along the arrow goes straight through (no stick); flying against it sticks on the exit face, the centre exactly one radius outside it, facing out',{bad,stick});
        // 3. 往上跳、最高點在膜裡（膜 'u' 在 y 235～245，最高點 y 240）→ 掉回來穿回去，一直掉到地板；最高點圓心在出口面上方 2（y 233）→ 落在上面（y 235−14＝221）
        const U=J({blocks:[C.film(60,235,240,10,'u'),C.box(12,456,336,12)]});
        const ap=y=>{const s=C.newState(U);fly(s,{x:180,y:300,vx:0,vy:-Math.sqrt(2*C.G*(300-y))});const r=run(U,s,240*3);return {mode:s.mode,y:+s.y.toFixed(3),ny:s.ny,stick:r.ev.filter(e=>e.e==='stick').length};};
        const in1=ap(240),in2=ap(236),top=ap(233);
        ok(in1.mode==='stuck'&&in1.y===442&&in2.mode==='stuck'&&in2.y===442&&top.mode==='stuck'&&top.y===221&&top.ny===-1&&in1.stick===1&&top.stick===1,
          'jumping up into a film whose top is the sticky side: if the highest point is inside the film you fall back through it to the floor (never stuck inside); if the centre just clears the top, you land on top',{in1,in2,top});
        // 4. 貼著膜平飛：圓心在膜的厚度裡（y 240）、速度跟箭頭垂直 → 穿過去；圓心在出口面外面一點（y 230）→ 擦過去、被推到上面、不黏
        const sl=C.newState(U);fly(sl,{x:40,y:240,vx:700,vy:0});const rs=[];for(let n=0;n<40;n++){const e=[];C.step(sl,U,e);rs.push(...e);}
        ok(sl.mode==='fly'&&sl.x>40+700*40*C.DT-1&&!rs.some(e=>e.e==='stick'),'sliding sideways inside the film (velocity across the arrow, centre inside the film): passes, no stick',{x:sl.x,y:sl.y,mode:sl.mode});
        // 5. 最快的速度從出口那一面撞：黏住、不穿透；一步最多走 VMAX×DT＋一點重力（比膜的厚度 10 小很多）
        const vm=C.newState(U);fly(vm,{x:180,y:150,vx:0,vy:C.VMAX});const rv=run(U,vm,240);
        ok(vm.mode==='stuck'&&vm.y===221&&rv.maxStep<5,'full speed (VMAX) into the sticky side: sticks on top, never tunnels through (a step moves < 5 units, the film is 10 thick)',{y:vm.y,mode:vm.mode,maxStep:+rv.maxStep.toFixed(3)});
        // 6. 黏在膜上、往膜裡面彈 → 擋下來（跟奶油糖一樣）；往上彈可以
        const on=C.newState(U);Object.assign(on,{x:180,y:221,nx:0,ny:-1,mode:'stuck'});const blk=C.launchBlocked(on,0,1),up=C.launchBlocked(on,0,-1);
        ok(blk&&!up,'sitting on the sticky side, flinging down into the film is blocked (like toffee); flinging up is fine',{blk,up});
        // 7. 預覽：從膜底下往上 → 預覽點穿過膜、在上面接著畫；真的狀態沒動
        const pv0=C.newState(U);Object.assign(pv0,{x:180,y:442,nx:0,ny:-1});const before=JSON.stringify(pv0),pv=C.preview(pv0,U,0,-1,0.7,0);
        ok(JSON.stringify(pv0)===before&&pv.pts.some(q=>q[1]<235-14)&&!!pv.end,'preview from below: goes up through the film and carries on above it; the real state is untouched',{above:pv.pts.filter(q=>q[1]<221).length,end:pv.end});
        // 8. 在膜裡按重來：新的狀態跟一開始一樣
        const md=C.newState(U);fly(md,{x:180,y:250,vx:0,vy:-300});C.step(md,U,null);const fresh=C.newState(U);
        ok(md.mode==='fly'&&md.y<250&&fresh.mode==='stuck'&&fresh.x===60&&fresh.y===454&&JSON.stringify(fresh)===JSON.stringify(C.newState(U)),'restart while inside a film gives the same clean start state',{fresh:[fresh.x,fresh.y,fresh.mode]});
        return out;},{...OLD0111,F:fnvS,back:BACK26});
      // 舊房間在 node 跑（數字跟 0.11.1 比）
      const vm=require('vm'),cx={};vm.createContext(cx);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','fling-core.js.part'),'utf8'),cx);const NC=cx.JFCORE,fnv=eval(fnvS);
      const old=eval(BACK26)(NC.ROOMS.filter(r=>!/^f\d$/.test(r.key)));
      const runs=fnv(old.map(d=>{const room=NC.buildRoom(d),o=[];for(let a=0;a<24;a++)for(const pw of [0.3,0.65,1]){const st=NC.newState(room),r=a*15*Math.PI/180;
        if(!NC.launch(st,+Math.cos(r).toFixed(12),+Math.sin(r).toFixed(12),pw)){o.push('x');continue;}let n=0;while(st.mode==='fly'&&n<240*12){NC.step(st,room,null);n++;}o.push(JSON.stringify(st));}return o.join(';');}).join('|'));
      for(const [c,n,i] of R)ok(c,'film core: '+n,i);
      ok(R.length===8&&runs===OLD0111.runs&&p._errs.length===0,'film core: all 8 edge checks ran inside the composed page; the 30 old rooms give the same 2160 fling results as 0.11.1 (node)',JSON.stringify({n:R.length,runs,want:OLD0111.runs,errs:p._errs}));});

    // b. 掃一遍
    await safe('31b film sweep',async()=>{const p=await open(b,{width:390,height:844});
      // 量法（第二版）：第一版拿「圓心跨過膜的中線」當穿越、拿「停在膜旁邊、圓心不在出口外」當壞停，量到 5 次倒穿、103 次壞停——
      // 裝儀器一看全是量錯：倒穿那 5 次是從下面飛進膜裡、沒飛出去又掉回下面（沒有真的從出口那面穿到入口那面）；
      // 壞停那 103 次是黏在牆／別的膜上、身體順便碰到膜的入口那面（膜從那面本來就不擋）。
      // 改成：倒穿＝圓心從「出口那面外」一路（不離開膜的長度範圍）到了「入口那面外」；壞停＝黏住的接觸點在一片膜上、圓心卻不在那片膜的出口外、而且沒有別的東西在撐。
      // 這把尺另外驗過：膜兩邊都讓穿 → 491 次倒穿；膜變成實心牆 → 0 次穿過、744 次壞停；不檢查出口那面 → 2 次壞停（都會讓這節失敗）
      const r=await p.evaluate(()=>{const C=JFCORE,rows=[];let sims=0,badCross=0,badStop=0,inFilm=0,nan=0,long=0,passes=0;
        const DIR=[];for(let a=0;a<72;a++){const t=a*5*Math.PI/180;DIR.push([+Math.cos(t).toFixed(12),+Math.sin(t).toFixed(12)]);}
        const DIR2=DIR.filter((_,i)=>i%3===0);
        for(const def of C.ROOMS.filter(d=>/^f\d$/.test(d.key))){const room=C.buildRoom(def),F=room.solid.filter(q=>q.t==='m');let rp=0,rb=0,stops=[];
          // 區域：exit＝圓心在出口那面外；in＝在膜的厚度裡；entry＝在入口那面外；off＝不在膜的長度範圍內
          const plane=(f,x,y)=>{const v=C.DIRV[f.dir],fx=v[0]>0?f.x+f.w:f.x,fy=v[1]>0?f.y+f.h:f.y;return (x-fx)*v[0]+(y-fy)*v[1];};
          const reg=(f,x,y)=>{const v=C.DIRV[f.dir],th=v[1]?f.h:f.w,d=plane(f,x,y);if(!(v[1]?x>=f.x&&x<=f.x+f.w:y>=f.y&&y<=f.y+f.h))return 'off';return d>=0?'exit':d<=-th?'entry':'in';};
          const dist=(q,x,y)=>Math.hypot(x-Math.max(q.x,Math.min(x,q.x+q.w)),y-Math.max(q.y,Math.min(y,q.y+q.h)));
          const shot=(st0,dx,dy,pw)=>{const st={...st0};if(!C.launch(st,dx,dy,pw))return null;sims++;let n=0;
            const last=F.map(f=>{const g=reg(f,st.x,st.y);return g==='exit'||g==='entry'?g:null;});
            while(st.mode==='fly'&&n<240*20){C.step(st,room,null);n++;
              F.forEach((f,i)=>{const g=reg(f,st.x,st.y);if(g==='off'){last[i]=null;return;}if(g==='in')return;
                if(last[i]&&g!==last[i]){if(g==='exit'){passes++;rp++;}else{badCross++;rb++;}}last[i]=g;});}
            if(!isFinite(st.x)||!isFinite(st.y))nan++;if(st.mode==='fly')long++;
            if(st.mode==='stuck'){const cx=st.x-st.nx*C.R,cy=st.y-st.ny*C.R;
              for(const f of F)if(dist(f,st.x,st.y)<=C.R+0.01&&reg(f,st.x,st.y)==='in')inFilm++;
              const hold=room.solid.filter(q=>dist(q,cx,cy)<=0.6);if(!hold.length||!hold.some(q=>q.t!=='m'||plane(q,st.x,st.y)>=0))badStop++;}
            return st;};
          const st0=C.newState(room);
          for(const [dx,dy] of DIR)for(const pw of [0.15,0.3,0.45,0.6,0.8,1]){const s=shot(st0,dx,dy,pw);if(s&&s.mode==='stuck')stops.push(s);}
          const pick=stops.filter((_,i)=>i%Math.max(1,Math.floor(stops.length/12))===0).slice(0,12);
          for(const s1 of pick)for(const [dx,dy] of DIR2)for(const pw of [0.2,0.5,0.75,1])shot(s1,dx,dy,pw);
          rows.push(def.key+': '+rp+' passes, '+rb+' backwards');}
        return {sims,badCross,badStop,inFilm,nan,long,passes,rows};});
      ok(r.sims>=2500&&r.badCross===0&&r.badStop===0&&r.nan===0&&r.long===0&&r.passes>=500&&p._errs.length===0,
        'film sweep (6 rooms, 432 flings from the start + 288 from each of 12 resting spots per room): never goes all the way through a film against its arrow, every rest is held by something (a film only from its exit side), no NaN, every fling ends (inFilm = rests on a wall while still inside a film, for the record)',JSON.stringify(r));});

    // c. 壞掉／亂填的 jfgame.film
    await safe('31c broken film saves',async()=>{const rows=[],bad=[];
      const goodF1={tries:1,wins:1,best:3,fewest:2,replays:0,pops:0};
      const CASES=[['bad json','{not json',0],['null','null',0],['array','[]',0],['string','"x"',0],['v2','{"v":2,"plays":1,"sec":0,"rooms":{},"input":{}}',0],['rooms array','{"v":3,"plays":1,"sec":0,"rooms":[],"input":{}}',0],
        ['junk fields','{"v":3,"plays":"x","sec":null,"rooms":{"f1":{"best":"3","wins":1},"f2":7},"input":{"screen":"x"}}',0],
        ['one good room',JSON.stringify({v:3,plays:-1,sec:'x',rooms:{f1:goodF1,f2:null,f9:{best:3,wins:1}},input:{screen:1,jelly:0,key:0}}),3]];
      for(const [nm,raw,stars] of CASES){const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.fling':FL72,'jfgame.pipe':PIPE6,'jfgame.film':raw,'jfgame.hub':OPEN9({at:'film'})}});
        await p.click('#bPlay');await toMapReady(p);const s0=await p.evaluate(()=>({stars:JI.stars('film'),pill:document.querySelector('#iFilm .pill i').textContent,cele:JI.celeQ.length}));
        await p.evaluate(()=>JF.go(0,'film'));await poll(p,()=>JI.cur==='film'&&JF.key==='f1'&&JF.state.mode==='stuck');await p.click('#bMap');await toMapReady(p);
        const s1=await p.evaluate(()=>{let P=null;try{P=JSON.parse(localStorage.getItem('jfgame.film'))}catch(e){}return {fling:localStorage.getItem('jfgame.fling'),pipe:localStorage.getItem('jfgame.pipe'),P};});
        const P=s1.P,okk=s0.stars===stars&&s0.pill===`★ ${stars}/18`&&s0.cele===0&&!!P&&P.v===3&&KF.every(k=>P.rooms[k]&&typeof P.rooms[k].best==='number')&&typeof P.plays==='number'&&typeof P.sec==='number'&&P.input&&typeof P.input.screen==='number'&&s1.fling===FL72&&s1.pipe===PIPE6&&p._errs.length===0;
        rows.push(`${nm}: ★${s0.stars} pill "${s0.pill}" saved ${P?'v'+P.v+' '+Object.keys(P.rooms).length+' rooms f1 '+(P.rooms.f1&&P.rooms.f1.best):'nothing'} fling ${s1.fling===FL72?'same':'CHANGED'} pipe ${s1.pipe===PIPE6?'same':'CHANGED'}${p._errs.length?' ERR '+p._errs[0]:''}`);if(!okk)bad.push(nm);await p.context().close();}
      ok(bad.length===0,'broken or junk jfgame.film: no crash; broken rooms become fresh records, a good room keeps its stars; the next save is a valid v3 record with 6 numeric rooms; jfgame.fling and jfgame.pipe stay byte for byte the same',JSON.stringify({rows,bad}));
      // jfgame.fling／jfgame.pipe 裡多出來的 f1～f6
      const strayF=FLS({...all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]),...all3(KF)}),strayP=FLS({p1:3,p2:3,...all3(KF)});
      const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.fling':strayF,'jfgame.pipe':strayP,'jfgame.hub':OPEN9({at:'film'})}});await p.click('#bPlay');await toMapReady(p);
      const r=await p.evaluate(()=>({stars:JI.stars('film'),pipe:JI.stars('pipe'),total:JI.total(),pill:document.querySelector('#iFilm .pill i').textContent}));
      await p.evaluate(()=>JF.go(0,'film'));await poll(p,()=>JI.cur==='film'&&JF.key==='f1'&&JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),ROUTES.f1[0]);await waitRest(p);await p.click('#bMap');await toMapReady(p);
      const f1=await p.evaluate(()=>({fling:localStorage.getItem('jfgame.fling'),pipe:localStorage.getItem('jfgame.pipe')}));
      ok(r.stars===0&&r.pipe===6&&r.total===78&&r.pill==='★ 0/18'&&f1.fling===strayF&&f1.pipe===strayP&&p._errs.length===0,'stray f1–f6 records inside jfgame.fling / jfgame.pipe (e.g. from a dev build): not counted as Jelly Film Island stars, and left untouched',JSON.stringify(r));
      await p.context().close();
      // 有過關紀錄、群島紀錄沒開
      const won=JSON.stringify({v:3,plays:1,sec:0,rooms:{f1:{tries:1,wins:1,best:3,fewest:2,replays:0,pops:0}},input:{screen:1,jelly:0,key:0}});
      const q=await open(b,{width:412,height:915},'',{seed:{'jfgame.film':won,'jfgame.hub':JSON.stringify({v:1,at:'fling',opened:2,pick:['fling'],hops:1,cleared:{},mapN:9})}});await q.click('#bPlay');await toMapReady(q);await frames(q,20);
      const r2=await q.evaluate(()=>({lk:JI.locked('film'),total:JI.total(),q:JI.celeQ.length,cele:JI.cele,stars:JI.stars('film')}));
      ok(!r2.lk&&r2.total===3&&r2.stars===3&&r2.q===0&&!r2.cele&&q._errs.length===0,'a Jelly Film Island record with a won room but a hub that never opened it (★3 < 70): opens without a celebration, like the old islands ("played islands stay open")',JSON.stringify(r2));});

    // d. 穿膜的那一刻被打斷
    //   慢動作（只有這一小節）：頁面的時間跑 1/4 倍（performance.now 跟 requestAnimationFrame 的時間戳一起放慢），穿膜的那 0.06 秒變成 0.24 秒——
    //   平行跑掉幀的時候輪詢也抓得到「正在穿」那一刻。物理是固定步長，放慢不改結果（跟沒放慢的核心算出來的比）
    const SLOW=`(()=>{const pn=performance.now.bind(performance),t0=pn(),k=0.25;performance.now=()=>t0+(pn()-t0)*k;const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>raf(ts=>f(t0+(ts-t0)*k));})();`;
    await safe('31d interrupted pass',async()=>{const p=await open(b,{width:412,height:915},'',{init:SLOW,seed:{'jfgame.hub':OPEN9({at:'film'})}});await p.click('#bPlay');await toMapReady(p);
      const rest=()=>poll(p,()=>JF.state.mode!=='fly',null,40000);
      const toF2=async()=>{await p.evaluate(()=>JF.go(1,'film'));await poll(p,()=>JI.cur==='film'&&JF.key==='f2'&&JF.state.mode==='stuck'&&JF.state.launches===0);};
      // 不打斷的結果（頁面裡同一個方向直接跑核心）
      const want=await p.evaluate(([a,pw])=>{const C=JFCORE,r=a*Math.PI/180,room=C.buildRoom(C.ROOMS.find(d=>d.key==='f2')),st=C.newState(room);C.launch(st,Math.cos(r),Math.sin(r),pw);let n=0;while(st.mode==='fly'&&n<240*12){C.step(st,room,null);n++;}return [st.x,st.y,st.mode,st.nx,st.ny];},F2);
      // 圓心碰到膜的那一刻按「地圖」（在同一段頁面程式裡：看到 JF.film.inside 就按，不會錯過）
      await toF2();await p.evaluate(([a,pw])=>JF.shoot(a,pw),F2);
      const atLeave=await poll(p,()=>{if(JF.film.inside>0){const s={x:JF.state.x,mode:JF.state.mode};document.getElementById('bMap').click();return s;}return null;},null,4000);
      await toMapReady(p);const fl=await p.evaluate(()=>[ISLANDS.film.flow,ISLANDS.film.room]);const go=await p.textContent('#cGo');await p.click('#cGo');
      await poll(p,()=>JI.cur==='film'&&JF.flow==='play');await rest();const end1=await p.evaluate(()=>[JF.state.x,JF.state.y,JF.state.mode,JF.state.nx,JF.state.ny]);
      ok(!!atLeave&&atLeave.mode==='fly'&&fl[0]==='paused'&&fl[1]===1&&go==='Continue room 2'&&JSON.stringify(end1)===JSON.stringify(want)&&p._errs.length===0,
        'leaving for the map while the jelly is passing through a film: paused mid-flight; Continue picks it up and it ends exactly where an uninterrupted fling ends (stuck on the film\'s exit face)',JSON.stringify({atLeave,fl,go,end1,want}));
      // 穿膜的時候轉螢幕
      await p.click('#bMap');await toMapReady(p);await toF2();await p.evaluate(([a,pw])=>JF.shoot(a,pw),F2);await poll(p,()=>JF.film.inside>0,null,4000);
      await p.setViewportSize({width:915,height:412});await rest();const end2=await p.evaluate(()=>[JF.state.x,JF.state.y,JF.state.mode,JF.state.nx,JF.state.ny]);
      await p.setViewportSize({width:412,height:915});await frames(p,3);
      ok(JSON.stringify(end2)===JSON.stringify(want)&&p._errs.length===0,'rotating the screen while the jelly passes through a film: same result as without rotating',JSON.stringify({end2,want}));
      // 穿膜的時候按 R（重來）
      await toF2();await p.evaluate(([a,pw])=>JF.shoot(a,pw),F2);
      const atR=await poll(p,()=>{if(JF.film.inside>0){dispatchEvent(new KeyboardEvent('keydown',{key:'r'}));return {was:true};}return null;},null,4000);await frames(p,5);
      const r=await p.evaluate(()=>({mode:JF.state.mode,l:JF.state.launches,x:JF.state.x,y:JF.state.y,film:JF.film}));
      ok(!!atR&&r.mode==='stuck'&&r.l===0&&r.x===46&&r.y===454&&r.film.inside===0&&r.film.ripples===0&&r.film.pass===0&&p._errs.length===0,'R (restart) while passing through a film: back at the start, no ripple left, pass count back to 0',JSON.stringify(r));});

    // e. 開發用入口的參數
    await safe('31e dev params',async()=>{const rows=[],bad=[];
      for(const [q,want] of [['?dev=1&isle=film&room=99','f6'],['?dev=1&isle=film&room=-5','f1'],['?dev=1&isle=film&room=abc','f1'],['?dev=1&isle=film','f1'],['?dev=1&isle=Film&room=2','title'],['?dev=1&isle=FILM&room=2','title'],
          ['?dev=1&isle=pipe&room=2','p2'],['?dev=1&isle=film&room=4&lang=zh-Hant','f4']]){
        const p=await open(b,{width:390,height:844},q);await p.waitForTimeout(300);
        const r=await poll(p,w=>w==='title'?(JI.flow==='title'&&!JI.cur&&'title'):(JF.key===w&&JF.flow==='play'&&w),want,4000);const lk=await p.evaluate(()=>JI.locked('film')),hud=await p.evaluate(()=>document.getElementById('hRoom').textContent);
        rows.push(`${q} → ${r||'?'} ${hud}`);if(r!==want||!lk||(q.includes('zh-Hant')&&hud!=='第 4/6 間')||p._errs.length)bad.push(q);await p.context().close();}
      ok(bad.length===0,'dev entry params: room clamps to 1–6 for Jelly Film Island; a wrongly capitalised island is ignored; the pipe entry still works; works with lang; Jelly Film Island stays locked',JSON.stringify({rows,bad}));});

    // f. 語言
    await safe('31f language',async()=>{const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.hub':OPEN9({at:'film'})}});await p.click('#bPlay');await toMapReady(p);
      const C=()=>p.evaluate(()=>({name:document.getElementById('cName').textContent,how:document.getElementById('cHow').textContent,pill:document.querySelector('#iFilm .pill b').textContent,
        aria:document.querySelector('#cRooms button').getAttribute('aria-label'),go:document.getElementById('cGo').textContent,lang:document.documentElement.lang,all:document.getElementById('card').innerText+' '+[...document.querySelectorAll('.isl-btn')].map(e=>e.innerText+' '+e.getAttribute('aria-label')).join(' ')}));
      const cjk=/[\u3000-\u9fff\uff00-\uffef]/;const en=await C();await toggleLang(p);await frames(p,2);const zh=await C();
      await p.click('#cGo');await poll(p,()=>JI.cur==='film'&&JF.flow==='play');const room=await p.evaluate(()=>({hud:document.getElementById('hRoom').textContent,goal:JF.goalText}));
      await p.click('#bMap');await toMapReady(p);await toggleLang(p);await frames(p,2);const back=await C();
      ok(en.name==='Jelly Film Island'&&en.how==='Fly through jelly film one way — the other side is sticky'&&['Jelly Film Island','Jelly Film'].includes(en.pill)&&en.aria==='Room 1 · Up through · ★ 0/3'&&!cjk.test(en.all)
        &&zh.name==='果凍膜島'&&['果凍膜島','果凍膜'].includes(zh.pill)&&zh.how==='果凍膜只讓你從一邊穿過去；從另一邊撞上去會黏住'&&zh.aria==='第 1 間 · 往上穿過去 · ★ 0/3'&&zh.go==='開始第 1 間'&&zh.lang==='zh-Hant'
        &&room.hud==='第 1/6 間'&&cjk.test(room.goal)&&back.name==='Jelly Film Island'&&back.aria===en.aria&&!cjk.test(back.all)&&p._errs.length===0,
        'language switch on Jelly Film Island: card, pill, room names and the room HUD follow; no CJK in English',JSON.stringify({en:{...en,all:undefined},zh:{...zh,all:undefined},room,back:{...back,all:undefined}}));
      await p.context().close();
      const rows=[],bad=[];
      for(const lang of ['en','zh-Hant']){const q=await open(b,{width:280,height:653},'?lang='+lang,{seed:{'jfgame.hub':OPEN9({at:'film'})}});await q.click('#bPlay');await toMapReady(q);await frames(q,3);
        const f=await q.evaluate(()=>{const o={};for(const id of ['cName','cHow','cGo']){const e=document.getElementById(id),r=e.getBoundingClientRect();o[id]={fitW:e.scrollWidth<=e.clientWidth+1,fitH:e.scrollHeight<=e.clientHeight+1,inV:r.left>=-0.5&&r.right<=innerWidth+0.5&&r.bottom<=innerHeight+0.5};}return o;});
        rows.push(lang+' '+JSON.stringify(f));if(!Object.values(f).every(x=>x.fitW&&x.fitH&&x.inV)||q._errs.length)bad.push(lang);await q.screenshot({path:`${OUT}/film-card-280-${lang}.png`});await q.context().close();}
      ok(bad.length===0,'Jelly Film Island card at 280 wide in both languages: name, how-to and the big button fit and stay on screen',JSON.stringify({rows,bad}));});

    // g. 「新的島！」（0.11.x 的玩家第一次看到 9 座島）；慶祝到一半轉螢幕
    await safe('31g new island text',async()=>{
      for(const [nm,w,hh] of [['pixel',412,915],['land',915,412]]){const q=await open(b,{width:w,height:hh},'',{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':HUB8()}});await q.click('#bPlay');await toMapReady(q);
        const M=await poll(q,()=>{const c=JI.cele,d=JI.celeDraw,fx=document.getElementById('fx');if(!c||!d||JI.hop||c.t<0.5||c.t>1.9)return null;
          if(JI.cam.drag||JI.cam.y!==(window.__cy??-1)){window.__cy=JI.cam.y;return null;}
          const J=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom};},ov=(a,b)=>a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b;
          const box={l:d.left-8,r:d.right+8,t:d.top,b:d.top+d.fs*1.2};
          const pills=[...document.querySelectorAll('.isl-btn .pill')].filter(e=>ov(J(e),box)).map(e=>e.parentElement.dataset.isl);
          const L=JI.layout,P=L.pos[JI.at],S=JI.geo.SPOT[JI.at],r=Math.max(12,Math.min(30,L.IR*0.26)),hx=P.x+L.IR*S[0],hy=P.y+L.IR*S[1],hero=ov({l:hx-r,r:hx+r,t:hy-r*2.2,b:hy+r},box);
          const card=document.getElementById('card'),cT=card.classList.contains('hide')||L.wide?innerHeight:J(card).t,top=J(document.getElementById('bRoad')).b;
          return {id:c.id,kind:c.kind,txt:d.txt,fx:J(fx),op:+fx.style.opacity,pills,hero,inV:box.l>=0&&box.r<=innerWidth&&box.t>=top&&box.b<=cT,q:JI.celeQ.map(x=>x.id+':'+x.kind).join()};},null,9000);
        let v={want:0,seen:0};if(M){const F=M.fx,buf=await q.screenshot({clip:{x:F.l,y:F.t,width:F.r-F.l,height:F.b-F.t}});
          v=await q.evaluate(async b64=>{const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();const fx=document.getElementById('fx'),W=fx.width,H=fx.height;
            if(img.width!==W||img.height!==H)return {want:0,seen:0,size:[img.width,img.height,W,H]};
            const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.drawImage(img,0,0);const s=g.getImageData(0,0,W,H).data,f=fx.getContext('2d').getImageData(0,0,W,H).data;
            const Y=(d,i)=>d[i]>225&&d[i+1]>195&&d[i+2]<150;let want=0,seen=0;for(let i=0;i<f.length;i+=4)if(f[i+3]===255&&Y(f,i)){want++;if(Y(s,i))seen++;}return {want,seen};},buf.toString('base64'));}
        await q.screenshot({path:`${OUT}/film-cele-open-${nm}.png`});
        const ratio=v.want>=200?+(v.seen/v.want).toFixed(3):0;
        ok(!!M&&M.id==='film'&&M.kind==='open'&&M.txt==='New island!'&&M.q==='film:open'&&M.op===1&&ratio>=0.95&&M.pills.length===0&&!M.hero&&M.inV&&q._errs.length===0,
          `a 0.11.x player (map of 8 islands seen) gets one "New island!" for Jelly Film Island (then, since 0.13.0, one for Buddy Island) ${nm}: ≥95% of the text visible in a screenshot, no pill or hero under it, on screen`,JSON.stringify({...M,fx:undefined,...v,ratio}));
        await q.context().close();}
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':HUB8()}});
      await p.click('#bPlay');await toMapReady(p);
      const on=await poll(p,()=>JI.cele&&JI.cele.id==='film'&&JI.cele.kind==='open'&&JI.cele.t>0.6&&!document.getElementById('fx').classList.contains('hide')&&JI.celeQ.length+' '+JI.fresh.join(),null,8000);   // 0.23.0：兩座島同時打開 → 只播第一座，兩座都有小紅點
      await p.setViewportSize({width:915,height:412});
      const after=await poll(p,()=>{const c=JI.cele,fx=document.getElementById('fx');if(!JI.layout.wide||!c||fx.classList.contains('hide'))return null;const r=fx.getBoundingClientRect();
        return r.left>=-0.5&&r.top>=-0.5&&r.right<=innerWidth+0.5&&r.bottom<=innerHeight+0.5&&{id:c.id,t:+c.t.toFixed(2)};},null,4000);
      const gone=await poll(p,()=>!JI.cele&&document.getElementById('fx').classList.contains('hide'),null,8000);
      const back=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('fling'),[IVs],4000);const m=await p.evaluate(MAPCHK);const h=await p.evaluate(()=>JSON.parse(localStorage.getItem('jfgame.hub')));
      await p.screenshot({path:`${OUT}/film-cele-rotated.png`});
      ok(on==='1 film,buddy'&&!!after&&after.id==='film'&&!!gone&&!!back&&m.ok&&m.wide&&h.mapN===10&&h.unlocked.film===1&&h.unlocked.buddy===1&&p._errs.length===0,'rotate to landscape in the middle of "New island!" for Jelly Film Island (two islands opened at once: one celebration, a red dot on both): the text layer stays on screen, finishes and hides, the camera goes back to the hero, map layout OK, mapN 10',JSON.stringify({on,after,gone:!!gone,back:!!back,m:{ok:m.ok,wide:m.wide,gap:m.gap}}));});

    // h. 跳島跳到一半轉螢幕；英雄站在還鎖著的果凍膜島
    await safe('31h rotate mid-hop, locked hero',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':OPEN9()}});await p.click('#bPlay');await toMapReady(p);
      const f0=await p.evaluate(()=>((JFAUDIO.stats()||{counts:{}}).counts.stick||0)),t0=await p.evaluate(()=>((GLAUDIO.stats()||{counts:{}}).counts.touch||0));
      await p.evaluate(()=>JI.camTo('film'));await p.click('#iFilm');await p.waitForTimeout(150);const mid=await p.evaluate(()=>JI.flow);await p.setViewportSize({width:915,height:412});
      const landed=await poll(p,()=>JI.flow==='map'&&JI.at==='film',null,5000);const seen=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('film'),[IVs],3000);
      const m=await p.evaluate(MAPCHK),f1=await p.evaluate(()=>((JFAUDIO.stats()||{counts:{}}).counts.stick||0)),t1=await p.evaluate(()=>((GLAUDIO.stats()||{counts:{}}).counts.touch||0));
      ok(mid==='hop'&&!!landed&&!!seen&&m.ok&&m.wide&&f1===f0+1&&t1===t0&&p._errs.length===0,'rotate mid-hop to Jelly Film Island: lands there, landscape layout, camera on Jelly Film Island, fling-engine landing sound',JSON.stringify({mid,landed:!!landed,seen:!!seen,f0,f1,t0,t1,m}));
      await p.screenshot({path:`${OUT}/rotated-film.png`});await p.context().close();
      const q=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':JSON.stringify({v:1,at:'film',opened:2,pick:['fling'],hops:1,cleared:{},mapN:9,g:1})}});await q.click('#bPlay');await toMapReady(q);await frames(q,10);
      const r=await q.evaluate(()=>({at:JI.at,lk:JI.locked('film'),card:document.getElementById('card').classList.contains('locked'),isl:document.getElementById('card').dataset.isl,go:document.getElementById('cGo').textContent,cele:JI.cele}));
      const v=await q.evaluate(([id,s])=>new Function('id','return ('+s+')(id)')(id),['film',IVs]);
      await q.evaluate(()=>{JI.enter('film',0);JF.go(0,'film');});await frames(q,5);const c1=await q.evaluate(()=>({cur:JI.cur,flow:JI.flow,film:localStorage.getItem('jfgame.film')}));
      await q.click('#cGo');await poll(q,()=>JI.flow==='map'&&JI.at==='fling',null,5000);const h2=await q.evaluate(()=>({at:JI.at,flow:JI.flow}));
      ok(r.at==='film'&&r.lk&&r.card&&r.isl==='film'&&r.go==='Go to Fling Island'&&!r.cele&&v&&c1.cur===null&&c1.flow==='map'&&c1.film===null&&h2.at==='fling'&&q._errs.length===0,
        'hero standing on a still-locked Jelly Film Island (★0 save): camera on it, locked card, entering is refused (nothing saved), the big button hops to Fling Island',JSON.stringify({r,v,c1,h2}));});
  }

  // 32) 手牽手島的邊角（0.13.0）（第 33 節留給音樂組）
  //     a. 核心（在合成後的 index.html 裡跑 GLCORE）：舊的 18 間圈圈系房間（圈圈島、漂漂島、鏡子島）資料、SETS 跟 0.12.0 逐字一樣（雜湊）、600 步之後的狀態一樣（node）；
  //        舊房間的線物件、狀態物件沒有多欄位，evaluate 的結果沒有 held；手牽手島六間的資料本身合理（編號、每組 ≥2 隻、沒有一隻在兩組、stars＝[N,N+2]、
  //        軟糖不壓在刺上、示範圈 hintG 不會把一組拆開）；先後順序：碰到刺（斷）、太小、圈到剪剪蟲都比「被拉住」先算；
  //        一組裡有死掉的（正常玩不會發生）只看活著的；evaluate 不改狀態；每一間的示範長圈（GL.hullPath(hintG,26,5)，跟畫面上的示範同一個做法）
  //        在核心裡照畫＝剛好抓到 hintG、不斷、墨水夠（不會畫到一半就沒墨水）、沒有被拉住的
  //     b. 掃一遍（固定的圈表，每次一樣）：六間 × 825 個圓（格子上的圓心 × 5 種半徑，最小的那種一定太小）＋每 1～3 隻軟糖各包一個長圈（2 種外推）：
  //        核心的結果跟「自己寫的參考答案」（自己的點在圈內判定＋手牽手規則照字面重寫）逐個一樣；不變量：抓到的跟被拉住的不重疊、抓到的從來不會把一組拆開、
  //        被拉住的一定是有好朋友的；同一間接著圈（抓到就拿走）時，一組永遠是整組活著或整組被抓走；頁面跟 node 算出來的雜湊一樣
  //     c. 量的工具本身要驗：故意弄壞核心（node 的 vm 裡改 loop-core.js.part 的原始碼）：不管手牽手、整組都拉住、被拉住的照樣算抓到、提示字的種類錯
  //        → b 的掃描每一種都抓得到；舊房間的指紋改一個數字就會變（墨水 700→701；r1 的聚集週期 9→9.5 只改 600 步的狀態）
  //     d. 壞掉／亂填的 jfgame.buddy → 不當機；壞的換成新的、好的留著；jfgame.loop／jfgame.drift／jfgame.mirror 逐字不變；
  //        有過關紀錄但群島紀錄沒開手牽手島：直接開（跟舊島一樣「玩過的島直接開著」）、不慶祝
  //     e. 開發用入口的參數亂填：room 夾到 1～6；isle 大小寫不對＝不認得；鏡子島的入口照舊；跟 lang 一起用；手牽手島照樣鎖著
  //     f. 怪輸入：第 1 間連兩圈都只圈到一對的一隻（被拉住×2）→ 用完圈數 → 重來；點一下＝太小、不算一圈；預覽正在拆開一組的時候按 Esc → 糖繩鬆回去、不算一圈；
  //        只圈到糖繩（兩隻都不在圈裡）＝沒圈到。極端螢幕 × 兩種語言（280 寬、320、橫向矮、1920）：「好朋友要一起抓！」整串字在場地裡、在畫面裡（最左邊、最右邊那隻被拉住時都量）；
  //        頂端計數、六間房間名、第 1 間的提示放得下
  //     g. 0.12.x 的玩家（mapN 9、★90）第一次看到 10 座島：「新的島！」只給手牽手島、整個看得到、不被名牌蓋、不蓋英雄（第 27 節的量法，直向、橫向各一次）；慶祝到一半轉螢幕照樣在畫面裡
  //     h. 跳島跳到一半轉螢幕：落在手牽手島、橫向版面、鏡頭在手牽手島、圈圈引擎的落地音效；英雄站在還鎖著的手牽手島（★0 的紀錄 at:'buddy'）：卡片鎖著、進不去、大按鈕帶你去彈彈島
  {
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const IVs=INVIEW.toString(),inV=(p,id)=>p.evaluate(([id,s])=>new Function('id','return ('+s+')(id)')(id),[id,IVs]);
    const LPS=a=>JSON.stringify({v:1,plays:2,sec:40,rooms:a.map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:2,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:2,pen:0}});
    const FLS=o=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3]));
    const FL72=FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]));
    const LOOKS_ALL={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1};
    const OPEN10=o=>JSON.stringify({...JSON.parse(HUB_OPEN),mapN:10,...o});
    const HUB9=()=>JSON.stringify({v:1,at:'fling',opened:30,pick:['fling'],hops:12,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1},seen:LOOKS_ALL,got:LOOKS_ALL,hat:'crown',mapN:9});   // 0.12.x 的老玩家
    const J1=JSON.stringify;
    const enterB=async(p,i)=>{await p.evaluate(i=>GL.go(i,'buddy'),i);return poll(p,i=>JI.cur==='buddy'&&GL.room===i&&GL.flow==='play',i);};
    const circ=(x,y,R,turn)=>{const P=[];for(let i=0;i<=36;i++){const a=i/36*Math.PI*2*(turn||0.97);P.push([x+Math.cos(a)*R,y+Math.sin(a)*R]);}return P;};
    // 真的滑鼠照房間座標的點畫（每一點等 8 ms）；hold＝不放開
    const drawP=async(p,pts,o)=>{o=o||{};const S=await p.evaluate(P=>P.map(([x,y])=>GL.toScreen(x,y)),pts);
      await p.mouse.move(S[0].x,S[0].y);await p.mouse.down();for(const s of S.slice(1)){await p.mouse.move(s.x,s.y);await p.waitForTimeout(8);}
      if(o.hold)return;await p.mouse.up();await poll(p,()=>!GL.drawing);};
    // 0.12.0（c6f6f28，基準）用同一支算法算出來的舊房間指紋（tools 外的 isle10-design/oldfp.js；改一個數字就會變——c 小節現場驗）
    const OLD012={n:18,keys:'r1,r2,r3,r4,r5,r6,dr1,dr2,dr3,dr4,dr5,dr6,mi1,mi2,mi3,mi4,mi5,mi6',rooms:'4fc52586',sets:'3e410e28',step600:'c908fc79',drift:'f14f6d7a'};   // 0.19.0：漂漂島重擺 → rooms／step600 只算圈圈島＋鏡子島（舊程式的 18 間指紋先對過 0.12.0 的 2242b545／84c0db14，再拆出這兩個值）；漂漂島釘 0.19.0
    const fnvS=`s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16);}`;
    const OLDFP=`(C,fnv)=>{const old=C.ROOMS.filter(x=>/^(r|dr|mi)\\d$/.test(x.key));return {n:old.length,keys:old.map(x=>x.key).join(),rooms:fnv(JSON.stringify(old.filter(x=>!/^dr/.test(x.key)))),sets:fnv(JSON.stringify({loop:C.SETS.loop,drift:C.SETS.drift,mirror:C.SETS.mirror})),drift:fnv(JSON.stringify(old.filter(x=>/^dr/.test(x.key))))};}`;
    const step600=(C,fnv)=>fnv(C.ROOMS.filter(x=>/^(r|mi)\d$/.test(x.key)).map(x=>{const s=C.newState(x);for(let i=0;i<600;i++)C.step(s,x);return JSON.stringify(s);}).join('|'));
    const vmSrc=src=>{const vm=require('vm'),cx={};vm.createContext(cx);vm.runInContext(src,cx);return cx.GLCORE;};
    const CORE_SRC=fs.readFileSync(path.join(__dirname,'..','loop-core.js.part'),'utf8');
    // b 的掃描（頁面、node、弄壞的核心都跑同一份；0.13.0 實測 11528 圈：被拉住 ~1590、有抓到也有拉住 ~740、太小 ~1900、斷 ~800、圈到剪剪蟲 ~110——門檻放在一半左右，確定「量得到」）。參考答案自己寫：點在圈內＝偶奇法（不用 GLCORE.inside）；手牽手規則照字面重寫
    //   圈的點四捨五入到 1e-9（頁面跟 node 的 Math.cos 可能差最後一位）
    const SWEEP=`C=>{
      const fnv=${fnvS},r9=v=>Math.round(v*1e9)/1e9,srt=a=>a.slice().sort((x,y)=>x-y),J=JSON.stringify;
      const pip=(P,x,y)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;};
      const shoe=P=>{let s=0;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];s+=a[0]*b[1]-b[0]*a[1];}return Math.abs(s)/2;};
      const circ=(x,y,R)=>{const P=[];for(let i=0;i<=36;i++){const a=i/36*Math.PI*2*0.97;P.push([r9(x+Math.cos(a)*R),r9(y+Math.sin(a)*R)]);}return P;};
      // 長圈：每個方向取最外面那隻再往外推 m（凸包加圓盤的外框），畫 70/72 圈
      const blob=(Q,m)=>{const P=[];for(let i=0;i<70;i++){const t=i/72*Math.PI*2,ux=Math.cos(t),uy=Math.sin(t);let b=Q[0],bv=-1e9;for(const q of Q){const v=q[0]*ux+q[1]*uy;if(v>bv){bv=v;b=q;}}P.push([r9(b[0]+ux*m),r9(b[1]+uy*m)]);}return P;};
      const subsets=n=>{const o=[];for(let i=0;i<n;i++){o.push([i]);for(let j=i+1;j<n;j++){o.push([i,j]);for(let k=j+1;k<n;k++)o.push([i,j,k]);}}return o;};
      const viol=[],cnt={n:0,held:0,mixed:0,caught:0,empty:0,small:0,broken:0,cutIn:0,seqSplit:0};let H='';
      const bad=(k,i,what,info)=>{if(viol.length<6)viol.push(k+'#'+i+' '+what+' '+J(info));cnt.bad=(cnt.bad||0)+1;};
      for(const key of C.SETS.buddy){const def=C.ROOMS.find(r=>r.key===key),links=def.links,grp=id=>links.find(G=>G.includes(id));
        const shapes=[];for(let y=30;y<=450;y+=30)for(let x=30;x<=330;x+=30)for(const R of [5,28,48,72,100])shapes.push(circ(x,y,R));
        const at0=C.newState(def).g.map(a=>[a.x,a.y]);for(const S of subsets(def.n))for(const m of [16,26])shapes.push(blob(S.map(i=>at0[i]),m));
        const seq=C.newState(def);
        const one=(st,P,i,tag)=>{const L=C.newLine(def);for(const [x,y] of P){C.extend(L,def,x,y);if(L.broken)break;}if(!L.broken)C.cutterHits(L,st);
          const snap=J({g:st.g,cut:st.cut,left:st.left,links:st.links}),ev=C.evaluate(L,st);if(J({g:st.g,cut:st.cut,left:st.left,links:st.links})!==snap)bad(key,i,tag+' evaluate changed the state',{});
          const caught=ev.caught||[],held=ev.held||[];cnt.n++;H+=(ev.why||'-')+':'+caught.join('.')+'/'+held.join('.')+';';
          if(L.broken){cnt.broken++;if(ev.ok||ev.why!==L.broken.why||caught.length||held.length)bad(key,i,tag+' broken',ev);return ev;}
          const A=shoe(L.pts);
          if(ev.why==='small'){cnt.small++;if(caught.length||held.length||!(L.pts.length<3||L.len<C.MIN_LEN||A<C.MIN_AREA*1.0001))bad(key,i,tag+' small',{ev,len:L.len,A});return ev;}
          if(L.pts.length<3||L.len<C.MIN_LEN){bad(key,i,tag+' should be small',{ev,len:L.len});return ev;}
          if(st.cut&&pip(L.pts,st.cut.x,st.cut.y)){cnt.cutIn++;if(ev.ok||ev.why!=='cutIn'||caught.length||held.length)bad(key,i,tag+' cutIn',ev);return ev;}
          if(!ev.ok){bad(key,i,tag+' not ok',ev);return ev;}
          // 參考答案
          const raw=st.g.filter(a=>a.alive&&pip(L.pts,a.x,a.y)).map(a=>a.id),R=new Set(raw),hr=[];
          for(const G of links){const live=G.filter(id=>st.g[id].alive),inn=live.filter(id=>R.has(id));if(inn.length&&inn.length<live.length)hr.push(...inn);}
          const cr=raw.filter(id=>!hr.includes(id)),why=cr.length?null:hr.length?'held':'empty';
          if(J(srt(caught))!==J(srt(cr))||J(srt(held))!==J(srt(hr))||ev.why!==why)bad(key,i,tag+' differs from the reference',{ev,want:{caught:cr,held:hr,why}});
          // 不變量（不看參考答案）
          if(caught.some(id=>held.includes(id)))bad(key,i,tag+' caught and held overlap',ev);
          for(const G of links){const live=G.filter(id=>st.g[id].alive),n=live.filter(id=>caught.includes(id)).length;if(n&&n<live.length)bad(key,i,tag+' a group split by a catch',{G,ev});}
          for(const id of held){const G=grp(id);if(!G)bad(key,i,tag+' held without a buddy',{id,ev});else if(G.filter(j=>st.g[j].alive).every(j=>caught.includes(j)))bad(key,i,tag+' held although the group is caught',{id,ev});}
          if(why==='held')cnt.held++;else if(why==='empty')cnt.empty++;else{cnt.caught++;if(hr.length)cnt.mixed++;}
          return ev;};
        shapes.forEach((P,i)=>{one(C.newState(def),P,i,'fresh');
          // 同一間接著圈：抓到就拿走（一組永遠整組活著或整組被抓走）
          const ev=one(seq,P,i,'seq');if(ev.ok&&ev.caught.length){const left=seq.left;C.capture(seq,ev.caught);if(seq.left!==left-ev.caught.length)bad(key,i,'capture count',{left,now:seq.left});}
          for(const G of links){const n=G.filter(id=>seq.g[id].alive).length;if(n&&n<G.length){cnt.seqSplit++;bad(key,i,'a group half alive after a catch',{G});}}});
        if(seq.left!==seq.g.filter(a=>a.alive).length)bad(key,-1,'left count',{left:seq.left});}
      return {viol,cnt,hash:fnv(H)};}`;

    // a. 核心
    await safe('32a buddy core',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':OPEN10()}});
      const r=await p.evaluate(([F,OF])=>{const C=GLCORE,fnv=eval(F),D=k=>C.ROOMS.find(x=>x.key===k),o={},J=JSON.stringify;
        const circ=(x,y,R)=>{const P=[];for(let i=0;i<=36;i++){const a=i/36*Math.PI*2*0.97;P.push([x+Math.cos(a)*R,y+Math.sin(a)*R]);}return P;};
        const draw=(def,P,st)=>{const L=C.newLine(def);for(const [x,y] of P){C.extend(L,def,x,y);if(L.broken)break;}if(st&&!L.broken)C.cutterHits(L,st);return L;};
        o.fp=eval(OF)(C,fnv);
        const old=C.ROOMS.filter(x=>/^(r|dr|mi)\d$/.test(x.key));
        o.oldLine=[...new Set(old.filter(x=>!x.mirror).map(x=>Object.keys(C.newLine(x)).join()))].join(' / ');
        o.oldState=[...new Set(old.map(x=>Object.keys(C.newState(x)).join()))].join(' / ');
        o.oldEval=[...new Set(old.map(x=>{const st=C.newState(x);return Object.keys(C.evaluate(draw(x,circ(180,240,90)),st)).join();}))].join(' / ');
        // 六間的資料
        o.rooms=C.SETS.buddy.map(k=>{const d=D(k),ids=d.links.flat(),errs=[];
          if(d.at.length!==d.n)errs.push('n');if(!d.still)errs.push('still');
          if(ids.some(i=>!Number.isInteger(i)||i<0||i>=d.n))errs.push('id range');if(new Set(ids).size!==ids.length)errs.push('id in two groups');if(d.links.some(G=>G.length<2))errs.push('group of one');
          if(d.stars[1]!==d.stars[0]+2)errs.push('stars');
          if(!d.hintG||d.hintG.some(i=>i<0||i>=d.n))errs.push('hintG range');else if(d.links.some(G=>{const k2=G.filter(i=>d.hintG.includes(i)).length;return k2&&k2<G.length;}))errs.push('hintG splits a group');
          if(d.at.some(([x,y])=>x<C.M+C.GR||x>C.W0-C.M-C.GR||y<C.M+C.GR||y>C.H0-C.M-C.GR))errs.push('out of field');
          if(d.at.some(([x,y])=>d.spikes.some(s=>Math.hypot(s.x-x,s.y-y)<s.r+C.GR+4)))errs.push('on a spike');
          if(d.cutter&&d.at.some(([x,y])=>Math.hypot(d.cutter.path[0][0]-x,d.cutter.path[0][1]-y)<C.CUT_R+C.GR+4))errs.push('on the snipper');
          for(let i=0;i<d.n;i++)for(let j=i+1;j<d.n;j++)if(Math.hypot(d.at[i][0]-d.at[j][0],d.at[i][1]-d.at[j][1])<2*C.GR+4)errs.push('overlap '+i+'/'+j);
          return k+':'+(errs.join('+')||'ok');}).join(' ');
        // 先後順序：刺、太小、剪剪蟲 都比「被拉住」先
        const b3=D('bu3');o.spike=C.evaluate(draw(b3,circ(85,160,52)),C.newState(b3));   // 圈住左邊那隻（一對的一隻）＋碰到中間的刺 (150,160)
        const b1=D('bu1');o.small=C.evaluate(draw(b1,circ(96,140,5)),C.newState(b1));      // 一對的一隻、圈太小
        const b4=D('bu4'),s4=C.newState(b4);o.cutIn=C.evaluate(draw(b4,circ(140,222,70),s4),s4);   // 左邊那隻（一對的一隻）＋剪剪蟲 (180,224)
        // 一組裡有死掉的（正常玩不會發生）：bu5 的三隻一串 [0,1,2] 先硬拿掉 0 → 圈住 1、2 就抓得到
        const blob=(Q,m)=>{const P=[];for(let i=0;i<70;i++){const t=i/72*Math.PI*2,ux=Math.cos(t),uy=Math.sin(t);let b=Q[0],bv=-1e9;for(const q of Q){const v=q[0]*ux+q[1]*uy;if(v>bv){bv=v;b=q;}}P.push([b[0]+ux*m,b[1]+uy*m]);}return P;};
        const b5=D('bu5'),s5=C.newState(b5);C.capture(s5,[0]);o.dead=C.evaluate(draw(b5,blob([[80,262],[190,262]],20)),s5);   // 長圈只包住 1、2
        const s5b=C.newState(b5);o.alive=C.evaluate(draw(b5,blob([[80,262],[190,262]],20)),s5b);
        // evaluate 不改狀態（被拉住的那一圈）
        const s1=C.newState(b1),before=J({g:s1.g,left:s1.left,links:s1.links}),lk=s1.links,ev1=C.evaluate(draw(b1,circ(96,140,30)),s1);
        o.pure={same:J({g:s1.g,left:s1.left,links:s1.links})===before,sameRef:s1.links===lk&&lk===b1.links,ev:ev1};
        return o;},[fnvS,OLDFP]);
      const NC=vmSrc(CORE_SRC),s6=step600(NC,eval(fnvS));
      ok(J1(r.fp)===J1({n:OLD012.n,keys:OLD012.keys,rooms:OLD012.rooms,sets:OLD012.sets,drift:OLD012.drift})&&s6===OLD012.step600&&r.oldLine==='pts,len,ink,full,broken'&&r.oldState==='t,g,cut,rnd,left'&&r.oldEval==='ok,why,caught'&&p._errs.length===0,
        'old loop-type rooms (loop, drift, mirror: 18) are untouched (loop, mirror since 0.12.0; drift since 0.19.0): data and sets hash the same, 600 steps give the same state (node); line/state objects have no new field; evaluate has no held field',J1({fp:r.fp,step600:s6,want:OLD012,line:r.oldLine,state:r.oldState,ev:r.oldEval}));
      ok(r.rooms==='bu1:ok bu2:ok bu3:ok bu4:ok bu5:ok bu6:ok','buddy room data is sane: ids in range, groups of ≥2, nobody in two groups, stars [N,N+2], the demo loop never splits a group, gummies inside the field, not on a spike or the snipper, not overlapping',r.rooms);
      ok(J1(r.spike)==='{"ok":false,"why":"spike","caught":[]}'&&J1(r.small)==='{"ok":false,"why":"small","caught":[]}'&&J1(r.cutIn)==='{"ok":false,"why":"cutIn","caught":[]}'
        &&J1(r.dead)==='{"ok":true,"why":null,"caught":[1,2],"held":[]}'&&J1(r.alive)==='{"ok":true,"why":"held","caught":[],"held":[1,2]}'&&r.pure.same&&r.pure.sameRef&&J1(r.pure.ev)==='{"ok":true,"why":"held","caught":[],"held":[0]}',
        'core order: touching a spike, too small, and the snipper inside all come before "held" (no held field); a group with a dead member only counts the living; evaluate never changes the state',J1(r));
      // 示範圈：每一間（第一次進的那一間就會示範，不一定是第 1 間）
      const hint=[];
      for(let i=0;i<6;i++){await enterB(p,i);hint.push(await p.evaluate(()=>{const C=GLCORE,d=GL.def,st=GL.state,P=GL.hullPath(d.hintG,26,5),L=C.newLine(d);for(const [x,y] of P){C.extend(L,d,x,y);if(L.broken)break;}
        if(!L.broken)C.cutterHits(L,st);const ev=C.evaluate(L,st);return {key:d.key,want:d.hintG.slice().sort((a,b)=>a-b).join(),got:ev.ok?ev.caught.slice().sort((a,b)=>a-b).join():ev.why,held:(ev.held||[]).length,broken:!!L.broken,full:L.full,len:Math.round(L.len),ink:d.ink};}));}
      ok(hint.every(h=>h.got===h.want&&!h.held&&!h.broken&&!h.full)&&p._errs.length===0,'the demo loop of every buddy room (the stretched loop the hand draws) catches exactly its demo group when drawn in the core: no spike, no snipper, enough ink, nobody held',J1(hint));});

    // b. 掃一遍；c. 量的工具本身
    await safe('32b sweep',async()=>{const p=await open(b,{width:390,height:844},'');
      const pg=await p.evaluate(S=>eval(S)(GLCORE),SWEEP),nd=eval(SWEEP)(vmSrc(CORE_SRC));
      ok(pg.viol.length===0&&nd.viol.length===0&&!pg.cnt.bad&&pg.hash===nd.hash&&pg.cnt.n===nd.cnt.n&&pg.cnt.n>=11000&&pg.cnt.held>=800&&pg.cnt.mixed>=350&&pg.cnt.caught>=700&&pg.cnt.small>=1000&&pg.cnt.broken>=400&&pg.cnt.cutIn>=50&&p._errs.length===0,
        'sweep of the buddy rule (6 rooms × 825 circles (5 radii, one too small) + a stretched loop round every 1–3 gummies, fresh and one after another): the core equals an independent reference every time; caught and held never overlap; a catch never splits a group; held gummies always have a buddy; groups are always all alive or all caught; page and node give the same hash',J1({page:pg,node:{hash:nd.hash,viol:nd.viol}}));
      // c. 故意弄壞（只在這裡的 vm 裡，不動檔案）
      const rep=(a,c)=>{if(CORE_SRC.split(a).length!==2)throw new Error('mutation anchor not unique: '+a.slice(0,40));return CORE_SRC.replace(a,c);};
      const MUT={ignoreLinks:rep("if(!st.links)return {ok:true,why:caught.length?null:'empty',caught};","return {ok:true,why:caught.length?null:'empty',caught};"),
        holdWhole:rep("&&!live.every(id=>inS.has(id))",""),
        keepHeldInCaught:rep("caught=caught.filter(id=>inS.has(id));",""),
        wrongWhy:rep("held.length?'held':'empty'","'empty'")};
      const mrows={};for(const [k,src] of Object.entries(MUT)){const m=eval(SWEEP)(vmSrc(src));mrows[k]={bad:m.cnt.bad||0,first:m.viol[0]};}
      const fnv=eval(fnvS),fp=src=>{const C=vmSrc(src);return {...eval(OLDFP)(C,fnv),step600:step600(C,fnv)};};
      const ink=fp(rep("{key:'r1',n:6,ink:700,","{key:'r1',n:6,ink:701,")),per=fp(rep("w1:0.29,w2:0.21,period:9}","w1:0.29,w2:0.21,period:9.5}"));
      ok(Object.values(mrows).every(m=>m.bad>0)&&ink.rooms!==OLD012.rooms&&ink.step600===OLD012.step600&&per.rooms!==OLD012.rooms&&per.step600!==OLD012.step600&&ink.sets===OLD012.sets,
        'the measuring tools are checked too: four deliberately broken cores (ignore links / hold whole groups / held still counted as caught / wrong message kind) are each caught by the sweep; one changed number in an old room changes its fingerprint (ink → data only; herd period → data and the 600-step state)',J1({mrows,ink,per}));});

    // d. 壞掉的 jfgame.buddy
    await safe('32d broken buddy saves',async()=>{const LOOP0=LPS([3,0,0,0,0,0]),DRIFT0=LPS([3,3,0,0,0,0]),MIR0=LPS([3,3,3,0,0,0]),res=[];
      const half=JSON.stringify({v:1,plays:'x',sec:-1,rooms:[{best:3,wins:1,tries:1},{best:'3'},null,[],{},{loops:'NaN'}],input:[]});
      for(const [bad,best,unl] of [['{bad json','000000',0],['{"v":1,"rooms":[1]}','000000',0],['{"v":2,"plays":1,"rooms":[],"input":{}}','000000',0],['[1,2,3]','000000',0],['null','000000',0],['""','000000',0],
          [JSON.stringify({v:1,plays:1,sec:0,rooms:[0,0,0,0,0,0,0,0].map(()=>({best:3,wins:1})),input:{}}),'000000',0],[half,'300000',1]]){
        const p=await open(b,{width:390,height:844},'',{seed:{'jfgame.loop':LOOP0,'jfgame.drift':DRIFT0,'jfgame.mirror':MIR0,'jfgame.buddy':bad,'jfgame.hub':JSON.stringify({v:1,at:'fling',opened:1,pick:[],hops:0,cleared:{},mapN:10})}});
        await p.click('#bPlay');await toMapReady(p);await frames(p,10);
        const r0=await p.evaluate(()=>({m:GL.stats('buddy'),lk:JI.locked('buddy'),q:JI.celeQ.length,cele:!!JI.cele,stars:JI.stars('buddy')}));
        if(!r0.lk){await enterB(p,0);await p.click('#bMap');await toMapReady(p);}
        const r1=await p.evaluate(()=>({loop:localStorage.getItem('jfgame.loop'),drift:localStorage.getItem('jfgame.drift'),mirror:localStorage.getItem('jfgame.mirror')}));
        const M=r0.m,okRec=!!M&&M.v===1&&Array.isArray(M.rooms)&&M.rooms.length===6&&M.rooms.every(R=>R&&Object.values(R).every(v=>typeof v==='number'&&isFinite(v)))&&typeof M.plays==='number'&&isFinite(M.plays);
        res.push({bad:bad.slice(0,40),best:M&&M.rooms?M.rooms.map(R=>R.best).join(''):'',okRec,lk:r0.lk,q:r0.q,cele:r0.cele,stars:r0.stars,same:r1.loop===LOOP0&&r1.drift===DRIFT0&&r1.mirror===MIR0,errs:p._errs.length,
          ok:okRec&&M.rooms.map(R=>R.best).join('')===best&&r0.lk===!unl&&r0.q===0&&!r0.cele&&r1.loop===LOOP0&&r1.drift===DRIFT0&&r1.mirror===MIR0&&p._errs.length===0});
        await p.context().close();}
      ok(res.every(x=>x.ok),'broken or junk jfgame.buddy: no crash; bad records become a fresh 6-room record, good rooms are kept, junk numbers become 0; loop/drift/mirror saves stay byte for byte the same; a record with a won room opens Buddy Island quietly (★3 < 80)',J1(res));});

    // e. 開發用入口的參數
    await safe('32e dev params',async()=>{const res=[];
      for(const [q,want] of [['?dev=1&isle=buddy&room=99',['buddy',5]],['?dev=1&isle=buddy&room=-5',['buddy',0]],['?dev=1&isle=buddy&room=abc',['buddy',0]],['?dev=1&isle=buddy',['buddy',0]],
          ['?dev=1&isle=Buddy&room=2',[null,null]],['?dev=1&isle=BUDDY&room=2',[null,null]],['?dev=1&isle=mirror&room=2',['mirror',1]],['?dev=1&isle=buddy&room=4&lang=zh-Hant',['buddy',3,'第 4/6 間']]]){
        const p=await open(b,{width:390,height:844},q);
        const r=want[0]?await poll(p,w=>JI.cur===w&&GL.flow==='play'&&{cur:JI.cur,room:GL.room,key:GL.key,hud:document.getElementById('hRoom').textContent},want[0],6000):(await p.waitForTimeout(400),await p.evaluate(()=>({cur:JI.cur,room:null,flow:JI.flow})));
        const lk=await p.evaluate(()=>JI.locked('buddy'));
        res.push({q,r,lk,ok:!!(r&&r.cur===want[0]&&r.room===want[1]&&(want[0]||r.flow==='title')&&(!want[2]||r.hud===want[2])&&lk),errs:p._errs});await p.context().close();}
      ok(res.every(x=>x.ok&&x.errs.length===0),'buddy dev entry parameters: room clamped to 1~6, a wrongly capitalised island is ignored, the mirror entry still works, works together with lang; Buddy Island stays locked',J1(res));});

    // f. 怪輸入（412×915）
    await safe('32f odd input',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':OPEN10()}});await p.click('#bPlay');await toMapReady(p);
      await enterB(p,0);await poll(p,()=>GL.banner===0,null,8000);
      // 1. 第 1 間（最多 2 圈）連兩圈都只圈到左上那一對的一隻 → 兩圈都被拉住 → 用完 → 按「重新開始」
      await drawP(p,circ(96,140,30));const h1=await p.evaluate(()=>({last:GL.lastLoop,loops:GL.loops,hs:document.getElementById('hStatus').textContent}));
      await drawP(p,circ(96,140,30));const h2=await p.evaluate(()=>({last:GL.lastLoop,loops:GL.loops,out:GL.out}));await retry(p);
      const reset=await poll(p,()=>GL.loops===0&&!GL.out&&GL.state.left===7&&GL.flow==='play'&&{left:GL.state.left,st:GL.stats('buddy').rooms[0]},null,8000);
      // 2. 點一下（動 2 px）＝太小、不算一圈
      const s=await p.evaluate(()=>GL.toScreen(300,60));await p.mouse.move(s.x,s.y);await p.mouse.down();await p.mouse.move(s.x+2,s.y+1);await p.mouse.up();await poll(p,()=>!GL.drawing);
      const tap=await p.evaluate(()=>({last:GL.lastLoop,loops:GL.loops}));
      // 3. 預覽正在拆開一組（糖繩拉直）的時候按 Esc → 這一筆取消、糖繩鬆回去、不算一圈；之後放開滑鼠也沒事
      await drawP(p,circ(96,140,30),{hold:true});const pv=await poll(p,()=>GL.preview&&GL.preview.why==='held'&&GL.buddy.taut===1&&{why:GL.preview.why,held:GL.preview.held,taut:GL.buddy.taut},null,3000);
      await p.keyboard.press('Escape');await frames(p,4);const esc=await p.evaluate(()=>({drawing:GL.drawing,taut:GL.buddy.taut,ropes:GL.buddy.ropes,loops:GL.loops,last:GL.lastLoop,preview:GL.preview}));
      await p.mouse.up();await frames(p,4);const esc2=await p.evaluate(()=>({drawing:GL.drawing,loops:GL.loops,last:GL.lastLoop,left:GL.state.left}));
      // 4. 只圈到糖繩：第 2 間上面那一對 (78,130)～(282,130) 的糖繩在 u＝0.25 的地方（往下垂 22 → y≈138）；兩隻都不在圈裡
      await enterB(p,1);await poll(p,()=>GL.banner===0,null,8000);await drawP(p,circ(129,138,16));const rope=await p.evaluate(()=>({last:GL.lastLoop,loops:GL.loops,left:GL.state.left}));
      ok(h1.last.why==='held'&&h1.last.held===1&&h1.loops===1&&/Last loop!/.test(h1.hs)&&h2.last.why==='held'&&h2.loops===2&&h2.out&&!!reset&&reset.st.empty===2&&reset.st.loops===2
        &&tap.last.why==='small'&&!tap.last.counted&&tap.loops===0&&!!pv&&J1(pv.held)==='[0]'&&!esc.drawing&&esc.taut===0&&esc.ropes===2&&esc.loops===0&&esc.preview===null&&J1(esc.last)===J1(tap.last)&&!esc2.drawing&&esc2.loops===0&&J1(esc2.last)===J1(tap.last)&&esc2.left===7
        &&rope.last.why==='empty'&&rope.last.caught===0&&rope.last.held===0&&rope.last.counted&&rope.left===6&&p._errs.length===0,
        'odd input on Buddy Island: two held loops in a row use up room 1, "Try again" starts it over (saved as 2 missed); a tap is too small and not counted; Esc while the preview splits a pair cancels the stroke and the rope slackens again; a loop round only the rope catches nothing',J1({h1,h2,reset,tap,pv,esc,esc2,rope}));});

    // f（續）極端螢幕 × 兩種語言：「好朋友要一起抓！」在場地裡、在畫面裡；計數、房間名、提示放得下
    for(const [nm,w,h] of [['fold',280,653],['se1',320,568],['short-wide',740,360],['fhd',1920,1080]])for(const lang of ['en','zh-Hant'])
      await safe(`32f ${nm} ${lang}`,async()=>{const p=await open(b,{width:w,height:h},'?lang='+lang,{seed:{'jfgame.hub':OPEN10()}});await p.click('#bPlay');await toMapReady(p);
        const want=lang==='en'?'Buddies go together!':'好朋友要一起抓！';
        // 量剛冒出來的那串字：字型跟畫的時候一樣（900、20×SC px）；房間單位、畫面座標都要在裡面
        const txt=()=>poll(p,want=>{const T0=GL.texts.find(t=>t.s===want);if(!T0)return null;const L=GL.layout,c=document.createElement('canvas').getContext('2d');c.font=`900 ${Math.round(20*L.SC)}px ui-rounded,system-ui,sans-serif`;
          const hw=c.measureText(T0.s).width/L.SC/2,a=GL.toScreen(T0.x-hw,T0.y),z=GL.toScreen(T0.x+hw,T0.y);
          return {x:+T0.x.toFixed(1),y:+T0.y.toFixed(1),hw:+hw.toFixed(1),inField:T0.x-hw>=-0.5&&T0.x+hw<=GLCORE.W0+0.5&&T0.y-14>=0,inView:a.x>=-0.5&&z.x<=innerWidth+0.5&&a.y-12*L.SC>=0};},want,4000);
        const names=[];let row={};
        for(let i=0;i<6;i++){await enterB(p,i);const f=await poll(p,()=>GL.fit.name>0&&GL.fit,null,6000);names.push(f&&f.name<=f.field+0.5);
          if(i===0){const hn=await poll(p,()=>GL.hint&&GL.fit.hint>0&&GL.fit,null,6000);await poll(p,()=>GL.banner===0,null,8000);
            const H=await p.evaluate(()=>{const e=document.getElementById('hStatus'),btn=[...document.querySelectorAll('#hud button')].filter(x=>x.offsetParent).map(x=>x.getBoundingClientRect());
              return {t:e.textContent,clip:e.scrollWidth>e.clientWidth+1,fits:btn.every(r=>r.right<=innerWidth&&r.left>=0)};});
            await drawP(p,circ(96,140,30));const left=await txt();
            if(nm==='fold'||nm==='short-wide')await p.screenshot({path:`${OUT}/buddy-held-${nm}-${lang}.png`});
            row={hint:hn&&hn.hint<=hn.hintMax+0.5,H,left};}
          if(i===1){await poll(p,()=>GL.banner===0,null,8000);await drawP(p,circ(282,130,30));row.right=await txt();}}
        const cnt=lang==='en'?'2 loops left · 🍬 0/7':'還能圈 2 次 · 🍬 0/7';
        ok(names.every(Boolean)&&row.hint&&row.H.t===cnt&&row.H.fits&&(w<320||!row.H.clip)&&!!row.left&&row.left.inField&&row.left.inView&&!!row.right&&row.right.inField&&row.right.inView&&p._errs.length===0,
          `buddy island on ${nm} ${w}x${h} ${lang}: "${want}" stays inside the field and the screen (held at the far left and the far right); counter, 6 room names and the room 1 hint fit`,J1({names,...row}));});

    // g. 「新的島！」（0.12.x 的玩家第一次看到 10 座島）；慶祝到一半轉螢幕
    await safe('32g new island text',async()=>{
      for(const [nm,w,hh] of [['pixel',412,915],['land',915,412]]){const q=await open(b,{width:w,height:hh},'',{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':HUB9()}});await q.click('#bPlay');await toMapReady(q);
        const M=await poll(q,()=>{const c=JI.cele,d=JI.celeDraw,fx=document.getElementById('fx');if(!c||!d||JI.hop||c.t<0.5||c.t>1.9)return null;
          if(JI.cam.drag||JI.cam.y!==(window.__cy??-1)){window.__cy=JI.cam.y;return null;}
          const J=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom};},ov=(a,b)=>a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b;
          const box={l:d.left-8,r:d.right+8,t:d.top,b:d.top+d.fs*1.2};
          const pills=[...document.querySelectorAll('.isl-btn .pill')].filter(e=>ov(J(e),box)).map(e=>e.parentElement.dataset.isl);
          const L=JI.layout,P=L.pos[JI.at],S=JI.geo.SPOT[JI.at],r=Math.max(12,Math.min(30,L.IR*0.26)),hx=P.x+L.IR*S[0],hy=P.y+L.IR*S[1],hero=ov({l:hx-r,r:hx+r,t:hy-r*2.2,b:hy+r},box);
          const card=document.getElementById('card'),cT=card.classList.contains('hide')||L.wide?innerHeight:J(card).t,top=J(document.getElementById('bRoad')).b;
          return {id:c.id,kind:c.kind,txt:d.txt,fx:J(fx),op:+fx.style.opacity,pills,hero,inV:box.l>=0&&box.r<=innerWidth&&box.t>=top&&box.b<=cT,q:JI.celeQ.map(x=>x.id+':'+x.kind).join()};},null,9000);
        let v={want:0,seen:0};if(M){const F=M.fx,buf=await q.screenshot({clip:{x:F.l,y:F.t,width:F.r-F.l,height:F.b-F.t}});
          v=await q.evaluate(async b64=>{const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();const fx=document.getElementById('fx'),W=fx.width,H=fx.height;
            if(img.width!==W||img.height!==H)return {want:0,seen:0,size:[img.width,img.height,W,H]};
            const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.drawImage(img,0,0);const s=g.getImageData(0,0,W,H).data,f=fx.getContext('2d').getImageData(0,0,W,H).data;
            const Y=(d,i)=>d[i]>225&&d[i+1]>195&&d[i+2]<150;let want=0,seen=0;for(let i=0;i<f.length;i+=4)if(f[i+3]===255&&Y(f,i)){want++;if(Y(s,i))seen++;}return {want,seen};},buf.toString('base64'));}
        await q.screenshot({path:`${OUT}/buddy-cele-open-${nm}.png`});
        const ratio=v.want>=200?+(v.seen/v.want).toFixed(3):0;
        ok(!!M&&M.id==='buddy'&&M.kind==='open'&&M.txt==='New island!'&&M.q==='buddy:open'&&M.op===1&&ratio>=0.95&&M.pills.length===0&&!M.hero&&M.inV&&q._errs.length===0,
          `a 0.12.x player (map of 9 islands seen, ★90) gets exactly one "New island!", for Buddy Island ${nm}: ≥95% of the text visible in a screenshot, no pill or hero under it, on screen`,J1({...M,fx:undefined,...v,ratio}));
        await q.context().close();}
      const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':HUB9()}});
      await p.click('#bPlay');await toMapReady(p);
      const on=await poll(p,()=>JI.cele&&JI.cele.id==='buddy'&&JI.cele.kind==='open'&&JI.cele.t>0.6&&!document.getElementById('fx').classList.contains('hide')&&JI.celeQ.length,null,8000);
      await p.setViewportSize({width:915,height:412});
      const after=await poll(p,()=>{const c=JI.cele,fx=document.getElementById('fx');if(!JI.layout.wide||!c||fx.classList.contains('hide'))return null;const r=fx.getBoundingClientRect();
        return r.left>=-0.5&&r.top>=-0.5&&r.right<=innerWidth+0.5&&r.bottom<=innerHeight+0.5&&{id:c.id,t:+c.t.toFixed(2)};},null,4000);
      const gone=await poll(p,()=>!JI.cele&&document.getElementById('fx').classList.contains('hide'),null,10000);
      const back=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('fling'),[IVs],4000);const m=await p.evaluate(MAPCHK);const h=await p.evaluate(()=>JSON.parse(localStorage.getItem('jfgame.hub')));
      await p.screenshot({path:`${OUT}/buddy-cele-rotated.png`});
      ok(on===1&&!!after&&after.id==='buddy'&&!!gone&&!!back&&m.ok&&m.wide&&h.mapN===10&&h.unlocked.buddy===1&&p._errs.length===0,'rotate to landscape in the middle of "New island!" for Buddy Island: the text layer stays on screen, finishes and hides, the camera goes back to the hero, map layout OK, mapN 10',J1({on,after,gone:!!gone,back:!!back,m:{ok:m.ok,wide:m.wide,gap:m.gap},h:{mapN:h.mapN,unlocked:h.unlocked}}));});

    // h. 跳島跳到一半轉螢幕；英雄站在還鎖著的手牽手島
    await safe('32h rotate mid-hop, locked hero',async()=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':OPEN10()}});await p.click('#bPlay');await toMapReady(p);
      const t0=await p.evaluate(()=>((GLAUDIO.stats()||{counts:{}}).counts.touch||0)),f0=await p.evaluate(()=>((JFAUDIO.stats()||{counts:{}}).counts.stick||0));
      await p.evaluate(()=>JI.camTo('buddy'));await p.click('#iBuddy');await p.waitForTimeout(150);const mid=await p.evaluate(()=>JI.flow);await p.setViewportSize({width:915,height:412});
      const landed=await poll(p,()=>JI.flow==='map'&&JI.at==='buddy',null,5000);const seen=await poll(p,([s])=>new Function('id','return ('+s+')(id)')('buddy'),[IVs],3000);
      const m=await p.evaluate(MAPCHK),t1=await p.evaluate(()=>((GLAUDIO.stats()||{counts:{}}).counts.touch||0)),f1=await p.evaluate(()=>((JFAUDIO.stats()||{counts:{}}).counts.stick||0));
      ok(mid==='hop'&&!!landed&&!!seen&&m.ok&&m.wide&&t1===t0+1&&f1===f0&&p._errs.length===0,'rotate mid-hop to Buddy Island: lands there, landscape layout, camera on Buddy Island, loop-engine landing sound',J1({mid,landed:!!landed,seen:!!seen,t0,t1,f0,f1,m}));
      await p.screenshot({path:`${OUT}/rotated-buddy.png`});await p.context().close();
      const q=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':JSON.stringify({v:1,at:'buddy',opened:2,pick:['fling'],hops:1,cleared:{},mapN:10,g:1})}});await q.click('#bPlay');await toMapReady(q);await frames(q,10);
      const r=await q.evaluate(()=>({at:JI.at,lk:JI.locked('buddy'),card:document.getElementById('card').classList.contains('locked'),isl:document.getElementById('card').dataset.isl,go:document.getElementById('cGo').textContent,cele:JI.cele}));const v=await inV(q,'buddy');
      await q.evaluate(()=>{JI.enter('buddy',0);GL.go(0,'buddy');});await frames(q,5);const c1=await q.evaluate(()=>({cur:JI.cur,flow:JI.flow,buddy:localStorage.getItem('jfgame.buddy')}));
      await q.click('#cGo');await poll(q,()=>JI.flow==='map'&&JI.at==='fling',null,5000);const h2=await q.evaluate(()=>({at:JI.at,flow:JI.flow}));
      ok(r.at==='buddy'&&r.lk&&r.card&&r.isl==='buddy'&&r.go==='Go to Fling Island'&&!r.cele&&v&&c1.cur===null&&c1.flow==='map'&&c1.buddy===null&&h2.at==='fling'&&q._errs.length===0,
        'hero standing on a still-locked Buddy Island (★0 save): camera on it, locked card, entering is refused (nothing saved), the big button hops to Fling Island',J1({r,v,c1,h2}));});
  }

  // 37) 急件清單的順序、木琴猜「現在的和弦」的邊角（測試組補洞：01-team 第 25 條；主要的在 islands 第 42 節，做法、判準都一樣）
  //     a. 換歌走「停著醒來就換」那條路（pendNow）：英雄在彈彈島 → 跳到圈圈島（彈系引擎停住＝hold）→ 再跳餅乾島。
  //        island() 在 hold 的時候叫（E.theme(id,true)），新歌第一格照樣先排進急件；落地的音要排在它們後面（同 42a：停住排程計時器、清單清空才點、看 createBuffer 的順序）
  //     b. 同一首歌的另一對島：風車 → 果凍膜（3/4 拍，半小節在第 3 格＝1.5 拍）；和弦剛換時要求跳島、落地還在這個和弦裡 → 落地當場算 0 個（同 42b，最多 3 頁）
  //     c（jelly 0.16.1）：閒置時先建引擎的邊角——島裡不算閒著、分頁藏起來再回來、建好之後才關音樂音效、再叫一次、手指壓在地圖上不算閒著（做法寫在 c 上面）
  {
    const CPU=()=>{try{const a=fs.readFileSync('/proc/stat','utf8').split('\n')[0].trim().split(/\s+/).slice(1,9).map(Number);return {idle:a[3]+a[4],total:a.reduce((x,y)=>x+y,0)};}catch(e){return null;}};
    const BUSY=(a,b)=>{if(!a||!b||b.total<=a.total)return false;return (b.idle-a.idle)/(b.total-a.total)<0.25;};   // 同 islands 的 PRE_BUSY
    const HUB37=at=>JSON.stringify({v:1,at,opened:1,pick:['fling'],hops:0,cleared:{},mapN:10,unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1}});
    const P37=`(()=>{const W=window,R=W.__p37={cb:[],on:false,tick:false,pin:true,inJ:false,jac:null,cur:false,st:[],pr:[],sx:[]};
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
    const J=o=>JSON.stringify(o);
    const mlen=(m,sr)=>Math.floor(sr*Math.min(1.5,0.45+300/(440*Math.pow(2,(m-69)/12))));
    const kind=(n,sr)=>{if(n===Math.floor(sr*0.25))return 'th';if(n===Math.floor(sr*0.24))return 'su';for(let m=60;m<=98;m++)if(n===mlen(m,sr))return 'm'+m;return 'song';};
    const boot=async at=>{const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB37(at)},init:P37});
      await p.evaluate(()=>JFAUDIO.busy(true));await p.click('#bPlay');await toMapReady(p);   // 開機那一批從頭就停著（之後 hub 叫的 busy(false) 也被釘住）
      const run=await poll(p,()=>{const s=JFAUDIO.stats();return s&&s.bars>=1&&s.state==='running'&&!!__p37.jac&&{theme:s.theme};},null,8000);return {p,run};};
    // a. pendNow：彈彈 → 圈圈（彈系引擎停住）→ 餅乾
    {const {p,run}=await boot('fling');await hop(p,'loop');const onLoop=await poll(p,()=>JI.flow==='map'&&JI.at==='loop'&&{held:JFAUDIO.held,state:JFAUDIO.stats().state},null,8000);
      await p.evaluate(([id,IV])=>{if(!new Function('id','return ('+IV+')(id)')(id))JI.camTo(id);},['cookie',INVIEW.toString()]);await frames(p,2);
      await p.evaluate(()=>{__p37.tick=true;});
      const idle=await poll(p,()=>{const s=JFAUDIO.stats();return s.warm.pq===0&&s.warm.uj===0&&{slices:s.warm.slices,theme:s.theme};},null,15000);
      await p.evaluate(()=>{__p37.on=true;});const c0=CPU();
      await p.click(BTN.cookie);
      const L=await poll(p,()=>__p37.sx[0]||null,null,15000);const busy=BUSY(c0,CPU());
      const sw=await poll(p,()=>{const e=JFAUDIO.stats().switchLog.slice(-1)[0];return e&&e.to==='cookie'&&e;},null,8000);   // 排程計時器落地才放開：換歌在落地之後
      const r=await p.evaluate(()=>({cb:__p37.cb.slice(),pr:__p37.pr.find(x=>x.n==='stick')||null,sr:__p37.jac?__p37.jac.sampleRate:null}));
      const q=r.pr,C=q?r.cb.slice(q.k0).map(n=>kind(n,r.sr)):[],song=C.filter(k=>k==='song').length,fs=C.findIndex(k=>k!=='song'),ls=C.lastIndexOf('song');
      const drained=!!L&&L.uj0===0,order=C.length>0&&C[0]==='song'&&(fs<0||ls<fs),full=!drained||(!!q&&song===q.u0&&C.length-song>=2);
      ok(!!run&&!!onLoop&&onLoop.held&&!!idle&&idle.slices===0&&!!q&&q.u0>=3&&!!L&&(order&&full||C.length===0&&busy)&&!!sw&&p._errs.length===0,
        '37a switching songs on a fling-type engine that was on hold (wakes and switches on its first beat): the new song\'s first-beat notes are still rendered before the landing\'s stick sounds',
        J({onLoop,idle,u0:q&&q.u0,done:C,drained,order,full,landing:L&&{dem:L.dem,uj0:L.uj0,uj:L.uj},switch:sw,busy,errs:p._errs}));
      await p.context().close();}
    // b. 風車 → 果凍膜（同一首歌、3/4 拍）
    const AT37=({to,maxWait})=>new Promise(res=>{const A=JFAUDIO,R=__p37,ac=R.jac,s=A.stats(),th=A._themes[s.theme],S=th.song,bt=60/th.bpm,BAR=s.barLen;
      const off=k=>Math.floor(k/2)*bt+(k%2?th.sw*bt:0),half=off(th.ns/2),L=s.switchLog||[],org=L.length?L[L.length-1].t:s.startShift.at;
      const idx=n=>n<S.length?n:th.loopAt+(n-th.loopAt)%(S.length-th.loopAt);
      const mk=pcs=>{const Ld=[];for(let m=60;m<=98;m++)if(pcs.includes(m%12))Ld.push(m);const i=Ld.findIndex(m=>m>=72);return Ld[i<0?0:i];};
      let n=Math.max(0,Math.floor((ac.currentTime-org)/BAR));
      const pick=()=>{for(;;n++){const tm=org+n*BAR+half;if(tm<ac.currentTime+0.02)continue;const X=S[idx(n)].ch[1],Y=S[idx(n+1)].ch[0];if(mk(X)!==mk(Y))return {n,bar:idx(n),tm,mx:mk(X),my:mk(Y)};}};
      let T=pick();const t0=performance.now();
      const f=()=>{const now=ac.currentTime;if(now>T.tm+0.1){n++;T=pick();}
        if(now>=T.tm+0.005&&now<=T.tm+0.1){const s1=A.stats(),ah=s1.ahead,sl=s1.warm.slices;JI.hopTo(to);res({...T,at:now,ah,sl,half,sr:ac.sampleRate});return;}
        if(performance.now()-t0>maxWait){res(null);return;}requestAnimationFrame(f);};
      requestAnimationFrame(f);});
    const B37=[];let BV=null;
    for(let k=0;k<3&&!BV;k++){const {p,run}=await boot('wind');
      await p.evaluate(([id,IV])=>{if(!new Function('id','return ('+IV+')(id)')(id))JI.camTo(id);},['film',INVIEW.toString()]);await frames(p,2);
      const c0=CPU(),T=run&&run.theme==='wind'?await p.evaluate(AT37,{to:'film',maxWait:20000}):null;
      const L=T?await poll(p,()=>__p37.sx[0]||null,null,15000):null;const busy=BUSY(c0,CPU());
      const q=await p.evaluate(()=>__p37.pr.find(x=>x.n==='stick')||null);
      const land=!!L&&L.c0!==null?+(L.c0+0.005-T.tm).toFixed(3):null,mar=!!L&&L.st.length===3?L.st[2]:null;
      const valid=!!T&&T.sl===0&&!!q&&q.ah>0&&!!L&&mar===mlen(T.mx,T.sr)&&land!==null&&land<T.half-0.002;
      const rec={try:k+1,T:T&&{bar:T.bar,mx:T.mx,my:T.my,late:+(T.at-T.tm).toFixed(3),ah:T.ah,sl:T.sl,half:+T.half.toFixed(3)},prep:q&&{u0:q.u0,u1:q.u1,ah:q.ah},landAfterChange:land,marimba:mar,
        dem:L&&L.dem,uj:L&&L.uj,valid,busy,pass:valid&&(L.dem===0||busy&&L.uj>0),errs:p._errs.slice()};
      B37.push(rec);if(valid)BV=rec;await p.context().close();}
    ok(!!BV&&BV.pass&&B37.every(x=>x.errs.length===0),'37b Windmill → Jelly Film (same waltz, engine running): a hop asked right after a chord change and landing in that same chord renders nothing on demand',J(B37));
    // c. 0.16.1 閒置時先建引擎的邊角（主要的在 islands 42c、42d）
    //    1. 在島裡待著不算閒著：英雄在圈圈島，地圖上只閒 1.2 秒（不到 2 秒）就進第 1 間；在島裡等到圈圈型引擎開機那一批算完、再多 3 秒（而且至少 40 幀）→ 彈系引擎還沒建。
    //       回地圖之後才重新算：建的那一刻在地圖上、離回地圖至少 1.85 秒（每一幀最多算 0.1 秒，2 秒的閒置至少要 1.9 秒牆鐘；回地圖沒有歸零的話，進島前那 1.2 秒會被算進去、早到）
    //    2. 分頁藏起來再回來（document.hidden 假的 true → false）：先建好的引擎不能被 resume（還是停著、沒排任何一格、沒放任何一個音）
    //    3. 先建好之後才關掉音樂和音效（設定面板的兩個開關），再真的點風車島：彈系引擎一個音都不放（ui、落地、音樂都沒有）；打開音樂，音樂才開始放
    //    4. 再叫一次 prebuild、對已經開始的引擎叫 prebuild：都回 false，不會多建 AudioContext
    const P37C=`(()=>{const W=window,R=W.__p37c={ctxs:[],jac:null,st:0,res:0,pre:[]};
      const K0=W.AudioContext;if(K0){W.AudioContext=class extends K0{constructor(...a){super(...a);R.ctxs.push(this);}};
        const rs=K0.prototype.resume;K0.prototype.resume=function(){if(this===R.jac)R.res++;return rs.apply(this,arguments);};}
      const os=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(){try{if(R.jac&&this.context===R.jac)R.st++;}catch(e){}return os.apply(this,arguments);};
      let A=null;Object.defineProperty(W,'JFAUDIO',{configurable:true,get(){return A;},set(v){A=v;
        if(A.prebuild){const pb=A.prebuild;A.prebuild=function(){const n0=R.ctxs.length,r=pb.apply(this,arguments);if(R.ctxs.length>n0)R.jac=R.ctxs[R.ctxs.length-1];
          R.pre.push({t:performance.now(),flow:W.JI?W.JI.flow:null,hop:W.JI?!!W.JI.hop:null,ret:r});return r;};}}});})();`;
    {const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB37('loop')},init:P37C});
      await p.click('#bPlay');await toMapReady(p);
      const t0=Date.now();while(Date.now()-t0<1200)await p.waitForTimeout(100);   // 準備步驟（不是檢查）：在地圖上閒一下、不到 2 秒
      const pre0=await p.evaluate(()=>__p37c.pre.length);
      await p.evaluate(()=>JI.enter('loop',0));const inIsle=await poll(p,()=>JI.flow==='isle'&&JI.cur==='loop',null,8000);
      const warm=await poll(p,()=>{const s=GLAUDIO.stats();return !!s&&s.warm.left===0;},null,60000);
      await frames(p,40);const t1=Date.now();while(Date.now()-t1<3000)await p.waitForTimeout(100);
      const inRoom=await p.evaluate(()=>({built:!!JFAUDIO.stats(),pre:__p37c.pre.length,flow:JI.flow}));
      const tm=await p.evaluate(()=>{JI.toMap();return performance.now();});
      const built=await poll(p,()=>{const s=JFAUDIO.stats();return __p37c.pre.length>0&&!!s&&s.warm.left===0&&{...__p37c.pre[0],n:__p37c.pre.length};},null,60000);
      const gap=built?Math.round(built.t-tm):null;
      ok(pre0===0&&!!inIsle&&!!warm&&!inRoom.built&&inRoom.pre===0&&inRoom.flow==='isle'&&!!built&&built.ret===true&&built.flow==='map'&&built.n===1&&gap>=1850&&p._errs.length===0,
        '37c time inside an island does not count as idle: the fling-type engine is not built in there (loop engine\'s boot batch done + 3 s), and after going back to the map it is built only after 2 s of map idle again',
        J({pre0,inIsle:!!inIsle,warm:!!warm,inRoom,built,gapMs:gap,errs:p._errs}));
      // 2. 分頁藏起來再回來
      const vis=await p.evaluate(async()=>{const R=__p37c,set=v=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>v});document.dispatchEvent(new Event('visibilitychange'));};
        const r0=R.res;set(true);set(false);delete document.hidden;await new Promise(r=>setTimeout(r,100));const s=JFAUDIO.stats()||{};return {res:R.res-r0,state:s.state,bars:s.bars,st:R.st,held:JFAUDIO.held};}).catch(e=>({err:String(e)}));
      // 3. 先建好之後才關音樂、音效，再跳
      const off=await p.evaluate(()=>{const g=i=>document.getElementById(i),q=()=>JI.snd.silent,a0=q();
        g('bSnd').click();g('vAll').click();g('vClose').click();return {a0,a1:q()};});
      await p.evaluate(([id,IV])=>{if(!new Function('id','return ('+IV+')(id)')(id))JI.camTo(id);},['wind',INVIEW.toString()]);await frames(p,2);
      await p.click(BTN.wind);
      const quiet=await poll(p,()=>{const s=JFAUDIO.stats();return JI.flow==='map'&&JI.at==='wind'&&s.state==='running'&&s.bars>=2&&{st:__p37c.st,ui:s.counts.ui||0,stick:s.counts.stick||0,theme:s.theme};},null,20000);
      await vol(p,'vMus',100);
      const back=await poll(p,()=>__p37c.st>0&&{st:__p37c.st,music:JFAUDIO.stats().musicOn},null,10000);
      // 4. 再叫一次
      const api=await p.evaluate(()=>{const n0=__p37c.ctxs.length,f=A=>typeof A.prebuild==='function'?A.prebuild():'none';return {jf:f(JFAUDIO),gl:f(GLAUDIO),newCtx:__p37c.ctxs.length-n0};}).catch(e=>({err:String(e)}));
      ok(vis.res===0&&vis.state==='suspended'&&vis.held===true&&vis.bars===0&&vis.st===0&&off.a0===false&&off.a1===true&&!!quiet&&quiet.st===0&&quiet.ui===0&&quiet.stick===0&&quiet.theme==='wind'
        &&!!back&&back.music===true&&api.jf===false&&api.gl===false&&api.newCtx===0&&p._errs.length===0,
        '37c the engine built ahead stays asleep when the tab is hidden and shown again; music and sound effects switched off after it was built are off when it starts (not a single note), music on → it plays; prebuild again / on a running engine does nothing',
        J({vis,off,quiet,back,api,errs:p._errs}));
      await p.context().close();}
    //    5. 手指壓在地圖上（拖地圖的開始，還沒動）也不算閒著：一進地圖就壓著，壓到圈圈型引擎開機那一批算完、再多 3 秒（至少 40 幀）→ 還沒建；
    //       放開之後才重新算：建的那一刻離放開至少 1.85 秒（理由同 1；放開的時間由頁面裡的 pointerup 記，不是測試這邊的時鐘）。
    //       放開 1.5 秒後真的點鏡子島（跳 0.75 秒）：跳島中不能建（跳島要把閒置歸零；不歸零的話 1.5＋0.75 秒會在跳到一半時建）——建的那一刻在地圖上、沒在跳。
    //       跳鏡子島是因為它借圈圈島的歌：圈圈型引擎不換歌、預先算音沒有新的一批，「現在這套引擎還在算」擋不住（跳漂漂島會換歌，那一批會先把它擋住，測不到）
    {const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB37('loop')},init:P37C+`;addEventListener('pointerup',()=>{window.__p37c.up=performance.now();},true);`});
      await p.click('#bPlay');await toMapReady(p);
      const pt=await p.evaluate(()=>{const cv=document.getElementById('cv');for(let y=0.35;y<=0.8;y+=0.05)for(let x=0.1;x<=0.9;x+=0.1){const X=innerWidth*x,Y=innerHeight*y;if(document.elementFromPoint(X,Y)===cv)return {x:X,y:Y};}return null;});
      let down=null,held=null,gap=null,built=null,upT=null;
      if(pt){await p.mouse.move(pt.x,pt.y);await p.mouse.down();
        down=await poll(p,()=>{const s=GLAUDIO.stats();return !!s&&s.warm.left===0;},null,60000);
        await frames(p,40);const t1=Date.now();while(Date.now()-t1<3000)await p.waitForTimeout(100);
        held=await p.evaluate(()=>({built:!!JFAUDIO.stats(),pre:__p37c.pre.length,flow:JI.flow,drag:JI.cam.drag}));
        await p.mouse.up();upT=await poll(p,()=>window.__p37c.up||null,null,4000);const t2=Date.now();while(Date.now()-t2<1500)await p.waitForTimeout(50);
        await p.evaluate(([id,IV])=>{if(!new Function('id','return ('+IV+')(id)')(id))JI.camTo(id);},['mirror',INVIEW.toString()]);await p.click(BTN.mirror);
        built=await poll(p,()=>{const s=JFAUDIO.stats();return __p37c.pre.length>0&&!!s&&{...__p37c.pre[0],at:JI.at};},null,60000);
        gap=built&&upT?Math.round(built.t-upT):null;}
      ok(!!pt&&!!down&&!!upT&&!!held&&!held.built&&held.pre===0&&held.flow==='map'&&!!built&&built.ret===true&&built.flow==='map'&&built.hop===false&&gap>=1850&&p._errs.length===0,
        '37c a finger held down on the map does not count as idle (loop engine\'s boot batch done + 3 s held: not built); after letting go it is built only after 2 s of idle, never in the middle of a hop',
        J({pt,down:!!down,held,upT,built,gapMs:gap,errs:p._errs}));
      await p.context().close();}
    //    6. 開著面板也不算閒著（整合時補：0.16.1 是在 0.15.1 上做的，0.16.0 的語言選單漏在「沒開面板」的條件外——選語言選到一半地圖卡一下）。
    //       語言選單、設定、星星路依序真的打開：第一個開到圈圈型引擎開機那一批算完、再多 3 秒；後兩個各開 3 秒（都至少 40 幀）→ 都沒建（而且那個面板真的還開著）。
    //       面板之間真的按「關」、馬上開下一個（不到 2 秒）；最後一個關掉之後才重新算：建的那一刻離關掉至少 1.85 秒（理由同 1；關的時間由頁面裡的 click 記）
    //    7. 音樂、音效在建引擎「之前」就關掉（同一頁，開面板之前按）：建出來的引擎也要是關著的——跳過去一個音都不放，打開音樂才放（3 只驗建好之後才關）
    {const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB37('loop')},init:P37C+`;addEventListener('click',()=>{window.__p37c.ck=performance.now();},true);`});
      await p.click('#bPlay');await toMapReady(p);const seen=[];let warm=null;await allSnd(p);
      for(const [btn,box,cl] of [['#bLang','lgm','#lgClose'],['#bSet','set','#kClose'],['#bRoad','road','#rClose'],['#bSnd','snd','#vClose']]){
        await p.click(btn);if(!warm)warm=await poll(p,()=>{const s=GLAUDIO.stats();return !!s&&s.warm.left===0;},null,60000);
        await frames(p,40);const t1=Date.now();while(Date.now()-t1<3000)await p.waitForTimeout(100);
        seen.push(await p.evaluate(b=>({box:b,open:!document.getElementById(b).classList.contains('hide'),built:!!JFAUDIO.stats(),pre:__p37c.pre.length,flow:JI.flow}),box));
        await p.click(cl);}
      const ck=await p.evaluate(()=>__p37c.ck);
      const built=await poll(p,()=>{const s=JFAUDIO.stats();return __p37c.pre.length>0&&!!s&&{...__p37c.pre[0],n:__p37c.pre.length};},null,60000),gap=built?Math.round(built.t-ck):null;
      ok(!!warm&&seen.length===4&&seen.every(x=>x.open&&!x.built&&x.pre===0&&x.flow==='map')&&!!built&&built.ret===true&&built.flow==='map'&&built.n===1&&gap>=1850&&p._errs.length===0,
        '37c an open panel (language menu, settings, star road, sound) does not count as idle: nothing is built behind it; after the last one is closed the engine is built only after 2 s of idle',
        J({warm:!!warm,seen,built,gapMs:gap,errs:p._errs}));
      await p.evaluate(([id,IV])=>{if(!new Function('id','return ('+IV+')(id)')(id))JI.camTo(id);},['wind',INVIEW.toString()]);await frames(p,2);await p.click(BTN.wind);
      const quiet=await poll(p,()=>{const s=JFAUDIO.stats();return JI.flow==='map'&&JI.at==='wind'&&s.state==='running'&&s.bars>=2&&{st:__p37c.st,ui:s.counts.ui||0,stick:s.counts.stick||0,musicOn:s.musicOn,sfxOn:s.sfxOn};},null,20000);
      await vol(p,'vMus',100);const back=await poll(p,()=>__p37c.st>0&&{st:__p37c.st},null,10000);
      ok(!!built&&!!quiet&&quiet.st===0&&quiet.ui===0&&quiet.stick===0&&quiet.musicOn===false&&quiet.sfxOn===false&&!!back&&p._errs.length===0,
        '37c music and sound effects switched off before the engine is built ahead: it is built switched off too (hop to Windmill: not a single note), music on → it plays',J({quiet,back,errs:p._errs}));
      await p.context().close();}
  }

  // 38) 原生存檔的邊角（jelly 0.17.0；主要的在 islands 第 43 節）：外掛壞掉時照樣能玩，而且絕對不蓋掉原生那一份好的
  //     a. 讀失敗（reject／直接丟例外）、卡住（永遠不回；等 4 秒，localStorage 是空的等 15 秒（0.18.2））→「開始」能按、照 localStorage 玩得下去、整次一個字都不寫進原生；
  //        外掛好了之後再打開：localStorage 一直在＝這次玩的補寫回去；localStorage 那次是空的＝原生那份好的還在、用它
  //     b. 原生那份是壞的字（不是 JSON、別的格式、鍵或值不對）→ 當作沒有，不當掉，用 localStorage 的補寫一份好的；鍵不是 jfgame.* 的、值不是字串的不收
  //     c. 寫失敗一次 → 切到背景時再試、下一次存檔也把整份寫進去；localStorage 整個被擋（App 裡）→ 照樣從原生讀回進度、玩完照樣存得住
  //     d. 外掛不完整（沒有 set）＝當作網頁版
  //     e. 切到背景（App 隨時可能被關）→ 不等 0.2 秒，當下就把還沒寫的寫出去
  {
    const J=o=>JSON.stringify(o);
    const nat=()=>({db:{},get:0,set:0,getM:'ok',setM:'ok'});
    const openN=async(N,init)=>{const ctx=await b.newContext({viewport:{width:412,height:915}});
      await ctx.exposeFunction('__ng',async k=>{N.get++;if(N.getM==='fail')throw new Error('boom');if(N.getM==='hang')return new Promise(()=>{});return Object.prototype.hasOwnProperty.call(N.db,k)?N.db[k]:null;});
      await ctx.exposeFunction('__ns',async(k,v)=>{N.set++;if(N.setM==='fail')throw new Error('boom');N.db[k]=v;});
      await ctx.exposeFunction('__nm',()=>N.getM);
      await ctx.addInitScript(init||`window.Capacitor={Plugins:{Preferences:{get:({key})=>window.__ng(key).then(value=>({value})),set:({key,value})=>window.__ns(key,value)}}};`);
      const p=await ctx.newPage();p._errs=[];p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
      await p.goto(HTML);await poll(p,()=>!!window.JI);return p;};
    const boot=async p=>{const t0=Date.now();await p.reload();await poll(p,()=>!!window.JI);const r=await p.evaluate(async()=>({ready:await Promise.race([JFSTORE.ready,new Promise(r=>setTimeout(()=>r('never'),40000))]),dis:document.getElementById('bPlay').disabled,stars:JI.stars('fling'),why:JFSTORE.debug.why}));r.ms=Date.now()-t0;return r;};
    const DB=N=>{try{return JSON.parse(N.db.jfgame);}catch(e){return null;}},best=(N,k)=>{const d=DB(N);try{return JSON.parse(d.m['jfgame.fling']).rooms[k].best;}catch(e){return null;}};
    const quietW=async(p,N)=>{const t0=Date.now();for(;;){const g=await p.evaluate(()=>JFSTORE.debug),d=DB(N);if(!g.dirty&&d&&d.rev===g.rev)return true;if(Date.now()-t0>6000)return false;await p.waitForTimeout(50);}};
    const play=async p=>{await p.click('#bPlay',{timeout:10000}).catch(()=>null);return toMapReady(p);};
    const win=async(p,i,key)=>{await p.evaluate(i=>JI.enter('fling',i),i);if(!await poll(p,()=>JI.flow==='isle'&&JF.flow==='play'))return false;const r=await flingRoom(p,key);await p.evaluate(()=>JI.toMap());await toMapReady(p);return !!r;};
    // a
    for(const m of ['fail','hang'])for(const wiped of [false,true]){const N=nat(),p=await openN(N);await play(p);const w1=await win(p,0,'r1'),q1=await quietW(p,N),v0=N.db.jfgame,s0=N.set;
      if(wiped)await p.evaluate(()=>localStorage.clear());N.getM=m;const B1=await boot(p),pl=await play(p);const w2=await win(p,wiped?0:1,wiped?'r1':'r2');await p.waitForTimeout(500);
      const kept=N.db.jfgame===v0&&N.set===s0,st=await p.evaluate(()=>({st:JFSTORE.debug.state,stars:JI.stars('fling')}));
      N.getM='ok';const B2=await boot(p);if(B2.ready==='push')await quietW(p,N);
      ok(w1&&q1&&B1.ready==='off'&&!B1.dis&&B1.stars===(wiped?0:3)&&B1.why===(m==='fail'?'error':'timeout')&&(m==='fail'||(wiped?B1.ms>=14900&&B1.ms<38000:B1.ms>=3900&&B1.ms<14000))&&!!pl&&w2&&kept&&st.st==='off'&&st.stars===(wiped?3:6)&&B2.ready===(wiped?'native':'push')&&B2.stars===(wiped?3:6)&&best(N,'r1')===3&&(wiped||best(N,'r2')===3)&&p._errs.length===0,
        `38a reading the native store ${m==='fail'?'fails':`never answers (${wiped?15:4} s limit)`}${wiped?', localStorage wiped too':''}: the game still starts and plays, the native copy is not touched that time; next time ${wiped?'the good native copy is used':'what was played is written to it'}`,J({w1,B1,w2,kept,st,B2,errs:p._errs}));
      await p.context().close();}
    // b
    {const N=nat(),p=await openN(N);await play(p);const w1=await win(p,0,'r1');await quietW(p,N);const R=[];
      const good=DB(N),bad=['{','null','[]','"x"','{"v":2,"rev":999,"m":{}}','{"v":1,"rev":999}','{"v":1,"rev":999,"m":[1]}','{"v":1,"rev":"999","m":{"jfgame.fling":"{}"}}','{"v":1,"rev":-5,"m":{"jfgame.fling":"{}"}}','{"v":1,"rev":1e400,"m":{"jfgame.fling":"{}"}}'];
      for(const s of bad){N.db.jfgame=s;const B=await boot(p);const q=await quietW(p,N);R.push({s:s.slice(0,40),...B,q,best:best(N,'r1')});}
      ok(w1&&R.every(x=>x.ready==='push'&&!x.dis&&x.stars===3&&x.q&&x.best===3)&&p._errs.length===0,'38b a broken native copy (10 kinds) is ignored: no crash, progress stays, a good copy is written over it',J(R.filter(x=>!(x.ready==='push'&&x.stars===3&&x.q&&x.best===3)).concat({n:R.length,errs:p._errs})));
      N.db.jfgame=JSON.stringify({v:1,rev:9999,m:{...good.m,'other.key':'x','jfgame.~rev':'5','jfgame.zz':7}});const B=await boot(p),ks=await p.evaluate(()=>Object.keys(localStorage).sort());
      ok(B.ready==='native'&&B.stars===3&&!ks.includes('other.key')&&!ks.includes('jfgame.zz')&&await p.evaluate(()=>localStorage.getItem('jfgame.~rev'))==='9999'&&p._errs.length===0,'38b only jfgame.* text entries are taken from the native copy',J({B,ks}));
      await p.context().close();}
    // c
    {const N=nat(),p=await openN(N);await play(p);await quietW(p,N);N.setM='fail';const w1=await win(p,0,'r1');await p.waitForTimeout(500);const b0=best(N,'r1'),f=N.set;N.setM='ok';
      await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;});const qh=await quietW(p,N),bh=best(N,'r1');const w2=await win(p,1,'r2'),q=await quietW(p,N);
      ok(w1&&w2&&!b0&&qh&&bh===3&&q&&best(N,'r1')===3&&best(N,'r2')===3&&p._errs.length===0,'38c a failed native write is tried again when the app goes to the background, and by the next save (the whole progress is written)',J({b0,qh,bh,f,sets:N.set,errs:p._errs}));
      const keep=N.db.jfgame;await p.context().close();
      const N2=nat();N2.db.jfgame=keep;const BLK=`window.Capacitor={Plugins:{Preferences:{get:({key})=>window.__ng(key).then(value=>({value})),set:({key,value})=>window.__ns(key,value)}}};for(const k of ['getItem','setItem','removeItem','key'])Storage.prototype[k]=function(){throw new Error('blocked');};`;
      const p2=await openN(N2,BLK),r0=await p2.evaluate(async()=>({ready:await Promise.race([JFSTORE.ready,new Promise(r=>setTimeout(()=>r('never'),15000))]),stars:JI.stars('fling')}));await play(p2);const w3=await win(p2,2,'r3');await p2.waitForTimeout(600);const B=await boot(p2);
      ok(r0.ready==='native'&&r0.stars===6&&w3&&best(N2,'r3')===3&&best(N2,'r1')===3&&B.ready==='native'&&B.stars===9&&p2._errs.length===0,'38c localStorage completely blocked in the app: progress still loads from and saves to the native store',J({r0,w3,B,errs:p2._errs}));
      await p2.context().close();}
    // d
    {const N=nat(),p=await openN(N,`window.Capacitor={Plugins:{Preferences:{get:()=>Promise.resolve({value:null})}}};`);const r=await p.evaluate(async()=>({ready:await Promise.race([JFSTORE.ready,new Promise(r=>setTimeout(()=>r('never'),15000))]),native:JFSTORE.native,dis:document.getElementById('bPlay').disabled}));const pl=await play(p);
      ok(r.ready==='web'&&!r.native&&!r.dis&&!!pl&&p._errs.length===0,'38d an incomplete plugin (no set) is treated as the web version',J({r,errs:p._errs}));await p.context().close();}
    // e（同一個工作裡：存、看還沒寫、變成背景、看已經交出去）
    {const N=nat(),p=await openN(N);await play(p);await quietW(p,N);
      const r=await p.evaluate(()=>{JFSTORE.set('jfgame.lang','fr');const a=JFSTORE.debug.dirty;Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));const c=JFSTORE.debug.dirty;delete document.hidden;return {a,c};});
      const q=await quietW(p,N),l=DB(N).m['jfgame.lang'];ok(r.a===true&&r.c===false&&q&&l==='fr'&&p._errs.length===0,'38e going to the background writes a pending save at once (no 0.2 s wait)',J({r,q,l,errs:p._errs}));await p.context().close();}
  }

  // 39) 返回鍵的邊角（jelly 0.18.0；主要的在 islands 第 44 節）：外殼的 App 外掛不完整、丟例外、縮到背景失敗 → 遊戲照樣能玩、不丟錯誤
  for(const [name,plug,wantCb] of [['no App plugin','{}',0],['App without addListener','{App:{minimizeApp(){}}}',0],['addListener throws','{App:{addListener(){throw new Error("x")}}}',0],
    ['minimizeApp missing','{App:{addListener:(n,f)=>{window.__cb=f;}}}',1],['minimizeApp throws','{App:{addListener:(n,f)=>{window.__cb=f;},minimizeApp(){throw new Error("x")}}}',1],['minimizeApp rejects','{App:{addListener:(n,f)=>{window.__cb=f;},minimizeApp:()=>Promise.reject(new Error("x"))}}',1]]){
    const p=await open(b,{width:412,height:915},'',{init:`window.Capacitor={Plugins:${plug}};`});
    const r0=await p.evaluate(()=>{const has=!!window.__cb;if(has)__cb();return {has,flow:JI.flow};});await p.click('#bPlay');const m=await toMapReady(p);
    const r1=await p.evaluate(()=>{JI.enter('fling',0);const a=JI.flow;if(window.__cb)__cb();return {a,b:JI.flow};});await p.waitForTimeout(100);
    ok(r0.has===!!wantCb&&r0.flow==='title'&&!!m&&r1.a==='isle'&&r1.b===(wantCb?'map':'isle')&&p._errs.length===0,'39 back button with a broken app shell ('+name+'): the game still works, no error',JSON.stringify({r0,m,r1,errs:p._errs}));
    await p.context().close();
  }

  // 34) 試玩紀錄移到開發面板的邊角（jelly 0.14.0；33 留給音樂組）。「看不到」的定義同 islands 第 38 節：沒有 #notes 這個元素，body 的文字節點和屬性
  //     （script／style 裡的字典不算）都沒有試玩紀錄的字。
  //     a. dev 參數的寫法：跟左上角 fps 小框 #dev 同一個開關（URLSearchParams.has('dev')：大小寫有分、值不管）——?dev=1、?dev、?dev=0、?dev=、?x=1&dev=1、
  //        ?lang=zh-Hant&dev=1 → 有紀錄、小框在；?DEV=1、?Dev=1、?devx=1、?dev_=1、?x=dev、#dev=1（在 hash 裡）→ 沒有紀錄、小框不在
  //     b. 慶祝排隊中（0.12.x 的老玩家 ★90、mapN 9：一開地圖先慶祝手牽手島）：一般玩家慶祝前、中、後都沒有紀錄；dev 一直剛好一個 #notes，字是這份紀錄的數字
  //     c. 開機就站在鎖著的手牽手島（★0 的紀錄 at:'buddy'）：一般玩家卡片鎖著、沒有紀錄；dev 卡片鎖著、紀錄在、是這份紀錄的數字
  //     d. 一連串操作（跳島途中、轉橫向再轉回、星星路打開／關上、進島再回來、切語言 10 次）：一般玩家每一步都沒有；dev 每一步剛好一個 #notes、字跟著語言（最後是英文、沒有中日韓字）
  //     e. 280 寬、740×360 × en／zh（全新紀錄：彈彈島卡片、鎖著的風車島卡片）：一般玩家的大按鈕和房間（鎖著的卡片只有大按鈕）不用捲就整個看得到；
  //        dev 的紀錄在最下面，捲到它看得到第一行、捲到底看得到底
  {
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const J1=JSON.stringify,MARK=['Playtest notes','試玩紀錄','replays of cleared rooms','過關後重玩','hops between islands','在島之間跳了'];
    const SEEN=M=>{const o={el:document.querySelectorAll('#notes').length,txt:[],attr:[],t:(document.getElementById('notes')||{}).textContent||'',dev:!document.getElementById('dev').classList.contains('hide')};
      const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);for(let n;(n=w.nextNode());){const pe=n.parentElement;if(pe&&pe.closest('script,style'))continue;if(M.some(m=>n.nodeValue.includes(m)))o.txt.push(n.nodeValue.slice(0,40));}
      for(const e of document.body.querySelectorAll('*'))for(const a of e.attributes)if(M.some(m=>a.value.includes(m)))o.attr.push((e.id||e.tagName)+'@'+a.name);
      return o;};
    const clean=s=>!!s&&s.el===0&&!s.txt.length&&!s.attr.length,devOne=s=>!!s&&s.el===1;
    const look=p=>p.evaluate(SEEN,MARK);
    const LPS=a=>JSON.stringify({v:1,plays:2,sec:40,rooms:a.map(b=>({tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,loops:2,empty:0,snip:0,spike:0,big:0})),input:{touch:0,mouse:2,pen:0}});
    const FLS=o=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries(Object.entries(o).map(([k,b])=>[k,{tries:2,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
    const all3=ks=>Object.fromEntries(ks.map(k=>[k,3])),LOOKS_ALL={bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1};
    const FL72=FLS(all3([...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]));
    const HUB9=()=>JSON.stringify({v:1,at:'fling',opened:30,pick:['fling'],hops:12,cleared:{fling:1,loop:1,wind:1,door:1,cookie:1},unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1},seen:LOOKS_ALL,got:LOOKS_ALL,hat:'crown',mapN:9});   // 0.12.x 的老玩家（跟第 32g 節同一份）
    // a.
    await safe('34a dev switch',async()=>{const rows=[];
      for(const [q,want] of [['?dev=1',1],['?dev',1],['?dev=0',1],['?dev=',1],['?x=1&dev=1',1],['?lang=zh-Hant&dev=1',1],['?DEV=1',0],['?Dev=1',0],['?devx=1',0],['?dev_=1',0],['?x=dev',0],['#dev=1',0]]){
        const p=await open(b,{width:390,height:844},q);await p.click('#bPlay');await toMapReady(p);await frames(p,2);const s=await look(p);
        rows.push({q,want,el:s.el,dev:s.dev,ok:(want?devOne(s)&&s.dev&&s.t.length>100:clean(s)&&!s.dev)&&p._errs.length===0});await p.context().close();}
      ok(rows.every(r=>r.ok),'34a the notes follow the same switch as the fps box: ?dev=1, ?dev, ?dev=0, ?dev=, ?x=1&dev=1, ?lang=zh-Hant&dev=1 show them; ?DEV=1, ?Dev=1, ?devx=1, ?dev_=1, ?x=dev, #dev=1 do not',J1(rows.filter(r=>!r.ok).length?rows:rows.map(r=>r.q+':'+r.el)));});
    // b.
    await safe('34b celebration',async()=>{const R={};
      for(const [k,q] of [['player',''],['dev','?dev=1']]){const p=await open(b,{width:412,height:915},q,{seed:{'jfgame.fling':FL72,'jfgame.loop':LPS([3,3,3,3,3,3]),'jfgame.hub':HUB9()}});
        await p.click('#bPlay');await toMapReady(p);const s0=await look(p),q0=await p.evaluate(()=>JI.celeQ.map(c=>c.id+':'+c.kind).join());
        const on=await poll(p,()=>JI.cele&&JI.cele.id==='buddy'&&JI.cele.t>0.6&&!document.getElementById('fx').classList.contains('hide'),null,8000);const s1=await look(p);
        const gone=await poll(p,()=>!JI.cele&&document.getElementById('fx').classList.contains('hide'),null,10000);await frames(p,2);const s2=await look(p);
        R[k]={q0,on:!!on,gone:!!gone,s:[s0,s1,s2],errs:p._errs.length};await p.context().close();}
      const P=R.player,D=R.dev,hd='Playtest notes (kept only on this device) · opened 31 times · first island each time: Fling · hops between islands: 12';
      ok(P.q0==='buddy:open'&&P.on&&P.gone&&P.s.every(clean)&&!P.errs,'34b a player never sees the notes before, during or after the "New island!" celebration (0.12.x save, ★90)',J1({...P,s:P.s.map(x=>({el:x.el,txt:x.txt,attr:x.attr}))}));
      ok(D.q0==='buddy:open'&&D.on&&D.gone&&D.s.every(s=>devOne(s)&&s.t.split('\n')[0]===hd)&&!D.errs,'34b with ?dev=1 there is exactly one #notes before, during and after the celebration, with this save\'s numbers',J1({...D,s:D.s.map(x=>({el:x.el,head:x.t.split('\n')[0]}))}));});
    // c.
    await safe('34c locked hero',async()=>{const R={};
      for(const [k,q] of [['player',''],['dev','?dev=1']]){const p=await open(b,{width:412,height:915},q,{seed:{'jfgame.hub':JSON.stringify({v:1,at:'buddy',opened:2,pick:['fling'],hops:1,cleared:{},mapN:10,g:1})}});
        await p.click('#bPlay');await toMapReady(p);await frames(p,3);
        R[k]={card:await p.evaluate(()=>({lk:document.getElementById('card').classList.contains('locked'),isl:document.getElementById('card').dataset.isl,go:document.getElementById('cGo').textContent})),s:await look(p),errs:p._errs.length};await p.context().close();}
      const P=R.player,D=R.dev,hd='Playtest notes (kept only on this device) · opened 3 times · first island each time: Fling · hops between islands: 1';
      ok(P.card.lk&&P.card.isl==='buddy'&&P.card.go==='Go to Fling Island'&&clean(P.s)&&!P.errs&&D.card.lk&&D.card.isl==='buddy'&&devOne(D.s)&&D.s.t.split('\n')[0]===hd&&D.s.t.split('\n').length===1+ISLES.length&&!D.errs,
        '34c booting onto a locked island (Buddy Island, ★0): a player\'s locked card has no notes; with ?dev=1 the locked card has them, with this save\'s numbers',J1({P:{...P.card,el:P.s.el,txt:P.s.txt},D:{...D.card,el:D.s.el,head:D.s.t.split('\n')[0]}}));});
    // d.
    await safe('34d many steps',async()=>{const R={};
      for(const [k,q] of [['player',''],['dev','?dev=1']]){const p=await open(b,{width:412,height:915},q,{unlock:true});const S=[];const L=async n=>{S.push([n,await look(p)]);};
        await p.click('#bPlay');await toMapReady(p);await L('map');
        await hop(p,'wind');await p.evaluate(()=>JI.camTo('loop'));
        S.push(['hop',await p.evaluate(([src,M])=>{document.getElementById('iLoop').click();const f=JI.flow,s=new Function('return ('+src+')')()(M);s.f=f;return s;},[SEEN.toString(),MARK])]);   // 點下去的同一個工作裡量＝一定在跳島途中
        await poll(p,()=>JI.flow==='map'&&JI.at==='loop',null,5000);await L('landed');
        await p.setViewportSize({width:915,height:412});await frames(p,3);await L('landscape');await p.setViewportSize({width:412,height:915});await frames(p,3);await L('portrait');
        await p.click('#bRoad');await poll(p,()=>JI.road);await L('road');await p.click('#rClose');await poll(p,()=>!JI.road);await L('roadClosed');
        await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');await L('isle');await p.click('#bMap');await toMapReady(p);await L('back');
        for(let i=0;i<10;i++){await toggleLang(p);await frames(p,1);await L('lang'+i);}
        R[k]={S,errs:p._errs.length,lang:await p.evaluate(()=>document.documentElement.lang)};await p.context().close();}
      const cjk=/[\u3000-\u9fff\uff00-\uffef]/,P=R.player,D=R.dev,last=D.S[D.S.length-1][1];
      const pb=P.S.filter(([,s])=>!clean(s)).map(([n])=>n),db=D.S.filter(([,s])=>!devOne(s)).map(([n])=>n);
      const zhOK=D.S.filter(([n])=>/^lang\d$/.test(n)).every(([n,s])=>+n.slice(4)%2===0?s.t.startsWith('試玩紀錄'):s.t.startsWith('Playtest notes'));
      ok(P.S.length===19&&P.S[1][1].f==='hop'&&!pb.length&&!P.errs,'34d a player never sees the notes: mid-hop, landscape and back, Star Road open/closed, in a room and back, 10 language switches',J1({bad:pb,steps:P.S.map(([n])=>n).join()}));
      ok(D.S.length===19&&D.S[1][1].f==='hop'&&!db.length&&zhOK&&D.lang==='en'&&last.t.startsWith('Playtest notes')&&!cjk.test(last.t)&&!D.errs,'34d with ?dev=1 there is exactly one #notes at every one of those steps, and it follows the language (back to English: no CJK)',J1({bad:db,zhOK,lang:D.lang,head:last.t.split('\n')[0]}));});
    // e.
    const CARD=()=>{const c=document.getElementById('card'),R=c.getBoundingClientRect(),ct=R.top+c.clientTop,cb=ct+c.clientHeight;
      const inC=q=>q.top>=ct-0.5&&q.bottom<=cb+0.5&&q.left>=R.left-0.5&&q.right<=R.right+0.5&&q.top>=-0.5&&q.bottom<=innerHeight+0.5&&q.left>=-0.5&&q.right<=innerWidth+0.5;
      c.scrollTop=0;const lk=c.classList.contains('locked'),gr=document.getElementById('cGo').getBoundingClientRect(),tr=lk?[]:[...document.querySelectorAll('#cRooms button')].map(e=>e.getBoundingClientRect());
      const o={lk,h:Math.round(R.height),fit:inC(gr)&&gr.height>=44&&(lk||tr.length===6&&tr.every(inC)&&Math.min(...tr.map(q=>Math.min(q.width,q.height)))>=44)};
      const n=document.getElementById('notes');if(n){c.scrollTop=n.getBoundingClientRect().top-ct;const a=n.getBoundingClientRect();o.first=a.top>=ct-0.5&&a.top+18<=cb+0.5;
        c.scrollTop=c.scrollHeight;const z=n.getBoundingClientRect();o.last=z.bottom<=cb+0.5&&z.bottom>=ct;c.scrollTop=0;}
      return o;};
    for(const [nm,w,h] of [['fold',280,653],['short-wide',740,360]])for(const lang of ['en','zh-Hant'])await safe(`34e ${nm} ${lang}`,async()=>{const R={};
      for(const [k,q] of [['player',''],['dev','&dev=1']]){const p=await open(b,{width:w,height:h},'?lang='+lang+q);await p.click('#bPlay');await toMapReady(p);await frames(p,2);
        const a=await p.evaluate(CARD),sa=await look(p);await hop(p,'wind');await frames(p,2);const l=await p.evaluate(CARD),sl=await look(p);
        if(nm==='fold'&&k==='player')await p.screenshot({path:`${OUT}/notes34-${nm}-${lang}-locked.png`});
        R[k]={a,l,sa,sl,errs:p._errs.length};await p.context().close();}
      const P=R.player,D=R.dev;
      ok(P.a.fit&&P.l.lk&&P.l.fit&&clean(P.sa)&&clean(P.sl)&&!P.errs&&!D.errs&&devOne(D.sa)&&devOne(D.sl)&&D.a.fit&&D.a.first&&D.a.last&&D.l.lk&&D.l.fit&&D.l.first&&D.l.last,
        `34e ${nm} ${w}x${h} ${lang}: a player's card (Fling Island, and the locked Windmill Island) shows the big button and rooms without scrolling and has no notes; with ?dev=1 the notes are reachable by scrolling the card`,
        J1({player:{a:P.a,l:P.l},dev:{a:D.a,l:D.l}}));});
  }

  // 35) 存檔備份碼的邊角（jelly 0.15.0；33 留給音樂組）。碼的格式、一般的匯出／匯入、壞碼、取消、剪貼簿退路、版面在 islands 第 40 節；這裡是比較兇的情況。
  //     存檔都是寫死的（MKS）、大存檔用固定種子的亂數產生器：每次跑輸入都一樣。
  //     a. localStorage 整個被擋（無痕、iframe）：「複製」「救回」都說「這個瀏覽器不讓遊戲存檔」、沒有錯誤、地圖照樣能用；
  //        只擋寫（讀得到）：複製照樣給碼（＝獨立編碼器對種下去的存檔做的碼）、救回一開始就說存不了
  //     b. 寫到一半失敗（空間滿了：寫圈圈島的紀錄時丟 QuotaExceededError／刪多出來的鏡子島紀錄時失敗／寫群島紀錄時失敗）：說「存不進去，進度沒有改變」，
  //        每個 jfgame.* 跟別的遊戲的鍵都逐位元組放回原樣、地圖不變；拿掉失敗之後再救一次就成功；「取代」連按兩下只救一次、沒有錯誤
  //     c. 壞掉的紀錄（{broken、null、陣列、字串、群島紀錄亂填）照樣做得出碼、逐位元組救回來；救回來的那台看起來跟「用那份壞紀錄開機」的那台一模一樣
  //     d. 大存檔（多一個 60 KB 的鍵）：碼做得出來、逐位元組救回來（印碼的長度）；600 KB 的亂字 → 「存檔太大」，沒有碼、沒有錯誤、存檔不變
  //     e. 舊版的紀錄做成的碼（彈系 v2 陣列、圈圈島只有 3 間、0.8 年代沒有 mapN／造型的群島紀錄；碼上寫 0.9.0 版）：救回之後＝用那份舊紀錄開機
  //        （★、名牌、卡片、英雄站的島、慶祝排隊、存檔；群島紀錄只差 opened）
  //     f. 碼裡有 jfgame.lang（別人手做的碼）：不理它——這台存的語言、畫面語言不變；這台沒存語言的，救回之後也沒有
  //     g. 救回之前在某一間玩到一半回地圖（卡片「繼續第 1 間」）：救回之後玩到一半的那間清掉（卡片沒有「繼續」）；聲音開著 → 換成碼裡英雄站的島的那套引擎
  //     h. 280×653、740×360 × en／zh（★180 的碼最長）：複製那一步文字框裡是整段碼、框裡捲得到底；面板在複製、貼碼、確認（有黃色提醒）三步都放得下、按得到
  {
    const J1=JSON.stringify;
    const safe=async(name,fn)=>{try{await fn();}catch(e){ok(false,name+' (threw)',String(e&&e.message||e).split('\n')[0].slice(0,240));}finally{for(const c of b.contexts())await c.close().catch(()=>{});}};
    const B64U='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const FNV=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193);}return (h>>>0).toString(36).toUpperCase().padStart(7,'0');};
    const LZW=buf=>{const d=new Map();let next=256,w=-1,k=0,acc=0,nb=0,out='';const put=c=>{const n=Math.min(16,32-Math.clz32(255+k++));acc=(acc<<n)|c;nb+=n;while(nb>=6){nb-=6;out+=B64U[(acc>>>nb)&63];}acc&=(1<<nb)-1;};
      for(const c of buf){if(w<0){w=c;continue;}const key=w*256+c,v=d.get(key);if(v!==undefined)w=v;else{put(w);if(next<65536)d.set(key,next++);w=c;}}if(w>=0)put(w);if(nb>0)out+=B64U[(acc<<(6-nb))&63];return out;};
    const JFCODE=(m,build)=>{let s='jelly-fling 1 '+(build||BUILD)+'\n';for(const k of Object.keys(m).sort())s+=k.length+','+m[k].length+'\n'+k+m[k];const data=LZW(Buffer.from(s,'utf8'));return 'JF1-'+FNV(data)+'-'+data;};
    const onlyJF=o=>Object.fromEntries(Object.keys(o).filter(k=>k.startsWith('jfgame.')&&k!=='jfgame.lang').sort().map(k=>[k,o[k]]));
    const LKS=[['bow',5],['leaf',12],['party',20],['flower',30],['prop',42],['crown',56],['gold',72],['rainbow',180]];
    const FR=(v,i)=>({tries:2+i,wins:v?1:0,best:v,fewest:v?2+i%3:0,replays:i%2,pops:i%3}),LR=(v,i)=>({tries:1+i,wins:v?1:0,best:v,fewest:v?1+i%2:0,replays:0,loops:3+i,empty:i%2,snip:0,spike:i%3?0:1,big:0});
    const MKS=(best,o)=>{o=o||{};const S={},tot=Object.values(best).flat().reduce((a,v)=>a+v,0),leg={v:3,plays:7,sec:321.5,rooms:{},input:{screen:12,jelly:3,key:1},visits:{fling:4}};
      for(const id of ['fling','wind','door','cookie'])SETS[id].forEach((k,i)=>{leg.rooms[k]=FR((best[id]||[])[i]||0,i);});S['jfgame.fling']=J1(leg);
      for(const id of ['pipe','film'])if(best[id]){const r={};SETS[id].forEach((k,i)=>{r[k]=FR(best[id][i]||0,i);});S['jfgame.'+id]=J1({v:3,plays:2,sec:60,rooms:r,input:{screen:4,jelly:0,key:0},visits:{[id]:2}});}
      for(const id of ['loop','drift','mirror','buddy'])if(best[id])S['jfgame.'+id]=J1({v:1,plays:3,sec:90.25,rooms:[0,1,2,3,4,5].map(i=>LR(best[id][i]||0,i)),input:{touch:5,mouse:2,pen:0}});
      const unlocked={},got={},cleared={},wn=id=>(best[id]||[]).filter(v=>v>0).length;ISLES.forEach((id,i)=>{if(i&&(wn(ISLES[i-1])>=4||wn(id)))unlocked[id]=1;});for(const [k,n] of LKS)if(tot>=n)got[k]=1;
      for(const id in best)if(best[id].length===6&&best[id].every(v=>v>0))cleared[id]=1;
      S['jfgame.hub']=J1({v:1,at:o.at||'fling',opened:3,pick:['fling'],hops:5,cleared,mapN:10,g:1,unlocked,seen:{...got},got,hat:o.hat||'',...(tot>=180?{fin:1}:{})});
      return Object.assign(S,o.extra||{});};
    const S1=MKS({fling:[3,3,3,3,3,3],loop:[3,3,2,3,0,0],wind:[3,3,3,0,0,0],door:[3,3,0,0,0,0]},{at:'loop',hat:'party'});
    const S0=MKS({fling:[3,3,0,0,0,0],mirror:[0,0,0,0,0,0]},{hat:'bow'});
    const SF=MKS(Object.fromEntries(ISLES.map(id=>[id,[3,3,3,3,3,3]])),{at:'buddy',hat:'gold'});
    const OTHER={'jellyislands.hub':'{"v":1,"at":"door"}','goo-blaster-save':'{"progress":9,"coins":120}'};
    const C1=JFCODE(onlyJF(S1)),C0=JFCODE(onlyJF(S0));
    // 固定種子的亂字（大存檔用）：每次跑都一樣
    const RND=(n,seed)=>{let x=seed>>>0,s='';const A='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789{}[]":,.-_ ';for(let i=0;i<n;i++){x=(Math.imul(x,1664525)+1013904223)>>>0;s+=A[x%A.length];}return s;};
    const LS=p=>p.evaluate(()=>{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);o[k]=localStorage.getItem(k);}return o;});
    const SCREEN=p=>p.evaluate(()=>({rN:document.getElementById('rN').textContent,pills:[...document.querySelectorAll('.isl-btn')].map(e=>e.dataset.isl+':'+e.querySelector('i').textContent+(e.classList.contains('locked')?'L':'')+(e.classList.contains('here')?'H':'')).join('|'),
      card:document.getElementById('cName').textContent,go:document.getElementById('cGo').textContent,rooms:[...document.querySelectorAll('#cRooms button')].map(e=>e.textContent).join(','),at:JI.at,total:JI.total(),hat:JI.hat,lang:document.documentElement.lang}));
    const STEP=p=>p.evaluate(()=>({open:JI.backup.open,step:JI.backup.step,msg:JI.backup.msg,txt:document.getElementById('kMsg').textContent,cls:document.getElementById('kMsg').className,ta:!document.getElementById('kCode').classList.contains('hide'),focus:document.activeElement&&document.activeElement.id}));
    const gear=async p=>{if(!await p.evaluate(()=>JI.backup.open))await p.click('#bSet');return poll(p,()=>JI.backup.open);};
    const toPaste=async p=>{await p.click('#kRestore');return poll(p,()=>JI.backup.step==='paste');};
    const check=async(p,code)=>{await p.fill('#kCode',code);await p.click('#kCheck');return poll(p,()=>JI.backup.step==='ask'||JI.backup.step==='paste'&&!!JI.backup.msg,null,10000);};
    const toAsk=async(p,code)=>{await gear(p);await toPaste(p);await check(p,code);return p.evaluate(()=>JI.backup.step==='ask');};
    const CLIPOK=`(()=>{const c={writeText:t=>{window.__clip=t;return Promise.resolve();}};try{Object.defineProperty(Navigator.prototype,'clipboard',{configurable:true,get:()=>c});}catch(e){}})()`;
    const EN35=(()=>{const src=fs.readFileSync(path.join(__dirname,'..','hub.js.part'),'utf8'),m=src.match(/\n en:\{([\s\S]*?)\n 'zh-Hant':/),o={};
      for(const x of m[1].matchAll(/(\w+):(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g))o[x[1]]=(x[2]!==undefined?x[2]:x[3]).replace(/\\(.)/g,'$1');return o;})();

    await safe('35a storage blocked',async()=>{
      const p=await open(b,{width:390,height:844},'',{init:"Storage.prototype.getItem=function(){throw new Error('blocked')};Storage.prototype.setItem=function(){throw new Error('blocked')};"});
      await p.click('#bPlay');await toMapReady(p);await gear(p);
      await p.click('#kCopy');await poll(p,()=>!!JI.backup.msg);const c=await STEP(p);
      await p.click('#kRestore');await poll(p,()=>JI.backup.msg==='bkNoStore'&&JI.backup.step==='main');const r=await STEP(p);
      await p.click('#kClose');await poll(p,()=>!JI.backup.open);const h=await hop(p,'loop');
      ok(c.step==='main'&&c.msg==='bkNoStore'&&c.txt===EN35.bkNoStore&&c.cls==='err'&&!c.ta&&r.step==='main'&&r.msg==='bkNoStore'&&!r.ta&&!!h&&p._errs.length===0,
        '35a localStorage fully blocked: both "Copy" and "Get progress back" say this browser does not let the game save (no code box, no errors), and the map still works',J1({c,r,hop:!!h,errs:p._errs.slice(0,2)}));
      // 只擋寫：碼照樣做得出來（＝種下去的存檔；開機時群島紀錄寫不進去，所以存檔就是種下去的那份）；救回一開始就說存不了
      const q=await open(b,{width:390,height:844},'',{seed:{...S1,...OTHER},init:`clip;if(/index\\.html$/.test(location.pathname)){Storage.prototype.setItem=function(){throw new DOMException('no','QuotaExceededError')};}`.replace('clip;',CLIPOK+';')});
      await q.click('#bPlay');await toMapReady(q);await gear(q);await q.click('#kCopy');await poll(q,()=>JI.backup.step==='copy'&&!!JI.backup.msg,null,10000);
      const qc=await q.evaluate(()=>({msg:JI.backup.msg,code:document.getElementById('kCode').value,clip:window.__clip}));
      await q.click('#kRestore');await poll(q,()=>JI.backup.msg==='bkNoStore');const qr=await STEP(q);
      ok(qc.msg==='bkCopied'&&qc.code===JFCODE(onlyJF(S1))&&qc.clip===qc.code&&qr.step==='main'&&qr.cls==='err'&&q._errs.length===0,
        '35a storage that can be read but not written: the code is still made (= the independent encoder\'s code for the seeded save), and "Get progress back" says at once that saving is blocked',J1({msg:qc.msg,same:qc.code===JFCODE(onlyJF(S1)),qr,errs:q._errs.slice(0,2)}));
    });

    await safe('35b write fails halfway',async()=>{
      const FAIL=`(()=>{const S=Storage.prototype,si=S.setItem,ri=S.removeItem;S.setItem=function(k,v){if(window.__fail===k)throw new DOMException('full','QuotaExceededError');return si.call(this,k,v);};
        S.removeItem=function(k){if(window.__failRm===k)throw new Error('no');return ri.call(this,k);};})()`;
      const p=await open(b,{width:412,height:915},'',{seed:{...S0,...OTHER},init:FAIL});await p.click('#bPlay');await toMapReady(p);await frames(p,2);
      const L0=await LS(p),s0=await SCREEN(p),R=[];
      for(const [nm,set] of [['writing jfgame.loop fails',{__fail:'jfgame.loop'}],['removing the extra jfgame.mirror fails',{__failRm:'jfgame.mirror'}],['writing jfgame.hub fails',{__fail:'jfgame.hub'}]]){
        const a=await toAsk(p,C1);await p.evaluate(o=>Object.assign(window,o),set);await p.click('#kYes');await poll(p,()=>JI.backup.msg==='bkFail');
        const s=await STEP(p),L=await LS(p),sc=await SCREEN(p);await p.evaluate(()=>{window.__fail=window.__failRm=null;});
        R.push({nm,ok:a&&s.step==='main'&&s.txt===EN35.bkFail&&s.cls==='err'&&s.focus==='kRestore'&&J1(L)===J1(L0)&&J1(sc)===J1(s0),diff:Object.keys({...L,...L0}).filter(k=>L[k]!==L0[k]),step:s.step});}
      ok(R.every(x=>x.ok)&&p._errs.length===0,'35b when saving fails halfway (quota), every jfgame.* key and the other games\' keys are put back byte-for-byte, the map is unchanged, and the panel says nothing was changed',J1({R,errs:p._errs.slice(0,2)}));
      // 失敗拿掉 → 再救一次就成功；「取代」連按兩下（同一刻）只救一次
      await toAsk(p,C1);await p.evaluate(()=>{const y=document.getElementById('kYes');y.click();y.click();});await poll(p,()=>JI.backup.step==='done');await frames(p,2);
      const L1=await LS(p),sc1=await SCREEN(p);
      ok(J1(onlyJF(L1))===J1(onlyJF(S1))&&Object.keys(OTHER).every(k=>L1[k]===OTHER[k])&&sc1.total===44&&sc1.at==='loop'&&p._errs.length===0,
        '35b after the failure is gone the same code restores fine (a double tap on "Replace" restores once, no errors)',J1({same:J1(onlyJF(L1))===J1(onlyJF(S1)),total:sc1.total,at:sc1.at,errs:p._errs.slice(0,2)}));
    });

    await safe('35c corrupted saves',async()=>{
      const BROKEN={'jfgame.fling':'{broken','jfgame.loop':'null','jfgame.drift':'[1,2,3]','jfgame.pipe':'"text"','jfgame.mirror':'{"v":1,"rooms":"x"}','jfgame.hub':'{"v":1,"at":"nowhere","opened":"x","unlocked":[1],"got":5}'};
      const a=await open(b,{width:412,height:915},'',{seed:BROKEN});await a.click('#bPlay');await toMapReady(a);await frames(a,2);
      const A=await LS(a),sa=await SCREEN(a),code=await a.evaluate(()=>JI.backup.make());
      const q=await open(b,{width:412,height:915},'',{seed:{...S1}});await q.click('#bPlay');await toMapReady(q);
      const asked=await toAsk(q,code.code||'');await q.click('#kYes');await poll(q,()=>JI.backup.step==='done');await frames(q,2);
      const B=await LS(q),sb=await SCREEN(q);
      ok(code.ok&&asked&&J1(onlyJF(B))===J1(onlyJF(A))&&B['jfgame.fling']==='{broken'&&J1(sb)===J1(sa)&&a._errs.length===0&&q._errs.length===0,
        '35c damaged saves ({broken, null, an array, a string, a messed-up hub record) still make a code, come back byte-for-byte, and the device looks exactly like one that booted with those saves',
        J1({ok:code.ok,asked,same:J1(onlyJF(B))===J1(onlyJF(A)),sa,sb:sb.rN+' '+sb.at,errs:[...a._errs,...q._errs].slice(0,2)}));
    });

    await safe('35d huge save',async()=>{
      const big=RND(60000,7),p=await open(b,{width:412,height:915},'',{seed:{...S1,'jfgame.big':big},init:CLIPOK});await p.click('#bPlay');await toMapReady(p);
      const A=await LS(p);await gear(p);await p.click('#kCopy');await poll(p,()=>JI.backup.step==='copy'&&!!JI.backup.msg,null,15000);
      const code=await p.evaluate(()=>document.getElementById('kCode').value),m=await p.evaluate(()=>JI.backup.msg);
      const q=await open(b,{width:412,height:915},'',{});await q.click('#bPlay');await toMapReady(q);const asked=await toAsk(q,code);await q.click('#kYes');await poll(q,()=>JI.backup.step==='done',null,15000);
      const B=await LS(q);console.log('INFO 35d code length with a 60 KB key: '+code.length);
      ok(m==='bkCopied'&&asked&&code===JFCODE(onlyJF(A))&&B['jfgame.big']===big&&J1(onlyJF(B))===J1(onlyJF(A))&&p._errs.length===0&&q._errs.length===0,
        '35d a save with an extra 60 KB key still makes a code and comes back byte-for-byte',J1({m,asked,len:code.length,errs:[...p._errs,...q._errs].slice(0,2)}));
      const huge=RND(600000,11),r=await open(b,{width:412,height:915},'',{seed:{...S1,'jfgame.big':huge},init:CLIPOK});await r.click('#bPlay');await toMapReady(r);
      const R0=await LS(r);await gear(r);await r.click('#kCopy');await poll(r,()=>!!JI.backup.msg,null,20000);const s=await STEP(r),R1=await LS(r);
      ok(s.step==='main'&&s.msg==='bkBig'&&s.txt===EN35.bkBig&&!s.ta&&J1(R1)===J1(R0)&&r._errs.length===0,'35d a 600 KB key of random letters: "too big for a backup code", no code, the save is unchanged, no errors',J1({s,errs:r._errs.slice(0,2)}));
    });

    await safe('35e old saves in a code',async()=>{
      // ★45、沒有 mapN（＝0.9.0 以前、看過 5 座島）：漂漂島（第 6 座、★40）是「新的島」→ 打開地圖時慶祝一次；造型直接拿到、不慶祝
      const v2=[3,3,3,3,3,3,3,3,3,3,3,3].map((v,i)=>({tries:1+i,wins:v?1:0,best:v,fewest:v?2:0}));
      const OLD={'jfgame.fling':J1({v:2,plays:4,sec:50,rooms:v2,input:{screen:3,jelly:1,key:0}}),
        'jfgame.loop':J1({v:1,plays:2,sec:30,rooms:[{tries:2,wins:1,best:3,fewest:1},{tries:1,wins:1,best:3,fewest:1},{tries:1,wins:1,best:3,fewest:2}],input:{touch:2,mouse:0,pen:0}}),
        'jfgame.hub':J1({v:1,at:'wind',opened:2,pick:['fling'],hops:3,cleared:{},unlocked:{wind:1}})};
      const x=await open(b,{width:412,height:915},'',{seed:OLD});await x.click('#bPlay');const qx=await poll(x,()=>JI.flow==='map'&&JI.celeQ);const X=await LS(x),sx=await SCREEN(x);
      const y=await open(b,{width:412,height:915},'',{});await y.click('#bPlay');await toMapReady(y);const asked=await toAsk(y,JFCODE(OLD,'0.9.0'));
      const qy=await y.evaluate(()=>{document.getElementById('kYes').click();return JI.celeQ;});await poll(y,()=>JI.backup.step==='done');const Y=await LS(y),sy=await SCREEN(y);
      const hx=JSON.parse(X['jfgame.hub']),hy=JSON.parse(Y['jfgame.hub']);
      const rest=Object.keys(onlyJF(X)).filter(k=>k!=='jfgame.hub').every(k=>Y[k]===X[k])&&Object.keys(onlyJF(X)).length===Object.keys(onlyJF(Y)).length;
      ok(asked&&J1(sy)===J1(sx)&&J1(qy)===J1(qx)&&qx.some(c=>c.id==='drift'&&c.kind==='open')&&rest&&J1({...hx,opened:0})===J1({...hy,opened:0})&&x._errs.length===0&&y._errs.length===0,
        '35e a code made from old saves (fling v2 array, a 3-room Loop record, a hub record without mapN or looks; stamped 0.9.0) restores to exactly what booting those saves gives: stars, name tags, card, hero\'s island, celebration queue (Drift Island opens with a celebration), saves (hub differs only in "opened")',
        J1({asked,sx,sy:J1(sy)===J1(sx)?'same':sy,qx,qy,rest,hx,hy,errs:[...x._errs,...y._errs].slice(0,2)}));
    });

    await safe('35f language in a code',async()=>{
      const code=JFCODE({...onlyJF(S1),'jfgame.lang':'zh-Hant'}),R=[];
      for(const [nm,seed] of [['this device saved English',{...S0,'jfgame.lang':'en'}],['this device saved no language',{...S0}]]){
        const p=await open(b,{width:412,height:915},'',{seed});await p.click('#bPlay');await toMapReady(p);const asked=await toAsk(p,code);await p.click('#kYes');await poll(p,()=>JI.backup.step==='done');
        const L=await LS(p),s=await SCREEN(p);R.push({nm,ok:asked&&L['jfgame.lang']===seed['jfgame.lang']&&s.lang==='en'&&J1(onlyJF(L))===J1(onlyJF(S1))&&p._errs.length===0,lang:L['jfgame.lang']||null,html:s.lang});}
      ok(R.every(x=>x.ok),'35f a code that carries jfgame.lang (hand-made): the language part is ignored — the saved language and the screen language stay as they were, and none is added',J1(R));
    });

    await safe('35g paused room and music',async()=>{
      const p=await open(b,{width:412,height:915},'',{seed:{...S0}});await p.click('#bPlay');await toMapReady(p);
      await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.state.mode==='stuck');await p.click('#bMap');await toMapReady(p);
      const go0=await p.textContent('#cGo'),a0=await poll(p,()=>{const a=JI.audio();return a.fling.started&&a;});
      const asked=await toAsk(p,C1);await p.click('#kYes');await poll(p,()=>JI.backup.step==='done');
      const a1=await poll(p,()=>{const a=JI.audio();return a.loop.started&&a.fling.held&&a;},null,6000),go1=await p.textContent('#cGo');
      await p.click('#kClose');await poll(p,()=>!JI.backup.open);const h=await hop(p,'fling');const go2=await p.textContent('#cGo');
      ok(/^Continue room \d$/.test(go0)&&!!a0&&asked&&!!a1&&go1==='Play room 5'&&!!h&&!/Continue/.test(go2)&&p._errs.length===0,
        '35g a room left halfway before restoring is dropped (no "Continue" on any card afterwards), and the music switches to the engine of the island the code puts the hero on',J1({go0,go1,go2,a0:!!a0,a1:a1||null,errs:p._errs.slice(0,2)}));
    });

    const PANEL35=()=>{const box=document.querySelector('#set .box'),B=box.getBoundingClientRect(),W=innerWidth,H=innerHeight,bad=[];
      const els=[...box.querySelectorAll('h2,h3,p,button,textarea,.cmp')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');
      if(B.left<-0.5||B.top<-0.5||B.right>W+0.5||B.bottom>H+0.5)bad.push('box out');if(box.scrollWidth>box.clientWidth+1)bad.push('box scrolls sideways');
      for(const e of els){const n=e.id||e.tagName;if(e.tagName!=='TEXTAREA'&&e.scrollWidth>e.clientWidth+1)bad.push('clipped '+n);
        if(e.tagName==='BUTTON'){const r=e.getBoundingClientRect();if(r.width<44||r.height<44)bad.push('small '+n);}
        e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),b2=box.getBoundingClientRect();
        if(r.left<b2.left-0.5||r.right>b2.right+0.5||r.top<b2.top-0.5||r.bottom>b2.bottom+0.5||r.top<-0.5||r.bottom>H+0.5)bad.push('not reachable '+n);}
      box.scrollTop=0;return {bad,step:document.getElementById('set').dataset.step};};
    for(const [nm,w,h] of [['w280',280,653],['short',740,360]])for(const lang of ['en','zh-Hant']){
      await safe(`35h ${nm} ${lang}`,async()=>{
        const p=await open(b,{width:w,height:h},'?lang='+lang,{seed:{...SF},init:CLIPOK});await p.click('#bPlay');await toMapReady(p);await gear(p);
        await p.click('#kCopy');await poll(p,()=>JI.backup.step==='copy'&&!!JI.backup.msg,null,10000);
        const t=await p.evaluate(()=>{const ta=document.getElementById('kCode'),full=JI.backup.make().code;ta.scrollTop=1e9;const end=ta.scrollTop;
          return {whole:ta.value===full,len:full.length,scrolls:ta.scrollHeight>ta.clientHeight+1,end:Math.abs(end+ta.clientHeight-ta.scrollHeight)<=1,ss:ta.selectionStart};});
        const P1=await p.evaluate(PANEL35);await toPaste(p);await check(p,'JF1-nope');const P2=await p.evaluate(PANEL35);await check(p,C0);const P3=await p.evaluate(PANEL35);
        const less=await p.evaluate(()=>!document.getElementById('kLess').classList.contains('hide'));
        ok(t.whole&&t.scrolls&&t.end&&less&&[P1,P2,P3].map(x=>x.step).join()==='copy,paste,ask'&&[P1,P2,P3].every(x=>!x.bad.length)&&p._errs.length===0,
          `35h ${nm} ${w}x${h} ${lang}: the copy step's box holds the whole ★180 code (${t.len} letters) and scrolls to its end; copy, paste-with-error and confirm-with-warning all fit and every part is reachable`,
          J1({t,bad:[P1,P2,P3].map(x=>x.step+':'+x.bad.join(';')),less,errs:p._errs.slice(0,2)}));
      });
    }

    // 36) 11 種語言的邊角（jelly 0.16.0）。字典、字種、版面矩陣、觸控選語言、重新整理、?lang=、選單擋住地圖在 islands 第 41 節；這裡是比較兇的情況。
    //     放在第 35 節的區塊裡：借它寫死的存檔產生器（MKS）、SF（★180）這些小工具。字典從頁面拿（JI.i18n），不在這裡再抄一份
    //     a. localStorage 整個被擋／只擋寫：標題、地圖的選單照樣換得了（這一次有效）、沒有錯誤；重新整理 → 英文（存不起來就回預設，不會卡在看不懂的語言）
    //     b. 怪的 ?lang=（大小寫、底線、前後空白、兩個 lang、__proto__／constructor／toString、空的）與怪的存檔值：只認得 11 種，其他一律英文；
    //        空的 ?lang= 不算（用存的）；?lang= 不認得 → 英文（跟 0.15.0 一樣）；開機不寫存檔
    //     c. 選單開著轉螢幕（直→橫→直）：面板放得下、每個語言按得到（≥44、不被切）、橫的 4 欄直的 2 欄；轉完照樣點得到、Esc 關得掉
    //     d. 標題畫面開選單：後面的「開始」點不到（點下去只是關掉選單、還在標題）、Tab 不到（inert）；選好 → 標題換字 → 開始 → 地圖、卡片都是那個語言
    //     e. 在房間玩到一半回地圖、換語言、繼續：彈系／圈圈系都接著同一份進度玩（同一個狀態物件、發射數不變），卡片與房間上方的字換成新語言
    //     f. 豆腐字（□）：11 種語言三本字典裡的每一個字母／漢字／全形標點，用頁面字型和畫布那串字型排出來，問瀏覽器（CDP）實際是哪一套字型畫的：
    //        不可以掉到最後備援的字型（這個容器是 Unifont，畫出來是點陣字或方框）；先確認抓得到：只有 Unifont 有的 Garay 字母要被抓到、A 不會。只量得到這個容器裝的字型，真機見 history
    //     g. 換行規則（JF.wrap／GL.wrap＝房間說明字用的那一支）：中日文避頭尾（「。、！？ー」不在行首、「（「」不在行尾）、字一個都沒掉、每行不超過寬度；
    //        很窄（一行兩三個字）往回拉也救不了的時候，把那個字掛在行尾（稍微超出、wrapFit 會縮字）；其他語言（含韓文）跟 0.15.0 的「在空白斷」一字不差
    //     h. 連換 30 次語言（「新島！」慶祝字正在播）再用真的點選換一次：最後一個語言贏——畫面、存檔、兩種島、慶祝字都是它，選單只有一個打勾，沒有錯誤
    //     i. 280／300 寬 × ★10／★99 × 11 種語言：頂端按鈕 ≥44、在畫面裡、不重疊、星星路的數字沒被切（0.14.0 的「280 寬中文 ★10 以上聲音鈕跑出右邊 1～12 px」）
    {
      const FMT=(s,...a)=>s.replace(/\{(\d)\}/g,(_,i)=>a[+i]);
      const PATS=d=>Object.values(d).map(v=>new RegExp('^'+v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\\\{\d\\\}/g,'\\d+')+'$'));
      const DICTS=p=>p.evaluate(()=>({hub:JI.i18n.dict,fling:JI.i18n.isles.fling,loop:JI.i18n.isles.loop,langs:JI.i18n.langs}));
      const HUD36=()=>{const W=innerWidth,bad=[],bs=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent),R=bs.map(e=>[e.id,e.getBoundingClientRect()]);
        for(const [id,r] of R){if(r.width<43.5||r.height<43.5)bad.push('small '+id);if(r.left<-0.5||r.right>W+0.5||r.top<-0.5)bad.push('out '+id+' '+Math.round(r.right));}
        for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const A=R[i][1],C=R[j][1];if(A.left<C.right-1&&C.left<A.right-1&&A.top<C.bottom-1&&C.top<A.bottom-1)bad.push('overlap '+R[i][0]+'/'+R[j][0]);}
        const rb=document.getElementById('bRoad');if(rb.scrollWidth>rb.clientWidth+1)bad.push('road clipped');
        return {bad,ids:bs.map(e=>e.id).join(),rN:document.getElementById('rN').textContent,hud2:JI.layout.hud2};};

      await safe('36a storage blocked: the language menu still works for this visit',async()=>{
        const R={};
        for(const [nm,init] of [['all',"Storage.prototype.getItem=function(){throw new Error('blocked')};Storage.prototype.setItem=function(){throw new Error('blocked')};"],
                                ['write',"if(/index\\.html$/.test(location.pathname)){Storage.prototype.setItem=function(){throw new DOMException('no','QuotaExceededError')};}"]]){
          const p=await open(b,{width:390,height:844},'',{init});const D=await DICTS(p);
          const t=await pickLang(p,'ja','#bLangT');const play=await p.textContent('#bPlay');
          await p.click('#bPlay');await toMapReady(p);const m=await pickLang(p,'ko');const go=await p.textContent('#cGo');
          await p.reload();await poll(p,()=>!!window.JI);const after=await p.evaluate(()=>({lang:document.documentElement.lang,play:document.getElementById('bPlay').textContent}));
          R[nm]={ok:!!t&&play===D.hub.ja.play&&!!m&&PATS({a:D.hub.ko.go,b:D.hub.ko.cont}).some(r=>r.test(go))&&after.lang==='en'&&after.play===D.hub.en.play&&p._errs.length===0,play,go,after,errs:p._errs.slice(0,2)};
          await p.context().close();}
        ok(R.all.ok&&R.write.ok,'36a localStorage fully blocked / write-blocked: the title and map language menus still switch (Japanese, then Korean) with no errors; after a reload it is English again (nothing could be saved)',J1(R));
      });

      await safe('36b odd ?lang= and odd saved values',async()=>{
        const CASES=[['?lang=ZH-HANT',null,'zh-Hant'],['?lang=pt_br',null,'pt-BR'],['?lang=%20ja%20',null,'ja'],['?lang=en&lang=ja',null,'en'],['?lang=ja&lang=en',null,'ja'],
          ['?lang=__proto__',null,'en'],['?lang=constructor',null,'en'],['?lang=toString',null,'en'],['?lang=hasOwnProperty','ja','en'],['?lang=','ja','ja'],['?lang=%E6%97%A5','ko','en'],
          ['','__proto__','en'],['','constructor','en'],['','ZH-hant','zh-Hant'],['',' ko ','ko'],['','pt_BR','pt-BR'],['','zh','en'],['','zh-TW','en'],['','pt','en'],['','{"lang":"ja"}','en'],['','null','en'],['','','en']];
        const R=[];
        for(const [q,saved,want] of CASES){const p=await open(b,{width:390,height:844},q,saved===null?{}:{seed:{'jfgame.lang':saved}});
          const s=await p.evaluate(()=>({html:document.documentElement.lang,lang:JI.i18n.lang,play:document.getElementById('bPlay').textContent,title:document.title,ls:localStorage.getItem('jfgame.lang'),
            on:[...document.querySelectorAll('#lgList button.on')].map(e=>e.dataset.lang).join()}));
          const D=await DICTS(p);
          R.push({q,saved,want,...s,ok:s.html===want&&s.lang===want&&s.play===D.hub[want].play&&s.title===D.hub[want].title&&s.ls===saved&&s.on===want&&p._errs.length===0,errs:p._errs.slice(0,1)});
          await p.context().close();}
        ok(R.every(x=>x.ok),`36b ${CASES.length} odd ?lang= / saved values: case, _ and spaces do not matter; the first ?lang= wins; __proto__ / constructor / toString / zh / zh-TW / pt / JSON / empty → English; an empty ?lang= is ignored (the save is used); an unknown ?lang= → English (as in 0.15.0); the save is never rewritten on boot`,
          J1(R.filter(x=>!x.ok).slice(0,4)));
      });

      await safe('36c rotate with the menu open',async()=>{
        const p=await open(b,{width:390,height:844},'',{});await p.click('#bPlay');await toMapReady(p);
        await p.click('#bLang');await poll(p,()=>JI.i18n.open);
        const BOX=()=>{const box=document.querySelector('#lgm .box'),B=box.getBoundingClientRect(),bad=[],bs=[...document.querySelectorAll('#lgList button'),document.getElementById('lgClose')];
          if(B.left<-0.5||B.top<-0.5||B.right>innerWidth+0.5||B.bottom>innerHeight+0.5)bad.push('box out');
          for(const e of bs){const n=e.dataset.lang||e.id;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),b2=box.getBoundingClientRect();
            if(r.width<44||r.height<44)bad.push('small '+n);if(e.scrollWidth>e.clientWidth+1)bad.push('clipped '+n);
            if(r.left<b2.left-0.5||r.right>b2.right+0.5||r.top<b2.top-0.5||r.bottom>b2.bottom+0.5||r.top<-0.5||r.bottom>innerHeight+0.5)bad.push('not reachable '+n);}
          box.scrollTop=0;
          return {bad,cols:getComputedStyle(document.getElementById('lgList')).gridTemplateColumns.split(' ').filter(Boolean).length,wide:document.body.classList.contains('wide'),open:JI.i18n.open,W:innerWidth};};
        const a=await p.evaluate(BOX);
        await p.setViewportSize({width:844,height:390});await poll(p,()=>innerWidth===844&&document.body.classList.contains('wide'));await frames(p,2);const c=await p.evaluate(BOX);
        await p.click('#lgList button[data-lang="fr"]');const fr=await poll(p,()=>!JI.i18n.open&&document.documentElement.lang==='fr');
        await p.click('#bLang');await poll(p,()=>JI.i18n.open);
        await p.setViewportSize({width:390,height:844});await poll(p,()=>innerWidth===390&&!document.body.classList.contains('wide'));await frames(p,2);const d=await p.evaluate(BOX);
        await p.keyboard.press('Escape');const esc=await poll(p,()=>!JI.i18n.open&&document.activeElement&&document.activeElement.id==='bLang'&&document.documentElement.lang==='fr');
        ok(a.open&&!a.bad.length&&a.cols===2&&c.open&&c.wide&&!c.bad.length&&c.cols===4&&!!fr&&d.open&&!d.bad.length&&d.cols===2&&!!esc&&p._errs.length===0,
          '36c the menu stays open through a rotation (portrait 2 columns → landscape 4 columns → portrait): the panel fits and every language is ≥44, not cut, reachable; picking French after the turn works; Esc still closes it',J1({a,c,fr:!!fr,d,esc:!!esc,errs:p._errs.slice(0,2)}));
      });

      await safe('36d title menu blocks Play',async()=>{
        const p=await open(b,{width:390,height:844},'',{});const D=await DICTS(p);
        await p.click('#bLangT');await poll(p,()=>JI.i18n.open);
        const blk=await p.evaluate(()=>{const r=document.getElementById('bPlay').getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
          return {inert:document.getElementById('ovStart').inert,hit:!!(e&&e.closest('#lgm')),x:r.left+r.width/2,y:r.top+r.height/2};});
        const tabs=[];for(let i=0;i<14;i++){await p.keyboard.press('Tab');tabs.push(await p.evaluate(()=>{const a=document.activeElement;return !a||a===document.body?'body':a.closest('#lgm')?'lgm':a.id;}));}
        await p.mouse.click(blk.x,blk.y);await frames(p,3);const after=await p.evaluate(()=>({flow:JI.flow,open:JI.i18n.open,lang:document.documentElement.lang}));
        if(after.open){await p.keyboard.press('Escape');await poll(p,()=>!JI.i18n.open);}   // 點到的是面板（不是外面）：選單還開著，用 Esc 關
        const t=await pickLang(p,'es','#bLangT');
        const title=await p.evaluate(()=>({h:document.getElementById('tTitle').textContent,sub:document.getElementById('tSub').textContent,play:document.getElementById('bPlay').textContent,name:document.getElementById('bLangTN').textContent,focus:document.activeElement&&document.activeElement.id}));
        await p.click('#bPlay');await toMapReady(p);
        const map=await p.evaluate(()=>({name:document.getElementById('cName').textContent,go:document.getElementById('cGo').textContent,c:document.getElementById('bLangC').textContent,html:document.documentElement.lang}));
        ok(blk.inert&&blk.hit&&tabs.every(x=>x==='lgm'||x==='body')&&after.flow==='title'&&!!t&&title.sub===D.hub.es.sub&&title.play===D.hub.es.play&&title.name==='Español'&&title.focus==='bLangT'&&
          map.name===D.hub.es.fling&&PATS({a:D.hub.es.go,b:D.hub.es.cont}).some(r=>r.test(map.go))&&map.c==='ES'&&map.html==='es'&&p._errs.length===0,
          '36d title screen: with the language menu open, Play cannot be reached (inert, Tab stays in the menu, a tap where Play was lands on the menu — still on the title); pick Español → the title, then the map and card, are in Spanish',
          J1({blk,tabs,after,title,map,errs:p._errs.slice(0,2)}));
      });

      for(const [isle,lang] of [['fling','de'],['loop','ja']])
        await safe(`36e paused ${isle} room, switch to ${lang}`,async()=>{
          const p=await open(b,{width:412,height:915},'',{seed:{...S0,'jfgame.hub':JSON.stringify({...JSON.parse(S0['jfgame.hub']),unlocked:{loop:1}})}});const D=await DICTS(p);await p.click('#bPlay');await toMapReady(p);
          if(isle!=='fling')await hop(p,isle);
          await p.click('#cGo');
          let s0;
          if(isle==='fling'){await poll(p,()=>JI.cur==='fling'&&JF.state.mode==='stuck');await p.evaluate(()=>JF.shoot(...{r1:[272,0.9],r2:[296,0.78],r3:[284,0.72],r4:[272,0.78],b1:[0,0.24],b2:[219,0.96]}[JF.key]));await waitRest(p);
            s0=await p.evaluate(()=>{JF.state.__m36=7;return {room:JF.room,n:JF.state.launches};});}
          else{await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');await p.evaluate(()=>GL.advance(1));s0=await p.evaluate(()=>{GL.state.__m36=7;return {room:GL.room,n:GL.loops};});}
          await p.click('#bMap');await toMapReady(p);
          const t=await pickLang(p,lang);const go=await p.textContent('#cGo');
          await p.click('#cGo');
          const s1=await poll(p,isle=>{if(JI.flow!=='isle'||JI.cur!==isle||!document.body.classList.contains('isle'))return null;const E=isle==='fling'?JF:GL;if(isle==='fling'?JF.flow==='won':E.flow!=='play')return null;
            return {m:E.state.__m36,room:E.room,n:isle==='fling'?E.state.launches:E.loops,hRoom:document.getElementById('hRoom').textContent,hStatus:document.getElementById('hStatus').textContent,lang:E.lang};},isle);
          const ID=D[isle][lang],room=s0.room+1,n=6;
          const okHud=!!s1&&s1.hRoom===FMT(ID.room,room,n)&&PATS(ID).some(r=>r.test(s1.hStatus))&&s1.lang===lang;
          ok(!!t&&go===FMT(D.hub[lang].cont,room)&&(isle!=='fling'||s0.n===1)&&!!s1&&s1.m===7&&s1.room===s0.room&&s1.n===s0.n&&okHud&&p._errs.length===0,
            `36e ${isle}: leave a room halfway, switch the language to ${lang} on the map, "Continue" → the same room state comes back (same state object, same ${isle==='fling'?'throw':'loop'} count ${s0.n}) and the card and the room's top bar are in the new language`,
            J1({s0,go,s1,errs:p._errs.slice(0,2)}));
        });

      await safe('36f no tofu: every character has a real font',async()=>{
        const p=await open(b,{width:390,height:844},'',{});
        const cdp=await p.context().newCDPSession(p);await cdp.send('DOM.enable');await cdp.send('CSS.enable');
        // 每種語言兩塊字：頁面字型（跟著 lang 的 CSS）與畫布那串字型（JI.i18n.fonts），內容＝三本字典裡所有的字母／漢字／全形標點；
        // 對照組：Garay 字母（Unicode 16）這個容器只有最後備援的 Unifont 有 → 一定要被抓到；A 不會
        const langs=await p.evaluate(()=>{const D=JI.i18n.dict,I=JI.i18n.isles,out=[];
          const add=(id,s,l,font)=>{const e=document.createElement('div');e.id=id;if(l)e.lang=l;if(font)e.style.font=font;e.textContent=s;document.body.append(e);};
          for(const l of JI.i18n.langs){const chars=new Set();for(const d of [D[l],I.fling[l],I.loop[l]])for(const v of Object.values(d))for(const ch of v)if(/[\p{L}\p{N}]/u.test(ch)||/[\u3000-\u303f\uff00-\uffef]/u.test(ch))chars.add(ch);
            const s=[...chars].join('');add('tfdom-'+l,s,l,'');add('tfcv-'+l,s,l,'900 20px '+(JI.i18n.fonts[l]||'ui-rounded,system-ui,sans-serif'));out.push([l,[...chars].length]);}
          add('tfprobe','\u{10D40}\u{10D41}','','');add('tfa','A','','');return out;});
        const {root}=await cdp.send('DOM.getDocument',{depth:0});
        const FONTS=async sel=>{const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:sel});const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});return fonts.map(f=>f.familyName+'×'+f.glyphCount);};
        const LAST=/unifont|last ?resort/i,R={};
        for(const [l,n] of langs){const dom=await FONTS('#tfdom-'+l),cv=await FONTS('#tfcv-'+l),bad=[];
          if([...dom,...cv].some(f=>LAST.test(f))){   // 有字掉到最後備援：一個字一個字找出是哪幾個
            const k=await p.evaluate(l=>{const e=document.getElementById('tfcv-'+l),s=[...e.textContent];e.textContent='';for(const ch of s){const x=document.createElement('span');x.textContent=ch;e.append(x);}return s;},l);
            for(let i=0;i<k.length;i++)if((await FONTS(`#tfcv-${l} > span:nth-child(${i+1})`)).some(f=>LAST.test(f)))bad.push(k[i]);}
          R[l]={n,dom:dom.join(),cv:cv.join(),bad:bad.join('')};}
        const probe=await FONTS('#tfprobe'),a=await FONTS('#tfa');
        ok(langs.length===11&&langs.every(([l,n])=>n>20&&!LAST.test(R[l].dom+R[l].cv))&&probe.some(f=>LAST.test(f))&&!a.some(f=>LAST.test(f))&&p._errs.length===0,
          '36f no tofu: every letter / CJK character / full-width mark of the 11 languages × 3 dictionaries is drawn by a real font, both with the page fonts and with the canvas font list (none falls back to the last-resort font; the check does catch a Garay letter that only the last-resort font has) — this container\'s fonts only',
          J1({R,probe,a}));
      });

      await safe('36g line breaking rules',async()=>{
        const p=await open(b,{width:390,height:844},'',{});const langs=(await DICTS(p)).langs,R={};
        for(const l of langs){await p.evaluate(l=>{JI.openLang();JI.pickLang(l);},l);await poll(p,l=>JF.lang===l&&GL.lang===l,l);
          R[l]=await p.evaluate(l=>{const NOHEAD=/^[、。，．・：；！？!?,.:;)\]}）」』】〉》〕…ー～ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ%％]/u,NOTAIL=/[（「『【〈《〔(\[{]$/u;
            const c=document.createElement('canvas').getContext('2d'),bad=[];let n=0,lines=0,multi=0;
            const old=(s,maxW)=>{const words=s.split(' '),out=[];let line='';for(const w of words){const t=line?line+' '+w:w;if(c.measureText(t).width>maxW&&line){out.push(line);line=w;}else line=t;}if(line)out.push(line);return out;};
            const strs=[];for(const d of [JI.i18n.dict[l],JI.i18n.isles.fling[l],JI.i18n.isles.loop[l]])for(const v of Object.values(d))if(v.length>=6)strs.push(v);
            for(const [E,nm] of [[JF,'JF'],[GL,'GL']])for(const px of [14,16,20])for(const maxW of [60,90,120,160,220,300]){c.font=`800 ${px}px ${E.font()}`;
              for(const s of strs){const L=E.wrap(s,maxW,px),id=nm+' '+px+'/'+maxW+' '+s.slice(0,14);n++;lines+=L.length;if(L.length>1)multi++;
                if(/^(zh|ja)/.test(l)){
                  if(L.join('').replace(/\s/g,'')!==s.replace(/\s/g,''))bad.push('lost: '+id);
                  L.forEach((x,i)=>{if(i>0&&NOHEAD.test(x))bad.push('head "'+x.slice(0,2)+'": '+id);if(i<L.length-1&&NOTAIL.test(x))bad.push('tail "'+x.slice(-2)+'": '+id);
                    const y=x.replace(/[、。，．・：；！？!?,.:;)\]}）」』】〉》〕…ー～ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ%％]+$/u,'');   // 掛在行尾的「。ー」可以稍微超出（不讓它當行首）
                    if(c.measureText(y).width>maxW+0.5&&(y.match(/[A-Za-z0-9]+|[\s\S]/gu)||[]).length>2)bad.push('wide '+Math.round(c.measureText(x).width)+': '+id);});
                }else if(JSON.stringify(L)!==JSON.stringify(old(s,maxW)))bad.push('differs from 0.15.0: '+id);}}
            return {n,lines,multi,bad:bad.slice(0,6),nb:bad.length};},l);}
        ok(langs.every(l=>R[l].nb===0&&R[l].multi>50)&&p._errs.length===0,
          '36g line breaking (the room hint wrapper, fling and loop): Chinese / Japanese never start a line with 。、！？ー… or end one with （「, lose no character and stay within the width; every other language (Korean included) breaks exactly like 0.15.0 (at spaces)',
          J1(Object.fromEntries(langs.map(l=>[l,R[l].nb?R[l]:R[l].n+' wraps, '+R[l].multi+' multi-line']))));
      });

      await safe('36h rapid switching during a celebration',async()=>{
        // ★108、糖管島以後的四座島一間都沒玩過、紀錄只看過 6 座島的地圖 → 一打開地圖就播「新島！」；0.23.0：打開語言選單就收掉、換完語言也不會再冒出來
        const CS=(()=>{const s=MKS({fling:[3,3,3,3,3,3],wind:[3,3,3,3,3,3],door:[3,3,3,3,3,3],cookie:[3,3,3,3,3,3],loop:[3,3,3,3,3,3],drift:[3,3,3,3,3,3]},{at:'drift'}),h=JSON.parse(s['jfgame.hub']);h.mapN=6;delete h.g;h.unlocked={wind:1,door:1,cookie:1,drift:1};s['jfgame.hub']=J1(h);return s;})();
        const p=await open(b,{width:412,height:915},'',{seed:CS});const D=await DICTS(p);await p.click('#bPlay');await toMapReady(p);
        const c0=await poll(p,()=>JI.cele&&JI.celeDraw&&JI.celeDraw.txt);
        const seq=await p.evaluate(L=>{const got=[];for(let i=0;i<30;i++){const l=L[(i*7+3)%L.length];JI.openLang();JI.pickLang(l);got.push(document.documentElement.lang===l&&!JI.i18n.open);}return got.every(Boolean);},D.langs);
        const t=await pickLang(p,'ru');
        await frames(p,4);const c1=await p.evaluate(()=>({cele:!!JI.cele,fx:document.getElementById('fx').classList.contains('hide'),dots:JI.fresh.length}));
        const s=await p.evaluate(()=>({html:document.documentElement.lang,ls:localStorage.getItem('jfgame.lang'),jf:JF.lang,gl:GL.lang,title:document.title,on:[...document.querySelectorAll('#lgList button.on')].map(e=>e.dataset.lang).join(),
          pressed:[...document.querySelectorAll('#lgList button[aria-pressed="true"]')].length,c:document.getElementById('bLangC').textContent,go:document.getElementById('cGo').textContent,
          hb:document.getElementById('bRoad').getBoundingClientRect().bottom,font:JI.i18n.font()}));
        ok(c0===D.hub.en.opened&&seq&&!!t&&!c1.cele&&c1.fx&&c1.dots===4&&s.html==='ru'&&s.ls==='ru'&&s.jf==='ru'&&s.gl==='ru'&&s.title===D.hub.ru.title&&s.on==='ru'&&s.pressed===1&&s.c==='RU'&&
          s.go===D.hub.ru.pipe+' →'&&p._errs.length===0,
          '36h 30 language switches in a row while "New island!" plays, then one real tap on Русский: the last one wins everywhere — page, save, both island engines; opening the menu ended the celebration and it does not come back (four new islands keep their red dots); one tick in the menu; no errors',
          J1({c0,seq,c1,s,errs:p._errs.slice(0,2)}));
      });

      await safe('36i top bar at 280 / 300 with ★10 / ★99',async()=>{
        const SEEDS={10:MKS({fling:[3,3,3,1,0,0]}),99:MKS({fling:[3,3,3,3,3,3],wind:[3,3,3,3,3,3],door:[3,3,3,3,3,3],cookie:[3,3,3,3,3,3],loop:[3,3,3,3,3,3],pipe:[3,3,3,0,0,0]})};
        const bad=[],rows={};let n=0;
        for(const st of [10,99])for(const lang of ['en','zh-Hant','zh-Hans','ja','ko','de','fr','es','it','pt-BR','ru']){
          const p=await open(b,{width:280,height:653},'?lang='+lang,{seed:SEEDS[st]});await p.click('#bPlay');await toMapReady(p);await frames(p,2);
          for(const w of [280,300]){if(w!==280){await p.setViewportSize({width:w,height:653});await poll(p,w=>innerWidth===w,w);await frames(p,2);}
            const h=await p.evaluate(HUD36);n++;rows[st+' '+w]=(rows[st+' '+w]||'')+(h.hud2?1:0);
            if(h.bad.length||h.rN!==`★ ${st}/180`||h.ids!=='bRoad,bSet,bLang,bSnd')bad.push(`${lang} ★${st} ${w}: ${h.bad.join(';')} ${h.rN} ${h.ids}`);}
          if(p._errs.length)bad.push(lang+' errs '+p._errs[0]);await p.context().close();}
        ok(n===44&&!bad.length&&Object.values(rows).every(r=>/^(0+|1+)$/.test(r)),
          '36i 280 / 300 px × ★10 / ★99 × 11 languages (44 screens): top-bar buttons ≥44, on screen, not overlapping, the Star Road count not cut, and the gear row does not depend on the language',J1({bad:bad.slice(0,6),rows}));
      });
    }
  }

  // 33) 跳島落地的 stick 先排進急件的邊角（jelly 0.15.1，音樂組做的時候叫 0.13.1；主要的驗收在 islands 第 39 節）
  //     a. 音效關著跳島：prep 什麼都不排（急件清單 0）、落地一個音都不放、沒有錯誤；打開音效再跳一次，落地當場算 0 個音
  //     b. 剛落地馬上又跳（第二次落地離第一次 ≤ 2 秒＝climbTone 的 climb 還沒歸零，木琴往上一格）：第二次落地也當場算 0 個音（prep 也放了「現在的 climb 那一格」）
  //     c. 從圈圈島跳回彈系島（彈系引擎停著＝hold，醒來的第一格就換歌：pendNow 那條路；開機那一批一直停著）：落地當場算 0 個音
  //     b、c 的規則跟第 39 節 b 一樣：急件清單清空了還得當場算＝猜錯（不管 CPU）；整台機器 CPU 滿了、落地時急件還沒算完，或落地比要求晚 1.25 秒以上（掉幀太多）才只記錄。
  //       b 的兩次落地隔超過 2 秒＝沒測到 climb：CPU 沒滿時算紅（測試自己沒做到它說的事），CPU 滿了只記錄
  {
    const CPU=()=>{try{const a=fs.readFileSync('/proc/stat','utf8').split('\n')[0].trim().split(/\s+/).slice(1,9).map(Number);return {idle:a[3]+a[4],total:a.reduce((x,y)=>x+y,0)};}catch(e){return null;}};
    const BUSY=(a,b)=>{if(!a||!b||b.total<=a.total)return false;return (b.idle-a.idle)/(b.total-a.total)<0.25;};   // 同 islands 的 PRE_BUSY：4 核加起來閒置 < 25%
    const HUB33=at=>JSON.stringify({v:1,at,opened:1,pick:['fling'],hops:0,cleared:{},mapN:10,unlocked:{wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1}});
    const P33=`(()=>{const W=window,R=W.__p33={st:[],sx:[],pr:[],cur:false};
      const os=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(w,...a){try{R.ac=this.context;if(R.cur&&this.buffer)R.st.push(this.buffer.length);}catch(e){}return os.call(this,w,...a);};
      let A=null;Object.defineProperty(W,'JFAUDIO',{configurable:true,get(){return A;},set(v){A=v;
        const sx=A.sfx;A.sfx=function(n){const s0=A.stats(),d0=s0&&s0.warm?s0.warm.demand:0,k=R.st.length,c0=R.ac?R.ac.currentTime:null;R.cur=n==='stick';
          try{return sx.apply(this,arguments);}finally{R.cur=false;if(n==='stick'){const s1=A.stats();R.sx.push({dem:s1.warm.demand-d0,uj:s1.warm.uj,c0,starts:R.st.length-k});}}};
        if(A.prep){const pr=A.prep;A.prep=function(n,s){try{return pr.apply(this,arguments);}finally{const st=A.stats();R.pr.push({n,uj:st&&st.warm?st.warm.uj:null,c0:R.ac?R.ac.currentTime:null});}};}}});})();`;
    const J=o=>JSON.stringify(o);
    const verdict=(L,q,busy)=>{const hopS=L&&q&&L.c0!==null&&q.c0!==null?+(L.c0-q.c0).toFixed(3):null;return {dem:L&&L.dem,uj:L&&L.uj,hopS,busy,pass:!!L&&!!q&&(L.dem===0||busy&&L.uj>0||hopS>1.25)};};
    const landN=(p,n)=>poll(p,n=>__p33.sx.length>=n?__p33.sx[n-1]:null,n,15000);
    // a. 音效關著
    {const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB33('loop')},init:P33});await p.click('#bPlay');await toMapReady(p);
      await vol(p,'vSfx',0);const off=await p.evaluate(()=>JFAUDIO.stats()?JFAUDIO.stats().sfxOn:JI.snd.now.s>0);
      await hop(p,'wind');const L1=await landN(p,1);const pr1=await p.evaluate(()=>__p33.pr.slice());
      await vol(p,'vSfx',100);const c0=CPU();await hop(p,'door');const L2=await landN(p,2);const busy=BUSY(c0,CPU());const pr=await p.evaluate(()=>__p33.pr.slice());
      const q1=pr1.find(x=>x.n==='stick'),V=verdict(L2,pr.filter(x=>x.n==='stick')[1],busy);
      ok(off===false&&!!L1&&L1.starts===0&&L1.dem===0&&(!q1||q1.uj===0)&&V.pass&&p._errs.length===0,
        '33a hopping with sound effects off queues nothing and the landing is silent; after turning them back on, the next landing renders nothing on demand',J({off,L1,prep1:q1,second:V,errs:p._errs}));
      await p.context().close();}
    // b. 剛落地馬上又跳
    {const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB33('loop')},init:P33});await p.click('#bPlay');await toMapReady(p);
      const c0=CPU();await hop(p,'wind');const L1=await landN(p,1);await hop(p,'door');const L2=await landN(p,2);const busy=BUSY(c0,CPU());const pr=await p.evaluate(()=>__p33.pr.filter(x=>x.n==='stick'));
      const gap=L1&&L2&&L1.c0!==null&&L2.c0!==null?+(L2.c0-L1.c0).toFixed(3):null,V1=verdict(L1,pr[0],busy),V2=verdict(L2,pr[1],busy);
      ok(V1.pass&&V2.pass&&gap!==null&&(gap<=2||busy)&&p._errs.length===0,'33b hopping again right after landing (marimba one step up): the second landing also renders nothing on demand',J({gap,first:V1,second:V2,errs:p._errs}));
      await p.context().close();}
    // c. 從圈圈島跳回彈系島（彈系引擎停著）
    {const p=await open(b,{width:412,height:915},'',{seed:{'jfgame.hub':HUB33('fling')},init:P33});await p.evaluate(()=>JFAUDIO.busy(true));   // 開機那一批停著
      await p.click('#bPlay');await toMapReady(p);await poll(p,()=>{const s=JFAUDIO.stats();return s&&s.bars>=1;},null,8000);
      await hop(p,'loop');await poll(p,()=>JI.flow==='map'&&JI.at==='loop',null,8000);await p.evaluate(()=>JFAUDIO.busy(true));   // 落地時 hub 會 busy(false)：再停一次
      const held=await p.evaluate(()=>({held:JFAUDIO.held,state:JFAUDIO.stats().state}));
      const c0=CPU();await hop(p,'wind');const L=await landN(p,1);const busy=BUSY(c0,CPU());const pr=await p.evaluate(()=>__p33.pr.filter(x=>x.n==='stick'));
      const V=verdict(L,pr[pr.length-1],busy);
      ok(held.held&&V.pass&&!!L&&L.starts===3&&p._errs.length===0,'33c hopping back from a loop-type island (fling-type engine on hold, the song switches on its first beat after waking): the landing renders nothing on demand',J({held,landing:V,starts:L&&L.starts,errs:p._errs}));
      await p.context().close();}
  }

  // 40) 地圖的底圖用 CPU 畫、房間的用顯示卡畫（0.27.0）：十座島的底圖以前塞在同一格給顯示卡畫，Android 模擬器上卡 4～6 秒。這裡沒有顯示卡，量不到時間（量法在 tools/gpu_first.js）→ 釘住原因：
  //     a. Chrome 系核心（Android App 就是）：地圖、海是 CPU 畫的，畫完、換大小、換橫向之後還是；房間的底圖不是（換成 CPU 沒有比較快）
  //     b. 不是 Chrome 系（iPhone 的 Safari）：維持原本的畫法
  //     c. 地圖平常不重畫底圖：捲動、放著都不會多畫
  //     d. 顯示卡第一次用到的畫法要編譯：標題畫面上從第 13 格起、隔一格替它暖一座島（太早或太密會疊在標題的第一格上，打開變慢）、十座島都暖過就收掉、畫面左上角（小畫布疊的地方）看不出來。不是 Chrome 系的不做
  {
    const soft=p=>p.evaluate(()=>[...JI.soft,JF.soft,GL.soft]);
    {const p=await open(b,{width:412,height:863},'?dev=1');await p.click('#bPlay');await toMapReady(p);const s0=await soft(p),b0=(await p.evaluate(()=>JI.cam)).builds;
      await p.evaluate(()=>JI.camTo(1e4));await frames(p,20);await p.evaluate(()=>JI.camTo(0));await frames(p,20);const b1=(await p.evaluate(()=>JI.cam)).builds;
      await p.setViewportSize({width:863,height:412});await poll(p,()=>innerWidth===863);await frames(p,3);const s1=await soft(p),b2=(await p.evaluate(()=>JI.cam)).builds;
      await p.evaluate(()=>JI.devEnter('fling',0));await frames(p,5);const s2=await soft(p);await p.evaluate(()=>JI.toMap());await toMapReady(p);await p.evaluate(()=>JI.devEnter('loop',0));await frames(p,5);const s3=await soft(p);
      ok([s0,s1,s2,s3].every(s=>s.join()==='true,true,false,false')&&p._errs.length===0,'40a Chrome engine: the map and sea layers are painted by the CPU, also after turning the phone and visiting rooms; room backgrounds are not',JSON.stringify({s0,s1,s2,s3,errs:p._errs}));
      ok(b1===b0&&b2>b0,'40c scrolling the map does not repaint them; a new screen size does',JSON.stringify({b0,b1,b2}));await p.context().close();}
    {const c=await b.newContext({viewport:{width:412,height:863}}),p=await c.newPage(),er=[];p.on('pageerror',e=>er.push(String(e)));
      await p.addInitScript(()=>{const W=window.__w=[];(function f(){if(window.JI){const d=document.getElementById('cv').getContext('2d').getImageData(0,0,2,2).data;W.push([JI.warm.n,d.join(),JI.warm.f]);}if(W.length<60)requestAnimationFrame(f);})();});
      await p.goto(HTML);const W=await poll(p,()=>window.__w.length>=60&&window.__w,null,30000),end=await p.evaluate(()=>JI.warm);
      const seq=(W||[]).map(x=>x[0]),step=Math.max(...seq.slice(1).map((v,i)=>v-seq[i])),two=Math.max(...seq.slice(2).map((v,i)=>v-seq[i])),at=((W||[]).find(x=>x[0]>0)||[])[2],mid=new Set((W||[]).filter(x=>/255$/.test(x[1])).map(x=>x[1]));
      ok(!!W&&seq[0]===0&&seq[seq.length-1]===10&&step===1&&two===1&&at>=13&&!end.left&&mid.size===1&&!er.length,'40d the graphics chip meets one island every second frame, from the 13th frame on (first use has to be compiled; earlier or faster makes opening slower), all ten, then the small canvas is gone; nothing of it shows in the corner',JSON.stringify({seq:seq.slice(0,40).join(''),step,two,at,end,corner:[...mid],er}));await c.close();}
    {const c=await b.newContext({viewport:{width:412,height:863},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'}),p=await c.newPage(),er=[];p.on('pageerror',e=>er.push(String(e)));
      await p.goto(HTML);await poll(p,()=>!!window.JI&&!!window.JF&&!!window.GL);await frames(p,3);await frames(p,40);const s=await soft(p),wm=await p.evaluate(()=>JI.warm.n);
      ok(s.length===4&&!s.some(Boolean)&&wm===0&&!er.length,'40b not a Chrome engine (iPhone Safari): painted the way it was before',JSON.stringify({s,wm,er}));await c.close();}
  }

  // 41) 按久一點也算按（0.28.3）：手機把「按著不放」當成長按（contextmenu），放手不送 click → 以前按鈕沒反應。桌面瀏覽器不會自己產生長按，所以這裡自己送 contextmenu；
  //     真的長按在 Android 模擬器上驗（native-jelly/tools/test_device.js 的 9e）
  //     手指是真的（CDP）→ 桌面版放手後真的 click 還是會來，正好驗「補過的那一下，真的 click 又來了要吃掉」（不然音效開關會連切兩次）
  {
    const p=await open(b,{width:412,height:915},'',{touch:true,mobile:true,unlock:true}),cdp=await p.context().newCDPSession(p),T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
    await p.evaluate(()=>{window.__c=[];addEventListener('click',e=>__c.push([(e.target.closest&&e.target.closest('button')||e.target).id,e.isTrusted]),true);});
    const mid=id=>p.evaluate(id=>{const r=document.getElementById(id).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,id:1};},id);
    // press：按下去 →（long）系統說這是長按 →（to）滑到別的地方 → 放手。回傳這段時間到了哪些 click
    const press=async(id,o)=>{o=o||{};const q=await mid(id);await p.evaluate(()=>{__c.length=0;});await T('touchStart',[q]);if(o.long)await p.evaluate(id=>document.getElementById(id).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true})),id);
      if(o.to)for(let k=1;k<=6;k++)await T('touchMove',[{x:q.x+o.to[0]*k/6,y:q.y+o.to[1]*k/6,id:1}]);await T(o.cancel?'touchCancel':'touchEnd',[]);await p.waitForTimeout(120);await frames(p,2);return p.evaluate(()=>__c.slice());};
    const st=await press('bPlay',{long:true}),fl=await poll(p,()=>JI.flow==='map'),op=await p.evaluate(()=>JSON.parse(localStorage.getItem('jfgame.hub')).opened);
    ok(fl&&op===1&&st.filter(c=>!c[1]).length===1&&p._errs.length===0,'41a Start held down for long (the phone calls it a long press and sends no click): the map opens, once',JSON.stringify({st,op,errs:p._errs}));
    await p.click('#bSnd');const mu=()=>p.evaluate(()=>JI.snd.silent),m0=await mu();const v1=await press('vAll',{long:true}),m1=await mu(),v2=await press('vAll'),m2=await mu(),v3=await press('vAll',{long:true}),m3=await mu();
    ok(m0===false&&m1===true&&m2===false&&m3===true,'41b the sound switch: one long press switches it once even if the real click arrives late; the normal tap right after still counts',JSON.stringify({m0,m1,m2,m3,v1,v2,v3}));
    if(await mu())await press('vAll');await press('vClose',{long:true});ok(await p.evaluate(()=>document.getElementById('snd').classList.contains('hide'))&&!(await mu()),'41b closing the sound panel with a long press');
    // 不該補的：滑到按鈕外面才放手、系統中途取消、按下去時按鈕還不能按（失敗面板剛跳出來的 0.3 秒就是這樣）、滑鼠右鍵
    const syn=(id,o)=>p.evaluate(([id,o])=>{const b=document.getElementById(id),r=b.getBoundingClientRect(),E=(t,x)=>b.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,isPrimary:true,pointerId:9,pointerType:o.type||'touch',button:o.type==='mouse'?2:0,clientX:r.left+r.width/2+(x||0),clientY:r.top+r.height/2}));
      let n=0;const h=()=>n++;b.addEventListener('click',h);if(o.dis)b.disabled=true;E('pointerdown');if(o.dis)b.disabled=false;if(o.long!==false)b.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}));if(o.cancel)E('pointercancel');E('pointerup',o.x);b.removeEventListener('click',h);
      for(const d of ['snd','road','lgm'])document.getElementById(d).classList.contains('hide')||document.getElementById({snd:'vClose',road:'rClose',lgm:'lgClose'}[d]).click();return n;},[id,o]);
    const R={hold:await syn('bSnd',{}),out:await syn('bSnd',{x:300}),cancel:await syn('bSnd',{cancel:true}),disabled:await syn('bSnd',{dis:true}),mouse:await syn('bSnd',{type:'mouse'}),short:await syn('bSnd',{long:false})};
    ok(JSON.stringify(R)==='{"hold":1,"out":0,"cancel":0,"disabled":0,"mouse":0,"short":0}','41c only a held finger released on the same button counts: not when it slid off, was cancelled, the button was not ready, a mouse right-click, or a short tap (its own click is coming)',JSON.stringify(R));
    // 真手機上長按之後真的 click 不會來：下一次正常點一下不可以被當成「晚到的那一下」吃掉
    await syn('bSnd',{});const nx=await press('bSnd'),nxOpen=await p.evaluate(()=>!document.getElementById('snd').classList.contains('hide'));if(nxOpen)await p.click('#vClose');
    ok(nxOpen&&nx.length===1&&nx[0][1],'41e after a long press whose real click never comes (a real phone), the next normal tap works',JSON.stringify(nx));
    // 地圖上的島：按久了一樣會跳過去；拖著地圖放手不算
    await p.evaluate(([id,IV])=>{if(!new Function('id','return ('+IV+')(id)')(id))JI.camTo(id);},['loop',INVIEW.toString()]);await frames(p,3);const at0=await p.evaluate(()=>JI.at);
    const dr=await press('iLoop',{long:true,to:[0,-22]}),at1=await p.evaluate(()=>JI.at+' '+JI.flow);await p.evaluate(()=>JI.camTo('loop'));await frames(p,3);await press('iLoop',{long:true});const at2=await poll(p,()=>JI.flow==='map'&&JI.at==='loop',null,5000);
    ok(at0==='fling'&&at1==='fling map'&&at2===true&&p._errs.length===0,'41d islands on the map: a long press hops there, dragging the map from an island does not',JSON.stringify({at0,at1,at2,dr,errs:p._errs}));
    await p.context().close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed${fail?' → '+fails.join(' | '):''}`);
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
