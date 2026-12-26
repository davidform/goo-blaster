# 果凍彈彈：送審包（直接貼、直接照填）

寫於 2026-12-25，給負責人用。商店文案和圖在 [`04-store-draft.md`](04-store-draft.md)，操作步驟在 [`05-owner-guide.md`](05-owner-guide.md)。
**全部是草稿，還沒送出。** Play Console 只有你能登入，團隊看不到真正的題目。12/26 起團隊可以讀 Google 說明頁原文了；沒標「⚠」的是讀過原文的。
標「⚠ 摘要」＝只看到官方頁的搜尋摘要；標「⚠ 經驗」＝一般知識或別的開發者寫的，題目用字可能不同。**以你畫面上看到的為準，看到沒列的題目就截圖問團隊。**

## 0. 讓你電腦上的 Claude 幫你填（雲端的對話連不到你的 Chrome）
1. 在你平常用的電腦打開 Claude 桌面版，確認 Chrome 裝了「Claude in Chrome」擴充功能，而且已經登入 Play Console 的那個分頁開著。
2. 在桌面版開一個**新對話**，貼上這一段：

> 請用 Claude in Chrome 直接操作我已經登入的 Google Play Console 分頁，幫我填 Wobble Isles 的上架設定。
> 現況（2026-12-26）：帳號是個人帳戶，0 個應用程式，停在首頁。
> 先讀這兩份再動手，內容照它們填：
> https://github.com/davidform/goo-blaster/blob/claude/serene-curie-nrabez/design/jelly-fling/06-submission-pack.md
> https://github.com/davidform/goo-blaster/blob/claude/serene-curie-nrabez/design/jelly-fling/04-store-draft.md
> 順序：
> 1. 先不要碰首頁的「聲明交易商身分」。
> 2. 按「建立應用程式」：名稱 Wobble Isles、預設語言「英文（美國）」、類型「遊戲」、選「付費」。下面的聲明勾選框留給我自己勾，「建立應用程式」由我按。
> 3. 建好之後：商店設定、主要商店資訊（英文＋繁體中文）、應用程式內容問卷。每一頁填完先給我看，我說好才按「儲存」。
> 不要設定收款資料（商家帳戶）、不要設定價格：地址還沒處理好，一設定就可能公開我家地址。畫面如果一定要先設定才能往下，就停下來告訴我。
> 這些一律停下來問我，不要自己按：免費或付費、價格、銷售國家；同意任何條款或聲明（包括交易商身分）；付款資料、身分驗證、地址電話；簽章金鑰和密碼；上傳安裝檔；送審、發布；刪除任何東西。
> 畫面上的題目跟文件對不起來，就停下來問我，不要猜。

### 個人賣、又不公開家裡地址：怎麼走（12/26 讀了 Google 官方頁原文）
**負責人 12/26 決定（兩條都要守）：① 不開公司，用個人名義賣付費版。② 不公開家裡地址。**

**官方原文確定的事**
- 個人帳號可以賣付費 App（[帳號類型](https://support.google.com/googleplay/android-developer/answer/13634885?hl=en)）；台灣可以收款（[支援地區](https://support.google.com/googleplay/android-developer/answer/9306917?hl=en)）。
- 一收費，商店頁就**一定**顯示完整地址，跟交易商身分無關；地址取自付款資料（[官方頁](https://support.google.com/googleplay/android-developer/answer/13634081?hl=en)）。本名也會顯示。
- 付款資料的地址**可以改**，而且台灣個人的地址證明可以用**信用卡或銀行對帳單**、水電瓦斯網路帳單、保險單。姓名和地址要跟付款資料**完全一樣**，90 天內開的（[台灣文件清單](https://support.google.com/googleplay/android-developer/answer/15633622?hl=en&co=GENIE.CountryCode%3DTW)）。
- 要真實的實體地址，**不能用郵政信箱**（[官方頁](https://support.google.com/googleplay/android-developer/answer/7161426?hl=en)）。
- 交假的或改過的文件 → 帳號和 App 直接移除。

**所以走法是：租一個真的能收信的地址，把它變成你的通訊地址**
1. **先問 Google 客服**可不可以（提問稿在下面），回覆留著。官方頁沒寫商務中心行不行；同一頁還寫要「正式文件上的合法地址」，部落格多半說虛擬辦公室會被退件。**問到之前不要付錢租。**
2. 客服說可以 → 找商務中心，問清楚三件事：能不能只給**個人收信**（不登記公司）、有沒有個人名字的租約、地址能不能公開在商店頁。行情每月約 NT$1,000～2,500（業者報價，⚠ 摘要）。
3. 把一張信用卡或銀行帳戶的通訊地址改成那裡，等下一期對帳單。
4. Play Console → 管理帳戶 → 帳戶詳細資料 → 關於你 → 更新詳細資料，改成新地址，上傳對帳單。
5. **確認顯示的已經是新地址，才設定收款資料。** 收款資料也填同一個地址。

花費：一份實拿約 NT$76（以 1 美元＝NT$30、抽成 15% 估）→ 每月 1,000 元要賣 14 份、2,000 元要賣 27 份才打平。
客服說不行 → 這兩條在 Google Play 上就沒辦法同時做到，停下來再跟負責人談（還有免費試玩版、iPhone 版、itch.io 可以選）。

**給 Google 客服的提問稿**（Play Console 右上角「？」→ 聯絡支援；貼英文版比較快）

> Hello. I have a personal developer account in Taiwan and I plan to sell a paid app. I understand that my full address will be shown on Google Play. For my safety I do not want to show my home address. Can I use the address of a business centre that I rent in my own name, where I really receive my mail, as the address in my Google payments profile? I can send a bank or credit card statement with my full name and that address, issued within the last 90 days. If this is not accepted, what address options do individual sellers have?

> 中文意思：我是台灣的個人開發者，想賣付費 App。我知道完整地址會公開，為了安全不想公開住家地址。可不可以用我以自己名字承租、真的在收信的商務中心地址當付款資料的地址？我可以提供 90 天內、寫著我全名和那個地址的銀行或信用卡對帳單。如果不行，個人賣家還有什麼選擇？

### 首頁那張「請在 2027 年 2 月前聲明交易商身分」
這是法律聲明，**只能負責人自己決定、自己按**（[官方頁](https://support.google.com/googleplay/android-developer/answer/17594752?hl=en)）。
- **2027/2/1 前**一定要選，不管賣到哪裡；沒選可能不能更新，甚至全球下架。選了以後可以改。
- 官方頁原文：App **不在歐洲經濟區和英國上架，可以選「非交易商」**。在那裡賣付費 App，多半算交易商；故意填錯可能停權。
- 個人帳號選交易商，**電話也會公開**（2027/3/1 起，全世界都看得到）。
- **團隊建議：第一版不賣歐洲經濟區和英國，選「非交易商」** → 電話不公開。

**第一版另外建議先不賣**（[各國額外規定](https://support.google.com/googleplay/android-developer/answer/6223646?hl=en)）：日本（賣付費 App 要公開姓名、電話、地址）、巴西（要交更多證件，還有兒童 App 的新規定）、越南（線上遊戲可能要執照）。銷售國家由負責人決定。

### 現在可以做、不會公開任何東西的
建立應用程式（付費）、商店文字和圖、問卷。**還不能做：設定收款資料、定價、聲明交易商身分、送審。**
如果「建立應用程式」時跳出一定要先設定收款或先聲明，就停下來截圖。

### 沒有要走的做法（留著備查）
- 開一人有限公司（負責人不要）。登記行號：[Google 論壇](https://support.google.com/googleplay/android-developer/thread/291871118/what-document-can-be-used-to-verify-an-organization-of-a-sole-proprietor?hl=en)說獨資要用個人帳號（⚠ 摘要），錢花了地址一樣要公開。
- 免費試玩版：不會公開地址，但沒有收入；要用另一個 App 代號，因為免費過的 App 永遠不能改成付費（[官方頁](https://support.google.com/googleplay/android-developer/answer/6334373?hl=en)）。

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
