// 按住「開始」1.2 秒，手機到底送了哪些事件。工具只在記事件前後連一下，按的時候是拔掉的。
const {_android}=require('playwright-core'),{execFileSync}=require('child_process');const APP='com.demjastudio.wobbleisles',adb=c=>execFileSync('adb',['shell',c],{timeout:60000}).toString().trim(),sleep=t=>new Promise(r=>setTimeout(r,t));
const lim=(q,ms)=>Promise.race([q,new Promise((_,n)=>setTimeout(()=>n(new Error('timeout')),ms))]);
async function page(f){for(let k=0;;k++){let d;try{[d]=await _android.devices();const p=await lim((await lim(d.webView({pkg:APP}),30000)).page(),30000);for(let i=0;i<150&&!await p.evaluate(()=>!!window.JI).catch(()=>false);i++)await sleep(100);return await lim(f(p),30000);}catch(e){if(k>2)throw e;await sleep(1500);}finally{if(d)await d.close().catch(()=>{});}}}
(async()=>{
  console.log('Android',adb('getprop ro.build.version.release'),adb('dumpsys webviewupdate | grep -i "current webview package"'),'long press ms:',adb('settings get secure long_press_timeout'),adb('wm size'));
  adb('settings put secure immersive_mode_confirmations confirmed');adb('logcat -c');
  for(const [n,ms] of [['tap',0],['hold',1200],['REAL tap',80],['REAL hold',1200],['REAL hold',1200],['REAL hold',700],['REAL hold',1200]]){
    adb(`am force-stop ${APP}`);await sleep(800);adb(`am start -W -n ${APP}/.MainActivity`);
    const r=await page(p=>p.evaluate(()=>{window.__ev=[];const t0=performance.now();for(const t of ['pointerdown','pointerup','pointercancel','touchstart','touchend','touchcancel','contextmenu','click','mousedown','mouseup','selectstart','blur','visibilitychange','resize'])addEventListener(t,e=>__ev.push([Math.round(performance.now()-t0),t,e.pointerType||'',e.target&&(e.target.id||e.target.tagName)||'win',Math.round(e.clientX||0),Math.round(e.clientY||0),e.defaultPrevented?'P':'']),true);
      const b=document.getElementById('bPlay').getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2,d:devicePixelRatio,h:innerHeight*devicePixelRatio,ua:/Chrome\/\d+/.exec(navigator.userAgent)[0]};}));
    const H=+/(\d+)x(\d+)\s*$/.exec(adb('wm size'))[2],x=Math.round(r.x*r.d),y=Math.round(r.y*r.d+Math.max(0,H-r.h));await sleep(1500);
    if(/REAL/.test(n)){const m=b=>execFileSync('adb',['emu','event','mouse',String(x),String(y),'0',String(b)],{timeout:20000}).toString().trim();const o=[m(1)];await sleep(ms);o.push(m(0));if(!/OK/.test(o.join()))console.log(o);}else adb(ms?`input swipe ${x} ${y} ${x} ${y} ${ms}`:`input tap ${x} ${y}`);await sleep(2500);
    const v=await page(p=>p.evaluate(()=>({flow:JI.flow,ev:window.__ev})));console.log(n,ms,v.flow==='title'?'NOTHING HAPPENED':'started',JSON.stringify(v.ev));}
  console.log(adb(`logcat -d | grep -iE "ViewRootImpl|InputDispatcher|chromium|ActionMode|LongPress|cr_|FloatingToolbar" | grep -v "Davey" | cut -c1-200 | tail -25 || true`));
})().catch(e=>{console.error(String(e));process.exit(1);});
