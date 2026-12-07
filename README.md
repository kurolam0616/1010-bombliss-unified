# 1010! Bombliss — 一套 TypeScript 原始碼，五個平台

10 × 10 方塊拼放（1010!）加上 Bombliss 的炸彈連鎖玩法。規則與操作以 **TSP 版**（TrimUI Smart Pro）
為準，整份原始碼只有一份，出五個平台：網頁、單檔離線 HTML、離線 PWA、Electron 桌面、Android。

| 平台 | 產物 | 大小 | 驗證方式 |
|---|---|---|---|
| 網頁 | `dist/`（Vite） | JS 165 KB + HTML 1.4 KB | 由三個 gate 在 Chromium 內實際驅動 |
| 單檔離線 | `dist-single/index.html` | **295 KB，一個檔案** | 放到空資料夾用 `file://` 開啟，零網路請求 |
| PWA | `dist/` + `sw.js` | 同網頁 | Service Worker 啟用 → 斷網 → 重新載入仍可玩 |
| 桌面 | `out/Bombliss1010-linux-x64.zip` | 104 MB（解開 263 MB） | 在 Xvfb 實際啟動並截圖 |
| 桌面 | `out/Bombliss1010-win32-x64.zip` | 113 MB（解開 269 MB） | 只有打包，未啟動（手邊沒有 Windows 機器） |
| Android | `out/Bombliss1010-3.2.0-release.apk` | 4.8 MB | `apksigner` V2 驗簽 + `aapt2 badging`；未上真機 |

![標題畫面](docs/screenshot-title.png)
![遊戲中](docs/screenshot-game.png)

## 下載

- GitHub：<https://github.com/kurolam0616/1010-bombliss-unified> ／
  [Releases](https://github.com/kurolam0616/1010-bombliss-unified/releases)
- Gitea：<http://100.116.23.101:3333/kurolam0616/1010-bombliss-unified> ／
  [Releases](http://100.116.23.101:3333/kurolam0616/1010-bombliss-unified/releases)

兩邊的 release 都帶同一組四個檔案：APK、單檔 HTML、Linux zip、Windows zip。

## 快速開始

```bash
npm ci
npm run dev            # http://127.0.0.1:5173
npm run build          # dist/ 與 dist-single/index.html
npm run verify         # typecheck → 單元測試 → parity → build → 三個 gate
```

出貨：

```bash
npm run package:linux  # out/Bombliss1010-linux-x64(.zip)
npm run package:win    # out/Bombliss1010-win32-x64(.zip)
npm run android:sync && (cd android && ./gradlew assembleRelease)
```

## 規則（v3.2.0）

完整規格在 [`RULES.md`](RULES.md)，改規則的順序是：**RULES.md → `src/core/` → 重建所有平台**。

- 棋盤 10 × 10，**沒有重力**：方塊放在哪就留在哪。
- 每回合提供 3 塊，放 1 塊。**不能旋轉**：抽到什麼方向就放什麼方向（v3.2.0 起）。
- 填滿整行或整列會引爆：1 條線 = 十字（5 格）、2 條 = 十字＋（9 格）、3 條 = 5 × 5、4 條 = 7 × 7、
  5 條以上 = 9 × 9。
- 被爆風掃到的炸彈會接著引爆，形成連鎖；連鎖第 *w* 波每清一格得分 `(1 + w) + 本回合填滿線數`。
- **2 × 2 炸彈在落子那一刻即合成大炸彈**（7 × 7 爆風），並保留在盤面上（v3.2.0 起）。
- 每 5 個普通方塊會出一塊全炸彈方塊（自訂難度可調 3 / 5 / 7 / 10）。
- 三塊都放不下 = 遊戲結束；判定只用抽到的方向，不嘗試旋轉。

## 操作

| 動作 | 手掣（任天堂位置） | 鍵盤 | 觸控 |
|---|---|---|---|
| 揀／放 | A（SDL 1，右） | Enter / Space | 點 tray，再點棋盤 |
| 取消／返回 | B（SDL 0，下） | Esc | CANCEL |
| 暫停 | Start | P | 待機時按 CANCEL |
| 靜音 | Y（SDL 2，左） | M | 面板上的 SOUND／MUTED 指示 |
| 切換方塊 | L / R | Q / E / Tab | 點 tray 槽位 |
| 移動 | 十字鍵／左搖桿 | 方向鍵 / WASD | 點格或拖曳 |

X（SDL 3）自 v3.2.0 起空置——旋轉已移除。

## 這個重寫如何保證沒有走樣

`reference/pygame/` 是 TSP 版邏輯的**逐位元組副本**（grid、blast、pieces、game、constants、custom
config）。`scripts/parity_ref.py` 直接 import 它，從不改寫，然後序列化每一格狀態；`scripts/parity.ts`
用同一串動作驅動 `src/core/`，逐格比對：

- 24 種方塊 × 4 種旋轉、4 個抽池（16 / 23 / 17 / 92 條）、8 個 UI 分組
- 1500 個生成盤面跑 `resolve()`（其中 945 個多波連鎖），比對爆完的盤面、波數、炸彈格集合、爆風格集合
- 4 個難度 × 400 個隨機動作，**每個動作後**都比對 snapshot
- 4 個 bot 跑到遊戲結束（最多 160 回合），比分、連鎖、計數器、tray、盤面全部比對
- RNG 本身：32-bit mulberry32 同時注入兩邊，25 個抽樣值完全一致

目前結果：**2760 個 snapshot、0 個不一致**。

v3.2.0 的兩條規則改動（移除旋轉、即時合成）以 `VariantGame` 的形式**明示**在 harness 裡，只宣告這
三個差異；池、權重、RNG、爆風表、計分、補牌順序仍然全部走 reference 程式碼，所以任何**非預期**的
漂移照樣會讓 gate 失敗。

## Gate（已提交進 repo）

| Gate | 失敗條件 |
|---|---|
| `scripts/gates/geometry.ts` | 內容超出 1280 × 720、棋盤下方留白 > 22%、tray 比例偏移 > 5%、觸控目標 < 6 mm、自訂畫面再次重疊 |
| `scripts/gates/fit.ts` | 任何文字超出它的框，或指示文字視角 < 0.20°／裝飾文字 < 0.14°，涵蓋 4 種裝置 × 3 種輸入模式 × 6 個畫面 |
| `scripts/gates/behaviour.ts` | 任何**真實**按鍵或觸控沒有反應（注入的動作不算）、靜音狀態不可見、觸控裝置顯示鍵盤名稱、結算卡在防誤按時間內接受按鍵、PWA 斷網後無法重載、單檔版發出網路請求 |

Gate 與量測腳本（`05-shots/bombliss-feel/`）抓到的真問題，全部已修：

0. **v3.0.0 的鍵盤是死的** — `beginFrame()` 在幀讀取之前就清空事件集合，每一次真實按鍵都被丟掉。
   注入動作的測試從不經過那條路徑。現在改成 drain，gate 也改為打真鍵盤、點真觸控。
1. **自訂難度畫面重疊** — `START GAME` / `BACK` 壓在 `ALL-BOMB EVERY N TURNS` 選項上，間隔 chips
   還突出面板 8 px。已重排並由 `geometry` gate 鎖住。
2. **靜音不可見** — 原本只有聲音。面板現在有 `SOUND` / `MUTED` 指示。
3. **觸控裝置被叫去按 A / X / B** — 提示改為依輸入模式（觸控／手掣／鍵盤）出字。
4. **回饋看不清** — 無效放置預覽對比只有 1.26 : 1、游標壓在方塊上 2.30 : 1、爆風格疊在方塊上
   1.02 : 1。三者全部重做到通過對比要求。
5. **84% 時間不能操作** — 每波固定 550 ms，最長一回合 6.6 秒。現在是 340 → 120 ms 曲線、按 A 可
   加速、最後一波的按鍵有 220 ms 緩衝。
6. **規則改動（v3.2.0）** — 移除旋轉（更接近原版 1010!，你永遠不需要轉）；2 × 2 炸彈改為落子即
   合成，不再等到爆炸解析時才合成。

## 架構

```
src/core/          純規則，唯一必須與 reference 一致的一層
  constants.ts     棋盤尺寸、格子列舉、調色盤、分數格式
  rng.ts           mulberry32 與 randrange / randint / shuffle
  pieces.ts        24 種方塊、抽池、旋轉、生成、自訂設定
  grid.ts          放置、滿行滿列、大炸彈合成
  blast.ts         爆風表與 BFS 連鎖解析
  game.ts          狀態機（選取 → 拖放 → 放置 → 波 → 補牌）
src/app/           瀏覽器／DOM 層，core 從不 import 它
  layout.ts        1280 × 720 版面數字與裝置 profile（mm 與觀看距離）
  renderer.ts      即時繪製，並記錄每個字的量測供 fit gate 使用
  input.ts         鍵盤／手掣／指標 → 抽象動作清單
  screens.ts       標題、自訂難度、遊戲、彈窗
  audio.ts         9 個音效（WAV → AAC，內嵌為 data URL）
  storage.ts       各難度最佳分數與靜音
  app.ts           畫布縮放、主迴圈、畫面切換、`__app` 測試掛鉤
electron/main.cjs  離線就緒的桌面外殼（所有 http(s) 請求一律取消）
android/           Capacitor 專案（compileSdk 36、鎖定橫向）
scripts/           parity oracle、gate、打包、圖示、單檔建置
```

## 簽署

`android/bombliss-release.jks` 與 `android/keystore.properties` 只存在本機、不進版控。發佈憑證為
`CN=1010 Bombliss`，SHA-256
`88:A6:D3:1A:11:A2:DE:D0:B8:C7:40:15:35:11:1C:FB:C7:C9:30:68:FF:9E:8B:0B:16:E3:36:38:2A:6D:20:B2`。
請把 keystore 備份在 repo 以外的地方：遺失等於所有已安裝的使用者收不到更新。

CI（`.github/workflows/release.yml`）需要兩個 repository secret 才能簽 APK：
`ANDROID_KEYSTORE_BASE64` 與 `ANDROID_KEYSTORE_PROPERTIES`。推 `v*` tag 會一次發佈網頁、兩個桌面
壓縮檔與 APK。

## 已知缺口

- **Windows 桌面只有打包、沒有啟動過**（手邊沒有 Windows 機器）；Linux 已實際啟動並截圖。
- **APK 已簽署並驗證，但沒有安裝到裝置** — 沒有 Android 真機或模擬器（本機無 `/dev/kvm`），WebView
  觸控、返回手勢、喇叭輸出都未驗證。
- **沒有真人 playtest**：難度曲線、波速與權重是照抄 reference，沒有重新調整。旋轉移除後「難多少」
  只有 bot 數字（平均存活 −5%），真人手感要實測。
- **沒有 i18n**：介面文案是英文（與 TSP 版一致），fit gate 因此是 3 種輸入模式而非 2 種語言。
- **上架未做**：沒有 Play 商店素材、隱私政策，也沒有 iOS 目標。

---

# English

## Downloads

- GitHub: <https://github.com/kurolam0616/1010-bombliss-unified> ／ [Releases](https://github.com/kurolam0616/1010-bombliss-unified/releases)
- Gitea: <http://100.116.23.101:3333/kurolam0616/1010-bombliss-unified> ／ [Releases](http://100.116.23.101:3333/kurolam0616/1010-bombliss-unified/releases)

Each release carries the APK, the single-file HTML, and the Linux and Windows zips.


A 10 × 10 block-placement game (1010!) with Bombliss bomb chains. The **TSP edition** (TrimUI Smart Pro)
is the canon for rules and controls; one TypeScript source ships to web, a single offline HTML file, an
offline PWA, Electron desktop and Android.

| Target | Artefact | Size | Verified how |
|---|---|---|---|
| Web | `dist/` (Vite) | 165 KB JS + 1.4 KB HTML | three gates drive it in Chromium |
| Single file | `dist-single/index.html` | **295 KB, one file** | boots from a lone temp dir over `file://`, zero network requests |
| PWA | `dist/` + `sw.js` | same as web | service worker activates, goes offline, reload still plays |
| Desktop | `Bombliss1010-linux-x64.zip` | 104 MB (263 MB unpacked) | launched under Xvfb and screenshotted |
| Desktop | `Bombliss1010-win32-x64.zip` | 113 MB (269 MB unpacked) | packaged, not launched (no Windows host here) |
| Android | `Bombliss1010-3.2.0-release.apk` | 4.8 MB | `apksigner` v2 + `aapt2 badging`; not installed on a device |

## Quick start

```bash
npm ci
npm run dev            # http://127.0.0.1:5173
npm run build          # dist/ + dist-single/index.html
npm run verify         # typecheck → unit tests → parity → build → 3 gates
```

Ship:

```bash
npm run package:linux  # out/Bombliss1010-linux-x64(.zip)
npm run package:win    # out/Bombliss1010-win32-x64(.zip)
npm run android:sync && (cd android && ./gradlew assembleRelease)
```

## Rules (v3.2.0)

The full spec is [`RULES.md`](RULES.md). Rule changes go **RULES.md → `src/core/` → rebuild every target**.

- 10 × 10 board, **no gravity**.
- Three pieces offered, one placed per turn. **No rotation**: you place the orientation you were given
  (since v3.2.0).
- A complete row or column detonates: 1 line = cross (5 cells), 2 = cross+ (9), 3 = 5 × 5, 4 = 7 × 7,
  5+ = 9 × 9.
- Bombs hit by a blast chain into the next wave; each cleared cell in wave *w* scores
  `(1 + w) + filledLinesThisTurn`.
- **A 2 × 2 bomb square merges into a large bomb the moment it lands** (7 × 7 blast) and stays merged
  (since v3.2.0).
- Every 5 normal pieces spawns an all-bomb piece (custom mode: 3 / 5 / 7 / 10).
- Three pieces that fit nowhere ends the run; the check uses the generated orientation only.

## Controls

| Action | Gamepad (Nintendo position) | Keyboard | Touch |
|---|---|---|---|
| pick / place | A (SDL 1, east) | Enter / Space | tap tray, then tap board |
| cancel / back | B (SDL 0, south) | Esc | CANCEL |
| pause | Start | P | CANCEL while idle |
| mute | Y (SDL 2, west) | M | panel SOUND / MUTED chip |
| cycle piece | L / R | Q / E / Tab | tap tray slot |
| move | D-pad / left stick | arrows / WASD | tap a cell or drag |

X (SDL 3) is unbound since v3.2.0 — rotation was removed.

## How the rewrite is kept honest

`reference/pygame/` is a **byte-identical copy** of the TSP edition's pure logic. `scripts/parity_ref.py`
imports it unmodified and serialises every state; `scripts/parity.ts` replays the same actions through
`src/core/` and diffs:

- 24 piece shapes × 4 rotations, 4 pools (16 / 23 / 17 / 92 entries), 8 UI groups
- 1500 generated boards through `resolve()` (945 multi-wave), comparing board-after, wave count, bomb
  sets and blast sets
- 4 difficulties × 400 random actions, snapshot after **every** action
- 4 bot runs to game over (~160 turns), comparing score, chain length, counters, tray and grid
- the RNG itself: a 32-bit mulberry32 injected into both sides, 25-draw streams identical

Current result: **2760 snapshots, 0 mismatches**. The two v3.2.0 rule deltas are declared explicitly as
`VariantGame` in the harness; everything else is still reference code, so unintended drift still fails.

## Committed gates

| Gate | Fails on |
|---|---|
| `geometry.ts` | content outside 1280 × 720, dead space below the board > 22 %, tray aspect drift > 5 %, touch target < 6 mm, the custom screen overlapping again |
| `fit.ts` | any label wider than its box, or instruction text below 0.20° / decorative text below 0.14°, across 4 device profiles × 3 input modes × 6 screens |
| `behaviour.ts` | any **real** key or touch input doing nothing (injected actions do not count), an invisible mute state, keyboard names on a touch device, a result card accepting the press that created it, a PWA that cannot reload offline, a single file that touches the network |

## What the gates and probes caught (all fixed)

0. **v3.0.0 shipped a dead keyboard** — `beginFrame()` cleared the event set before the frame read it, so
   every real keypress was dropped; injected-action tests never touched that path. Now it drains, and the
   gate presses real keys and real touch points.
1. **Custom-config screen overlap** — `START GAME` / `BACK` sat on the `ALL-BOMB EVERY N TURNS` row and the
   interval chips hung 8 px past the panel. Re-spaced, locked by the geometry gate.
2. **Mute was invisible** — audio only. The panel now shows a `SOUND` / `MUTED` chip.
3. **Touch devices were told to press A / X / B** — hints are now per input mode.
4. **Unreadable feedback** — invalid preview 1.26 : 1, cursor on blocks 2.30 : 1, blast tint on blocks
   1.02 : 1. All three re-cut to pass contrast, with non-colour cues added.
5. **83.6 % of a session was locked out** — flat 550 ms per wave, worst turn 6.6 s. Now a 340 → 120 ms
   curve, `A` skips a wave, and a 220 ms input buffer keeps the last press.
6. **Rule changes (v3.2.0)** — rotation removed; a 2 × 2 bomb square merges the moment it lands.

## Architecture

```
src/core/      pure rules — the only layer that must match the reference
src/app/       canvas renderer, input model, screens, audio, storage (never imported by core)
electron/      offline-by-construction desktop shell (cancels every http(s) request)
android/       Capacitor project (compileSdk 36, locked landscape)
scripts/       parity oracle, gates, packaging, icons, single-file builder
reference/     byte-identical copy of the TSP edition's logic, used as the oracle
```

## Signing

`android/bombliss-release.jks` + `android/keystore.properties` stay local and are git-ignored. The release
certificate is `CN=1010 Bombliss`, SHA-256
`88:A6:D3:1A:11:A2:DE:D0:B8:C7:40:15:35:11:1C:FB:C7:C9:30:68:FF:9E:8B:0B:16:E3:36:38:2A:6D:20:B2`.
Back it up outside the repo: losing it means everyone who already installed a build stops getting updates.
CI needs `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PROPERTIES` to sign the APK.

## Known gaps

- Windows build packaged but never launched; APK signed and inspected but not installed on hardware.
- No playtest: the difficulty curve, wave timing and weights are copied from the reference. Only bot
  numbers exist for "how much harder" after removing rotation (mean survival −5 %).
- No i18n: UI copy is English, as in the TSP build.
- No store assets, no privacy policy, no iOS target.
- CI (`release.yml`) needs `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PROPERTIES` to sign the APK.
