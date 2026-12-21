# GOO BLASTER — 目前交接
更新：2026-12-21；本檔只保留現況，不複製完整對話。詳細歷史在 docs-14-history.md。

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

## 目前狀態：GOO BLASTER v0.9.104（設定頁也換成 B 果凍群島，三輪測試通過；滿載 py_test9 逾時已證明非迴歸）；main 51d458b＋Pages 成功；itch.io 已上線
- v0.9.84～92（視覺／打擊感系列，純繪圖或極小數值，細節見 docs-14）：84 戰鬥立體感、85 關卡卡片小場景、86 糖果按鈕、
  87 小手機矮版場景、88～90 中彈抖動／星芒／擊殺噴濺、91 擊殺頓幀 0.03 秒（凍結 +1.5%）、92 結算糖果幣數上去。
  測試：py_depth_fx、py_stage_view、py_candy_buttons、py_hit_jiggle、py_hit_spark、py_kill_splat、py_kill_stop（A/B 工具 py_ab_killstop）、py_coin_count。Pixel 實機未測（蹦跳、小場景）。
- v0.9.93～99（細節見 docs-14）：93 導覽標籤不在單字中間切斷（280 寬 it/ru 仍有 3 個要三行）、94 第一次點擊就有聲音、
  95 關卡縮短（第10關 215→150 秒，Boss／波次比例提早；第5關以後通關率工具分辨不出）、96 FPS 監視器（主畫面連點版本號 5 下，沒做優化）、
  97 結算畫面不再畫戰鬥 HUD、98 庭院換存檔不丟錯、99 庭院重畫不丟鍵盤焦點（裝飾磁磚等仍會掉，記為缺口）。
- 舊遊戲待辦（重做後優先度降低）：負責人 v0.9.93 回饋有點卡／關卡太長／美術音效排版不滿意 → v0.9.95 縮短、v0.9.96 FPS 面板
  （主畫面連點版本號 5 下；判讀方式見 docs-14 v0.9.96）；第 10 關卡頓的 Pixel 截圖仍未收到。
- 團隊會議（2026-12-15，報告含營收預估，負責人要求不放在公開 repo；只在對話中交付）CEO 順序：測試修綠（已完成）→ 以 GitHub 為主要版本（已定）→ Pixel 真機 A/B → Play 付費上架。
- B「果凍群島」逐頁換裝（負責人 12/16 選定，設計稿 design/home-2026-12-15/；只換顏色／外框／陰影，版面尺寸、點擊路徑、存檔、數值不變；
  測試都會拿掉新樣式比對版面）：v0.9.100 主畫面＋底部導覽（py_home_jelly）、v0.9.101 冒險頁（py_adventure_jelly）、
  v0.9.102 強化頁（py_upgrades_jelly；購買鈕 買得起＝黃、錢不夠＝淡紫扁平、滿級＝薄荷）、
  v0.9.103 庭院四個工作區＋田地小視窗（py_garden_jelly；**節慶小遊戲頁刻意不換**，遮罩在那頁也不紫）、
  v0.9.104 設定頁（py_settings_jelly；音效開＝薄荷、重來＝粉紅、鍵盤焦點框黃）。五個分頁都換完；彈窗還是米色。
  紫色安全區遮罩＝`setHubPage()` 切 `.ui.jellyHub`，**不要用 `:has()`**（v0.9.100 用過，每一頁樣式重算多約一倍）。
- **2026-12-17 方向改變：負責人要整款遊戲推倒重來**（「可玩度、外觀、音樂音效都不好」）。Claude × GPT Astra 兩輪合作，
  文件在 `design/redesign-2026-12/`（01 體檢、02/03 雙方盲寫概念、04 最後三候選與試玩計畫；Astra 費用約 US$1.0／核准上限 US$4）。
  兩個試玩版（04「試玩怎麼選」），各自 `proto/<名字>/*.part` → `python3 build.py` 合成單一 index.html，Pages 自動發佈（部署偶發 GitHub 端失敗時用 workflow_dispatch 開新 run；重跑舊 run 會撞兩份 artifact）：
  ①《果凍彈彈》https://davidform.github.io/goo-blaster/proto/jelly-fling/ （05；test_proto 57＋test_edge 24）。第一輪回饋後改成畫面任何地方都能拖，負責人確認「順手多了」。
  ②《果凍圈圈》https://davidform.github.io/goo-blaster/proto/goo-loop/ （06；畫線圈軟糖、3 間、手鼓＋拇指琴；test_proto 54＋test_edge 31，三輪全綠）。
  跟 04 對調第 2、3 間（bot 量到尖刺間比剪剪蟲間難）；8 字形兩邊都算（修了正負面積抵掉被判「太小」）。負責人：「圈圈也不錯」，問能否合成一款。
  ③《果凍群島》https://davidform.github.io/goo-blaster/proto/jelly-islands/ （07；①＋②同一張地圖）。負責人 12/18：「感覺像一款遊戲」→ **群島＝正式方向**。
  ④深度測試（08）：彈彈島 4→12 間＋風扇、開關／糖果門；設計工具 tools/design.js（求解器＋新手 bot）。負責人：「還不錯，多做幾座不深也不淺的島」。
  ⑤（09，同網址）：4 座島×6 間（彈彈／圈圈／風車★10／糖果門★20，彈系三座共用一套引擎 `SETS`）＋星星路造型（★5～72 固定里程碑，可換戴）；
  彈系存檔改用房間 key（v3，舊存檔照 key 搬）；test_islands 138＋test_edge 43。**等負責人**：從新紀錄玩，回饋長度／鎖島／造型／共用音樂。
- **正式版《果凍彈彈》（12/18 負責人決定：群島整款＝正式遊戲）**：`jelly/`（.part → `python3 jelly/build.py`；試玩版 proto/ 凍結當參考）。
  計畫 design/jelly-fling/00-production-plan.md、逐版紀錄 history.md；`const BUILD`（標題畫面顯示）＝**0.16.0**；Summary 用 `jelly 0.x.y: …`；
  存檔 `jfgame.*`（不讀試玩版）；https://davidform.github.io/goo-blaster/jelly/ 。0.2.0＝彈系三座島步數上限（12 間，N＝三星最少＋2，bot<10% 再加；`tools/design.js limit`）；
  0.3.0＝圈圈島步數上限；0.4.0＝房間依序解鎖；0.5.0＝過關要三顆星（彈系少拿＝重來；N 用 `design.js limit3` K=40 重量；圈圈 N＝三星門檻；舊的一星過關照算）；0.5.1／0.5.2＝風車島第 5 間、第 2 間重擺星星（設計規則寫成測試第 18 節）；0.5.3＝18 間全部有上限（教學房間 K=40 ≥25%；K=12 只有 5～18%，第 1 間要真人試玩）；0.6.0＝風車島、糖果門島各自的歌（音樂組＋Astra；沒人聽過，等負責人）；0.7.0＝第 5 座島餅乾島（酥酥餅乾：站一次就碎；★30 開；地圖五座島）；0.7.1＝餅乾島的歌＋喀滋；0.7.2＝手機上看得到通往餅乾島的跳石路；12/20 效能單獨補跑全綠（地圖 42～45 fps，第 10 節加餅乾島）。0.8.0＝地圖可以上下捲動（10 格資料 `SLOTS`，只畫有的島；手機上島小 10～20%；`?dev=1&slots=10` 測 10 座）。0.8.1＝圈圈引擎支援多座島（`SETS`、存檔 `jfgame.<島>`，玩家看不到改變）。0.9.0＝第 6 座漂漂島（圈型：水道＋漩渦，畫線時整間停住；★40 開；6 座島手機要捲）。0.9.1＝漂漂島自己的歌＋咕嚕（E 大調 6/8 船歌；預先算音色切成小片，進島不掉幀；沒人聽過，等負責人）。0.9.2＝慶祝字畫在名牌上面的小畫布 #fx、挑不壓名牌的位置（0.8.0 起被蓋住）。0.10.0＝第 7 座糖管島（彈系：果凍進一個管口、從另一個口照原速出來；★50 開；沿用糖果門島的歌；第 2 根管子藍色＝色盲分得出）。0.10.1＝彈系島的音也切小片預先算（風車島第一次進島 48～50→59 fps；音一個都沒變）。0.11.0＝第 8 座鏡子島（圈型：糖玻璃鏡子，畫的圈多一個不花墨水的雙胞胎圈；整間靜止；★60 開；借圈圈島的歌；/144）。0.11.1＝切回島／分頁回來時主執行緒忙也不再跳小節（兩套引擎的 tick 只擋 closed；音一個都沒變）。0.11.2＝換到餅乾島那一拍不再一個工作當場算好幾個音（見下）。0.12.0＝第 9 座果凍膜島（彈系：單向果凍膜，往箭頭穿過去、反過來黏在出口那一面；★70 開；借風車島的歌；/162、「9 座島 · 54 個房間」）。0.12.1＝CPU 很慢時開機第一小節不再被跳掉（還一格都沒排就落後→起點挪到當下＋0.12 秒；兩套引擎；第 37 節；01-team 第 16 條）。0.13.0＝第 10 座手牽手島（圈型：手牽手的軟糖要整組圈到，只圈到一部分會被糖繩拉住；★80 開；借圈圈島的歌；/180、「10 座島 · 60 個房間」；地圖 10 格用完）。0.14.0＝試玩紀錄不再顯示在島的卡片上，只在 `?dev=1` 顯示（負責人看紀錄：網址加 `?dev=1`）；手機卡片約剩一半高、不用捲。0.15.0＝存檔備份碼（地圖頂端的齒輪 → 複製碼／貼碼救回；碼包所有 `jfgame.*`、不包語言；救回＝整份換掉、先比對再寫；窄螢幕齒輪在第二排；真機剪貼簿未測）。0.15.1＝跳島落地那一聲的三個音在跳島中先算好，落地那一幀不再當場算（節流 4 倍 longtask 6/6→0/6；代價：跳島動畫略少幾幀；01-team 第 24 條）。0.16.0＝11 種語言（地圖的地球鈕／標題的語言鈕 → 語言選單；預設英文、不自動偵測；**之後任何字串都要 11 種一起改**；9 種新語言沒有母語者審過＝01-team 第 27 條；280 寬中文音效鈕超出畫面的舊問題一起修掉）。12/21 測試：第 6 節音樂、第 15 節 out of loops、edge 第 12 節高負載不再假紅（同批 A/B 舊 8～12/12 紅→新 12/12 綠）；第 6 節極端負載約 3/100 紅的遊戲端真問題 0.11.1 已修（01-team 第 15 條）。12/21 測試第二批：彈系引擎跳島中先停補上 edge 12b；第 24h／28 節改看 trace、27c 在點擊處理裡量（同批 A/B 舊 17/20、10/10 紅→新 0）；**第 28 節 b 在機器安靜時可能紅＝遊戲端真問題**（換到餅乾島的歌，第一格 3 個音同一個 tick 當場算，節流 4 倍 CPU 54～73 ms）→ ✅ 0.11.2 已修（新歌第一格改走急件、一個工作最多當場算一個音；第 34 節 a～f；代價：跳島很忙時後面的音可能晚放，安靜時 1/3 次晚 23.7 ms，要用耳朵聽；01-team 第 20 條）。**12/20 起團隊連續做、重大決策才停：`design/jelly-fling/01-team.md`（角色、停下來的條件、待辦）**。現有遊戲照常上線、B 換裝暫停。

## 測試套件（2026-12-15 修綠＋補回舊分支測試）
- 預設套件 **110 支**（101 py＋8 js＋1 效能；含 py_home／adventure／upgrades／garden／settings_jelly）。v0.9.104：110/110；滿載 109/110（py_test9 逾時，單獨重跑綠）。
- ⚠ 自己寫腳本翻 folio 頁：點分頁後要先等兩幀（`ui_pages.reveal` 的做法），不然會用到舊的分頁名單（v0.9.102 一樣會發生，見 docs-14 v0.9.103）。
- ⚠ 自己開測試用的 HTTP 伺服器時不要用 8731 等固定埠（py_touch_real 會撞埠），用完要關。
- `run_tests.sh` 有同時上限 `GOO_JOBS`（預設核心數×3）：101 支同時開，4 核容器不加負載也 59 紅（量到的是機器）。
- ⚠ 滿載時 py_test9 偶爾陣亡或逾時（v0.9.97、v0.9.99、v0.9.104 各一次，都非迴歸）。再紅：單獨重跑＋
  `tests/diag_replay_lv1.py`（固定種子重播第 1 關，兩版同種子逐欄相同＝碰不到戰鬥；不受機器忙碌影響）。
- ⚠ py_v0927_perf「≥30 FPS」在 2026-12-15 容器單獨跑也紅（28.8）；同批 A/B 修綠前版本一樣 24～33 浮動。AGENTS 第 5 節老問題。
- 3 支測試的基準 commit 只在 `codex/soft-world-ui`：**不要刪那個分支**。Windows 用 `run_tests.py`，雲端用 `bash run_tests.sh`（需 `pip install playwright==1.63.0 --break-system-packages`）。

## Android／發布（2026-09 狀態，未重新驗證）
- appId com.demjastudio.gooblaster；Windows 上 JDK21/Gradle8.14.3/SDK36 建置與 Pixel 離線存檔驗證過的是 v0.9.40。native/ 有重做與稽核腳本；
  android/ 被 Git 忽略，原生獨立遠端 repo 尚未建立。尚未執行：release 簽章、Play Console 申報、iOS。
- itch.io（2026-12-17）：網頁版 **v0.9.104 已上線**（build 2746945；SHA＝main，真實遊戲頁實玩第 1 關＋暫停；butler status 可能一直顯示處理中，以實際下載檔為準）。推之前檔案取自 `origin/main` 並比 SHA（本機 `main` 曾是舊的 v0.9.83，誤推過一次）。推完頁面可能先顯示「Loading game for the first time」幾分鐘。
  ⚠ butler push 之後要**開遊戲頁按 Run game** 才會解壓（推測 itch 改成按需解壓）；embed-upload 頁不觸發、也不代表玩家看到的版本。
  未做：Devlog、遊戲頁介紹與截圖（要已登入瀏覽器）。詳見 docs-14 最後兩節。
- OpenAI API（2026-12-15）：GPT-6.3 Astra（`gpt-6.3-astra`）金鑰存在雲端環境 goo-blaster，由 proxy 注入，不在 repo。已實測連通。
  用途：設計稿、音樂／關卡建議。12/20 起在 **US$4 核准上限內可直接呼叫**（重做合作累計約 US$1.44，估算；12/20 起團隊 8 次共 US$0.44），超過上限要先問負責人。
  第一份：主畫面設計稿 A/B/C 在 `design/home-2026-12-15/`（約 US$1.35）。負責人選 B，v0.9.100 已做進遊戲。
  ⚠ 長請求要用 `"background": true` 再輪詢：代理 5 分鐘會切斷連線（502）。
  金鑰只存在雲端環境 goo-blaster 的設定，不在 repo；流程文件只在舊分支 native/ITCH-PUBLISHING.md。Pixel 10 Pro 卡頓仍未定位（docs-15）；隱私政策 /privacy.html。

## 本輪 Commit Summary
- 歷史各筆見 docs-14 與 git log。本輪：`jelly 0.9.1: …`／`jelly 0.9.2: celebration text sits above the island name tags and clear of them`／`jelly 0.10.0: island 7, Candy Pipe Island (6 rooms, pipes keep the jelly's speed)`／`test: Jelly Fling celebration checks wait for a stopped camera; 0.9.2 players see Pipe Island open`／`docs: Jelly Fling 0.10.0 notes and handoff`／`jelly 0.10.1: fling-type islands pre-render their sounds in small slices (no hitch on first island entry)`／`docs: Jelly Fling 0.10.1 notes and handoff`／`test: Jelly Fling music-after-switch, out-of-loops and hop-prewarm checks no longer go red under heavy load`／`jelly 0.11.0: island 8, Mirror Island (6 rooms, your loop gets a free mirrored twin)`／`docs: Jelly Fling 0.11.0 notes and handoff`／`jelly 0.11.1: music no longer skips a bar when an island's engine wakes up or the tab comes back while the main thread is busy`／`docs: Jelly Fling 0.11.1 notes and handoff`／`test: Jelly Fling fling-engine hop pause is now tested; pre-render timing checks and the Pipe Island camera check no longer go red under heavy load`／`docs: Jelly Fling test notes (pre-render check catches a real cookie-song hitch)`／`jelly 0.11.2: switching to Cookie Island no longer renders several notes on demand in one task`／`docs: Jelly Fling 0.11.2 notes and handoff`／`jelly 0.12.0: island 9, Jelly Film Island (6 rooms, jelly film lets you through one way and catches you on the other side)`／`docs: Jelly Fling 0.12.0 notes and handoff`／`jelly 0.12.1: on a slow device the music no longer skips its first bar at startup`／`docs: Jelly Fling 0.12.1 notes and handoff`／`jelly 0.13.0: island 10, Buddy Island (6 rooms, buddies holding hands must be looped together)`／`docs: Jelly Fling 0.13.0 notes and handoff`／`jelly 0.14.0: playtest notes no longer show on the island card; only in dev mode (?dev=1)`／`test: Jelly Fling slow-boot check no longer goes red when the first tick is exactly 30 ms late (rounding)`／`docs: Jelly Fling 0.14.0 notes and handoff`／`jelly 0.15.0: backup code — a gear on the map opens Settings, where you can copy your progress as a text code and paste it back to restore`／`docs: Jelly Fling 0.15.0 notes and handoff`／`jelly 0.15.1: hop landing's stick sounds are rendered in urgent slices during the hop, not on demand in the landing frame`／`docs: Jelly Fling 0.15.1 notes and handoff`／`jelly 0.16.0: 11 languages — a globe button opens a language menu (English by default, never auto-detected)`／`docs: Jelly Fling 0.16.0 notes and handoff`
