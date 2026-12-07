# 1010! Bombliss v3.0.0 — 一套 TypeScript 原始碼，五個平台

由 TSP 版（TrimUI Smart Pro，pygame v2.0.1）的**規則與操作**重整而成：一個 `src/core/` 純邏輯、
五個交付物。舊的 `flutter/`（Android）與 `pygame/` 版仍在 `1010-bombliss` repo，沒有被改動。

## 這次做了什麼

- **規則以 parity oracle 驗證**：`reference/pygame/` 是原版邏輯的逐字節副本，
  `scripts/parity_ref.py` 直接 import 它，TS 這邊重播同一串動作逐格對比。
  2950 個 snapshot、1500 個生成盤面 → **0 mismatch**。
- **五個交付物**：web、單檔離線 HTML、PWA、Electron（linux/win32）、Android APK。
- **三個 committed gates** 取代人工 checklist，並修掉它們抓到的真 bug（見下）。

## 下載

| 檔案 | 用途 |
|---|---|
| `Bombliss1010-3.0.0-release.apk` | Android（minSdk 23，targetSdk 36，已簽署） |
| `Bombliss1010-3.0.0.html` | 單檔離線版，雙擊用瀏覽器開，288 KB，零網路請求 |
| `Bombliss1010-linux-x64.zip` | Linux 桌面（解壓後直接執行 `Bombliss1010`） |
| `Bombliss1010-win32-x64.zip` | Windows x64 桌面 |

## 操作（TSP canon）

| 動作 | 手掣（任天堂位置） | 鍵盤 | 觸控 |
|---|---|---|---|
| 揀／放 | A（SDL 1，右） | Enter / Space | 點 tray 再點棋盤 |
| 取消／返回 | B（SDL 0，下） | Esc | CANCEL |
| 旋轉 | X（SDL 3，上） | R | ROTATE |
| 暫停 | Start | P | 待機時 CANCEL |
| 靜音 | Y（SDL 2，左） | M | 面板 chip 顯示狀態 |
| 轉盤 | L / R | Q / E / Tab | 點 tray 槽 |

## 修掉的原版問題

1. **Custom 畫面疊字**：`START GAME` / `BACK` 壓在 `ALL-BOMB EVERY N TURNS` 選項上，倒數 chips
   突出面板 8px。已重排，並由 `geometry` gate 鎖住。
2. **靜音是隱形的**：原本只有聲音沒有視覺回饋。面板加了 `SOUND` / `MUTED` chip，`behaviour` gate
   會比對該區像素。
3. **觸控機被叫去按 A / X / B**：提示改成依 `touch` / `pad` / `key` 三種模式出字。

同時把結算卡的高度收緊（原版 330px 底 + 內容，中間一大片空白），custom 畫面背板由 0.71 加到
0.88 alpha（原本標題選單會透出來）。

## 驗證狀態

- `npm run verify` 全綠：typecheck、14 個單元測試、parity、build、3 個 gate（1336 個 label）。
- Linux 桌面版在 Xvfb 實跑並截圖；Windows 只打包未啟動。
- APK 以 `apksigner` V2 驗簽、`aapt2 badging` 驗套件名與版本，**未落真機**。

## 已知缺口

- 未在 Android 真機／模擬器跑（本機無 `/dev/kvm`），WebView 觸控與喇叭未驗。
- 未做 playtest 調難度曲線，550ms 波速與權重照抄原版。
- 只有英文文案。

完整規則見 `RULES.md`，交付表與缺口見 `README.md`。

---

# English

`v3.0.0` re-expressed the TSP edition (TrimUI Smart Pro) as one TypeScript source that ships to five
targets: web, a single offline HTML file, an offline PWA, Electron desktop (Linux/Windows) and a
Capacitor Android project with a signed APK.

- **Rules and controls come from the TSP build.** `reference/pygame/` is a byte-identical copy of its
  pure logic; `scripts/parity_ref.py` imports it unmodified and compares 1500 blast boards and 2950
  gameplay snapshots against `src/core/` — 0 mismatches.
- **Artefacts:** `dist/`, `dist-single/index.html` (a lone file, zero network requests), PWA with an
  offline reload test, `Bombliss1010-linux-x64.zip` / `-win32-x64.zip`, `Bombliss1010-3.0.0-release.apk`.
- **Committed gates** replace the manual checklist: geometry (layout, touch target size), fit (every
  label measured in the live build) and behaviour (no dead inputs, visible mute, offline reload).
- Fixed in this release: the custom-config screen drew `START GAME` / `BACK` on top of the
  `ALL-BOMB EVERY N TURNS` row, mute had no visual state, and touch devices were told to press `A`/`X`/`B`.
- Known gaps: the Windows build was never launched, the APK was never installed on hardware, and no
  playtest was done.
