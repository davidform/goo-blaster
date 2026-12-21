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
// 手牽手島（有 links 的房間，0.13.0）：手牽手的一組要整組在同一個圈裡才抓得到。三種打法都會畫「圈住一小群的長圈」（圓角凸包＝把那幾隻包起來的最短一圈，
//   真人看到兩隻離很遠也會拉長圈），不只畫圓。「等聚集」那一種看得懂糖繩（算圈的時候只數真的抓得到的：整組都在裡面才算）；
//   「馬上畫」「隨便畫」不懂糖繩（數圈裡有幾隻，切開一組也照數；畫出來的線照樣只抓到整組的）。沒有 links 的房間三種打法一行都沒變（不多耗亂數）。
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
// ---- 手牽手島（0.13.0）：圓角凸包（把幾隻軟糖包起來的最短一圈＝凸包往外推 m）----
function hull2(P){P=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(P.length<3)return P;const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const lo=[],up=[];for(const p of P){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);}
  for(let i=P.length-1;i>=0;i--){const p=P[i];while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p);}up.pop();lo.pop();return lo.concat(up);}
function hullPath(pts,m,step){const H=hull2(pts),O=[];if(H.length===1){const n=Math.max(12,Math.ceil(2*Math.PI*m/step));for(let i=0;i<n;i++){const a=i/n*Math.PI*2;O.push([H[0][0]+Math.cos(a)*m,H[0][1]+Math.sin(a)*m]);}return O;}
  const n=H.length,seg=[];for(let i=0;i<n;i++){const a=H[i],b=H[(i+1)%n],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;seg.push({a,b,nx:dy/l,ny:-dx/l,l});}
  for(let i=0;i<n;i++){const s0=seg[(i+n-1)%n],s1=seg[i],v=s1.a;let t0=Math.atan2(s0.ny,s0.nx),t1=Math.atan2(s1.ny,s1.nx);while(t1<t0)t1+=Math.PI*2;
    const k=Math.max(1,Math.ceil((t1-t0)*m/step));for(let j=0;j<k;j++){const t=t0+(t1-t0)*j/k;O.push([v[0]+Math.cos(t)*m,v[1]+Math.sin(t)*m]);}
    const kk=Math.max(1,Math.floor(s1.l/step));for(let j=0;j<kk;j++){const u=j/kk;O.push([s1.a[0]+(s1.b[0]-s1.a[0])*u+s1.nx*m,s1.a[1]+(s1.b[1]-s1.a[1])*u+s1.ny*m]);}}
  return O;}
// 彎的長圈（香腸形）：沿著折線 P（A→中間點→B）往兩邊推 m；剪剪蟲或刺擋在一對好朋友中間時，真人會把圈彎過去
function sausage(P,m,step){step=step||6;const O=[],n=P.length,d=[],nv=[];
  for(let i=0;i<n-1;i++){const dx=P[i+1][0]-P[i][0],dy=P[i+1][1]-P[i][1],l=Math.hypot(dx,dy)||1;d.push([dx/l,dy/l]);nv.push([-dy/l,dx/l]);}
  const arc=(cx,cy,t0,dt)=>{const k=Math.max(1,Math.ceil(Math.abs(dt)*m/step));for(let j=0;j<=k;j++){const t=t0+dt*j/k;O.push([cx+Math.cos(t)*m,cy+Math.sin(t)*m]);}};
  const ang=v=>Math.atan2(v[1],v[0]),turn=(u0,u1)=>Math.atan2(u0[0]*u1[1]-u0[1]*u1[0],u0[0]*u1[0]+u0[1]*u1[1]);
  const isect=(a,da,b,db)=>{const den=da[0]*db[1]-da[1]*db[0];if(Math.abs(den)<1e-9)return [(a[0]+b[0])/2,(a[1]+b[1])/2];const t=((b[0]-a[0])*db[1]-(b[1]-a[1])*db[0])/den;return [a[0]+da[0]*t,a[1]+da[1]*t];};
  const side=(sg)=>{   // sg=+1 左邊往前走、-1 右邊往回走
    const idx=sg>0?[...Array(n-1).keys()]:[...Array(n-1).keys()].reverse();
    idx.forEach((i,k)=>{const a=sg>0?P[i]:P[i+1],b=sg>0?P[i+1]:P[i],N=nv[i].map(v=>v*sg*m);
      const A=[a[0]+N[0],a[1]+N[1]],B=[b[0]+N[0],b[1]+N[1]];
      if(k===0)O.push(A);
      if(k<idx.length-1){const j=idx[k+1],u0=nv[i].map(v=>v*sg),u1=nv[j].map(v=>v*sg),tt=turn(u0,u1);
        // 往前走時下一段往 +n 轉＝左邊是內彎（交點）；往回走同理
        const dirA=sg>0?d[i]:d[i].map(v=>-v),dirB=sg>0?d[j]:d[j].map(v=>-v),inner=(dirA[0]*dirB[1]-dirA[1]*dirB[0])>0;
        if(inner){const nb=sg>0?P[j]:P[j+1],Nb=nv[j].map(v=>v*sg*m);O.push(isect(A,dirA,[nb[0]+Nb[0],nb[1]+Nb[1]],dirB));}
        else{O.push(B);arc(b[0],b[1],ang(u0),tt);}}
      else O.push(B);});};
  side(1);const e=P[n-1];arc(e[0],e[1],ang(nv[n-2]),-Math.PI);side(-1);const s=P[0];arc(s[0],s[1],ang(nv[0].map(v=>-v)),-Math.PI);
  // 等距重取樣
  const R=[O[0]];let carry=0;for(let i=1;i<O.length;i++){let [x0,y0]=O[i-1];const [x1,y1]=O[i];let L=Math.hypot(x1-x0,y1-y0),t=0;
    while(carry+L-t>=step){t+=step-carry;carry=0;const u=t/L;R.push([x0+(x1-x0)*u,y0+(y1-y0)*u]);}carry+=L-t;}
  return R;}
const plen=P=>{let L=0;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];L+=Math.hypot(b[0]-a[0],b[1]-a[1]);}return L;};
// 一組一組（手牽手的一組＝一個單位；沒牽手的＝自己一個）
function unitsOf(def,st){const used=new Set(),U=[];for(const G of def.links){const l=G.filter(id=>st.g[id].alive);if(l.length){U.push(l);l.forEach(i=>used.add(i));}}for(const a of st.g)if(a.alive&&!used.has(a.id))U.push([a.id]);return U;}
// 長圈的候選：每一組自己、每一組＋最近的 1～2 組、每一隻＋最近的 1～3 隻（新手看到的「一小群」，不管有沒有牽手）
function bestHull(def,st,careful,kn){   // kn(第幾組)＝這一組懂不懂「要整組圈」
  const al=st.g.filter(a=>a.alive);if(!al.length)return null;const U=unitsOf(def,st),cen=u=>{let x=0,y=0;u.forEach(id=>{x+=st.g[id].x;y+=st.g[id].y;});return [x/u.length,y/u.length];};
  const sets=[],key=new Set(),add=ids=>{const k=ids.slice().sort((a,b)=>a-b).join();if(!key.has(k)){key.add(k);sets.push(ids);}};
  U.forEach(u=>{add(u);const c=cen(u),near=U.filter(v=>v!==u).map(v=>{const d=cen(v);return [Math.hypot(d[0]-c[0],d[1]-c[1]),v];}).sort((a,b)=>a[0]-b[0]);
    if(near[0])add(u.concat(near[0][1]));if(near[1])add(u.concat(near[0][1],near[1][1]));});
  al.forEach(a=>{const near=al.filter(b=>b!==a).map(b=>[Math.hypot(a.x-b.x,a.y-b.y),b.id]).sort((p,q)=>p[0]-q[0]);for(let k=1;k<=3&&k<=near.length;k++)add([a.id,...near.slice(0,k).map(q=>q[1])]);});
  let best=null;const cands=[];for(const m of [20,30])sets.forEach(ids=>cands.push({ids,m,P:hullPath(ids.map(id=>[st.g[id].x,st.g[id].y]),m,6)}));   // 30＝把刺整顆包進去的胖一點的圈
  U.forEach(u=>{if(u.length!==2)return;const A=st.g[u[0]],B=st.g[u[1]],mx=(A.x+B.x)/2,my=(A.y+B.y)/2,l=Math.hypot(B.x-A.x,B.y-A.y)||1,px=-(B.y-A.y)/l,py=(B.x-A.x)/l;   // 一對好朋友：中間往兩邊彎的長圈
    for(const k of [-90,-70,-50,-30,30,50,70,90]){const W=[[A.x,A.y],[mx+px*k,my+py*k],[B.x,B.y]];cands.push({ids:u,m:20,bend:W,P:sausage(W,20,6)});}});
  for(const {ids,P,bend,m} of cands){if(plen(P)>def.ink*0.95)continue;
    const near=(x,y,r)=>P.some((p,i)=>{const q=P[(i+1)%P.length];return C.segDist(x,y,p[0],p[1],q[0],q[1])<r;});
    if(def.spikes.some(s=>near(s.x,s.y,s.r+8)))continue;
    if(careful&&st.cut&&(near(st.cut.x,st.cut.y,28)||C.inside(P,st.cut.x,st.cut.y)))continue;
    const inn=al.filter(a=>C.inside(P,a.x,a.y)).map(a=>a.id);let n=inn.length;
    {const S=new Set(inn);def.links.forEach((G,gi)=>{if(!kn(gi))return;const l=G.filter(id=>st.g[id].alive);if(l.some(id=>S.has(id))&&!l.every(id=>S.has(id)))l.forEach(id=>S.delete(id));});n=S.size;}
    if(!best||n>best.n)best={ids,n,m,bend};}
  return best;}
function run(ri,seed){
  const def=C.ROOMS[ri],st=C.newState(def),r=rng(seed*7919+ri);
  const R=Math.min(110,def.ink*0.9/(2*Math.PI));
  let loops=0,broken=0,empty=0,small=0,big=0;let careful=STRAT!=='careless';const flowWise=!!def.flow&&STRAT==='patient',mirWise=!!def.mirror&&STRAT==='patient',linkWise=!!def.links&&STRAT==='patient',know=new Set(),kn=gi=>linkWise||know.has(gi);   // 手牽手島：懂糖繩的一開始就全懂；另外兩種一開始不懂，被拉住（held）過的那一組之後才懂（真人看到「好朋友要一起抓！」會換個圈）
  let wait=0.8+r()*2.5;for(let i=0;i<wait/C.DT;i++)C.step(st,def);
  let idle=0,calm=0;
  while(st.left>0&&st.t<240){
    if(flowWise&&idle<25){if(!settled(def,st))calm=0;else calm+=C.DT;if(calm<1){C.step(st,def);idle+=C.DT;continue;}}   // 看得懂水流：等牠們漂到、聚好（連續 1 秒都到位；最多等 25 秒）
    let b=bestCircle(def,st,R,careful,flowWise,mirWise);
    if((def.flow||def.mirror)&&!b)for(const k of [0.8,0.6])if(!b)b=bestCircle(def,st,R*k,careful,flowWise,mirWise);   // 漂漂島、鏡子島：大圈一定碰到尖刺時畫小一點（真人也會）；其他房間照舊
    if(mirWise&&b)for(const k of [0.85,0.7]){const c=bestCircle(def,st,R*k,careful,false,true);if(c&&c.n>b.n)b=c;}   // 看得懂鏡子的：小一點的圈能多抓（雙胞胎圈躲得開尖刺）就畫小的
    if(def.links){if(b){const S=new Set(st.g.filter(a=>a.alive&&Math.hypot(a.x-b.x,a.y-b.y)<b.R*0.9).map(a=>a.id));   // 懂的那幾組：圓也只數真的抓得到的
        def.links.forEach((G,gi)=>{if(!kn(gi))return;const l=G.filter(id=>st.g[id].alive);if(l.some(id=>S.has(id))&&!l.every(id=>S.has(id)))l.forEach(id=>S.delete(id));});b={...b,n:S.size};}
      const h=bestHull(def,st,careful,kn);if(h&&(!b||h.n>b.n))b={hull:h,n:h.n};}   // 手牽手島：長圈比圓抓得多就畫長圈
    const need=STRAT==='now'?1:(flowWise||mirWise||linkWise)?1:Math.min(K,st.left);
    if(def.links&&def.still){   // 手牽手島（整間靜止）：等也不會變——想等的就直接快轉到「等夠了」（跟一步一步等的結果一模一樣，只是快）；完全沒得圈就停
      if(!b||b.n<1)break;if(b.n<need&&idle<10){while(idle<10){C.step(st,def);idle+=C.DT;}}}
    if(!b||b.n<need&&idle<10){C.step(st,def);idle+=C.DT;continue;}
    if(b.n<1){C.step(st,def);continue;}
    idle=0;
    if(b.hull){   // 手牽手島：沿著長圈畫（往外推的距離 ±15%、整個偏 ±6、從隨機的地方開始、畫 95%～105% 圈、隨機方向）
      const mm=b.hull.m*(0.85+0.3*r()),ox=(r()-0.5)*12,oy=(r()-0.5)*12,P0=b.hull.bend?sausage(b.hull.bend.map(q=>[q[0]+ox,q[1]+oy]),mm,SPEED*C.DT):hullPath(b.hull.ids.map(id=>[st.g[id].x+ox,st.g[id].y+oy]),mm,SPEED*C.DT),k0=Math.floor(r()*P0.length),frac=0.95+0.1*r(),rev=r()<0.5;
      const P=P0.slice(k0).concat(P0.slice(0,k0));if(rev)P.reverse();const n=Math.round(P.length*frac),line=C.newLine(def);
      for(let i=0;i<=n;i++){const q=P[i%P.length];C.extend(line,def,q[0],q[1]);if(C.cutterHits(line,st)||line.broken)break;}
      const ev=C.evaluate(line,st);if(def.links&&(line.broken&&line.broken.why==='cut'||ev.why==='cutIn'))careful=true;if(ev.held)ev.held.forEach(id=>def.links.forEach((G,gi)=>{if(G.includes(id))know.add(gi);}));
      if(ev.why==='small'){small++;}else{loops++;if(!ev.ok)broken++;else if(!ev.caught.length)empty++;else{C.capture(st,ev.caught);if(ev.caught.length>=5)big++;}}
      for(let i=0;i<0.6/C.DT;i++)C.step(st,def);continue;}
    // 畫圈：半徑±10%、圓心偏 ±8、從隨機角度開始，畫 95%～105% 圈
    const rr=b.R*(0.9+0.2*r()),ox=b.x+(r()-0.5)*16,oy=b.y+(r()-0.5)*16,a0=r()*Math.PI*2,turn=(0.95+0.1*r())*Math.PI*2,dir=r()<0.5?1:-1;
    const line=C.newLine(def),total=rr*turn,steps=Math.ceil(total/SPEED/C.DT);
    for(let i=0;i<=steps;i++){const a=a0+dir*turn*i/steps;C.extend(line,def,ox+Math.cos(a)*rr,oy+Math.sin(a)*rr);if(!def.flow&&!def.still)C.step(st,def);if(C.cutterHits(line,st)||line.broken)break;}   // 漂漂島：畫線時房間停住（跟遊戲一樣）
    const ev=C.evaluate(line,st);if(def.links&&(line.broken&&line.broken.why==='cut'||ev.why==='cutIn'))careful=true;if(ev.held)ev.held.forEach(id=>def.links.forEach((G,gi)=>{if(G.includes(id))know.add(gi);}));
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
