// 從某個黏著點找會過關的發射，印出最寬鬆的幾個與軌跡：node tools/findshot.js core ROOM x y nx ny
const fs=require('fs');let src=fs.readFileSync(process.argv[2],'utf8');
const m=src.match(/<script id="jf-core">([\s\S]*?)<\/script>/);if(m)src=m[1];eval(src);const C=globalThis.JFCORE;
const [ri,x,y,nx,ny]=process.argv.slice(3).map(Number);const room=C.buildRoom(C.ROOMS[ri-1]);room.stars=[];
const st0={...C.newState(room),x,y,nx,ny};const wins=[];let tot=0;
for(let a=0;a<360;a+=1)for(let p=0.12;p<=1.0001;p+=0.02){const s={...st0};if(!C.launch(s,Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180),p))continue;tot++;
 let n=0;const pts=[];while(s.mode==='fly'&&n<2160){C.step(s,room,null);if(++n%24===0)pts.push([Math.round(s.x),Math.round(s.y)]);}
 if(s.mode==='won')wins.push({a,p:+p.toFixed(2),pts});}
console.log(`from ${x},${y}: win ${wins.length}/${tot} (${(100*wins.length/tot).toFixed(1)}%)`);
const mid=wins[Math.floor(wins.length/2)];if(mid)console.log('middle shot',mid.a,mid.p,JSON.stringify(mid.pts));
