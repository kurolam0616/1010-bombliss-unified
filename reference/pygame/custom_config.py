"""Custom difficulty configuration — mirrors web edition's customConfig (Flutter parity)."""


class CustomConfig:
    __slots__ = ("selected_pieces", "bombs_per_piece", "bomb_piece_interval")

    def __init__(self, selected_pieces, bombs_per_piece, bomb_piece_interval):
        # Piece names in the selected pool（order = weight order, all equal weight）
        self.selected_pieces = list(selected_pieces)
        # 0 = OFF（no bombs）, 1 = 0..1 bombs per piece, 2 = 1..2 bombs per piece
        self.bombs_per_piece = bombs_per_piece
        # 0 = OFF（never）, otherwise spawn an all-bomb piece every N turns
        self.bomb_piece_interval = bomb_piece_interval

    def copy(self, selected_pieces=None, bombs_per_piece=None, bomb_piece_interval=None):
        return CustomConfig(
            selected_pieces=list(selected_pieces) if selected_pieces is not None else list(self.selected_pieces),
            bombs_per_piece=self.bombs_per_piece if bombs_per_piece is None else bombs_per_piece,
            bomb_piece_interval=self.bomb_piece_interval if bomb_piece_interval is None else bomb_piece_interval,
        )

    def __repr__(self):
        return (f"CustomConfig({len(self.selected_pieces)} pieces, "
                f"bombs={self.bombs_per_piece}, interval={self.bomb_piece_interval})")
