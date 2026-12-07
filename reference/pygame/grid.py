"""10x10 board — faithful port of Flutter models/grid.dart (web parity)."""
from constants import BOARD_COLS, BOARD_ROWS, Cell


class Grid:
    def __init__(self):
        self.data = [[Cell.EMPTY] * BOARD_COLS for _ in range(BOARD_ROWS)]

    # ── access ──
    def get(self, r, c):
        return self.data[r][c]

    def set(self, r, c, val):
        self.data[r][c] = val

    # ── placement ──
    def can_place(self, blocks, r, c):
        for br, bc in blocks:
            gr, gc = r + br, c + bc
            if gr < 0 or gr >= BOARD_ROWS or gc < 0 or gc >= BOARD_COLS:
                return False
            if self.data[gr][gc] != Cell.EMPTY:
                return False
        return True

    def place(self, piece, r, c):
        for i, (br, bc) in enumerate(piece.blocks):
            gr, gc = r + br, c + bc
            self.data[gr][gc] = Cell.BOMB if piece.bombs[i] == 1 else Cell.BLOCK

    # ── filled lines ──
    def filled_rows(self):
        return [r for r in range(BOARD_ROWS) if all(v != Cell.EMPTY for v in self.data[r])]

    def filled_cols(self):
        return [c for c in range(BOARD_COLS)
                if all(self.data[r][c] != Cell.EMPTY for r in range(BOARD_ROWS))]

    def bombs_in_rc(self, row_list, col_list):
        bombs = set()
        for r in row_list:
            for c in range(BOARD_COLS):
                if self.data[r][c] in (Cell.BOMB, Cell.LARGE_BOMB):
                    bombs.add((r, c))
        for c in col_list:
            for r in range(BOARD_ROWS):
                if self.data[r][c] in (Cell.BOMB, Cell.LARGE_BOMB):
                    bombs.add((r, c))
        return sorted(bombs, key=lambda p: (p[0], p[1]))

    # ── large bomb merge（2x2 auto-merge）──
    def merge_large_bombs(self):
        """Convert 2x2 bomb squares to LARGE_BOMB; return anchor positions (top-left)."""
        formed = []
        for r in range(BOARD_ROWS - 1):
            for c in range(BOARD_COLS - 1):
                cells = [(r, c), (r, c + 1), (r + 1, c), (r + 1, c + 1)]
                if all(self.data[cr][cc] == Cell.BOMB for cr, cc in cells):
                    for cr, cc in cells:
                        self.data[cr][cc] = Cell.LARGE_BOMB
                    formed.append((r, c))
        return formed

    def undo_large_bombs(self, positions):
        """Restore LARGE_BOMB cells back to BOMB（only when detonation is cancelled）"""
        for r, c in positions:
            for dr, dc in ((0, 0), (0, 1), (1, 0), (1, 1)):
                cr, cc = r + dr, c + dc
                if cr < BOARD_ROWS and cc < BOARD_COLS and self.data[cr][cc] == Cell.LARGE_BOMB:
                    self.data[cr][cc] = Cell.BOMB

    def count(self, val):
        return sum(row.count(val) for row in self.data)

    def clone(self):
        g = Grid()
        g.data = [row[:] for row in self.data]
        return g
