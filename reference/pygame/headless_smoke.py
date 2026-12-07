"""Headless smoke test — dummy driver 跑全流程 + 出 PNG 截圖（視覺 QA）。

流程：title → start easy → idle → select piece → drag/move → place →
      pause modal → resume → 強制 game over → GO modal。
"""
import os
import sys
import time

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")

_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, _DIR)                    # tests/
sys.path.insert(0, os.path.dirname(_DIR))    # pygame/

import pygame

from constants import Difficulty, GameState, WINDOW_H, WINDOW_W
from game import Game
from input_manager import InputManager
from screens import GameScreen, Renderer, TitleScreen
from settings import load_settings

OUT = "/tmp/bombliss_shots"
os.makedirs(OUT, exist_ok=True)


def fake_key(im, key):
    """直接餵 KEYDOWN event 俾 input manager（唔經 pygame 事件佮）"""
    ev = pygame.event.Event(pygame.KEYDOWN, key=key)
    im.update([ev])


def shot(screen, renderer, app, name):
    app.draw(time.time())
    pygame.display.flip()
    pygame.image.save(screen, os.path.join(OUT, name))
    print("  saved", name)


def main():
    pygame.init()
    screen = pygame.display.set_mode((WINDOW_W, WINDOW_H))
    renderer = Renderer(screen)
    settings_data = load_settings()
    im = InputManager()
    title = TitleScreen(settings_data)

    print("== title ==")
    title.draw(renderer, 0.5)
    pygame.display.flip()
    pygame.image.save(screen, os.path.join(OUT, "01-title.png"))

    # select EASY (focus starts at NORMAL=1 → up once → EASY=0)
    print("== start EASY ==")
    fake_key(im, pygame.K_UP)
    action = title.handle(im)
    assert action is None, action
    fake_key(im, pygame.K_RETURN)
    action = title.handle(im)
    print("  title action:", action)
    assert action and action[0] == "start" and action[1] == Difficulty.EASY

    game = Game(difficulty=Difficulty.EASY, rng=None)
    gs = GameScreen(game, settings_data, on_exit=lambda: None, on_restart=lambda: None)
    # monkey-patch restart to raise so we know it fired
    restarted = {"n": 0}
    gs.on_restart = lambda: restarted.__setitem__("n", restarted["n"] + 1)

    print("== idle ==")
    gs.draw(renderer, 1.0)
    pygame.image.save(screen, os.path.join(OUT, "02-idle.png"))

    # Fix 6: idle 郁 cursor（up/down）
    print("== idle cursor move ==")
    start_r = game.cursor_r
    fake_key(im, pygame.K_DOWN)
    gs.handle(im, 16)
    assert game.cursor_r == min(9, start_r + 1), (start_r, game.cursor_r)
    print("  cursor moved:", start_r, "->", game.cursor_r)

    # Fix 5: idle B/Esc → pause
    print("== idle back=pause ==")
    fake_key(im, pygame.K_ESCAPE)
    gs.handle(im, 16)
    assert gs.paused and gs.pause_modal is not None
    fake_key(im, pygame.K_RETURN)   # Resume
    gs.handle(im, 16)
    assert not gs.paused
    print("  idle Esc toggles pause ok")

    # cycle tray
    print("== cycle tray ==")
    fake_key(im, pygame.K_RIGHT)
    gs.handle(im, 16)
    assert game.selected_piece_idx == 1
    gs.draw(renderer, 1.1)
    pygame.image.save(screen, os.path.join(OUT, "03-cycle.png"))

    # pick up piece
    print("== pick up ==")
    fake_key(im, pygame.K_RETURN)
    gs.handle(im, 16)
    assert game.state == GameState.DRAGGING, game.state
    gs.draw(renderer, 1.2)
    pygame.image.save(screen, os.path.join(OUT, "04-drag.png"))

    # move cursor + place（自動搵 valid 位置 — 唔靠猜）
    print("== place ==")
    for r in range(10):
        for c in range(10):
            if game.grid.can_place(game.dragged.blocks, r, c):
                game.set_cursor(r, c)
                break
        else:
            continue
        break
    assert game.valid_pos
    fake_key(im, pygame.K_RETURN)
    gs.handle(im, 16)
    assert game.turn_count == 1
    # advance explosion if any
    for _ in range(10):
        gs.update(600)
    gs.draw(renderer, 1.5)
    pygame.image.save(screen, os.path.join(OUT, "05-after-place.png"))
    print("  score:", game.score, "state:", game.state)

    # pause
    print("== pause ==")
    fake_key(im, pygame.K_p)
    gs.handle(im, 16)
    assert gs.paused and gs.pause_modal is not None
    gs.draw(renderer, 2.0)
    pygame.image.save(screen, os.path.join(OUT, "06-pause.png"))
    fake_key(im, pygame.K_RETURN)   # Resume
    gs.handle(im, 16)
    assert not gs.paused
    print("  resumed ok")

    # mute toggle
    print("== mute ==")
    fake_key(im, pygame.K_m)
    gs.handle(im, 16)
    assert settings_data["muted"] is True
    fake_key(im, pygame.K_m)
    gs.handle(im, 16)
    assert settings_data["muted"] is False
    print("  mute toggle ok")

    # ── 真正爆炸路徑：填滿 row 4 剩 (4,5)，放 1-block 炸彈 ──
    print("== explosion ==")
    game.grid.data = [[0] * 10 for _ in range(10)]
    for c in range(10):
        if c != 5:
            game.grid.set(4, c, 1)
    from pieces import Piece
    game.pieces = [Piece("dot", [[0, 0]], bombs=[1]),
                   Piece("dot", [[0, 0]]), Piece("dot", [[0, 0]])]
    game.select_piece(0)
    game.set_cursor(4, 5)
    assert game.valid_pos
    fake_key(im, pygame.K_RETURN)
    gs.handle(im, 16)
    assert game.state == GameState.EXPLODING, game.state
    assert len(game.chain) >= 1
    assert len(gs.particles) > 0
    assert isinstance(gs.chain_label, list) and len(gs.chain_label) >= 1, gs.chain_label
    gs.draw(renderer, 2.5)
    pygame.image.save(screen, os.path.join(OUT, "06-explode.png"))
    # advance 2 waves
    gs.update(600)
    gs.update(600)
    assert game.state in (GameState.IDLE, GameState.GAME_OVER)
    assert game.total_cleared == 3   # row 4 3 cells + none else
    assert game.score > 0
    gs.draw(renderer, 2.6)
    pygame.image.save(screen, os.path.join(OUT, "07-after-explode.png"))
    print("  explosion ok, score:", game.score, "chain:", len(game.chain))

    # force game over
    print("== game over ==")
    game.grid.data = [[1] * 10 for _ in range(10)]
    game.grid.data[0][0] = 0
    for i in range(3):
        game.pieces[i] = Piece("h2", [[0, 0], [0, 1]])
    game.end_turn()
    assert game.state == GameState.GAME_OVER
    gs._show_game_over()
    assert gs.go_modal is not None
    gs.draw(renderer, 3.0)
    pygame.image.save(screen, os.path.join(OUT, "08-gameover.png"))
    print("  go modal shown, is_new_best:", gs.is_new_best)

    # play again
    print("== play again ==")
    fake_key(im, pygame.K_RETURN)
    gs.handle(im, 16)
    assert restarted["n"] == 1
    print("  restart fired:", restarted["n"])

    # custom config screen
    print("== custom config ==")
    from custom_config import CustomConfig
    from pieces import PIECE_GROUPS, default_custom_config
    from screens import CustomConfigScreen
    cs = CustomConfigScreen(default_custom_config())
    fake_key(im, pygame.K_RETURN)  # enter first group pieces mode
    action = cs.handle(im)
    assert cs.mode == "pieces", cs.mode
    fake_key(im, pygame.K_RIGHT)   # move chip
    cs.handle(im)
    fake_key(im, pygame.K_RETURN)  # toggle chip 2
    cs.handle(im)
    assert cs.cfg.selected_pieces.count("dot") == 0  # dot toggled off (was on)
    fake_key(im, pygame.K_ESCAPE)  # back to groups
    cs.handle(im)
    assert cs.mode == "groups"
    # navigate to interval row and change it
    fake_key(im, pygame.K_DOWN)
    cs.handle(im)
    fake_key(im, pygame.K_RIGHT)
    cs.handle(im)
    # navigate to START and confirm
    cs.group_focus = len(PIECE_GROUPS) + 2
    fake_key(im, pygame.K_RETURN)
    action = cs.handle(im)
    assert action and action[0] == "start", action
    cs.draw(renderer, 4.0)
    pygame.image.save(screen, os.path.join(OUT, "09-custom.png"))
    print("  custom start:", action)

    # custom game starts
    game2 = Game(difficulty=Difficulty.CUSTOM, custom_config=action[1])
    assert len(game2.pieces) == 3
    print("  custom game ok, pieces:", [p.name for p in game2.pieces])

    print("ALL SMOKE TESTS PASSED")
    pygame.quit()


if __name__ == "__main__":
    main()
