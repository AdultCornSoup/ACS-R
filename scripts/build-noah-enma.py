#!/usr/bin/env python3
"""Build 諾亞持二弟的閻魔刀 (body_noah_enma_m), his fourth body.

Usage: python3 scripts/build-noah-enma.py

Noah's props are drawn into his body sheets (briefcase, basketball), so the
sword is too: the bare body (body_noah_m) with the item-art sword of
enma_held.py in his paw, frame by frame. POSES gives the paw and the blade of
each frame, read off the sprites. Frame numbers, actions and timing are the
bare body's own.
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image

import enma_held as held

ASSETS = Path(__file__).resolve().parent.parent / "ro-survivors-frontend-2026-12-02" / "assets"
SRC, NAME = "body_noah_m", "body_noah_enma_m"
SCALE = .44

L, R = -128, -52          # the blade at rest: up and away from the head
# frame: (paw x, paw y, blade angle, behind the body?). 0 degrees points right, -90 up.
POSES = {
    # standing: front, then turning round through the left, the back and the right
    0: (-16, -13, L, 0), 1: (-14, -14, L, 0), 2: (-10, -14, -140, 1), 3: (-14, -12, L, 0),
    4: (-16, -12, L, 0), 5: (15, -12, R, 0), 6: (10, -14, -40, 1), 7: (14, -14, R, 0),
    # attack, facing right: guard, lift, overhead, cut, follow through, back to guard
    81: (14, -24, -55, 0), 82: (21, -39, -72, 0), 83: (18, -56, -104, 0), 84: (18, -55, -114, 0), 85: (9, -25, -14, 0),
    86: (9, -17, 22, 0), 87: (11, -13, 26, 0), 88: (13, -22, -14, 0), 89: (13, -21, -44, 0),
    # attack from behind, facing left
    90: (-14, -17, L, 0), 92: (-20, -36, -106, 0), 94: (-21, -39, -76, 0), 96: (-12, -38, -166, 0), 98: (-6, -14, 156, 0),
    100: (-10, -13, 156, 0), 102: (-10, -14, 166, 0), 104: (-10, -14, -168, 0), 106: (-10, -14, -140, 0),
    # sitting
    108: (-16, -15, L, 0), 109: (-16, -15, L, 0), 110: (-16, -14, L, 0), 111: (-15, -13, L, 0), 112: (15, -13, R, 0),
    113: (16, -14, R, 0), 114: (-10, -15, -140, 1), 115: (10, -15, -40, 1),
    # knocked out: spinning, then lying down with the sword dropped in front
    116: (-14, -21, L, 0), 117: (-15, -21, L, 0), 118: (-18, -28, -140, 0), 119: (-22, -28, -165, 0), 120: (-22, -29, -160, 0),
    121: (-21, -33, -140, 0), 122: (19, -32, -40, 0), 123: (20, -31, -20, 0), 124: (20, -29, -15, 0), 125: (16, -29, -40, 0),
}
WALK = {  # paws while walking; the blade keeps its resting angle
    8: [(-16, -16), (-16, -15), (-16, -14), (-15, -13), (-14, -12), (-14, -12), (-16, -13), (-16, -14)],
    16: [(-15, -15), (-18, -16), (-16, -15), (-13, -14, 1), (-16, -15), (-15, -14), (-13, -14, 1), (-13, -14, 1)],
    24: [(-11, -15, 1), (-13, -16, 1), (-15, -16, 1), (-14, -15, 1), (-12, -15, 1), (-11, -15, 1), (-15, -16, 1), (-10, -15, 1)],
    32: [(-13, -15), (-14, -15), (-17, -17), (-17, -16), (-14, -15), (-16, -17), (-16, -16), (-14, -14)],
    40: [(-14, -13), (-15, -13), (-17, -14), (-17, -15), (-17, -16), (-16, -16), (-17, -14), (-16, -14)],
    48: [(14, -15), (13, -14), (15, -17), (16, -17), (14, -15), (17, -17), (17, -16), (14, -15)],
    56: [(11, -15, 1), (11, -15, 1), (11, -15, 1), (14, -16, 1), (14, -16, 1), (11, -14, 1), (14, -17, 1), (11, -15, 1)],
}
for first, paws in WALK.items():
    for i, p in enumerate(paws):
        side = {24: -140, 56: -40}.get(first, L if p[0] < 0 else R)
        POSES[first + i] = (p[0], p[1], side, p[2] if len(p) > 2 else 0)
MIRROR = {64 + i: 23 - i for i in range(8)} | {72 + i: 89 - i for i in range(9)} | {i + 1: i for i in range(90, 107, 2)}
for frame, of in MIRROR.items():
    x, y, a, behind = POSES[of]
    POSES[frame] = (-x, y, -180 - a, behind)
DROPPED = range(126, 134)
# The blade points ahead of him, so the pommel is behind him: his body hides the
# handle below the paw. Only seen from the back, at rest, does the handle face us.
FROM_BACK = {3, 4, 5, *range(32, 56), 90, 91, 106, 107, 108, 111, 112}

# The grip follows the user's reference picture: a round fist closed over the
# handle and a clear guard bar right above it, both with Noah's dark outline.
RIM, PAW, PAW_SHADE = (150, 58, 94), (255, 176, 194), (238, 138, 160)
GOLD, GOLD_LIGHT = (240, 134, 128), (255, 176, 144)
INKS = [RIM, PAW, PAW_SHADE, GOLD, GOLD_LIGHT]
TWO_HANDED = {*range(72, 90), *range(91, 106)} - {91}    # his drawn paws already close on the handle
PEEK = 1                  # a far hand's middle shows this far out from behind the body


def grip(paw, angle, fist):
    """The guard and the fist at `paw`, blade along `angle`: {(x, y): ink}."""
    c, n = math.cos(angle), math.sin(angle)
    out = {}

    def shape(inside, ink):
        fill = {}
        for y in range(round(paw[1]) - 12, round(paw[1]) + 13):
            for x in range(round(paw[0]) - 12, round(paw[0]) + 13):
                dx, dy = x - paw[0], y - paw[1]
                u, v = dx * c + dy * n, dy * c - dx * n
                if inside(u, v):
                    fill[x, y] = ink(u, v, dy)
        for x, y in fill:
            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if q not in fill:
                    out[q] = RIM
        out.update(fill)
    if fist:
        shape(lambda u, v: u * u + v * v <= 2.45 ** 2, lambda u, v, dy: PAW if dy < 1 else PAW_SHADE)
    shape(lambda u, v: abs(u - 4.7) <= .95 and abs(v) <= 3.7, lambda u, v, dy: GOLD_LIGHT if u > 4.7 and abs(v) < 2.8 else GOLD)
    return out


def main():
    parts = ASSETS / "parts"
    d = json.loads((parts / f"{SRC}.json").read_text())
    img = np.asarray(Image.open(parts / d["image"]).convert("RGBA"))
    colors = np.asarray(Image.open(parts / d["palette"]).convert("RGBA"))[0].copy()
    steel = np.asarray(held.palette())[0]
    # Noah's palette is full: fold his nearest twins together to free slots.
    solid = img[..., 3] > 0
    count = np.bincount(img[..., 0][solid], minlength=256).astype(float)
    count[0] = 0 if not count[0] else np.inf
    fold = np.arange(256)
    while 255 - (count > 0).sum() - 1 < held.SOFT + len(INKS):
        on = np.nonzero(count > 0)[0]
        c = colors[on].astype(float)
        cost = ((c[:, None] - c[None]) ** 2).sum(-1) * np.minimum(count[on][:, None], 1e9)
        np.fill_diagonal(cost, np.inf)
        lost, kept = np.unravel_index(np.nanargmin(cost), cost.shape)
        lost, kept = on[lost], on[kept]
        fold[fold == lost] = kept
        count[kept] += count[lost]
        count[lost] = 0
    img = img.copy()
    img[..., 0] = fold[img[..., 0]]
    used = set(np.unique(img[..., 0][solid]).tolist())
    free = [i for i in range(1, 256) if i not in used]
    slot = {}
    for s in range(1, held.SOFT + 1):              # the sword's colours take free slots
        slot[s] = free.pop(0)
        colors[slot[s]] = steel[s]
    for c in INKS:
        slot[c] = free.pop(0)
        colors[slot[c]] = (*c, 255)
    tiles, frames = {}, []
    for i, f in enumerate(d["frames"]):
        x0, y0, w, h, ox, oy = f[:6]
        cell = img[y0:y0 + h, x0:x0 + w]
        body = {(int(x) - ox, int(y) - oy): int(cell[y, x, 0]) for y, x in zip(*np.nonzero(cell[..., 3]))}
        if i in DROPPED:
            sword, behind = held.lay((-9, 8), math.radians(-4), SCALE, 1, set()), False
        else:
            x, y, angle, behind = POSES[i]
            face = 1 if x >= 0 else -1             # edge forward and down
            if behind:
                x = face * (max(face * q[0] for q in body if abs(q[1] - y) <= 1) + PEEK)
            sword = held.lay((x, y), math.radians(angle), SCALE, face, set() if behind else set(body), tuck=i not in FROM_BACK)
            sword.update(grip((x, y), math.radians(angle), i not in TWO_HANDED))
        out = dict(body)
        for p, s in sword.items():
            if not (behind and p in body):
                out[p] = slot[s]
        xs, ys = [p[0] for p in out], [p[1] for p in out]
        ax, ay = int(min(xs)), int(min(ys))
        tile = np.zeros((max(ys) - ay + 1, max(xs) - ax + 1, 2), np.uint8)
        for (x, y), s in out.items():
            tile[y - ay, x - ax] = s, 255
        key = tile.shape, tile.tobytes()
        tiles.setdefault(key, None)
        frames.append((key, -ax, -ay, f[6:]))
    x = y = row = 0
    for key in sorted(tiles, key=lambda k: -k[0][0]):
        h, w = key[0][:2]
        if x and x + w > 1000:
            x, y, row = 0, y + row + 1, 0
        tiles[key] = (x, y)
        x, row = x + w + 1, max(row, h)
    sheet = np.zeros((y + row, max(p[0] + k[0][1] for k, p in tiles.items()), 4), np.uint8)
    for (shape, data), (px, py) in tiles.items():
        t = np.frombuffer(data, np.uint8).reshape(shape)
        sheet[py:py + shape[0], px:px + shape[1], 0] = t[..., 0]
        sheet[py:py + shape[0], px:px + shape[1], 3] = t[..., 1]
    d["frames"] = [[*tiles[k], k[0][1], k[0][0], ox, oy, *rest] for k, ox, oy, rest in frames]
    d["image"], d["palette"] = f"{NAME}.png", f"{NAME}.pal.png"
    Image.fromarray(sheet, "RGBA").save(parts / d["image"], optimize=True)
    Image.fromarray(colors[None], "RGBA").save(parts / d["palette"], optimize=True)
    (parts / f"{NAME}.json").write_text(json.dumps(d, separators=(",", ":")))
    mpath = ASSETS / "manifest.json"
    m = json.loads(mpath.read_text())
    m["characters"]["bodies"]["noah_enma"] = {g: {"json": f"parts/{NAME}.json", "palettes": 1} for g in "mf"}
    mpath.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")
    print(NAME, len(tiles), "tiles", sheet.shape)


if __name__ == "__main__":
    main()
