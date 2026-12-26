// 驗「能上傳到 Play 的 AAB」：內容對不對，還有照 Play 的做法拆成安裝檔之後，在真的 Android 上能不能玩。
// 簽名用當場產生、跑完就刪的測試金鑰（跟正式金鑰無關）。正式版不能接除錯工具，所以全部從外面看：畫面上的字（uiautomator）、真的點、真的聲音、系統紀錄。
// 用法：node tools/test_release.js <沒簽名的 aab> <bundletool.jar> [輸出資料夾]（只能用在測試機）
const fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),{execFileSync}=require('child_process');
const APP=require('../capacitor.config.json').appId,AAB=path.resolve(process.argv[2]),BT=path.resolve(process.argv[3]),OUT=path.resolve(process.argv[4]||'out');fs.mkdirSync(OUT,{recursive:true});
const html=fs.readFileSync(path.join(__dirname,'../../jelly/index.html')),BUILD=/const BUILD='([^']+)'/.exec(html.toString())[1],sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const run=(c,a)=>execFileSync(c,a,{maxBuffer:1<<28,timeout:300000}),adb=(...a)=>run('adb',a).toString().trim(),sh=c=>adb('shell',c),sleep=t=>new Promise(r=>setTimeout(r,t));
let fail=0;const ok=(c,n,i)=>{console.log(c?'PASS':'FAIL',n,JSON.stringify(i));if(!c)fail++;};
(async()=>{
  const files=run('unzip',['-Z1',AAB]).toString().split('\n'),man=run('java',['-jar',BT,'dump','manifest','--bundle='+AAB]).toString();
  const at=k=>(new RegExp('android:'+k+'="([^"]*)"').exec(man)||[])[1],perms=[...man.matchAll(/<uses-permission[^>]*android:name="([^"]*)"/g)].map(m=>m[1]);
  ok(sha(run('unzip',['-p',AAB,'base/assets/public/index.html']))===sha(html),'the game inside the AAB is byte for byte jelly/index.html',BUILD);
  ok(at('versionName')===BUILD&&at('targetSdkVersion')==='36'&&/package="([^"]*)"/.exec(man)[1]===APP&&at('debuggable')!=='true','AAB: version, package and target API are right; it is a release build, not a debug one',{v:at('versionName'),code:at('versionCode'),target:at('targetSdkVersion'),min:at('minSdkVersion'),debuggable:at('debuggable')||null});
  ok(!perms.some(x=>x.startsWith('android.permission.')),'AAB: asks for no Android permission',perms);
  ok(/InitializationProvider/.test(man)&&!/EmojiCompatInitializer/.test(man),'AAB: does not ask Google Play services for an emoji font (the app would be killed when they restart)',(man.match(/[\w.]+Initializer/g)||[]));
  ok(!files.some(f=>/\.so$/.test(f)),'AAB: no native libraries (nothing to do for 16 KB pages)',files.filter(f=>/\.so$/.test(f)));
  ok(!files.some(f=>/^META-INF\/.*\.(RSA|DSA|EC)$/.test(f)),'AAB: not signed yet — only the owner signs it',null);
  const T=fs.mkdtempSync(path.join(os.tmpdir(),'wi-')),K=path.join(T,'throwaway.jks'),pw=crypto.randomBytes(12).toString('hex');
  run('keytool',['-genkeypair','-keystore',K,'-storepass',pw,'-keypass',pw,'-alias','t','-keyalg','RSA','-keysize','2048','-validity','2','-dname','CN=throwaway test key']);
  run('java',['-jar',BT,'build-apks','--bundle='+AAB,'--output='+T+'/a.apks','--mode=universal','--ks='+K,'--ks-pass=pass:'+pw,'--ks-key-alias=t','--key-pass=pass:'+pw]);run('unzip',['-o','-q',T+'/a.apks','universal.apk','-d',T]);
  sh('settings put secure immersive_mode_confirmations confirmed');sh(`pm uninstall ${APP} || true`);adb('install',T+'/universal.apk');fs.rmSync(T,{recursive:true,force:true});adb('logcat','-c');
  // 畫面上的字和位置：WebView 會把網頁內容告訴無障礙服務（TalkBack 用的同一份）
  // 畫面一直在動的時候 uiautomator 偶爾讀不到：回空的、下一輪再讀（先刪舊檔，免得讀到上一次的畫面），理由留著，最後找不到時印出來
  let why='';const ui=()=>{const m=sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml 2>&1 || true'),x=sh('cat /sdcard/u.xml 2>/dev/null || true');if(!x)why=m.slice(0,200);return [...x.matchAll(/<node[^>]*>/g)].map(m=>{const g=k=>(new RegExp(' '+k+'="([^"]*)"').exec(m[0])||[])[1]||'',b=/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(g('bounds'));return {t:(g('text')||g('content-desc')),c:g('class'),b:b?b.slice(1).map(Number):[0,0,0,0]};}).filter(n=>n.t);};
  // 別的 App（多半是模擬器的手機桌面）「沒有回應」的訊息會蓋住畫面 → 按「Wait」關掉、印出來；我們自己的不關
  const see=async(re,ms)=>{const t=Date.now();for(;;){const L=ui(),q=L.find(n=>/isn.{1,6}t responding/.test(n.t)&&!n.t.includes('Wobble Isles')),w=q&&L.find(n=>n.t==='Wait');if(w){console.log('   (closed a message from another app: '+q.t+')');tap(w);await sleep(1500);continue;}
    const n=L.find(n=>re.test(n.t)&&n.b[2]>n.b[0]);if(n)return n;if(Date.now()-t>(ms||30000))return null;await sleep(700);}};
  const tap=n=>sh(`input tap ${(n.b[0]+n.b[2])>>1} ${(n.b[1]+n.b[3])>>1}`),shot=n=>fs.writeFileSync(path.join(OUT,n+'.png'),execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:1<<27}));
  const pid=()=>sh(`pidof ${APP} || true`).split(' ')[0],playing=()=>{const p=pid();return p?sh('dumpsys audio').split('\n').filter(l=>/AudioPlaybackConfiguration/.test(l)&&l.includes('/'+p+' ')&&/state:started/.test(l)).length:0;};
  // 紅了就把「當時畫面上有什麼、誰在最前面、系統多忙、為什麼沒有回應、主執行緒卡在哪」印出來（截圖由 workflow 印）
  const say=(w)=>{const L=(c,n)=>{try{return sh(c+' || true').split('\n').map(x=>x.trim().replace(/\s+/g,' ').slice(0,230)).filter(Boolean).slice(0,n);}catch(e){return ['adb: '+String(e.message).slice(0,120)];}};
    console.log('   '+w+': '+JSON.stringify({seen:ui().map(n=>n.t).filter(Boolean).slice(0,14),why,focus:L('dumpsys window | grep -E "mCurrentFocus|mFocusedApp"',3),busy:L('top -b -n 2 -d 1 -m 8 -o %CPU,NAME | tail -8',8),load:L('cat /proc/loadavg',1)}));
    console.log('   reason: '+JSON.stringify(L(`logcat -d | grep -A16 "ANR in ${APP}" | cut -c32-260`,34)));
    console.log('   system: '+JSON.stringify(L(`logcat -d | grep -E "Davey|Skipped [0-9]+ frames|am_anr|am_kill|Force stopping|not responding|is not responding|Input dispatching" | grep -iE "${APP}|Davey|Skipped|dispatching" | tail -14 | cut -c1-230`,14)));
    console.log('   main thread: '+JSON.stringify(L(`dumpsys dropbox --print data_app_anr | grep -A30 '"main" prio'`,34)));};
  const front=()=>sh('dumpsys activity activities | grep -E "ResumedActivity" || true').includes(APP+'/');
  // 模擬器剛開機時整台都很忙（2026-12-25 負載 36，手機桌面自己也卡 2.7 秒），App 的第一格會超過系統的 5 秒界線 → 等它忙完再開始，最多 4 分鐘
  const t0=Date.now(),load=()=>parseFloat(sh('cat /proc/loadavg'))||0,l0=load();while(load()>4&&Date.now()-t0<240000)await sleep(5000);console.log(`   (load ${l0} -> ${load()}, waited ${Math.round((Date.now()-t0)/1000)} s)`);
  sh(`am start -W -n ${APP}/.MainActivity`);const play=await see(/^Play$/,60000);await sleep(1000);shot('r1-title');ok(!!play,'release app opens: the title screen has a Play button',play||ui().slice(0,8));if(!play)throw new Error('no Play button; uiautomator said: '+why);
  tap(play);const go=await see(/^Play room 1$/);await sleep(1500);const snd=playing();shot('r2-map');ok(!!go&&snd>0,'a real tap on Play opens the map, music is playing',{go:go&&go.t,snd});if(!go)throw new Error('no map');
  tap(go);const room=await see(/^Room 1\/6$/);await sleep(2500);shot('r3-room');ok(!!room,'a real tap opens room 1',room);
  sh('input keyevent 4');const back=await see(/Continue room 1|Play room 1/);ok(!!back&&front(),'the back button goes to the map',back);
  // 設定 → 隱私：Play 規定在 App 裡也看得到
  const gear=await see(/^Settings$/);if(gear)tap(gear);const pv=await see(/^Privacy Policy$/);if(pv)tap(pv);const txt=await see(/collects nothing/);await sleep(500);shot('r4-privacy');ok(!!gear&&!!pv&&!!txt,'settings → Privacy: the policy can be read inside the app',{gear:!!gear,pv:!!pv,txt:txt&&txt.t});if(!txt)say('no policy on screen');
  const dbg=sh('cat /proc/net/unix | grep -o "webview_devtools_remote_[0-9]*" | sort -u || true'),ra=(()=>{try{return sh(`run-as ${APP} ls 2>&1 || true`);}catch(e){return String(e.message);}})();const me=pid(),sys=sh('getprop ro.build.type');ok(sys==='user'&&!!me&&!dbg.split(/\s+/).includes('webview_devtools_remote_'+me)&&/not debuggable/.test(ra),'on a normal (user build) Android, the release app cannot be opened by debugging tools',{sys,me,dbg,ra:ra.slice(0,80)});
  sh(`am force-stop ${APP}`);sh(`am start -W -n ${APP}/.MainActivity`);const again=await see(/^Play$/,60000);const crash=sh(`logcat -d | grep -E "ANR in ${APP}|Process: ${APP}" | tail -4 || true`);ok(!!again&&!crash,'closed and opened again; no crash in the system log',{again:!!again,crash});if(!again||crash){shot('r5-again');say('after opening again');}
  console.log(fail?fail+' failed':'all passed');process.exit(fail?1:0);
})().catch(e=>{console.error(e);try{fs.writeFileSync(path.join(OUT,'last.png'),execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:1<<27}));}catch(x){}process.exit(2);});
