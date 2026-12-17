// 自動解題器：把每個房間的所有發射（角度×力道）暴力試過，找出最少幾次能過關、三顆星要幾次。
// 用法：node tools/solve.js [index.html 或 core.js.part] [房間編號…]
const fs=require('fs'),path=require('path');
const file=process.argv[2]||path.join(__dirname,'..','index.html');
let src=fs.readFileSync(file,'utf8');
const m=src.match(/<script id="jf-core">([\s\S]*?)<\/script>/);if(m)src=m[1];
eval(src);const C=globalThis.JFCORE;
const only=process.argv.slice(3).map(Number);
const ANG=+process.env.ANG||3,PSTEP=+process.env.PSTEP||0.04,PMIN=0.12,Q=+process.env.Q||5;
function sim(room,st0,ax,ay,p){const s={...st0};if(!C.launch(s,ax,ay,p))return null;let n=0;while(s.mode==='fly'&&n<240*9){C.step(s,room,null);n++;}return s;}
function solve(ri,maxDepth){
  const room=C.buildRoom(C.ROOMS[ri]);const st0=C.newState(room);
  const res={stones:[],room:ri+1,minWin:null,minAll:null,firstGrid:{win:0,winBounce:0,pop:0,total:0},example:null,exampleAll:null,starMin:[null,null,null],nodes:0};
  let frontier=[{s:st0,path:[]}];const seen=new Set();
  const key=s=>Math.round(s.x/Q)+','+Math.round(s.y/Q)+','+s.got;
  seen.add(key(st0));
  for(let d=1;d<=maxDepth;d++){
    const next=[];
    for(const node of frontier){
      let nw=0,nt=0;
      for(let a=0;a<360;a+=ANG){
        const ax=Math.cos(a*Math.PI/180),ay=Math.sin(a*Math.PI/180);
        for(let p=PMIN;p<=1.0001;p+=PSTEP){
          const s=sim(room,node.s,ax,ay,p);if(!s)continue;
          const shot=[a,+p.toFixed(2)],pth=[...node.path,shot];nt++;if(s.mode==='won')nw++;
          if(d===1){res.firstGrid.total++;if(s.mode==='won'){res.firstGrid.win++;if(s.bounces>0)res.firstGrid.winBounce++;}if(s.mode==='pop')res.firstGrid.pop++;}
          for(let i=0;i<3;i++)if((s.got>>i&1)&&res.starMin[i]===null)res.starMin[i]=d;
          if(s.mode==='won'){
            if(res.minWin===null){res.minWin=d;res.example=pth;}
            if(s.got===7&&res.minAll===null){res.minAll=d;res.exampleAll=pth;}
            continue;
          }
          if(s.mode!=='stuck')continue;
          const k=key(s);if(seen.has(k))continue;seen.add(k);next.push({s,path:pth});
        }
      }
      if(d===2&&nw>0)res.stones.push({at:[Math.round(node.s.x),Math.round(node.s.y)],via:node.path[0],winPct:+(100*nw/nt).toFixed(1)});
    }
    res.nodes+=next.length;frontier=next;
    if(res.minAll!==null)break;
  }
  res.stones.sort((a,b)=>b.winPct-a.winPct);res.stoneCount=res.stones.length;res.stones=res.stones.slice(0,4);
  res.firstGrid.winPct=+(100*res.firstGrid.win/res.firstGrid.total).toFixed(2);
  res.firstGrid.popPct=+(100*res.firstGrid.pop/res.firstGrid.total).toFixed(2);
  return res;
}
const t0=Date.now();
for(let i=0;i<C.ROOMS.length;i++){if(only.length&&!only.includes(i+1))continue;const r=solve(i,+process.env.DEPTH||3);console.log(JSON.stringify(r));}
console.error('time',((Date.now()-t0)/1000).toFixed(1)+'s');
