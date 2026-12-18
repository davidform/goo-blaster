// 試玩版③《果凍群島》的瀏覽器測試：真的開 Chromium 跑遊戲。
// 用法：node tools/test_islands.js [輸出資料夾]　（逐項印 PASS/FAIL，最後一行是總結；有 FAIL 就回傳非 0；SKIP_PERF=1 跳過效能）
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const HTML='file://'+path.resolve(__dirname,'..','index.html');
const OUT=process.argv[2]||'/tmp/ji-test';fs.mkdirSync(OUT,{recursive:true});
// 彈彈島：求解器找到的三星路線（角度°、力道）——前 4 間跟 proto/jelly-fling/tools/test_proto.js 同一組；5～12 間（試玩版④）來自 tools/design.js solve 的 exampleAll
const ROUTES=[[[272,0.9],[280,0.72]],[[296,0.78],[248,0.66]],[[284,0.72],[252,0.54],[312,0.54]],[[272,0.78],[240,0.66]],
  [[285,0.64],[48,0.48]],[[243,0.6],[201,0.96]],[[288,0.96],[114,0.88],[276,0.64]],[[267,0.84],[294,0.56]],[[273,0.8],[285,0.88],[198,0.96],[54,0.64]],[[255,0.96],[141,0.4],[306,0.88],[258,0.52]],[[0,0.12],[282,0.92],[231,0.72],[39,0.32]],[[300,0.68],[237,0.96],[258,0.72]]];
let pass=0,fail=0;const fails=[];
function ok(c,name,info){if(c){pass++;console.log('PASS',name,info||'');}else{fail++;fails.push(name);console.log('FAIL',name,info||'');}}
async function poll(p,fn,arg,ms){const t0=Date.now();for(;;){const v=await p.evaluate(fn,arg).catch(()=>null);if(v)return v;if(Date.now()-t0>(ms||8000))return null;await p.waitForTimeout(40);}}
async function open(b,vp,q,o){o=o||{};
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:o.dsf||1,hasTouch:!!o.touch,isMobile:!!o.mobile});
  if(o.init)await ctx.addInitScript(o.init);
  const p=await ctx.newPage();p._errs=[];p._reqs=[];
  p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
  p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))p._reqs.push(r.url())});
  await p.goto(HTML+(q||''));await poll(p,()=>!!window.JI);return p;}
const toMapReady=p=>poll(p,()=>JI.flow==='map');
async function hop(p,id){await p.click(id==='fling'?'#iFling':'#iLoop');return poll(p,id=>JI.flow==='map'&&JI.at===id,id,4000);}
const waitRest=p=>poll(p,()=>JF.state.mode!=='fly',null,12000);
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

(async()=>{
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});

  // 1) 各種螢幕 × 2 語言：標題、地圖（島在畫面內、不被卡片蓋住、名牌不重疊、主要按鈕不用捲就看得到）、兩座島的頂端列
  const VPS=[['phone-s',360,640],['pixel',412,915],['iphone',390,844],['tablet',768,1024],['desktop',1280,720],['landscape',844,390]];
  for(const lang of ['en','zh-Hant'])for(const [nm,w,h] of VPS){
    const p=await open(b,{width:w,height:h},'?lang='+lang);
    const t=await p.evaluate(()=>{const bs=[...document.querySelectorAll('#ovStart button')].map(e=>e.getBoundingClientRect());return {min:Math.min(...bs.map(r=>Math.min(r.width,r.height))),inside:bs.every(r=>r.right<=innerWidth&&r.bottom<=innerHeight&&r.left>=0&&r.top>=0)};});
    if(lang==='en')await p.screenshot({path:`${OUT}/title-${nm}.png`});
    await p.click('#bPlay');await toMapReady(p);await p.waitForTimeout(150);
    const m=await p.evaluate(()=>{const R=s=>document.querySelector(s).getBoundingClientRect(),J=x=>({left:x.left,top:x.top,right:x.right,bottom:x.bottom,width:x.width,height:x.height});
      const card=J(R('#card')),go=J(R('#cGo')),pills=[...document.querySelectorAll('.isl-btn .pill')].map(e=>J(e.getBoundingClientRect())),isl=[...document.querySelectorAll('.isl-btn')].map(e=>J(e.getBoundingClientRect()));
      const hud=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent).map(e=>J(e.getBoundingClientRect())),hs=document.getElementById('hStatus');
      return {card,go,pills,isl,hud,clip:hs.scrollWidth>hs.clientWidth+1,W:innerWidth,H:innerHeight,IR:JI.layout.IR,rooms:document.querySelectorAll('#cRooms button').length,tile:Math.min(...[...document.querySelectorAll('#cRooms button')].map(e=>{const r=e.getBoundingClientRect();return Math.min(r.width,r.height);}))};});
    const mapOK=m.pills.every(r=>inside(r,m.W,m.H)&&!overlap(r,m.card))&&!overlap(m.pills[0],m.pills[1])&&m.isl.every(r=>!overlap({left:r.left+r.width*0.2,right:r.right-r.width*0.2,top:r.top+r.height*0.2,bottom:r.bottom-r.height*0.2},m.card))
      &&inside(m.go,m.W,m.H)&&m.go.bottom<=m.card.bottom+0.5&&m.go.height>=44&&m.hud.every(r=>r.width>=44&&r.height>=44&&inside(r,m.W,m.H))&&!m.clip&&m.rooms===12&&m.tile>=44;
    ok(t.min>=44&&t.inside&&mapOK,`map ${nm} ${lang}`,JSON.stringify({IR:m.IR,go:Math.round(m.go.bottom),card:[Math.round(m.card.top),Math.round(m.card.bottom)],clip:m.clip,rooms:m.rooms,tile:Math.round(m.tile)}));
    if(lang==='en'||nm==='pixel')await p.screenshot({path:`${OUT}/map-${lang}-${nm}.png`});
    for(const id of ['fling','loop']){
      if(id==='loop')await hop(p,'loop');
      await p.click('#cGo');await poll(p,id=>JI.flow==='isle'&&JI.cur===id,id);await p.waitForTimeout(120);
      const r=await p.evaluate(()=>{const btn=[...document.querySelectorAll('#hud button')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect()),hs=document.getElementById('hStatus'),hr=document.getElementById('hRoom');
        return {n:btn.length,min:Math.min(...btn.map(r=>Math.min(r.width,r.height))),inside:btn.every(r=>r.right<=innerWidth&&r.left>=0),clip:hs.scrollWidth>hs.clientWidth+1||hr.scrollWidth>hr.clientWidth+1,isl:document.body.dataset.isl};});
      ok(r.n===2&&r.min>=44&&r.inside&&!r.clip&&r.isl===id,`HUD on ${id} ${nm} ${lang}`,JSON.stringify(r));
      if(nm==='pixel'&&lang==='zh-Hant')await p.screenshot({path:`${OUT}/isle-${id}-${nm}.png`});
      await p.click('#bMap');await toMapReady(p);
    }
    ok(p._errs.length===0&&p._reqs.length===0,`no errors / no network ${nm} ${lang}`,JSON.stringify({e:p._errs.slice(0,2),r:p._reqs.slice(0,2)}));
    await p.context().close();
  }

  // 2) 彈彈島 12 間用求解器路線三星通關 → 最後一間「完成」回地圖：慶祝、插旗、名牌 36/36、卡片變「再玩一次」
  {
    const p=await open(b,{width:412,height:915},'?lang=zh-Hant');await p.click('#bPlay');await toMapReady(p);
    await p.click('#cGo');await poll(p,()=>JI.flow==='isle'&&JF.flow==='play');
    for(let i=0;i<12;i++){
      await poll(p,i=>JF.room===i&&JF.state.mode==='stuck',i);
      for(const [a,pw] of ROUTES[i]){await poll(p,()=>JF.state.mode==='stuck');if(!await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]))break;await waitRest(p);}
      const won=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
      const s=await p.evaluate(()=>({got:JF.state.got,on:document.querySelectorAll('#sStars i.on').length}));
      ok(won&&s.got===7&&s.on===3,`fling room ${i+1}: 3-star route`,JSON.stringify(s));
      if(i===11)await p.screenshot({path:`${OUT}/fling-won12.png`});
      await p.click('#bNext');
    }
    const back=await poll(p,()=>JI.flow==='map'&&JI.cele&&JI.cele.id==='fling');
    const r=await p.evaluate(()=>({pill:document.querySelector('#iFling .pill i').textContent,go:document.getElementById('cGo').textContent,cleared:JI.stats().cleared,stars:JI.stars('fling'),hs:document.getElementById('hStatus').textContent}));
    ok(back&&r.pill==='★ 36/36'&&r.go==='從第 1 間再玩一次'&&r.cleared.fling===1&&r.hs==='★ 36/45','fling island cleared → map celebrates, flag, card says play again',JSON.stringify(r));
    await p.waitForTimeout(500);await p.screenshot({path:`${OUT}/map-cleared-fling.png`});
    // 再玩一次＝第 1 間、算重玩；這次不再慶祝（只有第一次全破）
    await p.click('#cGo');await poll(p,()=>JI.flow==='isle'&&JF.room===0);
    for(const [a,pw] of ROUTES[0]){await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]);await waitRest(p);}
    await poll(p,()=>JF.flow==='won');await p.click('#bMap');await toMapReady(p);
    ok((await p.evaluate(()=>JF.stats().rooms[0].replays))===1,'replay from the island card counted');
    await poll(p,()=>!JI.cele,null,6000);await p.evaluate(()=>JF.go(11));await poll(p,()=>JF.room===11&&JF.state.mode==='stuck');
    for(const [a,pw] of ROUTES[11]){await poll(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]);await waitRest(p);}
    await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'));await p.click('#bNext');await toMapReady(p);
    ok(!(await p.evaluate(()=>JI.cele)),'finishing a cleared island again: no second celebration');
    ok(p._errs.length===0,'no errors during fling run',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 3) 圈圈島三間用真的滑鼠畫圈過關（軟糖凍住，逐顆比對：預覽亮起來的＝放手抓到的＝幾何上在圈裡的）
  {
    const p=await open(b,{width:412,height:915},'',{dsf:2});await p.click('#bPlay');await toMapReady(p);await hop(p,'loop');
    await p.click('#cGo');await poll(p,()=>JI.flow==='isle'&&GL.flow==='play');
    for(let i=0;i<3;i++){
      await poll(p,i=>GL.room===i&&GL.flow==='play',i);await p.waitForTimeout(2600);await p.evaluate(()=>GL.freeze(true));
      let guard=0,exact=0,loops=0;const log=[];
      while(guard++<12&&await p.evaluate(()=>GL.state.left>0)){
        const best=await p.evaluate(BEST);if(!best)break;
        const pv=await mouseCircle(p,best.x,best.y,best.R);await poll(p,()=>!GL.drawing);
        const last=await p.evaluate(()=>GL.lastLoop);loops++;
        if(pv&&pv.ok&&last.caught===best.ids.length&&[...pv.caught].sort().join()===[...best.ids].sort().join())exact++;log.push([best.ids.length,pv&&pv.caught.length,last.caught]);
      }
      await p.evaluate(()=>GL.freeze(false));
      const won=await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
      const s=await p.evaluate(()=>({loops:GL.loops,stars:document.querySelectorAll('#sStars i.on').length,want:GLCORE.starsFor(GL.def,GL.loops)}));
      ok(won&&exact===loops&&s.stars===s.want,`loop room ${i+1}: real mouse, preview = catch`,JSON.stringify({log,...s}));
      if(i===0)await p.screenshot({path:`${OUT}/loop-won1.png`});
      await p.click('#bNext');
    }
    const back=await poll(p,()=>JI.flow==='map'&&JI.cele&&JI.cele.id==='loop');
    const r=await p.evaluate(()=>({stars:JI.stars('loop'),cleared:JI.stats().cleared,input:GL.stats().input}));
    ok(back&&r.cleared.loop===1&&r.stars>=3&&r.input.mouse>=3,'loop island cleared → map celebrates',JSON.stringify(r));
    ok(p._errs.length===0,'no errors during loop run',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 4) 地圖＝暫停：島上玩到一半回地圖，卡片變「繼續第 N 間」、按了接著玩（狀態不變）；點房間清單＝重新開始那一間
  {
    const p=await open(b,{width:390,height:844},'?lang=zh-Hant');await p.click('#bPlay');await toMapReady(p);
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
    await p.click('#bMap');await toMapReady(p);await hop(p,'fling');await p.click('#cGo');await poll(p,()=>JI.cur==='fling'&&JF.flow==='play');
    const s1=await p.evaluate(()=>({l:JF.state.launches,x:Math.round(JF.state.x),y:Math.round(JF.state.y)}));
    ok(go==='繼續第 1 間'&&go2==='繼續第 1 間'&&JSON.stringify(s0)===JSON.stringify(s1)&&JSON.stringify(g0)===JSON.stringify(g1)&&g0.loops===1,'map = pause: both islands resume where they were',JSON.stringify({go,s0,s1,g0,g1}));
    await p.click('#bMap');await toMapReady(p);await p.click('#cRooms button:nth-child(1)');await poll(p,()=>JI.cur==='fling'&&JF.flow==='play');
    ok((await p.evaluate(()=>JF.state.launches))===0,'room tile starts that room fresh');
    // 剛過關、結算面板還沒跳出來就回地圖：一樣記成過關
    await p.evaluate(()=>JF.shoot(272,0.9));await waitRest(p);await p.evaluate(()=>JF.shoot(280,0.72));
    await poll(p,()=>JF.state.mode==='won',null,8000);await p.click('#bMap');await toMapReady(p);
    ok(await p.evaluate(()=>JF.stats().rooms[0].wins===1&&document.getElementById('cGo').textContent==='開始第 2 間'),'leaving right after the win still records it');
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
    const l1=await p.evaluate(()=>({jf:JF.state.launches,jfFlow:JF.flow,glLoops:GL.stats().rooms[0].loops}));
    ok(l1.jf===l0&&l1.jfFlow==='paused','on loop island the fling island does not launch',JSON.stringify({l0,l1}));
    await p.keyboard.press('m');await toMapReady(p);ok(true,'M key goes back to the map');
    ok(p._errs.length===0,'no errors in input isolation',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 6) 聲音：一次只有一座島的引擎在跑；音樂／音效開關兩座島一起；切到背景兩個都停、回來只有目前那座繼續
  {
    const p=await open(b,{width:412,height:915},'?dev=1');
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
    ok(p._errs.length===0,'no errors in audio switching',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 7) 紀錄：重新整理後星星、旗子、語言都在；每次打開第一座進的島有記下來（「沒人要求時會自己打開哪一個」）
  {
    const ctx=await b.newContext({viewport:{width:412,height:915}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.goto(HTML);await poll(p,()=>!!window.JI);
    await p.click('#bLangT');await p.click('#bPlay');await toMapReady(p);await hop(p,'loop');await p.click('#cGo');await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');
    await p.evaluate(()=>GL.freeze(true));
    while(await p.evaluate(()=>GL.state.left>0)){const best=await p.evaluate(BEST);if(!best)break;await mouseCircle(p,best.x,best.y,best.R);await poll(p,()=>!GL.drawing);}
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

  // 10) 效能（CPU 節流 4 倍、dsf 1）：地圖上（浪花＋英雄跳島）；兩座島各畫一次最重的情況
  if(process.env.SKIP_PERF)console.log('SKIP perf (parallel run)');else{
    const p=await open(b,{width:412,height:915},'?dev=1');await p.click('#bPlay');await toMapReady(p);
    const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>JI.perfReset());
    const t0=Date.now();let k=0;while(Date.now()-t0<3500){await p.click(k++%2?'#iFling':'#iLoop').catch(()=>{});await p.waitForTimeout(450);}
    const w=await p.evaluate(()=>JI.perfWindow());await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    ok(w.fps>=30&&w.jsMean<8,'CPU x4 map with hops, dsf 1',JSON.stringify({fps:+w.fps.toFixed(0),jsMean:+w.jsMean.toFixed(2),jsP95:+w.jsP95.toFixed(2),frames:w.frames}));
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
    // 試玩版④：風（每幀畫氣流線、預覽線也要算風）最多的第 7 間；風＋開關＋門＋棉花糖全部都有的第 12 間
    for(const ri of [6,11]){
      await p.evaluate(ri=>JF.go(ri),ri);await poll(p,ri=>JF.room===ri&&JF.state.mode==='stuck',ri);
      await p.mouse.move(L.DRAG.x,L.DRAG.y);await p.mouse.down();
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>JF.perfReset());
      let n2=0;const t3=Date.now();while(Date.now()-t3<3000){n2++;const a=n2/10;await p.mouse.move(L.DRAG.x+50*Math.cos(a),L.DRAG.y+90+40*Math.sin(a));await p.waitForTimeout(16);}
      const w2=await p.evaluate(()=>JF.perfWindow());await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});await p.mouse.up();
      ok(w2.fps>=30&&w2.jsMean<8,`CPU x4 fling room ${ri+1} (wind${ri===11?', doors':''}), pulling with preview, dsf 1`,JSON.stringify({fps:+w2.fps.toFixed(0),jsMean:+w2.jsMean.toFixed(2),jsP95:+w2.jsP95.toFixed(2),prev:+w2.prevMean.toFixed(2)}));
    }
    await p.context().close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed${fail?' → '+fails.join(' | '):''}`);
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
