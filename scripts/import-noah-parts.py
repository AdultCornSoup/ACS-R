#!/usr/bin/env python3
"""Bring finished Noah sheets (body_noah_m, _bag_m, _ball_m) into the game.

Usage: python3 scripts/import-noah-parts.py FOLDER, then build-noah-bag.py and build-noah-enma.py

The loader for character parts ignores the mirror flag (7th and 8th value of a
frame) that the monster loader knows, so a mirrored frame would face the wrong
way. Such frames are stored here as they are shown; no pixel changes otherwise.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from ro_asset_packing import pack_sprite_atlas

PARTS = Path(__file__).resolve().parent.parent / "ro-survivors-frontend-2026-12-02" / "assets" / "parts"

for name in ("body_noah_m", "body_noah_bag_m", "body_noah_ball_m"):
    src = Path(sys.argv[1])
    d = json.loads((src / f"{name}.json").read_text())
    sheet = np.array(Image.open(src / d["image"]).convert("RGBA"))
    sheet[sheet[..., 3] == 0] = 0
    sheet[..., 1] = sheet[..., 2] = 0              # only red, the palette index, counts
    shown = []
    for x, y, w, h, ox, oy, *flag in d["frames"]:
        cell = sheet[y:y + h, x:x + w]
        shown.append((Image.fromarray(cell[:, ::-1].copy() if flag[1:] == [1] else cell.copy(), "RGBA"), (ox, oy)))
    image, d["frames"], tiles = pack_sprite_atlas(shown, share_mirrors=False)
    image.save(PARTS / d["image"], optimize=True)
    Image.open(src / d["palette"]).save(PARTS / d["palette"], optimize=True)
    (PARTS / f"{name}.json").write_text(json.dumps(d, separators=(",", ":")))
    print(name, tiles, "tiles", image.size)
