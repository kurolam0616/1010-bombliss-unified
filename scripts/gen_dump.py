import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "reference", "pygame"))
sys.path.insert(0, HERE)
from parity_ref import DetRng  # noqa: E402
import pieces as P  # noqa: E402
import constants as C  # noqa: E402

rng = DetRng(int(sys.argv[1]) if len(sys.argv) > 1 else 5)
out = []
for _ in range(3):
    pp = P.generate3_pieces(C.Difficulty.NORMAL, rng)
    out.append([(p.name, p.blocks, p.bombs) for p in pp])
print(json.dumps(out))
