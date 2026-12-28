#!/usr/bin/env bash
# 開模擬器（AVD 叫 t），等到開機完成。用法：boot.sh <畫圖方式> <記憶體 MB>
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH" ANDROID_AVD_HOME="$HOME/.android/avd"
echo "$1 $2" > emulator.args
# 先開 adb（第一次會產生連線金鑰），再開模擬器：以前是模擬器先開、adb 同時才產生金鑰，使用者版系統（playstore）偶爾拿到對不上的金鑰 → 「device unauthorized」，整台不能用（2026-12-26 紅了兩次）
adb start-server; ls -l "$HOME/.android/" | grep adbkey || true
nohup bash -c "emulator -avd t -no-window -no-audio -no-snapshot -no-boot-anim -gpu $1 -memory $2 -cores 4; echo \"THE EMULATOR PROGRAM ENDED BY ITSELF, exit code \$? at \$(date +%T) (139 = it crashed; that is not the app)\"" > emulator.log 2>&1 &
timeout 120 adb wait-for-device || { cat emulator.log; exit 1; }
# 開機途中連線會斷一兩次（使用者版系統的 adbd 會重啟）：斷了就再問，總共最多等 420 秒
for i in $(seq 210); do [ "$(timeout 20 adb shell getprop sys.boot_completed 2>&1 | tr -d '\r')" = 1 ] && break; sleep 2; done
[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ] || { adb devices; tail -80 emulator.log; exit 1; }
# 模擬器剛開機很忙，手機桌面自己會「沒有回應」，跳出來的訊息蓋住畫面中間、把測試的點擊吃掉（2026-12-23 截圖抓到）→ 不要顯示。改完要有一次設定變動才會生效，所以切一下深色模式
# 我們自己的 App 有沒有當掉，各支測試看系統紀錄，不靠這個訊息
adb shell settings put global hide_error_dialogs 1; adb shell cmd uimode night yes || true; adb shell cmd uimode night no || true   # Android 8 沒有這個指令
adb shell input keyevent 82; adb shell getprop ro.build.version.release
