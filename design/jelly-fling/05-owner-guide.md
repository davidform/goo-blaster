# 果凍彈彈上架：負責人要做的事（一步一步）

寫於 2026-12-23，給第一次上架的人看。團隊能做的都做好了；這裡只列**一定要你本人做**的。
標「⚠ 摘要」的規定，團隊只看得到搜尋摘要，讀不到 Google 說明頁原文，請以你畫面上看到的為準。選單名稱也可能跟你看到的不完全一樣。

## 0. 先別做的兩件事
- **不要把價格設成「免費」，連測試時也不要。** 曾經免費提供的 App 不能再改成付費，只能換一個新的 App 重來（⚠ 摘要，[官方頁](https://support.google.com/googleplay/android-developer/answer/6334373?hl=en)）。
- **不要把簽章金鑰或密碼傳給任何人**，包括團隊、聊天、GitHub。

## 1. 今天就能做：15 分鐘試玩
這是現在最缺的東西。團隊沒有收到過任何小孩試玩的結果。

**安裝**
1. **用手機的 Chrome 下載，不要用 GitHub App**（App 只看得到測試結果，不會直接列出檔案）：
   複製團隊給你的下載連結 → 貼到 Chrome 網址列 → 登入 GitHub → 自動下載一個 zip。沒登入會看到 404。
   如果已經在 GitHub App 裡：點上方卡片最右邊、被切掉一半的「Artifacts 7 ↗」。
   下載完用「檔案」App 點那個 zip → 解壓縮。
2. 手機上如果有舊的 Wobble Isles，**先移除**（測試版每次簽名不同，蓋不過去）。
3. 點 `.apk` 安裝。手機會警告「不明來源」，這是因為還沒上架，選允許。

**你自己先玩（8 分鐘）**　沒問題就打勾，有問題就截圖
- [ ] 第一下點「開始」就有反應、有音樂
- [ ] 過完第 1 間，把 App 整個關掉再打開，星星還在
- [ ] 開飛航模式照樣能玩
- [ ] 從螢幕最邊邊開始拉彈弓，不會突然跳回地圖
- [ ] 按返回鍵：島上 → 地圖 → 離開。離開後音樂會停
- [ ] 齒輪 → 複製備份碼 → 貼到記事本，看得到一串 `JF1-` 開頭的字
- [ ] 齒輪 → 隱私，內容你同意嗎？
- [ ] 玩久了手機會不會燙、會不會卡（卡在哪一座島）
- [ ] 音樂和音效好不好聽（團隊只能用數字檢查，聽不到）
- [ ] 漂漂島新版（12/22 重做）：直接開網頁的[第 1 間](https://davidform.github.io/goo-blaster/jelly/?dev=1&isle=drift&room=1)、[第 5 間](https://davidform.github.io/goo-blaster/jelly/?dev=1&isle=drift&room=5)、[第 6 間](https://davidform.github.io/goo-blaster/jelly/?dev=1&isle=drift&room=6)。小泡泡看得懂嗎？第 5、6 間會不會太難？

**小孩玩（7 分鐘）**　從沒玩過的紀錄開始。**先不要教，忍住 30 秒**，只看和記
- [ ] 幾歲？
- [ ] 第 1 間自己多久才知道要「往後拉、放手」？（　　秒／要大人教）
- [ ] 哪一間卡住、試了幾次？有沒有說「不想玩了」？
- [ ] 沒過關時，知不知道為什麼？
- [ ] 7 分鐘到了，還想繼續玩嗎？

把打勾結果和幾句話貼回來就好，團隊會照著改。

## 2. 開帳號之前要決定的事
| 要決定 | 團隊建議 | 為什麼 |
|---|---|---|
| **個人帳號還是組織帳號** | 有登記公司或行號 → 用組織帳號；沒有 → 個人帳號 | **賣付費 App，付款資料上的完整地址會公開顯示在商店頁**（⚠ 摘要，[官方頁](https://support.google.com/googleplay/android-developer/answer/13634081?hl=en)）。用個人帳號就是你家地址。組織帳號顯示公司地址、電話和 email，而且官方規定不用做第 5 步的 12 人測試（論壇有一個人說從個人改成組織之後還是被要求，所以**一開始就開組織帳號**）；開戶要鄧白氏編號（D-U-N-S，⚠ 摘要，[官方頁](https://support.google.com/googleplay/android-developer/answer/10788890?hl=en)） |
| **收費方式** | US$2.99 付費下載 | 不用接內購、不用家長關卡。代價是下載量會比免費版少（推測） |
| **App 的永久代號** | `com.demjastudio.wobbleisles` | 上架後永遠不能改 |
| **第一版語言** | 只上英文＋繁體中文的商店頁 | 另外 9 種語言沒有母語者看過。遊戲裡的 11 種語言可以留著 |
| **目標年齡** | 小孩試玩後再決定要不要勾「5 歲以下」 | 遊戲做給小孩玩，要照實選 13 歲以下的年齡層，並遵守兒童類規定 |
| **隱私權政策** | 公開 `jelly/privacy.html` | 商店和 App 裡都要有。上面會公開聯絡信箱 davidformbz@gmail.com |

## 3. 開帳號（約 30 分鐘，另外等 Google 審核身分）
1. 到 <https://play.google.com/console> 用你要長期使用的 Google 帳號登入。**先開兩步驟驗證。**
2. 選帳號類型，付一次性 US$25。姓名要跟證件**完全一樣**：驗證沒過，錢不退（⚠ 摘要，[官方頁](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en)）。
3. 上傳證件；個人帳號還要用 Play Console 手機 App 證明你有一支 Android 手機。
4. 建立付款資料（收款用）。**國家選了不能改**，選台灣。
5. 開發者名稱填 `DemjaStudio`（跟隱私政策一致）。

抽成：Google 說明頁寫小開發者每年前 100 萬美元是 15%，部分地區 2026 年改成 10%＋5%（⚠ 摘要，[官方頁](https://support.google.com/googleplay/android-developer/answer/112622?hl=en)）。**15% 可能要自己登記才有**，開好帳號後找一下「服務費」設定。所以 US$2.99 一份大約拿到 US$2.54，還沒扣稅。

## 4. 簽名並上傳到「內部測試」（約 40 分鐘）
內部測試不用審很久，付費 App 的內部測試者也可以免費裝（⚠ 摘要，[官方頁](https://support.google.com/googleplay/android-developer/answer/9845334?hl=en)）。

**簽名**（Windows）
1. 安裝 JDK 21：<https://adoptium.net>，一路下一步。
2. 用電腦的瀏覽器打開 GitHub 那次執行的網頁，捲到最下面 Artifacts，下載 `wobble-isles-unsigned-aab` 並解壓縮。裡面有上傳檔和簽名用的小程式。
3. 在那個資料夾空白處按右鍵 →「在終端機中開啟」，貼上（檔名照你看到的改）：

```powershell
powershell -ExecutionPolicy Bypass -File .\sign-release.ps1 -Aab .\wobble-isles-0.20.0-unsigned.aab
```

4. 第一次會請你想一個密碼，並在 `C:\Users\你的名字\wobble-isles-key` 做出金鑰。**馬上把這個資料夾備份到兩個地方，密碼另外記。** 之後每次更新都用同一把。
   弄丟了還有救：Play Console 可以申請重設上傳金鑰（[官方頁](https://developer.android.com/studio/publish/app-signing)），但會耽誤幾天（推測）。
5. 得到 `…-signed.aab`，這就是要上傳的檔案。

**上傳**
1. Play Console →「建立應用程式」：名稱 `Wobble Isles`、預設語言英文、類型「遊戲」、選**「付費」**。
2. 「測試」→「內部測試」→ 建立版本 → 上傳 `-signed.aab`。Play App Signing 選 Google 代管。
3. 加自己的 email 當測試者，用連結裝到手機，再玩一次第 1 間。

## 5. 填資料、封閉測試、送審
1. 問卷和商店文字照 [`04-store-draft.md`](04-store-draft.md) 填；圖在 [`store/`](store/)。隱私權政策網址填 `https://davidform.github.io/goo-blaster/jelly/privacy.html`（你同意公開後才會有）。
2. 定價 US$2.99，選要賣的國家。
3. **個人帳號才要**：封閉測試，至少 12 人加入並連續待滿 14 天（⚠ 摘要，[官方頁](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)）。建議找 15 人，中途有人退出也還夠。
   - 付費 App 的封閉測試者**要先購買**。可以在 Play Console 產生促銷代碼送他們免費拿（一季最多 500 組，[官方頁](https://support.google.com/googleplay/android-developer/answer/6321495?hl=en)）。
   - ⚠ 官方頁沒寫清楚代碼能不能用在封閉測試，只有論壇回答說可以。**先發一組給一個人試，成功再發其他人。**
4. 滿 14 天 → 申請正式發布 → 送審。

## 6. 時間
| 段落 | 最快 |
|---|---|
| 試玩＋團隊修改 | 看試玩結果 |
| 開帳號、身分審核 | 幾天（推測） |
| 封閉測試 | 個人帳號 14 天；組織帳號不用 |
| Google 審核 | 幾天到一週以上，兒童類可能更久（推測） |

所以個人帳號從今天算**至少三週以上**。最早開始最划算的兩件事：**小孩試玩**，還有**找測試者**。

## 7. 以後更新
跟團隊說要更新，團隊會出新的 `unsigned.aab`；你用同一把金鑰簽名再上傳。2027 年還有兩個期限：4 月起遊戲要附摺疊機截圖（草稿已經做好）、8 月起要支援新版 Android（API 37），都由團隊處理。
