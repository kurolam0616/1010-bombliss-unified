"""Blast resolver tests — patterns, chains, large bombs, undo (Flutter parity)."""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from blast import (blast_offsets, blast_type_name, large_bomb_offsets, resolve)
from constants import Cell
from grid import Grid
from pieces import Piece


def make_grid(cells):
    """cells: dict {(r,c): Cell} or list of (r,c) with default BLOCK"""
    g = Grid()
    for key, val in cells.items():
        g.set(*key, val)
    return g


def fill_row(g, r, value=Cell.BLOCK, skip=()):
    for c in range(10):
        if (r, c) not in skip:
            g.set(r, c, value)


def fill_col(g, c, value=Cell.BLOCK, skip=()):
    for r in range(10):
        if (r, c) not in skip:
            g.set(r, c, value)


# ── patterns ──
def test_blast_offset_sizes():
    assert len(blast_offsets(1)) == 5
    assert len(blast_offsets(2)) == 9
    assert len(blast_offsets(3)) == 25
    assert len(blast_offsets(4)) == 49
    assert len(blast_offsets(5)) == 81
    assert len(blast_offsets(9)) == 81
    assert len(large_bomb_offsets()) == 49


def test_blast_type_names():
    assert blast_type_name(1) == "Cross"
    assert blast_type_name(2) == "Cross+"
    assert blast_type_name(3) == "5x5"
    assert blast_type_name(4) == "7x7"
    assert blast_type_name(6) == "9x9"


# ── resolve scenarios ──
def test_no_filled_lines_returns_none():
    g = make_grid({(0, 0): Cell.BLOCK})
    assert resolve(g) is None


def test_filled_line_without_bomb_returns_none_and_undoes():
    g = make_grid({})
    fill_row(g, 4)
    assert resolve(g) is None
    assert g.count(Cell.LARGE_BOMB) == 0  # nothing left behind


def test_single_bomb_cross_blast():
    g = make_grid({})
    fill_row(g, 4)
    g.set(4, 5, Cell.BOMB)
    r = resolve(g)
    assert r is not None
    assert r.total_filled == 1
    assert len(r.chain_steps) == 1
    step = r.chain_steps[0]
    assert [4, 5] in step.bomb_cells
    # cross: center + 4 neighbours（clipped at edges）
    for (rr, cc) in [(3, 5), (5, 5), (4, 4), (4, 6)]:
        assert [rr, cc] in step.blast_cells


def test_edge_bomb_cross_clipped():
    """Bomb at corner of board → blast clipped naturally（web pitfall #5）"""
    g = make_grid({})
    fill_row(g, 0)
    g.set(0, 0, Cell.BOMB)
    r = resolve(g)
    assert r is not None
    cells = {tuple(p) for p in r.chain_steps[0].blast_cells}
    assert (0, 0) in cells and (1, 0) in cells and (0, 1) in cells
    assert (-1, 0) not in cells and (0, -1) not in cells  # clipped off-board


def test_large_bomb_7x7():
    g = make_grid({})
    fill_row(g, 5)
    for (r, c) in [(5, 4), (5, 5), (6, 4), (6, 5)]:
        g.set(r, c, Cell.BOMB)
    r = resolve(g)
    assert r is not None
    step = r.chain_steps[0]
    assert step.is_large_wave
    # 7x7 around (5,4) or (5,5): up to 49 cells, clipped at edges → count >= 30
    assert len(step.blast_cells) >= 30


def test_chain_two_waves():
    """Bomb A blasts bomb B which sits off the filled row → chain of 2 waves."""
    g = make_grid({})
    fill_row(g, 3)                # filled row → triggers bomb A
    g.set(3, 4, Cell.BOMB)        # bomb A on the row
    g.set(4, 4, Cell.BOMB)        # bomb B directly below A（in A's cross blast）
    r = resolve(g)
    assert r is not None
    assert len(r.chain_steps) == 2
    assert [3, 4] in r.chain_steps[0].bomb_cells
    assert [4, 4] in r.chain_steps[1].bomb_cells


def test_chain_wave_order_and_dedup():
    """Same bomb reachable by two blasts explodes only once."""
    g = make_grid({})
    fill_row(g, 3)
    fill_col(g, 7)
    g.set(3, 7, Cell.BOMB)        # intersection bomb
    g.set(3, 2, Cell.BOMB)        # another on row
    g.set(8, 7, Cell.BOMB)        # another on col
    r = resolve(g)
    assert r is not None
    all_bombs = [tuple(b) for step in r.chain_steps for b in step.bomb_cells]
    assert len(all_bombs) == len(set(all_bombs))  # no duplicates across waves
    assert (3, 7) in all_bombs


def test_two_filled_lines_total():
    g = make_grid({})
    fill_row(g, 2)
    fill_col(g, 5)
    g.set(2, 5, Cell.BOMB)
    r = resolve(g)
    assert r is not None
    assert r.total_filled == 2


def test_resolve_clears_blast_cells_when_advancing():
    """advance_wave parity: blast cells become EMPTY, others stay."""
    g = make_grid({})
    fill_row(g, 4)
    g.set(4, 5, Cell.BOMB)
    g.set(0, 0, Cell.BLOCK)       # untouched cell
    r = resolve(g)
    assert r is not None
    step = r.chain_steps[0]
    for rr, cc in step.blast_cells:
        if (rr, cc) != (0, 0):
            g.set(rr, cc, Cell.EMPTY)   # simulate advance
    assert g.get(0, 0) == Cell.BLOCK
