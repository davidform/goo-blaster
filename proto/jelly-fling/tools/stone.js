// 從指定黏著位置出發，一次發射能到哪裡：node tools/stone.js core ROOM x y nx ny
const fs=require('fs');let src=fs.readFileSync(process.argv[2],'utf8');
const m=src.match(/<script id="jf-core">([\s\S]*?)<\/script>/);if(m)src=m[1];eval(src);const C=globalThis.JFCORE;
const [ri,x,y,nx,ny]=process.argv.slice(3).map(Number);const room=C.buildRoom(C.ROOMS[ri-1]);
const st0={...C.newState(room),x,y,nx,ny};let tot=0;const out={};
for(let a=0;a<360;a+=3)for(let p=0.12;p<=1.0001;p+=0.04){const s={...st0};if(!C.launch(s,Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180),p))continue;tot++;
 let n=0;while(s.mode==='fly'&&n<2160){C.step(s,room,null);n++;}
 const k=s.mode==='stuck'?`stuck@${Math.round(s.x/20)*20},${Math.round(s.y/20)*20}`:s.mode;out[k]=(out[k]||0)+1;}
const arr=Object.entries(out).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k}:${(100*v/tot).toFixed(1)}%`);
console.log(`from ${x},${y} total ${tot}`,arr.slice(0,12).join('  '));
