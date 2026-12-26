# 果凍彈彈：隱私政策與商店資料草稿（2026-12-22）

**商店文案、問卷、圖都是草稿，還沒送出**，負責人看過之後貼進 Play Console。隱私權網頁 12/23 已公開。
聯絡信箱＝`jelly/privacy.html` 上的那一個（負責人 12/26 換過；遊戲裡 11 種語言同一個）。GOO BLASTER 的隱私政策還是舊信箱。

## 1、2. 隱私政策（英文＋繁體中文）
正本是 [`jelly/privacy.html`](../../jelly/privacy.html)（同一頁兩種語言），負責人 12/23 同意公開：<https://davidform.github.io/goo-blaster/jelly/privacy.html>。以後內容有改，頁面上的日期也要改。
遊戲裡也看得到（0.20.0，齒輪 → 隱私權政策，11 種語言，只有文字、沒有對外連結）。

每一句都對過程式（2026-12-22）：原始碼沒有任何連網呼叫；安裝檔在 Android 16 模擬器上列出的權限只有 App 自己內部用的一個（`DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`）；存檔的鍵是 `jfgame.*`。

## 3. 商店文案

| 欄位（Play 上限） | English | 繁體中文 |
|---|---|---|
| 名稱（30 字） | Wobble Isles | 果凍彈彈 |
| 簡短說明（80 字） | Pull, let go, and fling the jelly into the jar. 60 rooms, no ads, fully offline. | 往後拉、放手，把果凍彈進罐子！60 間關卡，沒有廣告，完全離線。 |

**Full description (English)**
> Pull back anywhere on the screen, let go, and watch the jelly fly!
>
> • 10 islands, 60 hand-made rooms: windmills, candy doors, crumbly cookies, sugar pipes and more
> • Draw loops around gummies on the loop islands
> • Clear 4 rooms to open the next island, collect stars to earn new looks
> • No timers. Try again as often as you like
>
> Made for kids, and for parents who read the small print:
> • Pay once. No ads, no in-app purchases, no loot boxes
> • Works on a plane: the app does not even ask for network access
> • No account, nothing collected
> • 11 languages

**完整說明（繁中）**
> 在畫面上任何地方往後拉，放手，果凍就飛出去！
>
> • 10 座島、60 間手工關卡：風扇、糖果門、一踩就碎的餅乾、糖果水管……
> • 圈圈島用手指畫圈，把軟糖圈起來
> • 過 4 間就打開下一座島，收集星星換新造型
> • 沒有倒數計時，想試幾次都可以
>
> 給孩子玩，也給會看細節的爸媽：
> • 買一次就好，沒有廣告、沒有內購、沒有抽卡
> • 飛機上也能玩：App 連網路權限都沒有
> • 不用帳號，什麼都不蒐集
> • 11 種語言

⚠ 如果第一版只上英文＋繁中（待決定），「11 種語言」要改掉。

## 4. Play Console 問卷（由負責人送出）
**逐題答案、版本資訊、測試者邀請信、回饋題目都在 [`06-submission-pack.md`](06-submission-pack.md)**，下面只是摘要。

| 題目 | 答案 | 依據 |
|---|---|---|
| 資料安全：有沒有蒐集或分享資料 | 沒有 | 沒有連網程式、沒有網路權限 |
| 廣告 | 沒有 | |
| App 內購買 | 沒有 | 付費下載 |
| 目標年齡層 | 建議 6–8、9–12 歲，先不勾 5 歲以下（**負責人決定**；選到 13 歲以下就適用兒童與家庭類規定） | 官方寫 5 歲以下不適合有失敗懲罰、要快速反應的遊戲；我們有「沒過關要重來」 |
| 內容分級 | 沒有暴力、恐懼、賭博、使用者互動 | 碰到尖刺，果凍會噗一聲散開，然後讓玩家選「重新開始」或「回地圖」 |

## 5. 圖
- 圖示草稿：`native-jelly/icon/store-512.png`（用遊戲裡的英雄畫的）。
- 主圖 1024×500 和手機截圖 1080×1920（英文、繁中各 6 張）草稿：`store/`。截圖全部是真的遊戲畫面（進度是示範用的）；遊戲有改就重拍：`node native-jelly/tools/make_store.js <輸出夾>`。
- 平板（**1440×2560**，各 4 張）和摺疊機（打開 2106×2106、打開橫 2688×2016、合起來 1260×2016，各 1 張）也在 `store/`。重拍全部尺寸：同一個指令最後加 `big`（會多出橫的平板，每種 6 張）；前面加 `ONLY=tablet-portrait` 或 `ONLY=fold` 可以分開同時跑。
- 12/26 全部用 0.28.0 的畫面重拍。平板原本是 1600×2560（10:16），[官方規格](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en)要 9:16、每邊 1080～7680，已改正。改圖或改文案後跑 `python3 native-jelly/tools/check_store.py`，會檢查比例、大小、字數。

### 每張圖的替代文字（給看不到圖的人聽的，每則 140 字以內）
上傳圖之後點那張圖就能填。平板、摺疊機的同名圖用同一句。

| 圖 | English | 繁體中文 |
|---|---|---|
| `feature-1024x500` | A smiling jelly with a crown, about to fly past three stars into a jam jar. | 戴著皇冠的微笑果凍，準備飛過三顆星星、跳進果醬罐。 |
| `1-map` | The island map: ten candy islands joined by a dotted path, with six rooms to pick from. | 島嶼地圖：糖果小島用虛線連在一起，下面可以選六間房間。 |
| `2-fling` | Pulling back to aim: dots show where the jelly will fly, with stars and a jar above. | 往後拉瞄準：一排小點顯示果凍會飛到哪裡，上面有星星和罐子。 |
| `3-loop` | Drawing a loop around three gummies on Loop Island. | 在圈圈島用手指畫一圈，把三顆軟糖圈起來。 |
| `4-door` | A striped candy door blocks the way to the jar; an orange switch opens it. | 條紋糖果門擋住罐子，碰到橘色開關就會打開。 |
| `5-cookie` | A wall of crumbly cookie stands between the jelly and the jar. | 果凍和罐子中間，隔著一道會碎掉的餅乾牆。 |
| `6-wind` | Wind from a fan carries the jelly up and over a tall wall. | 風扇的風把果凍往上吹，飛過高高的牆。 |
