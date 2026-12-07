# 1010! Bombliss — TrimUI Smart Pro Port

10×10 puzzle game mixing **1010!** with **Bombliss** bomb-chain mechanics —
runs on TrimUI Smart Pro (TG5040) native OS Ports tab.

## 安裝

1. 解壓 `Bombliss1010_TSP-v2.0.0.zip`
2. 將 `Bombliss1010` 資料夾放入 SD 卡 `Ports/` 目錄：

```
/mnt/SDCARD/Ports/Bombliss1010/
├── config.json
├── launch.sh
├── icon.png
├── gamecontrollerdb.txt
├── python/          # arm64 Python 3.11（python-build-standalone）
├── pygame/          # pygame aarch64 wheel
├── pygame.libs/
└── game/            # 遊戲本體（純 Python + sfx/）
```

3. 插入 SD 卡 → 原生 OS 嘅 **Ports tab** 會見到「1010! Bombliss」→ 撳入去玩

## Controls（標準 mapping：A=確認，B=返回）

| 掣 | 動作 |
|----|------|
| D-pad ←→ | 揀 piece（IDLE）/ 移動 cursor（DRAGGING） |
| D-pad ↑↓ | 移動 cursor |
| **A** | 揀 piece / 放置 |
| **X** | 旋轉（拖緊時） |
| **B** | 取消拖放 / 返回 |
| **Start** | 暫停 |
| **Y** | 靜音 |
| L / R | Tray 循環 |

## 技術細節（跟 Bomberman-fan-game TSP 實測流程）

- `launch.sh` 會用 TSP 系統 SDL 覆蓋 pygame wheel 自帶 SDL（`cp`，FAT 唔支援 symlink）
  — 因為只有 TSP 系統 SDL（2.30.8，`/usr/trimui/lib`）支援 **mali** video driver
- `SDL_VIDEODRIVER=mali` 由系統 SDL 預設
- `PYTHONPATH=$GAMEDIR:$GAMEDIR/game`、`LD_LIBRARY_PATH` 指 `pygame.libs`
- `HOME=$GAMEDIR` → best scores 存喺 SD 卡 `game/settings.json`
- 音效用 `SDL_AUDIODRIVER=alsa`

## Debug

冇 SSH — `launch.sh` 會寫 `log.txt` 去 Ports 目錄。開唔到 game 就睇 `log.txt`。

## 本地開發

```bash
cd ../../pygame
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python3 main.py          # 視窗 1280×720
python3 main.py --fullscreen
```
