// 診斷用（不判過不過）：剛打開的 10 秒，誰在忙、有沒有一格畫很久。拿系統自帶的 WebView Shell 開空白頁、開一個簡單的全螢幕畫布當對照：
//   對照也一樣＝系統瀏覽器核心或模擬器的事；只有我們的 App 這樣＝我們的畫面太重。
// 用法：node tools/diag_start.js（App 已經裝好；只用 adb，不接除錯工具）
const {execFileSync}=require('child_process'),APP=require('../capacitor.config.json').appId,SH='org.chromium.webview_shell';
const adb=c=>{try{return execFileSync('adb',['shell',c],{timeout:60000,maxBuffer:1<<26}).toString().trim();}catch(e){return 'adb: '+String(e.message).slice(0,160);}},sleep=t=>new Promise(r=>setTimeout(r,t));
const canvas="data:text/html,<body style=margin:0><canvas id=c></canvas><script>c.width=innerWidth*devicePixelRatio;c.height=innerHeight*devicePixelRatio;c.style.width='100%25';x=c.getContext('2d');n=0;(function f(){n++;x.fillStyle='navy';x.fillRect(0,0,c.width,c.height);for(i=0;i<40;i++){x.fillStyle='hsl('+i*9+',80%25,60%25)';x.beginPath();x.arc((i*97+n*3)%25c.width,(i*173)%25c.height,60,0,7);x.fill();}requestAnimationFrame(f)})()</script>";
(async()=>{
  const act=(/org\.chromium\.webview_shell\/[.\w]+/.exec(adb(`cmd package resolve-activity --brief -a android.intent.action.VIEW -d http://a.b ${SH}; cmd package resolve-activity --brief ${SH}`))||[])[0];
  console.log('Android '+adb('getprop ro.build.version.release')+', control app: '+(act||'none'));
  const T=[['our app',APP,`am start -W -n ${APP}/.MainActivity`]];if(act)T.push(['blank page',SH,`am start -W -n ${act} -a android.intent.action.VIEW -d about:blank`],['plain canvas',SH,`am start -W -n ${act} -a android.intent.action.VIEW -d "${canvas.replace(/"/g,'\\"')}"`]);
  for(let r=0;r<2;r++)for(const [name,pkg,go] of T){
    adb(`am force-stop ${pkg}`);await sleep(2000);const from=adb("date +'%m-%d %H:%M:%S.000'"),w=adb(go);console.log(`== ${name} (${r+1}): `+((/TotalTime: (\d+)/.exec(w)||[])[1]||w.slice(0,200))+' ms to start');const t0=Date.now();
    for(const at of [800,2000,3500,5500]){await sleep(Math.max(0,at-(Date.now()-t0)));console.log(`   ${((Date.now()-t0)/1000).toFixed(1)} s busiest: `+adb('top -b -n 1 -H -m 9 -o PID,%CPU,CMD,NAME 2>/dev/null | tail -9').split('\n').map(l=>l.trim().replace(/\s+/g,' ').slice(0,80)).join(' | '));}
    await sleep(4000);console.log('   long frames: '+(adb(`logcat -d -T '${from}' | grep -E "Davey|Skipped [0-9]+ frames|ANR in" | cut -c20-420 | head -8 || true`)||'none'));
    console.log('   frames: '+adb(`dumpsys gfxinfo ${pkg} | grep -E "Total frames|Janky frames:|50th|90th|99th" | head -5`).replace(/\s*\n\s*/g,', '));adb(`am force-stop ${pkg}`);}
})();
