# 1010! Bombliss v3.1.0 — UI / UX / 手感 pass

規則完全冇改（parity 仍然 0 mismatch），呢一版全部係**呈現**層：可讀性、節奏、回饋。

## 最重要：v3.0.0 桌面版鍵盤是死的（已修）

`beginFrame()` 在讀取之前就清空了事件集合，而 `keydown` 是在兩幀之間到達 → **每一次按鍵都被丟掉**。
只有手掣與觸控能玩。之前的 gate 用注入動作，所以測不出來。

現在：真 `Enter` → 狀態改變 **3.2 ms**（改動前 12 次全部 miss）。Gate 也改成打真鍵盤、真觸控點。

## 可讀性（量出，唔係感覺）

| 項目 | 改動前 | 改動後 |
|---|---|---|
| 無效放置預覽 | 1.26 : 1（等於隱形） | 6.53 : 1 + 白色斜線（非顏色提示） |
| 游標壓在方塊上 | 2.30 : 1 | 深色底環 6.36 : 1 |
| 爆炸在方塊上 | 1.02 : 1 | 先壓暗 42%，暖色邊框 4.87 : 1 |
| 靜音 chip（紅字） | 3.54 : 1 | 9.39 : 1 |

順手修掉「整個棋盤白閃蓋住正在被清的格」：改成由中心向外的暗角光暈 + 棋盤邊框發光。

## 節奏（84% 時間唔能夠操作 → 可按 A 加速）

固定 550 ms / 波，用同一隻 parity bot 跑 1690 回合、5496 波：

| | 改動前 | 改動後 |
|---|---|---|
| 鎖住輸入的時間佔比 | 83.6% | 69.8%（按 A 加速可再大幅縮短） |
| 單回合最長鎖住 | 6.6 s（12 波） | 2.1 s（下限 90 ms/波 → 1.08 s） |

新增：波速曲線 340→120 ms、`confirm` 提前推波、220 ms 輸入緩衝（連鎖尾段按的鍵會在完結時生效）。

## 其他

- 第一次玩：三步 chips（PICK → MOVE → PLACE），按鍵說明依輸入裝置（觸控／手掣／鍵盤）自動變。
- 炸彈倒數：環形進度 + `N TURNS TO GO` / `READY`，唔再係一個無名數字。
- 分數滾動、落子彈一下、清格放大淡出、粒子由爆心向外有重力、震屏依波及格數、手機震動。
- 結算卡：同一個分數唔再出兩次，加一行死因。
- 尊重 `prefers-reduced-motion`：震屏、粒子、震動全部可關。

## 下載

| 檔案 | 用途 |
|---|---|
| `Bombliss1010-3.1.0-release.apk` | Android（minSdk 23 / targetSdk 36，已簽署） |
| `Bombliss1010-3.1.0.html` | 單檔離線版，296 KB，零網路請求 |
| `Bombliss1010-linux-x64.zip` | Linux 桌面 |
| `Bombliss1010-win32-x64.zip` | Windows x64 桌面 |

## 驗證

`npm run verify` 全綠：typecheck、14 個單元測試、parity（2950 snapshots / 1500 盤面、0 mismatch）、
build、3 個 gate（fit 量 1508 個 label、behaviour 含真鍵盤 7 項 + 真觸控 3 項）。
Linux 桌面版在 Xvfb 實跑；APK 驗簽未落機。

完整審查與量測：`03-deliverables/docs/bombliss-1010-unified/ui-ux-feel-review-3.1.0.md`。

---

# English

`v3.1.0` is a UI/UX/feel pass. No rule changed — parity stayed at 0 mismatches.

- **Fixed a shipped P0:** `beginFrame()` cleared the keyboard event set before the frame read it, so every
  real keypress was dropped and v3.0.0 was keyboard-unplayable. Injected-action tests never touched that
  path; the gate now presses real keys and real touch points (keydown → state change: 3.2 ms).
- **Readability, measured:** invalid placement preview 1.26 : 1 → 6.53 : 1 plus a non-colour slash cue;
  cursor over a block 2.30 : 1 → 6.36 : 1 with a dark halo; blast tint over blocks 1.02 : 1 → darkened
  cell + warm rim at 4.87 : 1; mute chip text 3.54 : 1 → 9.39 : 1. The full-board white flash was hiding
  the cells being cleared, so it became a peripheral vignette.
- **Pacing, measured:** a flat 550 ms per chain wave left the player unable to act for 83.6 % of a bot
  session (worst turn 6.6 s). Now a 340 → 120 ms curve, `A` skips a wave after 90 ms, and a 220 ms input
  buffer keeps the last press.
- **Feedback:** score roll, placement pop, clear afterimage, outward particles with gravity, shake
  scaled by blast size, haptics, and `prefers-reduced-motion` support.
- **UX:** first-run three-step onboarding that names the real controls per input mode, a ring gauge for
  the all-bomb countdown, and a game-over card that no longer prints the score twice.
