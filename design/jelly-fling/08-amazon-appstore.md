# Wobble Isles：Amazon 平板商店（個人賣家的第一站）

2026-12-27 讀的 Amazon 官方頁。這是專案負責人自己的文件；負責人在對話裡貼了這一頁的網址，就是要側邊面板的 Claude 照第 3 節填。
**負責人 12/27 決定：先開 Amazon 帳號。** 本名、地址、電話、密碼、證件、同意條款、銀行、報稅、價格、送審都由負責人自己填、自己按。

⛔ **2026-12-30 更正：先不要照這一頁做。** 12/27 建議先走 Amazon 時，漏查了一件事：Amazon 在 2026-10-08 用 Alexa 平板取代 Fire 平板。[官方問答](https://developer.amazon.com/docs/device-specs/alexa-tablet-devices-faq)原文：除非是 Amazon Kids+ 的 App，要上 Alexa 平板就得送 **Google Play**。
- 這一頁只碰得到**舊的 Fire 平板**，而且不會再出新的（停產、賣完庫存、舊機仍可用 Amazon 商店，都是新聞的搜尋摘要）。新的兒童平板也改用 Google Play（⚠ 搜尋摘要）。
- 80% 分成的條件：**2026-12-31 以前**已經在 Amazon 商店上架過 App（[官方頁](https://developer.amazon.com/docs/reports-promo/small-business-accelerator)，12/1 更新）→ 我們趕不上，可能只有 70%。下面寫的 80% 和每份實拿都要往下修。
- 建議：先確認有沒有人想玩，再決定要不要開帳號。以下留著備查。

## 1. 為什麼先選這裡
負責人的條件：個人賣、不開公司、地址不公開、**本名不公開**（12/29）。照這四個條件，App 商店裡只有這裡走得通（12/30 起也不建議，見上面）。

| 商店 | 個人賣付費版會公開什麼 | 結論 |
|---|---|---|
| **Amazon Appstore（Fire 平板）** | 自己填的「對外顯示名稱」和客服 email、網站（[帳號說明](https://developer.amazon.com/docs/app-submission/manage-account-and-permissions.html)）。地址的用途只寫驗證、報稅、付款。**12/28 實際看過商品頁**：美國站 5 個 App、英國站 5 個（有 US$1.00 和 US$2.99 的付費 App）→ 賣家寫的是**亞馬遜自己**（美國「Sold by: Amazon.com Services LLC」、英國「Amazon Media EU Sarl」），開發者那欄只有名稱、客服信箱、網站，**沒有地址、電話、本名** | ⛔ 12/30 更正：只剩舊 Fire 平板，見最上面 |
| Google Play | 本名＋完整地址，關不掉。地址可以是自己租來收信的（客服 12/29 說可以） | ⛔ 負責人 12/29 決定本名不公開 → 不做，免費版也不行 |
| App Store | 本名（[官方頁](https://developer.apple.com/help/account/membership/program-enrollment/)）；歐盟以交易商身分才要地址。每年 US$99 | ⏸ 要另外做 iPhone 版；App 裡還要放隱私權連結（審查規定 5.1.1），兒童類的對外連結要家長關卡（1.3） |
| 三星 Galaxy Store | 付費賣家的姓名、電話、地址（⚠ 搜尋摘要，沒讀到原文） | ❌ |
| Steam | 遊戲頁上的開發者名稱自己填；註冊要用本名（[官方頁](https://partner.steamgames.com/doc/gettingstarted/faq)）。每款 US$100 | ⏸ 電腦玩家不是這個遊戲的客人（推測） |

**Amazon 不好的地方（先講清楚）**
- 只有 Fire 平板用得到：Android 手機版的 Amazon 商店 2025-08-20 已經關了（⚠ 搜尋摘要）。客人比 Google Play 少很多（推測）。
- 分成：小型開發者方案 80%（[合約](https://developer.amazon.com/support/legal/da)）。美國的銷售，非美國人預設先扣 30% 稅（[官方頁](https://developer.amazon.com/docs/reports-promo/setup-tax.html)）；台灣跟美國沒有租稅協定可以降（沒有查證）。美國賣一份 US$2.99 → 大約拿 US$1.67；美國、加拿大以外大約 US$2.39。
- 收款：台灣的銀行能不能直接入帳，官方頁沒列名單，要在後台選銀行國家才看得到。不行就寄支票，或用電匯，每個站滿 US$100 才付（[官方頁](https://developer.amazon.com/docs/reports-promo/payments-understand.html)）。**這是最大的未知數，開帳號後第一件事就是看這個。**
- **沒在真的 Fire 平板上跑過。** 12/28 起，每次建置都會在「像 Fire 平板」的模擬器上真的玩：Android 11（Fire OS 8 那一版）、109 版瀏覽器核心、Fire 的螢幕大小、關掉 Google 服務，還有一台記憶體只有 2GB。結果在第 5 節。
  模擬器沒有的：亞馬遜自己的系統和核心、真的速度、真的喇叭、電池和溫度。
  遊戲需要 87 版以上的核心。Fire 平板用亞馬遜自己的核心：Fire OS 8.3 的系統檔是 110 版（[封存清單](https://github.com/fireos-archive/fireos-archive)），一位開發者的平板是 150 版（[回報](https://github.com/Yigder/Prism/issues/968)）→ 應該夠新（⚠ 都是第三方資料，亞馬遜官方頁沒寫版本）。
- 現在賣的 Fire 平板都是 Fire OS 8（[官方清單](https://developer.amazon.com/docs/device-specs/ft-identify-tablet-devices.html)）：Fire 7（2022，1024×600，記憶體 2GB）、HD 8（2022／2024，1280×800，3～4GB）、HD 10（2023，1920×1200，3GB）、Max 11（2023，2000×1200，4GB）。最弱的是 Fire 7，**記憶體 2GB 夠不夠、順不順只有真機知道**。
- 歐盟國家的商品頁還沒看過（只看過美國和英國）→ 第一版先不賣歐洲經濟區。看過德國站也沒有個人資料，再打開。

## 2. 開帳號（側邊面板帶路，負責人填個人資料，約 20 分鐘）
官方步驟：[帳號說明](https://developer.amazon.com/docs/app-submission/manage-account-and-permissions.html)。先準備：手機、能收信的 demjaholding@gmail.com、護照或身分證或駕照（[台灣這三種都收](https://developer.amazon.com/docs/app-submission/accepted-ids-verification.html)，要在有效期內、滿 18 歲）。

**側邊面板的規則**
- 可以做：開網頁、換頁、選國家和帳號類型、填下表左邊寫「面板」的欄位、告訴負責人現在該填哪一格。
- 不可以做：填或念出本名、地址、電話、密碼、驗證碼、證件、銀行、稅務；按同意合約；送出驗證。遇到就停下來，請負責人自己填，填好說「好了」再繼續。
- 畫面跟這裡不一樣：不要猜，停下來說看到什麼。

| 順序 | 畫面 | 誰做 | 填什麼 |
|---|---|---|---|
| 1 | <https://developer.amazon.com> → Sign In → Create your Amazon Developer account | 面板開頁面，負責人填 | 名字、信箱 demjaholding@gmail.com、自己想一個新密碼。**不要用平常買東西的 Amazon 帳號登入**：官方寫兩個帳號會綁在一起 |
| 2 | 信箱驗證碼、手機號碼 | 負責人 | 照畫面 |
| 3 | Full legal name | 負責人 | 跟證件上的英文名**完全一樣**，名和姓都要（用護照最不會錯：護照上就有英文名） |
| 4 | Primary email／Country | 面板 | demjaholding@gmail.com／Taiwan |
| 5 | Account type | 面板 | **Sole Proprietorship** |
| 6 | **Customer facing business name** | 面板填，負責人看過 | `DemjaStudio` ⚠ 商店上顯示的就是這個，按同意後自己不能改。**絕對不要填本名** |
| 7 | Mailing address、電話 | 負責人 | 真的地址。官方寫用在驗證、報稅、付款。有「在商店顯示」之類的選項都不要勾 |
| 8 | Amazon Developer Services Agreement → Agree and continue | 負責人 | 自己看過再決定 |
| 9 | 有「Verify Identity」的橫幅才做 | 負責人 | 上傳證件正反面，最多三次機會 |
| 10 | My Settings → Payments and Benefits → Do you plan to monetize apps? → Yes → 銀行所在地選 Taiwan | 面板 | **只看能不能選電子付款（EFT／wire）還是只有支票，不要存、不要填帳號**。把畫面上的選項列出來，這是決定要不要繼續的關鍵 |
| 11 | My Settings → Company Profile | 面板 | 只看哪些欄位標了會在商店顯示，列出欄位名稱，不要念內容 |

做完把第 10、11 步的結果告訴團隊。收款沒問題 → 銀行和報稅問卷由負責人自己填。

## 3. 側邊面板照這裡填
規則：可以自己填、換頁、存草稿。**不要做**：同意條款、銀行、報稅、證件、地址；按 Submit／送審；刪除東西。沒寫到的題目跳過，最後列出來問。

**新 App**：Add New App → Android（Fire OS）
| 欄位 | 填什麼 |
|---|---|
| App title | Wobble Isles |
| App category | Games → Puzzle |
| Language support | English、中文（繁體、簡體）、日、韓、德、法、西、義、葡、俄 |
| Customer support email | demjaholding@gmail.com |
| Customer support phone | 留空。**如果一定要填就停下來問** |
| Customer support website | https://davidform.github.io/goo-blaster/jelly/privacy.html |

Display title
```text
Wobble Isles
```
Short description
```text
Pull, let go, and fling the jelly into the jar. 60 rooms, no ads, fully offline.
```
Long description
```text
Pull back anywhere on the screen, let go, and watch the jelly fly!

10 islands, 60 hand-made rooms: windmills, candy doors, crumbly cookies, sugar pipes and more.
Draw loops around gummies on the loop islands.
Clear 4 rooms to open the next island, collect stars to earn new looks.
No timers. Try again as often as you like.

Made for kids, and for parents who read the small print:
Pay once. No ads, no in-app purchases, no loot boxes.
Works on a plane: no connection needed.
No account, nothing collected.
11 languages.
```
Product feature bullets
```text
60 hand-made rooms on 10 candy islands
Pay once: no ads, no in-app purchases, no loot boxes
Plays fully offline, great for trips
No account and nothing collected
11 languages
```
Keywords
```text
puzzle, physics, kids, jelly, offline, no ads, slingshot, family
```

**圖**（資料夾 `store-amazon`，Fire Tablet 分頁）：`01` 小圖示、`02` 大圖示、`03` Promotional Image、`04`～`09` 截圖照順序。Fire TV 分頁不用。

**Pricing and Availability**（負責人說「可以」才存）
| 欄位 | 填什麼 |
|---|---|
| Pricing | Paid，2.99 USD，其他國家讓 Amazon 換算。⚠ 預設是 Free，一定要改 |
| Availability | 全選，再拿掉歐洲經濟區 30 國、日本、巴西、越南（名單在 `07-side-panel-fill.md` 第 6 步）。英國可以賣：那份名單是給 Google Play 的，亞馬遜英國站看過，不顯示個人資料 |
| Target audience | 6–8 歲和 9–12 歲那幾格；年齡分法不一樣就停下來問 |

**Policy and Compliance**
| 題目 | 答案 |
|---|---|
| 暴力、性、藥物酒菸、賭博、定位、使用者內容 | 都沒有。Cartoon violence：卡通果凍碰到糖果尖刺會「噗」一聲散開、馬上重來，沒有武器和打鬥 → 有「輕微」就選輕微 |
| Collect or transfer user data | No |
| 有問到 AI 內容 | 先不選，列出來問 |

**Release**
- 檔案：負責人簽好的 `-signed.aab`（跟 Play 同一個，簽名步驟在 `05-owner-guide.md` 第 4 節）。Amazon 會換成自己的簽名。
- 裝置：**只勾 Fire OS 8 以上的平板**（Android 11 起），不勾 Fire TV（要用手指拉，電視不能玩）。更舊的平板核心可能不夠新，會停在「請更新」那一頁，而且上面寫的是 Play 商店，Fire 平板沒有。
- Apply Amazon DRM：No（要保證離線能玩；代價是比較容易被複製）。

## 4. 送審前團隊要再看的
- [x] 像 Fire 平板的模擬器上照審查標準做一遍（第 5 節，12/28）
- [ ] 找一台真的 Fire 平板（或請有的人）裝起來玩 15 分鐘（第 5 節剩的三個 ❓）
- [ ] 帳號的收款方式確認過
- [ ] 送審前在預覽頁再確認一次：只看得到 DemjaStudio、客服信箱、網站（別人的商品頁 12/28 看過，都只有這些）
- [ ] 遊戲裡的隱私文字寫「備份到 Google 帳號」，Fire 平板上不會發生（句子是「如果有開」，不算錯，之後可以改得更準）
- [ ] 網頁版要不要縮成試玩版（免費的完整版會影響賣）
- [ ] 台灣報稅：個人在網路上賣服務，每月不到 NT$50,000 一般不用辦稅籍登記（⚠ 搜尋摘要，不是專門講 App 的）；收入怎麼申報要問國稅局

## 5. 亞馬遜的審查標準，逐條對照（12/28）
官方頁：[Test Criteria](https://developer.amazon.com/docs/app-testing/test-criteria.html)（2026-12-11 版，平板的部分）。送審時亞馬遜會照這個測。✅＝在模擬器上真的做過（最後一次：執行 52326900726，21 台全過），工具 `native-jelly/tools/test_store_rules.js`、`test_device.js`、`test_screens.js`。

| 編號 | 他們會做什麼 | 我們 |
|---|---|---|
| 第 1 組 | 不能用平板沒有的功能和權限 | ✅ 一個權限都沒要 |
| 2.1、2.2、2.31 | 裝得起來、打得開、15 秒內 | ✅ 裝 0.4～4.1 秒、打開 2.2～4.6 秒 |
| 2.3、2.21 | 全螢幕、鋪滿 | ✅ |
| 2.6、2.11 | 返回鍵：回上一頁，在首頁按一次離開，不會卡住 | ✅ 冷開機 10 次 10 次 |
| 2.7、2.30、3.13 | 按首頁鍵 2 秒內離開，聲音要停 | ✅ 0.2 秒內離開，聲音 2～4 秒內停（量的時間包含工具自己的延遲）；再打開還在同一間 |
| 2.9 | 拉下設定列再收起來 | ✅ 還在同一間 |
| 2.12 | 玩到一半按電源鍵睡著，再醒來 | ✅ 睡著沒聲音，醒來還在同一間 |
| 2.15～2.17、2.38 | 亂按不會關掉、不會卡死、紀錄裡沒有錯誤 | ✅ 亂點亂拉 3000 下，沒關掉、星星還在 |
| 2.22 | 音量和靜音真的有用 | ✅ 電腦瀏覽器上驗過（edge 測試） |
| 2.24、2.33 | 轉方向：畫面跟著排好，按鈕都在；系統鎖住方向就不轉 | ✅ 來回 3 次 |
| 2.29、2.32 | 移除乾淨、快 | ✅ 約 1 秒內 |
| 3.2 | 商店寫的功能遊戲裡都要有 | ✅ 60 間、10 座島、11 種語言、不用網路，`check_store.py` 和測試有核對 |
| 3.7、3.8 | 關掉再開、裝新版，紀錄都在 | ✅ |
| 3.10 | 不能像把手機畫面放大；按鈕夠大 | ✅ 平板有自己的排版，四種 Fire 螢幕直橫都看過 |
| 3.15 | 圖示和截圖尺寸、不變形 | ✅ `check_store.py` |
| 2.14 | 不要長時間低於每秒 25 張 | ❓ 模擬器用電腦硬算畫面，量不準，要真機 |
| 2.34、2.35 | 不吃電；玩一小時不能燙到 40 度 | ❓ 要真機 |
| 2.8、2.20、2.23、2.25～2.28、3.4、3.9 | 搜尋鍵、外部連結、輸入框、社群登入、簡訊、寄信 | 沒有這些功能 |

只差三個 ❓，都要真的平板。最省事的：向有 Fire 平板的人借 15 分鐘，照 `05-owner-guide.md` 的試玩單玩一次；沒有的話，送審後亞馬遜的人會測，不過就退回來改，不會罰（推測）。
