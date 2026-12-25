// 診斷用（不判過不過）：剛打開的 10 秒，誰在忙、有沒有一格畫很久。想知道是不是我們的畫面太重：換一份內容（例如空白畫布）的安裝檔再跑一次比（tools/exp_fonts.js 會這樣做）。
// 用法：node tools/diag_start.js（App 已經裝好；只用 adb，不接除錯工具）
const {execFileSync}=require('child_process'),APP=require('../capacitor.config.json').appId;
const adb=c=>{try{return execFileSync('adb',['shell',c],{timeout:60000,maxBuffer:1<<26}).toString().trim();}catch(e){return 'adb: '+String(e.message).slice(0,160);}},sleep=t=>new Promise(r=>setTimeout(r,t));
(async()=>{
  console.log('Android '+adb('getprop ro.build.version.release'));
  const T=[['our app',APP,`am start -W -n ${APP}/.MainActivity`]];
  for(let r=0;r<2;r++)for(const [name,pkg,go] of T){
    adb(`am force-stop ${pkg}`);await sleep(2000);const from=adb("date +'%m-%d %H:%M:%S.000'"),w=adb(go);console.log(`== ${name} (${r+1}): `+((/TotalTime: (\d+)/.exec(w)||[])[1]||w.slice(0,200))+' ms to start');const t0=Date.now();
    for(const at of [300,1900,3500,5100]){await sleep(Math.max(0,at-(Date.now()-t0)));console.log(`   ${((Date.now()-t0)/1000).toFixed(1)} s busiest: `+adb('top -b -n 2 -d 1 -H -m 8 -o %CPU,CMD,NAME 2>/dev/null | tail -8').split('\n').map(l=>l.trim().replace(/\s+/g,' ').slice(0,70)).filter(l=>parseFloat(l)>=3).join(' | '));}
    await sleep(4000);const log=adb(`logcat -d -T '${from}' | grep -E "Davey|Skipped [0-9]+ frames|ANR in" | head -12 || true`).split('\n').filter(Boolean);
    // Davey＝超過 0.7 秒的一格：拆成「主執行緒排隊、排版、等繪圖執行緒、下繪圖指令、送上螢幕」各花多少毫秒
    console.log('   long frames: '+(log.map(l=>{const g=k=>+(new RegExp(k+'=(\\d+)').exec(l)||[])[1]/1e6,d=/duration=(\d+)ms/.exec(l);if(!d)return (/Skipped \d+ frames|ANR in \S+/.exec(l)||[l.slice(0,120)])[0];const T=['IntendedVsync','HandleInputStart','DrawStart','SyncQueued','SyncStart','IssueDrawCommandsStart','SwapBuffers','FrameCompleted'].map(g);return d[1]+'ms (before input '+Math.round(T[1]-T[0])+', layout '+Math.round(T[2]-T[1])+', draw '+Math.round(T[3]-T[2])+', wait for render thread '+Math.round(T[4]-T[3])+', sync '+Math.round(T[5]-T[4])+', commands '+Math.round(T[6]-T[5])+', on screen '+Math.round(T[7]-T[6])+')';}).join(' ; ')||'none'));
    console.log('   frames: '+adb(`dumpsys gfxinfo ${pkg} | grep -E "Total frames|Janky frames:|50th|90th|99th" `).replace(/\s*\n\s*/g,', '));adb(`am force-stop ${pkg}`);}
})();
