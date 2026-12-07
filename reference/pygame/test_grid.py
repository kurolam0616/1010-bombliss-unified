"""Grid tests — placement, filled lines, large bomb merge (Flutter parity)."""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from constants import Cell
from grid import Grid
from pieces import Piece


def empty_grid():
    return Grid()


def test_initial_grid_empty():
    g = empty_grid()
    assert g.count(Cell.EMPTY) == 100


def test_can_place_out_of_bounds():
    g = empty_grid()
    assert not g.can_place([[0, 0]], -1, 0)
    assert not g.can_place([[0, 0]], 10, 0)
    assert not g.can_place([[0, 0]], 0, 10)
    assert not g.can_place([[2, 0]], 9, 0)  # block would land on row 11
    assert g.can_place([[0, 0]], 0, 0)


def test_can_place_occupied():
    g = empty_grid()
    g.set(0, 0, Cell.BLOCK)
    assert not g.can_place([[0, 0]], 0, 0)
    assert g.can_place([[0, 0]], 0, 1)


def test_place_piece_block_and_bomb():
    g = empty_grid()
    p = Piece("h2", [[0, 0], [0, 1]], bombs=[1, 0])
    g.place(p, 5, 5)
    assert g.get(5, 5) == Cell.BOMB
    assert g.get(5, 6) == Cell.BLOCK
    assert g.get(4, 5) == Cell.EMPTY


def test_filled_rows():
    g = empty_grid()
    for c in range(10):
        g.set(3, c, Cell.BLOCK)
    assert g.filled_rows() == [3]
    # one empty cell → not filled
    g.set(3, 5, Cell.EMPTY)
    assert g.filled_rows() == []


def test_filled_cols():
    g = empty_grid()
    for r in range(10):
        g.set(r, 7, Cell.BLOCK)
    assert g.filled_cols() == [7]


def test_bombs_in_rc_dedup():
    g = empty_grid()
    g.set(2, 3, Cell.BOMB)
    g.set(2, 4, Cell.BLOCK)
    g.set(5, 3, Cell.BOMB)
    # row 2 full + col 3 full → bomb at (2,3) appears in both, must dedup
    for c in range(10):
        if c not in (3, 4):
            g.set(2, c, Cell.BLOCK)
    for r in range(10):
        if r not in (2, 5):
            g.set(r, 3, Cell.BLOCK)
    bombs = g.bombs_in_rc([2], [3])
    assert sorted(bombs) == [(2, 3), (5, 3)]


def test_merge_large_bombs_2x2():
    g = empty_grid()
    for (r, c) in [(0, 0), (0, 1), (1, 0), (1, 1)]:
        g.set(r, c, Cell.BOMB)
    formed = g.merge_large_bombs()
    assert formed == [(0, 0)]
    assert g.get(0, 0) == Cell.LARGE_BOMB
    assert g.get(1, 1) == Cell.LARGE_BOMB


def test_merge_does_not_merge_non_bomb():
    g = empty_grid()
    for (r, c) in [(0, 0), (0, 1), (1, 0)]:
        g.set(r, c, Cell.BOMB)
    g.set(1, 1, Cell.BLOCK)
    assert g.merge_large_bombs() == []
    assert g.count(Cell.LARGE_BOMB) == 0


def test_undo_large_bombs_restores_bomb():
    g = empty_grid()
    for (r, c) in [(0, 0), (0, 1), (1, 0), (1, 1)]:
        g.set(r, c, Cell.BOMB)
    formed = g.merge_large_bombs()
    g.undo_large_bombs(formed)
    assert g.count(Cell.LARGE_BOMB) == 0
    assert g.count(Cell.BOMB) == 4


def test_clone_independent():
    g = empty_grid()
    g.set(0, 0, Cell.BOMB)
    c = g.clone()
    c.set(0, 0, Cell.EMPTY)
    assert g.get(0, 0) == Cell.BOMB
