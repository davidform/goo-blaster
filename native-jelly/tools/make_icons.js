// 從遊戲裡的英雄（hub.js.part 的 hero／BODY）畫出 App 圖示：native-jelly/icon/*.png＋商店用 512。用法：node tools/make_icons.js
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'../../jelly/hub.js.part'),'utf8'),OUT=path.join(__dirname,'../icon');fs.mkdirSync(OUT,{recursive:true});
const body=/const BODY=.*\n/.exec(src)[0]+/function paint\([\s\S]*?return g;\}\n/.exec(src)[0],i=src.indexOf('function hero(c,'),fn=src.slice(i,src.indexOf('\n}\n',i)+2).replace('rgba(255,120,150,.35)','rgba(255,130,165,.8)');   // 圖示上腮紅濃一點（縮小還看得到）
const draw=`${body}const drawHat=()=>{};${fn}
window.icon=(px,kind)=>{const cv=document.createElement('canvas');cv.width=cv.height=px;const c=cv.getContext('2d'),s=px/108;c.scale(s,s);   // 108 格＝Android 自適應圖示的大小，中間 66 格一定看得到
  if(kind!=='foreground'){const r=kind==='store'?0:24;c.beginPath();c.roundRect(kind==='store'?0:4,kind==='store'?0:4,kind==='store'?108:100,kind==='store'?108:100,r);c.clip();
    const g=c.createLinearGradient(0,0,0,108);g.addColorStop(0,'#fff0f7');g.addColorStop(1,'#ffb3d4');c.fillStyle=g;c.fillRect(0,0,108,108);
    c.fillStyle='rgba(255,255,255,.55)';for(const [x,y,q] of [[18,24,5],[90,20,7],[93,62,4],[14,66,6]]){c.beginPath();c.arc(x,y,q,0,7);c.fill();}}
  const R=kind==='foreground'?25:35;hero(c,54,kind==='foreground'?53:52,R,0.05,0.25,-0.35,'',0);return cv.toDataURL('image/png');};`;
(async()=>{const b=await chromium.launch(),p=await b.newPage();await p.setContent('<body></body>');await p.addScriptTag({content:draw});
  const save=async(n,px,k)=>fs.writeFileSync(path.join(OUT,n),Buffer.from((await p.evaluate(([px,k])=>icon(px,k),[px,k])).split(',')[1],'base64'));
  for(const [d,k] of Object.entries({mdpi:1,hdpi:1.5,xhdpi:2,xxhdpi:3,xxxhdpi:4})){await save(`launcher-${d}.png`,48*k,'launcher');await save(`foreground-${d}.png`,108*k,'foreground');}
  await save('store-512.png',512,'store');await save('store-114.png',114,'store');   // 114：Amazon 平板商店要的小圖示
  await b.close();})();
