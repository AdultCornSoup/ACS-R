"""糖果王國畫風的二弟的閻魔刀 (item 1199) art, used by build-enma-katana.py.

Follows the user's reference picture: a plush pink grip, a sakura guard with a
gold rim and a pearl, and a clear, glowing blade with petals inside. Outlines
are dark rose, never black, like 諾亞. Everything is drawn here, by one sword.

- candy_art():  the 75x100 item art.
- candy_icon(): the 24x24 inventory icon.
- restyle():    redraws the sword of every held-weapon frame along the old
                sword's own line, so its grip stays in each job's hand.
"""
import colorsys
import math

import numpy as np
from PIL import Image

# Palette slots of the new hand sprites (index 0 stays transparent).
COLORS = {
    "out": (142, 60, 90), "rim": (222, 134, 164), "edge": (255, 252, 250), "blade": (255, 226, 233),
    "deep": (252, 196, 211), "bloom": (242, 132, 162), "fluff": (255, 206, 214), "fur": (246, 164, 178),
    "furd": (220, 118, 144), "petal": (247, 136, 164), "petald": (222, 92, 130), "gold": (238, 190, 98),
    "goldd": (190, 132, 62), "pearl": (255, 252, 240),
}
SLOT = {name: i + 1 for i, name in enumerate(COLORS)}
PAD = 4  # the guard flower is wider than the old sword


def palette():
    out = Image.new("RGBA", (256, 1), (0, 0, 0, 0))
    for name, i in SLOT.items():
        out.putpixel((i, 0), COLORS[name] + (255,))
    return out


# ---- the pixel sword ---------------------------------------------------------

def draw_sword(shape, line, *, hilt=True, handle=9.0, gaps=(), wide=1.0, ss=6):
    """A sword along `line` (points from the pommel to the tip) as an array of
    palette slots. Each pixel takes the part that covers most of it, which
    keeps the edges crisp without blending colours."""
    h, w = shape
    line = np.asarray(line, float)
    seg = np.hypot(*np.diff(line, axis=0).T)
    s_at = np.concatenate([[0], np.cumsum(seg)])
    total = s_at[-1]
    tan = np.gradient(line, axis=0)
    tan /= np.maximum(1e-6, np.hypot(tan[:, 0], tan[:, 1]))[:, None]
    ys, xs = np.mgrid[0:h * ss, 0:w * ss]
    px = (np.stack([xs, ys], -1).reshape(-1, 2) + .5) / ss - .5
    near = np.concatenate([np.argmin(((c[:, None] - line[None]) ** 2).sum(-1), 1) for c in np.array_split(px, max(1, len(px) // 20000))])
    d = px - line[near]
    along = (d * tan[near]).sum(1)
    s = s_at[near] + along * ((near == 0) | (near == len(line) - 1))
    side = d[:, 0] * -tan[near][:, 1] + d[:, 1] * tan[near][:, 0]
    # The convex side of the curve is the cutting edge and catches the light.
    mid = line[len(line) // 2] - (line[0] + line[-1]) / 2
    chord = line[-1] - line[0]
    if mid[0] * -chord[1] + mid[1] * chord[0] < 0:
        side = -side
    out = np.zeros(len(px), np.uint8)
    start = handle if hilt else 0.0
    # blade
    t = np.clip((s - start) / max(1, total - start), 0, 1)
    half = wide * 1.75 * np.where(t > .72, np.sqrt(np.clip((1 - t) / .28, 0, 1)), 1.0)
    on = (s >= start) & (s <= total) & (np.abs(side) <= half)
    shell = (s >= start - .2) & (s <= total + .8) & (np.abs(side) <= half + .8 * min(wide, 1.3))
    out[shell] = SLOT["rim"]
    out[on] = SLOT["blade"]
    out[on & (side < -half * .35)] = SLOT["deep"]
    out[on & (side > half * .3)] = SLOT["edge"]
    # a few petals inside the clear blade
    for at, off in [(.2, .3), (.46, -.3), (.68, .2)]:
        out[on & (np.hypot(s - start - at * (total - start), side - off * wide) < .75 * wide)] = SLOT["bloom"]
    if hilt:
        r = np.hypot(np.minimum(0, s - 1.6 * wide), side)
        grip = (s < handle) & (r <= 1.9 * wide)
        out[(s < handle) & (r <= 2.75 * wide) & (s > -1.3 * wide)] = SLOT["out"]
        out[grip] = SLOT["fur"]
        band = np.floor((s + side * .5) / (1.5 * wide)) % 2 == 0
        out[grip & band] = SLOT["fluff"]
        out[grip & (side < -1.0 * wide)] = SLOT["furd"]
        # sakura guard: five petals, a gold rim and a pearl
        g = np.stack([s - handle - .6 * wide, side], -1)
        rad, ang = np.hypot(g[:, 0], g[:, 1]), np.arctan2(g[:, 1], g[:, 0])
        lobe = (2.75 + .75 * np.cos(5 * (ang - math.pi / 2))) * wide
        out[rad <= lobe + .75 * wide] = SLOT["goldd"]
        out[(rad <= lobe + .75 * wide) & (g[:, 1] > 0)] = SLOT["gold"]
        out[rad <= lobe] = SLOT["petal"]
        out[(rad <= lobe) & (g[:, 1] < -1.2 * wide)] = SLOT["petald"]
        out[rad <= .85 * wide] = SLOT["pearl"]
    for lo, hi in gaps:
        out[(s > lo) & (s < hi)] = 0
    cells = out.reshape(h, ss, w, ss).transpose(0, 2, 1, 3).reshape(h, w, -1)
    n = len(SLOT) + 1
    count = np.stack([(cells == i).sum(-1) for i in range(n)], -1)
    cover = count[..., 1:].sum(-1)
    small = [SLOT["pearl"], SLOT["bloom"], SLOT["gold"], SLOT["goldd"]]
    weight = count[..., 1:].astype(float)
    for i in small:
        weight[..., i - 1] *= 1.35
    return np.where(cover >= ss * ss * .5, weight.argmax(-1) + 1, 0).astype(np.uint8)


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
        out = np.zeros_like(big)
        for y, x in zip(ys, xs):
            r, g, b = old[big[y, x]][:3]
            lum = (r + g + b) / 765
            out[y, x] = SLOT["fluff" if lum > .7 else "fur" if lum > .5 else "furd" if lum > .33 else "out"]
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
    # the old sword's own gentle curve
    curve = np.polyfit(t, (pts - mean) @ normal, 2)
    ts = np.linspace(lo + (1.2 if hilt else 0), hi, 90)
    line = mean + ts[:, None] * axis + np.polyval(curve, ts)[:, None] * normal
    # where the old sword is broken, the hand covers it: keep that opening
    edges = np.sort(t)
    gaps = [(p - ts[0] + 1, q - ts[0] - 1) for p, q in zip(edges, edges[1:]) if q - p > 4]
    length = hi - lo
    start = (gaps[0][1] + 1.5) if gaps else 0
    handle = start + min(8.5, max(4.5, length * .2)) if hilt else 0
    return draw_sword(big.shape, line, hilt=hilt, handle=handle, gaps=gaps)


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
    # rows of at most 1000 px, tallest tiles first
    order.sort(key=lambda k: (-made[k].shape[0], k))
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
    out = []
    for f in frames:
        k = tuple(f[:4])
        h, w = made[k].shape
        out.append([*place[k], w, h, f[4] + PAD, f[5] + PAD])
    return out, Image.fromarray(sheet, "RGBA")


def candy_icon():
    t = np.linspace(0, 1, 90)[:, None]
    p0, p1, p2 = np.array([21.4, 21.4]), np.array([10.4, 13.8]), np.array([1.2, 1.2])
    slots = draw_sword((24, 24), (1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t * t * p2, handle=8.6, wide=.88)
    pal = np.asarray(palette())[0]
    return Image.fromarray(pal[slots], "RGBA")


# ---- item art ----------------------------------------------------------------

def _flower(s, side, at, off, size, turn=0.0, depth=.34):
    """(inside a five-petal blossom, distance from its middle / size, fold)."""
    dx, dy = s - at, side - off
    rad, ang = np.hypot(dx, dy) / size, np.arctan2(dy, dx) + turn
    fold = np.abs((ang * 5 / (2 * math.pi)) % 1 - .5) * 2       # 0 on a petal's middle, 1 between petals
    lobe = 1 - depth * fold ** 2.4 - .16 * np.exp(-(fold / .17) ** 2)  # notched like a sakura petal
    return rad <= lobe, rad, fold


def candy_art(size=(75, 100), ss=8):
    """Painted large in the sword's own (length, side) space, then reduced."""
    w, h = size
    t = np.linspace(0, 1, 400)[:, None]
    p0, p1, p2 = np.array([8.6, 91.6]), np.array([48.5, 58.0]), np.array([69.5, 5.0])
    line = (1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t * t * p2
    s_at = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
    total = s_at[-1]
    tan = np.gradient(line, axis=0)
    tan /= np.hypot(tan[:, 0], tan[:, 1])[:, None]
    ys, xs = np.mgrid[0:h * ss, 0:w * ss]
    px = (np.stack([xs, ys], -1).reshape(-1, 2) + .5) / ss - .5
    near = np.concatenate([np.argmin(((c[:, None] - line[None]) ** 2).sum(-1), 1) for c in np.array_split(px, 150)])
    d = px - line[near]
    s = s_at[near] + (d * tan[near]).sum(1)
    side = d[:, 0] * tan[near][:, 1] - d[:, 1] * tan[near][:, 0]  # + is the back (upper left)
    rgb, alpha, kind = np.zeros((len(px), 3)), np.zeros(len(px)), np.zeros(len(px), np.uint8)

    def mix(a, b, k):
        return np.asarray(a, float) + (np.asarray(b, float) - np.asarray(a, float)) * np.clip(k, 0, 1)[:, None]

    def paint(on, color, layer=None):
        rgb[on] = color[on] if isinstance(color, np.ndarray) else color
        alpha[on] = 1
        if layer:
            kind[on] = layer

    grip_end, half = 34.0, 3.3
    u = np.clip((s - grip_end) / (total - grip_end), 0, 1)
    # Blade: the back runs straight to the point, the edge sweeps up to it.
    tip = np.clip((s - (total - 11)) / 11, 0, 1)
    taper = half * (1 - .12 * u)
    blade = (s > grip_end) & (s < total) & (side < taper) & (side > taper - 2 * taper * np.sqrt(1 - tip ** 2.2))
    v = (taper - side) / (2 * taper)                               # 0 back .. 1 edge
    glass = mix((250, 200, 214), (255, 236, 236), v * 1.25)
    glass = glass + (np.array([255., 246, 226]) - glass) * (np.exp(-((v - .72) / .2) ** 2) * .55 * np.sin(np.clip(u * 1.15, 0, 1) * math.pi))[:, None]
    paint(blade, glass, 1)
    paint(blade & ((v < .13) | (v > .87)), (255, 253, 251))       # the bright rims of the clear blade
    twig = np.abs(side - .9 * np.sin((s - grip_end) * .33)) < .28
    paint(blade & twig & (u > .06) & (u < .6), (232, 150, 168))
    for at, off, r, turn in [(.13, .3, 2.5, .4), (.30, -.5, 1.9, 1.0), (.43, .6, 2.3, 0), (.58, -.4, 1.6, .7), (.71, .4, 1.8, .2)]:
        on, rad, _ = _flower(s, side, grip_end + at * (total - grip_end), off, r, turn)
        paint(blade & on, mix((255, 214, 208), (240, 120, 152), rad * 1.3))
    for at, off in [(.22, 1.5), (.37, -1.7), (.51, 1.4), (.65, -1.3), (.80, .7), (.86, -.5)]:  # gold dust
        paint(blade & (np.hypot(s - grip_end - at * (total - grip_end), side - off) < .5), (246, 196, 104))

    # Plush grip: round, wrapped at a slant, with a fuzzy edge.
    fuzz = .28 * np.sin(s * 5.1) + .22 * np.sin(s * 8.7 + 1)
    end = np.hypot(np.minimum(0, s - 4.4), side)
    grip = (s < grip_end + 1) & (end < 4.7 + fuzz)
    bulge = np.sqrt(np.clip(1 - (side / 5.0) ** 2, 0, 1))
    wrap = .5 + .5 * np.cos((s + side * .55) * 2 * math.pi / 3.3)
    fur = mix((226, 122, 146), (255, 208, 215), .15 + .55 * bulge + .16 * wrap + .05 * side)
    fur = mix(fur, (214, 108, 136), (wrap < .16) * .55)
    paint(grip, fur, 2)
    paint(grip & (s < 2.6) & (end < 3.3), mix((190, 92, 128), (232, 150, 176), .5 + side * .15))    # pommel
    for n, at in enumerate((10, 16, 22, 27.6)):
        on, rad, _ = _flower(s, side, at, 0, 2.15, .3 * n)
        paint(grip & on, mix((255, 240, 206), (238, 178, 84) if n % 2 else (232, 96, 132), rad * 1.5))
    collar = (s > grip_end - 2.6) & (s < grip_end + 1) & (np.abs(side) < 4.3)
    paint(collar, mix((176, 88, 130), (226, 150, 182), .5 + side * .12), 2)

    # Sakura guard: gold rim, felt petals, a pearl.
    at = grip_end + 1.6
    on, rad, fold = _flower(s, side, at, 0, 11.2, math.pi / 5, .42)
    paint(on, mix((178, 116, 48), (250, 206, 116), .5 + side * .07), 2)
    on, rad, fold = _flower(s, side, at, 0, 9.5, math.pi / 5, .46)
    paint(on, mix((226, 96, 132), (255, 170, 186), .3 + rad * .5 + side * .05))
    paint(on & (fold > .86) & (rad > .25), (214, 88, 122))
    paint(np.hypot(s - at, side) < 2.4, (240, 184, 92))
    paint(np.hypot(s - at, side) < 1.6, (255, 252, 244))
    paint(np.hypot(s - at + .5, side + .5) < .7, (232, 214, 224))

    def down(a):
        return a.reshape(h, ss, w, ss, -1).mean((1, 3))

    def grow(m):
        g = m.copy()
        g[1:] |= m[:-1]
        g[:-1] |= m[1:]
        g[:, 1:] |= m[:, :-1]
        g[:, :-1] |= m[:, 1:]
        return g
    cover = down(alpha)[..., 0]
    color = down(rgb * alpha[:, None]) / np.maximum(cover, 1e-6)[..., None]
    solid = cover >= .5
    hilt = solid & (down((kind == 2).astype(float))[..., 0] >= .3)
    out = np.zeros((h, w, 4))
    glow, ring = np.zeros((h, w)), solid & ~hilt                  # a soft light round the blade
    for a in (150, 88, 44):
        wider = grow(ring)
        glow[wider & ~ring] = a
        ring = wider
    out[..., :3], out[..., 3] = (255, 206, 218), glow
    out[grow(solid & ~hilt) & ~solid] = COLORS["rim"] + (255,)
    out[grow(hilt) & ~solid] = COLORS["out"] + (255,)
    out[solid, :3], out[solid, 3] = np.clip(color[solid], 0, 255), 255
    return Image.fromarray(np.round(out).astype(np.uint8), "RGBA")
