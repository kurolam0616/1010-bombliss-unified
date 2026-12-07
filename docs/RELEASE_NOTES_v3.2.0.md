# 1010! Bombliss v3.2.0 — 移除旋轉、大炸彈即時合成

**繁體中文｜English below**

這版改了兩條規則、修了一個回饋問題。其餘一切不變：parity 仍然 0 不一致，因為比對工具已改成
「reference + 明示 VariantGame」。

---

## 1. 移除旋轉

- 落子時方塊就是抽到的方向，**不能旋轉**：`rotate` 動作、R 鍵、手掣 X、觸控 ROTATE 按鈕全部移除。
- 遊戲結束判定同步改為「只用生成方向」，不會出現「轉得進去但玩家不准轉」的矛盾。
- 原因：可旋轉等於每次都有逃生門，張力會低。原版《1010!》本來就不可以轉。

**實測（同一隻 bot，直接驅動未改動的 reference，12 seeds × 3 難度）：**

| | 平均存活回合 | 中位數 |
|---|---|---|
| 可旋轉（舊） | 175.6 | 104 |
| 不可旋轉（新） | 166.1 | 100 |

對「見到位就塞」的 bot 只差 **−5%**，因為它的策略本來不需要旋轉；真人影響會大得多（不能再把 L5
轉 90° 塞進唯一一條縫），但「實際難多少」要真人實測，bot 數字不代表手感。

## 2. 大炸彈改為即時合成

舊版只在**解析爆炸那一刻**才把 2 × 2 炸彈合成，而且沒有爆炸就整個還原。結果：你砌好 2 × 2，
畫面完全沒反應，直到某一行剛好清掉才突然變紫。

現在：**落子後立刻掃描一次盤面，2 × 2 立即變成四格紫色大炸彈，並且保留**。

- 爆風結果完全不變（大炸彈一樣 7 × 7；合成與否本來就不影響判定）。
- 實測：舊規則下，一個完成的 2 × 2 平均 **52 個回合**（中位 24、最多 156）坐在盤面上卻沒有顯示；
  新規則為 **0 回合**。
- 單元測試 `a completed 2x2 bomb square merges immediately and stays merged` 鎖住此行為。

## 3. 觸控版面

旋轉移除後，觸控由三個按鈕變成 **兩個大按鈕**（PLACE / CANCEL），每個由 137 px 闊變成 210 px 闊
（+53%），更好按。

## 下載

| 檔案 | 用途 |
|---|---|
| `Bombliss1010-3.2.0-release.apk` | Android（minSdk 23 / targetSdk 36，已簽署） |
| `Bombliss1010-3.2.0.html` | 單檔離線版，295 KB，零網路請求 |
| `Bombliss1010-linux-x64.zip` | Linux 桌面 |
| `Bombliss1010-win32-x64.zip` | Windows x64 桌面 |

## 驗證

- `npm run verify` 全綠：17 個單元測試、parity（reference + VariantGame，2760 snapshots / 1500 盤面，
  0 不一致）、geometry、fit（量測 1492 個標籤）、behaviour（含真鍵盤、真觸控，以及「R 鍵不再旋轉」）。
- 全部產物重建：Linux 在 Xvfb 實際啟動、APK 驗簽但未上真機。

規則全文見 `RULES.md`（§10b 有逐條對照與 VariantGame 說明）。

---

# English

Two rule changes and one feedback fix. Everything else is untouched: parity is still 0 mismatches,
because the oracle now runs as "reference + an explicitly declared VariantGame".

## 1. Rotation removed

- A piece is placed in the orientation you were given. The `rotate` action, the R key, gamepad X and the
  touch ROTATE button are all gone.
- The game-over check follows: it now uses the generated orientation only, so there is no
  "it fits if rotated, but the player may not rotate" contradiction.
- Why: free rotation is an escape hatch on every turn and flattens the tension. The original 1010! never
  let you rotate.

**Measured (same first-fit bot, driving the untouched reference; 12 seeds × 3 difficulties):**

| | Mean turns survived | Median |
|---|---|---|
| With rotation (old) | 175.6 | 104 |
| Without rotation (new) | 166.1 | 100 |

Only **−5 %** for a "drop it where it fits" bot, because its policy never needed rotation. The effect on a
human is much larger (no more turning an L5 into the one remaining gap), but how much harder it feels is
a playtest question — bot numbers are not game feel.

## 2. Large bombs now merge immediately

The old code merged a 2 × 2 square only **inside the blast resolver**, and rolled the merge back when
nothing exploded. A finished square therefore looked untouched until a line happened to clear.

Now the board is re-scanned on every placement: the four bombs become one purple large bomb at once and
stay that way.

- Blast results are unchanged (a large bomb is still 7 × 7; merging was never what decided the blast).
- Measured: under the old timing a finished 2 × 2 sat unmerged for a median of **24 turns** (mean 52, max
  156); now it is **0**.
- Locked in by the unit test `a completed 2x2 bomb square merges immediately and stays merged`.

## 3. Touch layout

With rotation gone the touch strip is **two wide buttons** (PLACE / CANCEL), 210 px each instead of
137 px (+53 %).

## Downloads

| File | What it is |
|---|---|
| `Bombliss1010-3.2.0-release.apk` | Android (minSdk 23 / targetSdk 36, signed) |
| `Bombliss1010-3.2.0.html` | single offline file, 295 KB, zero network requests |
| `Bombliss1010-linux-x64.zip` | Linux desktop |
| `Bombliss1010-win32-x64.zip` | Windows x64 desktop |

## Verification

- `npm run verify` is green: 17 unit tests, parity (reference + VariantGame, 2760 snapshots / 1500 boards,
  0 mismatches), geometry, fit (1492 labels measured), behaviour (real keyboard, real touch, and
  "R no longer rotates").
- Every artefact rebuilt: Linux launched under Xvfb, APK signed but not installed on a device.

Full rules in `RULES.md` (§10b has the row-by-row table and the VariantGame note).
