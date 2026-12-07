#!/usr/bin/env python3
"""Parity oracle driver — imports the UNMODIFIED reference implementation.

The reference lives in ../reference/pygame (byte-identical copy of
1010-bombliss@de86c17 pygame/*.py) and is imported from its original path,
never re-implemented here.  This script only *drives* it and serialises
snapshots; every rule decision stays in reference code.

Usage:
  parity_ref.py rng      --n 20
  parity_ref.py static
  parity_ref.py resolve  --cases 1500 --seed 1
  parity_ref.py trace    --seed 5 --len 400 --diff normal [--custom]
"""
import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, "..", "reference", "pygame")
sys.path.insert(0, os.path.abspath(REF))

import blast as ref_blast            # noqa: E402
import constants as ref_const        # noqa: E402
import pieces as ref_pieces          # noqa: E402
from game import Game                # noqa: E402
from custom_config import CustomConfig  # noqa: E402
from grid import Grid                # noqa: E402


# ── deterministic RNG shared with src/core/rng.ts ────────────────────────────
def _imul(a, b):
    """JS Math.imul: int32 multiply."""
    a &= 0xFFFFFFFF
    b &= 0xFFFFFFFF
    r = (a * b) & 0xFFFFFFFF
    return r - 0x100000000 if r >= 0x80000000 else r


class DetRng:
    def __init__(self, seed):
        self.s = seed & 0xFFFFFFFF

    def next(self):
        self.s = (self.s + 0x6D2B79F5) & 0xFFFFFFFF
        t = self.s
        t = _imul(t ^ (t >> 15), 1 | t) & 0xFFFFFFFF
        u = t + _imul(t ^ (t >> 7), 61 | t)
        t = (u & 0xFFFFFFFF) ^ t
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296

    def random(self):
        return self.next()

    def randrange(self, start, stop=None):
        if stop is None:
            n = start
            lo = 0
        else:
            n = stop - start
            lo = start
        return lo + int(self.next() * n)

    def randint(self, a, b):
        return int(self.next() * (b - a + 1)) + a

    def shuffle(self, lst):
        for i in range(len(lst) - 1, 0, -1):
            j = self.randrange(i + 1)
            lst[i], lst[j] = lst[j], lst[i]

    def choice(self, seq):
        return seq[self.randrange(len(seq))]


class VariantGame(Game):
    """The reference implementation PLUS the three deltas declared in RULES.md §10b.

    The reference files stay untouched; this subclass is the only place where the
    canon is allowed to differ, so any *unintended* drift still fails the gate:

      1. no rotation (the rotate action no longer exists),
      2. the game-over fit check uses the generated orientation only,
      3. a completed 2x2 bomb square merges right after the placement and stays merged.
    """

    def rotate_piece(self):
        return

    def can_fit_any(self):
        for piece in self.pieces:
            for r in range(ref_const.BOARD_ROWS):
                for c in range(ref_const.BOARD_COLS):
                    if self.grid.can_place(piece.blocks, r, c):
                        return True
        return False

    def place_piece(self):
        ok = super().place_piece()
        self.grid.merge_large_bombs()
        return ok


# ── snapshot (shape must match GameSnapshot in src/core/game.ts) ─────────────
def snapshot(g):
    return {
        "state": g.state,
        "score": g.score,
        "grid": [list(row) for row in g.grid.data],
        "cursor": [g.cursor_r, g.cursor_c],
        "selected": g.selected_piece_idx,
        "dragIdx": g.drag_idx,
        "dragPos": [g.drag_r, g.drag_c],
        "validPos": bool(g.valid_pos),
        "pieces": [
            {"name": p.name,
             "blocks": [list(b) for b in p.blocks],
             "bombs": list(p.bombs),
             "all": bool(p.is_bomb_piece)}
            for p in g.pieces
        ],
        "chain": [
            {"wave": s.wave,
             "bombs": [list(p) for p in s.bomb_cells],
             "cells": [list(p) for p in s.blast_cells],
             "large": bool(s.is_large_wave)}
            for s in g.chain
        ],
        "wave": g.current_wave,
        "totalFilled": g.total_filled,
        "blastType": g.blast_type,
        "counter": g.bomb_piece_counter,
        "interval": g.bomb_interval,
        "turns": g.turn_count,
        "bombs": g.bomb_count,
        "cleared": g.total_cleared,
        "maxChain": g.max_chain,
        "rngState": g.rng.s,
    }


# ── action vocabulary (the ONLY things game logic sees) ─────────────────────
ACTIONS = ["cycle", "move", "setCursor", "select", "selectCurrent",
           "place", "cancel", "placeUI"]


def gen_actions(rng, n):
    out = []
    for _ in range(n):
        a = rng.randrange(len(ACTIONS))
        kind = ACTIONS[a]
        if kind == "cycle":
            out.append({"a": "cycle", "d": rng.choice([-1, 1])})
        elif kind == "move":
            out.append({"a": "move", "dr": rng.choice([-1, 0, 1]), "dc": rng.choice([-1, 0, 1])})
        elif kind == "setCursor":
            out.append({"a": "setCursor", "r": rng.randrange(10), "c": rng.randrange(10)})
        elif kind == "select":
            out.append({"a": "select", "i": rng.randrange(3)})
        else:
            out.append({"a": kind})
    return out


def apply_action(g, act):
    a = act["a"]
    if a == "cycle":
        g.cycle_selection(act["d"])
    elif a == "move":
        g.move_cursor(act["dr"], act["dc"])
    elif a == "setCursor":
        g.set_cursor(act["r"], act["c"])
    elif a == "select":
        g.select_piece(act["i"])
    elif a == "selectCurrent":
        g.select_current()
    elif a == "cancel":
        g.cancel_drag()
    elif a == "place":
        g.place_piece()
    elif a == "placeUI":
        # GameScreen.handle: confirm while DRAGGING -> place, then the wave timer
        # calls advance_wave() every 550 ms until the chain finishes.
        g.place_piece()
        while g.state == ref_const.GameState.EXPLODING:
            g.advance_wave()
    else:
        raise SystemExit("unknown action " + a)


def cmd_trace(args):
    rng = DetRng(args.seed)
    if args.custom:
        cfg = CustomConfig(ref_pieces.default_custom_config().selected_pieces, 2, 3)
        g = VariantGame(difficulty="custom", custom_config=cfg, rng=rng)
    else:
        g = VariantGame(difficulty=args.diff, rng=rng)
    # action script uses its own stream so the game RNG advances only through play
    actions = gen_actions(DetRng(args.seed ^ 0x9E3779B9), args.len)
    snaps = [snapshot(g)]
    for act in actions:
        apply_action(g, act)
        snaps.append(snapshot(g))
    print(json.dumps({"actions": actions, "snapshots": snaps,
                      "meta": {"ref": "1010-bombliss@de86c17/pygame", "diff": args.diff,
                               "custom": bool(args.custom), "seed": args.seed}}))


def cmd_resolve(args):
    rng = DetRng(args.seed)
    cases = []
    for _ in range(args.cases):
        g = Grid()
        density = rng.random()
        n_rows = rng.randrange(0, 4)
        n_cols = rng.randrange(0, 4)
        rows = sorted(rng.randrange(10) for _ in range(n_rows))
        cols = sorted(rng.randrange(10) for _ in range(n_cols))
        for r in range(10):
            for c in range(10):
                if r in rows or c in cols:
                    g.data[r][c] = ref_const.Cell.BOMB if rng.random() < 0.18 else ref_const.Cell.BLOCK
                elif rng.random() < density * 0.35:
                    g.data[r][c] = ref_const.Cell.BOMB if rng.random() < 0.12 else ref_const.Cell.BLOCK
        # seed a few 2x2 bomb clusters so large-bomb merging is exercised
        for _ in range(rng.randrange(0, 3)):
            r0 = rng.randrange(9)
            c0 = rng.randrange(9)
            for dr in range(2):
                for dc in range(2):
                    g.data[r0 + dr][c0 + dc] = ref_const.Cell.BOMB
        before = [list(row) for row in g.data]
        res = ref_blast.resolve(g)
        cases.append({
            "before": before,
            "after": [list(row) for row in g.data],
            "result": None if res is None else {
                "totalFilled": res.total_filled,
                "blastType": res.blast_type,
                "steps": [{"wave": s.wave,
                           "bombs": [list(p) for p in s.bomb_cells],
                           "cells": [list(p) for p in s.blast_cells],
                           "large": bool(s.is_large_wave)} for s in res.chain_steps],
                "largeBombs": [list(p) for p in res.large_bombs],
            },
        })
    print(json.dumps({"cases": cases}))



def cmd_play(args):
    """Bot-driven trace: the bot's choices are emitted as actions, so the TS side
    only replays them.  This exercises placement, scoring, chains, large bombs,
    bomb-piece spawning and game over."""
    rng = DetRng(args.seed)
    if args.custom:
        cfg = CustomConfig(ref_pieces.default_custom_config().selected_pieces, 2, 3)
        g = VariantGame(difficulty="custom", custom_config=cfg, rng=rng)
    else:
        g = VariantGame(difficulty=args.diff, rng=rng)
    actions = []
    snaps = [snapshot(g)]
    for _turn in range(args.turns):
        if g.state != ref_const.GameState.IDLE:
            break
        chosen = None
        for idx in range(len(g.pieces)):
            piece = g.pieces[idx]
            found = None
            for r in range(10):
                for c in range(10):
                    if g.grid.can_place(piece.blocks, r, c):
                        found = (r, c)
                        break
                if found:
                    break
            if found:
                chosen = (idx, 0, found)
                break
        if not chosen:
            actions.append({"a": "placeUI"})   # no movable piece: end turn -> game over
            apply_action(g, actions[-1])
            snaps.append(snapshot(g))
            break
        idx, rot, (r, c) = chosen
        seq = [{"a": "select", "i": idx}]
        seq += [{"a": "rotate"} for _ in range(rot)]
        seq += [{"a": "setCursor", "r": r, "c": c}, {"a": "placeUI"}]
        for act in seq:
            apply_action(g, act)
            actions.append(act)
            snaps.append(snapshot(g))
    print(json.dumps({"actions": actions, "snapshots": snaps,
                      "meta": {"ref": "1010-bombliss@de86c17/pygame", "diff": args.diff,
                               "custom": bool(args.custom), "seed": args.seed}}))

def cmd_static(args):
    out = {"offsets": {}, "types": {}, "pieces": {}, "rotations": {}, "fmt": {}}
    for total in range(0, 7):
        out["offsets"][str(total)] = [[int(a), int(b)] for a, b in ref_blast.blast_offsets(total)]
        out["types"][str(total)] = ref_blast.blast_type_name(total)
    out["largeOffsets"] = [[int(a), int(b)] for a, b in ref_blast.large_bomb_offsets()]
    for group in (ref_pieces.P1, ref_pieces.P2, ref_pieces.P3, ref_pieces.P4,
                  ref_pieces.P5_LINE, ref_pieces.P5_OTHER, ref_pieces.P6, ref_pieces.P9):
        for name, blocks in group:
            out["pieces"][name] = [list(b) for b in blocks]
    for name, blocks in out["pieces"].items():
        seq = [blocks]
        cur = blocks
        for _ in range(3):
            cur = ref_pieces.rotate_blocks(cur)
            seq.append([list(b) for b in cur])
        out["rotations"][name] = seq
    out["groups"] = [[label, [n for n, _ in group]] for label, group in ref_pieces.PIECE_GROUPS]
    out["pools"] = {
        "easy": [n for n, _ in ref_pieces.EASY_POOL],
        "normal": [n for n, _ in ref_pieces.NORMAL_POOL],
        "normalBombs": [n for n, _ in ref_pieces.NORMAL_BOMBS],
        "hard": [n for n, _ in ref_pieces.get_pool("hard")],
    }
    out["defaultCustom"] = {
        "selected": list(ref_pieces.default_custom_config().selected_pieces),
        "bombs": ref_pieces.default_custom_config().bombs_per_piece,
        "interval": ref_pieces.default_custom_config().bomb_piece_interval,
    }
    for v in (0, 1, 999, 1000, 1234567, 1234567890):
        out["fmt"][str(v)] = ref_const.fmt_score(v)
    print(json.dumps(out))


def cmd_rng(args):
    r = DetRng(args.seed)
    print(json.dumps({"seed": args.seed, "values": [r.next() for _ in range(args.n)]}))


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("rng")
    p.add_argument("--seed", type=int, default=1)
    p.add_argument("--n", type=int, default=20)
    p.set_defaults(fn=cmd_rng)
    p = sub.add_parser("static")
    p.set_defaults(fn=cmd_static)
    p = sub.add_parser("resolve")
    p.add_argument("--cases", type=int, default=500)
    p.add_argument("--seed", type=int, default=1)
    p.set_defaults(fn=cmd_resolve)
    p = sub.add_parser("trace")
    p.add_argument("--seed", type=int, default=5)
    p.add_argument("--len", type=int, default=300)
    p.add_argument("--diff", default="normal")
    p.add_argument("--custom", action="store_true")
    p.set_defaults(fn=cmd_trace)
    p = sub.add_parser("play")
    p.add_argument("--seed", type=int, default=5)
    p.add_argument("--turns", type=int, default=60)
    p.add_argument("--diff", default="normal")
    p.add_argument("--custom", action="store_true")
    p.set_defaults(fn=cmd_play)
    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
