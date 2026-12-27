// 診斷用（不判過不過）：冷開機 → 等 6 秒 → 點「開始」，連做很多次。漏掉的那幾次，印出：點之前的截圖、網頁有沒有收到點擊、按鈕在哪裡、那幾秒網頁有沒有在畫
const {execFileSync}=require('child_process'),APP='com.demjastudio.wobbleisles',N=+process.argv[2]||18,HOLD=+process.argv[3]||0;
const raw=(a,o)=>execFileSync('adb',a,{timeout:60000,maxBuffer:1<<26,...o}),adb=c=>{try{return raw(['shell',c]).toString().trim();}catch(e){return 'adb: '+String(e.message).slice(0,120);}},sleep=t=>new Promise(r=>setTimeout(r,t));
const fs=require('fs');fs.mkdirSync('tap',{recursive:true});
(async()=>{const [W,H]=/(\d+)x(\d+)\s*$/.exec(adb('wm size')).slice(1).map(Number),dpr=+/(\d+)\s*$/.exec(adb('wm density'))[1]/160;
  console.log(`Android ${adb('getprop ro.build.version.release')} ${W}x${H} dpr ${dpr} webview ${(/versionName=\S+/.exec(adb('dumpsys package com.google.android.webview'))||[])[0]}`);
  adb('settings put secure immersive_mode_confirmations confirmed');adb('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural');await sleep(5000);
  const log=from=>adb(`logcat -d -T '${from}' | grep -o "DIAG.*" || true`).split('\n').filter(Boolean),playing=()=>{const pid=adb(`pidof ${APP} || true`).split(' ')[0];return pid?adb('dumpsys audio').split('\n').filter(l=>/AudioPlaybackConfiguration/.test(l)&&l.includes('/'+pid+' ')&&/state:started/.test(l)).length:-1;};
  let miss=0;
  for(let k=0;k<N;k++){adb(`am force-stop ${APP}`);await sleep(700);const from=adb("date +'%m-%d %H:%M:%S.000'");const st=(/TotalTime: (\d+)/.exec(adb(`am start -W -n ${APP}/.MainActivity`))||[])[1];await sleep(6000);
    let L=log(from);const tick=L.filter(l=>l.startsWith('DIAG tick')).pop(),t=tick&&JSON.parse(tick.slice(10));   // 按鈕的位置：網頁自己每秒報一次
    const x=t?Math.round(t.bx*dpr):Math.round(W/2),y=t?Math.round(H-(t.ih-t.by)*dpr):Math.round(H*0.53);   // 網頁貼齊螢幕底部
    fs.writeFileSync(`tap/${k}-before.png`,raw(['exec-out','screencap','-p']));adb(HOLD?`input swipe ${x} ${y} ${x} ${y} ${HOLD}`:`input tap ${x} ${y}`);await sleep(4500);const on=playing();L=log(from);
    const down=L.filter(l=>/DIAG ev/.test(l)),bad=!(on>0);if(bad)miss++;
    console.log(`${bad?'MISS':'ok  '} ${k} start ${st}ms music ${on} tap ${x},${y} got [${down.map(l=>l.slice(8)).join(' | ')}]`);
    if(bad){fs.writeFileSync(`tap/${k}-after.png`,raw(['exec-out','screencap','-p']));console.log('   ticks: '+L.filter(l=>l.startsWith('DIAG tick')).map(l=>l.slice(10)).join(' '));
      if(on<0)console.log('   gone: '+adb(`logcat -d -b events | grep -E 'am_kill|am_crash|am_proc_died' | grep '${APP}' | tail -3 | cut -c1-260 || true`).replace(/\n/g,' ; '));console.log('   window: '+adb('dumpsys window | grep -E "mCurrentFocus|mFocusedApp|isKeyguardShowing" || true').replace(/\s*\n\s*/g,' ; ').slice(0,500));
      adb(`input tap ${x} ${y}`);await sleep(3000);console.log('   second tap: music '+playing()+' got ['+log(from).filter(l=>/DIAG ev/.test(l)).map(l=>l.slice(8)).join(' | ')+']');}
    else fs.unlinkSync(`tap/${k}-before.png`);}
  console.log(`RESULT ${miss} missed out of ${N}`);
})();
