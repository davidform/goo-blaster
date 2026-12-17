// 試玩版的瀏覽器測試：真的開 Chromium 跑遊戲。
// 用法：node tools/test_proto.js [輸出資料夾]　（結果逐項印出 PASS/FAIL，最後一行是總結；有 FAIL 就回傳非 0）
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const HTML='file://'+path.resolve(__dirname,'..','index.html');
const OUT=process.argv[2]||'/tmp/jf-test';fs.mkdirSync(OUT,{recursive:true});
// 求解器找到的三星路線（角度°、力道）：node tools/solve.js 產生
const ROUTES=[[[272,0.9],[280,0.72]],[[296,0.78],[248,0.66]],[[284,0.72],[252,0.54],[312,0.54]],[[272,0.78],[240,0.66]]];
let pass=0,fail=0;const fails=[];
function ok(c,name,info){if(c){pass++;console.log('PASS',name,info||'');}else{fail++;fails.push(name);console.log('FAIL',name,info||'');}}
async function poll(p,fn,arg,ms){const t0=Date.now();for(;;){const v=await p.evaluate(fn,arg).catch(()=>null);if(v)return v;if(Date.now()-t0>(ms||8000))return null;await p.waitForTimeout(40);}}
async function open(b,vp,q,opts){
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:opts&&opts.dsf||1,hasTouch:!!(opts&&opts.touch),isMobile:!!(opts&&opts.mobile)});
  const p=await ctx.newPage();p._errs=[];p._reqs=[];
  p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
  p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))p._reqs.push(r.url())});
  await p.goto(HTML+(q||''));await poll(p,()=>!!window.JF);return p;
}
const waitRest=p=>poll(p,()=>JF.state.mode!=='fly',null,12000);
(async()=>{
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});

  // 1) 各種螢幕：版面、按鈕大小、文字不爆框、零錯誤零網路
  const VPS=[['phone-s',360,640],['pixel',412,915],['iphone',390,844],['tablet',768,1024],['desktop',1280,720],['landscape',844,390]];
  for(const lang of ['en','zh-Hant'])for(const [nm,w,h] of VPS){
    const p=await open(b,{width:w,height:h},'?lang='+lang);
    await p.screenshot({path:`${OUT}/title-${lang}-${nm}.png`});
    await p.click('#bPlay');await poll(p,()=>JF.flow==='play');await p.waitForTimeout(200);
    const r=await p.evaluate(()=>{const L=JF.layout,top=document.getElementById('hud').getBoundingClientRect();
      const btns=[...document.querySelectorAll('#hud button')].map(e=>e.getBoundingClientRect());
      const hr=document.getElementById('hRoom'),hf=document.getElementById('hFlings');
      const roomB=L.RY+480*L.SC,roomR=L.RX+360*L.SC,D=L.DRAG,mp=L.maxPull;
      // 沒有拉桿區：從提示起點往下／往左／往右都要拉得滿（往下拉＝往上射，是最常用的方向）
      return {sc:+L.SC.toFixed(3),roomTop:L.RY,hudBottom:top.bottom,roomB,roomR,VW:L.VW,VH:L.VH,inside:L.RX>=0&&roomR<=L.VW&&roomB<=L.VH,
        mp,below:Math.round(L.VH-D.y),left:Math.round(D.x),right:Math.round(L.VW-D.x),
        minBtn:Math.min(...btns.map(r=>Math.min(r.width,r.height))),
        overlap:btns.some((a,i)=>btns.some((c,j)=>j>i&&a.right>c.left&&c.right>a.left&&a.bottom>c.top&&c.bottom>a.top)),
        clipRoom:hr.scrollWidth>hr.clientWidth+1,clipFl:hf.scrollWidth>hf.clientWidth+1};});
    ok(r.roomTop>=r.hudBottom-1&&r.inside&&r.below>=r.mp+8&&r.left>=r.mp*0.85&&r.right>=r.mp*0.85&&r.mp>=100&&r.sc>=0.6&&r.minBtn>=44&&!r.overlap&&!r.clipRoom&&!r.clipFl,`layout ${lang} ${nm}`,JSON.stringify(r));
    await p.screenshot({path:`${OUT}/play-${lang}-${nm}.png`});
    ok(p._errs.length===0&&p._reqs.length===0,`no errors/requests ${lang} ${nm}`,JSON.stringify([p._errs,p._reqs]));
    await p.context().close();
  }

  // 2) 全部 4 間用求解器路線三星通關，走完結算與結尾畫面
  {
    const p=await open(b,{width:412,height:915},'',{dsf:2});
    await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    for(let i=0;i<4;i++){
      for(const [a,pw] of ROUTES[i]){await poll(p,()=>JF.state.mode==='stuck');const okL=await p.evaluate(([a,pw])=>JF.shoot(a,pw),[a,pw]);if(!okL)break;await waitRest(p);}
      const won=await poll(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
      const s=await p.evaluate(()=>({got:JF.state.got,l:JF.state.launches,info:document.getElementById('sInfo').textContent}));
      ok(won&&s.got===7&&s.l===ROUTES[i].length,`room ${i+1} 3-star route`,JSON.stringify(s));
      if(i===0||i===3)await p.screenshot({path:`${OUT}/won-room${i+1}.png`});
      await p.click('#bNext');
    }
    const end=await poll(p,()=>JF.flow==='end'&&!document.getElementById('ovEnd').classList.contains('hide'));
    const st=await p.evaluate(()=>JF.stats());
    ok(end&&st.rooms.every(r=>r.best===3&&r.wins===1),'end screen + stats saved',JSON.stringify(st.rooms));
    await p.screenshot({path:`${OUT}/end.png`});
    // 結尾畫面的「▶」可以回到指定房間重玩，會記成 replay
    await p.click('#endRooms div:nth-child(3) button');await poll(p,()=>JF.flow==='play'&&JF.room===2);
    ok((await p.evaluate(()=>JF.stats().rooms[2].replays))===1,'replay from end screen counted');
    ok(p._errs.length===0,'no errors during full run',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 3) 在畫面上用真的滑鼠拖曳：方向與力道要跟預期一致（起點不限）
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    const cases=[[-60,0.75],[-100,0.4],[-20,0.95],[-150,0.2]];
    for(const [deg,pw] of cases){
      await p.evaluate(()=>JF.go(0));await poll(p,()=>JF.state.mode==='stuck'&&JF.state.launches===0);
      const L=await p.evaluate(()=>JF.layout),d=await p.evaluate(([a,b])=>JF.pullFor(a,b),[deg,pw]);
      const x0=L.DRAG.x,y0=L.DRAG.y;
      await p.mouse.move(x0,y0);await p.mouse.down();for(let i=1;i<=8;i++){await p.mouse.move(x0+d.dx*i/8,y0+d.dy*i/8);await p.waitForTimeout(16);}
      await p.mouse.up();
      const v=await poll(p,()=>JF.state.launches===1?{vx:JF.state.vx,vy:JF.state.vy,mode:JF.state.mode}:null,null,2000);
      // 起飛後第一幀已經受重力影響；改用發射紀錄比對
      const rec=await p.evaluate(()=>JF.lastShot);
      const da=rec?Math.abs(((rec.deg-deg)+540)%360-180):999;
      ok(v&&rec&&da<1.2&&Math.abs(rec.p-pw)<0.02&&rec.src==='screen',`screen drag ${deg}° p${pw}`,JSON.stringify({rec,da}));
    }
    // 起點不限：房間外的上方空白、房間裡離果凍很遠的角落、房間外的下方空白、頂端列（按鈕以外）
    {const L=await p.evaluate(()=>JF.layout),d=await p.evaluate(()=>JF.pullFor(-62,0.85)),u=await p.evaluate(()=>JF.pullFor(-118,0.5)),rb=L.RY+480*L.SC;
      const starts=[['band-top',L.VW*0.3,(L.RY+56)/2,u,-118,0.5],['room-corner',L.RX+360*L.SC-30,L.RY+30,d,-62,0.85],['band-bottom',L.VW*0.7,(rb+L.VH)/2,u,-118,0.5],['hud-text',40,22,d,-62,0.85]];
      for(const [nm,x,y,v,wd,wp] of starts){
        await p.evaluate(()=>JF.go(0));await poll(p,()=>JF.state.mode==='stuck'&&JF.state.launches===0);
        await p.evaluate(()=>{window.__ls=JF.lastShot});
        await p.mouse.move(x,y);await p.mouse.down();for(let i=1;i<=8;i++){await p.mouse.move(x+v.dx*i/8,y+v.dy*i/8);await p.waitForTimeout(16);}await p.mouse.up();
        const rec=await poll(p,()=>JF.lastShot!==window.__ls?JF.lastShot:null,null,2000);
        ok(rec&&Math.abs(rec.deg-wd)<1.2&&Math.abs(rec.p-wp)<0.02&&rec.src==='screen',`drag starting at ${nm}`,JSON.stringify({x:Math.round(x),y:Math.round(y),rec}));
      }}
    // 直接拉果凍本體也可以
    await p.evaluate(()=>JF.go(0));await poll(p,()=>JF.state.mode==='stuck'&&JF.state.launches===0);
    {const L=await p.evaluate(()=>JF.layout),s=await p.evaluate(()=>({x:JF.state.x,y:JF.state.y}));const jx=L.RX+s.x*L.SC,jy=L.RY+s.y*L.SC;
      await p.mouse.move(jx,jy);await p.mouse.down();for(let i=1;i<=8;i++){await p.mouse.move(jx-6*i,jy+8*i);await p.waitForTimeout(16);}await p.mouse.up();
      const st=await p.evaluate(()=>JF.stats().input);ok(st.jelly===1,'pull from jelly body',JSON.stringify(st));}
    // 往牆裡面拉＝被擋下來，不發射、有「咚」
    await p.evaluate(()=>JF.go(0));await poll(p,()=>JF.state.mode==='stuck'&&JF.state.launches===0);
    {const L=await p.evaluate(()=>JF.layout),x0=L.DRAG.x,y0=L.DRAG.y;await p.mouse.move(x0,y0);await p.mouse.down();
      for(let i=1;i<=8;i++){await p.mouse.move(x0,y0-10*i);await p.waitForTimeout(16);}   // 往上拉＝往下射＝撞地板
      await p.screenshot({path:`${OUT}/blocked.png`});await p.mouse.up();await p.waitForTimeout(150);
      const s=await p.evaluate(()=>({l:JF.state.launches,b:(JFAUDIO.stats()||{counts:{}}).counts.blocked||0}));ok(s.l===0&&s.b>=1,'blocked direction does not launch',JSON.stringify(s));}
    // 拉一點點又放回原點（< 10 px）＝取消
    {const L=await p.evaluate(()=>JF.layout),x0=L.DRAG.x,y0=L.DRAG.y;await p.mouse.move(x0,y0);await p.mouse.down();await p.mouse.move(x0-30,y0+30);await p.mouse.move(x0-3,y0+3);await p.mouse.up();
      await p.waitForTimeout(150);ok((await p.evaluate(()=>JF.state.launches))===0,'small pull cancels');}
    // 拉的時候截圖（預覽軌跡＋橡皮筋）
    {const L=await p.evaluate(()=>JF.layout),x0=L.DRAG.x,y0=L.DRAG.y,d=await p.evaluate(()=>JF.pullFor(-58,0.8));
      await p.mouse.move(x0,y0);await p.mouse.down();for(let i=1;i<=8;i++){await p.mouse.move(x0+d.dx*i/8,y0+d.dy*i/8);await p.waitForTimeout(16);}
      await p.screenshot({path:`${OUT}/aiming.png`});await p.mouse.up();}
    ok(p._errs.length===0,'no errors (mouse)',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 4) 觸控拖曳（CDP 送真的 touch 事件）
  {
    const p=await open(b,{width:412,height:915},'',{touch:true,mobile:true,dsf:2.6});
    await p.tap('#bPlay');await poll(p,()=>JF.flow==='play');
    const cdp=await p.context().newCDPSession(p);
    const L=await p.evaluate(()=>JF.layout),d=await p.evaluate(()=>JF.pullFor(-75,0.7)),x0=L.DRAG.x,y0=L.DRAG.y;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x0,y:y0}]});
    for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x0+d.dx*i/8,y:y0+d.dy*i/8}]});await p.waitForTimeout(16);}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const rec=await poll(p,()=>JF.lastShot,null,2000);
    ok(rec&&Math.abs(rec.deg+75)<1.5&&Math.abs(rec.p-0.7)<0.03&&rec.src==='screen','touch drag on screen',JSON.stringify(rec));
    ok(p._errs.length===0,'no errors (touch)',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 5) 掉進尖刺 → 爆開 → 0.45 秒後自動重來，不卡住
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await p.evaluate(()=>JF.go(1));await poll(p,()=>JF.state.mode==='stuck');
    await p.evaluate(()=>JF.shoot(-20,0.5));   // 第 2 間：往右下的尖刺
    const popped=await poll(p,()=>JF.state.mode==='pop',null,4000);
    const back=await poll(p,()=>JF.state.mode==='stuck'&&JF.state.launches===0,null,4000);
    const st=await p.evaluate(()=>JF.stats().rooms[1]);
    ok(popped&&back&&st.pops===1&&st.tries===2,'spike pop auto-restarts',JSON.stringify(st));
    await p.context().close();
  }

  // 6) 鍵盤：方向鍵瞄準、空白鍵發射、R 重來
  {
    const p=await open(b,{width:1280,height:720});await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    await p.keyboard.press('ArrowLeft');for(let i=0;i<3;i++)await p.keyboard.press('ArrowUp');
    await p.keyboard.press('Space');const rec=await poll(p,()=>JF.lastShot,null,2000);
    ok(rec&&rec.src==='key'&&Math.abs(rec.deg+63)<0.5,'keyboard aim + launch',JSON.stringify(rec));
    await waitRest(p);await p.keyboard.press('r');await p.waitForTimeout(100);
    ok((await p.evaluate(()=>JF.state.launches))===0,'R restarts room');
    await p.context().close();
  }

  // 7) 聲音：即時排程不落後、不爆音；切到背景會暫停、回來不補放
  {
    const p=await open(b,{width:390,height:844},'?dev=1');await p.click('#bPlay');await poll(p,()=>JF.flow==='play');
    let peakM=0;for(let i=0;i<40;i++){await p.waitForTimeout(100);peakM=Math.max(peakM,await p.evaluate(()=>JFAUDIO.meter()));if(i%10===0)await p.evaluate(()=>JF.shoot(-70,0.6+Math.random()*0.3));}
    let s=await p.evaluate(()=>JFAUDIO.stats());
    ok(s&&s.state==='running'&&s.late===0&&s.skipped===0&&s.peak<=40&&s.bars>=1,'live scheduler on time',JSON.stringify({late:s.late,skip:s.skipped,peak:s.peak,bars:s.bars,meter:peakM.toFixed(3)}));
    ok(peakM<=1.0,'live output does not clip',peakM.toFixed(3));
    const before=await p.evaluate(()=>JFAUDIO.stats().scheduled);
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    await p.waitForTimeout(1500);
    const mid=await p.evaluate(()=>JFAUDIO.stats());
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    await p.waitForTimeout(600);
    const after=await p.evaluate(()=>JFAUDIO.stats());
    ok(mid.state==='suspended'&&after.state==='running'&&after.scheduled-mid.scheduled<40,'suspend on hide, no backlog on return',JSON.stringify({mid:[mid.state,mid.scheduled],after:[after.state,after.scheduled],before}));
    // 音樂／音效開關
    await p.click('#bMusic');await p.click('#bSfx');
    s=await p.evaluate(()=>JFAUDIO.stats());ok(!s.musicOn&&!s.sfxOn,'music and sfx toggles');
    await p.screenshot({path:`${OUT}/dev-overlay.png`});
    ok(p._errs.length===0,'no errors (audio)',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 8) 離線把整首歌（前奏＋32 小節）連同所有音效算一遍：不爆音、沒有斷掉的空白
  {
    const p=await open(b,{width:390,height:844});
    const r=await p.evaluate(async()=>{
      const T=80,sfx=[];const names=['launch','stick','bounce','glass','star','jar','pop','blocked','ui'];
      for(let t=10;t<T-2;t+=1.7){const n=names[Math.floor(t)%names.length];sfx.push({t,name:n,o:{p:0.8,spd:800,n:1+Math.floor(t)%3,stars:3}});}
      sfx.sort((a,b)=>a.t-b.t);
      const {buf,stats}=await JFAUDIO.render(T,{segs:[{until:40},{until:60,reed:true},{until:T,idle:true}],sfx});
      const a=buf.getChannelData(0),c=buf.getChannelData(1),sr=buf.sampleRate;let pk=0,clip=0;const win=Math.floor(sr*0.25),rms=[];
      for(let i=0;i<a.length;i+=win){let s=0;for(let j=i;j<Math.min(a.length,i+win);j++){const v=Math.max(Math.abs(a[j]),Math.abs(c[j]));if(v>pk)pk=v;if(v>=0.999)clip++;s+=a[j]*a[j];}rms.push(Math.sqrt(s/win));}
      // 轉成 16-bit WAV（單聲道 22.05 kHz），給 Python 分析
      const ds=2,n=Math.floor(a.length/ds),wav=new DataView(new ArrayBuffer(44+n*2));const W=(o,s)=>{for(let i=0;i<s.length;i++)wav.setUint8(o+i,s.charCodeAt(i));};
      W(0,'RIFF');wav.setUint32(4,36+n*2,true);W(8,'WAVEfmt ');wav.setUint32(16,16,true);wav.setUint16(20,1,true);wav.setUint16(22,1,true);wav.setUint32(24,sr/ds,true);wav.setUint32(28,sr/ds*2,true);wav.setUint16(32,2,true);wav.setUint16(34,16,true);W(36,'data');wav.setUint32(40,n*2,true);
      for(let i=0;i<n;i++){const v=(a[i*ds]+c[i*ds])/2;wav.setInt16(44+i*2,Math.max(-32767,Math.min(32767,Math.round(v*32767))),true);}
      let bin='';const u8=new Uint8Array(wav.buffer);for(let i=0;i<u8.length;i+=8192)bin+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));
      return {pk,clip,rms,stats,wav:btoa(bin)};});
    fs.writeFileSync(`${OUT}/song-offline.wav`,Buffer.from(r.wav,'base64'));
    const after=r.rms.slice(4);const minR=Math.min(...after),silent=after.filter(v=>v<0.003).length;
    ok(r.pk<1.0&&r.clip===0,'offline render: no clipping',`peak ${r.pk.toFixed(3)}`);
    ok(silent===0,'offline render: no silent gaps after start',`min rms ${minR.toFixed(4)} silentWindows ${silent}`);
    ok(r.stats.bars>=36&&r.stats.skipped===0,'offline render: full song scheduled',JSON.stringify({bars:r.stats.bars,peak:r.stats.peak,skip:r.stats.skipped,scheduled:r.stats.scheduled}));
    fs.writeFileSync(`${OUT}/song-rms.json`,JSON.stringify(r.rms));
    await p.context().close();
  }

  // 9) CPU 節流 4 倍、拉弓時持續移動（每幀重算預覽）。容器是軟體繪圖、手機是 GPU，
  //    所以驗收看 dsf 1 的畫面更新率＋每幀 JS 耗時；dsf 2 的數字只記錄不驗收。
  if(process.env.SKIP_PERF)console.log('SKIP perf (parallel run)');else for(const dsf of [1,2]){
    const p=await open(b,{width:412,height:915},'?dev=1',{dsf});await p.click('#bPlay');await p.evaluate(()=>JF.go(2));
    const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    const L=await p.evaluate(()=>JF.layout),x0=L.DRAG.x,y0=L.DRAG.y;
    await p.mouse.move(x0,y0);await p.mouse.down();
    let m=0;const t0=Date.now();while(Date.now()-t0<3000){m++;await p.mouse.move(x0-30-20*Math.sin(m/5),y0+50+10*Math.cos(m/7));await p.waitForTimeout(16);}
    const r=await p.evaluate(()=>({fps:+(document.getElementById('dev').textContent.match(/fps (\d+)/)||[0,0])[1],js:JF.perf.js,jsMax:JF.perf.jsMax}));
    await p.mouse.up();await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    const info=JSON.stringify({fps:r.fps,jsAvg:r.js.toFixed(2),jsMax:r.jsMax.toFixed(1)});
    // 同一份程式連跑三次 FPS 是 38～53（軟體繪圖的雜訊），JS 耗時穩定 ~2.7 ms → 硬門檻放 JS，FPS 只要求底線 30
    if(dsf===1)ok(r.fps>=30&&r.js<8,'CPU x4 aiming, dsf 1',info);else console.log('INFO CPU x4 aiming, dsf 2 (software raster)',info);
    await p.context().close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed${fail?' → '+fails.join(' | '):''}`);
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
