# 果凍彈彈：可以上架了嗎？（2026-12-22，12-25 更新）

負責人問：「遊戲做到什麼程度可以上架賺錢？如果可以就停下來告訴我，不行就繼續運作。」

**結論：還不能，但只差「人」和「手續」了。** 遊戲內容夠了，App 也包好、在 Android 11～16 的模擬器上真的玩過；缺的是真手機、真的小孩、還有上架手續。下面每一項都是 12/22 實際查過的，推測會標明。

## 什麼叫「可以上架」（全部打勾才算）

| # | 條件 | 現在 | 誰做 |
|---|---|---|---|
| 1 | 內容夠賣：10 座島、60 間、每間都過得了 | ✅ 測試照三星路線真的打過每一間；12/25 負責人在真手機上拿到 180／180 | — |
| 2 | 11 種語言版面不破、漏翻抓得到 | ✅ | — |
| 3 | 進度不會不見：App 裡存進原生儲存 | ✅ 0.17.0、0.18.2；Android 11～16 模擬器上真的刪掉 localStorage，星星救回來了 | 團隊 |
| 4 | Android 外殼：自己的 appId、名字、圖示、返回鍵 | 🔨 `native-jelly/` 做好了：返回鍵（12-25 修好「有時整場按了沒反應」）、全螢幕、不要任何權限；appId 暫定、圖示是草稿 | 團隊（appId 要負責人點頭） |
| 5 | 安裝檔（APK／AAB）建得出來，而且裡面的遊戲＝repo 那一份 | ✅ 測試用 APK、沒簽名的正式版 AAB 都由 GitHub Actions 自動建（逐位元組相同）；正式版用丟棄的金鑰簽過、裝到 Android 16 玩過。只差負責人用自己的金鑰簽名（`native-jelly/tools/sign-release.ps1`，在 Windows 上驗過） | 負責人（約 10 分鐘） |
| 6 | 真手機玩過：聲音、存檔、順不順、關掉再開 | ❌ 模擬器過了，真手機還沒 | 負責人（約 15 分鐘，安裝檔已經有了） |
| 7 | 小孩試玩：第 1 間會不會玩、會不會卡在某座島的前 4 間 | ❌ 從來沒有。0.26.0 先用機器人量過，把前 4 間裡最難的兩間修好（彈彈島第 3 間、糖果門島第 4 間）；機器人不能代替小孩 | 負責人 |
| 8 | 隱私政策寫到這款遊戲，商店頁和 App 裡都看得到 | ✅ [公開網頁](https://davidform.github.io/goo-blaster/jelly/privacy.html)（負責人 12/23 同意公開）；遊戲裡 0.20.0（齒輪 → 隱私，11 種語言） | — |
| 9 | 商店素材：圖示、主圖、截圖（手機、平板、摺疊機）、介紹文字 | 📝 草稿都有了：`04-store-draft.md`、`store/` | 負責人看過再定稿 |
| 10 | 英文名沒有撞名 | ✅ 0.18.1 改名「Wobble Isles」（負責人 12/22 決定），沒查到同名遊戲（見下面「撞名」） | 送審前負責人在兩個商店各搜尋一次；要更保險就做正式商標檢索 |
| 11 | Play Console：帳號、簽章金鑰、兒童類問卷、資料安全表 | 📝 帳號開好了（12/26，個人帳戶，還沒有 App）；問卷逐題答案寫好了：`06-submission-pack.md`；金鑰還沒有；**2027/2/1 前要聲明交易商身分**（同一份的第 0 節） | 負責人（金鑰和帳號只能本人處理） |
| 12 | 封閉測試：至少 12 位測試者、連續 14 天 | ❌ 2023/11/13 之後開的個人帳號才需要；組織帳號不用 | 負責人找人（邀請信、回饋題目、記錄表都寫好了：`06-submission-pack.md` 第 4 節） |

- **負責人照著做的步驟：[`05-owner-guide.md`](05-owner-guide.md)**（15 分鐘試玩單、開帳號、簽名、上傳、送審）。
- 第 12 項最花時間，而且急不來：就算今天全部做完，個人帳號最快也要兩週多以後才能公開販售。**越早找 12 位測試者越好。**
- 新 App 從 2026/8/31 起要以 Android 16（API 36）為目標；舊外殼當初就是用 SDK 36 建的，新外殼照做。

## 賺錢這件事
- 定價是已經決定的 US$2.99 一次付費下載，沒有廣告、沒有內購。
- **沒有任何數據能證明有人會付錢。** 還沒有一個外面的人玩過這款遊戲。封閉測試的 12 個人就是第一批真的數據。
- 營收預估依負責人 12/15 的要求不放在公開 repo。

## 要負責人決定
1. **怎麼收費**：交接檔寫「一次付費下載完整遊戲」，製作計畫第 10 步寫「前 3 座島免費、其餘解鎖」，兩邊不一樣。
   團隊建議**付費下載**：不用接內購、不用做家長關卡，少一大塊程式和審查風險；網頁版可以當試玩。代價是下載量會比免費版少（推測）。
2. ✅ **Android 用新的 appId**：`com.demjastudio.wobbleisles`（負責人 12/26 定案）。上架之後就不能再改。
3. **9 種新語言沒有母語者審過**：建議第一版先只上英文＋繁體中文，或找人審（花錢）。

4. ⛔ **12/30 更正：Amazon 也先不要做**，Amazon 新平板改用 Google Play，原因在 `08-amazon-appstore.md` 最上面。原本的建議（12/27）是第一站改成 Amazon 平板商店：個人帳號不公開本名和地址，見 `08-amazon-appstore.md`；負責人同意先開帳號。Google Play 的狀況：**個人賣、又不公開家裡地址**（負責人 12/26 決定：不開公司、不公開住家地址）：官方原文說個人帳號一收費就顯示完整地址，但地址可以換，台灣接受銀行或信用卡對帳單當證明。Google 客服 12/29 回覆：可以用租來收信的實體地址，但本名和那個地址都會公開 → ⛔ **負責人 12/29 決定本名不公開，Google Play 停。**細節在 `06-submission-pack.md` 第 0 節。
5. **網頁版要不要縮短**：現在網頁上可以免費玩完整的 60 間，任何人找到就不用花 US$2.99。團隊建議上架前改成只能玩前 1～2 座島，當試玩版；手機 App 一樣是完整的。

## 查到的 Play 規定（12/26 全部讀過官方原文）
| 規定 | 對我們的影響 | 出處 |
|---|---|---|
| 就算什麼都不蒐集，商店頁和 App 裡都要有隱私政策，資料安全表也要填 | 0.20.0 做了遊戲裡那一頁 | [10144311](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en) |
| 付費 App：內部測試免費裝，封閉／開放測試的人要先購買 | 用促銷代碼（一季 500 組）；能不能用在封閉測試，官方頁沒寫。**內部測試現在就能開始**，但加入內部測試的人要先退出才收得到封閉測試 | [9845334](https://support.google.com/googleplay/android-developer/answer/9845334?hl=en)、[6321495](https://support.google.com/googleplay/android-developer/answer/6321495?hl=en) |
| 曾經免費提供就不能改成付費，要換新的 App 代號 | **測試時也不要設成免費** | [6334373](https://support.google.com/googleplay/android-developer/answer/6334373?hl=en) |
| 有營利的帳號，付款資料的完整地址公開顯示 | **封閉測試之前就要處理好**：封閉測試要先完成所有設定，付費 App 定價要先有收款資料 | [13634081](https://support.google.com/googleplay/android-developer/answer/13634081?hl=en) |
| 「建立應用程式」時就要填套件名稱，永遠不能改、不能刪 | ✅ 負責人 12/26 定案 `com.demjastudio.wobbleisles` | [9859152](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en) |
| 兒童類：App 不能只是把網站包起來 | 我們的遊戲整個放在 App 裡，沒有網路權限，不是開網站。但是網頁上有**一模一樣的完整版**，審查的人可能誤會 → 又多一個把網頁版縮成試玩的理由。說明稿在 `06-submission-pack.md` 第 3 節 | [9893335](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en) |
| 平板截圖要 9:16 或 16:9，每邊 1080～7680 | 原本是 10:16，12/26 重拍好了 | [9866151](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en) |
| 15% 抽成要自己登記，沒登記是 30% | 步驟在 `05-owner-guide.md` 第 3 節 | [10632485](https://support.google.com/googleplay/android-developer/answer/10632485?hl=en) |
| AAB 先用上傳金鑰簽，再由 Play App Signing 處理；用 `jarsigner` 簽 | 簽名腳本照做 | [app-signing](https://developer.android.com/studio/publish/app-signing)、[building-cmdline](https://developer.android.com/build/building-cmdline)（原文） |
| 沒有原生程式庫就符合 16 KB 分頁（2027/2/1 起強制） | 每次建置都檢查 AAB 裡沒有 `.so` | [page-sizes](https://developer.android.com/guide/practices/page-sizes)（原文） |
| 2027 年 4 月起遊戲送出要附至少 3 張摺疊機截圖；8 月起要目標 API 37、大螢幕鋪滿 | 截圖做好了；大螢幕每次建置都在模擬器上驗 | [games](https://developer.android.com/blog/posts/elevating-game-quality-foldables-large-screens-google-play)、[截圖規格](https://developer.android.com/google/play/requirements/screenshots-android-cli)（原文） |

## 順序
✅ 0.16.1（點島不再卡）→ ✅ 0.17.0 原生存檔 → ✅ 0.18.0 返回鍵＋測試安裝檔 → ✅ 0.18.1 改名 Wobble Isles、0.18.2 開機很慢也看得到星星 → ✅ 0.19.0 漂漂島重做（負責人回饋） → ✅ 0.20.0 隱私頁、正式版 AAB、平板與摺疊機 → ✅ 0.21.0～0.24.0 負責人 12/23 的五點回饋（失敗選項、聲音面板、新造型／新島的時機、下一座島） → ✅ 0.25.0 前一座島過 4 間才開下一座（負責人回饋） → ✅ 0.26.0 前 4 間最難的兩間重擺星星、送審包 → ✅ 0.27.0 剛打開不再卡住 → ✅ 0.28.0 全部星星的結尾（負責人回饋） → ✅ 0.28.1 換聯絡信箱 → ✅ 0.28.2 遊戲裡的標題改成「隱私權政策」 → ✅ 0.28.3 按久一點也算按（已上線） → **負責人真機＋小孩試玩、開帳號（現在在這裡）** → 修 → 隱私政策＋商店素材定稿 → 封閉測試 14 天 → 送審。

規定出處：[封閉測試 12 人 14 天](https://support.google.com/googleplay/android-developer/answer/14151465)、[目標 API 等級](https://support.google.com/googleplay/android-developer/answer/11926878)、[兒童與家庭類規定](https://support.google.com/googleplay/android-developer/answer/9893335)。兒童類規定對「付費下載」沒有額外要求（12/26 讀完整份原文：只管廣告、內購和誤導性的收費手法）。

## 撞名（2026-12-22，負責人同意後只用遊戲名稱上網查）

- **App Store 很可能已經有同名遊戲**：搜尋結果的摘要說，別的 App 頁面的推薦欄裡出現「Jelly Fling: Merge Puzzle」（Fling, match & grow jellies）和「Jelly Fling」（Squishy physics puzzle game）。可能是同一款，也可能是兩款。
- **Google Play 不確定**：同一位開發者的頁面文字裡也出現「Jelly Fling」，但沒找到它自己的商店頁。
- **沒有親眼確認**：從團隊的環境連不到 apps.apple.com、play.google.com、itunes.apple.com，以上都是搜尋摘要，不是商店頁原文。
- 美國商標：一般搜尋沒看到「Jelly Fling」的登記；這**不是**正式的商標檢索。
- 中文名「果凍彈彈」：沒找到完全同名的。
- **→ 負責人 12/22 決定改名「Wobble Isles」，中文名「果凍彈彈」不變（0.18.1）。** 改了：遊戲標題（11 種語言）、App 名稱和 appId、主圖、商店文案、隱私政策。沒改：存檔鍵 `jfgame.*`、備份碼格式（舊碼照樣能用）、網址 `/jelly/`、資料夾名字。
- 「Wobble Isles」用跟上面一樣的方式查（分別限定 App Store、Google Play 網域，再加一次一般搜尋）：沒有同名。相近的有 itch.io 比賽小遊戲「Wobble Island」（Ethcore）和很紅的「Wobbly Life」（裡面有 Wobbly Island）；字不一樣、玩法也不同，但不是正式商標檢索。
- 其他備選（沒採用）：「Plop Islands」很像「Pop Island」；「Jelly Isles」很像「Jelly Island」。
