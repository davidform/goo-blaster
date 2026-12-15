# Browser test execution

The game remains a single offline HTML file. Playwright is a development dependency only.

Windows PowerShell setup (Python and Node must already be installed):

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install playwright==1.62.0
npm install --prefix _private/test-node --no-audit --no-fund playwright@1.62.0
$env:NODE_PATH = (Join-Path (Get-Location) '_private/test-node/node_modules')
$env:GOO_BROWSER_CHANNEL = 'msedge'
.venv/Scripts/python.exe run_tests.py --jobs 4 --label baseline
```

This uses installed Microsoft Edge with isolated browser profiles. It does not use personal tabs or logins.
For Playwright Chromium, install it with `python -m playwright install chromium` using the same Python environment and omit `GOO_BROWSER_CHANNEL`.

`run_tests.py` reads the default suite names from `run_tests.sh`; it does not silently omit tests.
It runs the performance test only after the concurrent batch. Do not run another build or stress job during that performance test.
Use `--only py_test9 py_ab_base` for focused reruns. On this 16 GB Surface, retain
`--jobs 2` or `--jobs 4`: the previous 48-worker attempt made the host unresponsive and timed out.
Do not repeat that configuration on this machine. Four workers are a previously
completed operating point, not a measured maximum or a substitute for the required
full-concurrency stress round. That round remains incomplete and needs a more capable
test host before release acceptance can be claimed.
Each invocation writes separate logs and `results.json` under `_private/test-runs/`, with the tested game's SHA256.
Exit 124 means a timeout; Windows timeout cleanup targets only that test's process tree.
Failures printed by legacy Python tests and nonempty Node `errs` also fail the runner.
Some legacy Node tests are diagnostic measurements, so a successful process is not a substitute for inspecting their results.

Tests in the default suite now resolve the game directory from `GOO_ROOT`, then `GOO_GAME_DIR`, then the repository location. Older optional diagnostics may still contain Linux-specific paths.
The v0.9.20 A/B baseline is extracted from historical commit `50b166b`; shallow clones must contain that commit.
The legacy shell runner is retained for existing Linux workflows; the Python runner is the portable entry point.

`py_test9.py` is the novice gameplay gate: stage 1 must be cleared. A perfect/no-damage clear is a reported observation, not a probabilistic pass/fail requirement. The test now returns a failing exit code for a missed clear or browser error.

Before itch.io publication, complete the required rounds and pass the SHA256 from the tested build:

```powershell
node tools/publish_itch.cjs --push --verified-sha256 <tested-sha256>
```

That parameter pins the bytes; it does not itself prove tests passed. Preserve and review the test logs first.
The default command without `--push` only prepares files locally.

For performance measurement diagnostics, run the following alone, after other test
and build processes finish:

```powershell
$env:GOO_BROWSER_CHANNEL = 'msedge'
.venv/Scripts/python.exe tests/py_perf_capacity.py
```

This reuses the existing worst scene and records three rounds of single-page and
paired-page measurements, alternating their order. It saves timestamped JSON with
the game hash, actual frames/time, ally counts, page errors, and GPU feature status.
The fixed sampling window measures FPS; game readiness is checked by polling.
These figures diagnose test-host contention; they neither change the original
30 FPS / less-than-20% loss gates nor establish actual phone performance.

`tests/py_render_profile.py` is a separate, single-page diagnostic. Run it alone
with the same environment. It compares the unchanged game, shadowBlur disabled,
and DPR1 in disposable contexts, with three alternating rounds. Timestamped JSON
records frame gaps, draw/update call durations, actual canvas sizes, object counts,
and page errors. Call durations exclude asynchronous rendering/compositing work;
neither reduced-resolution measurements nor these experimental switches modify
the game or replace acceptance tests. See docs-15-performance-and-art-direction.md
for observed variability and the pending Pixel investigation.

## 其他

| 檔案 | 驗什麼 |
|---|---|
| `test5.js` | 多點觸控、加速鍵冷卻、愛心與死亡、慈悲無敵、實戰闖關、FPS |
| `test6.js` | 音效系統、果凍覆蓋率→傷害、升級卡池、遊戲速度、各卡機制 |
| `test8.js` | 關卡數值曲線、寶箱生成距離與七種效果 |
| `test10.js` | 模擬 TouchList 不可迭代、Web Audio 接線圖 |
| `test11.js` | 舊存檔殘留、循序解鎖、endGame 重入、觸控漏事件自我恢復 |
| `testaudio.js` | 攔截 AudioContext 統計音樂排程速率 |
| `testlead.js` | 相機前瞻平滑度 |
| `prof3.js` | 真實遊戲峰值 FPS 與 GPU 資訊 |

## ⚠ 模擬環境的極限

**合成的 `TouchEvent` 在 Chromium 裡的行為和真機不同。**
用 `new TouchEvent({changedTouches:[t]})` 建出來的物件，
無法真實重現 iOS Safari 的 TouchList 行為。

曾經因此誤以為證明了某個假設 —— 實際上沒有。
做行動裝置相容性驗證時要意識到這個極限，最終還是要真機測試。
## Soft-world UI (v0.9.41)

`py_soft_ui.py` is included in the default suite. It checks actual navigation,
selected-stage and shop-scroll preservation, settings entry points, all 11
languages at four viewport sizes, title contrast and zero-meta gameplay.
Screenshots are written to `_private/test-artifacts/soft-*.png`.

```powershell
$env:GOO_BROWSER_CHANNEL='msedge'
$env:GOO_UI_CPU='4'
.venv/Scripts/python.exe tests/py_soft_ui.py
Remove-Item Env:GOO_UI_CPU
```

`py_art_perf.py` is a standalone diagnostic comparing the committed v0.9.40
source (`8c5bebd`) to the working game with fixed seeds, three alternating
single-page rounds and three paired rounds. Run it alone. Timestamped evidence
goes to `_private/test-artifacts/art-perf-*/results.json`; it does not replace
`py_v0927_perf`, the full-parallel stress gate or physical-device testing.

## Audio (v0.9.42)

`py_audio_quality.py` is in the default suite. It uses real Web Audio nodes to
check weapon coexistence, Boss music transitions, stop/start races, mute,
source cleanup and isolation from the gameplay random stream. Set
`GOO_AUDIO_CPU=4` for the focused CPU-throttled run.

`python tests/render_audio_samples.py --label audio-review` writes seven stereo
WAVs and signal/source-count JSON under `_private/test-artifacts/audio-review`.
It injects a scheduling hook into a disposable copy and renders the actual
instruments through OfflineAudioContext; it never edits the game. It fails on
non-finite/clipped/silent output, but does not grade taste or replace phone listening.
Omit `--label` to use a timestamp and preserve earlier samples.
# v0.9.43 語境與長翻譯

`py_revive_collision.py`（v0.9.44）已加入預設套件。用真正敵彈碰撞觸發蠟燭復活，驗證清空敵彈後的剩餘索引不會讓遊戲拋例外；也涵蓋普通受傷、護盾與死亡。`GOO_REVIVE_CPU=4` 可執行 CPU 節流版本。

`py_l10n_context.py` 已加入預設套件：11 語言的實際 Boss 名稱、每五關章節規則、日韓地面膠體術語，以及 320×480 從說明文字開始的真實觸控捲動。可設 `GOO_L10N_CPU=4` 做 CPU 節流。截圖／JSON 在 `_private/test-artifacts/l10n-*`。鍵完整與排版通過不代表母語潤稿完成。

`python tests/check_runner_checkpoint.py` 單獨驗證 Windows 報告檔被讀取鎖定時的原子替換重試：使用真實 Windows handle，並非只模擬例外。其他平台明確 SKIP；這是測試工具的診斷，不計入遊戲瀏覽器套件數。

## 翻滾保護（v0.9.45）

`py_dash_protection.py`驗各來源保護及真實雙指逃生後的敵彈；`GOO_DASH_CPU=4`做節流驗證。

## 大型目標（v0.9.46）

`py_visible_target.py`驗橫豎畫面四邊的實際鎖定／開火，以及完全離屏、小怪與距離排除；`GOO_TARGET_CPU=4`可節流。

## 絕對效能量測（2026-09-09）

`py_v0927_perf.py`的兩局同批A/B保留<20%同伴損失門檻；30FPS門檻改由同場景的三輪單局平均檢查，並確認沒有其他browser context殘留。原雙局絕對門檻失敗紀錄不改写。`py_art_perf.py --baseline <commit>`可比較任意已提交來源，暖機與音訊啟動條件與主效能測試一致，另記錄場景物件數與遊戲時間。

## 射程收益（v0.9.47）

`py_range_reach.py`驗36種混合強化、真實命中／飛行距離、同伴及12種最大步長射擊；`py_range_ui.py`驗11語言商店下一級／滿級及兩階卡片。可設`GOO_RANGE_CPU=4`。兩支都在預設完整套件。

`GOO_BROWSER_CHANNEL=msedge`環境下執行`python tests/diagnose_progression.py 1 6 7 9 10 30 50`，以真實遊戲迴圈／觸控／卡片比較零強化、逐局賺幣購買與滿級。預設reactive；`GOO_BOT_POLICY=engaged`加上接近Boss的操作參考。固定種子與重播、遊戲／工具SHA、clear/defeat/unfinished分離，未完成直接報錯。預設時間戳檔案避免覆蓋；`GOO_BALANCE_OUTPUT`可指定輸出名。這是診斷，不是人類勝率、FPS測試或預設硬性驗收門檻；不要與效能測試同時跑。

## 戰報輸出（v0.9.48）

`py_report_export.py`真實點擊通關結算按鈕並讀下載PNG bytes；模擬Android bridge驗成功／取消／失敗／缺失／未知結果與連點，11語言320px提示。可設`GOO_REPORT_CPU=4`。不把bridge模擬當手機系統選檔成功；原生Java須編譯、APK須檢查，真機由固定手機通道驗證。

`tests/test_studio.py`檢查共用專案初始化與授權隔離；`tests/test_mobile_release_gate.py`檢查發布證據門檻。這些為工具測試，獨立執行，不當作遊戲通關或原生實機驗證。

## 2026-12-15：自舊 repo 分支補回

main 的 tests/ 在 v0.9.83（3afcb4e）時只拿到 `index.html`，原始 repo（`origin/codex/soft-world-ui`）在 v0.9.41～83 寫的測試沒有跟過來。這次補回：

- **預設套件 44 支**（`run_tests.sh` 的 PY 第二行起）：py_soft_ui、py_audio_quality、py_l10n_context、py_revive_collision、py_dash_protection、py_visible_target、py_range_reach、py_range_ui、py_report_export、py_field_ui、py_enemy_weight、py_shop_pacing、py_world_story、py_upgrade_queue、py_fire_trail、py_chapter_health、py_ordinary_shot_pace、py_nuke_cinematic、py_readability、py_clay_depth、py_nuke_icon、py_boss_solid、py_dash_cadence、py_build_slots、py_garden 系列 11 支、py_selection_feedback、py_bottom_nav、py_viewport_layout、py_no_scroll、py_screen_states、py_privacy_entry、py_music_scenes、py_victory_audio、py_town_home。共用輔助 `ui_pages.py`。
- **診斷工具**（不進預設套件）：py_art_perf、diagnose_progression、render_audio_samples（預設瀏覽器由 msedge 改為內建 Chromium）、check_runner_checkpoint（`run_tests.py` 同步補回 Windows 報告檔鎖定重試）。
- **舊分支有、main 沒跟上的改良**：py_balance（沒跑完就判失敗、關卡範圍 1～50）、py_layout_fit（HUD 百分比在截圖後變動不誤判）、py_release_smoke（先點 Adventure）、py_v0927（輪詢取代固定等待）、py_v0927_perf（單局交錯 AB/BA/BA/AB）、py_meta（用真實 META.coin=4 驗每局上限 520）。
- **配合 v0.9.95 的改動**：py_chapter_health、py_ordinary_shot_pace 比的是 v0.9.54／55 的 Boss 排程，v0.9.95 縮短 dur 讓 Boss 出場秒數（`round(dur×比例)`）跟著變。改成讓舊基準先套用目前的 dur 再比；dur 本身由 py_ab_base 釘住。
- **沒有補回**：test_devlog_workflow、test_mobile_release_gate、test_pages_workflow、test_studio。它們測的 `native/devlog.py`、`native/build_test_apk.py`、`native/publish_test_apk.py`、`native/publish_pages.py`、`studio/` 在 main 不存在；要用時連同工具一起從舊分支取回。
- py_chapter_health／py_ordinary_shot_pace／py_art_perf 的基準 commit 只在 `codex/soft-world-ui` 分支上，**不要刪那個分支**（或先把基準 HTML 固定成檔案）。
- py_bottom_nav／py_garden_tabs／py_privacy_entry 原本把截圖寫進 repo 的 `store/screenshots/<BUILD>/`（舊 repo 當上架素材提交），在 main 改寫到 `_private/test-artifacts/store-screenshots/<BUILD>/`，不會留下未追蹤檔案。
- `run_tests.sh` 加了同時執行上限 `GOO_JOBS`（預設 CPU 核心數×3，0＝不設限）。101 支同時開時，4 核容器不加負載也有 59 支紅（瀏覽器啟動逾時／當掉），量到的是機器不是遊戲。
- py_revive_collision、py_dash_protection：「等條件成立」與「讀狀態／開槍」原本分兩次呼叫，滿載時中間遊戲時間可能跑過 3.2 秒復活無敵而誤判；改成同一幀完成（`wait_for_function(...).json_value()`）。
