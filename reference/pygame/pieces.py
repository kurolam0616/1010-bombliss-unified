"""Piece dataclass + pools + generation — faithful port of Flutter models/piece.dart (web parity)."""
import random

from constants import Difficulty

# ── Base pools ──
P1 = [("dot", [[0, 0]])]

P2 = [
    ("h2", [[0, 0], [0, 1]]),
    ("v2", [[0, 0], [1, 0]]),
]

P3 = [
    ("h3", [[0, 0], [0, 1], [0, 2]]),
    ("v3", [[0, 0], [1, 0], [2, 0]]),
    ("L3", [[0, 0], [1, 0], [1, 1]]),
]

P4 = [
    ("sq", [[0, 0], [0, 1], [1, 0], [1, 1]]),
    ("h4", [[0, 0], [0, 1], [0, 2], [0, 3]]),
    ("v4", [[0, 0], [1, 0], [2, 0], [3, 0]]),
    ("L4", [[0, 0], [1, 0], [2, 0], [2, 1]]),
    ("L4r", [[0, 0], [0, 1], [1, 0], [2, 0]]),
    ("T4", [[0, 0], [0, 1], [0, 2], [1, 1]]),
    ("S4", [[0, 1], [0, 2], [1, 0], [1, 1]]),
    ("Z4", [[0, 0], [0, 1], [1, 1], [1, 2]]),
]

P5_LINE = [
    ("h5", [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]]),
    ("v5", [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]]),
]

P5_OTHER = [
    ("L5", [[0, 0], [0, 1], [1, 0], [2, 0], [2, 1]]),
    ("L5r", [[0, 0], [0, 1], [1, 1], [2, 1], [2, 0]]),
    ("X5", [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]]),
    ("U5", [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]]),
    ("W5", [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]]),
]

P6 = [
    ("r23", [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]]),
    ("r32", [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]]),
]

P9 = [
    ("sq9", [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]]),
]

# Full lookup: name -> (name, blocks)（web ALL_PIECES）
ALL_PIECES = {name: (name, blocks) for group in
              (P1, P2, P3, P4, P5_LINE, P5_OTHER, P6, P9)
              for name, blocks in group}

# Groups for custom-mode UI（web PIECE_GROUPS）
PIECE_GROUPS = [
    ("1-block", P1),
    ("2-block", P2),
    ("3-block", P3),
    ("4-block", P4),
    ("5-straight", P5_LINE),
    ("5-shape", P5_OTHER),
    ("6-block", P6),
    ("9-block 3x3", P9),
]

# ── Difficulty pools ──
EASY_POOL = [*P1, *P2, *P3, *P4, *P5_LINE]
NORMAL_POOL = [*P1, *P2, *P3, *P4, *P5_LINE, *P5_OTHER, *P6]
NORMAL_BOMBS = [
    *P1,
    *P2,
    *P3,
    ("sq", [[0, 0], [0, 1], [1, 0], [1, 1]]),
    ("L4", [[0, 0], [1, 0], [2, 0], [2, 1]]),
    ("L4r", [[0, 0], [0, 1], [1, 0], [2, 0]]),
    ("T4", [[0, 0], [0, 1], [0, 2], [1, 1]]),
    *P5_LINE,
    *P5_OTHER,
]

_hard_pool = None


def _build_hard_pool():
    pool = []
    for group, weight in ((P2, 1), (P3, 2), (P4, 3), (P5_LINE, 4), (P5_OTHER, 6), (P6, 8), (P9, 6)):
        for entry in group:
            pool.extend([entry] * weight)
    return pool


def get_pool(difficulty):
    if difficulty == Difficulty.EASY:
        return EASY_POOL
    if difficulty == Difficulty.HARD:
        global _hard_pool
        if _hard_pool is None:
            _hard_pool = _build_hard_pool()
        return _hard_pool
    return NORMAL_POOL


class Piece:
    """blocks: list of [r, c]; bombs: 0 or 1 per block."""

    __slots__ = ("name", "blocks", "bombs", "is_bomb_piece")

    def __init__(self, name, blocks, bombs=None, is_bomb_piece=False):
        self.name = name
        self.blocks = [list(b) for b in blocks]
        self.bombs = list(bombs) if bombs is not None else [0] * len(blocks)
        self.is_bomb_piece = is_bomb_piece

    def bbox(self):
        """[w, h] bounding box（web parity）"""
        max_r = max(b[0] for b in self.blocks)
        max_c = max(b[1] for b in self.blocks)
        return [max_c + 1, max_r + 1]

    def rotate_cw(self):
        """Mutates in place（web parity）"""
        self.blocks = rotate_blocks(self.blocks)
        return self

    def __repr__(self):
        return f"Piece({self.name}, bombs={self.bombs})"


def rotate_blocks(blocks):
    """Rotate a block list 90° CW, normalized to (0,0) origin（web rotateBlocks parity）"""
    if not blocks:
        return list(blocks)
    w = max(b[1] for b in blocks) + 1
    rotated = [[b[1], w - 1 - b[0]] for b in blocks]
    min_r = min(b[0] for b in rotated)
    min_c = min(b[1] for b in rotated)
    return [[b[0] - min_r, b[1] - min_c] for b in rotated]


def _add_bombs(n, min_bombs, max_bombs, rng):
    bombs = [0] * n
    n_bombs = rng.randint(min_bombs, max_bombs)
    if n_bombs > 0:
        idx = list(range(n))
        rng.shuffle(idx)
        for i in idx[:n_bombs]:
            bombs[i] = 1
    return bombs


def generate_piece(difficulty, pool=None, rng=None):
    """Web generatePiece parity: easy 1..2 bombs, others 0..1."""
    r = rng or random.Random()
    p = pool or get_pool(difficulty)
    name, blocks = p[r.randrange(len(p))]
    n = len(blocks)
    if difficulty == Difficulty.EASY:
        min_bombs, max_bombs = 1, min(2, n)
    else:
        min_bombs, max_bombs = 0, 1
    return Piece(name, blocks, bombs=_add_bombs(n, min_bombs, max_bombs, r))


def generate3_pieces(difficulty, rng=None):
    """Web generate3Pieces parity: normal 40% chance of bomb-heavy pool."""
    r = rng or random.Random()
    pieces = []
    for _ in range(3):
        if difficulty == Difficulty.EASY:
            pieces.append(generate_piece(Difficulty.EASY, None, r))
        elif difficulty == Difficulty.NORMAL:
            pool = NORMAL_BOMBS if r.random() < 0.4 else NORMAL_POOL
            pieces.append(generate_piece(Difficulty.NORMAL, pool, r))
        else:
            pieces.append(generate_piece(Difficulty.HARD, None, r))
    return pieces


# ── Custom mode generation ──
def _build_custom_pool(config):
    return [ALL_PIECES[name] for name in config.selected_pieces if name in ALL_PIECES]


def generate_custom_piece(config, rng=None):
    """Web generateCustomPiece parity."""
    r = rng or random.Random()
    pool = _build_custom_pool(config)
    if not pool:
        return Piece("dot", [[0, 0]], bombs=[1])
    name, blocks = pool[r.randrange(len(pool))]
    n = len(blocks)
    bp = config.bombs_per_piece
    if bp == 0:
        min_bombs, max_bombs = 0, 0
    elif bp == 1:
        min_bombs, max_bombs = 0, 1
    else:
        min_bombs, max_bombs = 1, 2
    return Piece(name, blocks, bombs=_add_bombs(n, min_bombs, max_bombs, r))


def generate3_custom_pieces(config, rng=None):
    r = rng or random.Random()
    return [generate_custom_piece(config, r) for _ in range(3)]


def make_all_bombs(piece):
    """Turn every block into a bomb（web makeAllBombs parity）"""
    piece.bombs = [1] * len(piece.blocks)
    piece.is_bomb_piece = True
    return piece


def default_custom_config():
    """Web getDefaultCustomConfig: NORMAL_POOL names, 1 bomb/piece, every 5 turns."""
    from custom_config import CustomConfig
    return CustomConfig(
        selected_pieces=[name for name, _ in NORMAL_POOL],
        bombs_per_piece=1,
        bomb_piece_interval=5,
    )
