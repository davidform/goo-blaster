# 果凍彈彈：送審包（直接貼、直接照填）

寫於 2026-12-25，給負責人用。商店文案和圖在 [`04-store-draft.md`](04-store-draft.md)，操作步驟在 [`05-owner-guide.md`](05-owner-guide.md)。
**全部是草稿，還沒送出。** Play Console 只有你能登入，團隊看不到真正的題目。12/26 起團隊可以讀 Google 說明頁原文了；沒標「⚠」的是讀過原文的。
12/26 逐條對過官方原文。標「⚠ 摘要」＝只看到搜尋摘要；標「⚠ 經驗」＝一般知識或別的開發者寫的，題目用字可能不同。**以你畫面上看到的為準，看到沒列的題目就截圖問團隊。**

## 0. 讓 Claude 直接在你的 Chrome 裡填
**最簡單：Chrome 的側邊面板**（12/26 讀了[官方說明](https://support.claude.com/en/articles/12012173-getting-started-with-claude-in-chrome)；要付費方案、電腦版 Google Chrome，不用開桌面版、也不用 Remote Control）
1. Chrome 線上應用程式商店裝 [Claude 擴充功能](https://chromewebstore.google.com/detail/claude/fcoeoabgfenejglbffodgkkbkcdhcgfn)，用你的 Claude 帳號登入，按拼圖圖示旁的圖釘把它固定在工具列。
2. 打開 Play Console 的分頁，按工具列上的 Claude 圖示 → 右邊跑出面板。
3. App 已經建立、還是草稿（存檔不會公開，也不會自動送審）→ 面板輸入框的模式可以選「**Auto**」，不用每一步核准。改到價格、收款、送審之前換回「Manual」。
   **一次填完全部**：讓它讀 [`07-side-panel-fill.md`](07-side-panel-fill.md)（每一格的內容和不能做的事都在裡面）。下面第 4 點是舊的、一頁一頁填的做法。
4. 貼上這一段：

> 請用 Claude in Chrome 直接操作我已經登入的 Google Play Console 分頁，幫我填 Wobble Isles 的上架設定。
> 現況（2026-12-26）：帳號是個人帳戶，0 個應用程式，停在首頁。
> 先讀這兩份再動手，內容照它們填：
> https://github.com/davidform/goo-blaster/blob/claude/serene-curie-nrabez/design/jelly-fling/06-submission-pack.md
> https://github.com/davidform/goo-blaster/blob/claude/serene-curie-nrabez/design/jelly-fling/04-store-draft.md
> 順序：
> 1. 先不要碰首頁的「聲明交易商身分」。
> 2. 打開「建立應用程式」：名稱 Wobble Isles、套件名稱 com.demjastudio.wobbleisles、預設語言「英文（美國）」、類型「遊戲」、選「付費」、聯絡 email 用隱私權網頁上的那個（會公開）。套件名稱永遠不能改，填完請唸給我聽，讓我核對。下面的三個聲明留給我自己勾，「建立應用程式」由我按。
> 3. 建好之後：商店設定、主要商店資訊（英文＋繁體中文）、應用程式內容問卷。每一頁填完先給我看，我說好才按「儲存」。
> 4. 圖在我下載的 wobble-isles-store-images.zip 裡（先解壓縮），檔名開頭 en 是英文、zh-Hant 是繁體中文。你如果不能上傳檔案，就告訴我哪一格放哪一張，我自己拖進去。每張圖的替代文字在 04 那一份。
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

**12/27 負責人決定：付款資料裡現在的地址（不是住家）也不公開 → 不定價、不送審，回到下面的租地址走法。** 換好新地址之後、定價之前要核對三件事：
1. 商店頁顯示的是**跟開發人員帳戶連結的那一份**付款資料，也就是「帳戶詳細資料 → 關於你」那一頁的地址（[官方頁](https://support.google.com/googleplay/android-developer/answer/13634081?hl=en)）。收款可以用另一份（[官方頁](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en)），所以兩邊都要看，不能只看收款那一份。
2. 帳戶的身分驗證已經通過。沒過的話要交證明文件，姓名和地址要跟付款資料一樣。
3. 負責人說新地址可以給所有人看到（會跟本名一起顯示）。
三件都過 → `07-side-panel-fill.md` 第 6 步定價。
⚠ **本名躲不掉**：個人帳號就算是免費 App，也會顯示法定姓名、國家和 email（[官方頁](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en)）。負責人能不能接受本名公開，還沒回答。
⚠ 內部測試的頁面會不會讓測試者看到地址，官方沒寫 → 第一次只加負責人自己的帳號，看過頁面再加別人。

**走法：租一個真的能收信的地址，把它變成你的通訊地址**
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
⚠ 建立時就要填**套件名稱**，[官方頁](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en)說永遠不能改、不能刪、不能重用。負責人 12/26 定案 `com.demjastudio.wobbleisles`，安裝檔也是用這個。
**內部測試也可以先開**（不用等地址；最多 100 人、付費 App 免費裝）：簽名和上傳的步驟在 `05-owner-guide.md` 第 4 節。**封閉測試不行**：要先完成所有設定，包括收款和定價。

### 不公開地址的話，能賣的地方比較（12/27 查）
**結論：先賣 Amazon 平板商店**，完整比較、步驟和填寫單在 [`08-amazon-appstore.md`](08-amazon-appstore.md)。下面是另外三家。
| | 會公開什麼 | 花費 | 還缺什麼 |
|---|---|---|---|
| **Google Play 付費版** | 本名＋完整地址（可以是租來收信的地址，⚠ Google 收不收還沒問到） | 租地址每月約 NT$1,000～2,500（業者報價） | 客服答覆、換地址、12 人測 14 天 |
| **App Store（iPhone／iPad）付費版** | 本名（[官方頁](https://developer.apple.com/help/account/membership/program-enrollment/)）。地址只有在歐盟以交易商身分販售才要公開（[官方頁](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)），不賣歐盟就不用 | 每年 US$99 | iPhone 外殼還沒做；要一台 iPhone 或 iPad 試玩；兒童類規定、台灣收款和報稅還沒查 |
| **itch.io** | 選「由 itch.io 代收」時，賣家是 itch.io（⚠ 搜尋摘要；賣家姓名會不會顯示沒查到） | 不用月費 | 目前規定是果凍彈彈不放 itch（02 的規定），要負責人改；收入多半很少（推測） |

本名也不能公開的話：Google 個人帳號（連免費版都會顯示本名）和 App Store 個人帳號都不行，只剩 itch.io 或開公司。

### 沒有要走的做法（留著備查）
- 開一人有限公司（負責人不要）。登記行號：[Google 論壇](https://support.google.com/googleplay/android-developer/thread/291871118/what-document-can-be-used-to-verify-an-organization-of-a-sole-proprietor?hl=en)說獨資要用個人帳號（⚠ 摘要），錢花了地址一樣要公開。
- 免費試玩版：不會公開地址，但沒有收入；要用另一個 App 代號，因為免費過的 App 永遠不能改成付費（[官方頁](https://support.google.com/googleplay/android-developer/answer/6334373?hl=en)）。

## 1. 商店設定

| 欄位 | 填什麼 |
|---|---|
| 應用程式或遊戲 | 遊戲 |
| 類別 | **解謎**（Puzzle）。中文選單的「益智」是問答類 Trivia（官方頁中英文清單對過） |
| 標記（最多 5 個，[官方頁](https://support.google.com/googleplay/android-developer/answer/9859673?hl=en)） | 先看畫面上「建議的標記」。要選「不認識這款遊戲的人一看就懂」的：解謎、休閒、物理這一類，不確定就少選 |
| 價格 | 付費，US$2.99（**永遠不要先設免費**，之後改不回來） |
| 聯絡信箱 | 跟隱私權網頁上的同一個（必填，會公開） |
| 電話 | **留空**（填了就會公開在商店頁，[官方頁](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en)） |
| 網站 | 可以不填；要填就用 `https://davidform.github.io/goo-blaster/jelly/`（⚠ 那裡可以免費玩完整版，會影響付費意願 → 建議**先不填**） |
| 隱私權政策 | `https://davidform.github.io/goo-blaster/jelly/privacy.html` |

## 2. 版本資訊（What's new，上限 500 字）

**English**
> First release! 10 islands and 60 rooms of jelly-flinging fun. No ads, no in-app purchases, works offline.

**繁體中文**
> 第一版上架！10 座島、60 間關卡，把果凍彈進罐子。沒有廣告、沒有內購，離線就能玩。

## 3. 問卷逐題

### 應用程式內容
| 題目 | 答案 |
|---|---|
| 隱私權政策 | 貼上面的網址 |
| 登入詳細資料（以前叫「應用程式存取權」） | 不需要登入，全部功能都能直接使用 |
| 廣告 | 沒有 |
| 新聞、政府、金融、健康類 App | 都不是 |
| 使用廣告 ID | 不使用（安裝檔裡沒有 `AD_ID` 權限；兒童類規定也不准要） |

填的順序有規定：**先**填廣告、登入詳細資料、隱私權政策（實際畫面還要先完成內容分級，不然 13 歲以下不能勾），**才能**填目標對象（[官方頁](https://support.google.com/googleplay/android-developer/answer/9867159?hl=en)）。

### AI 素材聲明（商店資訊的儲存頁，12/26 畫面上看到的）
[官方頁](https://support.google.com/googleplay/android-developer/answer/17262077?hl=en)：法規要求 AI 生成或編輯的圖片、影片「在特定情況下」要標示；每張圖分開申報，由開發者自己判斷；標了之後商店會顯示 AI 標籤，以後可以在素材資源庫取消。沒有寫「AI 寫程式畫的圖」算不算。
事實：沒有用 AI 生圖工具，截圖是真的遊戲畫面；但美術、圖示、主圖都是 Claude 寫程式畫的。**團隊建議照實標示**，最後由負責人決定。

### 資料安全
| 題目 | 答案 | 為什麼可以這樣答 |
|---|---|---|
| 是否蒐集或分享必要的使用者資料類型 | 否 | 官方定義「蒐集」＝把資料傳出裝置（[官方頁](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)）。App 沒有網路權限，資料送不出去。每次建置都在 Android 模擬器上檢查權限清單 |
| 備份碼算不算分享 | 不算 | 官方原文：玩家自己主動做、也知道會傳出去的，不用申報。我們是玩家自己按「複製」，內容只有遊戲進度 |
| Android 自動備份算不算 | 不算（推測，官方頁最接近的一題是「玩家自己存到雲端硬碟，App 看不到內容，不用申報」） | 那是手機系統存到玩家自己的 Google 帳號，我們看不到。隱私權網頁有寫 |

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
- 官方對每個年齡層的寫法（[官方頁](https://support.google.com/googleplay/android-developer/answer/9867159?hl=en)）：
  - **6–8 歲適合**：少用文字、失敗時給正面回饋、收集角色、開關卡。→ 我們都有。
  - **9–12 歲適合**：動腦或空間的解題，不要太單調。→ 果凍的彈道、機關。
  - **5 歲以下不適合**：要快速反應、細微動作、有失敗懲罰。→ 我們有「沒過關要重來」，所以先不勾。
- 官方說只有真的適合每一個年齡層才複選。小孩試玩之後，如果 5 歲的孩子自己玩得起來，再加。
- 「商店曝光」會問要不要參加「老師推薦（Teacher Approved）」：可以勾，官方說不保證選上。
- 只要勾了 13 歲以下，就適用[兒童與家庭類規定](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en)。

| 兒童類規定在意的（讀過原文） | 我們 |
|---|---|
| 廣告只能用認證過的 SDK | 沒有廣告 |
| 不能傳送廣告 ID、裝置序號，不能要求定位 | 不要求任何 Android 權限 |
| SDK 要適合兒童 | 只用 Capacitor（包裝用）和它的儲存外掛，都不連網 |
| 有社交功能要提醒網路安全 | 沒有社交功能 |
| 要有正確的隱私權政策 | 有，遊戲裡也看得到 |
| **App 不能只是把網站包起來** | 遊戲整個放在 App 裡，不開任何網站，飛航模式也能玩（下面有說明稿） |
| 付費下載的額外要求 | 沒有。原文只管廣告、內購和誤導性的收費 |

**如果審查說我們「只是把網站包起來」，貼這段**（也可以先放在「登入詳細資料」的其他說明）
> Wobble Isles is a complete game bundled inside the app. All 60 rooms, art and sound are in the package. It does not load any website, does not request the INTERNET permission, and works fully in airplane mode. It also uses native storage for progress and the Android back button.

> 中文意思：整款遊戲都裝在 App 裡，不載入任何網站、沒有網路權限、飛航模式也能玩；進度存在手機的原生儲存，也支援 Android 返回鍵。

## 4. 封閉測試：找 12 個人（個人帳號才需要）
⛔ 要等地址、收款、定價都處理好才能開始。**這 12 個人不要先加進內部測試**：加入內部測試的人收不到封閉測試，要先退出。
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
下面是[官方頁](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)列的題目。送出後通常 7 天內回覆；測試者不到 12 位、或沒什麼人在玩，會要求繼續測。
**空格一定要填真的結果，不要編。** 把第 4 節的記錄表貼給團隊，團隊會幫你寫好。

| 會問的 | 草稿 |
|---|---|
| 找測試者容不容易（選項） | 照實選 |
| 測試者有沒有用到所有功能 | 14 天內平均玩到第 ＿＿ 座島，＿＿ 位玩過圈圈型和彈系兩種玩法；最常卡住的是 ＿＿ |
| 他們的玩法跟真正的玩家像不像，哪裡不一樣 | ＿＿ 位跟小孩一起玩，跟真正的玩家一樣；其他是大人自己玩，進度比小孩快（照實改） |
| 收到什麼回饋、怎麼收集的 | 用 8 題問卷（訊息或 Google 表單）；重點是 ＿＿＿＿ |
| 給誰玩，越具體越好 | 6～12 歲的孩子，和想找「沒有廣告、買一次就好」遊戲的家長 |
| 這款遊戲特別在哪裡 | 往後拉、放手就能玩；10 座島各有自己的機關（風扇、糖果門、會碎的餅乾、糖管、鏡子……）；完全離線、沒有廣告和內購 |
| 第一年預估安裝數（選範圍） | 選最低的那一格。這題不公開，也不影響審查 |
| 根據測試改了什麼 | ＿＿＿＿（附版本號） |
| 怎麼判斷可以上架了 | 60 間關卡都用自動測試真的過關；Android 11～16 模擬器上玩過（瀏覽器核心太舊的只驗到「請更新瀏覽器核心」那一頁）；真手機玩過；測試者回報的問題已處理：＿＿ |