"""Blast patterns + BFS chain resolver — faithful port of Flutter models/blast.dart (web parity)."""
from constants import BOARD_COLS, BOARD_ROWS, Cell


class ChainStep:
    __slots__ = ("wave", "bomb_cells", "blast_cells", "is_large_wave")

    def __init__(self, wave, bomb_cells, blast_cells, is_large_wave):
        self.wave = wave
        self.bomb_cells = bomb_cells          # [r, c] pairs
        self.blast_cells = blast_cells        # [r, c] pairs
        self.is_large_wave = is_large_wave


class ExplosionResult:
    __slots__ = ("total_filled", "blast_type", "chain_steps", "large_bombs")

    def __init__(self, total_filled, blast_type, chain_steps, large_bombs):
        self.total_filled = total_filled
        self.blast_type = blast_type
        self.chain_steps = chain_steps
        self.large_bombs = large_bombs


def blast_offsets(total):
    if total == 1:
        return [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]
    if total == 2:
        offs = [[0, 0]]
        for d in (-2, -1, 1, 2):
            offs.append([d, 0])
            offs.append([0, d])
        return offs
    if total == 3:
        return range2d(-2, 3, -2, 3)   # 5x5
    if total == 4:
        return range2d(-3, 4, -3, 4)   # 7x7
    return range2d(-4, 5, -4, 5)       # 5+ → 9x9（web parity）


def large_bomb_offsets():
    return range2d(-3, 4, -3, 4)       # 7x7


def range2d(r_start, r_end, c_start, c_end):
    return [[r, c] for r in range(r_start, r_end) for c in range(c_start, c_end)]


def blast_type_name(total):
    if total == 1:
        return "Cross"
    if total == 2:
        return "Cross+"
    if total == 3:
        return "5x5"
    if total == 4:
        return "7x7"
    return "9x9"


def resolve(grid):
    """BFS chain resolver. Returns None when nothing explodes.

    Web parity: merge large bombs FIRST, then scan filled rows/cols, then BFS
    wave-by-wave collecting bomb cells + blast cells.
    """
    large_bombs = grid.merge_large_bombs()
    f_rows = grid.filled_rows()
    f_cols = grid.filled_cols()
    total = len(f_rows) + len(f_cols)
    if total == 0:
        grid.undo_large_bombs(large_bombs)
        return None

    initial_bombs = grid.bombs_in_rc(f_rows, f_cols)
    if not initial_bombs:
        grid.undo_large_bombs(large_bombs)
        return None

    chain_steps = []
    all_exploded = set()
    current_layer = initial_bombs

    while current_layer:
        wave_bombs = []
        wave_cells = set()
        is_large = False

        for br, bc in current_layer:
            key = (br, bc)
            if key in all_exploded:
                continue
            all_exploded.add(key)
            wave_bombs.append([br, bc])

            is_large_bomb_cell = grid.get(br, bc) == Cell.LARGE_BOMB
            offsets = large_bomb_offsets() if is_large_bomb_cell else blast_offsets(total)
            if is_large_bomb_cell:
                is_large = True

            for dr, dc in offsets:
                gr, gc = br + dr, bc + dc
                if 0 <= gr < BOARD_ROWS and 0 <= gc < BOARD_COLS:
                    wave_cells.add((gr, gc))

        if not wave_bombs:
            break

        chain_steps.append(ChainStep(
            wave=len(chain_steps),
            bomb_cells=wave_bombs,
            blast_cells=[list(p) for p in wave_cells],
            is_large_wave=is_large,
        ))

        next_layer = []
        for r, c in wave_cells:
            if (r, c) in all_exploded:
                continue
            if grid.get(r, c) in (Cell.BOMB, Cell.LARGE_BOMB):
                next_layer.append((r, c))
        current_layer = [bc for bc in next_layer if bc not in all_exploded]

    return ExplosionResult(
        total_filled=total,
        blast_type=blast_type_name(total),
        chain_steps=chain_steps,
        large_bombs=large_bombs,
    )
