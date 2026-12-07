"""Game state machine — faithful port of Flutter models/game.dart（pure logic, zero pygame）.

Web parity: idle/dragging/exploding/gameOver, bomb-piece counter, canFitAny
tries all 4 rotations, scoring = cleared*(1+wave) + total_filled.
"""
import random

from blast import resolve
from constants import BOARD_COLS, BOARD_ROWS, Cell, Difficulty, GameState
from custom_config import CustomConfig
from grid import Grid
from pieces import (default_custom_config, generate3_custom_pieces, generate3_pieces,
                    generate_custom_piece, generate_piece, make_all_bombs)


class GameSummary:
    __slots__ = ("score", "difficulty", "pieces_placed", "bombs_used", "max_chain", "cells_cleared")

    def __init__(self, score, difficulty, pieces_placed, bombs_used, max_chain, cells_cleared):
        self.score = score
        self.difficulty = difficulty
        self.pieces_placed = pieces_placed
        self.bombs_used = bombs_used
        self.max_chain = max_chain
        self.cells_cleared = cells_cleared


class Game:
    def __init__(self, difficulty=Difficulty.NORMAL, custom_config=None, rng=None):
        self.difficulty = difficulty
        self.custom_config = (custom_config or default_custom_config()) \
            if difficulty == Difficulty.CUSTOM else None
        self.rng = rng or random.Random()
        self.grid = Grid()

        self.pieces = []
        self.score = 0
        self.state = GameState.IDLE

        self.dragged = None
        self.drag_idx = -1
        self.cursor_r = BOARD_ROWS // 2
        self.cursor_c = BOARD_COLS // 2
        self.cursor_active = False
        self.selected_piece_idx = 0
        self.valid_pos = False
        self.drag_r = BOARD_ROWS // 2
        self.drag_c = BOARD_COLS // 2

        self.chain = []
        self.current_wave = 0
        self.total_filled = 0
        self.blast_type = ""

        self.total_cleared = 0
        self.turn_count = 0
        self.bomb_count = 0
        self.max_chain = 0

        self.bomb_interval = self.custom_config.bomb_piece_interval \
            if self.custom_config else 5
        self.bomb_piece_counter = self.bomb_interval
        self.pieces = self._gen_pieces()

    # ── piece generation ──
    def _gen_pieces(self):
        if self.difficulty == Difficulty.CUSTOM:
            return generate3_custom_pieces(self.effective_config, self.rng)
        return generate3_pieces(self.difficulty, self.rng)

    @property
    def effective_config(self):
        return self.custom_config or default_custom_config()

    # ── input actions ──
    def select_piece(self, idx):
        if idx < 0 or idx >= len(self.pieces):
            return
        self.dragged = self.pieces[idx]
        self.drag_idx = idx
        self.state = GameState.DRAGGING
        self.cursor_active = True
        self.sync_drag()

    def cycle_selection(self, direction):
        if not self.pieces:
            self.selected_piece_idx = -1
            return
        n = len(self.pieces)
        self.selected_piece_idx = (self.selected_piece_idx + direction) % n
        self.cursor_active = True

    def select_current(self):
        if 0 <= self.selected_piece_idx < len(self.pieces):
            self.select_piece(self.selected_piece_idx)

    def move_cursor(self, dr, dc):
        self.cursor_r = max(0, min(BOARD_ROWS - 1, self.cursor_r + dr))
        self.cursor_c = max(0, min(BOARD_COLS - 1, self.cursor_c + dc))
        self.cursor_active = True
        if self.state == GameState.DRAGGING:
            self.sync_drag()

    def set_cursor(self, r, c):
        self.cursor_r = max(0, min(BOARD_ROWS - 1, r))
        self.cursor_c = max(0, min(BOARD_COLS - 1, c))
        self.cursor_active = True
        self.sync_drag()

    def rotate_piece(self):
        if self.dragged is not None:
            self.dragged.rotate_cw()
            self.sync_drag()

    def cancel_drag(self):
        self.state = GameState.IDLE
        self.dragged = None
        self.drag_idx = -1

    def place_piece(self):
        """放置 piece。回傳 True = 成功放置，False = 取消（無效位置）。"""
        if self.dragged is None or not self.valid_pos:
            self.state = GameState.IDLE
            self.dragged = None
            self.drag_idx = -1
            return False
        self.grid.place(self.dragged, self.drag_r, self.drag_c)
        self.bomb_count += sum(1 for b in self.dragged.bombs if b == 1)

        # Bomb-piece counter only changes on a successful placement（web pitfall #9）
        if self.dragged.is_bomb_piece:
            self.bomb_piece_counter = self.bomb_interval
        elif self.bomb_piece_counter > 0:
            self.bomb_piece_counter -= 1

        self.pieces.pop(self.drag_idx)
        self.dragged = None
        self.drag_idx = -1
        self.turn_count += 1

        result = resolve(self.grid)
        if result is not None:
            self.state = GameState.EXPLODING
            self.chain = result.chain_steps
            self.current_wave = 0
            self.total_filled = result.total_filled
            self.blast_type = result.blast_type
            self.max_chain = max(self.max_chain, len(result.chain_steps))
        else:
            self.end_turn()
        return True

    def advance_wave(self):
        """Clear one chain wave; returns True if still exploding."""
        if self.current_wave < len(self.chain):
            for r, c in self.chain[self.current_wave].blast_cells:
                if self.grid.get(r, c) != Cell.EMPTY:
                    self.grid.set(r, c, Cell.EMPTY)
                    self.total_cleared += 1
                    self.score += 1 * (1 + self.current_wave) + self.total_filled
            self.current_wave += 1
        if self.current_wave >= len(self.chain):
            self.end_turn()

    def end_turn(self):
        while len(self.pieces) < 3:
            if self.bomb_interval > 0 and self.bomb_piece_counter == 0:
                p = (generate_custom_piece(self.effective_config, self.rng)
                     if self.difficulty == Difficulty.CUSTOM
                     else generate_piece(self.difficulty, None, self.rng))
                make_all_bombs(p)
                self.pieces.append(p)
            else:
                self.pieces.append(
                    generate_custom_piece(self.effective_config, self.rng)
                    if self.difficulty == Difficulty.CUSTOM
                    else generate_piece(self.difficulty, None, self.rng))
        self.state = GameState.IDLE if self.can_fit_any() else GameState.GAME_OVER

    def can_fit_any(self):
        """Game-over check tries ALL 4 rotations（web pitfall #14 — fixed）"""
        from pieces import rotate_blocks
        for piece in self.pieces:
            blocks = piece.blocks
            for _ in range(4):
                for r in range(BOARD_ROWS):
                    for c in range(BOARD_COLS):
                        if self.grid.can_place(blocks, r, c):
                            return True
                blocks = rotate_blocks(blocks)
        return False

    def sync_drag(self):
        self.drag_r = self.cursor_r
        self.drag_c = self.cursor_c
        if self.dragged is not None:
            self.valid_pos = self.grid.can_place(self.dragged.blocks, self.drag_r, self.drag_c)

    def get_state_summary(self):
        return GameSummary(
            score=self.score,
            difficulty=self.difficulty,
            pieces_placed=self.turn_count,
            bombs_used=self.bomb_count,
            max_chain=self.max_chain,
            cells_cleared=self.total_cleared,
        )
