// 第二輪：邊角案例（極端螢幕、拉到一半轉向、儲存被擋、沒有音訊、多指、亂點、壞掉的存檔…）
// 用法：node tools/test_edge.js [輸出資料夾]
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const HTML='file://'+path.resolve(__dirname,'..','index.html');
const OUT=process.argv[2]||'/tmp/jf-edge';fs.mkdirSync(OUT,{recursive:true});
let pass=0,fail=0;const fails=[];
function ok(c,name,info){if(c){pass++;console.log('PASS',name,info||'');}else{fail++;fails.push(name);console.log('FAIL',name,info||'');}}
async function poll(p,fn,arg,ms){const t0=Date.now();for(;;){const v=await p.evaluate(fn,arg).catch(()=>null);if(v)return v;if(Date.now()-t0>(ms||6000))return null;await p.waitForTimeout(40);}}
async function open(b,vp,q,o){o=o||{};
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:o.dsf||1,hasTouch:!!o.touch,isMobile:!!o.mobile});
  if(o.init)await ctx.addInitScript(o.init);
  const p=await ctx.newPage();p._errs=[];p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
  await p.goto(HTML+(q||''));await poll(p,()=>!!window.JF);return p;}
const padC=async p=>{const L=await p.evaluate(()=>JF.layout);return [L.DRAG.x,L.DRAG.y,L];};   // 提示動畫的起點（拖曳本身哪裡都可以）
async function drag(p,x0,y0,dx,dy,up){await p.mouse.move(x0,y0);await p.mouse.down();for(let i=1;i<=8;i++){await p.mouse.move(x0+dx*i/8,y0+dy*i/8);await p.waitForTimeout(16);}if(up!==false)await p.mouse.up();}
(async()=>{
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});

  // 1) 極端螢幕
  for(const [nm,w,h] of [['se1',320,568],['fold',280,653],['square',600,600],['fhd',1920,1080],['ultrawide',2560,1080],['short-wide',740,360]]){
    const p=await open(b,{width:w,height:h});await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    const r=await p.evaluate(()=>{const L=JF.layout,D=L.DRAG,rr=L.RX+360*L.SC,rb=L.RY+480*L.SC;
      const btn=[...document.querySelectorAll('#hud button')].map(e=>e.getBoundingClientRect());
      return {sc:+L.SC.toFixed(3),inside:L.RX>=0&&rr<=L.VW&&rb<=L.VH,mp:L.maxPull,below:Math.round(L.VH-D.y),side:Math.round(Math.min(D.x,L.VW-D.x)),
        minBtn:Math.min(...btn.map(r=>Math.min(r.width,r.height))),hudFits:btn.every(r=>r.right<=innerWidth&&r.left>=0)};});
    ok(r.inside&&r.below>=r.mp+8&&r.side>=r.mp*0.85&&r.mp>=100&&r.sc>=0.45&&r.minBtn>=44&&r.hudFits&&p._errs.length===0,`viewport ${nm} ${w}x${h}`,JSON.stringify(r));
    await p.screenshot({path:`${OUT}/vp-${nm}.png`});await p.context().close();
  }

  // 2) 拉到一半轉向（重新排版），再放手：不當機、背景重畫
  {
    const p=await open(b,{width:412,height:915});await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    const [x0,y0]=await padC(p);await drag(p,x0,y0,-40,60,false);
    await p.setViewportSize({width:915,height:412});await p.waitForTimeout(200);await p.mouse.move(x0-50,y0+70);await p.mouse.up();
    await p.waitForTimeout(400);const L=await p.evaluate(()=>JF.layout);
    ok(p._errs.length===0&&L.VW===915&&L.RX>200&&Math.abs(L.DRAG.x-L.VW/2)<20,'rotate mid-pull',JSON.stringify({errs:p._errs,RX:L.RX,DRAG:L.DRAG}));
    await p.screenshot({path:`${OUT}/rotated.png`});
    // 轉回來之後還能正常拉
    await p.setViewportSize({width:412,height:915});await poll(p,()=>JF.layout.VW===412);await p.evaluate(()=>JF.go(0));await poll(p,()=>JF.state.mode==='stuck'&&JF.state.launches===0);
    const [a,c]=await padC(p);const d=await p.evaluate(()=>JF.pullFor(-70,0.6));await drag(p,a,c,d.dx,d.dy);
    const rec=await poll(p,()=>JF.lastShot);ok(rec&&Math.abs(rec.deg+70)<1.5,'pull works after rotate back',JSON.stringify(rec));
    await p.context().close();
  }

  // 3) localStorage 整個被擋（無痕模式、iframe 限制）
  {
    const p=await open(b,{width:390,height:844},'',{init:"Storage.prototype.getItem=function(){throw new Error('blocked')};Storage.prototype.setItem=function(){throw new Error('blocked')};"});
    await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    await p.evaluate(()=>JF.shoot(272,0.9));await poll(p,()=>JF.state.mode==='stuck'&&JF.state.launches===1);
    await p.evaluate(()=>JF.shoot(280,0.72));const won=await poll(p,()=>JF.flow==='won',null,5000);
    ok(won&&p._errs.length===0,'storage blocked: still playable',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 4) 沒有 Web Audio
  {
    const p=await open(b,{width:390,height:844},'?dev=1',{init:'delete window.AudioContext;delete window.webkitAudioContext;'});
    await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    const [x0,y0]=await padC(p);const d=await p.evaluate(()=>JF.pullFor(-80,0.5));await drag(p,x0,y0,d.dx,d.dy);
    const rec=await poll(p,()=>JF.lastShot);await p.click('#bMusic');await p.click('#bSfx');
    ok(rec&&p._errs.length===0&&(await p.evaluate(()=>JFAUDIO.stats()))===null,'no Web Audio: silent but playable',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 5) 語言參數亂填 → 英文；切換語言會記住
  {
    const p=await open(b,{width:390,height:844},'?lang=xx');
    ok((await p.textContent('#bPlay'))==='Play','bad lang param falls back to English');
    await p.click('#bLang');ok((await p.textContent('#bPlay'))==='開始','toggle to zh-Hant');
    await p.goto(HTML);await poll(p,()=>!!window.JF);
    ok((await p.textContent('#bPlay'))==='開始'&&(await p.evaluate(()=>document.documentElement.lang))==='zh-Hant','language remembered after reload');
    await p.context().close();
  }

  // 6) 多指：第一指拉弓時第二指按下去不干擾
  {
    const p=await open(b,{width:412,height:915},'',{touch:true,mobile:true});await p.tap('#bPlay');await poll(p,()=>JF.flow==='play');
    const cdp=await p.context().newCDPSession(p);const [x0,y0]=await padC(p);const d=await p.evaluate(()=>JF.pullFor(-65,0.7));
    const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
    await T('touchStart',[{x:x0,y:y0,id:1}]);
    for(let i=1;i<=6;i++){await T('touchMove',[{x:x0+d.dx*i/8,y:y0+d.dy*i/8,id:1}]);await p.waitForTimeout(16);}
    await T('touchStart',[{x:x0+d.dx*6/8,y:y0+d.dy*6/8,id:1},{x:60,y:y0-20,id:2}]);
    await T('touchMove',[{x:x0+d.dx,y:y0+d.dy,id:1},{x:120,y:y0+40,id:2}]);
    await T('touchMove',[{x:x0+d.dx,y:y0+d.dy,id:1}]);   // 只剩第一指＝第二指放開（CDP：跟上一個事件比，少掉的點就是放開）
    await p.waitForTimeout(80);const mid=await p.evaluate(()=>JF.state.launches);
    await T('touchEnd',[]);const rec=await poll(p,()=>JF.lastShot,null,2000);
    ok(mid===0&&rec&&Math.abs(rec.deg+65)<2&&Math.abs(rec.p-0.7)<0.04,'second finger ignored',JSON.stringify({mid,rec}));
    await p.context().close();
  }

  // 7) 飛行中再拉＝無效；8) Next 連點只前進一間；9) 直接進罐、零星
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    await p.evaluate(()=>JF.shoot(-90,1));const [x0,y0]=await padC(p);await drag(p,x0,y0,-30,60);
    await poll(p,()=>JF.state.mode!=='fly');ok((await p.evaluate(()=>JF.state.launches))===1,'pull during flight ignored');
    await p.evaluate(()=>JF.go(0));await poll(p,()=>JF.state.mode==='stuck');
    await p.evaluate(()=>JF.shoot(280,0.78));   // 求解器：一發直接進罐
    await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,5000);
    const s=await p.evaluate(()=>({info:document.getElementById('sInfo').textContent,on:document.querySelectorAll('#sStars i.on').length}));
    ok(s.info==='1 fling','direct jar shot: singular text + stars shown',JSON.stringify(s));
    await p.dblclick('#bNext');await p.waitForTimeout(200);
    ok((await p.evaluate(()=>JF.room))===1,'double-click Next advances once',String(await p.evaluate(()=>JF.room)));
    await p.context().close();
  }

  // 10) 壞掉／舊版的試玩紀錄 → 重設，不當機
  {
    const p=await open(b,{width:390,height:844},'',{init:"try{localStorage.setItem('jellyfling.proto1','{bad json');}catch(e){}"});
    await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    const st=await p.evaluate(()=>JF.stats());ok(st.v===2&&st.rooms.length===4&&st.input.screen===0&&p._errs.length===0,'corrupt stats reset');
    await p.context().close();
  }

  // 10b) 舊版（有拉桿區的 v1）紀錄 → 升到 v2：星星、次數都留著，舊拉桿次數另存 pad
  {
    const old=JSON.stringify({v:1,plays:3,sec:400,rooms:[0,1,2,3].map(i=>({tries:2+i,wins:1,best:3-(i%2),fewest:2,replays:0,pops:i})),input:{pad:9,jelly:2,key:1}});
    const p=await open(b,{width:390,height:844},'',{init:`try{localStorage.setItem('jellyfling.proto1',${JSON.stringify(old)});}catch(e){}`});
    await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    const st=await p.evaluate(()=>JF.stats());
    ok(st.v===2&&st.rooms.map(r=>r.best).join()==='3,2,3,2'&&st.plays>=3&&st.input.pad===9&&st.input.jelly===2&&st.input.screen===0&&p._errs.length===0,'v1 stats migrate (stars kept)',JSON.stringify({v:st.v,best:st.rooms.map(r=>r.best),input:st.input,plays:st.plays}));
    await p.context().close();
  }

  // 11) pointercancel（系統手勢搶走）＝不發射；12) 連續亂拉 20 次，拉弓聲不殘留
  {
    const p=await open(b,{width:390,height:844},'?dev=1');await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    const [x0,y0]=await padC(p);
    await p.mouse.move(x0,y0);await p.mouse.down();await p.mouse.move(x0-40,y0+60);
    await p.evaluate(([x,y])=>{const e=new PointerEvent('pointercancel',{pointerId:1,clientX:x,clientY:y,bubbles:true});document.getElementById('cv').dispatchEvent(e);},[x0-40,y0+60]);
    await p.mouse.up();await p.waitForTimeout(100);
    ok((await p.evaluate(()=>JF.state.launches))===0,'pointercancel does not launch');
    for(let i=0;i<20;i++){await p.mouse.move(x0,y0);await p.mouse.down();await p.mouse.move(x0+15*Math.sin(i),y0+30);await p.mouse.move(x0,y0);await p.mouse.up();}
    await p.waitForTimeout(700);
    const a=await p.evaluate(()=>JFAUDIO.stats());
    ok(a&&a.active<=12&&p._errs.length===0,'no stuck stretch voices after spam',JSON.stringify({active:a&&a.active,launches:await p.evaluate(()=>JF.state.launches)}));
    // 13) 音樂關了再開：排程繼續、沒有落後
    await p.click('#bMusic');await p.waitForTimeout(1200);await p.click('#bMusic');await p.waitForTimeout(1200);
    const s2=await p.evaluate(()=>JFAUDIO.stats());ok(s2.musicOn&&s2.late===0,'music off/on keeps schedule',JSON.stringify({late:s2.late,bars:s2.bars}));
    await p.context().close();
  }

  // 14) 第 3 間棉花糖連彈：碰撞音往上爬、同時發聲不爆量
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await p.evaluate(()=>JF.go(2));await poll(p,()=>JF.state.mode==='stuck');
    await p.evaluate(()=>JF.shoot(306,0.53));   // 先撞棉花糖再進罐（308°/0.48 是直接進罐，不會彈）
    const won=await poll(p,()=>JF.flow==='won',null,6000);const a=await p.evaluate(()=>JFAUDIO.stats());
    ok(won&&a.counts.bounce>=1&&a.peak<=40&&a.skipped===0,'marshmallow bounce win + audio',JSON.stringify({won:!!won,bounce:a.counts.bounce,peak:a.peak,skip:a.skipped}));
    await p.context().close();
  }

  // 15) 卡關提示：同一間彈 5 次沒過才出現；爆掉重來不歸零；換房間歸零
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await p.evaluate(()=>JF.go(1));
    const h=[];for(let i=0;i<5;i++){await poll(p,()=>JF.state.mode==='stuck');h.push(await p.evaluate(()=>JF.hint));await p.evaluate(()=>JF.shoot(-90,0.3));await poll(p,()=>JF.state.mode==='stuck');}
    const on=await p.evaluate(()=>JF.hint);await p.waitForTimeout(300);await p.screenshot({path:`${OUT}/hint-room2.png`});
    await p.evaluate(()=>JF.shoot(-20,0.5));await poll(p,()=>JF.state.mode==='pop');await poll(p,()=>JF.state.mode==='stuck'&&JF.state.launches===0,null,3000);
    const afterPop=await p.evaluate(()=>JF.hint);
    await p.evaluate(()=>JF.go(2));const nextRoom=await p.evaluate(()=>JF.hint);
    ok(h.every(x=>!x)&&on&&afterPop&&!nextRoom&&(await p.evaluate(()=>JF.stats().rooms[1].hint))===1,'stuck hint appears after 5 flings',JSON.stringify({before:h,on,afterPop,nextRoom}));
    await p.context().close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed${fail?' → '+fails.join(' | '):''}`);
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
