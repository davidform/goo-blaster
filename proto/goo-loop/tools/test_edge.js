// 第二輪：邊角案例（極端螢幕、畫到一半轉向、儲存被擋、沒有音訊、多指、8 字形、從場地外開始畫、亂畫…）
// 用法：node tools/test_edge.js [輸出資料夾]
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const HTML='file://'+path.resolve(__dirname,'..','index.html');
const OUT=process.argv[2]||'/tmp/gl-edge';fs.mkdirSync(OUT,{recursive:true});
let pass=0,fail=0;const fails=[];
function ok(c,name,info){if(c){pass++;console.log('PASS',name,info||'');}else{fail++;fails.push(name);console.log('FAIL',name,info||'');}}
async function poll(p,fn,arg,ms){const t0=Date.now();for(;;){const v=await p.evaluate(fn,arg).catch(()=>null);if(v)return v;if(Date.now()-t0>(ms||6000))return null;await p.waitForTimeout(40);}}
async function open(b,vp,q,o){o=o||{};
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:o.dsf||1,hasTouch:!!o.touch,isMobile:!!o.mobile});
  if(o.init)await ctx.addInitScript(o.init);
  const p=await ctx.newPage();p._errs=[];p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
  await p.goto(HTML+(q||''));await poll(p,()=>!!window.GL);return p;}
const scr=(p,x,y)=>p.evaluate(([x,y])=>GL.toScreen(x,y),[x,y]);
// 場地座標的一串點，用真的滑鼠畫過去
async function stroke(p,pts,up){const s=await scr(p,...pts[0]);await p.mouse.move(s.x,s.y);await p.mouse.down();
  for(const q of pts.slice(1)){const t=await scr(p,...q);await p.mouse.move(t.x,t.y);await p.waitForTimeout(6);}if(up!==false)await p.mouse.up();}
const circ=(x,y,R,n,turn)=>Array.from({length:(n||32)+1},(_,i)=>{const a=i/(n||32)*Math.PI*2*(turn||0.97);return [x+Math.cos(a)*R,y+Math.sin(a)*R];});
(async()=>{
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});

  // 1) 極端螢幕：房間在畫面內、按鈕夠大、HUD 不出界、狀態文字不截字
  for(const [nm,w,h] of [['se1',320,568],['fold',280,653],['square',600,600],['fhd',1920,1080],['ultrawide',2560,1080],['short-wide',740,360]]){
    for(const lang of ['en','zh-Hant']){
      const p=await open(b,{width:w,height:h},'?lang='+lang);await p.click('#bPlay');await poll(p,()=>GL.flow==='play');
      const r=await p.evaluate(()=>{const L=GL.layout,rr=L.RX+360*L.SC,rb=L.RY+480*L.SC,hs=document.getElementById('hStatus');
        const btn=[...document.querySelectorAll('#hud button')].map(e=>e.getBoundingClientRect());
        return {sc:+L.SC.toFixed(3),inside:L.RX>=0&&rr<=L.VW&&rb<=L.VH,minBtn:Math.min(...btn.map(r=>Math.min(r.width,r.height))),hudFits:btn.every(r=>r.right<=innerWidth&&r.left>=0),clipSt:hs.scrollWidth>hs.clientWidth+1};});
      ok(r.inside&&r.sc>=0.45&&r.minBtn>=44&&r.hudFits&&p._errs.length===0&&(w>=320?!r.clipSt:true),`viewport ${nm} ${w}x${h} ${lang}`,JSON.stringify(r));
      if(lang==='en')await p.screenshot({path:`${OUT}/vp-${nm}.png`});await p.context().close();
    }
  }

  // 2) 畫到一半轉向（重新排版），再放手：不當機；轉回來之後還能正常畫圈
  {
    const p=await open(b,{width:412,height:915});await p.click('#bPlay');await poll(p,()=>GL.flow==='play');await p.evaluate(()=>GL.freeze(true));
    await stroke(p,circ(180,240,60,16,0.5),false);
    await p.setViewportSize({width:915,height:412});await p.waitForTimeout(200);await p.mouse.move(400,200);await p.mouse.up();
    await p.waitForTimeout(300);const L=await p.evaluate(()=>GL.layout);
    ok(p._errs.length===0&&L.VW===915&&L.RX>200&&!(await p.evaluate(()=>GL.drawing)),'rotate mid-draw',JSON.stringify({errs:p._errs,RX:L.RX}));
    await p.screenshot({path:`${OUT}/rotated.png`});
    await p.setViewportSize({width:412,height:915});await poll(p,()=>GL.layout.VW===412);await p.evaluate(()=>GL.go(0));await p.evaluate(()=>GL.freeze(true));
    const g=await p.evaluate(()=>{const a=GL.state.g[0];return [a.x,a.y];});
    await stroke(p,circ(Math.max(40,Math.min(320,g[0])),Math.max(40,Math.min(440,g[1])),30));await poll(p,()=>!GL.drawing);
    const last=await p.evaluate(()=>GL.lastLoop);ok(last&&last.caught>=1,'draw works after rotate back',JSON.stringify(last));
    await p.context().close();
  }

  // 3) localStorage 整個被擋（無痕模式、iframe 限制）
  {
    const p=await open(b,{width:390,height:844},'',{init:"Storage.prototype.getItem=function(){throw new Error('blocked')};Storage.prototype.setItem=function(){throw new Error('blocked')};"});
    await p.click('#bPlay');await poll(p,()=>GL.flow==='play');await p.evaluate(()=>GL.freeze(true));
    const g=await p.evaluate(()=>{const a=GL.state.g[0];return [Math.max(40,Math.min(320,a.x)),Math.max(40,Math.min(440,a.y))];});
    await stroke(p,circ(g[0],g[1],30));await poll(p,()=>!GL.drawing);
    ok((await p.evaluate(()=>GL.loops))===1&&p._errs.length===0,'storage blocked: still playable',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 4) 沒有 Web Audio：安靜但可以玩
  {
    const p=await open(b,{width:390,height:844},'?dev=1',{init:'delete window.AudioContext;delete window.webkitAudioContext;'});
    await p.click('#bPlay');await poll(p,()=>GL.flow==='play');await p.evaluate(()=>GL.freeze(true));
    await stroke(p,circ(180,240,80));await poll(p,()=>!GL.drawing);await p.click('#bMusic');await p.click('#bSfx');
    ok(p._errs.length===0&&(await p.evaluate(()=>GLAUDIO.stats()))===null&&(await p.evaluate(()=>GL.lastLoop.counted)),'no Web Audio: silent but playable',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 5) 語言參數亂填 → 英文；切換語言會記住
  {
    const p=await open(b,{width:390,height:844},'?lang=xx');
    ok((await p.textContent('#bPlay'))==='Play','bad lang param falls back to English');
    await p.click('#bLang');ok((await p.textContent('#bPlay'))==='開始','toggle to zh-Hant');
    await p.goto(HTML);await poll(p,()=>!!window.GL);
    ok((await p.textContent('#bPlay'))==='開始'&&(await p.evaluate(()=>document.documentElement.lang))==='zh-Hant','language remembered after reload');
    await p.context().close();
  }

  // 6) 多指：第一指畫線時第二指按下去、移動、放開都不干擾
  {
    const p=await open(b,{width:412,height:915},'',{touch:true,mobile:true});await p.tap('#bPlay');await poll(p,()=>GL.flow==='play');
    await p.evaluate(()=>GL.freeze(true));const L=await p.evaluate(()=>GL.layout),cdp=await p.context().newCDPSession(p);
    const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
    const a=await p.evaluate(()=>{const g=GL.state.g[0];return [Math.max(50,Math.min(310,g.x)),Math.max(50,Math.min(430,g.y))];});
    const pts=[];for(const q of circ(a[0],a[1],34,24)){const s=await scr(p,...q);pts.push({x:s.x,y:s.y+L.PEN_UP});}
    await T('touchStart',[{...pts[0],id:1}]);
    for(let i=1;i<12;i++){await T('touchMove',[{...pts[i],id:1}]);await p.waitForTimeout(10);}
    await T('touchStart',[{...pts[11],id:1},{x:40,y:300,id:2}]);
    for(let i=12;i<18;i++){await T('touchMove',[{...pts[i],id:1},{x:40+i*8,y:300+i*5,id:2}]);await p.waitForTimeout(10);}
    for(let i=18;i<pts.length;i++){await T('touchMove',[{...pts[i],id:1}]);await p.waitForTimeout(10);}   // 第二指放開（少掉的點）
    const mid=await p.evaluate(()=>({loops:GL.loops,drawing:GL.drawing,n:GL.line&&GL.line.pts.length}));
    await T('touchEnd',[]);await poll(p,()=>!GL.drawing);const last=await p.evaluate(()=>GL.lastLoop);
    ok(mid.loops===0&&mid.drawing&&last.counted&&last.caught>=1,'second finger ignored while drawing',JSON.stringify({mid,last}));
    await p.context().close();
  }

  // 7) 8 字形：兩邊的圈都算（繞數判定）；8) 從場地外面開始畫：點會貼在場地邊上、不當機
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await poll(p,()=>GL.flow==='play');await p.evaluate(()=>GL.freeze(true));
    // 把兩隻軟糖放在已知位置（測試用：直接改凍結中的座標），畫一個 8 字形同時圈住
    await p.evaluate(()=>{const g=GL.state.g;g.forEach((a,i)=>{a.x=40+i*55;a.y=420;});g[0].x=120;g[0].y=200;g[1].x=240;g[1].y=200;});
    const eight=[];for(let i=0;i<=48;i++){const t=i/48*Math.PI*2;eight.push([180+110*Math.sin(t),200+45*Math.sin(t)*Math.cos(t)]);}
    await stroke(p,eight,false);const pv=await poll(p,()=>GL.preview&&GL.preview.caught.length===2&&2,null,1500);await p.mouse.up();await poll(p,()=>!GL.drawing);let last=await p.evaluate(()=>GL.lastLoop);
    ok(last.caught===2&&pv===2,'figure-8 loop catches both lobes',JSON.stringify(last));
    await p.screenshot({path:`${OUT}/eight.png`});
    const L=await p.evaluate(()=>GL.layout),below=L.RY+480*L.SC+(L.VH-(L.RY+480*L.SC))/2;
    await p.mouse.move(L.VW/2,below);await p.mouse.down();await p.mouse.move(L.VW/2+60,below-20);await p.mouse.move(L.VW/2+90,below-200);
    const pts=await p.evaluate(()=>GL.line.pts.map(q=>[Math.round(q[0]),Math.round(q[1])]));await p.mouse.up();
    ok(pts.every(q=>q[0]>=10&&q[0]<=350&&q[1]>=10&&q[1]<=470)&&p._errs.length===0,'stroke starting outside the field is clamped to it',JSON.stringify(pts.slice(0,3)));
    await p.context().close();
  }

  // 9) 很快的一筆（兩個點中間跨過尖刺）一樣會斷；10) 畫的時候按 R 重來：線消失、不算
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await p.evaluate(()=>GL.go(2));await p.evaluate(()=>GL.freeze(true));
    const sp=await p.evaluate(()=>GL.def.spikes[0]),a=await scr(p,sp.x-100,sp.y-4),c=await scr(p,sp.x+100,sp.y+4);
    await p.mouse.move(a.x,a.y);await p.mouse.down();await p.mouse.move(a.x+30,a.y);await p.mouse.move(c.x,c.y);   // 第二段一口氣跨過尖刺
    const l=await p.evaluate(()=>({line:!!GL.line,last:GL.lastLoop}));await p.mouse.up();
    ok(!l.line&&l.last&&l.last.why==='spike','fast stroke across a spike still breaks',JSON.stringify(l));
    await stroke(p,circ(80,400,40,16,0.6),false);await p.keyboard.press('r');await p.mouse.up();await p.waitForTimeout(100);
    ok((await p.evaluate(()=>({l:GL.loops,d:GL.drawing,line:GL.line})))?.l===0&&!(await p.evaluate(()=>GL.drawing||!!GL.line)),'R while drawing resets cleanly');
    await p.context().close();
  }

  // 11) 抓完最後一隻之後（結算前）再畫＝無效；Next 連點只前進一間
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await poll(p,()=>GL.flow==='play');await p.evaluate(()=>GL.freeze(true));
    await p.evaluate(()=>{GL.state.g.forEach((a,i)=>{a.x=150+(i%3)*30;a.y=220+Math.floor(i/3)*30;});});
    await stroke(p,circ(180,235,80));await poll(p,()=>!GL.drawing);
    await stroke(p,circ(180,235,60));const extra=await p.evaluate(()=>GL.loops);
    await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,5000);
    const s=await p.evaluate(()=>({info:document.getElementById('sInfo').textContent,on:document.querySelectorAll('#sStars i.on').length}));
    ok(extra===1&&s.info==='1 loop'&&s.on===3,'one loop catches all: singular text, 3 stars, later strokes ignored',JSON.stringify({extra,...s}));
    await p.dblclick('#bNext');await p.waitForTimeout(200);
    ok((await p.evaluate(()=>GL.room))===1,'double-click Next advances once',String(await p.evaluate(()=>GL.room)));
    await p.context().close();
  }

  // 12) 壞掉的試玩紀錄 → 重設，不當機
  {
    const p=await open(b,{width:390,height:844},'',{init:"try{localStorage.setItem('gooloop.proto1','{bad json');}catch(e){}"});
    await p.click('#bPlay');await poll(p,()=>GL.flow==='play');
    const st=await p.evaluate(()=>GL.stats());ok(st.v===1&&st.rooms.length===3&&p._errs.length===0,'corrupt stats reset');
    await p.context().close();
  }

  // 13) pointercancel（系統手勢搶走）＝不算；14) 亂畫 30 筆：不當機、聲音不殘留；15) 音樂關了再開：排程不落後
  {
    const p=await open(b,{width:390,height:844},'?dev=1');await p.click('#bPlay');await poll(p,()=>GL.flow==='play');
    const s=await scr(p,180,240);
    await p.mouse.move(s.x,s.y);await p.mouse.down();for(let i=1;i<=10;i++)await p.mouse.move(s.x+i*8,s.y+i*6);
    await p.evaluate(([x,y])=>{document.getElementById('cv').dispatchEvent(new PointerEvent('pointercancel',{pointerId:1,clientX:x,clientY:y,bubbles:true}));},[s.x+80,s.y+60]);
    await p.mouse.up();await p.waitForTimeout(100);
    ok((await p.evaluate(()=>GL.loops))===0&&!(await p.evaluate(()=>GL.drawing)),'pointercancel does not count');
    for(let i=0;i<30;i++){await p.mouse.move(s.x+Math.sin(i)*60,s.y+Math.cos(i*1.3)*80);await p.mouse.down();
      for(let k=1;k<=4;k++)await p.mouse.move(s.x+Math.sin(i+k)*90,s.y+Math.cos(i*1.3+k)*90);await p.mouse.up();}
    await p.waitForTimeout(1500);
    const a=await p.evaluate(()=>GLAUDIO.stats());
    ok(a&&a.active<=24&&a.skipped===0&&p._errs.length===0,'30 scribbles: no stuck voices, no errors',JSON.stringify({active:a&&a.active,skipped:a&&a.skipped,loops:await p.evaluate(()=>GL.loops)}));
    await p.click('#bMusic');await p.waitForTimeout(1200);await p.click('#bMusic');await p.waitForTimeout(1200);
    const s2=await p.evaluate(()=>GLAUDIO.stats());ok(s2.musicOn&&s2.late===0,'music off/on keeps schedule',JSON.stringify({late:s2.late,bars:s2.bars}));
    await p.context().close();
  }

  // 16) 第一次的提示（手指示範）：畫出第一個有效的圈之後就收掉；換房間也不再出現；第 1 間重來時再出現
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await poll(p,()=>GL.flow==='play');await p.evaluate(()=>GL.freeze(true));
    const h0=await p.evaluate(()=>GL.hint);await stroke(p,circ(180,240,40,16,0.4),false);const hDraw=await p.evaluate(()=>GL.hint);await p.mouse.up();
    const g=await p.evaluate(()=>{const a=GL.state.g[0];return [Math.max(40,Math.min(320,a.x)),Math.max(40,Math.min(440,a.y))];});
    await stroke(p,circ(g[0],g[1],30));await poll(p,()=>!GL.drawing);const h1=await p.evaluate(()=>GL.hint);
    await p.evaluate(()=>GL.go(1));const h2=await p.evaluate(()=>GL.hint);await p.evaluate(()=>GL.go(0));const h3=await p.evaluate(()=>GL.hint);
    ok(h0&&!hDraw&&!h1&&!h2&&h3,'first-time hint: on → hidden while drawing → off after first loop → off in room 2 → back on room 1 restart',JSON.stringify({h0,hDraw,h1,h2,h3}));
    await p.context().close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed${fail?' → '+fails.join(' | '):''}`);
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
