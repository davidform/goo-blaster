# 果凍彈彈：隱私政策與商店資料草稿（2026-12-22）

**全部是草稿，還沒公開、沒送出。** 負責人看過之後：隱私政策放上公開網址，其餘貼進 Play Console。
聯絡信箱沿用 GOO BLASTER 隱私政策上已經公開的那一個。

## 1、2. 隱私政策（英文＋繁體中文）
正本是 [`jelly/privacy.html`](../../jelly/privacy.html)（同一頁兩種語言），**還沒公開**：負責人看過同意，這一版推上 `main` 之後，網址才會是 `https://davidform.github.io/goo-blaster/jelly/privacy.html`。公開那天把頁面上的日期改成當天。
遊戲裡也看得到（0.20.0，齒輪 → 隱私，11 種語言，只有文字、沒有對外連結）。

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
> • Collect stars to open new islands and earn hats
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
> • 收集星星，打開新的島、換新帽子
> • 沒有倒數計時，想試幾次都可以
>
> 給孩子玩，也給會看細節的爸媽：
> • 買一次就好，沒有廣告、沒有內購、沒有抽卡
> • 飛機上也能玩：App 連網路權限都沒有
> • 不用帳號，什麼都不蒐集
> • 11 種語言

⚠ 如果第一版只上英文＋繁中（待決定），「11 種語言」要改掉。

## 4. Play Console 問卷（照事實填的建議答案，由負責人送出）

| 題目 | 答案 | 依據 |
|---|---|---|
| 資料安全：有沒有蒐集或分享資料 | 沒有 | 沒有連網程式、沒有網路權限 |
| 廣告 | 沒有 | |
| App 內購買 | 沒有 | 付費下載 |
| 目標年齡層 | **負責人決定**（選到 13 歲以下就適用兒童與家庭類規定） | |
| 內容分級 | 沒有暴力、恐懼、賭博、使用者互動 | 碰到尖刺，果凍會噗一聲散開，馬上重來 |

## 5. 圖
- 圖示草稿：`native-jelly/icon/store-512.png`（用遊戲裡的英雄畫的）。
- 主圖 1024×500 和手機截圖 1080×1920（英文、繁中各 6 張）草稿：`store/`。截圖全部是真的遊戲畫面（進度是示範用的）；遊戲有改就重拍：`node native-jelly/tools/make_store.js <輸出夾>`。
- 平板（1600×2560，各 4 張）和摺疊機（打開 2106×2106、打開橫 2688×2016、合起來 1260×2016，各 1 張）也在 `store/`。重拍全部尺寸：同一個指令最後加 `big`（會多出橫的平板 2560×1600，每種 6 張）。
