// 圈圈島的新手 bot（從 proto/goo-loop/tools/bot.js 複製，改讀 loop-core.js.part）：模擬「看哪裡軟糖多就畫一個圈」的玩家，量每間要幾圈、幾秒、斷幾次。
// 用法：node tools/bot.js [trials] [策略 now|patient|careless]　（下界／比較工具，不是真人預測）
//   WITHIN=1 node tools/loop_bot.js 400 patient：步數上限用，印每間「N 圈內抓完」的比例
//   ISLE=drift：只跑那座島的房間（GLCORE.SETS；0.9.0 漂漂島）。不給＝全部圈圈系的房間（圈圈島 r1～r6 的編號、種子跟以前一樣）
// 漂漂島（有 flow 的房間，0.9.0）：「等聚集」的 bot 看得懂水流——等每隻軟糖都漂進漩渦中間（或停在靜水裡）才畫，候選圓心多加漩渦中心；
//   「馬上畫」「隨便畫」照舊不看水流（新手不懂水流的樣子）。沒有 flow 的房間三種打法跟 0.8.x 一模一樣。
// 鏡子島（有 mirror 的房間，0.11.0）：「等聚集」改成看得懂鏡子的 bot——算圈的時候把雙胞胎圈抓到的也算進去、雙胞胎圈碰到尖刺／剪剪蟲的位置不畫，
//   候選圓心多加「一隻軟糖和另一隻的鏡中位置」的中點；「馬上畫」「隨便畫」照舊只數自己圈裡的（不懂鏡子：雙胞胎線碰到尖刺會斷、圈到剪剪蟲會失敗）。
//   畫出來的線照樣有雙胞胎（GLCORE 的 extend／cutterHits／evaluate 本來就算），所以新手 bot 也會「順便」抓到另一邊的。
//   ISLE=mirror；PATCH='{"mi3":{…}}' 試擺（只改這次量的，不動檔案；用房間 key）
const fs=require('fs'),path=require('path');
let src=fs.readFileSync(path.join(__dirname,'..','loop-core.js.part'),'utf8');eval(src);const C=globalThis.GLCORE;
if(process.env.PATCH)for(const [k,o] of Object.entries(JSON.parse(process.env.PATCH))){const d=C.ROOMS.find(r=>r.key===k);if(d)Object.assign(d,o);else C.ROOMS.push({key:k,spikes:[],cutter:null,...o});}
const TRIALS=+process.argv[2]||40,STRAT=process.argv[3]||'patient',SPEED=+process.env.SPEED||420,K=+process.env.K||3;
function rng(s){return ()=>((s=(s*1664525+1013904223)>>>0)/4294967296);}
function bestCircle(def,st,R,careful,flowWise,mirWise){
  const alive=st.g.filter(a=>a.alive);let best=null;
  const cands=[];for(const a of alive){cands.push([a.x,a.y]);for(const b of alive)if(b.id>a.id&&Math.hypot(a.x-b.x,a.y-b.y)<2*R)cands.push([(a.x+b.x)/2,(a.y+b.y)/2]);}
  if(mirWise)for(const a of alive)for(const b of alive)for(const [tx,ty] of C.twinsOf(def.mirror,[[b.x,b.y]]).map(q=>q[0]))if(Math.hypot(a.x-tx,a.y-ty)<2*R)cands.push([(a.x+tx)/2,(a.y+ty)/2]);   // 鏡子島：這隻＋那隻的鏡中位置
  if(alive.length){let sx=0,sy=0;alive.forEach(a=>{sx+=a.x;sy+=a.y});cands.push([sx/alive.length,sy/alive.length]);}
  if(def.flow)for(const w of def.flow.whirls||[]){cands.push([w.x,w.y]);   // 漩渦中心（誰都看得到軟糖在那裡轉圈；不加的話繞著尖刺轉的軟糖 bot 永遠圈不到）
    if(flowWise)for(const a of alive)if(C.flowAt(def,a.x,a.y).k===''&&Math.hypot(a.x-w.x,a.y-w.y)<2*R)cands.push([(a.x+w.x)/2,(a.y+w.y)/2]);}   // 懂水流的：漩渦中心往靜水裡那隻挪一點（一圈連不會動的一起抓）
  for(let [x,y] of cands){
    x=Math.max(C.M+R*0.6,Math.min(C.W0-C.M-R*0.6,x));y=Math.max(C.M+R*0.6,Math.min(C.H0-C.M-R*0.6,y));
    const O=mirWise?[[x,y],...C.twinsOf(def.mirror,[[x,y]]).map(q=>q[0])]:[[x,y]];   // 鏡子島（看得懂鏡子的）：自己的圈＋雙胞胎圈都要檢查、都要數
    if(O.some(([ox,oy])=>def.spikes.some(s=>Math.abs(Math.hypot(s.x-ox,s.y-oy)-R)<s.r+8)))continue;
    if(careful&&st.cut&&O.some(([ox,oy])=>Math.hypot(st.cut.x-ox,st.cut.y-oy)<R+28))continue;
    const n=alive.filter(a=>O.some(([ox,oy])=>Math.hypot(a.x-ox,a.y-oy)<R*0.9)).length;
    if(!best||n>best.n)best={x,y,n,R};
  }
  return best;
}
// 漂漂島：水流把軟糖都送到地方了沒（每隻都在漩渦中間，或停在靜水裡）
function settled(def,st){return st.g.every(a=>{if(!a.alive)return true;const f=C.flowAt(def,a.x,a.y);
  return f.k==='whirl'?Math.hypot(a.x-f.w.x,a.y-f.w.y)<f.w.r*0.5:f.k===''&&Math.hypot(a.vx,a.vy)<1.5;});}
function run(ri,seed){
  const def=C.ROOMS[ri],st=C.newState(def),r=rng(seed*7919+ri);
  const R=Math.min(110,def.ink*0.9/(2*Math.PI));
  let loops=0,broken=0,empty=0,small=0,big=0;const careful=STRAT!=='careless',flowWise=!!def.flow&&STRAT==='patient',mirWise=!!def.mirror&&STRAT==='patient';
  let wait=0.8+r()*2.5;for(let i=0;i<wait/C.DT;i++)C.step(st,def);
  let idle=0,calm=0;
  while(st.left>0&&st.t<240){
    if(flowWise&&idle<25){if(!settled(def,st))calm=0;else calm+=C.DT;if(calm<1){C.step(st,def);idle+=C.DT;continue;}}   // 看得懂水流：等牠們漂到、聚好（連續 1 秒都到位；最多等 25 秒）
    let b=bestCircle(def,st,R,careful,flowWise,mirWise);
    if((def.flow||def.mirror)&&!b)for(const k of [0.8,0.6])if(!b)b=bestCircle(def,st,R*k,careful,flowWise,mirWise);   // 漂漂島、鏡子島：大圈一定碰到尖刺時畫小一點（真人也會）；其他房間照舊
    if(mirWise&&b)for(const k of [0.85,0.7]){const c=bestCircle(def,st,R*k,careful,false,true);if(c&&c.n>b.n)b=c;}   // 看得懂鏡子的：小一點的圈能多抓（雙胞胎圈躲得開尖刺）就畫小的
    const need=STRAT==='now'?1:(flowWise||mirWise)?1:Math.min(K,st.left);
    if(!b||b.n<need&&idle<10){C.step(st,def);idle+=C.DT;continue;}
    if(b.n<1){C.step(st,def);continue;}
    idle=0;
    // 畫圈：半徑±10%、圓心偏 ±8、從隨機角度開始，畫 95%～105% 圈
    const rr=b.R*(0.9+0.2*r()),ox=b.x+(r()-0.5)*16,oy=b.y+(r()-0.5)*16,a0=r()*Math.PI*2,turn=(0.95+0.1*r())*Math.PI*2,dir=r()<0.5?1:-1;
    const line=C.newLine(def),total=rr*turn,steps=Math.ceil(total/SPEED/C.DT);
    for(let i=0;i<=steps;i++){const a=a0+dir*turn*i/steps;C.extend(line,def,ox+Math.cos(a)*rr,oy+Math.sin(a)*rr);if(!def.flow&&!def.still)C.step(st,def);if(C.cutterHits(line,st)||line.broken)break;}   // 漂漂島：畫線時房間停住（跟遊戲一樣）
    const ev=C.evaluate(line,st);
    if(ev.why==='small'){small++;}else{loops++;
      if(!ev.ok)broken++;else if(!ev.caught.length)empty++;else{C.capture(st,ev.caught);if(ev.caught.length>=5)big++;}}
    for(let i=0;i<0.6/C.DT;i++)C.step(st,def);   // 放手後看一下、再想下一圈
  }
  return {loops,broken,empty,small,big,t:st.t,done:st.left===0,stars:C.starsFor(def,loops)};
}
const med=a=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)];};
const ONLY=process.env.ISLE?C.SETS[process.env.ISLE]:null;
for(let ri=0;ri<C.ROOMS.length;ri++){
  if(ONLY&&!ONLY.includes(C.ROOMS[ri].key))continue;
  const R=[];for(let s=1;s<=TRIALS;s++)R.push(run(ri,s));
  const st=[1,2,3].map(k=>R.filter(x=>x.stars===k).length);
  if(process.env.WITHIN){   // 步數上限用：每一回（從頭到全部抓完）在 N 圈內抓完的比例（沒抓完的算失敗）
    const w={};for(let n=(ONLY?1:2);n<=12;n++)w[n]=+(100*R.filter(x=>x.done&&x.loops<=n).length/R.length).toFixed(1);
    console.log(JSON.stringify({room:ri+1,key:C.ROOMS[ri].key,strat:STRAT,stars:C.ROOMS[ri].stars,within:w}));continue;}
  console.log(`room ${ri+1} [${STRAT}] loops med ${med(R.map(x=>x.loops))} (min ${Math.min(...R.map(x=>x.loops))} max ${Math.max(...R.map(x=>x.loops))}) · sec med ${med(R.map(x=>x.t)).toFixed(1)} · broken ${R.reduce((a,x)=>a+x.broken,0)} empty ${R.reduce((a,x)=>a+x.empty,0)} · 5+ catches ${R.reduce((a,x)=>a+x.big,0)} · stars 1/2/3 = ${st.join('/')} · unfinished ${R.filter(x=>!x.done).length}`);
}
