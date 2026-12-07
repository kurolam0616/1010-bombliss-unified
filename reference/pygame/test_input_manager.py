"""InputManager 測試 — TSP hat Y 反轉慣例（bomberman 實測）+ 按鍵 mapping。"""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import input_manager
from input_manager import HAT_DIRS, HAT_Y_INVERT, KEY_ACTIONS, KEY_DIRS, BTN_ACTIONS


def test_tsp_hat_y_invert_default():
    """TSP 目標機：hat (0,+1) = 實體「上」→ 導航 (-1, 0)"""
    assert HAT_Y_INVERT is True
    assert HAT_DIRS[(0, 1)] == (-1, 0)   # TSP hat 上
    assert HAT_DIRS[(0, -1)] == (1, 0)   # TSP hat 下
    assert HAT_DIRS[(-1, 0)] == (0, -1)  # 左
    assert HAT_DIRS[(1, 0)] == (0, 1)    # 右


def test_keyboard_dirs_standard():
    """鍵盤唔受 TSP hat quirk 影響"""
    assert KEY_DIRS[input_manager.pygame.K_UP] == (-1, 0)
    assert KEY_DIRS[input_manager.pygame.K_DOWN] == (1, 0)
    assert KEY_DIRS[input_manager.pygame.K_LEFT] == (0, -1)
    assert KEY_DIRS[input_manager.pygame.K_RIGHT] == (0, 1)


def test_actions_mapping():
    """標準 mapping：A=confirm，B=back（2026-08-19 用戶決定）"""
    assert BTN_ACTIONS["confirm"] == 0   # A
    assert BTN_ACTIONS["back"] == 1      # B
    assert BTN_ACTIONS["rotate"] == 2    # X
    assert BTN_ACTIONS["mute"] == 3      # Y
    assert BTN_ACTIONS["pause"] == 7     # Start
    assert input_manager.pygame.K_RETURN in KEY_ACTIONS["confirm"]
    assert input_manager.pygame.K_ESCAPE in KEY_ACTIONS["back"]
