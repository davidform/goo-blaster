// 漂漂島的求解器（0.19.0：水只在圈完一圈之後流一段）。遊戲、測試、擺關卡共用同一套 GLCORE。
// 用法：node tools/drift_solve.js            印每一間的難度表
//   PATCH='{"dr3":{"ink":400}}'：試擺（只改這次量的，不動檔案）
// 一步＝畫一圈（圈住一組軟糖的最短長圈，離軟糖中心 m）→ 水流一段（GLCORE.push）。圈一定要：墨水夠（留 10%）、不碰刺、不碰剪剪蟲、也不把剪剪蟲圈進來。
//   opt    最少幾圈（好好規劃）
//   greedy 每次都圈「現在圈得到最多隻」的（不看水流）在上限內抓完的機率
//   blind  每次從圈得到的組裡亂挑（隻數越多越常挑，隻數平方）在上限內抓完的機率
//   wait   負責人 12/22 說的打法：先空等，讓水把軟糖全部送到停下來，再圈——要幾圈（空等也要用掉圈數）
const fs=require('fs'),path=require('path');
if(!globalThis.GLCORE)(0,eval)(fs.readFileSync(path.join(__dirname,'..','loop-core.js.part'),'utf8'));
const C=globalThis.GLCORE;
function hull(P){P=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(P.length<3)return P;const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],up=[];
  for(const p of P){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);}
  for(let i=P.length-1;i>=0;i--){const p=P[i];while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p);}up.pop();lo.pop();return lo.concat(up);}
// 把這幾個點包起來、離它們 m 的圈（圓角凸包）
function ring(pts,m,step=6){const H=hull(pts),O=[],n=H.length;if(n===1){const k=Math.max(12,Math.ceil(2*Math.PI*m/step));for(let i=0;i<k;i++){const a=i/k*2*Math.PI;O.push([H[0][0]+Math.cos(a)*m,H[0][1]+Math.sin(a)*m]);}return O;}
  const S=H.map((a,i)=>{const b=H[(i+1)%n],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;return {a,b,nx:dy/l,ny:-dx/l,l};});
  S.forEach((s1,i)=>{const s0=S[(i+n-1)%n],t0=Math.atan2(s0.ny,s0.nx);let t1=Math.atan2(s1.ny,s1.nx);while(t1<t0-1e-9)t1+=2*Math.PI;
    const k=Math.max(1,Math.ceil((t1-t0)*m/step));for(let j=0;j<k;j++){const t=t0+(t1-t0)*j/k;O.push([s1.a[0]+Math.cos(t)*m,s1.a[1]+Math.sin(t)*m]);}
    const q=Math.max(1,Math.floor(s1.l/step));for(let j=0;j<q;j++){const u=j/q;O.push([s1.a[0]+(s1.b[0]-s1.a[0])*u+s1.nx*m,s1.a[1]+(s1.b[1]-s1.a[1])*u+s1.ny*m]);}});
  return O;}
const peri=P=>P.reduce((s,a,i)=>{const b=P[(i+1)%P.length];return s+Math.hypot(b[0]-a[0],b[1]-a[1]);},0);
const clampP=P=>P.map(p=>[Math.max(C.M,Math.min(C.W0-C.M,p[0])),Math.max(C.M,Math.min(C.H0-C.M,p[1]))]);
// 這一刻圈得到的組（只留「最大」的：沒有別的圈包含它）→ [{ids,m,P}]
function sets(def,st,o={}){const al=st.g.filter(a=>a.alive),n=al.length,ink=def.ink*(o.slack||0.9),got=new Map();
  for(let b=1;b<1<<n;b++){const S=al.filter((a,i)=>b>>i&1),pts=S.map(a=>[a.x,a.y]);
    for(const m of o.ms||[20,28]){const H=hull(pts);if((H.length>1?peri(H)*(H.length===2?1:1):0)+2*Math.PI*m>ink+1)continue;
      const P=clampP(ring(pts,m)),near=(x,y,r)=>P.some((p,i)=>{const q=P[(i+1)%P.length];return C.segDist(x,y,p[0],p[1],q[0],q[1])<r;});
      if(def.spikes.some(s=>near(s.x,s.y,s.r+6)))continue;
      if(st.cut&&(near(st.cut.x,st.cut.y,C.CUT_R+8)||C.inside(P,st.cut.x,st.cut.y)))continue;
      if(!pts.every(p=>C.inside(P,p[0],p[1])))continue;
      const ids=al.filter(a=>C.inside(P,a.x,a.y)).map(a=>a.id),k=ids.join();if(!got.has(k))got.set(k,{ids,m,P});}}
  const A=[...got.values()].sort((a,b)=>b.ids.length-a.ids.length),out=[];
  for(const s of A)if(!out.some(t=>s.ids.every(i=>t.ids.includes(i))))out.push(s);
  return out;}
function after(def,st,ids){const q=C.cloneState(st);C.capture(q,ids);if(q.left)C.push(q,def);return q;}
// 最少幾圈（不超過 max）＋那條路
function opt(def,st,max,o){let best=null;const go=(s,path)=>{if(!s.left){if(!best||path.length<best.length)best=path;return;}
    if(path.length+1>=(best?best.length:max+1))return;
    for(const t of sets(def,s,o))go(after(def,s,t.ids),path.concat([t.ids]));};
  for(let k=1;k<=max&&!best;k++){const lim=k;const dfs=(s,p)=>{if(!s.left){best=p;return true;}if(p.length>=lim)return false;for(const t of sets(def,s,o))if(dfs(after(def,s,t.ids),p.concat([t.ids])))return true;return false;};dfs(st,[]);}
  return best;}
// 在 N 圈內抓完的機率：pick＝每次怎麼挑（'greedy' 現在最多隻的、一樣多就平分；'blind' 隻數平方當權重）
function chance(def,st,N,pick,o){if(!st.left)return 1;if(N<=0)return 0;const S=sets(def,st,o);if(!S.length)return 0;const top=S[0].ids.length;
  const W=S.map(s=>pick==='greedy'?(s.ids.length===top?1:0):s.ids.length**2),tot=W.reduce((a,b)=>a+b,0);
  return S.reduce((a,s,i)=>W[i]?a+W[i]/tot*chance(def,after(def,st,s.ids),N-1,pick,o):a,0);}
// 第一圈有幾種挑法、其中幾種還有救
function firsts(def,st,N,o){const S=sets(def,st,o);return {all:S.length,ok:S.filter(s=>{const q=after(def,st,s.ids);if(!q.left)return true;const p=opt(def,q,N-1,o);return !!p&&p.length<=N-1;}).map(s=>s.ids)};}
// 先空等 k 圈再圈：最少要幾圈（含空等的）
function wait(def,st0,o){let best=99,s=C.cloneState(st0),row=[];for(let k=0;k<=8;k++){if(k){C.push(s,def);const p=opt(def,s,5,o);const t=p?p.length+k:99;row.push(t);best=Math.min(best,t);}}return {best,row};}
module.exports={C,hull,ring,peri,sets,after,opt,chance,firsts,wait};
if(require.main===module){
  const PT=process.env.PATCH?JSON.parse(process.env.PATCH):{};
  for(const k of C.SETS.drift){const def=Object.assign({},C.ROOMS.find(r=>r.key===k),PT[k]||{}),N=def.stars[0],st=C.newState(def),p=opt(def,st,6),f=firsts(def,st,N),w=wait(def,st);
    console.log(`${k} n ${def.n} ink ${def.ink} N ${N} opt ${p?p.length:'>6'} first ${f.ok.length}/${f.all} greedy ${(100*chance(def,st,N,'greedy')).toFixed(0)}% blind ${(100*chance(def,st,N,'blind')).toFixed(0)}% wait ${w.best} path ${p?p.map(a=>a.join('+')).join(' > '):'-'}`);}
}
