# 1010! Bombliss — one TypeScript source, five targets

10 × 10 block placement (1010!) plus Bombliss bomb chains. The **TSP edition** (TrimUI Smart Pro) is
the canon for rules and controls; everything here is that game, re-expressed as a single source tree
that ships to web, a single offline HTML file, an offline PWA, Electron desktop and Android.

![title](docs/screenshot-title.png)
![in play](docs/screenshot-game.png)

Repositories (same tree, both public):

- GitHub: <https://github.com/kurolam0616/1010-bombliss-unified> ·
  [releases](https://github.com/kurolam0616/1010-bombliss-unified/releases)
- Gitea: <http://100.116.23.101:3333/kurolam0616/1010-bombliss-unified> ·
  [releases](http://100.116.23.101:3333/kurolam0616/1010-bombliss-unified/releases)

Each release carries the APK, the single-file HTML, and the Linux and Windows zips.

| Target | Artefact | Size | Verified how |
|---|---|---|---|
| Web | `dist/` (vite) | 157 KB JS + 1.4 KB HTML | gates drive it in Chromium |
| Single file | `dist-single/index.html` | 288 KB, **1 file** | boots from a lone temp dir over `file://`, zero network requests |
| PWA | `dist/` + `sw.js` | same as web | service worker activates, context goes offline, reload still plays |
| Desktop | `out/Bombliss1010-linux-x64/` + `.zip` | 263 MB / 105 MB | launched under Xvfb and screenshotted |
| Desktop | `out/Bombliss1010-win32-x64/` + `.zip` | 269 MB / 114 MB | packaged (not launched: no Windows host here) |
| Android | `out/Bombliss1010-3.0.0-release.apk` | 4.9 MB | `apksigner` v2 + `aapt2 badging`; not installed on a device |

Rules live in [`RULES.md`](RULES.md). Rule changes: RULES.md → `src/core/` → rebuild every target.

## Quick start

```bash
npm ci
npm run dev            # http://127.0.0.1:5173
npm run build          # dist/ + dist-single/index.html
npm run verify         # typecheck → unit → parity → build → 3 gates
```

Ship:

```bash
npm run package:linux  # out/Bombliss1010-linux-x64(.zip)
npm run package:win    # out/Bombliss1010-win32-x64(.zip)
npm run android:sync && (cd android && ./gradlew assembleRelease)
```

## How the rewrite is kept honest

`reference/pygame/` is a **byte-identical copy** of the TSP edition's pure logic (grid, blast, pieces,
game, constants, custom config). `scripts/parity_ref.py` imports it from that path, never
re-implements it, and serialises snapshots; `scripts/parity.ts` replays the same actions through
`src/core/` and diffs:

- 24 piece shapes × 4 rotations, 4 pools (16 / 23 / 17 / 92 entries), 8 UI groups
- 1500 generated boards through `resolve()` (945 of them multi-wave), comparing board-after, wave
  count, bomb sets, blast sets and large-bomb rolls
- 4 × 400 random actions (select / cycle / move / rotate / place / cancel / wave advance), snapshot
  after **every** action
- 4 bot runs up to game over (~160 turns each), comparing score, chain length, counters, tray and grid
- the RNG itself: a 32-bit mulberry32 injected into both sides, 25-draw streams identical

Current result: **0 mismatches**. Everything the player can observe (rule-wise) is the reference
implementation's answer, not a re-reading of it.

## Committed gates

| Gate | Fails on |
|---|---|
| `scripts/gates/behaviour.ts` — real input | any dead **real** key/touch input (injected actions do not count: v3.0.0 shipped with a dead keyboard because the gate only injected) |
| `scripts/gates/geometry.ts` | content outside 1280×720, dead space below the board > 22 %, tray aspect drift > 5 %, touch target < 6 mm, or the custom screen rows overlapping again |
| `scripts/gates/fit.ts` | any label wider than its box, or instruction text below 0.20° / decorative text below 0.14° of subtended angle, across 4 device profiles × 3 input modes × 6 screens (1336 labels) |
| `scripts/gates/behaviour.ts` | a dead input, an invisible mute state (chip pixels identical), a touch device showing keyboard names, a game-over card accepting the press that created it, a PWA that cannot reload offline, or a single file that touches the network |

The gates and the feel probes (`05-shots/bombliss-feel/`) found these real defects, all fixed here:

0. **Keyboard was dead in v3.0.0** — `beginFrame()` cleared the event set *before* the frame read it,
   so every real keypress was dropped. Injected-action tests never touched that path. Fixed by
   draining instead of clearing, and the gate now presses real keys and taps real touch points.

1. **Custom-config screen overlap** — `START GAME` / `BACK` were drawn on top of the
   `ALL-BOMB EVERY N TURNS` row and the interval chips hung 8 px past the panel edge. Rows re-spaced
   (see `CUSTOM` in `src/app/layout.ts`).
2. **Mute was invisible** — audio-only. The panel now carries a `SOUND` / `MUTED` chip.
3. **Touch devices were told to press `A` / `X` / `B`** — hints are now mode-aware.
4. **Unreadable feedback** — the invalid placement preview measured 1.26 : 1, the cursor vanished on
   blocks (2.30 : 1) and the blast tint on blocks was 1.02 : 1. All three re-cut to pass contrast.
5. **Rule change (v3.2.0)**: rotation removed (pieces are placed as generated — this is closer to the
   original 1010!, where you never rotate) and a completed 2 × 2 bomb square now merges the moment it is
   placed instead of only inside the blast resolver. See `RULES.md` §10b.
6. **84 % of a session was locked out** — flat 550 ms per chain wave, worst turn 6.6 s. Now a
   340→120 ms curve, `A` skips a wave, and a 220 ms input buffer keeps the last press.

## Structure

```
src/core/          pure rules — the only layer that must match the reference
  constants.ts     board size, cell enum, palette, score formatting
  rng.ts           mulberry32 + randrange/randint/shuffle (bit-identical to the oracle)
  pieces.ts        24 shapes, pools, rotation, generation, custom config
  grid.ts          placement, filled lines, large-bomb merge/rollback
  blast.ts         blast tables + BFS chain resolver
  game.ts          state machine (select → drag → place → waves → refill)
src/app/           browser/DOM layer, never imported by core
  layout.ts        1280×720 numbers + device profiles (mm and viewing distance)
  renderer.ts      live canvas drawing, measurement recording for the fit gate
  input.ts         keyboard / gamepad / pointer → the abstract action list
  screens.ts       title, custom config, game, modals
  audio.ts         9 WAV clips converted to AAC and inlined as data URLs
  storage.ts       per-difficulty best scores + mute
  app.ts           canvas fit, frame loop, screen switching, `__app` hooks
electron/main.cjs  offline-by-construction shell (cancels every http(s) request)
android/           Capacitor project (compileSdk 36, sensorLandscape)
scripts/           parity oracle, gates, packaging, icons, single-file builder
```

## Signing

`android/bombliss-release.jks` + `android/keystore.properties` are local and git-ignored. The release
certificate is `CN=1010 Bombliss`, SHA-256
`88:A6:D3:1A:11:A2:DE:D0:B8:C7:40:15:35:11:1C:FB:C7:C9:30:68:FF:9E:8B:0B:16:E3:36:38:2A:6D:20:B2`.
Back the keystore up somewhere other than this repo: losing it means a new package identity for anyone
who already installed a build.

CI (`.github/workflows/release.yml`) signs from two repository secrets:
`ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PROPERTIES`. Tag `v*` to publish web, both desktop
archives and the APK.

## Known gaps

- **Windows build is packaged but never launched** (no Windows host here); Linux was launched and
  screenshotted.
- **APK is signed and inspected, not installed** — no Android device or emulator (no `/dev/kvm`), so
  WebView touch, back-gesture and speaker output are unproven on hardware.
- **No playtest tuning**: the difficulty curves and 550 ms wave are copied from the reference, not
  re-tuned.
- **No i18n**: copy is English, as in the TSP build; the fit gate runs 3 input modes rather than 2
  languages.
- **Store submission** is out of scope: no Play listing assets, no privacy policy, no iOS target.
