"""Game state machine tests — flow, scoring, game over (Flutter parity)."""
import random
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from constants import Cell, Difficulty, GameState
from custom_config import CustomConfig
from game import Game
from pieces import Piece


def make_game(difficulty=Difficulty.NORMAL, rng_seed=1, custom_config=None):
    return Game(difficulty=difficulty, custom_config=custom_config, rng=random.Random(rng_seed))


def test_init_state():
    g = make_game()
    assert len(g.pieces) == 3
    assert g.state == GameState.IDLE
    assert g.score == 0
    assert g.bomb_interval == 5
    assert g.bomb_piece_counter == 5
    assert g.selected_piece_idx == 0
    assert g.cursor_r == 5 and g.cursor_c == 5


def test_select_and_cancel():
    g = make_game()
    g.select_piece(1)
    assert g.state == GameState.DRAGGING
    assert g.dragged is not None
    assert g.drag_idx == 1
    g.cancel_drag()
    assert g.state == GameState.IDLE
    assert g.dragged is None


def test_select_invalid_idx():
    g = make_game()
    g.select_piece(99)
    assert g.state == GameState.IDLE
    g.select_piece(-1)
    assert g.state == GameState.IDLE


def test_cycle_selection_wraps():
    g = make_game()
    assert g.selected_piece_idx == 0
    g.cycle_selection(1)
    assert g.selected_piece_idx == 1
    g.cycle_selection(1)
    assert g.selected_piece_idx == 2
    g.cycle_selection(1)
    assert g.selected_piece_idx == 0  # wraps
    g.cycle_selection(-1)
    assert g.selected_piece_idx == 2  # wraps back


def test_cursor_clamped():
    g = make_game()
    g.move_cursor(-99, 99)
    assert g.cursor_r == 0 and g.cursor_c == 9


def test_place_piece_refills_and_bomb_counter():
    g = make_game()
    # place a non-bomb piece
    piece = g.pieces[0]
    for idx, p in enumerate(g.pieces):
        if not p.is_bomb_piece:
            piece = p
            g.select_piece(idx)
            break
    # find a valid spot
    for r in range(10):
        for c in range(10):
            if g.grid.can_place(g.dragged.blocks, r, c):
                g.set_cursor(r, c)
                break
        else:
            continue
        break
    g.place_piece()
    assert g.turn_count == 1
    assert len(g.pieces) == 3  # refilled
    assert g.state in (GameState.IDLE, GameState.EXPLODING)
    assert g.bomb_piece_counter == 4  # decremented (non-bomb piece)


def test_place_all_bomb_piece_resets_counter():
    g = make_game(rng_seed=2)
    # force a bomb piece into the tray
    p = Piece("h3", [[0, 0], [0, 1], [0, 2]])
    from pieces import make_all_bombs
    make_all_bombs(p)
    g.pieces[0] = p
    g.bomb_piece_counter = 2
    g.select_piece(0)
    for r in range(10):
        for c in range(10):
            if g.grid.can_place(g.dragged.blocks, r, c):
                g.set_cursor(r, c)
                break
        else:
            continue
        break
    g.place_piece()
    assert g.bomb_piece_counter == g.bomb_interval  # reset to 5


def test_place_invalid_position_cancels():
    g = make_game()
    g.select_piece(0)
    # fill the whole board except one cell
    g.grid.data = [[Cell.BLOCK] * 10 for _ in range(10)]
    g.grid.set(0, 0, Cell.EMPTY)
    # drag a 2-block piece to a position where it can't fit
    g.set_cursor(0, 0)
    if len(g.dragged.blocks) == 1:
        g.valid_pos = True  # dot fits
        placed = g.place_piece()
        assert placed is True
        assert g.state == GameState.IDLE
        assert g.dragged is None
    else:
        assert not g.valid_pos
        placed = g.place_piece()   # Fix 7: 回傳 False
        assert placed is False
        assert g.state == GameState.IDLE
        assert g.dragged is None


def test_place_valid_returns_true():
    g = make_game()
    g.select_piece(0)
    for r in range(10):
        for c in range(10):
            if g.grid.can_place(g.dragged.blocks, r, c):
                g.set_cursor(r, c)
                break
        else:
            continue
        break
    assert g.valid_pos
    assert g.place_piece() is True
    assert g.turn_count == 1


def test_game_over_when_no_fit():
    g = make_game()
    # fill board completely except one cell → any multi-block piece can't fit
    g.grid.data = [[Cell.BLOCK] * 10 for _ in range(10)]
    g.grid.set(0, 0, Cell.EMPTY)
    # ensure all tray pieces are 2+ blocks
    for i in range(3):
        g.pieces[i] = Piece("h2", [[0, 0], [0, 1]])
    g.end_turn()
    assert g.state == GameState.GAME_OVER


def test_can_fit_any_rotations():
    """A rotated piece that fits must be found（web pitfall #14）"""
    g = make_game()
    # board: single empty cell at (0,0); v3 rotated can't fit anywhere except
    # as h3 in row 0 → verify can_fit_any finds it via rotation
    g.grid.data = [[Cell.BLOCK] * 10 for _ in range(10)]
    g.grid.data[0][0] = Cell.EMPTY
    g.grid.data[0][1] = Cell.EMPTY
    g.grid.data[0][2] = Cell.EMPTY
    g.pieces = [Piece("v3", [[0, 0], [1, 0], [2, 0]])]
    assert g.can_fit_any()  # v3 rotated 90° = h3 fits row 0


def test_explode_flow_and_scoring():
    """Full flow: place bomb on a filled row → explode → waves → end turn."""
    g = make_game()
    # build a board where placing piece triggers explosion:
    # fill row 4 except (4,5); place a 1-block bomb piece at (4,5)
    g.grid.data = [[Cell.EMPTY] * 10 for _ in range(10)]
    for c in range(10):
        if c != 5:
            g.grid.set(4, c, Cell.BLOCK)
    g.pieces = [Piece("dot", [[0, 0]], bombs=[1]), Piece("dot", [[0, 0]]), Piece("dot", [[0, 0]])]
    g.select_piece(0)
    g.set_cursor(4, 5)
    assert g.valid_pos
    g.place_piece()
    assert g.state == GameState.EXPLODING
    assert len(g.chain) >= 1
    assert g.total_filled == 1
    # advance through waves
    n = len(g.chain)
    for _ in range(n + 1):
        g.advance_wave()
    assert g.state in (GameState.IDLE, GameState.GAME_OVER)
    # scoring: cleared cells × (1 + wave) + total_filled
    assert g.total_cleared > 0
    assert g.score > 0
    assert g.max_chain >= 1


def test_scoring_exact():
    """Wave 0: cross blast over filled row → 3 non-empty cells cleared.
    Per cell: 1*(1+wave) + total_filled → 3 × (1 + 1) = 6（web parity）"""
    g = make_game()
    g.grid.data = [[Cell.EMPTY] * 10 for _ in range(10)]
    for c in range(10):
        if c != 5:
            g.grid.set(4, c, Cell.BLOCK)
    g.pieces = [Piece("dot", [[0, 0]], bombs=[1]), Piece("dot", [[0, 0]]), Piece("dot", [[0, 0]])]
    g.select_piece(0)
    g.set_cursor(4, 5)
    g.place_piece()
    g.advance_wave()
    assert g.total_cleared == 3
    assert g.score == 3 * (1 + 1)  # 6


def test_bomb_interval_spawns_all_bomb_piece():
    g = make_game(rng_seed=4)
    g.bomb_interval = 3
    g.bomb_piece_counter = 1
    # place any piece to decrement counter to 0 → next refill spawns all-bomb
    piece = g.pieces[0]
    g.select_piece(0)
    for r in range(10):
        for c in range(10):
            if g.grid.can_place(g.dragged.blocks, r, c):
                g.set_cursor(r, c)
                break
        else:
            continue
        break
    g.place_piece()
    assert g.bomb_piece_counter == 0
    assert any(p.is_bomb_piece for p in g.pieces)


def test_custom_game_uses_custom_pieces():
    cfg = CustomConfig(selected_pieces=["sq9", "h5"], bombs_per_piece=0, bomb_piece_interval=0)
    g = make_game(difficulty=Difficulty.CUSTOM, custom_config=cfg, rng_seed=6)
    assert g.custom_config is not None
    assert all(p.name in ("sq9", "h5") for p in g.pieces)
    assert g.bomb_interval == 0  # interval off


def test_custom_default_config_when_none():
    g = Game(difficulty=Difficulty.CUSTOM, rng=random.Random(1))
    assert g.custom_config is not None
    assert len(g.custom_config.selected_pieces) == 23


def test_get_state_summary():
    g = make_game()
    s = g.get_state_summary()
    assert s.score == 0
    assert s.difficulty == Difficulty.NORMAL
    assert s.pieces_placed == 0
    assert s.bombs_used == 0
    assert s.max_chain == 0
