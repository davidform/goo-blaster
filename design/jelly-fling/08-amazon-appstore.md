# Wobble Isles：Amazon 平板商店（個人賣家的第一站）

2026-12-27 讀的 Amazon 官方頁。這是專案負責人自己的文件；負責人在對話裡貼了這一頁的網址，就是要側邊面板的 Claude 照第 3 節填。
**負責人 12/27 決定：先開 Amazon 帳號。** 本名、地址、電話、密碼、證件、同意條款、銀行、報稅、價格、送審都由負責人自己填、自己按。

## 1. 為什麼先選這裡
負責人的條件：個人賣、不開公司、地址不公開。

| 商店 | 個人賣付費版會公開什麼 | 結論 |
|---|---|---|
| **Amazon Appstore（Fire 平板）** | 自己填的「對外顯示名稱」和客服 email、網站（[帳號說明](https://developer.amazon.com/docs/app-submission/manage-account-and-permissions.html)）。地址的用途只寫驗證、報稅、付款 | ✅ 先做。現有的 Android 版就能用 |
| Google Play | 本名＋完整地址，關不掉 | ⏸ 地址問題解決前不賣，只做內部測試 |
| App Store | 本名（[官方頁](https://developer.apple.com/help/account/membership/program-enrollment/)）；歐盟以交易商身分才要地址。每年 US$99 | ⏸ 要另外做 iPhone 版；App 裡還要放隱私權連結（審查規定 5.1.1），兒童類的對外連結要家長關卡（1.3） |
| 三星 Galaxy Store | 付費賣家的姓名、電話、地址（⚠ 搜尋摘要，沒讀到原文） | ❌ |
| Steam | 遊戲頁上的開發者名稱自己填；註冊要用本名（[官方頁](https://partner.steamgames.com/doc/gettingstarted/faq)）。每款 US$100 | ⏸ 電腦玩家不是這個遊戲的客人（推測） |

**Amazon 不好的地方（先講清楚）**
- 只有 Fire 平板用得到：Android 手機版的 Amazon 商店 2025-08-20 已經關了（⚠ 搜尋摘要）。客人比 Google Play 少很多（推測）。
- 分成：小型開發者方案 80%（[合約](https://developer.amazon.com/support/legal/da)）。美國的銷售，非美國人預設先扣 30% 稅（[官方頁](https://developer.amazon.com/docs/reports-promo/setup-tax.html)）；台灣跟美國沒有租稅協定可以降（沒有查證）。美國賣一份 US$2.99 → 大約拿 US$1.67；美國、加拿大以外大約 US$2.39。
- 收款：台灣的銀行能不能直接入帳，官方頁沒列名單，要在後台選銀行國家才看得到。不行就寄支票，或用電匯，每個站滿 US$100 才付（[官方頁](https://developer.amazon.com/docs/reports-promo/payments-understand.html)）。**這是最大的未知數，開帳號後第一件事就是看這個。**
- 沒在真的 Fire 平板上跑過。模擬器上**玩過的是 Android 12～16**；Fire OS 8 是 Android 11，但 Android 11 模擬器內建的瀏覽器核心太舊（83），只驗到「請更新」那一頁，**遊戲沒有在 Android 11 上跑過**（12/27 更正，之前寫成都過了）。六種 Fire 畫面尺寸用電腦瀏覽器看過，沒有超出畫面、沒有報錯。
  遊戲需要 87 版以上的核心。Fire 平板用亞馬遜自己的核心：Fire OS 8.3 的系統檔是 110 版（[封存清單](https://github.com/fireos-archive/fireos-archive)），一位開發者的平板是 150 版（[回報](https://github.com/Yigder/Prism/issues/968)）→ 應該夠新（⚠ 都是第三方資料，亞馬遜官方頁沒寫版本）。
- 官方頁沒有寫「在歐盟賣會不會公開個人資料」→ 第一版不賣歐洲經濟區和英國。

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
| Availability | 全選，再拿掉歐洲經濟區 30 國、英國、日本、巴西、越南（名單在 `07-side-panel-fill.md` 第 6 步） |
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
- [ ] 找一台真的 Fire 平板（或請有的人）裝起來玩一間
- [ ] 帳號的收款方式確認過
- [ ] 預覽頁上只看得到 DemjaStudio、客服信箱、網站，沒有本名和地址
- [ ] 遊戲裡的隱私文字寫「備份到 Google 帳號」，Fire 平板上不會發生（句子是「如果有開」，不算錯，之後可以改得更準）
- [ ] 網頁版要不要縮成試玩版（免費的完整版會影響賣）
- [ ] 台灣報稅：個人在網路上賣服務，每月不到 NT$50,000 一般不用辦稅籍登記（⚠ 搜尋摘要，不是專門講 App 的）；收入怎麼申報要問國稅局
