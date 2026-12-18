// 第二輪：邊角案例（極端螢幕、跳島途中轉向、儲存被擋、沒有音訊、壞掉的紀錄、觸控、狂點、沒全破的島按完成…）
// 用法：node tools/test_edge.js [輸出資料夾]
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const HTML='file://'+path.resolve(__dirname,'..','index.html');
const OUT=process.argv[2]||'/tmp/ji-edge';fs.mkdirSync(OUT,{recursive:true});
const ROUTES=[[[272,0.9],[280,0.72]],[[296,0.78],[248,0.66]],[[284,0.72],[252,0.54],[312,0.54]],[[272,0.78],[240,0.66]]];
let pass=0,fail=0;const fails=[];
function ok(c,name,info){if(c){pass++;console.log('PASS',name,info||'');}else{fail++;fails.push(name);console.log('FAIL',name,info||'');}}
async function poll(p,fn,arg,ms){const t0=Date.now();for(;;){const v=await p.evaluate(fn,arg).catch(()=>null);if(v)return v;if(Date.now()-t0>(ms||8000))return null;await p.waitForTimeout(40);}}
async function open(b,vp,q,o){o=o||{};
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:o.dsf||1,hasTouch:!!o.touch,isMobile:!!o.mobile});
  if(o.init)await ctx.addInitScript(o.init);
  const p=await ctx.newPage();p._errs=[];p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
  await p.goto(HTML+(q||''));await poll(p,()=>!!window.JI);return p;}
const toMapReady=p=>poll(p,()=>JI.flow==='map');
async function hop(p,id){await p.click(id==='fling'?'#iFling':'#iLoop');return poll(p,id=>JI.flow==='map'&&JI.at===id,id,4000);}
const waitRest=p=>poll(p,()=>JF.state.mode!=='fly',null,12000);
async function flingRoom(p,i){for(const [a,pw] of ROUTES[i]){await poll(p,()=>JF.state.mode==='stuck');if(!await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]))return false;await waitRest(p);}
  return poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);}
// 地圖版面：名牌在畫面內、不互相重疊、不被卡片蓋住；卡片主要按鈕看得到
const MAPCHK=()=>{const J=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,h:r.height}},card=J(document.getElementById('card')),go=J(document.getElementById('cGo'));
  const pills=[...document.querySelectorAll('.isl-btn .pill')].map(J),ov=(a,b)=>a.l<b.r-1&&b.l<a.r-1&&a.t<b.b-1&&b.t<a.b-1,inV=r=>r.l>=-0.5&&r.t>=-0.5&&r.r<=innerWidth+0.5&&r.b<=innerHeight+0.5;
  return {ok:pills.every(r=>inV(r)&&!ov(r,card))&&!ov(pills[0],pills[1])&&inV(go)&&go.b<=card.b+0.5,IR:JI.layout.IR,wide:JI.layout.wide};};
(async()=>{
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});

  // 1) 極端螢幕：地圖與兩座島的頂端列
  for(const [nm,w,h] of [['fold',280,653],['se1',320,568],['square',600,600],['fhd',1920,1080],['ultrawide',2560,1080],['short-wide',740,360]]){
    for(const lang of ['en','zh-Hant']){
      const p=await open(b,{width:w,height:h},'?lang='+lang);await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(100);
      const m=await p.evaluate(MAPCHK);
      if(lang==='en')await p.screenshot({path:`${OUT}/map-${nm}.png`});
      let hudOK=true;const info=[];
      for(const id of ['fling','loop']){if(id==='loop')await hop(p,'loop');await p.click('#cGo');await poll(p,id=>JI.cur===id,id);await p.waitForTimeout(80);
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
    const w=await flingRoom(p,0);await p.click('#bNext');await poll(p,()=>JF.room===1);await p.click('#bMap');await toMapReady(p);await hop(p,'loop');
    ok(w&&p._errs.length===0&&(await p.textContent('#iFling .pill i'))==='★ 3/12','storage blocked: still playable',JSON.stringify(p._errs));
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
    const p=await open(b,{width:390,height:844},'',{init:"try{localStorage.setItem('jellyislands.hub','{bad json');localStorage.setItem('jellyislands.fling','{\"v\":2}');localStorage.setItem('jellyislands.loop','{\"v\":1,\"rooms\":[1]}');}catch(e){}"});
    await p.click('#bPlay');await toMapReady(p);
    const r=await p.evaluate(()=>({h:JI.stats(),f:JF.stats().rooms.length,l:GL.stats().rooms.length,pill:document.querySelector('#iLoop .pill i').textContent}));
    ok(r.h.v===1&&r.h.opened===1&&r.f===4&&r.l===3&&r.pill==='★ 0/9'&&p._errs.length===0,'corrupt saves reset',JSON.stringify(r));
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
    ok(r.card==='彈彈島'&&r.pill==='圈圈島'&&r.hud==='果凍群島'&&r.go==='開始第 1 間'&&r.lang==='zh-Hant'&&room==='第 1/4 間'&&play==='開始','language switch on the map, remembered',JSON.stringify({...r,room,play}));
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
    const r=await p.evaluate(()=>{const a=JI.audio();return {at:JI.at,card:document.getElementById('card').dataset.isl,running:['fling','loop'].filter(k=>a[k].state==='running'),flow:JI.flow};});
    ok(p._errs.length===0&&r.flow==='map'&&r.at===r.card&&r.running.length===1&&r.running[0]===r.at,'spam taps: consistent state',JSON.stringify(r));
    await p.context().close();
  }

  // 11) 沒全破的島按「完成」：不慶祝、不插旗，卡片指向第一間沒過的；Next 連點只回地圖一次
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await toMapReady(p);
    await p.evaluate(()=>JF.go(3));await poll(p,()=>JI.cur==='fling'&&JF.room===3&&JF.state.mode==='stuck');
    const w=await flingRoom(p,3);await p.dblclick('#bNext');await toMapReady(p);await p.waitForTimeout(200);
    const r=await p.evaluate(()=>({cele:JI.cele,cleared:JI.stats().cleared,go:document.getElementById('cGo').textContent,flow:JI.flow,f:JF.flow}));
    ok(w&&!r.cele&&!r.cleared.fling&&r.go==='Play room 1'&&r.flow==='map'&&r.f==='idle'&&p._errs.length===0,'finish on a partly cleared island',JSON.stringify(r));
    // 結算面板開著直接按地圖：過關照樣記下、卡片指向下一間
    await p.click('#cGo');await poll(p,()=>JF.room===0&&JF.state.mode==='stuck');await flingRoom(p,0);await p.click('#bMap');await toMapReady(p);
    ok((await p.textContent('#cGo'))==='Play room 2'&&(await p.textContent('#iFling .pill i'))==='★ 6/12','map from the win sheet keeps the win');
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
      for(const IR of [40,46,53,60,71,84,100,120])for(const id of ['fling','loop']){const hr=Math.max(12,Math.min(30,IR*0.26)),[sx,sy]=SPOT[id],[ox,oy,dir]=FLAG[id],fx=ox*IR,fy=oy*IR;
        const boxes=[[fx-0.03*IR,fx+0.03*IR,fy-0.1*IR,fy+0.4*IR],[Math.min(fx,fx+dir*0.32*IR),Math.max(fx,fx+dir*0.32*IR),fy-0.1*IR,fy+0.1*IR]];
        for(const lift of [0,0.18]){const cx=sx*IR,cy=sy*IR-lift*IR;
          for(const [x0,x1,y0,y1] of boxes){const nx=Math.max(x0,Math.min(x1,cx)),ny=Math.max(y0,Math.min(y1,cy));if(Math.hypot(nx-cx,ny-cy)<hr){bad.push({IR,id,lift});break;}}}}
      return bad;});
    ok(r.length===0,'cleared flag never overlaps the hero',JSON.stringify(r));
    await p.context().close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed${fail?' → '+fails.join(' | '):''}`);
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
