// 輸出指定發射序列的軌跡：node tools/paths.js core.js.part ROOM '[[[角度,力道],...],...]'
const fs=require('fs');let src=fs.readFileSync(process.argv[2],'utf8');
const m=src.match(/<script id="jf-core">([\s\S]*?)<\/script>/);if(m)src=m[1];eval(src);const C=globalThis.JFCORE;
const ri=+process.argv[3]-1,seqs=JSON.parse(process.argv[4]||'[]');
const room=C.buildRoom(C.ROOMS[ri]);
const out={room:C.ROOMS[ri],solid:room.solid,sensor:room.sensor,paths:[]};
for(const seq of seqs){const s=C.newState(room);const pts=[[s.x,s.y]];let res='';
  for(const [a,p] of seq){if(s.mode!=='stuck')break;C.launch(s,Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180),p);let n=0;
    while(s.mode==='fly'&&n<240*9){C.step(s,room,null);if(++n%4===0)pts.push([s.x,s.y]);}pts.push([s.x,s.y]);}
  out.paths.push({seq,pts,mode:s.mode,got:s.got,launches:s.launches});}
console.log(JSON.stringify(out));
