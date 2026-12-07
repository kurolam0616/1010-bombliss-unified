# 1010! Bombliss v3.2.0 — 拿掉旋轉、大炸彈即時合成

兩個規則改動，一個手感修正。其他一切不變（parity 仍然 0 mismatch，因為 harness 已改成
「reference + 明示的 VariantGame」）。

## 1. 拿掉旋轉

- 落子時方塊就是你抽到的方向，**冇得轉**（R／X 鍵與 ROTATE 按鈕全部移除）。
- Game over 判定同步改為「只用生成方向」檢查，唔會出現「轉得入但唔准轉」的矛盾。
- 為何：可旋轉等於每次都有逃生門，難度同張力都會低。原本的 《1010!》 本來就唔可以轉。

**實測（同一隻 bot，reference 直接跑，各 12 個 seed × 3 難度）：**

| | 平均存活回合 | 中位數 |
|---|---|---|
| 可旋轉（舊） | 175.6 | 104 |
| 不可旋轉（新） | 166.1 | 100 |

對「見到位就塞」的 bot 影響好細（**−5%**），因為它的策略唔需要用旋轉；但對真人影響大得多：
你唔可以再把 L5 轉 90° 塞入唯一一條隙，而 game over 的判定也不再幫你轉。呢個係設計上想要的效果，
但「難幾多」要真人 playtest 才知，bot 數字唔代表手感。

## 2. 大炸彈改為即時合成（你講得對，之前真係唔係即時）

舊版（沿自 reference）只在 **解析爆炸那一刻** 才把 2×2 炸彈合成大炸彈，而且如果最後冇爆，會整個
rollback。結果：你砌好 2×2，畫面完全冇反應，直到某一行剛好清到才突然變紫。

現在：**落子後即刻掃一次盤面，2×2 立即變四格紫色大炸彈，並且保留**。

- 爆風結果完全不變（大炸彈一樣 7×7；合成與否本來就不影響判定）。
- 實測：舊規則下，一個已完成的 2×2 平均 **52 個回合**（中位 24、最多 156）坐在盤面上但冇顯示；
  新規則係 **0 回合**。
- 單元測試 `a completed 2x2 bomb square merges immediately and stays merged` 鎖住。

![2×2 即刻合成](/workspace/05-shots/bombliss-feel/rules/11-merge-after.png)

## 3. 觸控版面

旋轉拿掉後，觸控由三個掣變 **兩個大掣**（PLACE / CANCEL），每個由 137 px 闊變 210 px 闊（+53%），
更好按。

## 下載

| 檔案 | 用途 |
|---|---|
| `Bombliss1010-3.2.0-release.apk` | Android（minSdk 23 / targetSdk 36，已簽署） |
| `Bombliss1010-3.2.0.html` | 單檔離線版，296 KB，零網路請求 |
| `Bombliss1010-linux-x64.zip` | Linux 桌面 |
| `Bombliss1010-win32-x64.zip` | Windows x64 桌面 |

## 驗證

- `npm run verify` 全綠：17 個單元測試、parity（reference + VariantGame，2950 snapshots / 1500 盤面，
  0 mismatch）、geometry、fit（標籤 1508 個）、behaviour（含真鍵盤、真觸控，以及「R 鍵唔會再轉」）。
- 全部產物重建：Linux 在 Xvfb 實跑、APK 驗簽未落機。

規則全文見 `RULES.md`（§10b 有逐條對照與 VariantGame 的說明）。
