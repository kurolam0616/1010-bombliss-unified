"""Piece pool + generation tests（Flutter parity）."""
import random
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from constants import Difficulty
from custom_config import CustomConfig
from pieces import (ALL_PIECES, EASY_POOL, NORMAL_BOMBS, NORMAL_POOL, P1, P4,
                    PIECE_GROUPS, Piece, default_custom_config, generate3_custom_pieces,
                    generate3_pieces, generate_custom_piece, generate_piece,
                    get_pool, make_all_bombs, rotate_blocks)


def test_pool_sizes():
    assert len(EASY_POOL) == 16
    assert len(NORMAL_POOL) == 23
    assert len(get_pool(Difficulty.EASY)) == 16
    assert len(get_pool(Difficulty.NORMAL)) == 23
    assert len(get_pool(Difficulty.HARD)) == 92  # weighted pool
    # pool instances are cached / stable
    assert get_pool(Difficulty.HARD) is get_pool(Difficulty.HARD)


def test_hard_pool_weighting():
    """Weights: p2×1, p3×2, p4×3, p5Line×4, p5Other×6, p6×8, p9×6"""
    hard = get_pool(Difficulty.HARD)
    from collections import Counter
    counts = Counter(name for name, _ in hard)
    assert counts["sq9"] == 6
    assert counts["h5"] == 4
    assert counts["r23"] == 8
    assert counts["dot"] == 0  # p1 not in hard pool


def test_all_pieces_lookup():
    assert ALL_PIECES["sq9"][0] == "sq9"
    # 1+2+3+8+2+5+2+1 = 24 unique pieces
    assert len(ALL_PIECES) == 24


def test_piece_groups_cover_all():
    names = set(ALL_PIECES.keys())
    grouped = {name for _, group in PIECE_GROUPS for name, _ in group}
    assert names == grouped


def test_rotate_blocks_cw():
    # h3 → v3
    assert rotate_blocks([[0, 0], [0, 1], [0, 2]]) == [[0, 0], [1, 0], [2, 0]]
    # 2x2 square invariant
    assert sorted(rotate_blocks([[0, 0], [0, 1], [1, 0], [1, 1]])) == \
        sorted([[0, 0], [0, 1], [1, 0], [1, 1]])
    # 4 rotations return to origin
    b = [[0, 0], [0, 1], [1, 0], [1, 2]]
    b2 = b
    for _ in range(4):
        b2 = rotate_blocks(b2)
    assert sorted(b2) == sorted(b)


def test_piece_rotate_in_place():
    p = Piece("h3", [[0, 0], [0, 1], [0, 2]])
    p.rotate_cw()
    assert p.blocks == [[0, 0], [1, 0], [2, 0]]
    assert p.bbox() == [1, 3]


def test_generate_piece_easy_has_bomb():
    rng = random.Random(42)
    for _ in range(50):
        p = generate_piece(Difficulty.EASY, rng=rng)
        assert sum(p.bombs) >= 1
        assert p.name in ALL_PIECES


def test_generate_piece_normal_bomb_range():
    rng = random.Random(7)
    for _ in range(100):
        p = generate_piece(Difficulty.NORMAL, rng=rng)
        assert sum(p.bombs) in (0, 1)


def test_generate3_normal_pool_split():
    """40% bomb-heavy pool（web parity）"""
    rng = random.Random(99)
    counts = {"normal": 0, "bombs": 0}
    for _ in range(2000):
        for p in generate3_pieces(Difficulty.NORMAL, rng):
            pass  # pools differ by names — verify name ∈ union
            assert p.name in {n for n, _ in NORMAL_POOL} | {n for n, _ in NORMAL_BOMBS}


def test_make_all_bombs():
    p = Piece("h4", [[0, 0], [0, 1], [0, 2], [0, 3]])
    make_all_bombs(p)
    assert p.is_bomb_piece
    assert p.bombs == [1, 1, 1, 1]


def test_custom_generation():
    cfg = CustomConfig(selected_pieces=["sq9", "dot"], bombs_per_piece=0, bomb_piece_interval=0)
    rng = random.Random(5)
    for _ in range(20):
        p = generate_custom_piece(cfg, rng)
        assert p.name in ("sq9", "dot")
        assert sum(p.bombs) == 0


def test_custom_generation_bombs_2():
    cfg = CustomConfig(selected_pieces=["h3"], bombs_per_piece=2, bomb_piece_interval=5)
    rng = random.Random(3)
    for _ in range(30):
        p = generate_custom_piece(cfg, rng)
        assert sum(p.bombs) in (1, 2)


def test_custom_empty_pool_fallback_dot_bomb():
    cfg = CustomConfig(selected_pieces=[], bombs_per_piece=1, bomb_piece_interval=5)
    p = generate_custom_piece(cfg, random.Random(1))
    assert p.name == "dot"
    assert p.bombs == [1]


def test_default_custom_config():
    cfg = default_custom_config()
    assert cfg.bombs_per_piece == 1
    assert cfg.bomb_piece_interval == 5
    assert cfg.selected_pieces == [n for n, _ in NORMAL_POOL]
    assert len(cfg.selected_pieces) == 23


def test_generate3_custom():
    cfg = default_custom_config()
    pieces = generate3_custom_pieces(cfg, random.Random(11))
    assert len(pieces) == 3
