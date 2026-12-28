// 暫時的（查完就刪）：狂點時「沒有回應」是只有剛打開那幾秒，還是玩到一半也會？卡在哪一步？
// 用法：node busy.js <apk> <early|late> <跑幾分鐘>
const {_android}=require('playwright-core'),{execFileSync}=require('child_process'),path=require('path');
const APP=require(path.resolve('native-jelly/capacitor.config.json')).appId,[,,APK,KIND,MIN]=process.argv;
const run=(a,ms)=>{try{return execFileSync('adb',a,{timeout:ms||90000,maxBuffer:1<<27}).toString().trim();}catch(e){return 'ERR '+String(e.stdout||e.message).slice(0,300);}},adb=(c,ms)=>run(['shell',c],ms),sleep=t=>new Promise(r=>setTimeout(r,t));
async function page(f){for(let k=0;;k++){let d;try{[d]=await _android.devices();d.setDefaultTimeout(40000);const p=await (await d.webView({pkg:APP})).page();for(let i=0;i<150&&!await p.evaluate(()=>!!window.JI&&!!window.JFSTORE).catch(()=>false);i++)await sleep(100);return await f(p);}catch(e){if(k>2)throw e;await sleep(2000);}finally{if(d)await d.close().catch(()=>{});}}}
const NAME=['IntendedVsync','HandleInputStart','AnimationStart','PerformTraversalsStart','DrawStart','SyncQueued','SyncStart','IssueDrawCommandsStart','SwapBuffers','FrameCompleted'];
(async()=>{
  const end=Date.now()+MIN*60000,sum=[];adb('settings put secure immersive_mode_confirmations confirmed');
  for(let n=0;Date.now()<end;n++){
    adb(`am force-stop ${APP}`);run(['install','-r',APK]);await sleep(1000);const from=adb("date +'%m-%d %H:%M:%S.000'"),t0=Date.now();adb('logcat -b events -c');adb(`am start -W -n ${APP}/.MainActivity`);
    await page(p=>p.evaluate(async()=>{await JFSTORE.ready;return 1;})).catch(e=>console.log('page '+e.message.slice(0,80)));
    if(KIND==='late'){await sleep(12000);await page(p=>p.evaluate(()=>{document.getElementById('bPlay').click();return 1;}));await sleep(6000);await page(p=>p.evaluate(()=>{JI.enter('fling',0);return 1;}));await sleep(8000);}
    const since=Date.now()-t0,load=adb('cut -d" " -f1-3 /proc/loadavg'),mk=adb(`monkey -p ${APP} --throttle 25 --pct-touch 55 --pct-motion 35 --pct-pinchzoom 10 --pct-syskeys 0 --pct-nav 0 --pct-majornav 0 --pct-appswitch 0 --pct-anyevent 0 --pct-trackball 0 -s ${n?n:7} -v ${KIND==='late'?1500:700} 2>&1 | grep -E "Events injected|ANR in|NOT RESP|crashed at|aborted" | cut -c1-140`,200000).replace(/\s*\n\s*/g,' | ');
    const pid=adb(`pidof ${APP}`),log=adb(`logcat -d -T '${from}' | grep -E "Davey|Skipped [0-9]+ frames" | grep -E " (${pid||0}) " || true`).split('\n').filter(Boolean);
    const fr=log.map(l=>{const d=/duration=(\d+)ms/.exec(l);if(!d)return null;const v=NAME.map(k=>+(new RegExp('\\b'+k+'=(\\d+)').exec(l)||[])[1]/1e6);return {at:l.slice(6,18),ms:+d[1],steps:NAME.slice(1).map((k,i)=>[k,Math.round(v[i+1]-v[i])]).filter(x=>x[1]>150).map(x=>x.join(':')).join(' ')};}).filter(Boolean).sort((a,b)=>b.ms-a.ms),anr=adb('logcat -d -b events | grep am_anr | cut -c1-420 || true');
    sum.push({n,anr:anr.includes(APP),long:fr[0]?fr[0].ms:0});console.log(`#${n} started ${since} ms before the taps, load ${load}, long frames ${JSON.stringify(fr.slice(0,4))}, skipped ${JSON.stringify(log.map(l=>(/Skipped (\d+) frames/.exec(l)||[])[1]).filter(Boolean).slice(0,6))} | ${mk}`);
    if(anr){console.log('   ANR '+anr.replace(/\n/g,'\n       '));}
    if(anr.includes(APP)){const f=adb("su 0 sh -c 'ls -t /data/anr | head -4'").split(/\s+/);for(const x of f){const t=adb(`su 0 sh -c 'cat /data/anr/${x}'`,60000);if(!t.includes('Cmd line: '+APP))continue;
      for(const w of ['"main" prio','"RenderThread"','"Chrome_InProcGp','"CrGpuMain','"Chrome_IOThread'])
        {const i=t.indexOf(w);if(i>=0)console.log('   == '+t.slice(i,t.indexOf('\n\n',i)).split('\n').slice(0,34).map(l=>l.slice(0,170)).join('\n      '));}
      break;}console.log('   cpu: '+adb('logcat -d -s ActivityManager:E | grep -A16 "ANR in '+APP+'" | cut -c1-150 | tail -17'));}
  }
  console.log('SUMMARY '+KIND+' '+JSON.stringify({rounds:sum.length,anr:sum.filter(x=>x.anr).length,longest:sum.map(x=>x.long)}));
})();
