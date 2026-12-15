# GOO BLASTER — 目前交接
更新：2026-12-15；本檔只保留現況，不複製完整對話。詳細歷史在 docs-14-history.md。

## 接手方式
- 先完整讀 AGENTS.md 與本檔，再核對 git status、git log、BUILD 與本次任務。
- 修改前先檢查未提交差異，再安全同步；禁止 reset/覆寫消除差異。
- 只有評估對話長度過長、確實需要換新對話時才提醒，不因階段完成提醒。
- 需要換對話時，在同一專案貼上：
  > 依 AGENTS.md 與 HANDOFF.md 接手，先核對實際狀態，再完成目前任務。回報測試證據、未完成項目與 commit Summary。

## 已確認方向與授權
- 兒童可離線遊戲；US$2.99 一次付費下載完整遊戲，不含廣告/訂閱/消耗型購買，尚未接原生內購。
- 單一代理；遊戲改動三輪實跑，效能單獨跑；回報區分已驗證、失敗、未執行。
- Git 可在授權範圍自動 commit/push，只提交本次檔案；商店送審/發布、定價與敏感簽章操作需另行授權。
- itch.io 已授權：遊戲改版通過規定測試後可自動更新網頁遊戲；不含價格或商店文案。

## ⚠ 兩個開發位置（2026-12-13 發現）
- v0.9.41～v0.9.83 是在負責人電腦上的原始 repo 開發的；這個 GitHub repo 只收到
  `build: publish verified …` 產物 commit（Source 如 `2e6a74b` 不在這裡），docs-14 也沒有這段紀錄。
- v0.9.84～v0.9.93 是在雲端分支 `claude/determined-pascal-d3dmox` 上、以 v0.9.83 產物為基礎做的。
  **下一次在電腦上開發前，要先把這個分支的 index.html／tests／docs 併回原始 repo**，否則會互相覆蓋。
- 併回工具：`tools/merge_cloud_branch.py`（逐檔三方合併，基準 3afcb4e＝原始 repo 766a456；只開新分支、不 push、
  工作目錄不乾淨就停；忽略 CRLF/LF 差異；HANDOFF 衝突時另存 HANDOFF.cloud.md）。
  雲端已模擬 6 種情況驗過（乾淨/分岔 × autocrlf 開/關、未提交變更、重跑）。**尚未在負責人電腦上實跑**。

## 目前狀態：v0.9.93（分支 claude/determined-pascal-d3dmox，尚未併入 main、尚未發布）
- v0.9.84：戰鬥畫面立體感（兩層影子、敵人蹦跳、主角移動時小跳、軟糖質感）。純繪圖，判定與數值未改。
  效能（容器同批 A/B、第50關最壞場景）44.0 → 43.7 FPS（誤差內）。測試 tests/py_depth_fx.py。
- v0.9.85：關卡卡片上方的小場景（主角＋這一關的對手、通關旗、未解鎖霧）。只吃剩餘空間，
  11 語言 × 小手機頁數不變；看不見時休息。測試 tests/py_stage_view.py。
- Pixel 實機兩版都未測。待使用者真機確認：蹦跳是否讓「子彈打在身體偏下」可接受；小場景是否喜歡。
- v0.9.86：糖果感按鈕（光澤＋實色厚邊、按下會陷）。只改 CSS，尺寸不變。測試 tests/py_candy_buttons.py。
- v0.9.87：小手機（30～55px）改畫矮版場景，不再留空白帶。py_stage_view 第 10 項。
- v0.9.88：敵人中彈果凍抖動（純視覺，無頓幀）。測試 tests/py_hit_jiggle.py。
- v0.9.89：命中星芒（純視覺、不用亂數；固定種子重播與 v0.9.88 逐欄相同）。測試 tests/py_hit_spark.py。
- v0.9.90：擊殺果凍噴濺（純視覺、不用亂數；重播與 v0.9.89 逐欄相同）。測試 tests/py_kill_splat.py。
- v0.9.91：一般擊殺頓幀 0.03 秒、每 2 秒最多一次（凍結比例 +1.5%）。測試 tests/py_kill_stop.py；
  難度 A/B 工具 tests/py_ab_killstop.py（存活秒數雜訊大，可靠的是凍結%）。打擊感系列完成。
- v0.9.92：結算畫面糖果幣從 0 數上去、數完彈一下（無新字串）。測試 tests/py_coin_count.py。
- v0.9.93：底部導覽標籤不再從單字中間硬切（先縮字到 ≥9.5px，否則在軟連字號處換行）。測試 tests/py_nav_labels.py。
  剩下的：280 寬摺疊機外螢幕 it/ru 有 3 個標籤要分三行（斷在音節）。
- 團隊會議（Claude outputs/team-meeting-2026-12-15.md）CEO 順序：測試修綠（已完成）→ 分支併回原始 repo → Pixel 真機 A/B → Play 付費上架。
- 下一步候選（一版一項）：結算畫面「CLEAR!」壓到計時、「Seeds +1」壓到關卡名（v0.9.83 以前就有）。

## 測試套件（2026-12-15 修綠）
- 全套 56 支全綠（單獨、平行、平行＋CPU 滿載都綠）。原本 16 支紅：13 支是 v0.9.41～83 的刻意改動沒同步到測試，
  3 支是負載＋5 組測試共用 HTTP 埠。新增 tests/port_check.py 在開跑前擋埠重複。細節在 docs-14。
- ⚠ 原始 repo 可能有自己更新過的測試；併回時 tests/ 要逐支比對。
- ⚠ 待負責人確認：副武器二選一讓第 50 關起始武器總等級 12→7，是否刻意。
- 雲端環境：需 `pip install playwright==1.63.0 --break-system-packages`。

## Android／發布（2026-09 狀態，未重新驗證）
- appId com.demjastudio.gooblaster；Windows 上 JDK21/Gradle8.14.3/SDK36 建置與 Pixel 離線存檔驗證過的是 v0.9.40。
- native/ 有重做與稽核腳本；android/ 被 Git 忽略，原生獨立遠端 repo 尚未建立。
- 尚未執行：release 簽章、Play Console 申報、iOS。itch.io 是否已發布到 v0.9.83 未在此核對。
- 隱私政策 https://davidform.github.io/goo-blaster/privacy.html。
- Pixel 10 Pro 卡頓回報：仍未在真機定位原因（見 docs-15）。

## 本輪 Commit Summary
- `v0.9.84: add depth shading and visual-only hop to enemies and player`（＋3 個修正 commit）
- `v0.9.85: add an animated hero-and-foes scene to the stage card`（＋1 個修正 commit）
- `v0.9.86: give buttons a candy look with depth and press-in feedback`
- `docs: record v0.9.86 history and refresh handoff`
- `v0.9.87: draw a compact stage scene on short phones instead of a blank band`
- `docs: record v0.9.87 history and refresh handoff`
- `v0.9.88: make enemies jiggle like jelly when hit (visual only)`（＋1 個 test 修正 commit）
- `docs: record v0.9.88 history and refresh handoff`
- `v0.9.89: add a brief star spark where bullets hit enemies (visual only)`
- `docs: record v0.9.89 history and refresh handoff`
- `v0.9.90: add a jelly pop splash when enemies are defeated (visual only)`
- `docs: record v0.9.90 history and refresh handoff`
- `v0.9.91: add a short rate-limited hitstop on regular kills`
- `docs: record v0.9.91 history and refresh handoff`
- `v0.9.92: count up earned candy coins on the results screen`（＋1 個 test 修正 commit）
- `docs: record v0.9.92 history and refresh handoff`
- `v0.9.93: keep bottom nav labels on one line or break them only at syllables`
- `test: update 16 stale tests to the current game and fix shared test ports`
- `build: add script to merge the cloud branch back into the source repo`（＋CRLF 修正）
