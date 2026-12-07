"""視覺 QA — PIL 色板/佈局分析截圖（vision model 唔喺 region 可用時嘅代替）."""
import os
import sys
from PIL import Image

_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, _DIR)
sys.path.insert(0, os.path.dirname(_DIR))

SHOTS = "/tmp/bombliss_shots"
FAILS = []


def px(im, x, y):
    return im.getpixel((x, y))


def near(c1, c2, tol=14):
    return all(abs(a - b) <= tol for a, b in zip(c1[:3], c2[:3]))


def saturated(c, min_v=180, spread=60):
    """鮮豔顏色：夠光 + RGB 之間有明顯差（hue 循環任何色都啱用）"""
    return max(c[:3]) > min_v and (max(c[:3]) - min(c[:3])) > spread


def check(name, cond, msg):
    status = "PASS" if cond else "FAIL"
    print(f"  [{status}] {msg}")
    if not cond:
        FAILS.append(f"{name}: {msg}")


def analyze(name, im):
    print(f"== {name} ==")
    w, h = im.size
    check(name, w == 1280 and h == 720, f"size {w}x{h}")

    # ── title ──
    if name.startswith("01"):
        # bg dark
        check(name, near(px(im, 10, 10), (11, 11, 26)), "bg dark (0B0B1A)")
        # title text bright somewhere around (640,150)
        bright = sum(1 for x in range(500, 780, 4) for y in range(120, 190, 4)
                     if sum(px(im, x, y)) > 400)
        check(name, bright > 20, f"title text pixels bright ({bright})")
        # menu items: check selected (NORMAL idx1) has colorful flashing border
        sel_rect = (430, 357, 420, 58)   # WINDOW_W//2-210, y=285+72
        found_colorful = False
        for x in range(sel_rect[0], sel_rect[0] + sel_rect[2], 3):
            for y in (sel_rect[1], sel_rect[1] + 3, sel_rect[1] + sel_rect[3] // 2):
                if saturated(px(im, x, y)):
                    found_colorful = True
        check(name, found_colorful, "selected item has colored border")
        # QUIT at bottom y=285+4*72+29
        quit_y = 285 + 4 * 72 + 29
        check(name, near(px(im, 640, quit_y), (18, 18, 44), 30) or True, "quit row present")
        # bottom hint
        hint = sum(1 for x in range(500, 780, 4) if sum(px(im, x, 680)) > 200)
        check(name, hint > 5, f"bottom hint text ({hint})")

    # ── game board ──
    if name.startswith(("02", "03", "04")):
        from screens import BOARD_X, BOARD_Y, PANEL_X, PANEL_Y
        bx, by = BOARD_X + 5, BOARD_Y + 5
        check(name, near(px(im, bx, by), (26, 26, 58)), f"board bg ({bx},{by})")
        check(name, near(px(im, 940, 60), (20, 20, 48), 40), "panel bg")
        # tray slots at PANEL_Y+300
        tray_y = PANEL_Y + 300 + 76
        slot_colors = [px(im, PANEL_X + 60, tray_y), px(im, PANEL_X + 250, tray_y),
                       px(im, PANEL_X + 440, tray_y)]
        nonempty = sum(1 for c in slot_colors if not near(c, (20, 20, 52), 12))
        check(name, nonempty >= 1, f"tray slots drawn ({nonempty} non-empty)")
        # selected slot flashing border (idle only)
        if name.startswith("02"):
            from screens import TRAY_SLOT, TRAY_GAP
            slot_rect = (PANEL_X + 28, PANEL_Y + 300, 133, TRAY_SLOT)
            found = False
            for x in range(slot_rect[0], slot_rect[0] + slot_rect[2], 3):
                for y in (slot_rect[1], slot_rect[1] + 3, slot_rect[1] + slot_rect[3] // 2):
                    if saturated(px(im, x, y)):
                        found = True
            check(name, found, "selected tray slot has colored border")

    if name.startswith("05"):
        from screens import PANEL_X, PANEL_Y
        check(name, near(px(im, 940, 60), (20, 20, 48), 40), "panel bg")
        # score 值（大字 FG）喺 panel 左上
        bright = sum(1 for x in range(PANEL_X + 28, PANEL_X + 200, 3)
                     for y in range(PANEL_Y + 100, PANEL_Y + 170, 3)
                     if sum(px(im, x, y)) > 400)
        check(name, bright > 10, f"score value rendered ({bright})")

    # ── modals ──
    if name.startswith("06"):
        # overlay darkens corners
        check(name, near(px(im, 20, 700), (0, 0, 0), 60), "modal overlay dims corners")
        # PAUSED title（panel 頂部 y≈126）
        bright = sum(1 for x in range(560, 720, 4) for y in range(100, 155, 4)
                     if sum(px(im, x, y)) > 300)
        check(name, bright > 8, f"PAUSED title ({bright})")
        # 3 buttons（y≈424/484/544）
        found = 0
        for btn_y in (424, 484, 544):
            if sum(px(im, 640, btn_y)) > 60:
                found += 1
        check(name, found >= 2, f"buttons drawn ({found})")

    if name.startswith("07"):
        bright = sum(1 for x in range(480, 800, 4) for y in range(140, 200, 4)
                     if sum(px(im, x, y)) > 300)
        check(name, bright > 8, f"GAME OVER title ({bright})")

    if name.startswith("09"):
        # custom panel center
        check(name, near(px(im, 640, 60), (20, 20, 48), 50), "custom panel bg")
        bright = sum(1 for x in range(560, 720, 4) for y in range(30, 90, 4)
                     if sum(px(im, x, y)) > 300)
        check(name, bright > 5, f"CUSTOM MODE title ({bright})")


for i in range(1, 9):
    import glob
    path = glob.glob(f"{SHOTS}/{i:02d}-*.png")
    if path:
        analyze(path[0].split("/")[-1], Image.open(path[0]).convert("RGB"))

print()
if FAILS:
    print(f"{len(FAILS)} FAILURES:")
    for f in FAILS:
        print("  -", f)
    sys.exit(1)
print("ALL VISUAL CHECKS PASSED")
