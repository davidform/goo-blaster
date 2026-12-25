// 臨時實驗：進房間那一下。同一台模擬器，三份安裝檔每三次跑完一組、每組順序不同。只印，不判。
//  A 照孩子的路走（跟 test_release.js 一樣只用 adb）：點「開始」→ 看到「Play room 1」、點它 → 看到「Room 1/6」，各花多少毫秒
//  B 接除錯工具：進每一種房間之後 4 秒內，最長的一格、畫完第 10 格花多久
const {_android}=require('playwright-core'),{execFileSync}=require('child_process'),APP='com.demjastudio.wobbleisles';
const adb=c=>{try{return execFileSync('adb',['shell',c],{timeout:60000,maxBuffer:1<<26}).toString().trim();}catch(e){return 'adb: '+String(e.message).slice(0,160);}},sleep=t=>new Promise(r=>setTimeout(r,t));
const lim=(q,ms,w)=>{let t;return Promise.race([q,new Promise((_,no)=>{t=setTimeout(()=>no(new Error('stuck '+w)),ms);})]).finally(()=>clearTimeout(t));};
const ui=()=>[...adb('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml 2>/dev/null || true').matchAll(/<node[^>]*>/g)].map(m=>{const g=k=>(new RegExp(' '+k+'="([^"]*)"').exec(m[0])||[])[1]||'',b=/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(g('bounds'));return {t:g('text')||g('content-desc'),b:b?b.slice(1).map(Number):[0,0,0,0]};});
const see=async(re,ms)=>{const t=Date.now();for(let k=1;;k++){const n=ui().find(n=>re.test(n.t)&&n.b[2]>n.b[0]);if(n)return {n,ms:Date.now()-t,k};if(Date.now()-t>(ms||40000))return null;await sleep(200);}},tap=n=>adb(`input tap ${(n.b[0]+n.b[2])>>1} ${(n.b[1]+n.b[3])>>1}`);
(async()=>{const F=process.argv.slice(2);adb('settings put secure immersive_mode_confirmations confirmed');
  for(let t=Date.now();Date.now()-t<240000;await sleep(5000))if(parseFloat(adb('cat /proc/loadavg'))<4)break;
  console.log('load when starting',adb('cat /proc/loadavg'));let i=0;
  for(const f of [0,1,2,2,1,0,1,2,0,0,2,1].map(k=>F[k])){i++;try{execFileSync('adb',['wait-for-device'],{timeout:60000});}catch(e){}const name=f.split('/').pop().replace('.apk','');let dev;
    try{execFileSync('adb',['install','-r','-d',f],{timeout:120000});adb(`pm clear ${APP}`);await sleep(2500);
      adb(`am start -W -n ${APP}/.MainActivity`);const a=await see(/^Play$/,60000);await sleep(5000);let t=Date.now();tap(a.n);const b=await see(/^Play room 1$/),tb=Date.now()-t;await sleep(4000);t=Date.now();tap(b.n);const c=await see(/^Room 1\/6$/),tc=Date.now()-t;
      console.log('WALK',name,i,JSON.stringify({play:tb,playLooks:b&&b.k,room:c?tc:null,roomLooks:c&&c.k}));}catch(e){console.log('   (walk '+name+' '+i+': '+e.message.slice(0,140)+')');}
    try{adb(`am force-stop ${APP}`);await sleep(1500);[dev]=await _android.devices();dev.setDefaultTimeout(60000);adb(`am start -W -n ${APP}/.MainActivity`);const v=await lim(dev.webView({pkg:APP}),40000,'webview'),p=await lim(v.page(),40000,'page');
      await sleep(5000);await lim(p.evaluate(()=>{location.search='?dev=1';}).catch(()=>{}),20000,'reload');await sleep(5000);await lim(p.evaluate(()=>document.getElementById('bPlay').click()),30000,'play');await sleep(3000);const o={};
      for(const id of ['fling','door','loop','drift','cookie']){o[id]=await lim(p.evaluate(id=>new Promise(res=>{const t0=performance.now();JI.devEnter(id,1);const js=performance.now()-t0;let l=t0,max=0,n=0,at=0;(function g(){const t=performance.now();if(n)max=Math.max(max,t-l);else max=t-l;l=t;if(++n===10)at=t-t0;if(t-t0<4000)requestAnimationFrame(g);else res([Math.round(max),Math.round(at),n]);})();}),id),60000,'enter');await lim(p.evaluate(()=>JI.toMap()),30000,'map');await sleep(1500);}
      console.log('ENTER',name,i,JSON.stringify(o));}catch(e){console.log('   (enter '+name+' '+i+': '+e.message.slice(0,140)+')');}
    if(dev)await dev.close().catch(()=>{});adb(`am force-stop ${APP}`);}
  process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
