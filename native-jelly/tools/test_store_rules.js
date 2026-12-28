// 商店審查會做的事，照著在真的 Android 上做一遍（亞馬遜的官方標準 https://developer.amazon.com/docs/app-testing/test-criteria.html ，括號是它的編號；Google 也會看同樣的事）。
// 其他條在別支測試：返回鍵、離開後沒聲音、存檔＝test_device.js；鋪滿畫面、按鈕夠大＝test_screens.js。量不到的：電池、溫度（要真機）。
// 用法：node tools/test_store_rules.js <debug apk> [輸出資料夾]（只能用在測試機：會移除重裝、亂按）
const {_android}=require('playwright-core'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const APP=require('../capacitor.config.json').appId,APK=path.resolve(process.argv[2]),OUT=path.resolve(process.argv[3]||'out');fs.mkdirSync(OUT,{recursive:true});
const run=(a,ms)=>execFileSync('adb',a,{timeout:ms||90000,maxBuffer:1<<27}).toString().trim(),adb=(c,ms)=>run(['shell',c],ms),sleep=t=>new Promise(r=>setTimeout(r,t));
let fail=0;const ok=(c,n,i)=>{console.log(c?'PASS':'FAIL',n,i===undefined?'':JSON.stringify(i));if(!c)fail++;};
const lim=(q,ms,w)=>{let t;return Promise.race([q,new Promise((_,no)=>{t=setTimeout(()=>no(new Error('stuck: '+w)),ms);})]).finally(()=>clearTimeout(t));};
// 工具連著的時候網頁永遠當作在前景 → 只在要問狀態時連一下就拔掉
async function page(f){for(let k=0;;k++){let d;try{[d]=await _android.devices();d.setDefaultTimeout(60000);const v=await lim(d.webView({pkg:APP}),30000,'web view'),p=await lim(v.page(),40000,'page');for(let i=0;i<150&&!await p.evaluate(()=>!!window.JI&&!!window.JFSTORE).catch(()=>false);i++)await sleep(100);return await lim(f(p),60000,'page work');}
  catch(e){if(k>=3)throw e;console.log('   (connect again: '+String(e.message).slice(0,80)+')');await sleep(2000);}finally{if(d)await d.close().catch(()=>{});}}}
const front=()=>adb('dumpsys activity activities | grep -E "ResumedActivity" || true').includes(APP+'/'),pid=()=>adb(`pidof ${APP} || true`).split(' ')[0];
const music=()=>{const q=pid();return q?adb('dumpsys audio').split('\n').filter(l=>/AudioPlaybackConfiguration/.test(l)&&l.includes('/'+q+' ')&&/state:started/.test(l)).length:-1;};
const until=async(f,ms)=>{const t=Date.now();for(;;){const v=f();if(v||Date.now()-t>ms)return {ok:!!v,ms:Date.now()-t};await sleep(150);}};
const look=()=>page(p=>p.evaluate(()=>({mark:window.__mark===1,flow:JI.flow,room:JF.key,stars:JI.stars('fling'),w:innerWidth,h:innerHeight,full:document.getElementById('cv').getBoundingClientRect().width>=innerWidth-1,
  out:[...document.querySelectorAll('button')].filter(e=>e.offsetParent&&!e.closest('.hide')&&!e.closest('#isles')).filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.left<-0.5||r.right>innerWidth+0.5||r.top<-0.5||r.bottom>innerHeight+0.5);}).map(e=>e.id)})));
const shot=n=>fs.writeFileSync(path.join(OUT,n+'.png'),execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:1<<27,timeout:60000}));
(async()=>{
  adb('settings put secure immersive_mode_confirmations confirmed');adb('settings put system accelerometer_rotation 0');adb('settings put system user_rotation 0');adb('logcat -c');adb(`pm uninstall ${APP} || true`);
  let t=Date.now();run(['install','-r',APK]);const inst=Date.now()-t,L=/TotalTime: (\d+)/.exec(adb(`am start -W -n ${APP}/.MainActivity`));
  const up=await page(p=>p.evaluate(async()=>{await JFSTORE.ready;return JI.flow;}));ok(inst<15000&&!!L&&+L[1]<15000&&up==='title','(2.1, 2.2, 2.31) installs and opens within 15 seconds, without an error',{installMs:inst,openMs:L&&+L[1],up});
  // 進第 1 間、過關（拿到星星），再回第 1 間待著
  const go=await page(p=>p.evaluate(async()=>{window.__mark=1;const w=async f=>{for(let i=0;i<300&&!f();i++)await new Promise(r=>setTimeout(r,100));return !!f();};document.getElementById('bPlay').click();await w(()=>JI.flow==='map');JI.enter('fling',0);await w(()=>JI.flow==='isle'&&JF.state.mode==='stuck');return {flow:JI.flow,room:JF.key};}));
  adb('input tap 5 5');   // 真的碰一下螢幕，聲音才會開始
  const here=s=>s.mark&&s.flow==='isle'&&s.room==='r1'&&s.full&&!s.out.length;
  // 睡著再醒來
  await sleep(3000);const m0=music();adb('input keyevent 223');const q=await until(()=>music()===0,8000);await sleep(5000);adb('input keyevent 224');adb('wm dismiss-keyguard');await sleep(3000);const w1=await look();
  ok(go.flow==='isle'&&here(w1)&&q.ok,'(2.12) screen off with the power key in the middle of a room: silent while it sleeps, and still in the same room after waking up',{musicBefore:m0,quietMs:q.ms,after:w1});
  // 真的轉方向，來回四次
  const rot=[];for(const r of [1,0,3,0,1,0]){adb('settings put system user_rotation '+r);await sleep(3500);if(r)shot('turn-'+r);rot.push(await look());}
  ok(rot.every(here)&&rot[0].w>rot[0].h&&rot[1].h>rot[1].w,'(2.24) turning the device sideways and back, three times: same room, fills the screen, every button on screen',rot.map(s=>[s.w,s.h,s.mark,s.flow,s.out.join()]));
  // 系統說不要轉，就不轉
  ok(!/screenOrientation=(?!SCREEN_ORIENTATION_UNSPECIFIED|SCREEN_ORIENTATION_USER|SCREEN_ORIENTATION_UNSET)/.test(adb('dumpsys activity activities | grep -A40 "'+APP+'/.MainActivity" | grep -o "screenOrientation=[A-Z_]*" | head -3 || true')),'(2.33) the app does not turn the screen by itself: it follows the device setting');
  // 拉下設定列、收起來
  adb('cmd statusbar expand-settings');await sleep(2500);shot('settings');adb('cmd statusbar collapse');await sleep(2000);const s1=await look();ok(here(s1)&&front(),'(2.9) pulling down the settings and closing them: still in the same room',s1);
  // 離開要快、再打開還在原地
  t=Date.now();adb('input keyevent 3');const ex=await until(()=>!front(),6000),qu=await until(()=>music()===0,8000);await sleep(2000);adb(`am start -W -n ${APP}/.MainActivity`);await sleep(2500);const h1=await look();
  ok(ex.ok&&ex.ms<2000&&qu.ok&&here(h1),'(2.7, 2.30, 3.13) the home button leaves within 2 seconds, the sound stops, and opening it again goes back to the same room',{leaveMs:ex.ms,quietMs:qu.ms,after:h1});
  // 蓋著裝新版（同一個安裝檔再裝一次）：紀錄還在
  const st=await page(p=>p.evaluate(async([a,b])=>{const w=async f=>{for(let i=0;i<200&&!f();i++)await new Promise(r=>setTimeout(r,100));return !!f();};for(const x of [a,b]){if(!x)break;await w(()=>JF.state.mode==='stuck');JF.shoot(x[0],x[1]);await w(()=>JF.state.mode!=='fly');}await w(()=>JF.flow==='won');await new Promise(r=>setTimeout(r,1500));return JI.stars('fling');},[[272,0.9],[280,0.72]]));   // 第 1 間的走法，跟 test_device.js 同一組
  await sleep(2000);run(['install','-r',APK]);adb(`am start -W -n ${APP}/.MainActivity`);const up2=await page(p=>p.evaluate(async()=>{await JFSTORE.ready;return JI.stars('fling');}));ok(st>0&&up2===st,'(3.8) installing a new version over the old one keeps the stars',{before:st,after:up2});
  // 亂按：3000 下隨機的點、拖、兩指，只在我們的 App 裡
  //   別的 App 沒有回應時不要停（--ignore-timeouts）；我們自己的由 (2.38) 看系統紀錄判。開了 8 秒才開始：模擬器要先編譯第一次用到的畫法，
  //   剛打開就狂點另外量過（2026-12-28）：平板 122 次 0 次沒有回應，手機 43 次 1 次，卡在模擬器和電腦之間的管線（qemu_pipe_read），真機沒有這一段
  await sleep(8000);const p0=pid();let mk='';try{mk=adb(`monkey -p ${APP} --ignore-timeouts --throttle 25 --pct-touch 55 --pct-motion 35 --pct-pinchzoom 10 --pct-syskeys 0 --pct-nav 0 --pct-majornav 0 --pct-appswitch 0 --pct-anyevent 0 --pct-trackball 0 -s 7 -v 3000 2>&1 | tail -6`,400000);}catch(e){mk='ERR '+String(e.message).slice(0,200);}
  const alive=pid()===p0;shot('after-monkey');if(!front())adb(`am start -W -n ${APP}/.MainActivity`);await sleep(2500);const s3=await page(p=>p.evaluate(()=>({flow:JI.flow,stars:JI.stars('fling')}))).catch(e=>({err:String(e.message)}));
  ok(/Events injected: 3000/.test(mk)&&!/CRASH|aborted/i.test(mk)&&alive&&s3.stars>=st,'(2.15, 2.16, 2.17) 3000 random taps, drags and pinches: never closes, never hangs, the stars are still there',{monkey:mk.split('\n').slice(-3),sameProcess:alive,after:s3});
  // 記憶體：遊戲＋瀏覽器核心畫圖的那個行程；系統有沒有因為記憶體不夠把遊戲關掉
  const pss=n=>{const m=/TOTAL(?: PSS:)?\s+(\d+)/.exec(adb(`dumpsys meminfo ${n} || true`));return m?Math.round(m[1]/1024):0;},rp=adb('ps -A -o PID,NAME | grep webview:sandboxed_process | head -1 || true').trim().split(/\s+/)[0],mem={appMB:pss(pid()),pageMB:rp?Math.round(+(/Pss:\s+(\d+)/.exec(adb(`su 0 cat /proc/${rp}/smaps_rollup 2>/dev/null || true`))||[0,0])[1]/1024):0,phoneMB:Math.round(/MemTotal:\s+(\d+)/.exec(adb('cat /proc/meminfo'))[1]/1024),freeMB:Math.round(/MemAvailable:\s+(\d+)/.exec(adb('cat /proc/meminfo'))[1]/1024)};
  const low=adb(`logcat -d -b events,system,main | grep -E "lowmemorykiller|am_low_memory|lmkd" | grep -E "${APP}|sandboxed" | cut -c1-200 | tail -5 || true`);ok(!low&&mem.appMB>0,'(2.15) the system never closed the game for lack of memory',{mem,low});
  // 只看我們自己的程序（2026-12-28：Android 15 上抓到的是系統程式印的，跟 App 無關）
  const mine=new Set([...adb('logcat -d -b events | grep am_proc_start || true').matchAll(/am_proc_start\s*: \[\d+,(\d+),\d+,([^,]+),([^\]]*)/g)].filter(m=>(m[2]+m[3]).includes(APP)).map(m=>m[1]));
  const bad=adb('logcat -d -v threadtime').split('\n').filter(l=>{const q=/^\S+ \S+\s+(\d+)/.exec(l);return l.includes('ANR in '+APP)||l.includes('Process: '+APP)||q&&mine.has(q[1])&&/ [EF] AndroidRuntime|System\.err|Uncaught|FATAL|Fatal signal/.test(l);}).map(l=>l.slice(0,260)).slice(-8);ok(mine.size>=2&&!bad.length,'(2.38) no crash, no "not responding" and no uncaught error in the system log',{ourProcesses:mine.size,bad});
  // 真的沒有回應時，當場印出卡在哪：主執行緒、繪圖執行緒、顯示卡執行緒各停在哪一行（停在 qemu_pipe_read＝在等模擬器，不是遊戲）
  if(bad.some(l=>l.includes('ANR in '+APP)))for(const f of adb("su 0 sh -c 'ls -t /data/anr | head -5' || true").split(/\s+/).filter(Boolean)){const x=adb(`su 0 sh -c 'cat /data/anr/${f}' || true`,60000);if(!x.includes('Cmd line: '+APP))continue;
    for(const w of ['"main" prio','"RenderThread"','"Chrome_InProcGp']){const i=x.indexOf(w);if(i>=0)console.log('   '+x.slice(i,i+6000).split('\n').filter((l,k)=>!k||/native: #0[0-5]|^ +at /.test(l)).slice(0,9).map(l=>l.trim().slice(0,170)).join('\n     '));}break;}
  t=Date.now();const un=adb(`pm uninstall ${APP}`);ok(/Success/.test(un)&&Date.now()-t<5000,'(2.29, 2.32) uninstalls cleanly',{ms:Date.now()-t});
  console.log(fail?fail+' failed':'all passed');process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
