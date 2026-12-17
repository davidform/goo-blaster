// 試玩版②的瀏覽器測試：真的開 Chromium、用真的滑鼠／觸控畫圈。
// 用法：node tools/test_proto.js [輸出資料夾]　（逐項印 PASS/FAIL，最後一行是總結；有 FAIL 就回傳非 0；SKIP_PERF=1 跳過效能）
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const HTML='file://'+path.resolve(__dirname,'..','index.html');
const OUT=process.argv[2]||'/tmp/gl-test';fs.mkdirSync(OUT,{recursive:true});
let pass=0,fail=0;const fails=[];
function ok(c,name,info){if(c){pass++;console.log('PASS',name,info||'');}else{fail++;fails.push(name);console.log('FAIL',name,info||'');}}
async function poll(p,fn,arg,ms){const t0=Date.now();for(;;){const v=await p.evaluate(fn,arg).catch(()=>null);if(v)return v;if(Date.now()-t0>(ms||8000))return null;await p.waitForTimeout(40);}}
async function open(b,vp,q,o){o=o||{};
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:o.dsf||1,hasTouch:!!o.touch,isMobile:!!o.mobile});
  const p=await ctx.newPage();p._errs=[];p._reqs=[];
  p.on('pageerror',e=>p._errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p._errs.push(m.text())});
  p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))p._reqs.push(r.url())});
  await p.goto(HTML+(q||''));await poll(p,()=>!!window.GL);return p;
}
// 在目前（凍結的）軟糖位置上找「一圈能抓最多」的圓：不碰尖刺、剪剪蟲在圈外
const BEST=`(()=>{const C=GLCORE,st=GL.state,d=GL.def,al=st.g.filter(a=>a.alive);let best=null;
  for(const R0 of [Math.min(100,d.ink*0.9/(2*Math.PI))*0.95,60,40,24]){
    const cands=[];al.forEach(a=>{cands.push([a.x,a.y]);for(let k=0;k<8;k++)cands.push([a.x+Math.cos(k*Math.PI/4)*R0*0.5,a.y+Math.sin(k*Math.PI/4)*R0*0.5]);al.forEach(b=>{if(b.id>a.id)cands.push([(a.x+b.x)/2,(a.y+b.y)/2]);});});
    for(let [x,y] of cands){x=Math.max(C.M+R0+2,Math.min(C.W0-C.M-R0-2,x));y=Math.max(C.M+R0+2,Math.min(C.H0-C.M-R0-2,y));   // 整個圓都在場地裡（滑鼠才不會跑出視窗）
      if(d.spikes.some(s=>Math.abs(Math.hypot(s.x-x,s.y-y)-R0)<s.r+9))continue;
      if(st.cut&&Math.hypot(st.cut.x-x,st.cut.y-y)<R0+C.CUT_R+10)continue;
      const ids=al.filter(a=>Math.hypot(a.x-x,a.y-y)<R0-6).map(a=>a.id),amb=al.some(a=>Math.abs(Math.hypot(a.x-x,a.y-y)-R0)<6);
      if(ids.length&&!amb&&(!best||ids.length>best.ids.length))best={x,y,R:R0,ids};}
    if(best)return best;}
  return null;})()`;
// 用真的滑鼠畫一個圓（畫到 350°，放手時自動收口）
async function mouseCircle(p,x,y,R,o){o=o||{};const L=await p.evaluate(()=>GL.layout),s=await p.evaluate(([x,y])=>GL.toScreen(x,y),[x,y]),r=R*L.SC,n=o.n||36;
  await p.mouse.move(s.x+r,s.y);await p.mouse.down();
  for(let i=1;i<=n;i++){const a=i/n*Math.PI*2*(o.turn||0.97);await p.mouse.move(s.x+Math.cos(a)*r,s.y+Math.sin(a)*r);if(o.wait!==0)await p.waitForTimeout(o.wait||8);}
  const pv=await p.evaluate(()=>GL.preview);if(o.hold)return pv;await p.mouse.up();return pv;}
(async()=>{
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});

  // 1) 各種螢幕：版面、按鈕大小、文字不爆框、零錯誤零網路
  const VPS=[['phone-s',360,640],['pixel',412,915],['iphone',390,844],['tablet',768,1024],['desktop',1280,720],['landscape',844,390]];
  for(const lang of ['en','zh-Hant'])for(const [nm,w,h] of VPS){
    const p=await open(b,{width:w,height:h},'?lang='+lang);
    await p.screenshot({path:`${OUT}/title-${lang}-${nm}.png`});
    await p.click('#bPlay');await poll(p,()=>GL.flow==='play');await p.waitForTimeout(200);
    const r=await p.evaluate(()=>{const L=GL.layout,top=document.getElementById('hud').getBoundingClientRect();
      const btns=[...document.querySelectorAll('#hud button')].map(e=>e.getBoundingClientRect());
      const hr=document.getElementById('hRoom'),hs=document.getElementById('hStatus'),rb=L.RY+480*L.SC,rr=L.RX+360*L.SC;
      return {sc:+L.SC.toFixed(3),roomTop:L.RY,hudBottom:top.bottom,inside:L.RX>=0&&rr<=L.VW&&rb<=L.VH,
        minBtn:Math.min(...btns.map(r=>Math.min(r.width,r.height))),
        overlap:btns.some((a,i)=>btns.some((c,j)=>j>i&&a.right>c.left&&c.right>a.left&&a.bottom>c.top&&c.bottom>a.top)),
        clipRoom:hr.scrollWidth>hr.clientWidth+1,clipSt:hs.scrollWidth>hs.clientWidth+1};});
    ok(r.roomTop>=r.hudBottom-1&&r.inside&&r.sc>=0.6&&r.minBtn>=44&&!r.overlap&&!r.clipRoom&&!r.clipSt,`layout ${lang} ${nm}`,JSON.stringify(r));
    await p.screenshot({path:`${OUT}/play-${lang}-${nm}.png`});
    ok(p._errs.length===0&&p._reqs.length===0,`no errors/requests ${lang} ${nm}`,JSON.stringify([p._errs,p._reqs]));
    await p.context().close();
  }

  // 2) 三間全部用真的滑鼠畫圈過關（軟糖凍住，所以每一圈抓到誰可以逐顆比對）：
  //    放手時抓到的＝畫的時候預覽亮起來的＝幾何上在圈裡的
  {
    const p=await open(b,{width:412,height:915},'',{dsf:2});
    await p.click('#bPlay');await poll(p,()=>GL.flow==='play');
    for(let i=0;i<3;i++){
      await p.evaluate(i=>GL.go(i),i);await p.waitForTimeout(2600);await p.evaluate(()=>GL.freeze(true));
      let guard=0,exact=0,loops=0;const log=[];
      while(guard++<12&&await p.evaluate(()=>GL.state.left>0)){
        const best=await p.evaluate(BEST);if(!best)break;
        const pv=await mouseCircle(p,best.x,best.y,best.R);await poll(p,()=>!GL.drawing);
        const last=await p.evaluate(()=>GL.lastLoop);loops++;
        const same=pv&&pv.ok&&last.caught===best.ids.length&&pv.caught.length===best.ids.length&&[...pv.caught].sort().join()===[...best.ids].sort().join();
        if(same)exact++;log.push([best.ids.length,pv&&pv.caught.length,last.caught]);
      }
      await p.evaluate(()=>GL.freeze(false));
      const won=await poll(p,()=>GL.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'),null,4000);
      const s=await p.evaluate(()=>({loops:GL.loops,stars:document.querySelectorAll('#sStars i.on').length,want:GLCORE.starsFor(GL.def,GL.loops),info:document.getElementById('sInfo').textContent}));
      ok(won&&exact===loops&&s.stars===s.want,`room ${i+1}: loops by real mouse, preview = catch`,JSON.stringify({log,exact,loops,...s}));
      await p.screenshot({path:`${OUT}/won-room${i+1}.png`});
      await p.click('#bNext');
    }
    const end=await poll(p,()=>GL.flow==='end'&&!document.getElementById('ovEnd').classList.contains('hide'));
    const st=await p.evaluate(()=>GL.stats());
    ok(end&&st.rooms.every(r=>r.wins===1&&r.best>=1)&&st.input.mouse>=3,'end screen + stats saved',JSON.stringify(st.rooms.map(r=>[r.loops,r.best])));
    await p.screenshot({path:`${OUT}/end.png`});
    await p.click('#endRooms div:nth-child(2) button');await poll(p,()=>GL.flow==='play'&&GL.room===1);
    ok((await p.evaluate(()=>GL.stats().rooms[1].replays))===1,'replay from end screen counted');
    ok(p._errs.length===0,'no errors during full run',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 3) 不凍結：第 1 間等軟糖聚起來再圈（跟真人一樣），預覽的數字＝放手抓到的
  {
    const p=await open(b,{width:390,height:844});await p.click('#bPlay');await poll(p,()=>GL.flow==='play');
    await poll(p,()=>GL.state.t>3.8,null,8000);
    const c=await p.evaluate(()=>{const al=GL.state.g.filter(a=>a.alive);let x=0,y=0;al.forEach(a=>{x+=a.x;y+=a.y});return {x:x/al.length,y:y/al.length};});
    const pv=await mouseCircle(p,c.x,c.y,90,{n:30,wait:12});await poll(p,()=>!GL.drawing);const last=await p.evaluate(()=>GL.lastLoop);
    ok(pv&&last.caught>=3&&Math.abs(last.caught-pv.caught.length)<=1,'live loop after gathering',JSON.stringify({preview:pv&&pv.caught.length,caught:last.caught}));
    await p.context().close();
  }

  // 4) 觸控（CDP 送真的 touch）：筆尖在手指上方 36 px，線畫在筆尖不是手指底下
  {
    const p=await open(b,{width:412,height:915},'',{touch:true,mobile:true,dsf:2.6});
    await p.tap('#bPlay');await poll(p,()=>GL.flow==='play');await p.waitForTimeout(2600);await p.evaluate(()=>GL.freeze(true));
    const best=await p.evaluate(BEST),L=await p.evaluate(()=>GL.layout),cdp=await p.context().newCDPSession(p);
    const s=await p.evaluate(([x,y])=>GL.toScreen(x,y),[best.x,best.y]),r=best.R*L.SC,T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
    // 手指畫在「圓心往下 36 px」的位置，筆尖剛好畫在圓上
    await T('touchStart',[{x:s.x+r,y:s.y+L.PEN_UP}]);
    const first=await p.evaluate(()=>GL.line&&GL.line.pts[0]);
    for(let i=1;i<=36;i++){const a=i/36*Math.PI*2*0.97;await T('touchMove',[{x:s.x+Math.cos(a)*r,y:s.y+Math.sin(a)*r+L.PEN_UP}]);await p.waitForTimeout(8);}
    await T('touchEnd',[]);await poll(p,()=>!GL.drawing);
    const last=await p.evaluate(()=>GL.lastLoop),st=await p.evaluate(()=>GL.stats().input);
    const wantY=best.y,gotY=first&&first[1];
    ok(first&&Math.abs(gotY-wantY)<1.5&&last.caught===best.ids.length&&st.touch===1,'touch: pen draws 36 px above the finger',JSON.stringify({first,want:[best.x+best.R,best.y],caught:last.caught,want:best.ids.length,input:st}));
    await p.screenshot({path:`${OUT}/touch.png`});
    ok(p._errs.length===0,'no errors (touch)',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 5) 不算一圈的情況、沒圈到、線用完、尖刺、剪剪蟲、鍵盤
  {
    const p=await open(b,{width:390,height:844},'?dev=1');await p.click('#bPlay');await poll(p,()=>GL.flow==='play');
    await p.evaluate(()=>GL.freeze(true));
    const sc=async(x,y)=>p.evaluate(([x,y])=>GL.toScreen(x,y),[x,y]);
    // 點一下＝不算
    let s=await sc(180,60);await p.mouse.click(s.x,s.y);await p.waitForTimeout(80);
    // 小小一筆（< 40）＝不算
    await p.mouse.move(s.x,s.y);await p.mouse.down();await p.mouse.move(s.x+15,s.y+5);await p.mouse.move(s.x+25,s.y);await p.mouse.up();await p.waitForTimeout(80);
    ok((await p.evaluate(()=>GL.loops))===0,'tap / tiny stroke not counted',JSON.stringify(await p.evaluate(()=>GL.lastLoop)));
    // 在沒有軟糖的角落畫圈＝沒圈到（算一圈）
    const empty=await p.evaluate(()=>{const g=GL.state.g;for(const [x,y] of [[60,60],[300,60],[60,420],[300,420],[180,60],[180,420]])if(g.every(a=>Math.hypot(a.x-x,a.y-y)>60))return [x,y];return null;});
    await mouseCircle(p,empty[0],empty[1],32);await poll(p,()=>!GL.drawing);
    let l=await p.evaluate(()=>({last:GL.lastLoop,loops:GL.loops,empty:GL.stats().rooms[0].empty}));
    ok(l.last.why==='empty'&&l.loops===1&&l.empty===1,'empty loop counts as a loop',JSON.stringify(l));
    // 線用完：畫一條很長的鋸齒，長度停在墨水量，不會超過
    s=await sc(30,40);await p.mouse.move(s.x,s.y);await p.mouse.down();
    for(let i=1;i<=60;i++){const q=await sc(30+(i%2)*300,40+i*6);await p.mouse.move(q.x,q.y,{steps:2});}
    const ln=await p.evaluate(()=>({len:GL.line.len,ink:GL.line.ink,full:GL.line.full}));await p.screenshot({path:`${OUT}/ink-out.png`});
    await p.keyboard.press('Escape');await p.mouse.up();await p.waitForTimeout(80);
    const a1=await p.evaluate(()=>JSON.parse(JSON.stringify(GLAUDIO.stats()||{counts:{}})));
    ok(ln.full&&Math.abs(ln.len-ln.ink)<0.01&&(await p.evaluate(()=>GL.loops))===1,'ink runs out at the limit; Esc cancels without counting',JSON.stringify({ln,inkOut:a1.counts&&a1.counts.inkOut}));
    // 第 3 間：畫過尖刺＝斷掉、算一圈；之後同一筆不再畫線
    await p.evaluate(()=>GL.go(2));await p.evaluate(()=>GL.freeze(true));
    const sp=await p.evaluate(()=>GL.def.spikes[0]);s=await sc(sp.x-90,sp.y);const e=await sc(sp.x+60,sp.y);
    await p.mouse.move(s.x,s.y);await p.mouse.down();for(let i=1;i<=12;i++)await p.mouse.move(s.x+(e.x-s.x)*i/12,s.y+(e.y-s.y)*i/12);
    const mid=await p.evaluate(()=>({line:!!GL.line,last:GL.lastLoop,loops:GL.loops}));await p.mouse.move(e.x,e.y+40);await p.mouse.up();await p.waitForTimeout(80);
    ok(!mid.line&&mid.last.why==='spike'&&mid.loops===1&&(await p.evaluate(()=>GL.loops))===1,'spike breaks the line (counts once)',JSON.stringify(mid));
    // 第 2 間：把剪剪蟲圈在裡面＝喀擦（算一圈）；線擺在剪剪蟲的路上＝被剪斷
    await p.evaluate(()=>GL.go(1));await p.evaluate(()=>GL.freeze(true));
    const cu=await p.evaluate(()=>({x:GL.state.cut.x,y:GL.state.cut.y}));
    const pv=await mouseCircle(p,Math.max(60,Math.min(300,cu.x)),Math.max(60,Math.min(420,cu.y)),48);await poll(p,()=>!GL.drawing);
    l=await p.evaluate(()=>({last:GL.lastLoop,loops:GL.loops}));
    ok(pv&&pv.why==='cutIn'&&l.last.why==='cutIn'&&l.loops===1,'loop around the snipper is snipped',JSON.stringify({pv,l}));
    // 剪剪蟲沿著外圈走：在它前面畫一條橫線，解凍後等它走過來
    const c2=await p.evaluate(()=>{const c=GL.state.cut,d=GL.def.cutter,n=d.path[c.i];return {x:c.x,y:c.y,nx:n[0],ny:n[1]};});
    const dirx=Math.sign(c2.nx-c2.x),diry=Math.sign(c2.ny-c2.y),ax=c2.x+dirx*50,ay=c2.y+diry*50;
    const p1=await sc(ax-diry*60,ay-dirx*60),p2=await sc(ax+diry*60,ay+dirx*60);
    await p.mouse.move(p1.x,p1.y);await p.mouse.down();for(let i=1;i<=10;i++)await p.mouse.move(p1.x+(p2.x-p1.x)*i/10,p1.y+(p2.y-p1.y)*i/10);
    await p.evaluate(()=>GL.freeze(false));const cut=await poll(p,()=>GL.lastLoop&&GL.lastLoop.why==='cut',null,5000);await p.mouse.up();
    ok(cut&&(await p.evaluate(()=>GL.loops))===2,'snipper cuts a line in its path',JSON.stringify(await p.evaluate(()=>GL.lastLoop)));
    // R 重來
    await p.keyboard.press('r');await p.waitForTimeout(80);
    ok((await p.evaluate(()=>GL.loops))===0,'R restarts room');
    ok(p._errs.length===0,'no errors (rules)',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 6) 聲音：即時排程不落後、不爆音；畫線時沙鈴跟著；圈到 5 隻木笛回應；切到背景暫停、回來不補放
  {
    const p=await open(b,{width:390,height:844},'?dev=1');await p.click('#bPlay');await poll(p,()=>GL.flow==='play');
    await poll(p,()=>GL.state.t>4,null,8000);await p.evaluate(()=>GL.freeze(true));
    let peakM=0;const best=await p.evaluate(BEST);
    const pv=await mouseCircle(p,best.x,best.y,best.R,{n:40,wait:20});await poll(p,()=>!GL.drawing);
    for(let i=0;i<30;i++){await p.waitForTimeout(100);peakM=Math.max(peakM,await p.evaluate(()=>GLAUDIO.meter()));}
    let s=await p.evaluate(()=>GLAUDIO.stats());
    ok(s&&s.state==='running'&&s.late===0&&s.skipped===0&&s.peak<=40&&s.bars>=1,'live scheduler on time',JSON.stringify({late:s.late,skip:s.skipped,peak:s.peak,bars:s.bars}));
    ok(peakM<=1.0,'live output does not clip',peakM.toFixed(3));
    ok((s.counts.shake||0)>=3&&(s.counts.touch||0)===1,'shaker follows the drawing',JSON.stringify({shake:s.counts.shake,touch:s.counts.touch}));
    ok(best.ids.length<5||(s.counts.flute||0)===1,'flute answers a catch of 5+',JSON.stringify({caught:best.ids.length,flute:s.counts.flute||0}));
    const before=s.scheduled;
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    await p.waitForTimeout(1500);const mid=await p.evaluate(()=>GLAUDIO.stats());
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    await p.waitForTimeout(600);const after=await p.evaluate(()=>GLAUDIO.stats());
    ok(mid.state==='suspended'&&after.state==='running'&&after.scheduled-mid.scheduled<60,'suspend on hide, no backlog on return',JSON.stringify({mid:[mid.state,mid.scheduled],after:[after.state,after.scheduled],before}));
    await p.click('#bMusic');await p.click('#bSfx');s=await p.evaluate(()=>GLAUDIO.stats());ok(!s.musicOn&&!s.sfxOn,'music and sfx toggles');
    await p.screenshot({path:`${OUT}/dev-overlay.png`});
    ok(p._errs.length===0,'no errors (audio)',JSON.stringify(p._errs));
    await p.context().close();
  }

  // 7) 離線把整首歌（前奏＋32 小節）連同所有音效算一遍：不爆音、沒有斷掉的空白、主旋律音高照譜
  {
    const p=await open(b,{width:390,height:844});
    const r=await p.evaluate(async()=>{
      const A=GLAUDIO,T=90,BEAT=60/A._bpm,BAR=BEAT*4,S16=BEAT/4,SW=A._swing,off=k=>k*S16+(k%2?(SW-0.5)*2*S16:0);
      const names=['touch','catch','empty','snip','spike','inkOut','ui','catch'],sfx=[];
      for(let t=6,i=0;t<T-3;t+=1.3,i++){const n=names[i%names.length];sfx.push({t,name:n,o:{n:n==='catch'?(i%3===0?6:2+i%3):0,left:i%11===0?0:3,stars:3}});}
      const m=await A.render(T,{segs:[{until:44},{until:64,idle:true},{until:T}]}),s=await A.render(T,{segs:[{until:44},{until:64,idle:true},{until:T}],sfx});
      function meas(buf){const a=buf.getChannelData(0),c=buf.getChannelData(1),sr=buf.sampleRate;let pk=0,clip=0;const win=Math.floor(sr*0.25),rms=[];
        for(let i=0;i<a.length;i+=win){let q=0;for(let j=i;j<Math.min(a.length,i+win);j++){const v=Math.max(Math.abs(a[j]),Math.abs(c[j]));if(v>pk)pk=v;if(v>=0.999)clip++;q+=a[j]*a[j];}rms.push(Math.sqrt(q/win));}return {pk,clip,rms};}
      const mm=meas(m.buf),sm=meas(s.buf),sr=m.buf.sampleRate,ch=m.buf.getChannelData(0);
      function g(f,s0,n){const w=2*Math.cos(2*Math.PI*f/sr);let a1=0,a2=0;for(let i=0;i<n;i++){const h=0.5-0.5*Math.cos(2*Math.PI*i/n),a0=ch[s0+i]*h+w*a1-a2;a2=a1;a1=a0;}return a1*a1+a2*a2-w*a1*a2;}
      let ok=0,tot=0;A._song.forEach((S,bi)=>{const t0=0.05+bi*BAR;if(t0+BAR>44)return;S.mel.forEach((tok,j)=>{if(typeof tok!=='number'||!tok)return;
        const s0=Math.floor((t0+off(j*2)+0.02)*sr),n=Math.floor(sr*0.07),f=440*Math.pow(2,(tok-69)/12);tot++;if(g(f,s0,n)>g(f/1.0595,s0,n)&&g(f,s0,n)>g(f*1.0595,s0,n))ok++;});});
      const tail=mm.rms.slice(6);
      return {mpk:mm.pk,sclip:sm.clip,mclip:mm.clip,spk:sm.pk,silent:tail.filter(v=>v<0.003).length,minR:Math.min(...tail),bars:m.stats.bars,skip:m.stats.skipped+s.stats.skipped,flute:s.stats.counts.flute||0,ok,tot};});
    ok(r.mclip===0&&r.sclip===0&&r.spk<1&&r.mpk<=0.75,'offline render: no clipping (music peak ≤ 0.75)',JSON.stringify({music:r.mpk.toFixed(3),withSfx:r.spk.toFixed(3)}));
    ok(r.silent===0,'offline render: no silent gaps after start',`min rms ${r.minR.toFixed(4)}`);
    ok(r.bars>=36&&r.skip===0&&r.flute>=1,'offline render: full song scheduled, flute answers',JSON.stringify({bars:r.bars,skip:r.skip,flute:r.flute}));
    ok(r.ok===r.tot&&r.tot>=60,'melody pitch matches the score',`${r.ok}/${r.tot}`);
    await p.context().close();
  }

  // 8) CPU 節流 4 倍、畫著一條長線（每幀算預覽）。驗收看 dsf 1；dsf 2 只記錄（容器是軟體繪圖）
  //    先不節流把整條線畫好（節流時 3 秒只畫得出 10 個點，量到的等於「沒在畫」），再節流、在線尾來回小幅移動 3 秒量每幀成本。
  //    「8」：8 字形的正負面積互相抵掉 → 每幀都走取樣量面積那條比較貴的路（最壞情況）
  if(process.env.SKIP_PERF)console.log('SKIP perf (parallel run)');else for(const [dsf,shape] of [[1,'circle'],[1,'eight'],[2,'circle']]){
    const p=await open(b,{width:412,height:915},'?dev=1',{dsf});await p.click('#bPlay');await p.evaluate(()=>GL.go(0));
    const at=u=>{const s=u*Math.PI*2;return shape==='eight'?[180+85*Math.sin(s),240+45*Math.sin(2*s)]:[180+95*Math.cos(s*0.97),240+95*Math.sin(s*0.97)];};
    const P=[];for(let i=0;i<=120;i++)P.push(await p.evaluate(([x,y])=>GL.toScreen(x,y),at(i/120)));
    await p.mouse.move(P[0].x,P[0].y);await p.mouse.down();for(const q of P.slice(1))await p.mouse.move(q.x,q.y);
    const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.evaluate(()=>GL.perfReset());
    const e=P[P.length-1];let m=0;const t0=Date.now();while(Date.now()-t0<3000){m++;await p.mouse.move(e.x+(m%2?5:-5),e.y+(m%3)*3);await p.waitForTimeout(16);}
    const r=await p.evaluate(()=>({fps:+(document.getElementById('dev').textContent.match(/fps (\d+)/)||[0,0])[1],js:GL.perf.js,jsMax:GL.perf.jsMax,pts:GL.line?GL.line.pts.length:0,
      win:GL.perfWindow(),signed:GL.line?Math.round(GLCORE.area(GL.line.pts)):0,caught:GL.preview?GL.preview.caught.length:-1}));
    await p.mouse.up();await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    const info=JSON.stringify({fps:r.fps,jsAvg:r.js.toFixed(2),jsMax:r.jsMax.toFixed(1),jsP95:r.win.jsP95.toFixed(2),linePts:r.pts,signedArea:r.signed,previewCaught:r.caught});
    if(dsf===1)ok(r.fps>=30&&r.js<8&&r.pts>=100&&(shape!=='eight'||r.signed<300),`CPU x4 drawing a long ${shape} line, dsf 1`,info);else console.log('INFO CPU x4 drawing, dsf 2 (software raster)',info);
    await p.context().close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed${fail?' → '+fails.join(' | '):''}`);
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
