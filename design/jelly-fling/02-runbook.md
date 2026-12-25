# 果凍彈彈：工作手冊（換對話接手用）

新對話＝新容器，scratchpad 會清空。原本放在 scratchpad 的小工具已搬到 `jelly/tools/ops/`，這裡只記做法與踩過的坑。
角色、停下來的條件、待辦清單見 `01-team.md`；逐版紀錄見 `history.md`。

## 建置
- 改 `jelly/*.part` 之後 `python3 jelly/build.py`；`python3 jelly/build.py --check` 確認 `jelly/index.html` 與 .part 同步。測試跑的是建好的 `jelly/index.html`。
- `const BUILD` 在 `jelly/hub.js.part`。

## 三輪測試（遊戲改動必跑；效能單獨跑）
- **第一輪（0.22.0 起）**：把 `jelly/` 複製到 scratch，`python3 jelly/tools/ops/split.py <副本> 4`：照節拆開、排隊跑，約 25 分鐘；檢查一項都沒少，只有效能（第 10 節）要另外單獨跑。
  改完一處先只跑相關的節：`split.py <副本> 3 e 29 36`。整支跑的老方法：在 `jelly/` 裡兩支同時跑：
  `SKIP_PERF=1 node tools/test_islands.js <輸出夾>` 與 `node tools/test_edge.js <輸出夾>`。0.18.2 時是 islands 631、edge 338 項；0.19.0 是 islands 637、edge 340；0.20.0 是 islands 641、edge 340。
- **第二輪**：針對改動自己寫破壞測試（mutation）：在 scratch 副本故意弄壞一處，只跑相關的節，要看到紅；同批一定放一份沒改的對照組。
  加手機實點：Playwright `devices['Pixel 7']`（視窗高 839，點超過的座標等於沒點）。附截圖。
- **第三輪**：上面兩支各 3 份、6 支同時跑。⚠ 在 Claude Code 背景執行要把 timeout 設成 7200000：預設 30 分鐘上限會中途砍掉（0.16.0 第一次第三輪就這樣作廢）。
- **效能（islands 第 10 節）**：機器空的時候單獨跑，跟上一版交替 5 對 A/B。舊版用 `git worktree add <夾> <舊 commit>`。
  只跑某幾節：`node jelly/tools/ops/only.js jelly/tools/test_islands.js jelly/tools/_only_p.js 10`，再在 `jelly/` 裡 `node tools/_only_p.js <輸出夾>`。
  產生的 `_only*.js` 一定放在 `jelly/tools/`（測試用相對路徑），用完刪掉（已列入 .gitignore）。edge 選第 35 節會連第 36 節一起跑。
- 自己開 HTTP 伺服器用不固定的埠、綁 127.0.0.1，用完關掉。

## 擺關卡的工具
- 彈系：`node tools/design.js`；圈圈島／鏡子島／手牽手島：`node tools/loop_bot.js`；**漂漂島：`node tools/drift_solve.js`**（直接算，`PATCH='{"dr3":{"ink":400}}'` 試擺）。
- 看數字時先問「機器人贏在哪裡」：只靠等就 100% 的房間是漏洞（0.19.0 的教訓）。

## 效能鎖 PERF.lock（多個代理共用一台機器）
- 跑**任何**瀏覽器測試前，先看 `<scratchpad>/team/PERF.lock`；存在就等它消失。跑效能時自己建鎖（寫上誰、時間、pid），跑完刪掉。
- 0.16.0 期間雙方各違反一次，重疊時段的數字作廢、重跑。被 timeout 砍掉的測試會留下孤兒程序，重跑前用 `pgrep -af "test_islands|test_edge|headless_shell"` 確認，只停自己開的。

## 子代理與整合（AGENTS 第 4 節：一次只有一個人改遊戲檔）
- 子代理在 scratchpad 自己 clone 一份工作，交 patch（寫明 base sha）＋數字。主線 `git apply --3way` 整合，版本號整合時才定。
- 常見衝突都是「兩邊都要留」：BUILD 行、測試檔尾端新增的節、`history.md` 尾端 → `python3 jelly/tools/ops/resolve.py <檔> test|doc|<BUILD 值>`（一次只解一個衝突）。
- 機械性工作（跑測試、截圖、整理文件）的子代理可用 Sonnet 省額度；改遊戲程式的用 Opus。

## 上線
1. `git push -u origin <工作分支>`
2. `git fetch origin main -q && git merge-base --is-ancestor origin/main HEAD && git push origin HEAD:main`（會觸發 GitHub Pages 公開部署）
3. 查部署：`gh api "repos/davidform/goo-blaster/actions/runs?head_sha=<sha>"`。GitHub 端失敗（找不到 github-pages artifact）就開新 run：
   `gh api -X POST repos/davidform/goo-blaster/actions/workflows/pages.yml/dispatches -f ref=main`（不要重跑舊 run，會撞兩份 artifact）。
4. 線上比對：`curl -s "https://davidform.github.io/goo-blaster/jelly/?v=$RANDOM" | cmp - jelly/index.html`。
- itch.io 只放舊遊戲 GOO BLASTER，果凍彈彈不推 itch。

## GPT Astra（創意顧問）
- `python3 jelly/tools/ops/astra.py <提示檔> <輸出.json> [最多輸出 token]`。金鑰由雲端環境 goo-blaster 的 proxy 注入，腳本不帶金鑰。
- 每次呼叫自動追加 `jelly/tools/ops/astra_ledger.txt`（估算）；核准上限 US$4，超過要先問負責人。用完記得把帳檔一起 commit。

## Android（`native-jelly/`，0.18.0 起）
- 推到 `claude/**` 而且動到 `native-jelly/` 或那個 workflow → GitHub Actions 自動建 debug 安裝檔＋Android 16、15、14、13、12、11、8 模擬器測試（約 10 分鐘）。只改 `jelly/` 不會自動跑：到 Actions 頁手動按，或順手動一下 `native-jelly/`。
- 雲端容器連不到 Android SDK（dl.google.com）和 Artifacts 的下載主機，所以結果看執行紀錄：`gh api repos/davidform/goo-blaster/actions/jobs/<job id>/logs`；截圖拼圖以 base64 印在裡面（`B64:` 開頭的行，接起來解碼就是 JPG）。
- 模擬器紅了先讀紀錄和截圖，**不要當成「模擬器不穩」重跑了事**：2026-12-25 的返回鍵失靈就是 Android 14、13 輪流紅一次，查下去是真的 bug。
- 背景／前景行為不要用連著 Playwright 的頁面量（永遠當作在前景），用 `dumpsys audio`。
