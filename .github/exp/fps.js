// 臨時實驗：同一台模擬器上，幾份安裝檔交替裝，量每個畫面每秒真的畫幾格（requestAnimationFrame，6 秒）。只印，不判。
const {_android}=require('playwright-core'),{execFileSync}=require('child_process'),APP='com.demjastudio.wobbleisles';
const adb=c=>{try{return execFileSync('adb',['shell',c],{timeout:60000,maxBuffer:1<<26}).toString().trim();}catch(e){return 'adb: '+String(e.message).slice(0,160);}},sleep=t=>new Promise(r=>setTimeout(r,t));
const lim=(q,ms,w)=>{let t;return Promise.race([q,new Promise((_,no)=>{t=setTimeout(()=>no(new Error('stuck '+w)),ms);})]).finally(()=>clearTimeout(t));};
(async()=>{const files=process.argv.slice(3),rounds=+process.argv[2];
  for(let t=Date.now();Date.now()-t<240000;await sleep(5000))if(parseFloat(adb('cat /proc/loadavg'))<5)break;   // 等模擬器開機的忙亂過去
  console.log('load when starting',adb('cat /proc/loadavg'));
  for(let r=1;r<=rounds;r++)for(const f of (r%2?files:files.slice().reverse())){const name=f.split('/').pop().replace('.apk','');
    for(let k=1;k<=2;k++){let dev;try{
      adb(`am force-stop ${APP}`);execFileSync('adb',['install','-r','-d',f],{timeout:120000});await sleep(3000);
      [dev]=await _android.devices();dev.setDefaultTimeout(60000);adb(`am start -W -n ${APP}/.MainActivity`);const v=await lim(dev.webView({pkg:APP}),40000,'webview'),p=await lim(v.page(),40000,'page');
      await sleep(6000);await lim(p.evaluate(()=>{location.search='?dev=1';}).catch(()=>{}),20000,'reload');await sleep(6000);
      const ev=(f,a,w)=>lim(p.evaluate(f,a),60000,w);
      const fps=()=>ev(()=>new Promise(res=>{const T=[];let l=performance.now();const t0=l;(function g(){const t=performance.now();T.push(t-l);l=t;if(t-t0<6000)requestAnimationFrame(g);else{T.shift();T.sort((a,b)=>a-b);res([+(1000*T.length/T.reduce((a,b)=>a+b)).toFixed(1),Math.round(T[Math.floor(T.length*.95)])]);}})();}),null,'fps');
      const o={build:await ev(()=>window.JI&&JI.build||document.body.innerText.match(/v0\.\d+\.\d+/)?.[0],null,'build')};
      o.title=await fps();await ev(()=>document.getElementById('bPlay').click(),null,'play');await sleep(2500);o.map=await fps();
      await ev(()=>{let n=0;window.__sc=1;(function g(){if(!window.__sc)return;JI.camTo((n*9)%700);n++;requestAnimationFrame(g);})();},null,'scroll');o.scroll=await fps();await ev(()=>{window.__sc=0;},null,'x');
      for(const id of ['fling','door','loop','drift']){await ev(i=>JI.devEnter(i,2),id,'enter');await sleep(2500);o[id]=await fps();await ev(()=>JI.toMap(),null,'map');await sleep(1200);}
      o.ups=await ev(()=>window.__ups||0,null,'ups');
      console.log('FPS',name,r,JSON.stringify(o),'pss',(/TOTAL PSS:\s+(\d+)/.exec(adb(`dumpsys meminfo ${APP} | grep "TOTAL PSS"`))||[])[1]);await dev.close().catch(()=>{});break;}
    catch(e){console.log('   ('+name+' round '+r+' try '+k+': '+e.message.slice(0,160)+')');if(dev)await dev.close().catch(()=>{});}}}
  adb(`am force-stop ${APP}`);process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
