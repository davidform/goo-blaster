// 彈彈島設計工具（讀 fling-core.js.part，不用合成）：
//   node tools/design.js solve [房間…]        解題器：最少幾次過關、三星最少幾次、第一下就過關的比例、不同路線數
//   node tools/design.js bot [房間…]          新手 bot（看預覽線、看到開關會去按）：要彈幾次才過關
//   node tools/design.js paths 房間 '[[[角度,力道],…],…]'   輸出軌跡 JSON（給 plot.py 畫圖）
//   node tools/design.js limit [房間…]        步數上限用：新手 bot 每「一回」（從頭開始到過關或掉刺）N 下內過關／三星過關的比例
//   node tools/design.js limit3 [房間…]       三顆星才過關（0.5.0）用：會撿星星的新手 bot，每一回 N 下內三星進罐子的比例
// 環境變數：ANG（角度步長，預設 3）、PSTEP（力道步長 0.04）、DEPTH（最多幾下，預設 4）、K、TR（bot 候選數／次數）
//   對照組：NOFAN、NOBTN、NOCRUMB、NOPIPE（0.10.0）、NOFILM（0.12.0：果凍膜變奶油糖）
const fs=require('fs'),path=require('path');
const g={};new Function('globalThis','window',fs.readFileSync(path.join(__dirname,'..','fling-core.js.part'),'utf8').replace("typeof window!=='undefined'?window:globalThis",'globalThis'))(g,undefined);
const C=g.JFCORE;
if(process.env.PATCH)for(const [rn,o] of Object.entries(JSON.parse(process.env.PATCH)))Object.assign(C.ROOMS[rn-1],o);   // 試擺：PATCH='{"15":{"stars":[[x,y],…]}}'（只改這次量的，不動檔案）
if(process.env.NOFAN)C.ROOMS.forEach(r=>{r.fans=[];});   // 對照：拿掉風扇，看風扇是不是真的有用
if(process.env.NOBTN)C.ROOMS.forEach(r=>{r.blocks=r.blocks.filter(b=>b.t!=='d');});   // 對照：門一開始就打開
if(process.env.NOCRUMB)C.ROOMS.forEach(r=>{r.blocks.forEach(b=>{if(b.t==='c')b.t='s';});});   // 對照：酥酥餅乾不會碎（當成奶油糖），看「碎掉」是不是真的有用
if(process.env.NOFILM)C.ROOMS.forEach(r=>{r.blocks=r.blocks.map(b=>b.t==='m'?{x:b.x,y:b.y,w:b.w,h:b.h,t:'s'}:b);});   // 對照（0.12.0）：果凍膜變成普通的奶油糖（兩邊都黏、穿不過去），看「穿過去」是不是真的有用
if(process.env.NOPIPE)C.ROOMS.forEach(r=>{if(!r.pipes||!r.pipes.length)return;const t=C.buildRoom(r);r.blocks=[...r.blocks,...t.pipes.flatMap(p=>[{...p.inBox,t:'s'},{...p.outBox,t:'s'}])];r.pipes=[];});   // 對照（0.10.0）：糖果管不通（管口變成奶油糖），看管子是不是真的有用
const [cmd,...rest]=process.argv.slice(2);
function sim(room,st0,ax,ay,p,trace){const s={...st0};if(!C.launch(s,ax,ay,p))return null;let n=0;const pts=trace?[[s.x,s.y]]:null;
  while(s.mode==='fly'&&n<240*9){C.step(s,room,null);n++;if(trace&&n%4===0)pts.push([+s.x.toFixed(1),+s.y.toFixed(1)]);}if(trace){pts.push([s.x,s.y]);s.pts=pts;}return s;}
const rooms=a=>a.length?a.map(Number):C.ROOMS.map((_,i)=>i+1);
const dir=a=>[Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180)];

if(cmd==='solve'){
  const ANG=+process.env.ANG||3,PSTEP=+process.env.PSTEP||0.04,DEPTH=+process.env.DEPTH||4,Q=5;
  for(const rn of rooms(rest)){
    const t0=Date.now(),room=C.buildRoom(C.ROOMS[rn-1]),st0=C.newState(room);
    const key=s=>Math.round(s.x/Q)+','+Math.round(s.y/Q)+','+s.got+','+s.open+','+s.crumb+','+s.on;   // 第 5 座島：碎掉哪些餅乾、站在哪塊上也算狀態
    const res={room:rn,minWin:null,minAll:null,example:null,exampleAll:null,first:{win:0,pop:0,total:0},routes:0,starMin:[null,null,null],btnNeeded:null};
    let frontier=[{s:st0,path:[]}];const seen=new Set([key(st0)]),winEnds=new Set();let winNoBtn=false;
    for(let d=1;d<=DEPTH;d++){const next=[];
      for(const node of frontier){
        for(let a=0;a<360;a+=ANG){const [ax,ay]=dir(a);
          for(let p=0.12;p<=1.0001;p+=PSTEP){const s=sim(room,node.s,ax,ay,p);if(!s)continue;const pth=[...node.path,[a,+p.toFixed(2)]];
            if(d===1){res.first.total++;if(s.mode==='won')res.first.win++;if(s.mode==='pop')res.first.pop++;}
            for(let i=0;i<3;i++)if((s.got>>i&1)&&res.starMin[i]===null)res.starMin[i]=d;
            if(s.mode==='won'){
              if(res.minWin===null){res.minWin=d;res.example=pth;}
              if(d===res.minWin)winEnds.add(node.path.length?Math.round(node.s.x/40)+','+Math.round(node.s.y/40)+'|'+s.open:'start');   // 最後一下從哪個位置出發＝一條路線
              if(s.open===0&&(room.def.blocks||[]).some(b=>b.t==='n'))winNoBtn=true;
              if(s.got===7&&res.minAll===null){res.minAll=d;res.exampleAll=pth;}
              continue;}
            if(s.mode!=='stuck')continue;const k=key(s);if(seen.has(k))continue;seen.add(k);next.push({s,path:pth});}}}
      frontier=next;if(res.minAll!==null&&d>=res.minWin)break;}
    res.routes=winEnds.size;res.first.winPct=+(100*res.first.win/Math.max(1,res.first.total)).toFixed(2);res.first.popPct=+(100*res.first.pop/Math.max(1,res.first.total)).toFixed(1);
    if((room.def.blocks||[]).some(b=>b.t==='n'))res.btnNeeded=!winNoBtn;
    res.sec=+((Date.now()-t0)/1000).toFixed(1);console.log(JSON.stringify(res));
  }
}
else if(cmd==='bot'){
  // 「看預覽線的新手」（跟 proto/jelly-fling/tools/bot.js 同一套），多一條：預覽會黏到還沒按的開關 → 六成機率去按
  const K=+process.env.K||12,TR=+process.env.TR||300;
  for(const rn of rooms(rest)){const room=C.buildRoom(C.ROOMS[rn-1]);let seed=12345+rn;const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
    const res=[];let pops=0;
    for(let tr=0;tr<TR;tr++){let st=C.newState(room),fl=0;
      while(fl<40){const MODE=rnd()<0.5?'goal':'up';
        const base=Math.atan2(st.ny,st.nx),J=room.def.jar,jx=J.x+J.w/2,jy=J.y;let pick=null,fallback=null,stickBest=null,bounce=null,any=null,btn=null;
        const dist=e=>Math.hypot(e.x-jx,e.y-jy),here=Math.hypot(st.x-jx,st.y-jy);
        for(let k=0;k<K;k++){const a=base+(rnd()-0.5)*Math.PI*0.95,p=0.15+0.85*rnd(),ax=Math.cos(a),ay=Math.sin(a);
          const pv=C.preview(st,room,ax,ay,p,1);if(pv.blocked)continue;
          if(pv.end&&pv.end.kind==='win'){pick=[ax,ay,p];break;}
          if(pv.end&&pv.end.btn&&!btn)btn=[ax,ay,p];
          const sc=e=>MODE==='goal'?dist(e):e.y;
          if(pv.end&&pv.end.kind==='stick'&&(MODE==='up'?pv.end.y<st.y-15:dist(pv.end)<here-15)&&(!stickBest||sc(pv.end)<stickBest.d))stickBest={d:sc(pv.end),s:[ax,ay,p]};
          if(pv.end&&pv.end.kind==='bounce'&&!bounce)bounce=[ax,ay,p];
          if(!fallback&&pv.end&&pv.end.kind!=='pop')fallback=[ax,ay,p];if(!any)any=[ax,ay,p];}
        const r=rnd(),sh=pick||(btn&&r<0.6?btn:null)||(bounce&&r<0.3?bounce:null)||(stickBest&&r<0.85?stickBest.s:null)||fallback||bounce||any;if(!sh)continue;
        fl++;const s=sim(room,st,sh[0],sh[1],sh[2]);
        if(!s||s.mode==='pop'){pops++;st=C.newState(room);continue;}if(s.mode==='won')break;st=s;}
      res.push(fl);}
    res.sort((a,b)=>a-b);const q=f=>res[Math.floor(res.length*f)];
    console.log(JSON.stringify({room:rn,median:q(0.5),p75:q(0.75),p90:q(0.9),within10:+(100*res.filter(x=>x<=10).length/res.length).toFixed(0),popsPerTry:+(pops/TR).toFixed(2)}));}
}
else if(cmd==='limit'){
  // 步數上限用：新手 bot（同上）每一次「從頭開始」算一回，回報一回之內 N 下就過關的比例（掉到刺上＝這回失敗）
  // 有上限時 bot 的打法不變，只是超過 N 下就整間重來，所以「一回 N 下內過關的比例」就是有上限時每回的成功率
  const K=+process.env.K||12,TR=+process.env.TR||2000;
  for(const rn of rooms(rest)){const room=C.buildRoom(C.ROOMS[rn-1]);let seed=777+rn;const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
    const att=[],att3=[];
    for(let tr=0;tr<TR;tr++){let st=C.newState(room),fl=0,res=Infinity,res3=Infinity,guard=0;
      while(fl<40&&guard++<400){const MODE=rnd()<0.5?'goal':'up';
        const base=Math.atan2(st.ny,st.nx),J=room.def.jar,jx=J.x+J.w/2,jy=J.y;let pick=null,fallback=null,stickBest=null,bounce=null,any=null,btn=null;
        const dist=e=>Math.hypot(e.x-jx,e.y-jy),here=Math.hypot(st.x-jx,st.y-jy);
        for(let k=0;k<K;k++){const a=base+(rnd()-0.5)*Math.PI*0.95,p=0.15+0.85*rnd(),ax=Math.cos(a),ay=Math.sin(a);
          const pv=C.preview(st,room,ax,ay,p,1);if(pv.blocked)continue;
          if(pv.end&&pv.end.kind==='win'){pick=[ax,ay,p];break;}
          if(pv.end&&pv.end.btn&&!btn)btn=[ax,ay,p];
          const sc=e=>MODE==='goal'?dist(e):e.y;
          if(pv.end&&pv.end.kind==='stick'&&(MODE==='up'?pv.end.y<st.y-15:dist(pv.end)<here-15)&&(!stickBest||sc(pv.end)<stickBest.d))stickBest={d:sc(pv.end),s:[ax,ay,p]};
          if(pv.end&&pv.end.kind==='bounce'&&!bounce)bounce=[ax,ay,p];
          if(!fallback&&pv.end&&pv.end.kind!=='pop')fallback=[ax,ay,p];if(!any)any=[ax,ay,p];}
        const r=rnd(),sh=pick||(btn&&r<0.6?btn:null)||(bounce&&r<0.3?bounce:null)||(stickBest&&r<0.85?stickBest.s:null)||fallback||bounce||any;if(!sh)continue;
        fl++;const s=sim(room,st,sh[0],sh[1],sh[2]);
        if(!s||s.mode==='pop')break;if(s.mode==='won'){res=fl;if(s.got===7)res3=fl;break;}st=s;}
      att.push(res);att3.push(res3);}
    const S=n=>+(100*att.filter(x=>x<=n).length/TR).toFixed(1),S3=n=>+(100*att3.filter(x=>x<=n).length/TR).toFixed(1);
    const out={room:rn,key:C.ROOMS[rn-1].key,win:{},three:{}};for(const n of [1,2,3,4,5,6,7,8,10,40]){out.win[n]=S(n);out.three[n]=S3(n);}
    console.log(JSON.stringify(out));}
}
else if(cmd==='limit3'){
  // 0.5.0「三顆星才過關」用：會撿星星的新手 bot。打法跟上面的新手一樣（每下隨便試 K 個方向、看預覽線），只多兩條：
  //   ① 預覽線（含 1 次棉花糖反彈，跟畫面上看到的一樣長）穿過還沒拿的星星 → 優先打這種（拿越多越好）
  //   ② 星星還沒拿齊 → 不打會直接進罐子的（進去也不算過關）；拿齊了才找會進罐子的
  //   每下仍有 15% 不照最好的打（手抖、看錯），跟新手 bot 一樣。回報每一回 N 下內「三顆星進罐子」的比例。
  const K=+process.env.K||12,TR=+process.env.TR||2000;
  const pvStars=(st,room,ax,ay,p)=>{const s={...st};if(!C.launch(s,ax,ay,p))return null;let n=0,left=1;const ev=[];
    while(n<240*2.2){C.step(s,room,ev);n++;let e=null;for(const v of ev)if(v.e!=='star'&&v.e!=='wind'&&v.e!=='button'&&v.e!=='pipe'){e=v;break;}   // 糖果管：跟畫面上的預覽線一樣穿過管子（0.10.0）
      if(e&&e.e==='bounce'&&left>0&&s.mode==='fly'){left--;ev.length=0;continue;}
      if(e||s.mode!=='fly')return {kind:e?e.e:s.mode,x:s.x,y:s.y,btn:e&&e.btn||0,got:s.got};ev.length=0;}
    return {kind:'fly',x:s.x,y:s.y,btn:0,got:s.got};};
  const bits=g=>(g&1)+(g>>1&1)+(g>>2&1);
  for(const rn of rooms(rest)){const room=C.buildRoom(C.ROOMS[rn-1]);let seed=999+rn;const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
    const att3=[];let jarEarly=0;const starHit=[0,0,0];
    for(let tr=0;tr<TR;tr++){let st=C.newState(room),fl=0,res3=Infinity,guard=0;
      while(fl<40&&guard++<400){const MODE=rnd()<0.5?'goal':'up',all=st.got===7;
        const base=Math.atan2(st.ny,st.nx),J=room.def.jar,jx=J.x+J.w/2,jy=J.y;let win=null,star=null,starN=0,fallback=null,stickBest=null,bounce=null,any=null,btn=null;
        const dist=e=>Math.hypot(e.x-jx,e.y-jy),here=Math.hypot(st.x-jx,st.y-jy);
        for(let k=0;k<K;k++){const a=base+(rnd()-0.5)*Math.PI*0.95,p=0.15+0.85*rnd(),ax=Math.cos(a),ay=Math.sin(a);
          if(C.launchBlocked(st,ax,ay))continue;const e=pvStars(st,room,ax,ay,p);if(!e)continue;
          const nw=bits(e.got)-bits(st.got);
          if(e.kind==='win'){if(e.got===7){win=[ax,ay,p];break;}continue;}   // 還沒拿齊就進罐子：不打
          if(e.kind==='pop')continue;
          if(nw>starN){starN=nw;star=[ax,ay,p];}
          if(e.btn&&!btn)btn=[ax,ay,p];
          const sc=q=>MODE==='goal'?dist(q):q.y;
          if(e.kind==='stick'&&(MODE==='up'?e.y<st.y-15:dist(e)<here-15)&&(!stickBest||sc(e)<stickBest.d))stickBest={d:sc(e),s:[ax,ay,p]};
          if(e.kind==='bounce'&&!bounce)bounce=[ax,ay,p];
          if(!fallback)fallback=[ax,ay,p];if(!any)any=[ax,ay,p];}
        const r=rnd(),sh=(r<0.85?(win||star):null)||(btn&&r<0.6?btn:null)||(bounce&&r<0.3?bounce:null)||(stickBest&&r<0.85?stickBest.s:null)||fallback||bounce||any;if(!sh)continue;
        fl++;const s=sim(room,st,sh[0],sh[1],sh[2]);
        if(!s||s.mode==='pop'){st=s||st;break;}if(s.mode==='won'){st=s;if(s.got===7)res3=fl;else jarEarly++;break;}st=s;}
      for(let i=0;i<3;i++)if(st.got>>i&1)starHit[i]++;att3.push(res3);}
    const S3=n=>+(100*att3.filter(x=>x<=n).length/TR).toFixed(1);
    const out={room:rn,key:C.ROOMS[rn-1].key,limit:C.ROOMS[rn-1].limit||0,three:{},jarEarly:+(100*jarEarly/TR).toFixed(1),star:starHit.map(v=>+(100*v/TR).toFixed(1))};for(const n of [2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,40])out.three[n]=S3(n);
    console.log(JSON.stringify(out));}
}
else if(cmd==='paths'){
  const rn=+rest[0],seqs=JSON.parse(rest[1]||'[]'),room=C.buildRoom(C.ROOMS[rn-1]);
  const out={room:room.def,solid:room.solid,fans:room.fans,pipes:(room.pipes||[]).map(p=>({pts:p.pts,idir:p.idir,odir:p.odir})),sensor:room.sensor,paths:[]};
  for(const seq of seqs){let st=C.newState(room);const pts=[];for(const [a,p] of seq){const [ax,ay]=dir(a);const s=sim(room,st,ax,ay,p,true);if(!s)break;pts.push(...s.pts);st=s;if(s.mode!=='stuck')break;}
    out.paths.push({seq,pts,mode:st.mode,got:st.got,open:st.open,crumb:st.crumb||0});}
  console.log(JSON.stringify(out));
}
else console.log('usage: solve|bot|paths');
