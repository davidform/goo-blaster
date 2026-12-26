# GOO BLASTER — 目前交接
更新：2026-12-26（0.28.0 已上線）；本檔只保留現況，不複製完整對話。詳細歷史在 docs-14-history.md（果凍彈彈在 design/jelly-fling/history.md）。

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
- v0.9.84～104 逐版細節在 docs-14。B「果凍群島」換裝五個分頁都完成；紫色遮罩用 `setHubPage()` 切 `.ui.jellyHub`，**不要用 `:has()`**。
- 舊遊戲待辦（重做後優先度降低）：負責人 v0.9.93 回饋有點卡、關卡太長、美術音效不滿意；第 10 關卡頓的 Pixel 截圖仍未收到。
- 團隊報告含營收預估，負責人要求**不放在公開 repo**，只在對話中交付。
- **2026-12-17 負責人要整款遊戲推倒重來** → 試玩版選出「果凍群島」＝正式方向。過程與試玩版網址：`design/redesign-2026-12/`（`proto/` 凍結當參考）。

## 正式版《果凍彈彈》（英文名 Wobble Isles，舊名 Jelly Fling）
- `jelly/`（.part → `python3 jelly/build.py`）；`const BUILD`（標題畫面顯示）＝**0.28.0**；存檔 `jfgame.*`；https://davidform.github.io/goo-blaster/jelly/
- 10 座島 × 6 間＝60 間，11 種語言，過關要三顆星，每間有步數上限；前一座島過 4 間才開下一座。
- 計畫 `design/jelly-fling/00-production-plan.md`、待辦與規則 `01-team.md`、做法 `02-runbook.md`、逐版紀錄 `history.md`。
- 還沒有人聽過或玩過、等負責人的：各島的歌、教學房間小孩會不會玩。

## 測試套件（2026-12-15 修綠＋補回舊分支測試）
- 預設套件 **110 支**（101 py＋8 js＋1 效能；含 py_home／adventure／upgrades／garden／settings_jelly）。v0.9.104：110/110；滿載 109/110（py_test9 逾時，單獨重跑綠）。
- ⚠ 自己寫腳本翻 folio 頁：點分頁後要先等兩幀（`ui_pages.reveal` 的做法），不然會用到舊的分頁名單（v0.9.102 一樣會發生，見 docs-14 v0.9.103）。；自己開 HTTP 伺服器不要用 8731 等固定埠，用完要關。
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
  用途：設計稿、音樂／關卡建議。12/20 起在 **US$4 核准上限內可直接呼叫**（累計約 US$1.45，估算；逐筆帳 `jelly/tools/ops/astra_ledger.txt`，呼叫用 `jelly/tools/ops/astra.py`），超過上限要先問負責人。
  第一份：主畫面設計稿 A/B/C 在 `design/home-2026-12-15/`（約 US$1.35）。負責人選 B，v0.9.100 已做進遊戲。
  ⚠ 長請求要用 `"background": true` 再輪詢：代理 5 分鐘會切斷連線（502）。
  金鑰只存在雲端環境 goo-blaster 的設定，不在 repo；流程文件只在舊分支 native/ITCH-PUBLISHING.md。Pixel 10 Pro 卡頓仍未定位（docs-15）；隱私政策 /privacy.html。
## 換對話接手（2026-12-25）← 新對話先看這節
- 現況：線上（`main` ecf4004）＝果凍彈彈 **0.28.0**（負責人 12/26 說好；Pages 執行 51873389192，線上檔案和測過的逐位元組相同）。工作分支 `claude/serene-curie-nrabez` 之後只有文件。推 `main` 每一版都要負責人另外說好。安裝檔：Android 執行 51801971295（2027-01-24 到期）。
- **0.28.0 結尾**（負責人 12/25：「180 顆星全拿到了，好像沒有過關的結尾」＝真的漏了）：果凍大遊行 → 彩虹舞台派對 → 新造型「彩虹果凍」（★180）；星星路可以重看；舊的全破紀錄打開地圖就播。三輪都過（第一輪抓到的 1 個毛病修好了；弄壞 14 種都抓到；三份同時各 1018 項 0 失敗），效能與 0.27.0 一樣。
- **正在做：Play Console 上架設定**（負責人指定）。12/26 截圖：個人帳戶、0 個 App、首頁要求 2027/2/1 前聲明交易商身分。負責人沒有公司；**個人帳號賣付費 App 會公開家裡完整地址**（官方頁摘要），**負責人決定不要公開** → 等選路：團隊建議先上免費試玩版（前 2 座島、另一個 appId），做法比較在 `06-submission-pack.md` 第 0 節；選好前不要建立應用程式。
  負責人要我們「直接操作」，但雲端對話碰不到負責人的 Chrome（12/26 再查過）→ 在電腦的 Claude 桌面版貼第 0 節的指示，或一頁一頁貼截圖。定價、金鑰、同意條款、送審一律先問。
- 負責人 12/22：「做到什麼程度可以上架賺錢？可以就停下來告訴我，不行就繼續運作」→ 還不行，只差「人」和「手續」：`design/jelly-fling/03-launch-readiness.md`。
- **0.26.0**：前 4 間裡最難的兩間（彈彈島第 3 間、糖果門島第 4 間）只挪第 3 顆星；r3 上限 13→4、光圈跟著搬。新規則＝前 4 間小心的新手至少 15%（islands 第 18 節）。
  三輪：第一輪 1005 項（2 項是刻意改動的指紋，測試修好後全過）；弄壞 8 種都抓到；三份同時各 1006 項 0 失敗；效能與 0.25.0 交替 5 輪都過。
- **Android 外殼**（執行 51739615302、51741498075；0.26.0 在 51743023628）：返回鍵「有時整場沒反應」修好（12～16 各 10 次都有反應）。**還沒解決**：① 太早點「開始」偶爾那一下沒反應，再點一次就好（舊版也有）。② Android 13、14 出廠核心上，Google Play 服務重啟會把 App 一起關掉，空白頁也一樣（測試印 KNOWN，不再追）。
- **0.27.0**：剛打開 1 秒就點「開始」不再被系統關掉（Android 15、16 模擬器 5～6 秒 → 約 4 秒有反應；真手機沒量過）。做法、走錯的路、數字在 history.md 最後一節。以後改畫法，「打開」「第一次進房間」「第二次進房間」都要量。
- 前 4 間卡住＝後面的島全部開不了。真的有小孩卡，最有效的是「失敗幾次後多給 2 下」，但那是負責人的規則，先問。
- **等負責人試玩**：0.19.0 漂漂島重做、0.21.0～0.24.0（12/23 的五點回饋）、0.26.0 的兩間、一打開 App 就點「開始」會不會卡、鏡子島第 6 間順不順（慢機器上貼著 30 格門檻）。
- **給安裝檔連結時一定要同時說「先複製備份碼、再移除舊版」**：每次建置的測試簽名都不同，不能覆蓋安裝。要根治得放一把固定的測試金鑰在 GitHub，跟「金鑰不進 GitHub」衝突 → 等負責人決定。
- 安裝檔：GitHub Actions →「Wobble Isles Android test build」最新一次成功的執行 → Artifacts（`wobble-isles-debug-apk` 試玩；`wobble-isles-unsigned-aab` 負責人簽名後上傳）。
- 負責人照 `05-owner-guide.md` 做；文案與圖 `04-store-draft.md`、`store/`；問卷、邀請信 `06-submission-pack.md`。隱私權網頁內容有改，頁面上的日期也要改。
- 等負責人決定：收費方式（建議付費下載）、appId `com.demjastudio.wobbleisles`、第一版語言（建議英文＋繁中）、12 位測試者、個人或組織帳號、網頁版要不要縮短成試玩。**任何時候都不要把 App 設成免費，會改不回付費。**
- 要停下來問負責人：超過 Astra 上限、上架／定價／簽章、改負責人定的規則（三星過關、過 4 間開島、一次買斷、兒童規則、預設英文）、砍島或大改玩法、不可逆操作。
- Commit Summary：遊戲 `jelly 0.x.y: …`、其他 `docs:`／`test:`／`build:`；待辦 01-team 第 26 條起。
