// 在真的 Android 上換螢幕：平板直／橫、摺疊機打開／合起來，還有系統字體調大。用 adb 的 wm size／density 換（同一台模擬器，不用另外開）。
// 看三件事：畫面鋪滿整個視窗（沒有黑邊）、玩到一半換大小不會跳掉（還在同一間）、按鈕都在畫面內而且夠大。截圖存起來給人看。
// 用法：node tools/test_screens.js <debug apk> [輸出資料夾] [fire]（只能用在測試機；會改系統的螢幕大小和字體，跑完改回來）
const {_android}=require('playwright-core');const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const APP=require('../capacitor.config.json').appId,APK=path.resolve(process.argv[2]),OUT=path.resolve(process.argv[3]||'out');fs.mkdirSync(OUT,{recursive:true});
const adb=(...a)=>execFileSync('adb',a,{timeout:90000,maxBuffer:1<<26}).toString().trim(),sh=c=>adb('shell',c),sleep=t=>new Promise(r=>setTimeout(r,t));
let fail=0;const ok=(c,n,i)=>{console.log(c?'PASS':'FAIL',n,JSON.stringify(i));if(!c)fail++;};
const lim=(q,ms,w)=>{let t;return Promise.race([q,new Promise((_,no)=>{t=setTimeout(()=>no(new Error('stuck: '+w)),ms);})]).finally(()=>clearTimeout(t));};
const SIZES=[['phone',null,null],['tablet-portrait','1600x2560',320],['tablet-landscape','2560x1600',320],['fold-open','2076x2152',390],['fold-open-turned','2152x2076',390],['fold-closed','1080x2424',420],
  ['fold-open-2','2076x2152',390],['fold-closed-2','1080x2424',420]];   // 摺疊機多開合一次：密度每次都變
// 第三個參數 fire：Fire 平板的螢幕（Max 11／HD 10、HD 8、7 吋），直的橫的都看
if(process.argv[4]==='fire')SIZES.splice(0,SIZES.length,['fire-hd10','1200x1920',240],['fire-hd10-turned','1920x1200',240],['fire-max11','1200x2000',240],['fire-hd8','800x1280',213],['fire-hd8-turned','1280x800',213],['fire-7','600x1024',160],['fire-7-turned','1024x600',160]);
(async()=>{
  const errs=[];sh('settings put secure immersive_mode_confirmations confirmed');sh('logcat -c');sh(`pm uninstall ${APP} || true`);adb('install','-r',APK);
  const open=async()=>{sh(`am start -W -n ${APP}/.MainActivity`);const [d]=await _android.devices();d.setDefaultTimeout(60000);const v=await lim(d.webView({pkg:APP}),60000,'web view'),p=await lim(v.page(),60000,'page');p.on('pageerror',e=>errs.push(String(e)));
    for(let i=0;i<300&&!await p.evaluate(()=>!!window.JI&&!!window.JFSTORE).catch(()=>false);i++)await sleep(100);return {d,p};};
  const wait=async(p,f,a,ms)=>{const t=Date.now();for(;;){const v=await lim(p.evaluate(f,a),30000,String(f).slice(0,60)).catch(()=>null);if(v)return v;if(Date.now()-t>(ms||20000))return null;await sleep(100);}};
  const shot=n=>fs.writeFileSync(path.join(OUT,n+'.png'),execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:1<<27,timeout:60000}));
  const look=p=>lim(p.evaluate(()=>{const W=innerWidth,H=innerHeight,bad=[];
    for(const e of document.querySelectorAll('button')){if(!e.offsetParent||e.closest('.hide')||e.closest('#isles'))continue;const r=e.getBoundingClientRect();if(!r.width)continue;if(r.left<-0.5||r.right>W+0.5||r.top<-0.5||r.bottom>H+0.5)bad.push('out '+(e.id||e.textContent.slice(0,12)));if(r.width<43.5||r.height<43.5)bad.push('small '+(e.id||e.textContent.slice(0,12)));}
    const c=[...document.querySelectorAll('canvas')].filter(x=>x.offsetParent!==null||getComputedStyle(x).position==='fixed').map(x=>x.getBoundingClientRect()).filter(r=>r.width>=W-1&&r.height>=H-1).length;
    return {W,H,dpr:devicePixelRatio,flow:JI.flow,cur:JI.cur,key:window.JF&&JF.key,full:c>0,bad};}),30000,'look');
  let {d,p}=await open();await p.evaluate(()=>document.getElementById('bPlay').click());await wait(p,()=>JI.flow==='map');
  await p.evaluate(()=>{window.__mark=1;window.__sz=[];addEventListener('resize',()=>__sz.push([innerWidth,innerHeight,+devicePixelRatio.toFixed(3)]));JI.enter('fling',0);});await wait(p,()=>JI.flow==='isle'&&JF.state.mode==='stuck');const R=[];
  for(const [n,size,dpi] of SIZES){
    await p.evaluate(()=>{window.__sz=[];}).catch(()=>{});if(size){sh('wm size '+size);sh('wm density '+dpi);}await sleep(6000);
    const alive=await wait(p,()=>window.__mark===1&&JI.flow==='isle',null,8000);   // 記號還在＝同一頁，沒有整個重開
    const px=size?size.split('x').map(Number):/(\d+)x(\d+)/.exec(sh('wm size')).slice(1).map(Number);let room={bad:['page gone']},map={bad:['page gone']};
    if(alive){room=await look(p);shot(`${n}-room`);await p.evaluate(()=>JI.toMap());await wait(p,()=>JI.flow==='map');await sleep(1500);map=await look(p);shot(`${n}-map`);await p.evaluate(()=>JI.enter('fling',0));await wait(p,()=>JI.flow==='isle');}
    const cover=room.W?[room.W*room.dpr/px[0],room.H*room.dpr/px[1]].map(x=>+x.toFixed(3)):null;R.push({n,alive:!!alive,cover});
    ok(!!alive&&room.key==='r1'&&room.full&&map.full&&!room.bad.length&&!map.bad.length&&cover[0]>0.97&&cover[1]>0.93&&cover[0]<1.01&&cover[1]<1.01,`screen "${n}": still in the same room after the change, fills exactly the whole window, every button on screen and big enough`,{alive:!!alive,cover,room,map,sizes:alive?await p.evaluate(()=>window.__sz):null});
    if(!alive){try{await d.close();}catch(e){}({d,p}=await open());if(await p.evaluate(()=>JI.flow)==='title'){await wait(p,()=>!document.getElementById('bPlay').disabled);await p.evaluate(()=>document.getElementById('bPlay').click());await wait(p,()=>JI.flow==='map');}await p.evaluate(()=>{window.__mark=1;JI.enter('fling',0);});await wait(p,()=>JI.flow==='isle');}
  }
  sh('wm size reset');sh('wm density reset');await sleep(3000);
  // 系統字體調大（家長的手機很常見）：WebView 預設會把網頁的字跟著放大，畫布不會 → 版面是照 100% 排的
  const zoom=q=>q.evaluate(()=>{const s=document.createElement('span');s.style.cssText='position:absolute;left:0;top:0;white-space:nowrap;font:400 40px sans-serif;visibility:hidden';s.textContent='Wobble Isles 0123';document.body.append(s);const w=s.getBoundingClientRect().width;s.remove();const c=document.createElement('canvas').getContext('2d');c.font='400 40px sans-serif';return +(w/c.measureText('Wobble Isles 0123').width).toFixed(3);});
  const z0=await zoom(p);sh('settings put system font_scale 1.3');await sleep(5000);const live=await wait(p,()=>window.__mark===1&&JI.flow==='isle',null,6000),zl=live?await zoom(p):null;   // 開著的時候改：不能重開
  await d.close();sh(`am force-stop ${APP}`);({d,p}=await open());await wait(p,()=>!document.getElementById('bPlay').disabled);const z1=await zoom(p);await sleep(1500);shot('font130-title');
  await p.evaluate(()=>document.getElementById('bPlay').click());await wait(p,()=>JI.flow==='map');await sleep(1500);const big=await look(p);shot('font130-map');sh('settings put system font_scale 1.0');
  ok(Math.abs(z0-1)<0.03&&!!live&&Math.abs(zl-1)<0.03&&Math.abs(z1-1)<0.03&&!big.bad.length,'system font size 130%, changed while playing and after a cold start: still in the room, the game keeps its own text size, nothing runs off the screen',{normal:z0,live:!!live,liveZoom:zl,at130:z1,bad:big.bad});
  const crash=sh(`logcat -d | grep -E "ANR in ${APP}|Process: ${APP}" | tail -6 || true`);ok(!errs.length&&!crash,'no page errors, no crash and no "not responding" in the system log',{errs,crash});await d.close();console.log(fail?fail+' failed':'all passed');process.exit(fail?1:0);
})().catch(e=>{console.error(e);try{sh('wm size reset');sh('wm density reset');sh('settings put system font_scale 1.0');}catch(x){}process.exit(2);});
