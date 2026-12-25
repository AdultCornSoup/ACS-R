#!/usr/bin/env python3
"""Hang the briefcase in Noah's hand: standing and walking of body_noah_bag_m.

Usage: python3 scripts/build-noah-bag.py   (after import-noah-parts.py)

The body of each frame is the bare one (body_noah_m); the briefcase is the
user's own drawing (assets-src/noah-bag/briefcase.png: side 22x13, front 9x13,
back 9x13). It always hangs right under the paw given in HANDS, and turns with
the arm like a weight in the hand: out on the swing, a little late. Attack,
sitting and the rest keep the user's frames.

STEPS orders the walking frames so that the carrying arm swings once forward
and once back in a round; in frame order it jumped back and forth.
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image

from ro_asset_packing import pack_sprite_atlas

ROOT = Path(__file__).resolve().parent.parent
PARTS = ROOT / "ro-survivors-frontend-2026-12-02" / "assets" / "parts"
# direction: view of the case, mirrored?, tilt of the view, frame order, and
# (x, y) of the paw's lower edge, first standing, then per walking frame.
VIEWS = {
    0: ("front", 0, 0, range(8), [(15, -10), (12, -9), (12.5, -9), (13, -10), (14, -12), (15, -14), (15, -14), (14.5, -12), (14, -10)]),
    1: ("side", 0, 4, [5, 6, 7, 3, 2, 4, 1, 0], [(10.5, -10), (15.5, -9), (16.5, -10), (13.5, -11), (3, -9), (14.5, -10), (13.5, -10), (5, -9), (3, -9)]),
    2: ("side", 0, 0, [7, 0, 1, 2, 6, 3, 5, 4], [(.5, -9), (10.5, -9), (12.5, -10), (14.5, -12), (11, -9), (-1, -9), (5, -9), (13, -11), (4, -9)]),
    3: ("side", 1, 4, range(8), [(-13, -10), (-12.5, -10), (-13, -11), (-14.5, -12), (-16, -13), (-12.5, -10), (-15, -11), (-14, -13), (-13, -10)]),
    4: ("back", 0, 0, range(8), [(-15, -10), (-12.5, -9), (-13, -9), (-14, -10), (-15, -12), (-15, -14), (-15, -14), (-15, -12), (-14, -10)]),
    5: ("side", 0, 4, range(8), [(12.5, -10), (13, -10), (13, -10), (15.5, -13), (15.5, -14), (14.5, -11), (15, -11), (17.5, -12), (14.5, -10)]),
    6: ("side", 1, 0, [5, 4, 6, 3, 7, 0, 2, 1], [(-.5, -9), (-6.5, -9), (-1.5, -9), (4.5, -9), (-11.5, -10), (-11, -10), (-3.5, -9), (-13, -11), (-7.5, -9)]),
    7: ("side", 1, 4, None, None),       # direction 1 mirrored, frame 7 - i
}
VIEWS[7] = ("side", 1, 4, [7 - i for i in VIEWS[1][3]],
            [(-11.5, -10)] + [(-x, y) for x, y in VIEWS[1][4][:0:-1]])
SWING = .8                # degrees for each pixel the hand is from the middle of its swing
LATE = .4                 # share of the previous step in the case's angle
HANDLE = (118, 38, 74)
GROUND = 3                # the row of his soles: the case is carried, not dragged


def case(view, mirrored, degrees):
    """The case turned about the middle of its top: {(x, y): colour}, y from 0."""
    art = np.asarray(Image.open(ROOT / "assets-src" / "noah-bag" / "briefcase.png").convert("RGBA"))
    art = art[:, {"side": slice(0, 22), "front": slice(23, 32), "back": slice(33, 42)}[view]]
    if mirrored:
        art = art[:, ::-1]
    slope, mid = math.tan(math.radians(degrees)), (art.shape[1] - 1) / 2
    out = {}
    for y, x in zip(*np.nonzero(art[..., 3])):       # two shears: no pixel is lost or blended
        u = x + math.floor(slope * y + .5)
        out[u - mid, y - math.floor(slope * (u - mid) + .5)] = tuple(int(c) for c in art[y, x, :3])
    top = min(y for x, y in out if abs(x) <= 1)
    half = 3 if view == "side" else 1.5
    for x, y in ((-half, -1), (half, -1), *((x, -2) for x in np.arange(1 - half, half))):
        out[float(x), top + y] = HANDLE              # the handle, with the paw closed round it
    low = max(y for x, y in out)
    return out, low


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
    for way, (view, mirrored, lean, order, hands) in VIEWS.items():
        lean = -lean if mirrored else lean
        first = 8 + 8 * way
        made[way] = hands[0], lean
        walk = [hands[1 + i] for i in order]
        middle = (max(h[0] for h in walk) + min(h[0] for h in walk)) / 2
        for k, i in enumerate(order):
            pull = (1 - LATE) * walk[k][0] + LATE * walk[k - 1][0] - middle
            made[first + i] = walk[k], lean + (SWING * pull if view == "side" else 0)
        steps = {s[0]: s for s in actions["walk"]["dirs"][way]}
        actions["walk"]["dirs"][way] = [steps[first + i] for i in order]
    shown = []
    for i in range(len(bag[0]["frames"])):
        if i in made:
            (hx, hy), degrees = made[i]
            way = i if i < 8 else (i - 8) // 8
            body = pixels(bare, i)
            drawn, low = case(VIEWS[way][0], VIEWS[way][1], degrees)
            hy = min(hy, GROUND - low)
            for (x, y), rgb in drawn.items():
                body[math.floor(hx + x + .5), hy + y] = rgb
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
    print(tiles, "tiles", image.size, "colours off by more than 8:", [rgb for rgb, i in seen.items() if max(abs(a - int(b)) for a, b in zip(rgb, table[i])) > 8])


if __name__ == "__main__":
    main()
