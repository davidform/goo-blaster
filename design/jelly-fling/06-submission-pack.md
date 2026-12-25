# 果凍彈彈：送審包（直接貼、直接照填）

寫於 2026-12-25，給負責人用。商店文案和圖在 [`04-store-draft.md`](04-store-draft.md)，操作步驟在 [`05-owner-guide.md`](05-owner-guide.md)。
**全部是草稿，還沒送出。** Play Console 只有你能登入，團隊看不到真正的題目；團隊的環境也連不到 Google 說明頁原文。
標「⚠ 摘要」＝只看到官方頁的搜尋摘要；標「⚠ 經驗」＝一般知識或別的開發者寫的，題目用字可能不同。**以你畫面上看到的為準，看到沒列的題目就截圖問團隊。**

## 0. 讓你電腦上的 Claude 幫你填（雲端的對話連不到你的 Chrome）
1. 在你平常用的電腦打開 Claude 桌面版，確認 Chrome 裝了「Claude in Chrome」擴充功能，而且已經登入 Play Console 的那個分頁開著。
2. 在桌面版開一個**新對話**，貼上這一段：

> 請用 Claude in Chrome 接手我已經開著的 Google Play Console 分頁，幫我填 Wobble Isles 的上架設定。
> 先讀這兩份再動手，內容照它們填：
> https://github.com/davidform/goo-blaster/blob/claude/serene-curie-nrabez/design/jelly-fling/06-submission-pack.md
> https://github.com/davidform/goo-blaster/blob/claude/serene-curie-nrabez/design/jelly-fling/04-store-draft.md
> 先告訴我分頁現在停在哪一步、還缺哪些，再一頁一頁填，每一頁填完先給我看，我說好才按「儲存」。
> 這些一律停下來問我，不要自己按：免費或付費、價格、銷售國家；同意任何條款或聲明；付款資料、身分驗證、地址電話；簽章金鑰和密碼；上傳安裝檔；送審、發布；刪除任何東西。
> 畫面上的題目跟文件對不起來，就截圖問我，不要猜。

## 1. 商店設定

| 欄位 | 填什麼 |
|---|---|
| 應用程式或遊戲 | 遊戲 |
| 類別 | 益智（Puzzle） |
| 標記（最多 5 個，⚠ 經驗） | 益智、休閒、離線、單人、可愛 → 選畫面上最接近的 |
| 價格 | 付費，US$2.99（**永遠不要先設免費**，之後改不回來） |
| 聯絡信箱 | 跟隱私權網頁上的同一個 |
| 網站 | 可以不填；要填就用 `https://davidform.github.io/goo-blaster/jelly/`（⚠ 那裡可以免費玩完整版，會影響付費意願 → 建議**先不填**） |
| 隱私權政策 | `https://davidform.github.io/goo-blaster/jelly/privacy.html` |

## 2. 版本資訊（What's new，上限 500 字）

**English**
> First release! 10 islands and 60 rooms of jelly-flinging fun. No ads, no in-app purchases, works offline.

**繁體中文**
> 第一版上架！10 座島、60 間關卡，把果凍彈進罐子。沒有廣告、沒有內購，離線就能玩。

## 3. 問卷逐題

### 應用程式內容（⚠ 經驗）
| 題目 | 答案 |
|---|---|
| 隱私權政策 | 貼上面的網址 |
| 應用程式存取權（需不需要登入才能看到全部內容） | 不需要，全部功能都能直接使用 |
| 廣告 | 沒有 |
| 新聞、政府、金融、健康類 App | 都不是 |
| 使用廣告 ID | 不使用 |

### 資料安全
| 題目 | 答案 | 為什麼可以這樣答 |
|---|---|---|
| 是否蒐集或分享必要的使用者資料類型 | 否 | App 沒有網路權限，資料送不出去。每次建置都在 Android 模擬器上檢查權限清單 |
| 備份碼算不算分享 | 不算 | 是玩家自己按「複製」，內容只有遊戲進度，App 不會傳送 |

### 內容分級（IARC 問卷，⚠ 經驗）
| 主題 | 答案 | 遊戲裡的事實 |
|---|---|---|
| 類別 | 遊戲 | |
| 暴力、血腥 | 沒有 | 果凍碰到糖果尖刺會「噗」一聲散開，可以馬上重來。沒有武器、打鬥、受傷或血 |
| 恐怖、驚嚇 | 沒有 | |
| 性、裸露 | 沒有 | |
| 粗話 | 沒有 | 遊戲文字有 11 種語言，9 種沒有母語者看過 |
| 酒、菸、藥物 | 沒有 | |
| 賭博、模擬賭博、隨機寶箱 | 沒有 | 造型照星星數固定拿，不抽 |
| 使用者互動、聊天、分享內容 | 沒有 | |
| 分享位置 | 沒有 | |
| 數位購買 | 沒有 | 只有下載時付一次錢 |

如果題目問得更細（例如「卡通角色會不會消失或受傷」），照上面的事實選，不要硬答「沒有」。

### 目標對象
**建議勾：6–8 歲、9–12 歲。先不要勾 5 歲以下。**
- 官方說明對 5 歲以下的建議是少用文字、大圖示，並提醒避免嚇人的內容和懲罰（⚠ 摘要，[官方頁](https://support.google.com/googleplay/android-developer/answer/9867159?hl=en)）。我們有「沒過關要重來」，說明也要看得懂字。
- 官方說只有真的適合每一個年齡層才複選。小孩試玩之後，如果 5 歲的孩子自己玩得起來，再加。
- 只要勾了 13 歲以下，就適用[兒童與家庭類規定](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en)。

| 兒童類規定在意的（⚠ 摘要） | 我們 |
|---|---|
| 廣告只能用認證過的 SDK | 沒有廣告 |
| 不能傳送廣告 ID、裝置序號，不能要求定位 | 不要求任何 Android 權限 |
| SDK 要適合兒童 | 只用 Capacitor（包裝用）和它的儲存外掛，都不連網 |
| 有社交功能要提醒網路安全 | 沒有社交功能 |
| 要有正確的隱私權政策 | 有，遊戲裡也看得到 |
| 付費下載的額外要求 | 兩次搜尋都沒有找到。**送審前請你打開官方頁，用「paid」搜尋一次** |

## 4. 封閉測試：找 12 個人（個人帳號才需要）
找 **15 位**，因為中途退出就要重算。他們要有 Android 手機和 Google 帳號，不用是遊戲玩家，家裡有 6～12 歲小孩最好。

**先自己試一組促銷代碼成功，再發這封信。**

**邀請文（繁中）**
> 嗨！我做了一款給小朋友玩的手機遊戲《果凍彈彈》，上架前 Google 要求找 12 個人試用 14 天，想請你幫忙。
>
> 要做的事：
> 1. 給我你手機上的 Google 帳號 email（只用來加進測試名單）
> 2. 點我傳給你的連結，按「成為測試人員」
> 3. 用我給你的代碼免費安裝
> 4. **14 天內不要退出測試、也不要移除**，中間有空就玩幾次
> 5. 最後回答 8 個小問題，大約 2 分鐘
>
> 遊戲沒有廣告、不用連網、不會蒐集任何資料。小朋友可以一起玩，但請不要傳小朋友的名字或照片給我。謝謝！

**Invitation (English)**
> Hi! I made a kids' game called Wobble Isles. Before it can launch, Google asks for 12 people to test it for 14 days. Could you help?
>
> 1. Send me the Google account email on your Android phone (only used for the tester list)
> 2. Open the link I send you and tap "Become a tester"
> 3. Install it for free with the code I give you
> 4. Please stay in the test and keep it installed for 14 days, and play a few times
> 5. Answer 8 short questions at the end (about 2 minutes)
>
> No ads, no internet needed, nothing collected. Kids are welcome to play, but please don't send me their names or photos. Thank you!

**回饋的 8 個問題**（貼成 Google 表單或直接用訊息問）
1. 你用哪一支手機？
2. 誰玩的？（大人／小孩，小孩只寫幾歲）
3. 第一次玩，多久才知道要「往後拉、放手」？
4. 玩到第幾座島、第幾間？有沒有卡住到不想玩？在哪一間？
5. 有沒有看不懂的地方？
6. 有沒有當掉、卡頓、沒聲音、進度不見？
7. 最喜歡和最不喜歡哪裡？
8. 如果沒有認識我，你會花 US$2.99 買嗎？為什麼？

**第 8 題最重要**：這是第一批「有沒有人願意付錢」的真實數據。請他們老實說，不會付也沒關係。

**記錄表**（留著，申請正式發布時要用）
| 測試者代號 | 加入日期 | 手機 | 回饋重點 | 我們改了什麼（版本） |
|---|---|---|---|---|
| A | | | | |

## 5. 滿 14 天後的申請
官方說會問三件事：測試過程、App 設計、是否準備好上架，也會請你摘要收到的回饋（⚠ 摘要，[官方頁](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)）。別的開發者說很在意「收到什麼回饋、因此改了什麼」（⚠ 經驗）。
**空格一定要填真的結果，不要編。** 把第 4 節的記錄表貼給團隊，團隊會幫你寫好。

| 會問的 | 草稿 |
|---|---|
| 怎麼找測試者 | 朋友與家人，＿＿ 位，其中 ＿＿ 位跟小孩一起玩 |
| 測試者怎麼使用 | 14 天內平均玩到第 ＿＿ 座島；最常卡住的是 ＿＿ |
| 收到什麼回饋 | ＿＿＿＿ |
| 改了什麼 | ＿＿＿＿（附版本號） |
| App 給誰用 | 6～12 歲的孩子和他們的家長。一次付費、沒有廣告、可以離線玩的益智遊戲 |
| 為什麼準備好了 | 60 間關卡都用自動測試真的過關；Android 模擬器上驗過安裝、存檔、返回鍵；測試者回報的問題已處理：＿＿ |
