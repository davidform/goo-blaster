// 在真的 Android（模擬器或手機）上驗安裝檔：真的外掛、真的存檔、真的返回鍵。只看遊戲自己的狀態，不改紀錄以外的東西。
// ⚠ 會把這個 App 的 localStorage 刪掉（模擬系統清快取），也會通關第 1 間 → 只能用在測試機、測試安裝檔（debug）。
// 用法：node tools/test_device.js <apk> [輸出資料夾]（手機已經用 adb 連上、只有一台）
const {_android}=require('playwright-core');const fs=require('fs'),path=require('path'),crypto=require('crypto'),{execFileSync}=require('child_process');
const cfg=require('../capacitor.config.json'),APP=cfg.appId,APK=path.resolve(process.argv[2]),OUT=path.resolve(process.argv[3]||'out');fs.mkdirSync(OUT,{recursive:true});
const html=fs.readFileSync(path.join(__dirname,'../../jelly/index.html')),BUILD=/const BUILD='([^']+)'/.exec(html.toString())[1],sha=b=>crypto.createHash('sha256').update(b).digest('hex');
let fail=0,lastTap=null;const ok=(c,n,i)=>{console.log(c?'PASS':'FAIL',n,i===undefined?'':typeof i==='string'?i:JSON.stringify(i));if(!c)fail++;return c;};
const sleep=t=>new Promise(r=>setTimeout(r,t));
(async()=>{
  ok(sha(execFileSync('unzip',['-p',APK,'assets/public/index.html'],{maxBuffer:1<<26}))===sha(html),'1 the game inside the APK is byte for byte jelly/index.html',BUILD);
  let [dev]=await _android.devices();if(!dev)throw new Error('no device');dev.setDefaultTimeout(90000);
  const lim=(q,ms,what)=>{let t;return Promise.race([q,new Promise((_,no)=>{t=setTimeout(()=>no(new Error('stuck for '+ms/1000+' s: '+what)),ms);})]).finally(()=>clearTimeout(t));};   // 卡住就說卡在哪一步，不要無聲等到整支逾時
  const sh=async c=>(await lim(dev.shell(c),60000,'adb shell '+c.slice(0,120))).toString().trim(),errs=[],ext=[];
  // 像真的手指按一下（ms＝按多久）。2026-12-28：Android 11 的 `adb input` 送出的不是「手指」（pointerType 是空白），量到的不是玩家的情況 → 模擬器上改走虛擬觸控螢幕（跟真的手指同一條路）；真手機沒有這條路，用 adb input
  const one=(a,t)=>execFileSync('adb',a,{timeout:t||30000}).toString().trim(),emu=/^emulator-/.test(one(['get-serialno']));let scr=null;
  const touch=(x,y,down)=>{if(!scr){const z=one(['shell','wm size']),P=/Physical size: (\d+)x(\d+)/.exec(z).slice(1).map(Number),O=(/Override size: (\d+)x(\d+)/.exec(z)||[0,...P]).slice(1).map(Number),k=Math.min(P[0]/O[0],P[1]/O[1]);scr={k,x:(P[0]-O[0]*k)/2,y:(P[1]-O[1]*k)/2};}   // 改過螢幕大小時，畫面是縮放後放在正中間
    const q=one(['emu','event','mouse',String(Math.round(scr.x+x*scr.k)),String(Math.round(scr.y+y*scr.k)),'0',down?'1':'0']);if(!/OK/.test(q))throw new Error('emulator touch: '+q);};
  const press=async(x,y,ms)=>{x=Math.round(x);y=Math.round(y);if(!emu)return one(['shell',ms>300?`input swipe ${x} ${y} ${x} ${y} ${ms}`:`input tap ${x} ${y}`],60000);touch(x,y,1);await sleep(ms||60);touch(x,y,0);};
  const slide=async(x,y,x2,ms)=>{if(!emu)return one(['shell',`input swipe ${x} ${y} ${x2} ${y} ${ms}`],60000);const n=8;for(let k=0;k<=n;k++){touch(x+(x2-x)*k/n,y,1);await sleep(ms/n);}touch(x2,y,0);};
  const shot=async n=>{fs.writeFileSync(path.join(OUT,n+'.png'),await dev.screenshot());};
  const top=async()=>/(?:topResumedActivity|mResumedActivity|ResumedActivity).*/.exec(await sh('dumpsys activity activities | grep -E "ResumedActivity" | head -3'))||[''];
  const front=async()=>(await sh('dumpsys activity activities | grep -E "ResumedActivity"')).includes(APP+'/');
  const wait=async(p,f,a,ms)=>{const t=Date.now();for(;;){const v=await lim(p.evaluate(f,a),30000,'evaluate '+String(f).slice(0,80)).catch(e=>{if(/^stuck/.test(e.message))throw e;return null;});if(v)return v;if(Date.now()-t>(ms||20000))return null;await sleep(100);}};
  // 找 App 的 WebView。Playwright 偶爾等不到（2026-12-22 重開 App 那一步卡住兩次）→ 用另一條 adb 直接問：App 在前景、除錯插座也開著＝工具沒接上，重新連線再找（最多三次，每次都印出來；2026-12-23 有一次連兩次都接不上，App 是好的）；App 沒起來＝真的失敗
  const view=async()=>{try{return await lim(dev.webView({pkg:APP}),30000,'dev.webView');}catch(e){
    const q=c=>{try{return execFileSync('adb',['shell',c],{timeout:20000}).toString().trim();}catch(x){return 'adb: '+String(x.message).slice(0,80);}},pid=q(`pidof ${APP} || true`).split(' ')[0];
    const d={pid,top:q('dumpsys activity activities | grep -E "ResumedActivity" | head -2'),sock:q('cat /proc/net/unix | grep -o "webview_devtools_remote_[0-9]*" | sort -u').split(/\s+/),crash:q(`logcat -d -t 3000 | grep -E "FATAL|ANR in|has died|Force finishing|chromium.*(ERROR|FATAL)" | tail -8`)};
    console.log('   (no web view from Playwright) '+JSON.stringify(d));
    if(!pid||!d.top.includes(APP+'/')||!d.sock.includes('webview_devtools_remote_'+pid))throw new Error('the app did not come up: '+e.message);
    for(let k=1;;k++){await dev.close().catch(()=>{});[dev]=await _android.devices();dev.setDefaultTimeout(90000);try{const v=await lim(dev.webView({pkg:APP}),30000,'dev.webView, connection '+(k+1));console.log('   (connected again, try '+k+')');return v;}catch(x){console.log('   '+x.message);if(k>=3)throw x;}}}};
  const start=async()=>{await sh(`am start -W -n ${APP}/.MainActivity`);const v=await view(),p=await lim(v.page(),60000,'webview.page');
    if(!p._j){p._j=1;p.on('pageerror',e=>errs.push(String(e)));/* WebView 自己會去要 /favicon.ico（404），跟遊戲無關 */p.on('console',m=>{if(m.type()==='error'&&!/\/favicon\.ico$/.test((m.location()||{}).url||''))errs.push(m.text()+' '+(m.location()||{}).url);});p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).hostname!=='localhost')ext.push(r.url());});}
    await wait(p,()=>!!window.JI&&!!window.JFSTORE);return p;};
  const state=p=>lim(p.evaluate(async()=>({native:JFSTORE.native,ready:await JFSTORE.ready,flow:JI.flow,stars:JI.stars('fling'),lang:document.documentElement.lang,at:JI.at,w:innerWidth,h:innerHeight,ms:JFSTORE.debug.ms,why:JFSTORE.debug.why})),40000,'state (JFSTORE.ready)');
  // 像手指點一下（press）：DOM 座標 → 螢幕像素
  const tap=async(p,sel)=>{const r=await p.evaluate(s=>{const b=document.querySelector(s).getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2,d:devicePixelRatio};},sel);
    await p.evaluate(()=>{window.__tap=[];if(!window.__tapOn){window.__tapOn=1;for(const t of ['pointerdown','pointercancel','click'])addEventListener(t,e=>__tap.push([t,Math.round(e.clientX),Math.round(e.clientY),e.target.id||e.target.tagName]),true);}});
    const o=await inset(),x=Math.round(r.x*r.d+o.x),y=Math.round(r.y*r.d+o.y);await press(x,y);await sleep(1500);lastTap={x,y,d:r.d,inset:o,focus:(await sh('dumpsys window | grep mCurrentFocus')).slice(0,160),got:await p.evaluate(()=>window.__tap),errs};};
  // WebView 在螢幕上的左上角（避開瀏海時不是 0,0）
  // 別的 App（多半是模擬器的手機桌面）「沒有回應」的訊息會蓋在畫面中間、把點擊吃掉（2026-12-23 截圖抓到）→ 按「Wait」關掉、印出來。我們自己的不關：第 10 項會紅
  const inset=async()=>{let x='';for(let i=0;i<5;i++){x=await sh(`rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml 2>/dev/null`);const q=/text="([^"]*isn.{1,6}t responding)"/.exec(x),w=/text="Wait"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(x);
      if(!q||!w||q[1].includes(cfg.appName))break;console.log('   (closed a message from another app: '+q[1]+')');await sh(`input tap ${(+w[1]+ +w[3])>>1} ${(+w[2]+ +w[4])>>1}`);await sleep(1500);}const m=/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]/.exec(x);if(m)return {x:+m[1],y:+m[2]};
    // 2026-12-25：Android 14 的 uiautomator 常常看不到 WebView，以前就當成 0,0 → 每一下都點高了 135 像素。改用「螢幕高度 − 網頁高度」（遊戲一定貼齊螢幕底部；上面這一支量得到的時候，兩個數字差 1 像素以內）
    const sz=/(\d+)x(\d+)\s*$/.exec(await sh('wm size')),h=await p.evaluate(()=>innerHeight*devicePixelRatio);return {x:0,y:Math.max(0,Math.round(+sz[2]-h)),from:'screen size'};};
  await sh('settings put secure immersive_mode_confirmations confirmed');   // 系統第一次進全螢幕會蓋一張「怎麼離開全螢幕」的說明（每支手機一次），會把第一下點擊吃掉
  await sh('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural');await sleep(6000);   // 手勢導覽要在開 App 之前切：Android 12 中途切換會把整個畫面重建
  await sh(`pm uninstall ${APP}`);await sleep(1500);await sh('logcat -c');   // 先移除再清紀錄：重跑時 App 還開著，移除會把它關掉，那不是系統亂關（第 10 項）
  execFileSync('adb',['install','-r',APK],{stdio:'inherit'});await sleep(4000);   // 移除重裝後馬上打開，系統還在收拾上一個、會把新的一起關掉（am_kill「remove task」，2026-12-28 Android 14 那台）
  const pk=await sh(`dumpsys package ${APP}`);
  ok(pk.includes('versionName='+BUILD)&&/targetSdk=36/.test(pk),'2 installed: version name is the game version, target API 36',{v:/versionName=\S+/.exec(pk),c:/versionCode=\S+ .*targetSdk=\d+/.exec(pk)});
  const perm=[...new Set((/requested permissions:([\s\S]*?)(?:install permissions|User 0)/.exec(pk)||['',''])[1].match(/[\w.]+\.[A-Z_]+/g)||[])];
  ok(!perm.some(x=>x.startsWith('android.permission.')),'2 the app asks for no Android permission at all, not even the network',perm);
  const wvs=await sh('dumpsys webviewupdate 2>/dev/null | grep -i "current webview package"'),wv=+(/[( ,](\d{2,3})\.\d+\.\d+\.\d+/.exec(wvs)||/versionName=(\d+)/.exec(await sh('dumpsys package com.google.android.webview | grep versionName | head -1'))||[0,0])[1];console.log('   '+wvs);   // Android 8～9 的 WebView 可能由 Chrome 提供 → 問系統現在用哪一個
  console.log('Android',await sh('getprop ro.build.version.release'),'WebView',wv);
  if(wv&&wv<87){   // 核心太舊：要看到「請更新」，不是壞掉的畫面
    await sh(`am start -W -n ${APP}/.MainActivity`);let t=null,game=false,via='page';
    const sdk=+await sh('getprop ro.build.version.sdk'),name=sdk<29?'Google Chrome':'Android System WebView',NM=new RegExp(name);   // Android 9 以前的核心是 Chrome 提供的：要叫人更新 Chrome
    try{if(wv<70)throw new Error('too old for the tool');const q=await (await lim(dev.webView({pkg:APP}),30000,'dev.webView')).page();t=await wait(q,()=>document.getElementById('t')&&document.getElementById('t').textContent);game=await q.evaluate(()=>!!window.JI);}
    catch(e){via='screen text';for(let k=0;k<20&&!NM.test(t||'');k++){await sleep(1500);t=await sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml 2>/dev/null');}   // Android 8 的核心（58～69）連測試工具都接不上 → 直接讀螢幕上的字
      game=/60 (rooms|間)|>Play</.test(t);t=(new RegExp('[^"]*'+name+'[^"]*').exec(t)||[t.slice(0,300)])[0];}
    await sleep(1000);await shot('1-too-old');console.log('   read from: '+via);
    ok(!!t&&NM.test(t)&&!game,'3 WebView older than 87: the app asks to update the right thing (Chrome up to Android 9, Android System WebView after that) instead of showing a broken game',{wv,sdk,t});
    await sh('input keyevent 4');await sleep(3000);const still=(await sh('dumpsys activity activities | grep -E "ResumedActivity"')).includes(APP+'/');ok(!still,'3 the "please update" page: the back button leaves the app');
    await dev.close();console.log(fail?fail+' failed':'all passed');process.exit(fail?1:0);}
  // 系統把「目前視窗」給誰、有幾個螢幕（2026-12-25：Android 14 模擬器有一次焦點一直在手機桌面，返回鍵全送到桌面去；App 的畫面是好的）→ 每次都印出來，紅的時候才知道是誰的問題
  const focus=async()=>(await sh('dumpsys window displays | grep -E "Display: mDisplayId|mCurrentFocus|mFocusedApp|mTopFocusedDisplay"; dumpsys window | grep -E "mTopFocusedDisplayId|mCurrentFocus=.*(ANR|Not Responding)"; dumpsys input | grep -E "FocusedDisplayId|FocusedApplications|FocusedWindows" -A2')).split('\n').map(x=>x.trim()).filter(Boolean);
  // 返回鍵沒反應時：畫面上有哪些視窗、誰收得到按鍵、紀錄裡寫什麼；再拿系統的「設定」當對照（連它都退不出去＝這台模擬器的按鍵壞了，不是我們的 App）
  let whyN=0;const why=async tag=>{if(whyN++>=2)return;const L=async(c,n)=>(await sh(c+' || true')).split('\n').map(x=>x.trim()).filter(Boolean).slice(0,n||12);
    console.log('   why '+tag+': '+JSON.stringify({top:await L('dumpsys activity activities | grep -E "ResumedActivity"'),visible:await L('dumpsys window visible | grep -E "Window #"',14),focus:await L('dumpsys window displays | grep -E "mCurrentFocus|mFocusedApp"'),
      input:await L('dumpsys input | grep -E -A3 "FocusedWindows|FocusRequests|PendingEvent|InboundQueue|RecentQueue"',40),ui:await L('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml 2>&1 | tail -1; grep -oE "package=\"[^\"]*\"" /sdcard/u.xml | sort | uniq -c'),
      log:await L('logcat -d | grep -iE "InputDispatcher|backButton|Capacitor|moveTaskToBack|OnBackInvoked|BackNavigation|CoreBackPreview|chromium|not responding" | tail -30',30)}));
    await sh('am start -W -a android.settings.SETTINGS');await sleep(3000);const a=await L('dumpsys activity activities | grep -E "ResumedActivity"',2);await sh('input keyevent 4');await sleep(3000);const z=await L('dumpsys activity activities | grep -E "ResumedActivity"',2);
    console.log('   why '+tag+', control (system Settings, one back press): '+JSON.stringify({before:a,after:z,left:!z.join().includes('settings')}));await sh(`am start -W -n ${APP}/.MainActivity`);await sleep(2500);};
  let p=await start();const s0=await state(p);await sleep(1500);await shot('1-title');console.log('   focus: '+JSON.stringify(await focus()));
  ok(s0.native&&s0.ready==='push'&&s0.stars===0&&s0.lang==='en','3 first start: the real Preferences plugin is found and answered',s0);
  await tap(p,'#bPlay');const m0=await wait(p,()=>JI.flow==='map',null,8000);await sleep(1500);await shot('2-map');
  const au=await p.evaluate(()=>JI.audio().fling);ok(!!m0&&au.state==='running','4 a real finger tap on Start opens the map and the audio engine runs',m0?{m0,au}:{m0,au,lastTap});
  if(!m0){await p.evaluate(()=>document.getElementById('bPlay').click());await wait(p,()=>JI.flow==='map');console.log('   (went on with a scripted click)');}
  await tap(p,'#cGo');const in1=await wait(p,()=>JI.flow==='isle'&&JF.state.mode==='stuck');await sleep(2500);await shot('3-room');
  for(const [a,w] of [[272,0.9],[280,0.72]]){await wait(p,()=>JF.state.mode==='stuck');await p.evaluate(([a,w])=>JF.shoot(a,w),[a,w]);await wait(p,()=>JF.state.mode!=='fly');}
  const won=await wait(p,()=>JF.flow==='won'&&!document.getElementById('sheet').classList.contains('hide'));await sleep(1200);await shot('4-won');
  const xml=await sh(`run-as ${APP} cat shared_prefs/CapacitorStorage.xml`);
  ok(!!in1&&!!won&&xml.includes('jfgame')&&/best(\\*&quot;|\\*"):3/.test(xml),'5 room 1 finished: the stars are in the app\'s own Preferences file',{len:xml.length});
  await sh('input keyevent 4');const b1=await wait(p,()=>JI.flow==='map');ok(!!b1&&await front(),'6 the real back button: finished room -> map, the app stays open')||await why('finished room');
  await sleep(1000);await p.evaluate(()=>JI.enter('fling',1));await wait(p,()=>JI.flow==='isle');await sh('input keyevent 4');ok(!!await wait(p,()=>JI.flow==='map')&&await front(),'6 the real back button: playing -> map, the app stays open')||await why('playing');
  // 邊緣滑手勢（Android 的「返回」手勢）：孩子在邊緣拉彈弓，第一下只會叫出導覽列、不會離開房間；馬上再滑一次才是返回
  //   導覽列只露出約 2 秒。真人是「看到它出來，再滑一次」→ 測試也一樣：滑第一下、等到導覽列真的在畫面上、馬上滑第二下。
  //   導覽列在畫面上、滑了卻沒回地圖＝真的壞了，不重試；滑第一下沒叫出導覽列才再來一組（最多 3 組）
  //   （2026-12-22 固定等 0.6 秒會誤報；2026-12-28 固定隔 0.4 秒滑兩下，也在 Android 13 紅過一次，而且看不出是誰的錯）
  const [W,Hh]=[...(await sh('wm size')).matchAll(/(\d+)x(\d+)/g)].pop().slice(1).map(Number),swipe=()=>slide(2,Hh>>1,W>>1,160),flow=()=>p.evaluate(()=>JI.flow);
  const bar=async()=>{const m=/Window #\d+ Window\{[^\n]*NavigationBar[\s\S]*?(?=\n  Window #|$)/.exec(await sh('dumpsys window windows')),v=m&&/isVisible=(\w+)/.exec(m[0]);return v?v[1]==='true':null;};   // null＝這一版系統問不到
  const hid=[];   // 每次開始前，導覽列又過了多久才收好（毫秒）
  const room=async()=>{await p.evaluate(()=>JI.enter('fling',1));await wait(p,()=>JI.flow==='isle'&&JF.state.mode==='stuck');await sleep(1500);
    const t=Date.now();let b=await bar();const was=b===true;while(b===true&&Date.now()-t<8000)b=await bar();if(was)await sleep(1500);hid.push(b===true?'still there':Date.now()-t);};   // 上一組叫出來的導覽列要先收好：它還在的時候，一下就算返回（Android 的規則），第二下就離開 App 了。剛收好的那一瞬間也還算（2026-12-28 平板上量到）→ 多等 1.5 秒
  await room();const hidden=await bar();await swipe();await sleep(4500);const alone=await flow(),pairs=[];   // 只滑一下、等很久：還在房間（不是「還沒來得及離開」）
  for(let k=0;k<3;k++){const r={first:[],bar:[],tries:0,ms:null};let broken=false;
    while(r.tries<3&&r.ms===null&&!broken){r.tries++;await room();const t0=Date.now();await swipe();let b=await bar();while(b===false&&Date.now()-t0<2500)b=await bar();if(b===null)await sleep(400);r.bar.push(b,Date.now()-t0);
      r.first.push(await flow());const t=Date.now();await swipe();if(await wait(p,()=>JI.flow==='map',null,3000))r.ms=Date.now()-t;else broken=b===true;await sleep(4000);}
    pairs.push(r);}
  const nav=await sh('settings get secure navigation_mode'),inFront=await front();
  ok(nav==='2'&&alone==='isle'&&pairs.every(r=>r.first.every(x=>x==='isle')&&r.ms!==null)&&inFront,'6 gesture navigation: one swipe from the edge never leaves the room; with the bar showing, the second swipe always goes back to the map (3 times), and the app is still open',{nav,hidden,alone,inFront,barGoneMs:hid,pairs,...(hidden===null?{windows:(await sh('dumpsys window windows | grep -oE "Window #[0-9]+ Window[^}]*"')).split('\n').map(l=>l.replace(/^.* u0 /,'')).join()}:{})});
  await p.evaluate(()=>JI.flow==='isle'&&JI.toMap());
  await sleep(1000);await sh('input keyevent 4');await sleep(1500);const gone=!(await front()),susp=await p.evaluate(()=>({hidden:document.hidden,audio:JI.audio().fling.state})).catch(e=>String(e));await shot('5-home');
  ok(gone,'7 the real back button on the map leaves the app',{susp,top:(await top())[0]});
  p=await start();const s1=await state(p);ok(s1.flow==='map'&&s1.stars===3,'7 opened again from the background: still on the map',s1);
  // 系統把 WebView 的儲存區清掉：只刪 localStorage，Preferences 不碰
  await sh(`am force-stop ${APP}`);await sleep(500);const ls=await sh(`run-as ${APP} find . -type d -name "Local Storage"`);await sh(`run-as ${APP} sh -c 'find . -type d -name "Local Storage" -exec rm -rf {} +'`);const ls2=await sh(`run-as ${APP} find . -type d -name "Local Storage"`);
  p=await start();const s2=await state(p);await sleep(1000);await shot('6-after-wipe');
  ok(!!ls&&!ls2&&s2.ready==='native'&&s2.stars===3,'8 localStorage deleted by hand, app opened again: the stars come back from Preferences',{ls,ls2,s2});
  // 同一件事再做兩次：看 Preferences 多久才回答（2026-12-22 有一次超過 4 秒，那一版顯示 0 顆星 → 0.18.2；「讀得很慢」的邏輯在 test_islands 43f）
  const again=[];for(let k=0;k<2;k++){await sh(`am force-stop ${APP}`);await sleep(500);await sh(`run-as ${APP} sh -c 'find . -type d -name "Local Storage" -exec rm -rf {} +'`);p=await start();again.push(await state(p));}
  ok(again.every(s=>s.ready==='native'&&s.stars===3),'8b the same twice more: the stars are there',again.map(s=>({ready:s.ready,stars:s.stars,ms:s.ms,why:s.why})));
  // 剛打開就被關掉：WebView 的 localStorage 約 5 秒才寫進硬碟，可能還是空的 → 用哪一份都可以，星星一定要在。等 8 秒再關：兩份要一樣新
  await sh(`am force-stop ${APP}`);p=await start();const s9=await state(p);ok(['same','native'].includes(s9.ready)&&s9.stars===3,'9a killed right after opening, opened again: the stars are there whichever copy is used',s9);
  await sleep(8000);await sh(`am force-stop ${APP}`);p=await start();const s3=await state(p);ok(s3.ready==='same'&&s3.stars===3,'9 plain cold restart: both copies agree',s3);
  // 背景要安靜。⚠ 不能用上面那條連線量：Playwright 連著的時候頁面永遠當作在前景（focus emulation），document.hidden 不會變、音樂也不會停。
  //   所以拔掉所有連線，用 adb 點、直接問 Android 這個 App 有沒有在出聲（dumpsys audio 裡 state:started 的播放器）
  const go=await p.evaluate(()=>{const b=document.getElementById('bPlay').getBoundingClientRect();return {x:(b.left+b.width/2)*devicePixelRatio,y:(b.top+b.height/2)*devicePixelRatio};}),o9=await inset(),info={android:await sh('getprop ro.build.version.release'),sdk:await sh('getprop ro.build.version.sdk'),webview:(/versionName=\S+/.exec(await sh('dumpsys package com.google.android.webview'))||[])[0]};
  console.log('   tap offset: '+JSON.stringify(o9));await sh(`am force-stop ${APP}`);await dev.close();const adb=c=>execFileSync('adb',['shell',c]).toString().trim();
  const playing=()=>{const pid=adb(`pidof ${APP} || true`).split(' ')[0];return {pid,on:pid?adb('dumpsys audio').split('\n').filter(l=>/AudioPlaybackConfiguration/.test(l)&&l.includes('/'+pid+' ')&&/state:started/.test(l)).length:0};};
  const until=async(f,ms)=>{const t=Date.now();for(;;){const v=playing();if(f(v)||Date.now()-t>ms)return {...v,ms:Date.now()-t};await sleep(500);}};
  adb(`am start -W -n ${APP}/.MainActivity`);await sleep(6000);const a0=playing();await press(go.x+o9.x,go.y+o9.y);
  const a1=await until(v=>v.on>0,10000);await sleep(2000);adb('input keyevent 4');const a2=await until(v=>v.on===0,15000);await sleep(3000);const a3=playing();fs.writeFileSync(path.join(OUT,'5-home.png'),execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:1<<26}));
  adb(`am start -W -n ${APP}/.MainActivity`);const a4=await until(v=>v.on>0,10000);await sleep(1000);adb('input keyevent 3');const a5=await until(v=>v.on===0,15000);
  // App 的程序悄悄不見（2026-12-25 Android 14 有一次）：印出系統說是誰、為什麼把它關掉的
  if(new Set([a0,a1,a2,a3,a4,a5].map(v=>v.pid)).size>1)console.log('   the app process changed: '+JSON.stringify(adb(`logcat -d | grep -E "ActivityManager|chromium|Zygote|lowmemorykiller|DEBUG" | grep -iE "${APP}|webview|Render process" | tail -20 || true`).split('\n')));
  ok(a0.on===0&&a1.on>0&&a2.on===0&&a3.on===0&&a3.pid===a1.pid,'9b no tool attached: music plays on the map and stops after leaving with the back button',{a0,a1,a2,a3});
  ok(a4.on>0&&a4.pid===a1.pid&&a5.on===0,'9b opened again: the music comes back; leaving with the home button stops it too',{a4,a5});
  // 返回鍵漏接（2026-12-25）：Android 13 冷開機後按返回鍵，5 次有 4 次整場沒反應（Capacitor 把遊戲登記的 backButton 清掉了，見 MainActivity.java）。
  //   冷開機 → 點開始 → 等 2 秒 → 按一次，連做 10 次（第 5、10 次停在標題），一次都不能漏。在房間裡按返回鍵是第 6 項
  const isFront=()=>adb('dumpsys activity activities | grep -E "ResumedActivity" || true').includes(APP+'/'),leave=async ms=>{const t=Date.now();while(isFront()&&Date.now()-t<ms)await sleep(200);return {left:!isFront(),ms:Date.now()-t};},backs=[];
  for(let k=0;k<10;k++){adb(`am force-stop ${APP}`);await sleep(800);adb(`am start -W -n ${APP}/.MainActivity`);await sleep(4000);if(k%5!==4)await press(go.x+o9.x,go.y+o9.y);   // 第 5、10 次停在標題就按
    await sleep(2000);const from=adb("date +'%m-%d %H:%M:%S.000'"),front=isFront();adb('input keyevent 4');const r={front,...await leave(6000)};backs.push(r);   // front：按之前 App 真的在前面（不在的話，「離開了」就不算數）
    if(!r.left)console.log('   back key missed, round '+(k+1)+': '+JSON.stringify({win:adb('dumpsys window displays | grep -E "mCurrentFocus|mFocusedApp" || true').split('\n').map(x=>x.trim()),log:adb(`logcat -d -T '${from}' | grep -iE "Capacitor|chromium|OnBackInvoked|ActivityTaskManager" | tail -12 || true`).split('\n')}));}
  ok(backs.every(r=>r.front&&r.left),'9c cold start, one press of the back button on the map or the title: the app leaves, 10 times out of 10',backs);
  // 按著「開始」不放（小孩常這樣）：Android 當成長按、不送 click，0.28.2 以前按鈕沒反應。冷開機 → 按住 1.2 秒 → 放手，要有音樂；連做 3 次
  const held=[];for(let k=0;k<3;k++){adb(`am force-stop ${APP}`);await sleep(800);adb(`am start -W -n ${APP}/.MainActivity`);await sleep(5000);const x=Math.round(go.x+o9.x),y=Math.round(go.y+o9.y);await press(x,y,1200);held.push(await until(v=>v.on>0,8000));}
  ok(held.every(r=>r.on>0),'9e Start held down for 1.2 seconds (Android calls it a long press and sends no click): the game starts, 3 times out of 3',held);
  // Google Play 服務重啟（真手機上會自己更新）不能把我們的 App 一起帶走。2026-12-25 Android 13 上真的發生過（原因在 prepare.js）→ 剛打開的 1～3 秒把 Play 服務關掉，連做 4 次，App 都要還在、還是同一個程序
  const gms=[];for(let k=0;k<4;k++){adb(`am force-stop ${APP}`);await sleep(800);adb(`am start -W -n ${APP}/.MainActivity`);const a=adb(`pidof ${APP} || true`);await sleep(700*k);const g=adb('pidof com.google.android.gms.persistent || true');adb('am force-stop com.google.android.gms');await sleep(4000);gms.push({same:!!a&&adb(`pidof ${APP} || true`)===a,front:isFront(),gms:!!g});}
  // 已知、還沒解決：Android 13、14 出廠的瀏覽器核心（109、113）上會被帶走。2026-12-25 實驗（執行 51743023726）：同一個外殼換成空白頁也一樣 6/6，跟遊戲內容無關；12、15、16 都沒事。
  //   只有「這兩個核心＋同一個理由」印 KNOWN、不算紅（一直紅會讓人習慣忽略紅字）；其他版本、其他理由照樣紅
  const kills=adb(`logcat -d -b events | grep am_kill | grep ",${APP}," | grep -v "due to from pid" | cut -c1-300 | tail -12 || true`).split('\n').filter(Boolean),FONT=/depends on provider com\.google\.android\.gms\/\.fonts/,old=wv===109||wv===113;
  const taken=!gms.every(r=>r.same&&r.front),known=taken&&old&&kills.some(l=>FONT.test(l));
  if(known)console.log('KNOWN 9d (not fixed) Google Play services stopped while the app opens: this WebView ('+wv+') takes the app down, a blank page too '+JSON.stringify(gms));
  else ok(!taken,'9d Google Play services are stopped while the app opens: the app stays, 4 times out of 4',{wv,gms});
  // 除了測試自己的 force-stop，系統一次都不能關掉我們的 App
  const bad=kills.filter(l=>!(known&&FONT.test(l)));ok(!bad.length,'10 the system never killed the app'+(known?' for any other reason':''),bad.join('\n'));
  const crash=adb(`logcat -d | grep -E "ANR in ${APP}|Process: ${APP}|>>> ${APP}|Render process.*wasn't handled" | tail -6 || true`);ok(!crash,'10 the system log has no crash and no "not responding" from this app',crash);
  // 沒有回應／當掉：印出原因、當時多忙、主執行緒卡在哪裡
  if(crash){const L=(c,n)=>adb(c+' || true').split('\n').map(x=>x.trim()).filter(Boolean).slice(0,n);console.log('   reason: '+JSON.stringify(L(`logcat -d | grep -A14 "ANR in ${APP}" | cut -c32-220`,24)));
    console.log('   around: '+JSON.stringify(L(`logcat -d | grep -E "ActivityManager|ActivityTaskManager|Choreographer|InputDispatcher" | grep -iE "${APP}|webview|Skipped" | tail -30 | cut -c7-240`,30)));
    console.log('   main thread: '+JSON.stringify(L(`dumpsys dropbox --print data_app_anr | grep -A45 '"main" prio'`,60)));}
  ok(errs.length===0&&ext.length===0,'10 no page errors, no request leaves the device',{errs,ext});
  // 一打開就點「Play」（畫面出來 1 秒就點）：量多久才有反應，**只印數字、不判過不過**——模擬器用 CPU 畫圖，第一次畫比真手機慢很多。
  //   2026-12-25：Android 14～16 的模擬器常常卡超過 5 秒（主執行緒在等繪圖執行緒），被系統當成「沒有回應」關掉；等 4 秒再點就沒事。真手機要負責人試
  const quick=[];for(let k=0;k<4;k++){adb(`am force-stop ${APP}`);await sleep(1500);adb(`am start -W -n ${APP}/.MainActivity`);await sleep(1000);const a=adb(`pidof ${APP} || true`),t=Date.now();await press(go.x+o9.x,go.y+o9.y);const held=Date.now()-t;   // input tap 會等到 App 處理完這一下才回來 → held＝卡住多久，要算進去
    const v=await until(v=>v.on>0||v.pid!==a,20000);quick.push({music:v.on>0,ms:held+v.ms,held,closed:v.pid!==a});
    // 點了 20 秒都沒有音樂：留在標題＝那一下不見了（畫面還沒畫好就點）；已經在地圖＝進去了卻沒聲音，是真的毛病。拍下來看，再點一次看會不會好
    if(!(v.on>0)&&v.pid===a){try{fs.writeFileSync(path.join(OUT,'zz-no-music-'+k+'.png'),execFileSync('adb',['exec-out','screencap','-p'],{timeout:20000,maxBuffer:1<<26}));}catch(e){}
      await press(go.x+o9.x,go.y+o9.y);const w=await until(w=>w.on>0||w.pid!==a,8000);quick[quick.length-1].again={music:w.on>0,ms:w.ms};}}
  console.log('   tapping Play one second after the title appears: '+JSON.stringify(quick));
  if(quick.some(q=>q.closed)){try{execFileSync('adb',['root'],{timeout:20000});await sleep(4000);}catch(e){}
    for(const t of ['main','RenderThread','VizWebView','Chrome_InProcGp','GPU completion','hwuiTask0'])console.log('   stack '+t+': '+JSON.stringify(adb(`cat $(ls -t /data/anr/anr_* | head -1) 2>/dev/null | grep -A34 '^"${t}"' | grep -E '^"|state=|native:|  at ' | cut -c1-190 | head -30 || true`).split('\n')));}
  fs.writeFileSync(path.join(OUT,'result.json'),JSON.stringify({BUILD,sha:sha(html),fail,...info},null,1));console.log(JSON.stringify(info));
  console.log(fail?fail+' failed':'all passed'+(known?' (known, not fixed: 9d)':''));process.exit(fail?1:0);
})().catch(e=>{console.error(e);
  // 中斷了不一定是 App 的錯。只有兩種情況可以整支重跑，條件要硬，其他都是真的失敗：
  //   a. 測試工具自己斷線（2026-12-25 Android 14 剛開機時）：App 的程序還在、系統一次都沒有關過它、沒有當掉或沒有回應
  //   b. 已知問題（第 9d 項）：WebView 109／113 上，Google Play 服務剛好自己重啟，把 App 一起帶走，而且這是唯一的關閉原因
  const q=c=>{try{return execFileSync('adb',['shell',c],{timeout:30000}).toString().trim();}catch(x){return 'adb: '+String(x.message).slice(0,120);}},n=+(process.env.AGAIN||0);
  const d={pid:q(`pidof ${APP} || true`),kills:q(`logcat -d -b events | grep -E "am_kill|am_anr|am_crash" | grep "[,:]${APP}," | grep -vE "due to from pid|deletePackageX" | cut -c1-260 | tail -5 || true`),wv:+(/[( ,](\d{2,3})\.\d+\.\d+\.\d+/.exec(q('dumpsys webviewupdate | grep -i "current webview package"'))||[])[1]};
  console.log('   stopped early: '+JSON.stringify(d));
  const K=d.kills.split('\n').filter(Boolean),tool=/has been closed|has been disconnected|Target closed/.test(String(e&&e.message))&&/^\d+$/.test(d.pid)&&!K.length;
  const known=(d.wv===109||d.wv===113)&&K.length>0&&K.every(l=>/am_kill/.test(l)&&/depends on provider com\.google\.android\.gms\/\.fonts/.test(l));
  if((tool||known)&&n<2){console.log(tool?'   the app is alive, only the tool lost its connection: starting over':'KNOWN 9d (not fixed) Google Play services restarted by themselves and this WebView took the app down: starting over');
    try{execFileSync('adb',['logcat','-b','events','-c'],{timeout:20000});}catch(x){}   // 已經印出來、判斷過了；不清掉的話，重跑時第 10 項會把這一次再算一遍
    const r=require('child_process').spawnSync(process.execPath,process.argv.slice(1),{stdio:'inherit',env:{...process.env,AGAIN:String(n+1)}});process.exit(r.status===null?2:r.status);}
  process.exit(2);});
