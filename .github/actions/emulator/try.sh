#!/usr/bin/env bash
# 跑一支測試。紅了、而且是模擬器這支程式自己當掉（結束代碼 128 以上，例如 139）→ 重開同一台再跑一次，最多一次；其他原因的紅照樣紅。
# 2026-12-28：Android 11、14 的模擬器程式都會自己當掉（電腦上的程式，不是 Android、也不是遊戲）。
"$@" && exit 0; rc=$?; sleep 3
end=$(grep -oE 'ENDED BY ITSELF, exit code [0-9]+' emulator.log | tail -1); code=${end##* }
if [ -z "$code" ] || [ "$code" -lt 128 ]; then exit $rc; fi
echo "::warning::THE EMULATOR PROGRAM CRASHED (exit code $code), not the app: starting it again and running the test once more"
cp emulator.log emulator-crashed.log; read -r g m < emulator.args; bash "$(dirname "$0")/boot.sh" "$g" "$m" || exit 1
"$@"
