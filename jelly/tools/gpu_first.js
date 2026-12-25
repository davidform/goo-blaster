// 剛打開、剛進房間的那幾格，顯示卡最長的一個工作要多久（毫秒）。一般的測試沒有顯示卡，看不到這件事。
// 要有虛擬螢幕和 Mesa（用 CPU 模擬顯示卡，跟 Android 模擬器同一條路）：
//   Xvfb :97 -screen 0 1200x1400x24 & DISPLAY=:97 NODE_PATH=$(npm root -g) node jelly/tools/gpu_first.js [index.html…]
// ⚠ Mesa 會把編過的著色器存在硬碟：第二次跑會快十幾倍，兩版就不能比了（第一次量就上當）→ 一定要關掉（MESA_SHADER_CACHE_DISABLE）。數字會跟著機器跑，要兩版在同一次裡比
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const files=process.argv.slice(2);if(!files.length)files.push(path.join(__dirname,'../index.html'));
(async()=>{for(const f of files){const src=fs.readFileSync(f,'utf8');
  const b=await chromium.launch({channel:'chromium',headless:false,env:{...process.env,MESA_SHADER_CACHE_DISABLE:'true'},args:['--use-gl=angle','--use-angle=gl','--ignore-gpu-blocklist','--enable-gpu-rasterization','--disable-gpu-shader-disk-cache','--disable-background-networking','--disable-component-update']});
  const x=await b.newContext({viewport:{width:412,height:863},deviceScaleFactor:2.625,isMobile:true,hasTouch:true}),p=await x.newPage();await p.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:src}));
  const cut=async(name,go,ms)=>{await b.startTracing(p,{categories:['toplevel','gpu','devtools.timeline']});await go();await p.waitForTimeout(ms);
    const ev=JSON.parse(await b.stopTracing()).traceEvents,th={};for(const e of ev)if(e.name==='thread_name')th[e.pid+':'+e.tid]=e.args.name;
    const m=re=>{let v=0;for(const e of ev)if(e.ph==='X'&&/RunTask$/.test(e.name)&&re.test(th[e.pid+':'+e.tid]||''))v=Math.max(v,e.dur/1000);return Math.round(v);};
    return {name,gpu:m(/Gpu/),main:m(/CrRendererMain/),frames:ev.filter(e=>e.name==='FireAnimationFrame').length};};
  const R=[await cut('open',()=>p.goto('http://x.test/?dev=1'),3500)];
  for(const id of ['fling','loop','door','drift','buddy']){R.push(await cut(id,()=>p.evaluate(i=>JI.devEnter(i,3),id),1300));await p.evaluate(()=>JI.toMap());await p.waitForTimeout(400);}
  console.log((/const BUILD='([^']+)'/.exec(src)||[])[1],JSON.stringify(R.map(r=>`${r.name}: gpu ${r.gpu}, main ${r.main}, frames ${r.frames}`)));await b.close();}})();
