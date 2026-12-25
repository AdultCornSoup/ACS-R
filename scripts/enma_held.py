"""The held 二弟的閻魔刀 (item 1199), taken from its own item art.

The user chose the original item art (assets-src/enma/katana_art.png) as the
look for every job. hold() finds the hand and the direction of each pose from
the job's native weapon, and lay() puts that very sword there, gripped the way
a katana is: the fist right under the guard, the pommel showing behind it.
Used by build-enma-katana.py.
"""
import colorsys
from pathlib import Path

import numpy as np
from PIL import Image

ART = Path(__file__).resolve().parent.parent / "assets-src" / "enma" / "katana_art.png"
COLORS = 40
OUTLINE, SOFT = COLORS + 1, COLORS + 2  # outline of the hilt, and of the blade
OUTLINE_RGB, SOFT_RGB = (164, 84, 108), (214, 146, 166)
# The sword's middle line in the art, pommel to tip, and where the guard sits.
SPINE = [(4.6, 93.6), (9.5, 88.0), (17.0, 79.5), (24.5, 70.0), (31.0, 64.0), (39.0, 56.2), (47.5, 46.8), (55.0, 36.2), (62.0, 24.8), (67.5, 14.0), (71.4, 4.0)]
GUARD = 31.0          # art pixels from the pommel
FIST = 21.5           # the hand closes here, right under the guard
FINGERS = 6.0         # how much of the handle the hand covers, in game pixels
LENGTH = .47          # full scale of a held sword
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


def lay(fist, angle, scale, bend, body, ss=6, tuck=False):
    """The art's sword gripped at `fist` (x, y), pointing along `angle`, as
    {(x, y): palette slot}. bend: +1/-1, the side the curve bulges to. body:
    the pixels every pose has behind it; the fingers there stay visible.
    tuck: the handle below the hand goes behind the body as well."""
    art = sword()
    k = np.linspace(0, 1, 160)
    a, b = art.line[0], art.line[-1]
    chord = np.hypot(*(b - a))
    flat = np.stack([art.bow_at * chord, art.bow * chord * bend], -1) * scale  # the art's curve, laid flat
    held = np.array([np.interp(FIST, art.s, flat[:, i]) for i in (0, 1)])
    # turn it so that the blade next to the hand follows the angle
    i = np.searchsorted(art.s, FIST)
    lean = np.arctan2(*(flat[i + 90] - flat[i])[::-1])
    c, n = np.cos(angle - lean), np.sin(angle - lean)
    line = (flat - held) @ np.array([[c, n], [-n, c]]) + np.asarray(fist, float)
    line = np.stack([np.interp(k, np.linspace(0, 1, len(line)), line[:, i]) for i in (0, 1)], -1)
    x0, y0 = np.floor(line.min(0)).astype(int) - 6
    w, h = np.ceil(line.max(0)).astype(int) + 7 - (x0, y0)
    s_at = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
    total = s_at[-1]
    tan = np.gradient(line, axis=0)
    tan /= np.hypot(tan[:, 0], tan[:, 1])[:, None]
    ys, xs = np.mgrid[0:h * ss, 0:w * ss]
    px = (np.stack([xs, ys], -1).reshape(-1, 2) + .5) / ss - .5 + (x0, y0)
    near = np.concatenate([np.argmin(((c[:, None] - line[None]) ** 2).sum(-1), 1) for c in np.array_split(px, 1 + len(px) // 20000)])
    d = px - line[near]
    s = s_at[near] + (d * tan[near]).sum(1)
    side = (d[:, 1] * tan[near][:, 0] - d[:, 0] * tan[near][:, 1]) * bend
    along = s / total * art.total
    point = np.clip((total - s) / (total * .2), 0, 1)   # keep the tip sharp
    wide = max(.40, scale) * WIDTH * (.45 + .55 * point)
    got = art.at(along, side / wide).reshape(h, ss, w, ss, 4).mean((1, 3))
    along = along.reshape(h, ss, w, ss).mean((1, 3))
    solid = got[..., 3] >= .42
    rgb = bright(got[..., :3] / np.maximum(got[..., 3:], 1e-6))
    out = np.where(solid, np.argmin(((rgb[:, :, None] - art.pal) ** 2).sum(-1), -1) + 1, 0)
    ring = np.zeros_like(solid)
    ring[1:] |= solid[:-1]
    ring[:-1] |= solid[1:]
    ring[:, 1:] |= solid[:, :-1]
    ring[:, :-1] |= solid[:, 1:]
    out[ring & ~solid] = np.where(along < GUARD + 5, OUTLINE, SOFT)[ring & ~solid]
    grasp = np.abs(along - FIST) * scale <= FINGERS / 2   # the fingers close over the handle here
    if tuck:
        grasp |= along < FIST
    return {(int(x) + x0, int(y) + y0): int(out[y, x]) for y, x in zip(*np.nonzero(out))
            if not (grasp[y, x] and (int(x) + x0, int(y) + y0) in body)}


# ---- finding the hand --------------------------------------------------------

def hold(weapon, bodies, kind, colors, turned=False):
    """How a pose holds its native weapon: (fist, angle, length, bend).
    weapon: {(x, y): slot}; bodies: the body pixels of every pose using it.
    turned: the pose is known to be read the wrong way round."""
    pts = np.array(list(weapon), float)
    mean = pts.mean(0)
    axis = np.linalg.svd(pts - mean, full_matrices=False)[2][0]
    t = (pts - mean) @ axis
    lo, hi = t.min(), t.max()
    across = (pts - mean) @ np.array([-axis[1], axis[0]])
    first, last = t < lo + (hi - lo) * .35, t > hi - (hi - lo) * .35

    def body_at(p, r=3.5):
        n = [(x, y) for x in range(int(p[0] - r), int(p[0] + r) + 2) for y in range(int(p[1] - r), int(p[1] + r) + 2)
             if np.hypot(x - p[0], y - p[1]) <= r]
        return np.mean([q in b for b in bodies for q in n])
    # which end is held: + means the low end
    vote = .8 * (body_at(mean + axis * (lo - 1)) - body_at(mean + axis * (hi + 1)))
    if kind in ("mace", "rod"):   # the head is the wide end
        vote += 1.2 * np.clip((np.abs(across[last]).mean() - np.abs(across[first]).mean()) / 2, -1, 1)
    else:                          # the blade is pale steel, the hilt is not
        def steel(i):
            _, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in colors[i][:3]))
            return s < .28 and v > .5
        pale = np.array([steel(i) for i in weapon.values()])
        vote += 1.6 * (pale[last].mean() - pale[first].mean())
        vote += .5 * np.clip((np.abs(across[first]).mean() - np.abs(across[last]).mean()), -1, 1)
    if (vote < 0) != turned:
        axis, t, across, lo, hi = -axis, -t, -across, -hi, -lo
    normal = np.array([-axis[1], axis[0]])
    def shows(s, v, through=True):  # how much of the body is there (through: not under the weapon)
        c = mean + axis * s + normal * v
        cells = {(round(c[0] + axis[0] * a + normal[0] * b), round(c[1] + axis[1] * a + normal[1] * b))
                 for a in np.arange(-2.5, 2.6, .5) for b in (-1, 0, 1)}
        return np.mean([q in b and not (through and q in weapon) for b in bodies for q in cells])

    def around(s, v):               # weapon on both sides of that spot: a hand closed over it
        near = np.abs(across - v) <= 3
        if (near & (np.abs(t - s) < 1.6)).sum() > 3:
            return False            # the handle runs on: no hand over it
        return (near & (t > s - 7.5) & (t < s - 2)).sum() >= 3 and (near & (t < s + 7.5) & (t > s + 2)).sum() >= 3
    picks = []                      # the fist, best sign first
    steps = np.sort(t[t < lo + (hi - lo) * .5])
    for p, q in zip(steps, steps[1:]):
        if 3.2 < q - p < 11:        # the hilt is broken in two where the hand is
            both = np.abs(t - (p + q) / 2) < 6
            picks.append((9, (p + q) / 2, across[both].mean()))
    for s in np.arange(lo + 1.5, lo + (hi - lo) * .6, .5) if kind in ("mace", "rod") else ():
        for v in range(-4, 5):
            seen = shows(s, v)
            if seen >= .5 and around(s, v):
                picks.append((3 + seen - .02 * abs(v) - .01 * (s - lo), s, v))
    at_end = across[t < lo + 5].mean()
    for s in np.arange(lo - 5, lo + 1, .5):  # hidden in the fist from the very end
        picks.append((shows(s, at_end) - .08 * abs(s - (lo - 2)), s, at_end))
    top = max(picks)
    if top[0] < .3:                 # drawn over the hand: anywhere the body is under the handle
        top = max((shows(s, v, False) - .03 * abs(s - lo) - .04 * abs(v), s, v)
                  for s in np.arange(lo - 5, lo + 9, .5) for v in np.arange(at_end - 4, at_end + 4.1, 1))
    fist = mean + axis * top[1] + normal * top[2]
    curve = np.polyfit(t, across, 2)[0]
    return fist, float(np.arctan2(axis[1], axis[0])), hi - lo, curve
