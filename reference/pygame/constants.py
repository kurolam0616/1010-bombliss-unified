"""Constants — colors (web palette), sizes, enums.

Faithful port of the Flutter edition's theme.dart + models (web parity).
"""

# ── Enums ──
class Cell:
    EMPTY = 0
    BLOCK = 1
    BOMB = 2
    LARGE_BOMB = 3


class Difficulty:
    EASY = "easy"
    NORMAL = "normal"
    HARD = "hard"
    CUSTOM = "custom"

    ALL = (EASY, NORMAL, HARD, CUSTOM)


class GameState:
    IDLE = "idle"
    DRAGGING = "dragging"
    EXPLODING = "exploding"
    GAME_OVER = "game_over"


# ── Window ──
WINDOW_W = 1280          # TSP 原生解像度（橫向）
WINDOW_H = 720
FPS = 60
BOARD_ROWS = 10
BOARD_COLS = 10

# ── Palette（web style.css / theme.dart parity）──
class C:
    BG = (11, 11, 26)            # 0xFF0B0B1A
    BG2 = (20, 20, 48)           # 0xFF141430
    FG = (216, 216, 232)         # 0xFFD8D8E8
    DIM = (138, 138, 162)        # 0xFF8A8AA2
    ACC = (255, 107, 53)         # 0xFFFF6B35  orange accent
    BLUE = (91, 141, 239)        # 0xFF5B8DEF
    RED = (224, 64, 64)          # 0xFFE04040
    PURPLE = (176, 64, 224)      # 0xFFB040E0
    GOLD = (255, 215, 0)         # 0xFFFFD700

    # Board
    BOARD_BG = (26, 26, 58)      # 0xFF1A1A3A
    GRID_LINE = (42, 42, 74)     # 0xFF2A2A4A
    BLOCK = (91, 141, 239)       # 0xFF5B8DEF
    BLOCK_BORDER = (122, 175, 255)  # 0xFF7AAFFF
    BOMB = (224, 64, 64)         # 0xFFE04040
    BOMB_BORDER = (240, 104, 104)   # 0xFFF06868
    LARGE_BOMB = (176, 64, 224)  # 0xFFB040E0
    LARGE_BOMB_BORDER = (208, 104, 240)  # 0xFFD068F0
    GHOST_OK = (0, 220, 100)     # alpha 0x59 (89)
    GHOST_NO = (220, 0, 0)       # alpha 0x59
    CURSOR = (255, 215, 0)       # 0xFFFFD700


def fmt_score(n: int) -> str:
    """千位分隔（web fmtScore parity）"""
    s = str(n)
    out = []
    for i, ch in enumerate(s):
        if i > 0 and (len(s) - i) % 3 == 0:
            out.append(",")
        out.append(ch)
    return "".join(out)
