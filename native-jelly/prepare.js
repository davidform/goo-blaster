// 做出 Android 專案（native-jelly/android，不進 git）。先跑 npm ci。
// 用法：node prepare.js            → 從頭做一份 android/（舊的會先刪掉）
// 遊戲版本、appId、名字、SDK 等級都在這裡一次設定好，不要手改 android/ 裡面的檔案。
const fs=require('fs'),path=require('path'),crypto=require('crypto'),{execFileSync}=require('child_process');
const N=__dirname,R=path.join(N,'..'),A=path.join(N,'android');
const cfg=JSON.parse(fs.readFileSync(path.join(N,'capacitor.config.json'),'utf8')),id=cfg.appId;
const html=fs.readFileSync(path.join(R,'jelly/index.html'));
const m=/const BUILD='(\d+)\.(\d+)\.(\d+)'/.exec(html.toString('utf8'));if(!m)throw new Error('jelly/index.html: no BUILD');
const version=m.slice(1).join('.'),code=+m[1]*10000+ +m[2]*100+ +m[3];   // 0.18.0 → 1800；1.0.0 → 10000。Play 只收越來越大的號碼
const title=(/<title>([^<]*)<\/title>/.exec(html.toString('utf8'))||[])[1];if(title!==cfg.appName)throw new Error(`App 名稱 ${cfg.appName} ≠ 遊戲標題 ${title}`);   // 改名時兩邊要一起改
const run=(...a)=>execFileSync('npx',['cap',...a],{cwd:N,stdio:'inherit'});
const edit=(f,pairs)=>{f=path.join(A,f);let s=fs.readFileSync(f,'utf8');for(const [re,to] of pairs){const n=(s.match(new RegExp(re.source,re.flags.replace('g','')+'g'))||[]).length;if(n!==1)throw new Error(`${f}: ${re} matched ${n} times`);s=s.replace(re,to);}fs.writeFileSync(f,s);};
fs.rmSync(path.join(N,'www'),{recursive:true,force:true});fs.mkdirSync(path.join(N,'www'));fs.writeFileSync(path.join(N,'www/index.html'),html);
fs.copyFileSync(path.join(N,'update.html'),path.join(N,'www/update.html'));   // 瀏覽器核心太舊（＜87：CSS 的 inset 還沒有，畫面會散掉）才會看到
fs.rmSync(A,{recursive:true,force:true});run('add','android');
// Play：2026/8/31 起新 App 要以 API 36 為目標（Capacitor 7 預設是 35）；最低 Android 8
edit('variables.gradle',[[/minSdkVersion = \d+/,'minSdkVersion = 26'],[/compileSdkVersion = \d+/,'compileSdkVersion = 36'],[/targetSdkVersion = \d+/,'targetSdkVersion = 36']]);
edit('app/build.gradle',[[/versionCode \d+/,`versionCode ${code}`],[/versionName "[^"]+"/,`versionName "${version}"`]]);
// 遊戲完全離線：拿掉 Capacitor 範本預設的網路權限（家長在安裝頁看不到「網路」，App 也真的連不出去）
edit('app/src/main/AndroidManifest.xml',[[/\n *<!-- Permissions -->\s*<uses-permission android:name="android\.permission\.INTERNET" \/>/,''],
  // 摺疊機打開／合起來、系統字體改大小時，Android 預設會把整個畫面重開（玩到一半回到標題）→ 告訴它我們自己處理
  [/(android:configChanges="[^"]*\|navigation)"/,'$1|density|fontScale"'],
  // androidx 會自己向 Google Play 服務要一份表情符號字型（EmojiCompat）。遊戲的字都在 WebView 裡，用不到 → 不要去要，App 少一個跟 Play 服務的牽連。
  // ⚠ 這不是 2026-12-25 Android 13 模擬器上「Play 服務重啟，App 被一起關掉」的原因：拿掉之後照樣發生（同一條 am_kill「depends on provider …FontsProvider」）。
  //   Android 14（WebView 113）也一樣，12、15、16 不會。懷疑是那兩版系統 WebView 為了畫表情符號自己去要字型；實驗在 tools/exp_fonts.js
  [/<manifest xmlns:android="http:\/\/schemas\.android\.com\/apk\/res\/android"/,'$& xmlns:tools="http://schemas.android.com/tools"'],
  [/\n *<\/application>/,`
        <provider
            android:name="androidx.startup.InitializationProvider"
            android:authorities="\${applicationId}.androidx-startup"
            android:exported="false"
            tools:node="merge">
            <meta-data android:name="androidx.emoji2.text.EmojiCompatInitializer" tools:node="remove" />
        </provider>
    </application>`]]);
const act=path.join(A,'app/src/main/java',...id.split('.'),'MainActivity.java');if(!fs.existsSync(act))throw new Error('no '+act);
fs.writeFileSync(act,fs.readFileSync(path.join(N,'android-src/MainActivity.java'),'utf8').replace('@APP_ID@',id));
// 圖示：icon/ 裡做好的 PNG（tools/make_icons.js 從遊戲裡的英雄畫出來）；開場畫面＝Android 12 起系統自己用圖示做，舊手機用同一張
const res=path.join(A,'app/src/main/res'),D={mdpi:1,hdpi:1.5,xhdpi:2,xxhdpi:3,xxxhdpi:4};
for(const d in D)for(const [src,out] of [['launcher','ic_launcher'],['launcher','ic_launcher_round'],['foreground','ic_launcher_foreground']])fs.copyFileSync(path.join(N,'icon',`${src}-${d}.png`),path.join(res,'mipmap-'+d,out+'.png'));
fs.writeFileSync(path.join(res,'values/ic_launcher_background.xml'),'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFD0E5</color>\n</resources>\n');
for(const f of fs.readdirSync(res))if(/^drawable-(land|port)-/.test(f))fs.rmSync(path.join(res,f),{recursive:true});fs.rmSync(path.join(res,'drawable/splash.png'));
fs.writeFileSync(path.join(res,'drawable/splash.xml'),'<?xml version="1.0" encoding="utf-8"?>\n<layer-list xmlns:android="http://schemas.android.com/apk/res/android">\n    <item android:drawable="@color/ic_launcher_background"/>\n    <item android:gravity="center" android:drawable="@mipmap/ic_launcher_foreground"/>\n</layer-list>\n');
console.log(JSON.stringify({appId:id,version,code,sha256:crypto.createHash('sha256').update(html).digest('hex')}));
