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

L, R = 153, 27            # the blade at rest: lowered, ahead of him (the user's reference picture)
# frame: (paw x, paw y, blade angle, behind the body?). 0 degrees points right, -90 up.
POSES = {
    # standing: front, then turning round through the left, the back and the right
    0: (-16, -13, L, 0), 1: (-14, -14, L, 0), 2: (-10, -14, L, 1), 3: (-14, -12, L, 0),
    4: (-16, -12, L, 0), 5: (15, -12, R, 0), 6: (10, -14, R, 1), 7: (14, -14, R, 0),
    # attack, facing right: guard, lift, overhead, cut, follow through, back to guard
    81: (14, -24, -55, 0), 82: (21, -39, -72, 0), 83: (18, -56, -104, 0), 84: (18, -55, -114, 0), 85: (9, -25, -14, 0),
    86: (9, -17, 22, 0), 87: (11, -13, 26, 0), 88: (13, -22, -14, 0), 89: (13, -21, -44, 0),
    # attack from behind, facing left
    90: (-14, -17, L, 0), 92: (-20, -36, -106, 0), 94: (-21, -39, -76, 0), 96: (-12, -38, -166, 0), 98: (-6, -14, 156, 0),
    100: (-10, -13, 156, 0), 102: (-10, -14, 166, 0), 104: (-10, -14, 163, 0), 106: (-10, -14, L, 0),
    # sitting
    108: (-16, -15, L, 0), 109: (-16, -15, L, 0), 110: (-16, -14, L, 0), 111: (-15, -13, L, 0), 112: (15, -13, R, 0),
    113: (16, -14, R, 0), 114: (-10, -15, L, 1), 115: (10, -15, R, 1),
    # knocked out: spinning, then lying down with the sword dropped in front
    116: (-11, -20, 158, 0), 117: (-15, -21, 158, 0), 118: (-18, -28, -140, 0), 119: (-22, -28, -165, 0), 120: (-22, -29, -160, 0),
    121: (-21, -33, -140, 0), 122: (19, -32, -40, 0), 123: (20, -31, -20, 0), 124: (20, -29, -15, 0), 125: (16, -29, -40, 0),
}
WALK = {  # paws while walking; the blade keeps its resting angle
    8: [(-16, -16), (-16, -15), (-16, -14), (-15, -13), (-14, -12), (-14, -12), (-16, -13), (-16, -14)],
    16: [(-15, -15), (-18, -16), (-16, -15), (-13, -14, 1), (-16, -15), (-15, -14), (-13, -14, 1), (-13, -14, 1)],
    24: [(-13, -15), (-13, -15), (-15, -15), (-13, -15), (-12, -15, 1), (-11, -15, 1), (-14, -16), (-10, -15, 1)],
    32: [(-13, -15), (-14, -15), (-17, -17), (-17, -16), (-14, -15), (-16, -17), (-16, -16), (-14, -14)],
    40: [(-14, -13), (-15, -13), (-17, -14), (-17, -15), (-17, -16), (-16, -16), (-17, -14), (-16, -14)],
    48: [(14, -15), (13, -14), (15, -17), (16, -17), (14, -15), (17, -17), (17, -16), (14, -15)],
    56: [(12, -15), (11, -15, 1), (11, -15, 1), (14, -16), (14, -16), (11, -14, 1), (15, -16), (12, -15)],
}
for first, paws in WALK.items():
    for i, p in enumerate(paws):
        POSES[first + i] = (p[0], p[1], L if p[0] < 0 else R, p[2] if len(p) > 2 else 0)
MIRROR = {64 + i: 23 - i for i in range(8)} | {72 + i: 89 - i for i in range(9)} | {i + 1: i for i in range(90, 107, 2)}
for frame, of in MIRROR.items():
    x, y, a, behind = POSES[of]
    POSES[frame] = (-x, y, {L: R, R: L}.get(a, -180 - a), behind)
DROPPED = range(126, 134)
# The blade points ahead of him, so his body hides the end of the handle.

# The user drew the front walk himself (assets-src/noah-enma/front_walk.png, 8
# cells of 88x88, feet at 58,82): his arm, hand and sword are used as
# they are, and the grip of every other direction copies his. It is a forward grip: the arm slopes
# from the shoulder to the guard, the handle runs through the paw in line with
# the blade, and the fingers close under it. A fist drawn over the handle, or
# a handle lying level, does not read as holding it.
FRONT_WALK = Path(__file__).resolve().parent.parent / "assets-src" / "noah-enma" / "front_walk.png"
CELL, FEET = 88, (58, 82)
# They were drawn on the earlier Noah. The present one has the same trunk with
# the neck and shoulders 2 pixels higher, so from the drawings come the arm, the
# hand and the sword (left of ARM_X, in rows ARM_Y), moved up by LIFT.
LIFT, ARM_X, ARM_Y = -2, -9, range(-24, -6)
RIM, EDGE, PAW, PAW_SHADE = (150, 58, 94), (162, 70, 102), (252, 180, 196), (242, 156, 180)
GOLD, GOLD_LIGHT = (240, 134, 128), (255, 176, 144)
DARK, WRAP, WRAP_LIGHT = (170, 64, 104), (198, 90, 128), (220, 112, 146)
INKS = [RIM, EDGE, PAW, PAW_SHADE, GOLD, GOLD_LIGHT, DARK, WRAP, WRAP_LIGHT]
# The user's hand, from the guard inwards (1, 2, 3...) by rows from the guard's middle.
HAND = {
    -5: "      DD", -4: "     DHH", -3: "SPPSDDDD", -2: "RSWDHHD ", -1: "RDWWDD  ", 0: " RSSS   ", 1: " RSPH   ", 2: "  RRR   ",
}
KEY = {"D": DARK, "H": WRAP_LIGHT, "W": WRAP, "S": PAW_SHADE, "P": PAW, "R": RIM}
TO_GUARD = 4.7            # from the hand to the middle of the guard


def guard(at, angle):
    """The guard bar across the blade, with its dark outline: {(x, y): ink}."""
    c, n = math.cos(angle), math.sin(angle)
    fill, out = {}, {}
    for y in range(round(at[1]) - 7, round(at[1]) + 8):
        for x in range(round(at[0]) - 7, round(at[0]) + 8):
            u, v = (x - at[0]) * c + (y - at[1]) * n, (y - at[1]) * c - (x - at[0]) * n
            if abs(u) <= .95 and abs(v) <= 3.7:
                fill[x, y] = GOLD_LIGHT if u > 0 and abs(v) < 2.8 else GOLD
    for x, y in fill:
        for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if q not in fill:
                out[q] = RIM
    return out | fill


def rest(body, paw, face, far):
    """Lowered sword in a forward grip. far: the hand is on the far side of the
    body. Returns (guard middle, pixels drawn, arm pixels to clear)."""
    edge = {}
    for x, y in body:
        edge[y] = max(edge.get(y, -99), x * face)
    draw, clear = {}, set()
    if far:                                   # the arm is hidden: show the hand beside the body
        trunk = max(edge[y] for y in range(paw[1] - 1, paw[1] + 2))
        gx, gy = trunk + 6, paw[1] + 1
    else:
        reach = max(edge[y] for y in range(paw[1] - 1, paw[1] + 2))
        low = next((y for y in range(paw[1] + 1, paw[1] + 7) if edge.get(y, -99) <= reach - 2), paw[1] + 4)
        under = min(edge.get(y, reach) for y in range(low + 1, low + 4))
        trunk = min(max(under, reach - 7), reach - 5)
        gx, gy = reach + 2, low - 2
    if far:                                   # its arm, from the shoulder down to the guard
        for d in range(1, gx - trunk + 7):
            top = gy - 4 - round(.8 * (d - 1))
            draw[(gx - d) * face, top] = RIM
            for y in range(top + 1, gy - 2):
                draw[(gx - d) * face, y] = PAW if y < gy - 3 else PAW_SHADE
    else:                                     # what the drawn arm has below the new hand goes
        clear = {(x * face, y) for x in range(trunk + 1, gx + 1) for y in range(gy, low + 1)}
        for y in range(gy, low + 1):
            if (trunk * face, y) in body:
                draw[trunk * face, y] = EDGE
    for dy, row in HAND.items():
        for d, k in enumerate(row, 1):
            if k != " " and (far or gx - d > trunk and d <= 6):
                draw[(gx - d) * face, gy + dy] = KEY[k]
    return (gx * face, gy), draw, clear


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
    taken = np.array([i for i in range(1, 256) if colors[i][3]])
    drawn = np.asarray(Image.open(FRONT_WALK).convert("RGBA")).astype(int)
    tiles, frames = {}, []
    for i, f in enumerate(d["frames"]):
        x0, y0, w, h, ox, oy = f[:6]
        cell = img[y0:y0 + h, x0:x0 + w]
        body = {(int(x) - ox, int(y) - oy): int(cell[y, x, 0]) for y, x in zip(*np.nonzero(cell[..., 3]))}
        if i in range(8, 16):                      # the user's own arm, hand and sword
            cx, cy = (i - 8) % 4 * CELL, (i - 8) // 4 * CELL
            art = drawn[cy:cy + CELL, cx:cx + CELL]
            body = {p: k for p, k in body.items() if not (p[0] <= ARM_X and p[1] in ARM_Y)}
            for y, x in zip(*np.nonzero(art[..., 3])):
                p = int(x) - FEET[0], int(y) - FEET[1] + LIFT
                if p[0] <= ARM_X and p[1] in ARM_Y or p[0] <= -15 and p[1] > ARM_Y[-1]:
                    body[p] = int(taken[((colors[taken][:, :3].astype(int) - art[y, x, :3]) ** 2).sum(-1).argmin()])
            sword, behind = {}, False
        elif i in DROPPED:
            sword, behind = held.lay((-9, 8), math.radians(-4), SCALE, 1, set()), False
        else:
            x, y, angle, behind = POSES[i]
            face = 1 if x >= 0 else -1             # edge forward and down
            clear, hand, turn = set(), {}, math.radians(angle)
            if angle in (L, R):
                (gx, gy), hand, clear = rest(body, (x, y), face, behind)
                x, y = gx - math.cos(turn) * TO_GUARD, gy - math.sin(turn) * TO_GUARD
            else:
                out_by = TO_GUARD if i < 116 else 2.6  # a raised arm holds it closer
                x, y = x + math.cos(turn) * (out_by - TO_GUARD), y + math.sin(turn) * (out_by - TO_GUARD)
                gx, gy = x + math.cos(turn) * TO_GUARD, y + math.sin(turn) * TO_GUARD
            sword = held.lay((x, y), turn, SCALE, face, set() if behind else set(body), tuck=True)
            if hand or i >= 116:                   # rest() draws the handle; a raised arm hides it
                sword = {p: k for p, k in sword.items() if (p[0] - gx) * math.cos(turn) + (p[1] - gy) * math.sin(turn) > 0}
            sword = sword | hand | guard((gx, gy), turn)
            body = {p: k for p, k in body.items() if p not in clear}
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
        frames.append((key, -ax, -ay))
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
    d["frames"] = [[*tiles[k], k[0][1], k[0][0], ox, oy] for k, ox, oy in frames]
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
