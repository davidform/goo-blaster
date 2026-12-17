// 「看預覽線的新手」：每次發射前隨機晃幾下拇指（K 個候選），預覽顯示 ✓ 就放手；
// 沒有 ✓ 就挑「黏住後離罐子更近」的（八成五），三成機率試「會反彈」的路線，都沒有就隨便一個不會爆的。
// 量的是：第一次玩的人大概要彈幾次才過關（不是最佳解）。用法：node tools/bot.js [K=12] [trials=400] [mix|goal|up] [hint]
const fs=require('fs'),path=require('path');
let src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');src=src.match(/<script id="jf-core">([\s\S]*?)<\/script>/)[1];
eval(src);const C=globalThis.JFCORE;
const K=+process.argv[2]||12,TR=+process.argv[3]||400,STRAT=process.argv[4]||'mix',USEHINT=process.argv[5]==='hint',PB=+(process.env.PB||0);   // PB＝預覽線穿過幾次棉花糖反彈   // mix｜goal｜up；第 5 個參數 hint＝第 5 次起看得到提示光圈
// 提示光圈的位置（跟 game.js.part 的 HINT 相同）
const gsrc=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const HINT=eval(gsrc.match(/const HINT=(\[[^\]]*\])/)[1]),HINT_AFTER=+gsrc.match(/HINT_AFTER=(\d+)/)[1];
let seed=12345;const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
function sim(room,st,ax,ay,p){const s={...st};if(!C.launch(s,ax,ay,p))return null;let n=0;while(s.mode==='fly'&&n<240*9){C.step(s,room,null);n++;}return s;}
for(let ri=0;ri<C.ROOMS.length;ri++){
  const room=C.buildRoom(C.ROOMS[ri]);const res=[];let pops=0;
  for(let tr=0;tr<TR;tr++){
    let st=C.newState(room),fl=0;
    while(fl<40){
      // 拇指晃動：大致朝「遠離牆面」的半邊，力道隨機
      const MODE=STRAT==='mix'?(rnd()<0.5?'goal':'up'):STRAT;
      // 真人會往罐子靠近；預覽只畫到第一次碰撞，所以「會反彈」的路線偶爾要試試看
      const base=Math.atan2(st.ny,st.nx),J=room.def.jar,jx=J.x+J.w/2,jy=J.y;let pick=null,fallback=null,stickBest=null,bounce=null,any=null,hinted=null;
      const dist=e=>Math.hypot(e.x-jx,e.y-jy),here=Math.hypot(st.x-jx,st.y-jy);
      for(let k=0;k<K;k++){
        const a=base+(rnd()-0.5)*Math.PI*0.95,p=0.15+0.85*rnd(),ax=Math.cos(a),ay=Math.sin(a);
        const pv=C.preview(st,room,ax,ay,p,PB);if(pv.blocked)continue;
        if(pv.end&&pv.end.kind==='win'){pick=[ax,ay,p];break;}
        if(USEHINT&&fl>=HINT_AFTER&&pv.end&&pv.end.kind!=='pop'&&!hinted){const h=HINT[ri];if(Math.hypot(pv.end.x-h.x,pv.end.y-h.y)<h.r+C.R)hinted=[ax,ay,p];}
        const sc=e=>MODE==='goal'?dist(e):e.y;   // goal：離罐子近；up：越高越好
        if(pv.end&&pv.end.kind==='stick'&&(MODE==='up'?pv.end.y<st.y-15:dist(pv.end)<here-15)&&(!stickBest||sc(pv.end)<stickBest.d))stickBest={d:sc(pv.end),s:[ax,ay,p]};
        if(pv.end&&pv.end.kind==='bounce'&&!bounce)bounce=[ax,ay,p];
        if(!fallback&&pv.end&&pv.end.kind!=='pop')fallback=[ax,ay,p];
        if(!any)any=[ax,ay,p];
      }
      const r=rnd();const sh=pick||(hinted&&r<0.9?hinted:null)||(bounce&&r<0.3?bounce:null)||(stickBest&&r<0.85?stickBest.s:null)||fallback||bounce||any;if(!sh)continue;   // 全部都會爆就照樣放（會重來、也算一次）
      fl++;const s=sim(room,st,sh[0],sh[1],sh[2]);
      if(!s||s.mode==='pop'){pops++;st=C.newState(room);continue;}
      if(s.mode==='won'){break;}
      st=s;
    }
    res.push(fl);
  }
  res.sort((a,b)=>a-b);const q=f=>res[Math.floor(res.length*f)];
  console.log(`room ${ri+1}: flings median ${q(0.5)}  p75 ${q(0.75)}  p90 ${q(0.9)}  max ${res[res.length-1]}  cleared-within-10 ${(100*res.filter(x=>x<=10).length/res.length).toFixed(0)}%  pops/trial ${(pops/TR).toFixed(2)}`);
}
