#!/usr/bin/env python3
"""Hang the briefcase in Noah's hand: standing and walking of body_noah_bag_m.

Usage: python3 scripts/build-noah-bag.py   (after import-noah-parts.py)

The user drew the eight standing frames (assets-src/noah-bag/standing.png, cells
of 72x92, feet at 36,82): they are used as they are. For walking, the briefcase
is cut out of the same drawings (CASES) and put on the bare body (body_noah_m).
It keeps its place at the hand, whose lower edge is given in HANDS, and turns
with the arm like a weight in the hand: out on the swing, a little late. Attack,
sitting and the rest keep their frames.

The frame order puts the walking frames so that the carrying arm swings
once forward and once back in a round; by number it jumped back and forth.
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image

from ro_asset_packing import pack_sprite_atlas

ROOT = Path(__file__).resolve().parent.parent
PARTS = ROOT / "ro-survivors-frontend-2026-12-02" / "assets" / "parts"
# direction: view of the case, mirrored?, frame order, and
# (x, y) of the paw's lower edge, first standing, then per walking frame.
VIEWS = {
    0: ("end", 0, range(8), [(15, -10), (12, -9), (12.5, -9), (13, -10), (14, -12), (15, -14), (15, -14), (14.5, -12), (14, -10)]),
    1: ("angled", 0, [5, 6, 7, 3, 2, 4, 1, 0], [(10.5, -10), (15.5, -9), (16.5, -10), (13.5, -11), (3, -9), (14.5, -10), (13.5, -10), (5, -9), (3, -9)]),
    2: ("side", 0, [7, 0, 1, 2, 6, 3, 5, 4], [(.5, -9), (10.5, -9), (12.5, -10), (14.5, -12), (11, -9), (-1, -9), (5, -9), (13, -11), (4, -9)]),
    3: ("angled", 1, range(8), [(-13, -10), (-12.5, -10), (-13, -11), (-14.5, -12), (-16, -13), (-12.5, -10), (-15, -11), (-14, -13), (-13, -10)]),
    4: ("end", 1, range(8), [(-15, -10), (-12.5, -9), (-13, -9), (-14, -10), (-15, -12), (-15, -14), (-15, -14), (-15, -12), (-14, -10)]),
    5: ("angled", 0, range(8), [(12.5, -10), (13, -10), (13, -10), (15.5, -13), (15.5, -14), (14.5, -11), (15, -11), (17.5, -12), (14.5, -10)]),
    6: ("side", 1, [5, 4, 6, 3, 7, 0, 2, 1], [(-.5, -9), (-6.5, -9), (-1.5, -9), (4.5, -9), (-11.5, -10), (-11, -10), (-3.5, -9), (-13, -11), (-7.5, -9)]),
    7: ("angled", 1, None, None),       # direction 1 mirrored, frame 7 - i
}
VIEWS[7] = ("angled", 1, [7 - i for i in VIEWS[1][2]],
            [(-11.5, -10)] + [(-x, y) for x, y in VIEWS[1][3][:0:-1]])
SWING = .8                # degrees for each pixel the hand is from the middle of its swing
LATE = .4                 # share of the previous step in the case's angle
CELL, FEET = (72, 92), (36, 82)
# Which pixels of a standing drawing are the case: {column: (top, bottom)}, handle
# included, for the drawing named first; the others are the same shape moved by
# the number given, mirrored when the case is on the other side of him.
CASES = {
    "end": {12: (-8, 1), 13: (-11, 2), 14: (-12, 2), 15: (-13, 2), 16: (-13, 2), 17: (-12, 2), 18: (-10, 2), 19: (-9, 1), 20: (-4, -3)},
    "side": {-9: (-8, 2), -8: (-9, 3), -7: (-9, 3), -6: (-9, 3), -5: (-9, 3), -4: (-9, 3), -3: (-12, 3), -2: (-12, 3), -1: (-10, 3), 0: (-10, 3), 1: (-10, 3),
             2: (-10, 3), 3: (-11, 3), 4: (-12, 3), 5: (-12, 3), 6: (-9, 3), 7: (-9, 3), 8: (-9, 3), 9: (-9, 3), 10: (-8, 2)},
    "angled": {4: (-8, 3), 5: (-9, 3), 6: (-9, 4), 7: (-9, 4), 8: (-11, 4), 9: (-12, 4), 10: (-12, 3), 11: (-11, 3), 12: (-11, 3), 13: (-11, 3),
               14: (-11, 2), 15: (-12, 2), 16: (-12, 2), 17: (-12, 2), 18: (-11, 1), 19: (-11, 1), 20: (-10, 1), 21: (-10, 0)},
}
MOVED = {0: 0, 1: -1, 2: 0, 3: 0, 4: -1, 5: 0, 6: 0, 7: 1}


def standing(way):
    """The user's drawing: {(x, y): colour}."""
    art = np.asarray(Image.open(ROOT / "assets-src" / "noah-bag" / "standing.png").convert("RGBA"))
    (w, h), (fx, fy) = CELL, FEET
    cell = art[way // 4 * h:way // 4 * h + h, way % 4 * w:way % 4 * w + w]
    return {(int(x) - fx, int(y) - fy): tuple(int(c) for c in cell[y, x, :3]) for y, x in zip(*np.nonzero(cell[..., 3]))}


def case(way, dx, dy, degrees):
    """The case of a direction, moved with the hand and turned about its top."""
    view, mirrored = VIEWS[way][:2]
    drawn = standing(way)
    shape = {(-x if mirrored else x) + MOVED[way]: rows for x, rows in CASES[view].items()}
    top, mid = -9, round((min(shape) + max(shape)) / 2)
    slope, out = math.tan(math.radians(degrees)), {}
    for x, (first, last) in shape.items():             # two shears: no pixel is lost or blended
        for y in range(first, last + 1):
            if (x, y) in drawn:
                u = x + math.floor(slope * (y - top) + .5)
                out[u, y - math.floor(slope * (u - mid) + .5)] = drawn[x, y]
    ground = max(rows[1] for rows in shape.values())   # as low as he drew it, never lower
    dy = min(dy, ground - max(y for x, y in out))
    return {(x + dx, y + dy): c for (x, y), c in out.items()}


def main():
    def load(name):
        d = json.loads((PARTS / f"{name}.json").read_text())
        return d, np.asarray(Image.open(PARTS / d["image"]).convert("RGBA")), np.asarray(Image.open(PARTS / d["palette"]).convert("RGBA"))[0]
    bare, bag = load("body_noah_m"), load("body_noah_bag_m")
    table = bag[2]
    usable = [i for i in range(1, 256) if table[i][3]]
    colours = table[usable][:, :3].astype(int)
    seen = {}

    def index(rgb):
        if rgb not in seen:
            seen[rgb] = usable[int(((colours - rgb) ** 2).sum(-1).argmin())]
        return seen[rgb]

    def pixels(part, i):
        d, sheet, pal = part
        x, y, w, h, ox, oy = d["frames"][i]
        cell = sheet[y:y + h, x:x + w]
        return {(int(c) - ox, int(r) - oy): tuple(int(v) for v in pal[cell[r, c, 0]][:3]) for r, c in zip(*np.nonzero(cell[..., 3]))}

    made = {}
    actions = bag[0]["actions"]
    for way, (view, mirrored, order, hands) in VIEWS.items():
        first = 8 + 8 * way
        rest = hands[0]
        walk = [hands[1 + i] for i in order]
        middle = (max(h[0] for h in walk) + min(h[0] for h in walk)) / 2
        for k, i in enumerate(order):
            pull = (1 - LATE) * walk[k][0] + LATE * walk[k - 1][0] - middle
            made[first + i] = way, math.floor(walk[k][0] - rest[0] + .5), walk[k][1] - rest[1], SWING * pull if view != "end" else 0
        steps = {s[0]: s for s in actions["walk"]["dirs"][way]}
        actions["walk"]["dirs"][way] = [steps[first + i] for i in order]
    shown = []
    for i in range(len(bag[0]["frames"])):
        if i < 8:
            body = standing(i)
        elif i in made:
            body = pixels(bare, i) | case(*made[i])
        else:
            body = pixels(bag, i)
        xs, ys = [p[0] for p in body], [p[1] for p in body]
        tile = np.zeros((max(ys) - min(ys) + 1, max(xs) - min(xs) + 1, 4), np.uint8)
        for (x, y), rgb in body.items():
            tile[y - min(ys), x - min(xs)] = index(rgb), 0, 0, 255
        shown.append((Image.fromarray(tile, "RGBA"), (-min(xs), -min(ys))))
    d = bag[0]
    image, d["frames"], tiles = pack_sprite_atlas(shown, share_mirrors=False)   # this loader cannot mirror
    image.save(PARTS / d["image"], optimize=True)
    (PARTS / "body_noah_bag_m.json").write_text(json.dumps(d, separators=(",", ":")))
    print(tiles, "tiles", image.size, "largest colour change", max(max(abs(a - int(b)) for a, b in zip(rgb, table[i])) for rgb, i in seen.items()))


if __name__ == "__main__":
    main()
