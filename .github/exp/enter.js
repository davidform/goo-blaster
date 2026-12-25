// 臨時實驗：進房間那一下。同一台模擬器，三份安裝檔每三次跑完一組、每組順序不同。只印，不判。
//  TITLE 重新打開的 9 秒裡，超過 250 毫秒的格有幾個、最長多久
//  ENTER 接除錯工具：進每一種房間（同一間進兩次，第二次叫 xx2）之後 4 秒內，最長的一格、畫完第 10 格花多久
const {_android}=require('playwright-core'),{execFileSync}=require('child_process'),APP='com.demjastudio.wobbleisles';
const adb=c=>{try{return execFileSync('adb',['shell',c],{timeout:60000,maxBuffer:1<<26}).toString().trim();}catch(e){return 'adb: '+String(e.message).slice(0,160);}},sleep=t=>new Promise(r=>setTimeout(r,t));
const lim=(q,ms,w)=>{let t;return Promise.race([q,new Promise((_,no)=>{t=setTimeout(()=>no(new Error('stuck '+w)),ms);})]).finally(()=>clearTimeout(t));};
const ui=()=>[...adb('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml 2>/dev/null || true').matchAll(/<node[^>]*>/g)].map(m=>{const g=k=>(new RegExp(' '+k+'="([^"]*)"').exec(m[0])||[])[1]||'',b=/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(g('bounds'));return {t:g('text')||g('content-desc'),b:b?b.slice(1).map(Number):[0,0,0,0]};});
const see=async(re,ms)=>{const t=Date.now();for(let k=1;;k++){const n=ui().find(n=>re.test(n.t)&&n.b[2]>n.b[0]);if(n)return {n,ms:Date.now()-t,k};if(Date.now()-t>(ms||40000))return null;await sleep(200);}},tap=n=>adb(`input tap ${(n.b[0]+n.b[2])>>1} ${(n.b[1]+n.b[3])>>1}`);
(async()=>{const F=process.argv.slice(2);adb('settings put secure immersive_mode_confirmations confirmed');
  for(let t=Date.now();Date.now()-t<240000;await sleep(5000))if(parseFloat(adb('cat /proc/loadavg'))<4)break;
  console.log('load when starting',adb('cat /proc/loadavg'));let i=0;
  for(const f of [0,1,2,2,1,0,1,2,0,0,2,1].map(k=>F[k])){i++;try{execFileSync('adb',['wait-for-device'],{timeout:60000});}catch(e){}const name=f.split('/').pop().replace('.apk','');let dev;
    try{execFileSync('adb',['install','-r','-d',f],{timeout:120000});adb(`pm clear ${APP}`);await sleep(2500);}catch(e){console.log('   (install '+name+' '+i+')');}
    try{adb(`am force-stop ${APP}`);await sleep(1500);[dev]=await _android.devices();dev.setDefaultTimeout(60000);adb(`am start -W -n ${APP}/.MainActivity`);const v=await lim(dev.webView({pkg:APP}),40000,'webview'),p=await lim(v.page(),40000,'page');
      await sleep(9000);
      await p.addInitScript(()=>{const G=window.__g=[];let l=0;const t0=performance.now();(function f(){const t=performance.now();if(l)G.push(Math.round(t-l));l=t;if(t-t0<9000)requestAnimationFrame(f);})();});
      await lim(p.evaluate(()=>{location.search='?dev=1';}).catch(()=>{}),20000,'reload');await sleep(11000);const G=await lim(p.evaluate(()=>[window.__g,window.__wm]),30000,'gaps');console.log('TITLE',name,i,JSON.stringify({max:Math.max(...G[0]),slow:G[0].filter(x=>x>250).length,slowMs:G[0].filter(x=>x>250).reduce((a,b)=>a+b,0),frames:G[0].length,warm:G[1],first:G[0].slice(0,16)}));await lim(p.evaluate(()=>document.getElementById('bPlay').click()),30000,'play');await sleep(3000);const o={};
      for(const id of ['fling','door','loop','drift','cookie','fling','door','loop','drift']){o[o[id]?id+'2':id]=await lim(p.evaluate(id=>new Promise(res=>{const t0=performance.now();JI.devEnter(id,1);const js=performance.now()-t0;let l=t0,max=0,n=0,at=0;(function g(){const t=performance.now();if(n)max=Math.max(max,t-l);else max=t-l;l=t;if(++n===10)at=t-t0;if(t-t0<4000)requestAnimationFrame(g);else res([Math.round(max),Math.round(at),n]);})();}),id),60000,'enter');await lim(p.evaluate(()=>JI.toMap()),30000,'map');await sleep(1500);}
      console.log('ENTER',name,i,JSON.stringify(o));}catch(e){console.log('   (enter '+name+' '+i+': '+e.message.slice(0,140)+')');}
    if(dev)await dev.close().catch(()=>{});adb(`am force-stop ${APP}`);}
  process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
