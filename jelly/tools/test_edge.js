// 第二輪：邊角案例（極端螢幕、跳島途中轉向、儲存被擋、沒有音訊、壞掉的紀錄、觸控、狂點、沒全破的島按完成…）
// 用法：node tools/test_edge.js [輸出資料夾]
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const BUILD=fs.readFileSync(path.join(__dirname,'..','hub.js.part'),'utf8').match(/const BUILD='([^']+)'/)[1];
const HTML='file://'+path.resolve(__dirname,'..','index.html');
const OUT=process.argv[2]||'/tmp/ji-edge';fs.mkdirSync(OUT,{recursive:true});
const ROUTES={r1:[[272,0.9],[280,0.72]],r2:[[296,0.78],[248,0.66]],r3:[[284,0.72],[252,0.54],[312,0.54]],r4:[[272,0.78],[240,0.66]],
  r5:[[285,0.64],[48,0.48]],r6:[[243,0.6],[201,0.96]],r7:[[288,0.96],[114,0.88],[276,0.64]],r8:[[267,0.84],[294,0.56]],r9:[[273,0.8],[285,0.88],[198,0.96],[54,0.64]],
  r10:[[255,0.96],[141,0.4],[306,0.88],[258,0.52]],r11:[[0,0.12],[282,0.92],[231,0.72],[39,0.32]],r12:[[300,0.68],[237,0.96],[258,0.72]],
  b1:[[0,0.24],[285,0.8],[183,0.96],[273,0.96]],b2:[[219,0.96],[252,0.44]],w1:[[327,0.84],[267,0.68],[270,0.56]],w2:[[330,0.8],[171,0.36],[300,0.76]],
  w3:[[177,0.12],[108,0.64],[300,0.96]],d1:[[0,0.24],[267,0.72],[300,0.64],[195,0.32]]};
const SETS={fling:['r1','r2','r3','r4','b1','b2'],wind:['r5','r6','r7','w2','w1','w3'],door:['r8','r9','d1','r10','r11','r12']};
const ISLES=['fling','loop','wind','door'],BTN={fling:'#iFling',loop:'#iLoop',wind:'#iWind',door:'#iDoor'};
const UNLOCK=`try{if(!sessionStorage.getItem('ul')){sessionStorage.setItem('ul','1');localStorage.setItem('jfgame.hub',JSON.stringify({v:1,at:'fling',opened:0,pick:[],hops:0,cleared:{},unlocked:{wind:1,door:1}}));}}catch(e){}`;
// 彈系島的紀錄：{key:best}（wins＝有星就算過）
const flingSave=o=>`try{if(!sessionStorage.getItem('fs')){sessionStorage.setItem('fs','1');localStorage.setItem('jfgame.fling',JSON.stringify({v:3,plays:1,sec:0,rooms:Object.fromEntries(Object.entries(${JSON.stringify(o)}).map(([k,b])=>[k,{tries:1,wins:b?1:0,best:b,fewest:b?2:0,replays:0,pops:0}])),input:{screen:0,jelly:0,key:0}}));}}catch(e){}`;
let pass=0,fail=0;const fails=[];
function ok(c,name,info){if(c){pass++;console.log('PASS',name,info||'');}else{fail++;fails.push(name);console.log('FAIL',name,info||'');}}
async function poll(p,fn,arg,ms){const t0=Date.now();for(;;){const v=await p.evaluate(fn,arg).catch(()=>null);if(v)return v;if(Date.now()-t0>(ms||8000))return null;await p.waitForTimeout(40);}}
async function open(b,vp,q,o){o=o||{};
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:o.dsf||1,hasTouch:!!o.touch,isMobile:!!o.mobile});
  if(o.unlock)await ctx.addInitScript(UNLOCK);if(o.init)await ctx.addInitScript(o.init);
  const p=await ctx.newPage();p._errs=[];p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
  await p.goto(HTML+(q||''));await poll(p,()=>!!window.JI);return p;}
const toMapReady=p=>poll(p,()=>JI.flow==='map');
async function hop(p,id){if(await p.evaluate(()=>JI.at)===id)return true;await p.click(BTN[id]);return poll(p,id=>JI.flow==='map'&&JI.at===id,id,4000);}
const waitRest=p=>poll(p,()=>JF.state.mode!=='fly',null,12000);
async function flingRoom(p,key){for(const [a,pw] of ROUTES[key]){await poll(p,()=>JF.state.mode==='stuck');if(!await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]))return false;await waitRest(p);}
  return poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);}
// 地圖版面：四個名牌在畫面內、兩兩不重疊、不被卡片蓋住；卡片主要按鈕看得到；頂端的按鈕不互相擠、星星路按鈕的字沒被切掉
const MAPCHK=()=>{const J=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,h:r.height,w:r.width}},card=J(document.getElementById('card')),go=J(document.getElementById('cGo'));
  const pills=[...document.querySelectorAll('.isl-btn .pill')].map(J),ov=(a,b)=>a.l<b.r-1&&b.l<a.r-1&&a.t<b.b-1&&b.t<a.b-1,inV=r=>r.l>=-0.5&&r.t>=-0.5&&r.r<=innerWidth+0.5&&r.b<=innerHeight+0.5;
  const hud=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent).map(J),rb=document.getElementById('bRoad');let pairs=true,hp=true;
  for(let i=0;i<pills.length;i++)for(let j=i+1;j<pills.length;j++)if(ov(pills[i],pills[j]))pairs=false;
  for(let i=0;i<hud.length;i++)for(let j=i+1;j<hud.length;j++)if(ov(hud[i],hud[j]))hp=false;
  return {ok:pills.length===4&&pills.every(r=>inV(r)&&!ov(r,card))&&pairs&&inV(go)&&go.b<=card.b+0.5&&hud.length===4&&hp&&hud.every(r=>inV(r)&&r.w>=44&&r.h>=44)&&rb.scrollWidth<=rb.clientWidth+1,IR:JI.layout.IR,wide:JI.layout.wide,pairs,hp};};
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
      ok(m.ok&&hudOK&&p._errs.length===0,`viewport ${nm} ${w}x${h} ${lang}`,JSON.stringify({IR:m.IR,wide:m.wide,info}));
      await p.context().close();
    }
  }

  // 2) 跳島跳到一半轉向：落地後英雄在新的島、版面換成橫向；3) 島上轉向再回地圖
  {
    const p=await open(b,{width:412,height:915});await p.click('#bPlay');await toMapReady(p);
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
    ok(w&&road&&p._errs.length===0&&(await p.textContent('#iFling .pill i'))==='★ 3/18'&&(await p.textContent('#rN'))==='★ 3/72','storage blocked: still playable, star road opens',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 5) 沒有 Web Audio：安靜但可以玩、跳島、開關聲音
  {
    const p=await open(b,{width:390,height:844},'?dev=1',{init:'delete window.AudioContext;delete window.webkitAudioContext;'});
    await p.click('#bPlay');await toMapReady(p);await hop(p,'loop');await p.click('#bMusic');await p.click('#bSfx');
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
    ok(r.h.v===1&&r.h.opened===1&&r.f===18&&r.fv===3&&r.l===6&&r.pill==='★ 0/18'&&p._errs.length===0,'corrupt saves reset',JSON.stringify(r));
    await p.context().close();
  }

  // 7) 語言參數亂填 → 英文；在地圖上切語言，卡片／名牌／頂端立刻換、會記住；進島後房間名也是新語言
  {
    const p=await open(b,{width:390,height:844},'?lang=xx');
    ok((await p.textContent('#bPlay'))==='Play','bad lang param falls back to English');
    await p.click('#bPlay');await toMapReady(p);await p.click('#bLang');
    const r=await p.evaluate(()=>({card:document.getElementById('cName').textContent,pill:document.querySelector('#iLoop .pill b').textContent,hud:document.getElementById('hRoom').textContent,go:document.getElementById('cGo').textContent,lang:document.documentElement.lang}));
    await p.click('#cGo');await poll(p,()=>JI.cur==='fling');const room=await p.textContent('#hRoom');
    await p.goto(HTML);await poll(p,()=>!!window.JI);const play=await p.textContent('#bPlay');
    ok(r.card==='彈彈島'&&r.pill==='圈圈島'&&r.hud==='果凍彈彈'&&r.go==='開始第 1 間'&&r.lang==='zh-Hant'&&room==='第 1/6 間'&&play==='開始','language switch on the map, remembered',JSON.stringify({...r,room,play}));
    await p.context().close();
  }

  // 8) 真觸控（CDP）：點島＝跳島；彈彈島在畫面任何地方拖＝發射；圈圈島筆尖在手指上方、圈得到
  {
    const p=await open(b,{width:412,height:915},'',{touch:true,mobile:true});await p.tap('#bPlay');await toMapReady(p);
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
  //     背景音樂排到的音還是會當場算（音樂不能等），所以比的是「有暫停」vs「把暫停拿掉」同一段時間多算了幾個
  {
    const grow=async off=>{const p=await open(b,{width:412,height:915});
      if(off)await p.evaluate(()=>{ISLANDS.fling.AU.busy=()=>{};ISLANDS.loop.AU.busy=()=>{};});
      await p.click('#bPlay');await toMapReady(p);
      // 每一幀在頁面裡記下（跳島進度, 已算好的音數）——不用固定毫秒取樣，平行跑掉幀也量得準
      await p.evaluate(()=>{window.__s=[];(function f(){const h=JI.hop,a=GLAUDIO.stats();__s.push([h?h.t:-1,a?a.cached:-1]);if(__s.length<2000)requestAnimationFrame(f);})();});
      await p.click('#iLoop');await toMapReady(p);const land=await p.evaluate(()=>GLAUDIO.stats().cached);
      await p.waitForTimeout(1200);const c3=await p.evaluate(()=>GLAUDIO.stats().cached);
      const s=await p.evaluate(()=>__s);await p.context().close();
      const a=s.find(x=>x[0]>=0.1),z=[...s].reverse().find(x=>x[0]>=0&&x[0]<=0.65);
      return {mid:a&&z?z[1]-a[1]:null,span:a&&z?+(z[0]-a[0]).toFixed(2):0,after:c3-land};};
    const on=await grow(false),off=await grow(true);
    ok(on.span>=0.4&&off.span>=0.4&&on.mid<=3&&off.mid>=on.mid+5&&on.after>5,'audio prewarm waits during a hop, resumes after landing',JSON.stringify({paused:on,unpaused:off}));
  }

  // 13) 全破的旗子不可以插在英雄站的位置（第一版圈圈島的旗桿從英雄頭後面冒出來；只有全破之後才看得到，所以測試沒抓到）
  {
    const p=await open(b,{width:412,height:915});
    // 旗桿＋旗面各一個框（整面旗當一個大框會誤判彈彈島）；英雄落地彈跳最高抬 0.18×IR。拿舊位置算：圈圈島每種大小都重疊 11～26 px
    const r=await p.evaluate(()=>{const {SPOT,FLAG}=JI.geo,bad=[];
      for(const IR of [34,40,46,53,60,71,84,100,120])for(const id of ['fling','loop','wind','door']){const hr=Math.max(12,Math.min(30,IR*0.26)),[sx,sy]=SPOT[id],[ox,oy,dir]=FLAG[id],fx=ox*IR,fy=oy*IR;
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

  // 15) 舊的 4 間存檔（試玩版③玩過的人）：紀錄照 key 留著、補成 18 間（彈彈島 6 間）；以前插的全破旗子先收起來，卡片指向第 5 間
  {
    const old=JSON.stringify({v:2,plays:3,sec:120,rooms:[3,3,3,2].map(b=>({tries:2,wins:1,best:b,fewest:2,replays:0,pops:1})),input:{screen:9,jelly:1,key:0}});
    const hub=JSON.stringify({v:1,at:'fling',opened:4,pick:['fling'],hops:2,cleared:{fling:1}});
    const p=await open(b,{width:412,height:915},'',{init:`try{if(!sessionStorage.getItem('seeded')){localStorage.setItem('jfgame.fling',${JSON.stringify(old)});localStorage.setItem('jfgame.hub',${JSON.stringify(hub)});sessionStorage.setItem('seeded','1');}}catch(e){}`});
    await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(S=>({n:Object.keys(JF.stats().rooms).length,best:S.map(k=>JF.stats().rooms[k].best).join(''),plays:JF.stats().plays,cleared:JI.stats().cleared,pill:document.querySelector('#iFling .pill i').textContent,go:document.getElementById('cGo').textContent,tiles:document.querySelectorAll('#cRooms button').length,nx:[...document.querySelectorAll('#cRooms button')].findIndex(e=>e.classList.contains('nx')),locked:['wind','door'].filter(k=>JI.locked(k)).join()}),SETS.fling);
    ok(r.n===18&&r.best==='333200'&&r.plays===3&&!r.cleared.fling&&r.pill==='★ 11/18'&&r.go==='Play room 5'&&r.tiles===6&&r.nx===4&&r.locked==='door'&&p._errs.length===0,'old 4-room save moves to the 6-room fling island, flag waits for the new rooms; 11 stars opens Windmill (★10) silently',JSON.stringify(r));
    await p.reload();await poll(p,()=>!!window.JI);
    const r2=await p.evaluate(S=>({n:Object.keys(JF.stats().rooms).length,best:S.map(k=>JF.stats().rooms[k].best).join(''),cleared:JI.stats().cleared}),SETS.fling);
    ok(r2.n===18&&r2.best==='333200'&&!r2.cleared.fling,'grown save is kept after reload',JSON.stringify(r2));
    await p.context().close();
  }

  // 16) 星星開島的邊角：剛好 ★10（開機時就夠了 → 直接開、不補慶祝）；只玩過 r5（★3，還不夠 10）→ 風車島玩過了就開著、糖果門島照鎖；
  //     群島紀錄裡的欄位壞掉（unlocked 是陣列、hat 是不存在的造型、戴著還沒走到的造型）→ 修好、不當機
  {
    const p=await open(b,{width:390,height:844},'',{init:flingSave({r1:3,r2:3,r3:3,r4:1})});await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(200);
    const r=await p.evaluate(()=>({cele:JI.cele,lw:JI.locked('wind'),ld:JI.locked('door'),total:JI.total(),looks:JI.looks().filter(l=>l.got).map(l=>l.k).join()}));
    ok(!r.cele&&!r.lw&&r.ld&&r.total===10&&r.looks==='bow'&&p._errs.length===0,'exactly 10 stars at boot: windmill open, no celebration',JSON.stringify(r));
    await p.context().close();
  }
  {
    const p=await open(b,{width:390,height:844},'',{init:flingSave({r5:3})});await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(()=>({lw:JI.locked('wind'),ld:JI.locked('door'),total:JI.total()}));
    ok(!r.lw&&r.ld&&r.total===3,'island already played in an old save stays open below its gate',JSON.stringify(r));
    await p.context().close();
  }
  {
    const hub=JSON.stringify({v:1,at:'door',opened:1,pick:[],hops:0,cleared:{},unlocked:[1,2],seen:'x',got:null,hat:'tophat'});
    const p=await open(b,{width:390,height:844},'',{init:`try{if(!sessionStorage.getItem('h')){sessionStorage.setItem('h','1');localStorage.setItem('jfgame.hub',${JSON.stringify(hub)});}}catch(e){}`});
    await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(()=>({at:JI.at,ld:JI.locked('door'),hat:JI.hat,card:document.getElementById('card').classList.contains('locked'),go:document.getElementById('cGo').textContent}));
    ok(r.at==='door'&&r.ld&&r.hat===''&&r.card&&r.go==='Get stars on Fling Island'&&p._errs.length===0,'broken hub fields repaired; standing on a locked island is fine',JSON.stringify(r));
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
  {
    const fl=JSON.stringify({v:3,rooms:{r1:{best:3,wins:1},r2:{best:1,wins:1}},input:{}});
    const lp=JSON.stringify({v:1,rooms:[{best:2},null,{best:1,wins:1},{best:0},{best:0},{best:0}],input:5});
    const p=await open(b,{width:390,height:844},'?lang=zh-Hant',{init:`try{if(!sessionStorage.getItem('m')){sessionStorage.setItem('m','1');localStorage.setItem('jfgame.fling',${JSON.stringify(fl)});localStorage.setItem('jfgame.loop',${JSON.stringify(lp)});}}catch(e){}`});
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
    await p.evaluate(()=>JF.go(5,'fling'));await poll(p,()=>JF.key==='b2'&&JF.state.mode==='stuck');await flingRoom(p,'b2');await p.click('#bMap');await toMapReady(p);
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
    await tiny(2);await p.evaluate(()=>JF.shoot(180,0.7));await poll(p,()=>JF.state.launches===0&&JF.state.mode==='stuck',null,6000);const r2=await L();const pops=await p.evaluate(()=>JF.stats().rooms.r4.pops);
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
    await stroke(p,[60,236],[180,236],16);const lg=await p.evaluate(()=>({...GL.lastLoop,loops:GL.loops,out:GL.out,banner:GL.banner}));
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
  for(const [nm,save,want,go] of [['all',{r1:3,r2:3,r3:3,r4:3,b1:3,b2:3},'OOOOOO','Play again from room 1'],['gap',{r1:3,r2:2,r3:1,r4:3,b2:3},'OOOONO','Play room 5']]){
    const p=await open(b,{width:390,height:844},'',{init:flingSave(save)});await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(()=>({t:[...document.querySelectorAll('#cRooms button')].map(e=>e.classList.contains('lk')?'_':e.classList.contains('nx')?'N':'O').join(''),go:document.getElementById('cGo').textContent}));
    ok(r.t===want&&r.go===go&&p._errs.length===0,`room order: ${nm}`,JSON.stringify(r));
    await p.context().close();
  }

  // 21) 三顆星才過關的邊角（0.5.0）：極端螢幕、兩種語言，房間裡的「3 顆 ★ · 最多彈 N 次」「還差 N 顆 ★！」不比房間寬；
  //     正在重來的那幾秒離開（掉到刺上、沒有次數了、星星沒拿齊進罐子）→ 回來是可以玩的新房間（0.4.0 以前掉刺這條會卡住）
  for(const [nm,w,h] of [['fold',280,653],['se1',320,568],['short-wide',740,360],['fhd',1920,1080]])for(const lang of ['en','zh-Hant']){
    const p=await open(b,{width:w,height:h},'?lang='+lang,{unlock:true});await p.click('#bPlay');await toMapReady(p);
    await p.evaluate(()=>JF.go(3,'door'));await poll(p,()=>JF.key==='r10'&&JF.state.mode==='stuck');await p.waitForTimeout(300);
    const g=await p.evaluate(()=>({t:JF.goalText,...JF.fit}));
    await p.click('#bMap');await toMapReady(p);await p.evaluate(()=>JF.go(0,'fling'));await poll(p,()=>JF.key==='r1'&&JF.state.mode==='stuck');
    await p.evaluate(()=>JF.shoot(279,0.8));await poll(p,()=>JF.out,null,12000);await p.waitForTimeout(250);
    const m=await p.evaluate(()=>({t:JF.outMsg,...JF.fit}));
    if(nm==='fold')await p.screenshot({path:`${OUT}/stars-miss-${nm}-${lang}.png`});
    ok(g.goal>0&&g.goal<=g.field&&m.out>0&&m.out<=m.field&&m.outSub<=m.field&&/8/.test(g.t)&&/3/.test(m.t)&&p._errs.length===0,`goal and miss text fit ${nm} ${w}x${h} ${lang}`,JSON.stringify({g,m}));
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

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed${fail?' → '+fails.join(' | '):''}`);
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
