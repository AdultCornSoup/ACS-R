"""The held 二弟的閻魔刀 (item 1199), taken from its own item art.

The user chose the original item art (assets-src/enma/katana_art.png) as the
look for every job. restyle() lays that very sword along the line of the old
sword in each frame, so its shape and colours are the art's own and the grip
stays in each job's hand. Used by build-enma-katana.py.
"""
import colorsys
from pathlib import Path

import numpy as np
from PIL import Image

ART = Path(__file__).resolve().parent.parent / "assets-src" / "enma" / "katana_art.png"
PAD = 4               # room for the guard, which is wider than the old sword
COLORS = 40
OUTLINE, SOFT = COLORS + 1, COLORS + 2  # outline of the hilt, and of the blade
OUTLINE_RGB, SOFT_RGB = (164, 84, 108), (214, 146, 166)
# The sword's middle line in the art, pommel to tip, and where the guard sits.
SPINE = [(4.6, 93.6), (9.5, 88.0), (17.0, 79.5), (24.5, 70.0), (31.0, 64.0), (39.0, 56.2), (47.5, 46.8), (55.0, 36.2), (62.0, 24.8), (67.5, 14.0), (71.4, 4.0)]
GUARD = 31.0          # art pixels from the pommel
HANDLE = .25          # the handle's share of a held sword's length
WIDTH = 1.4           # held swords are a little wider than true scale, to read at this size
REACH = 7.0           # art pixels kept on each side of the middle line


def _walk(points, n=400):
    pts = np.asarray(points, float)
    k = np.linspace(0, 1, len(pts))
    t = np.linspace(0, 1, n)
    line = np.stack([np.polyval(np.polyfit(k, pts[:, i], 5 if len(pts) > 6 else 2), t) for i in (0, 1)], -1)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
    tan = np.gradient(line, axis=0)
    return line, s, tan / np.hypot(tan[:, 0], tan[:, 1])[:, None]


def _bilinear(img, x, y):
    h, w = img.shape[:2]
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            xi, yi = x0 + dx, y0 + dy
            ok = (xi >= 0) & (xi < w) & (yi >= 0) & (yi < h)
            k = np.abs(1 - dx - (x - x0)) * np.abs(1 - dy - (y - y0)) * ok
            out = out + img[np.clip(yi, 0, h - 1), np.clip(xi, 0, w - 1)] * k[..., None]
    return out


def bright(rgb):
    """Shrunk to a few pixels wide the art turns dull: lift and tint it back."""
    grey = rgb.mean(-1, keepdims=True)
    return np.minimum(255, (grey + (rgb - grey) * 1.12) * 1.05 + 2)


class _Sword:
    def __init__(self):
        rgba = np.asarray(Image.open(ART).convert("RGBA")).astype(float)
        a = rgba[..., 3:] / 255
        self.pre = np.concatenate([rgba[..., :3] * a, a], -1)
        self.line, self.s, self.tan = _walk(SPINE)
        self.total = self.s[-1]
        for _ in range(3):  # settle the middle line on the real middle of the art
            side = np.linspace(-6, 6, 121)
            got = self.at(np.repeat(self.s[:, None], 121, 1), np.repeat(side[None], len(self.s), 0))[..., 3]
            off = (got * side).sum(1) / np.maximum(got.sum(1), 1e-6)
            ok = (got.sum(1) > 5) & (np.abs(self.s - GUARD) > 7) & (self.s > 5) & (self.s < self.total - 5)
            off = np.polyval(np.polyfit(self.s[ok], off[ok], 5), self.s)
            keep = self.line + np.stack([-self.tan[:, 1], self.tan[:, 0]], -1) * off[:, None]
            self.line, self.s, self.tan = _walk(keep)
            self.total = self.s[-1]
        chord = self.line[-1] - self.line[0]
        n = np.array([-chord[1], chord[0]]) / (chord @ chord)
        self.bow = np.abs((self.line - self.line[0]) @ n)   # the art's curve, as shares of its chord
        self.bow_at = (self.line - self.line[0]) @ chord / (chord @ chord)
        solid = np.clip(bright(rgba[rgba[..., 3] > 200][:, :3]), 0, 255).astype(np.uint8)
        q = Image.fromarray(solid[None], "RGB").quantize(COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        self.pal = np.asarray(q.getpalette()[:COLORS * 3], float).reshape(-1, 3)

    def at(self, s, side):
        """Premultiplied colour at `s` along the sword, `side` across it
        (+ is the outer side of the curve, the bright cutting edge)."""
        x = np.interp(s, self.s, self.line[:, 0])
        y = np.interp(s, self.s, self.line[:, 1])
        tx, ty = np.interp(s, self.s, self.tan[:, 0]), np.interp(s, self.s, self.tan[:, 1])
        got = _bilinear(self.pre, x - ty * side, y + tx * side)
        return got * ((s >= -2) & (s <= self.total + 1) & (np.abs(side) <= REACH))[..., None]


_sword = None


def sword():
    global _sword
    _sword = _sword or _Sword()
    return _sword


def palette():
    out = Image.new("RGBA", (256, 1), (0, 0, 0, 0))
    for i, c in enumerate(sword().pal):
        out.putpixel((i + 1, 0), tuple(int(v) for v in c) + (255,))
    out.putpixel((OUTLINE, 0), OUTLINE_RGB + (255,))
    out.putpixel((SOFT, 0), SOFT_RGB + (255,))
    return out


def lay(shape, line, *, hilt, gaps=(), start=0.0, ss=6):
    """The art's sword along `line` (pommel to tip) as palette slots."""
    art = sword()
    h, w = shape
    line = np.asarray(line, float)
    s_at = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
    total = s_at[-1]
    tan = np.gradient(line, axis=0)
    tan /= np.hypot(tan[:, 0], tan[:, 1])[:, None]
    ys, xs = np.mgrid[0:h * ss, 0:w * ss]
    px = (np.stack([xs, ys], -1).reshape(-1, 2) + .5) / ss - .5
    near = np.concatenate([np.argmin(((c[:, None] - line[None]) ** 2).sum(-1), 1) for c in np.array_split(px, 1 + len(px) // 20000)])
    d = px - line[near]
    s = s_at[near] + (d * tan[near]).sum(1)
    side = d[:, 1] * tan[near][:, 0] - d[:, 0] * tan[near][:, 1]
    mid, chord = line[len(line) // 2] - (line[0] + line[-1]) / 2, line[-1] - line[0]
    if mid[1] * chord[0] - mid[0] * chord[1] < 0:  # curved the other way: mirror
        side = -side
    # full length on the art; a frame without a hilt shows only the blade
    if hilt:
        guard = start + (total - start) * HANDLE
        along = np.where(s < guard, s / guard * GUARD, GUARD + (s - guard) / (total - guard) * (art.total - GUARD))
        scale = (total - guard) / (art.total - GUARD)
    else:
        along = GUARD + 5 + s / total * (art.total - GUARD - 5)
        along = np.where(s < 0, -99, along)
        scale = total / (art.total - GUARD)
    scale = min(.62, max(.40, scale)) * WIDTH
    point = np.clip((total - s) / (total * .2), 0, 1)   # keep the tip sharp
    got = art.at(along, side / (scale * (.45 + .55 * point)))
    for lo, hi in gaps:
        got[(s > lo) & (s < hi)] = 0
    got = got.reshape(h, ss, w, ss, 4).mean((1, 3))
    solid = got[..., 3] >= .42
    rgb = got[..., :3] / np.maximum(got[..., 3:], 1e-6)
    rgb = bright(rgb)
    slots = np.argmin(((rgb[:, :, None] - art.pal) ** 2).sum(-1), -1) + 1
    out = np.where(solid, slots, 0).astype(np.uint8)
    ring = np.zeros_like(solid)
    ring[1:] |= solid[:-1]
    ring[:-1] |= solid[1:]
    ring[:, 1:] |= solid[:, :-1]
    ring[:, :-1] |= solid[:, 1:]
    hilted = (s < guard + 3).reshape(h, ss, w, ss).mean((1, 3)) > .5 if hilt else np.zeros_like(solid)
    out[ring & ~solid] = SOFT
    out[ring & ~solid & hilted] = OUTLINE
    return out


# ---- held-weapon frames ------------------------------------------------------

def _is_grip(c):
    _, s, v = colorsys.rgb_to_hsv(*(x / 255 for x in c[:3]))
    return s > .35 and v > .85


def restyle_tile(tile, old):
    """tile: slots (h, w) of an old frame, 0 = empty. old: its palette colours.
    Returns the new tile, PAD pixels larger on every side."""
    big = np.pad(tile, PAD)
    ys, xs = np.nonzero(big)
    if len(xs) < 45:  # a loose piece of the hilt beside the hand: recolour it
        pal = sword().pal
        order = np.argsort(pal.sum(1))
        pinks = [i for i in order if pal[i][0] - pal[i][1] > 50] or list(order)
        out = np.zeros_like(big)
        for y, x in zip(ys, xs):
            lum = sum(old[big[y, x]][:3]) / 765
            out[y, x] = OUTLINE if lum < .33 else pinks[min(len(pinks) - 1, int((lum - .33) / .67 * len(pinks)))] + 1
        return out
    pts = np.stack([xs, ys], -1).astype(float)
    mean = pts.mean(0)
    axis = np.linalg.svd(pts - mean, full_matrices=False)[2][0]
    t = (pts - mean) @ axis
    grip = np.array([_is_grip(old[i]) for i in big[ys, xs]])
    lo, hi, cut = t.min(), t.max(), (t.max() - t.min()) * .2
    a, b = int(grip[t < (lo + hi) / 2].sum()), int(grip[t > (lo + hi) / 2].sum())
    hilt = max(a, b) >= 2
    flip = b > a if hilt else (t > hi - cut).sum() > (t < lo + cut).sum()
    if flip:
        axis, t = -axis, -t
        lo, hi = -hi, -lo
    normal = np.array([-axis[1], axis[0]])
    curve = np.polyfit(t, (pts - mean) @ normal, 2)  # the old sword's own gentle curve
    ts = np.linspace(lo, hi, 120)
    a, b = (mean + e * axis + np.polyval(curve, e) * normal for e in (lo, hi))
    if hilt:  # the art's own curve between the same two ends, bent the same way
        art, k = sword(), np.linspace(0, 1, 120)
        turn = np.array([-(b - a)[1], (b - a)[0]]) * (-1 if curve[0] > 0 else 1)
        line = a + k[:, None] * (b - a) + np.interp(k, art.bow_at, art.bow)[:, None] * turn
    else:
        line = mean + ts[:, None] * axis + np.polyval(curve, ts)[:, None] * normal
    # where the old sword is broken, the hand covers it: keep that opening
    edges = np.sort(t)
    gaps = [(p - lo + 1, q - lo - 1) for p, q in zip(edges, edges[1:]) if q - p > 4]
    return lay(big.shape, line, hilt=hilt, gaps=gaps, start=gaps[0][1] if gaps else 0.0)


def restyle(frames, image, old):
    """New (frames, image) for one sheet. frames: [x, y, w, h, ox, oy]."""
    src = np.asarray(image.convert("RGBA"))
    slots = np.where(src[..., 3] > 0, src[..., 0], 0)
    made, order = {}, []
    for f in frames:
        key = tuple(f[:4])
        if key not in made:
            x, y, w, h = key
            made[key] = restyle_tile(slots[y:y + h, x:x + w], old)
            order.append(key)
    order.sort(key=lambda k: (-made[k].shape[0], k))  # rows of at most 1000 px, tallest first
    place, x, y, row = {}, 0, 0, 0
    for k in order:
        h, w = made[k].shape
        if x and x + w > 1000:
            x, y, row = 0, y + row + 1, 0
        place[k] = (x, y)
        x, row = x + w + 1, max(row, h)
    width = max(place[k][0] + made[k].shape[1] for k in order)
    sheet = np.zeros((y + row, width, 4), np.uint8)
    for k in order:
        (px, py), tile = place[k], made[k]
        cell = sheet[py:py + tile.shape[0], px:px + tile.shape[1]]
        cell[..., 0], cell[..., 3] = tile, np.where(tile, 255, 0)
    out = [[*place[tuple(f[:4])], *made[tuple(f[:4])].shape[::-1], f[4] + PAD, f[5] + PAD] for f in frames]
    return out, Image.fromarray(sheet, "RGBA")
