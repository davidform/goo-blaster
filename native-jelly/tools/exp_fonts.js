// 實驗（只印，不判）：同一個 App 換不同內容，剛打開的 0～2 秒把 Google Play 服務關掉，看 App 會不會被一起帶走。
// 用法：node tools/exp_fonts.js <apk>…（只用 adb）
const {execFileSync}=require('child_process'),APP=require('../capacitor.config.json').appId;
const run=(a,t)=>{try{return execFileSync('adb',a,{timeout:t||60000,maxBuffer:1<<26}).toString().trim();}catch(e){return 'adb: '+String(e.message).slice(0,200);}},adb=c=>run(['shell',c]),sleep=t=>new Promise(r=>setTimeout(r,t));
(async()=>{for(const f of process.argv.slice(2)){
  adb(`am force-stop ${APP}`);console.log(`#### ${f.split('/').pop()}: `+run(['install','-r','-d',f],120000).split('\n').pop());const from=adb("date +'%m-%d %H:%M:%S.000'"),r=[];
  for(let k=0;k<6;k++){adb(`am force-stop ${APP}`);await sleep(800);adb(`am start -W -n ${APP}/.MainActivity`);const a=adb(`pidof ${APP} || true`);await sleep(700*(k%3));adb('am force-stop com.google.android.gms');await sleep(3500);r.push(!!a&&adb(`pidof ${APP} || true`)===a?'stays':'CLOSED');}
  console.log('   Play services stopped 6 times: '+r.join(' ')+' | '+(adb(`logcat -d -b events -T '${from}' | grep am_kill | grep ",${APP}," | grep -v "due to from pid" | grep -o "depends on provider [^ ]*" | sort | uniq -c || true`)||'no kill by the system'));
  try{console.log(execFileSync('node',[__dirname+'/diag_start.js'],{timeout:150000}).toString());}catch(e){console.log('diag: '+String(e.message).slice(0,200));}
}})();
