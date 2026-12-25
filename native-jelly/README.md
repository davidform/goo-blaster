# 果凍彈彈的 Android 外殼

`jelly/index.html` 原封不動包進 Capacitor 7。舊遊戲 GOO BLASTER 的外殼在 `native/`，兩邊互不相干。

| 檔案 | 做什麼 |
|---|---|
| `capacitor.config.json` | appId（**暫定** `com.demjastudio.wobbleisles`，要負責人點頭；上架之後不能再改）、名字 |
| `prepare.js` | 從頭做出 `android/`（不進 git）：版本號照遊戲的 `BUILD`、目標 API 36、圖示、拿掉網路權限（遊戲完全離線） |
| `android-src/MainActivity.java` | 全螢幕，邊緣滑第一下只叫出導覽列，孩子拉彈弓不會誤觸「返回」；返回鍵直接問遊戲的 `JI.goBack()`（不用 `@capacitor/app`，原因寫在檔案裡） |
| `update.html` | 手機的瀏覽器核心太舊、畫不出遊戲時顯示的「請更新」（Android 9 以前叫人更新 Chrome，10 以後是 Android System WebView） |
| `icon/`、`tools/make_icons.js` | 圖示草稿，用遊戲裡的英雄畫的 |
| `tools/test_screens.js` | 平板、摺疊機打開／合起來、系統字體調大：畫面鋪滿、玩到一半不會重開 |
| `tools/test_release.js` | 正式版 AAB：內容、權限、除錯關閉；用當場產生的測試金鑰拆成安裝檔裝起來玩 |
| `tools/sign-release.ps1` | **負責人自己用**：在 Windows 上做上傳金鑰、簽 AAB（步驟在 `design/jelly-fling/05-owner-guide.md`） |
| `tools/test_device.js` | 在真的 Android 上裝、玩一間、按返回鍵、清掉 localStorage 再打開、冷開機 10 次按返回鍵（只能用在測試機） |

## 建測試安裝檔
- **GitHub**：推到 `claude/**` 而且動到這個資料夾就會自動建（`.github/workflows/jelly-android.yml`），也可以在 Actions 頁手動按。安裝檔在那次執行的 Artifacts。
- **自己的電腦**（要 JDK 21、Android SDK 36、Node 22）：

```bash
cd native-jelly && npm ci && node prepare.js && cd android && ./gradlew assembleDebug
```

## 這裡刻意沒有的
- **正式簽章、送審**：金鑰只能由負責人保管，不進 repo、不進 GitHub。GitHub 只建沒簽名的 AAB（Artifacts 的 `wobble-isles-unsigned-aab`）。
- 測試安裝檔用的是當次自動產生的測試金鑰，跟正式版不能互相更新；測試機裝正式版之前要先移除。
