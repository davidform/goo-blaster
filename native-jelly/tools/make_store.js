// 商店圖草稿：真的遊戲畫面（1080×1920，Play 規定長邊不超過短邊兩倍）＋主圖 1024×500。用法：node native-jelly/tools/make_store.js <輸出夾> [feature＝只做主圖｜big＝平板和摺疊機]
// big：平板直 1440×2560、橫 2560×1440（官方頁寫死 9:16／16:9，每邊 1080～7680；不能用 10:16）；摺疊機打開 2106×2106、打開橫 2688×2016、合起來 1260×2016（尺寸出處在 design/jelly-fling/03-launch-readiness.md）
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const HTML='file://'+path.join(__dirname,'../../jelly/index.html'),OUT=path.resolve(process.argv[2]||'store-shots');fs.mkdirSync(OUT,{recursive:true});
const SETS={fling:['r1','r2','r3','r4','b1','b2'],wind:['r5','r6','r7','w2','w1','w3'],door:['r8','r9','d1','r10','r11','r12'],cookie:['c1','c2','c3','c4','c5','c6'],pipe:['p1','p2','p3','p4','p5','p6']};
// 彈彈、風車、糖果門、餅乾四座島共用 jfgame.fling；糖管島以後各有自己的鍵
const save=(id,n)=>JSON.stringify({v:3,plays:40,sec:3600,rooms:Object.fromEntries((id==='fling'?[...SETS.fling,...SETS.wind,...SETS.door,...SETS.cookie]:SETS[id].slice(0,n)).map(k=>[k,{tries:2,wins:1,best:3,fewest:2,replays:0,pops:0}])),input:{screen:30,jelly:2,key:0}});
const seed=lang=>({'jfgame.lang':lang,'jfgame.fling':save('fling',6),'jfgame.pipe':save('pipe',3),
  'jfgame.hub':JSON.stringify({v:1,at:'fling',opened:9,pick:[],hops:9,mapN:10,g:1,cleared:{fling:1,wind:1,door:1,cookie:1},unlocked:{loop:1,wind:1,door:1,cookie:1,drift:1,pipe:1,mirror:1,film:1,buddy:1},got:{bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1},seen:{bow:1,leaf:1,party:1,flower:1,prop:1,crown:1,gold:1},hat:'crown'})});
const poll=async(p,f,a,ms)=>{const t=Date.now();for(;;){const v=await p.evaluate(f,a).catch(()=>null);if(v)return v;if(Date.now()-t>(ms||9000))throw new Error('timeout '+f);await p.waitForTimeout(40);}};
(async()=>{const b=await chromium.launch();
  const PHONE=[['',360,640,3]],BIG=[['tablet-portrait-',720,1280,2],['tablet-landscape-',1280,720,2],['fold-open-',702,702,3],['fold-wide-',896,672,3],['fold-closed-',420,672,3]];
  const FIRE=[['fire-',800,1280,1.5]];   // Amazon 平板商店：1200×1920（官方允許 1920×1200，直的橫的都可以），只做英文
  for(const lang of process.argv[3]==='feature'?[]:process.argv[3]==='fire'?['en']:['en','zh-Hant'])for(const [dev,vw,vh,dpr] of process.argv[3]==='big'?BIG:process.argv[3]==='fire'?FIRE:PHONE){
    if(process.env.ONLY&&!dev.startsWith(process.env.ONLY))continue;   // ONLY=tablet-portrait：分開同時跑比較快
    const MAXP=110/130*Math.max(100,Math.min(180,Math.min(vw,vh)*0.36));   // 遊戲的滿格拉動距離跟著螢幕走（fling.js.part 的 maxPull）；寫死 110 的話，大螢幕上會拉不滿、瞄到尖刺
    const ctx=await b.newContext({viewport:{width:vw,height:vh},deviceScaleFactor:dpr,hasTouch:true}),p=await ctx.newPage();await p.goto(HTML);
    await p.evaluate(S=>{localStorage.clear();for(const k in S)localStorage.setItem(k,S[k]);},seed(lang));await p.reload();await poll(p,()=>!!window.JI);
    const shot=n=>p.screenshot({path:path.join(OUT,`${lang}-${dev}${n}.png`)});
    await p.click('#bPlay');await poll(p,()=>JI.flow==='map'&&!JI.cele);await p.waitForTimeout(600);await shot('1-map');
    // 彈系：真的拉著不放（瞄準線、拉長的果凍都是遊戲自己畫的）
    const pull=async(id,i,a,pw,pre,n)=>{await p.evaluate(([id,i])=>JI.enter(id,i),[id,i]);await poll(p,()=>JI.flow==='isle'&&JF.state.mode==='stuck');
      for(const [x,y] of pre){await p.evaluate(([x,y])=>JF.shoot(x,y),[x,y]);await poll(p,()=>JF.state.mode!=='fly',null,12000);await poll(p,()=>JF.state.mode==='stuck');}
      await poll(p,()=>JF.banner===undefined||JF.banner===0||true);await p.waitForTimeout(3200);
      const L=await p.evaluate(()=>JF.layout),r=a*Math.PI/180;await p.mouse.move(L.DRAG.x,L.DRAG.y-40);await p.mouse.down();for(let k=1;k<=8;k++)await p.mouse.move(L.DRAG.x-Math.cos(r)*MAXP*pw*k/8,L.DRAG.y-40-Math.sin(r)*MAXP*pw*k/8);
      await p.waitForTimeout(350);await shot(n);await p.keyboard.press('Escape');await p.mouse.move(L.DRAG.x,L.DRAG.y-40);await p.mouse.up();};
    await pull('fling',1,296,0.78,[],'2-fling');await pull('door',1,285,0.88,[[273,0.8]],'4-door');await pull('cookie',1,276,0.88,[],'5-cookie');await pull('wind',2,288,0.96,[],'6-wind');
    // 圈圈島：畫一圈
    await p.evaluate(()=>JI.enter('loop',1));await poll(p,()=>JI.cur==='loop'&&GL.flow==='play');await p.waitForTimeout(3200);
    const c=await p.evaluate(()=>{const g=(GL.state&&GL.state.g||[]).filter(o=>o.x!==undefined);return g.length?{x:g.reduce((a,o)=>a+o.x,0)/g.length,y:g.reduce((a,o)=>a+o.y,0)/g.length}:{x:180,y:240};});
    const P=await p.evaluate(({x,y})=>{const o=[];for(let i=0;i<=30;i++){const t=i/36*Math.PI*2-1.2;o.push(GL.toScreen(x+95*Math.cos(t),y+85*Math.sin(t)));}return o;},c);
    await p.mouse.move(P[0].x,P[0].y);await p.mouse.down();for(const q of P.slice(1)){await p.mouse.move(q.x,q.y);await p.waitForTimeout(12);}await p.waitForTimeout(120);await shot('3-loop');await p.mouse.up();
    await ctx.close();}
  if(process.argv[3]==='big'||process.argv[3]==='fire'){await b.close();return;}
  // 主圖 1024×500（Play 商店頁最上面那張）：遊戲自己的地圖當背景，字和英雄用遊戲裡的畫法
  const src=fs.readFileSync(path.join(__dirname,'../../jelly/hub.js.part'),'utf8'),cut=(a,z)=>{const i=src.indexOf(a);return src.slice(i,src.indexOf(z,i)+z.length);};
  const q=await (await b.newContext({viewport:{width:1024,height:500}})).newPage();await q.goto(HTML);await q.evaluate(S=>{for(const k in S)localStorage.setItem(k,S[k]);},seed('en'));await q.reload();await poll(q,()=>!!window.JI);await q.waitForTimeout(500);
  const bg=await q.evaluate(()=>document.getElementById('cv').toDataURL('image/png'));
  for(const [f,title] of [['en','Wobble Isles'],['zh-Hant','果凍彈彈']]){
    await q.setContent('<body style="margin:0"><canvas id="c" width="1024" height="500" style="display:block"></canvas></body>');
    await q.evaluate(async([bg,title,code])=>{const hero=new Function(code+';return hero;')(),c=document.getElementById('c').getContext('2d'),im=new Image();im.src=bg;await im.decode();
      c.filter='blur(3px)';c.drawImage(im,0,0,1024,500);c.filter='none';const g=c.createLinearGradient(0,0,0,500);g.addColorStop(0,'rgba(30,120,180,.35)');g.addColorStop(1,'rgba(18,58,94,.75)');c.fillStyle=g;c.fillRect(0,0,1024,500);
      // 罐子
      const jx=868,jy=380;c.lineWidth=9;c.strokeStyle='#4b83a6';c.fillStyle='rgba(235,248,255,.92)';c.beginPath();c.roundRect(jx-92,jy-130,184,190,18);c.fill();c.fillStyle='#e8405f';c.beginPath();c.roundRect(jx-84,jy-36,168,88,12);c.fill();c.beginPath();c.roundRect(jx-92,jy-130,184,190,18);c.stroke();c.beginPath();c.moveTo(jx-108,jy-130);c.lineTo(jx+108,jy-130);c.lineWidth=14;c.lineCap='round';c.stroke();
      // 彈道（二次曲線）和星星
      const A=[180,330],B=[525,-110],C=[jx,jy-160],at=u=>[(1-u)**2*A[0]+2*u*(1-u)*B[0]+u*u*C[0],(1-u)**2*A[1]+2*u*(1-u)*B[1]+u*u*C[1]];
      c.fillStyle='rgba(255,255,255,.9)';for(let u=0.02;u<1;u+=0.033){const [x,y]=at(u);c.beginPath();c.arc(x,y,6.5-3*u,0,7);c.fill();}
      const star=(x,y,R)=>{c.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?R*0.48:R;c.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);}c.closePath();c.fillStyle='#ffd23f';c.strokeStyle='#a36a00';c.lineWidth=5;c.lineJoin='round';c.fill();c.stroke();};
      for(const u of [0.36,0.56,0.76]){const [x,y]=at(u);star(x,y,27);}
      hero(c,156,378,78,0.06,0.5,-0.6,'crown',0);
      c.font='italic 900 '+(title.length>6?72:104)+'px "Noto Sans TC","Trebuchet MS",system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=22;c.strokeStyle='#123a5e';c.strokeText(title,502,316);c.fillStyle='#fff';c.fillText(title,502,316);
    },[bg,title,cut('const BODY=','\n')+cut('function paint(','return g;}\n')+cut('function drawHat(','\n}\n')+cut('function hero(c,','\n}\n')]);
    await q.screenshot({path:path.join(OUT,`${f}-feature-1024x500.png`)});}
  await b.close();})().catch(e=>{console.error(e);process.exit(1);});
