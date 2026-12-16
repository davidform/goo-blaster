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

## 主要版本：GitHub（2026-12-15 負責人決定）
- **GitHub repo 是唯一的主要版本。** 舊的原始 repo（Surface 電腦，v0.9.41～83 在那裡開發）已不再使用，
  負責人確認 v0.9.83 之後沒有在那台改過遊戲 → 不併回，也不會互相覆蓋。
- v0.9.41～83 的逐版開發紀錄已補回 docs-14（2026-12-15，56 節，逐字複製）。來源是遠端分支 `codex/soft-world-ui`＝舊 repo 完整歷史
  （121 commits，與 main 無共同祖先；index.html 與 3afcb4e＝v0.9.83 只差換行）。**只複製文字，不 merge、不刪該分支。**
  該分支另有 main 沒有的 docs-15-upgrade-design／docs-16～22、native/、store/、tests/ 檔案，需要時 `git show origin/codex/soft-world-ui:<路徑>`。
  docs-14「測試套件修綠」的反推已對照原始紀錄加註（補註一節）。
- 負責人目前的電腦 DEMJA 沒有本機副本；要本機開發就 clone 本 repo 到 C:\Workspace\goo-blaster。`tools/merge_cloud_branch.py` 已用不到，保留備用。

## 目前狀態：v0.9.100（主畫面＝B 果凍群島，三輪測試全綠）；main 3676d4a＋Pages 部署成功；itch.io 也是 v0.9.100
- v0.9.84～92（視覺／打擊感系列，純繪圖或極小數值，細節見 docs-14）：84 戰鬥立體感、85 關卡卡片小場景、86 糖果按鈕、
  87 小手機矮版場景、88～90 中彈抖動／星芒／擊殺噴濺、91 擊殺頓幀 0.03 秒（凍結 +1.5%）、92 結算糖果幣數上去。
  測試：py_depth_fx、py_stage_view、py_candy_buttons、py_hit_jiggle、py_hit_spark、py_kill_splat、py_kill_stop（A/B 工具 py_ab_killstop）、py_coin_count。
- Pixel 實機未測：蹦跳是否讓「子彈打在身體偏下」可接受；小場景是否喜歡。
- v0.9.93：底部導覽標籤不再從單字中間硬切（先縮字到 ≥9.5px，否則在軟連字號處換行）。測試 tests/py_nav_labels.py。
  剩下的：280 寬摺疊機外螢幕 it/ru 有 3 個標籤要分三行（斷在音節）。
- v0.9.94：手機第一次點擊就有聲音（多聽 touchend/pointerup/click/keydown）。測試 tests/py_audio_unlock.py。待 Pixel 確認。
- v0.9.95：關卡縮短（第1關 70→60、第5關 140→100、第10關 215→150、第50關 240→200 秒），只動 dur。
  Boss 與波次跟著提早（比例制）。笨 bot A/B：第10關實際時間 257→197 秒、掉心不增；第5關以後通關率工具分辨不出。待 Pixel 確認是否變難。
- v0.9.96：FPS／卡頓監視器。主畫面**連點版本號 5 下**（既有診斷模式）→ 左上黑底面板：FPS、p95/最長幀、
  update/draw 各幾 ms、本關 >25ms/>50ms 次數、最嚴重 3 次在第幾秒、物件數、解析度、記憶體。只在診斷模式量測，
  重播證明開／關遊戲狀態逐欄相同；開銷 0.26µs/幀。測試 tests/py_perf_hud.py。**沒有做任何優化**。
- v0.9.98：庭院頁開著時換存檔，每秒更新讀到舊列丟錯 → 列形狀對不上就重建。玩家路徑原本不會觸發。測試 py_garden_stale_rows（原做成 v0.9.97，撞號改號）。
- v0.9.99：庭院重畫不再把鍵盤焦點丟回頁面（地圖收成、選單收成／升級、任務卡、廚房）：同身分的按鈕還在就放回，選單裡退到 Cancel。
  不用位置猜 → 裝飾磁磚／工具／社區訂單、選單外被停用的按鈕仍會掉焦點（記為缺口）。測試 tests/py_garden_focus.py（v0.9.98 與 5 個突變都紅）。
- **等負責人**：Pixel Chrome 開網頁版（確認版本號 v0.9.97 以上，不是就重新整理）→ 連點版本號 5 下 → 玩第 10 關，卡的時候截圖＋結算畫面截圖。
  判讀：JS（upd+draw）接近幀間隔→遊戲程式太重；JS 小但 FPS 低→繪圖/解析度；平常順但 worst 集中某秒→事件或記憶體回收。
  App 版都是 v0.9.96 以前建的，沒有這個面板。
- 負責人 Pixel 試玩 v0.9.93 回饋（2026-12-15）：有點卡（玩到第10關）；關卡太長（第10關 215 秒會累）；
  美術、音效（程式合成）、排版不滿意。排序：v0.9.95 縮短關卡時間（已完成）→ v0.9.96 FPS 顯示（已完成，等截圖）→ 依截圖只修一項瓶頸 → 介面/美術設計稿給負責人挑 → CC0 音效。
- 團隊會議（2026-12-15，報告含營收預估，負責人要求不放在公開 repo；只在對話中交付）CEO 順序：測試修綠（已完成）→ 以 GitHub 為主要版本（已定）→ Pixel 真機 A/B → Play 付費上架。
- v0.9.97：結算面板出現後不再畫戰鬥 HUD（修「CLEAR!」壓計時器、「Seeds +1」壓關卡名，同一個根因）。測試 tests/py_results_hud.py。
- v0.9.100：主畫面＋底部導覽換成 B「果凍群島」（負責人 12/16 選定，設計稿 design/home-2026-12-15/）。只換外觀，點擊路徑／存檔／數值不變。
  測試 tests/py_home_jelly.py（11 語言 × 7 螢幕）。py_ab_base 改用數字比版本、py_candy_buttons 改量整顆導覽鈕。
- **等負責人**：Pixel 上看新主畫面（喜不喜歡、字夠不夠大、果凍跳動會不會干擾）。
- 下一步候選（一版一項）：其他分頁換成 B 風格（冒險 → 強化 → 庭院 → 設定 → 結算）；
  **停在主畫面時背後戰鬥畫布仍每幀重畫**（剖析看到 draw/drawHUD，推測與 Pixel 卡頓有關，先真機量）；
  橫向結算畫面文字對比偏低、敵人從字後透出（面板上方透明的既有取捨）。

## 測試套件（2026-12-15 修綠＋補回舊分支測試）
- 預設套件 **106 支**（97 py＋8 js＋1 效能；含 py_results_hud、py_garden_stale_rows、py_garden_focus、py_home_jelly）。v0.9.100：第一輪 104→修測試後全綠；滿載 106/106。
- `run_tests.sh` 有同時上限 `GOO_JOBS`（預設核心數×3）：101 支同時開，4 核容器不加負載也 59 紅（量到的是機器）。
- ⚠ 滿載時 py_test9 第 1 關偶爾陣亡（v0.9.97 第三輪 8 次中 1 次；同批 A/B 兩版各 4/4，非迴歸）。再紅先跑同批 A/B。
- ⚠ py_v0927_perf「≥30 FPS」在 2026-12-15 容器單獨跑也紅（28.8）；同批 A/B 修綠前版本一樣 24～33 浮動。AGENTS 第 5 節老問題。
- 修綠 16 支（tests/port_check.py 擋埠重複）；補回舊分支 44 支＋診斷 4 支，未補 4 支發布工具測試（工具不在 main）。
- 3 支測試的基準 commit 只在 `codex/soft-world-ui`：**不要刪那個分支**。Windows 用 `run_tests.py`，雲端用 `bash run_tests.sh`。
- 副武器二選一（第 50 關起始武器總等級 12→7）：v0.9.63 原始紀錄確認是刻意設計，已結案。
- 雲端環境：需 `pip install playwright==1.63.0 --break-system-packages`。

## Android／發布（2026-09 狀態，未重新驗證）
- appId com.demjastudio.gooblaster；Windows 上 JDK21/Gradle8.14.3/SDK36 建置與 Pixel 離線存檔驗證過的是 v0.9.40。
- native/ 有重做與稽核腳本；android/ 被 Git 忽略，原生獨立遠端 repo 尚未建立。
- 尚未執行：release 簽章、Play Console 申報、iOS。
- itch.io（2026-12-16）：網頁版 **v0.9.100 已上線**（build 2733084，SHA＝main，真實遊戲頁實玩第 1 關＋暫停）。⚠ 推之前檔案取自 `origin/main` 並比 SHA（本機 `main` 是舊的 v0.9.83，這次誤推過一次，10 秒內蓋掉，未被解壓）。
  ⚠ butler push 之後要**開遊戲頁按 Run game** 才會解壓（推測 itch 改成按需解壓）；embed-upload 頁不觸發、也不代表玩家看到的版本。
  未做：Devlog、遊戲頁介紹與截圖（要已登入瀏覽器）。詳見 docs-14 最後兩節。
- OpenAI API（2026-12-15）：GPT-6.3 Astra（`gpt-6.3-astra`）金鑰存在雲端環境 goo-blaster，由 proxy 注入，不在 repo。已實測連通。
  用途：介面／排版設計稿（獨立檔，**不碰 index.html**，AGENTS 第 4 節）。**每次付費呼叫前先問負責人**。
  第一份：主畫面設計稿 A/B/C 在 `design/home-2026-12-15/`（約 US$1.35）。負責人選 B，v0.9.100 已做進遊戲。
  ⚠ 長請求要用 `"background": true` 再輪詢：代理 5 分鐘會切斷連線（502）。
  金鑰只存在雲端環境 goo-blaster 的設定，不在 repo；流程文件只在舊分支 native/ITCH-PUBLISHING.md。
- Pixel 10 Pro 卡頓回報：仍未在真機定位原因（見 docs-15）。隱私政策 https://davidform.github.io/goo-blaster/privacy.html。

## 本輪 Commit Summary
- v0.9.84～v0.9.99、補回歷史與補回測試的 Commit Summary 都記在 docs-14 各節末尾。
- `docs: record itch.io v0.9.99 going live (extraction triggered by Run game)`
- `docs: note the OpenAI API key for design proposals`
- `docs: add three home-screen design proposals from GPT-6.3 Astra`
- `v0.9.100: home screen redesigned as Jellypop Islands (design B)`
- `test: compare build numbers numerically; candy check follows the active nav button`
- `docs: record v0.9.100 test rounds`
- `docs: record v0.9.100 going live on Pages and itch.io`
