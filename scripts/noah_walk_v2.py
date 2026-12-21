"""New 8-direction idle/walk source processing for Noah (walk-v2 sheets).

Rules enforced here (user requirement: 身形維持一致, 不能忽大忽小忽高忽低忽胖忽瘦):
- baked ground shadows are removed before measuring anything;
- every frame is scaled with ONE uniform factor (sx == sy) so its shadow-stripped
  character height (ear tips to lowest ground-contact foot) equals TARGET_H;
- every frame is anchored with the lowest foot on the same baseline and the torso
  centroid on the same centre x; no whole-body vertical bob is added.
"""
import numpy as np
from PIL import Image, ImageFilter, ImageOps

TARGET_H = 74
WALK_V2 = "walk-v2"


# ---------------------------------------------------------------- cleaning
def remove_shadow(img, kind):
    a = np.array(img.convert("RGBA")).copy()
    rgb = a[:, :, :3].astype(int)
    al = a[:, :, 3].astype(int)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    br = rgb.mean(axis=2)
    if kind == "idle":
        shadow = (sat <= 30) & (al >= 40) & (al < 128) & (br >= 90) & (br <= 190)
    else:
        core = (sat <= 16) & (al >= 128) & (br >= 150) & (br <= 235)
        rim = (sat <= 24) & (al >= 40) & (al < 200) & (br >= 150)
        shadow = core | rim
    a[shadow] = 0
    a[a[:, :, 3] < 90] = 0
    a[a[:, :, 3] >= 90, 3] = 255
    return Image.fromarray(a, "RGBA")


def _label(mask):
    h, w = mask.shape
    parent = [0]

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    labels = np.zeros((h, w), np.int32)
    prev = []
    for y in range(h):
        row = mask[y]
        runs = []
        x = 0
        while x < w:
            if row[x]:
                x2 = x
                while x2 < w and row[x2]:
                    x2 += 1
                parent.append(len(parent))
                lab = len(parent) - 1
                for px1, px2, plab in prev:
                    if px1 < x2 and x < px2:
                        ra, rb = find(lab), find(plab)
                        if ra != rb:
                            parent[rb] = ra
                runs.append((x, x2, lab))
                labels[y, x:x2] = lab
                x = x2
            else:
                x += 1
        prev = runs
    out = np.zeros_like(labels)
    sizes = {}
    ys, xs = np.nonzero(labels)
    for y, x in zip(ys, xs):
        r = find(int(labels[y, x]))
        out[y, x] = r
        sizes[r] = sizes.get(r, 0) + 1
    return out, sizes


def drop_small(arr, min_px):
    mask = arr[:, :, 3] > 0
    lab, sizes = _label(mask)
    keep_ids = [k for k, v in sizes.items() if v >= min_px]
    keep = np.isin(lab, keep_ids) if keep_ids else np.zeros_like(mask)
    arr[~keep] = 0
    return arr


def keep_largest(img):
    arr = np.array(img.convert("RGBA"))
    lab, sizes = _label(arr[:, :, 3] > 0)
    if sizes:
        k = max(sizes, key=sizes.get)
        arr[lab != k] = 0
    return Image.fromarray(arr, "RGBA")


def slice_frames(im, min_w=20):
    a = np.array(im)[:, :, 3] > 0
    col = a.any(axis=0)
    segs, inseg, s = [], False, 0
    for x, v in enumerate(col):
        if v and not inseg:
            inseg, s = True, x
        elif not v and inseg:
            inseg = False
            segs.append((s, x))
    if inseg:
        segs.append((s, len(col)))
    out = []
    for s, e in segs:
        if e - s < min_w:
            continue
        c = im.crop((s, 0, e, im.height))
        out.append(c.crop(c.getbbox()))
    return out


def load_clean_strip(path, kind, expected):
    im = remove_shadow(Image.open(path), kind)
    arr = np.array(im.convert("RGBA"))
    arr = drop_small(arr, 200)
    frames = slice_frames(Image.fromarray(arr, "RGBA"))
    assert len(frames) == expected, f"{path}: expected {expected} frames, got {len(frames)}"
    return frames


# ---------------------------------------------------------------- scaling / anchoring
def harden(im, cut=110):
    a = np.array(im.convert("RGBA"))
    a[a[:, :, 3] < cut] = 0
    a[a[:, :, 3] >= cut, 3] = 255
    return Image.fromarray(a, "RGBA")


def uniform_scale_to_height(im, target=TARGET_H):
    """Uniform (sx == sy) scale so the shadow-stripped character height == target."""
    im = im.crop(im.getbbox())
    src_h = im.height
    s = target / src_h
    nw = max(1, round(im.width * s))
    nh = max(1, round(im.height * s))
    assert nh == target
    out = harden(im.resize((nw, nh), Image.Resampling.LANCZOS))
    # keep the full target height: only trim horizontal transparent margins
    a = np.array(out)[:, :, 3] > 0
    cols = np.where(a.any(axis=0))[0]
    out = out.crop((cols.min(), 0, cols.max() + 1, out.height))
    return out, s


def torso_centroid_x(im):
    a = np.array(im)[:, :, 3] > 0
    h = im.height
    band = a[int(h * 0.42):int(h * 0.78)]
    ys, xs = np.where(band)
    if len(xs) == 0:
        ys, xs = np.where(a)
    return float(xs.mean())


def lowest_foot_row(im):
    a = np.array(im)[:, :, 3] > 0
    rows = np.where(a.any(axis=1))[0]
    return int(rows.max())


# ---------------------------------------------------------------- pixel animation
def move_part(arr, mask, dx, dy):
    if dx == 0 and dy == 0:
        return arr
    h, w = arr.shape[:2]
    src = arr.copy()
    ys, xs = np.where(mask)
    arr[ys, xs] = 0
    for y, x in zip(ys, xs):
        ny, nx = y + dy, x + dx
        if 0 <= ny < h and 0 <= nx < w:
            arr[ny, nx] = src[y, x]
    holes = mask & (arr[:, :, 3] == 0)
    for y, x in zip(*np.where(holes)):
        if dy < 0:
            below = (arr[y + 1:, x, 3] > 0).any() if y + 1 < h else False
            if not below:
                continue  # lifted foot: leave the gap under it
        filled = False
        for yy in range(y - 1, max(-1, y - 10), -1):
            if src[yy, x, 3] > 0 and not mask[yy, x]:
                arr[y, x] = src[yy, x]
                filled = True
                break
        if not filled:
            for dxx in (-1, 1, -2, 2, -3, 3):
                xx = x + dxx
                if 0 <= xx < w and src[y, xx, 3] > 0 and not mask[y, xx]:
                    arr[y, x] = src[y, xx]
                    filled = True
                    break
        if not filled and dy >= 0:
            arr[y, x] = src[y, x]
    return arr


def bottom_split(im, rows):
    a = np.array(im.convert("RGBA"))
    h, w = a.shape[:2]
    m = a[:, :, 3] > 0
    band = m[h - rows:]
    cols = band.any(axis=0)
    idx = np.where(cols)[0]
    gaps = [x for x in range(idx.min(), idx.max()) if not cols[x]]
    split = int(round(np.mean(gaps))) if gaps else int(round((idx.min() + idx.max()) / 2))
    A = np.zeros((h, w), bool)
    B = np.zeros((h, w), bool)
    A[h - rows:, :split] = m[h - rows:, :split]
    B[h - rows:, split:] = m[h - rows:, split:]
    return A, B


def region(im, y0r, y1r, x0r, x1r):
    a = np.array(im.convert("RGBA"))
    h, w = a.shape[:2]
    ya, yb = int(h * y0r), int(h * y1r)
    xa, xb = int(w * x0r), int(w * x1r)
    m = np.zeros((h, w), bool)
    m[ya:yb, xa:xb] = a[ya:yb, xa:xb, 3] > 0
    return m


def synth_front_walk(base_im):
    """Front (S) walk: alternate foot lifts, symmetric, head stays frontal."""
    base = np.array(base_im.convert("RGBA"))
    L, R = bottom_split(base_im, 5)
    l_dy = [0, -1, -2, -1, 0, 0, 0, 0]
    r_dy = [0, 0, 0, 0, 0, -1, -2, -1]
    out = []
    for i in range(8):
        arr = base.copy()
        move_part(arr, L, 0, l_dy[i])
        move_part(arr, R, 0, r_dy[i])
        out.append(Image.fromarray(arr, "RGBA"))
    return out


def synth_side_walk(base_im):
    """Side (W, facing left) walk: front/rear foot stride, passing foot lifts 1-2px, tail bob."""
    base = np.array(base_im.convert("RGBA"))
    F, B = bottom_split(base_im, 5)
    tail = region(base_im, 0.80, 0.90, 0.78, 1.0)
    f_dx = [-3, -2, 0, 2, 3, 2, 0, -2]
    r_dx = [3, 2, 0, -2, -3, -2, 0, 2]
    f_dy = [0, 0, 0, 0, 0, -1, -2, -1]
    r_dy = [0, -1, -2, -1, 0, 0, 0, 0]
    t_dy = [0, -1, 0, 1, 0, -1, 0, 1]
    out = []
    for i in range(8):
        arr = base.copy()
        move_part(arr, tail, 0, t_dy[i])
        move_part(arr, F, f_dx[i], f_dy[i])
        move_part(arr, B, r_dx[i], r_dy[i])
        out.append(Image.fromarray(arr, "RGBA"))
    return out


def _back_cycle(base_im, tail, lift=True):
    base = np.array(base_im.convert("RGBA"))
    L, R = bottom_split(base_im, 6)
    if lift:
        l_dy = [0, -1, -2, -1, 0, 0, 0, 0]
        r_dy = [0, 0, 0, 0, 0, -1, -2, -1]
    else:
        # back-diagonal: only one foot reaches the ground line, so stepping is shown
        # by horizontal foot shifts only; lifting it would shorten the body.
        l_dy = [0] * 8
        r_dy = [0] * 8
    l_dx = [0, -1, -1, 0, 0, 0, 0, 0]
    r_dx = [0, 0, 0, 0, 0, 1, 1, 0]
    t_dx = [0, 1, 1, 0, 0, -1, -1, 0]
    out = []
    for i in range(8):
        arr = base.copy()
        move_part(arr, tail, t_dx[i], 0)
        move_part(arr, L, l_dx[i], l_dy[i])
        move_part(arr, R, r_dx[i], r_dy[i])
        out.append(Image.fromarray(arr, "RGBA"))
    return out


def synth_back_walk(base_im):
    return _back_cycle(base_im, region(base_im, 0.80, 0.93, 0.36, 0.64))


def synth_backdiag_walk(base_im):
    """NW (back-left) walk; tail sits on the right/back side."""
    return _back_cycle(base_im, region(base_im, 0.78, 0.92, 0.55, 1.0), lift=False)


def pad_canvas(im, pad=6):
    c = Image.new("RGBA", (im.width + 2 * pad, im.height), (0, 0, 0, 0))
    c.alpha_composite(im, (pad, 0))
    return c


# ---------------------------------------------------------------- briefcase
def _dilate(mask, r):
    im = Image.fromarray((mask * 255).astype(np.uint8))
    return np.array(im.filter(ImageFilter.MaxFilter(2 * r + 1))) > 0


def extract_briefcase(bag, bare):
    b = bag.astype(int)
    r = bare.astype(int)
    bo = b[:, :, 3] > 128
    ro = r[:, :, 3] > 128
    rgb = b[:, :, :3]
    dark = bo & (rgb[:, :, 0] < 150) & (rgb[:, :, 1] < 85) & (rgb[:, :, 2] < 115)
    dark[:540] = False
    barrier = _dilate(dark, 2)
    passable = ~barrier
    border = np.zeros_like(passable)
    border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
    lab, _ = _label(passable)
    outside = np.isin(lab, list(set(np.unique(lab[border & passable]).tolist())))
    interior = passable & ~outside
    sat = rgb.max(2) - rgb.min(2)
    seed = bo & ~_dilate(ro, 3) & (sat > 40)
    seed[:540] = False
    ilab, _ = _label(interior)
    chosen = [int(k) for k in np.unique(ilab[seed]) if k != 0]
    reg = np.isin(ilab, chosen)
    reg = reg | (_dilate(reg, 3) & dark)
    reg = reg | (_dilate(reg, 2) & bo & ~ro)
    br = rgb.mean(2)
    reg = reg & ~((sat <= 30) & (br >= 80)) & bo
    out = np.zeros_like(bag, dtype=np.uint8)
    out[reg] = bag[reg]
    out[reg, 3] = 255
    return keep_largest(Image.fromarray(out, "RGBA"))


# ---------------------------------------------------------------- v6 cycles (S, N, W/E, NW/NE)
# Rebuilt after user feedback that only SW/SE met the standard: the previous
# synthesized directions only nudged the bottom foot rows by 1-2 px (reads as a
# frozen idle) and moved feet horizontally. These cycles articulate the feet with
# clear alternating steps and arm swing, using the clean idle sprites.
OUT = np.array([0x98, 0x51, 0x65, 255], np.uint8)


def _v6_pad(a, l=14, r=14):
    h, w = a.shape[:2]
    o = np.zeros((h, w + l + r, 4), np.uint8)
    o[:, l:l + w] = a
    return o


def _v6_shift(s, dx, dy):
    h, w = s.shape[:2]
    o = np.zeros_like(s)
    ys, xs = np.where(s[:, :, 3] > 0)
    ny, nx = ys + dy, xs + dx
    ok = (ny >= 0) & (ny < h) & (nx >= 0) & (nx < w)
    o[ny[ok], nx[ok]] = s[ys[ok], xs[ok]]
    return o


def is_outline(px):
    return (px[..., 0] < 170) & (px[..., 1] < 110)


def _v6_ring(m):
    r = np.zeros_like(m)
    r[1:] |= m[:-1]; r[:-1] |= m[1:]; r[:, 1:] |= m[:, :-1]; r[:, :-1] |= m[:, 1:]
    r[1:, 1:] |= m[:-1, :-1]; r[:-1, :-1] |= m[1:, 1:]
    r[1:, :-1] |= m[:-1, 1:]; r[:-1, 1:] |= m[1:, :-1]
    return r & ~m


def darken(s, f):
    o = s.copy()
    m = (o[:, :, 3] > 0) & ~is_outline(o)
    o[m, :3] = (o[m, :3].astype(float) * f).astype(np.uint8)
    return o


def label(mask):
    h, w = mask.shape
    lab = np.zeros((h, w), int); n = 0
    for y in range(h):
        for x in range(w):
            if mask[y, x] and lab[y, x] == 0:
                n += 1; st = [(y, x)]; lab[y, x] = n
                while st:
                    cy, cx = st.pop()
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            yy, xx = cy + dy, cx + dx
                            if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and lab[yy, xx] == 0:
                                lab[yy, xx] = n; st.append((yy, xx))
    return lab, n


def split_lr(src, y0, y1=None):
    """Split feet rows y0.. into left/right components; returns masks."""
    op = src[:, :, 3] > 0
    feet = np.zeros_like(op); feet[y0:y1] = op[y0:y1]
    lab, n = label(feet)
    comps = []
    for k in range(1, n + 1):
        ys, xs = np.where(lab == k)
        if len(xs) < 4: continue
        comps.append((xs.mean(), lab == k))
    comps.sort(key=lambda t: t[0])
    return comps, feet


# ------------------------------------------------------------------ S / N
# per frame: (left foot dx, lift, right foot dx, lift)
FB_SEQ = [(0, 0, 0, 0),
          (0, 0, -1, 3),
          (1, 0, -1, 4),
          (1, 0, 0, 1),
          (0, 0, 0, 0),
          (-1, 3, 0, 0),
          (-1, 4, 1, 0),
          (0, 1, 1, 0)]
# arm swing: vertical offset of left arm / right arm (arms swing opposite to same-side leg)
ARM_L = [0, 1, 1, 0, 0, -1, -1, 0]
ARM_R = [0, -1, -1, 0, 0, 1, 1, 0]


def arm_masks(src, y_top, y_bot, back):
    op = src[:, :, 3] > 0
    h, w = op.shape
    # body torso columns: use centre of torso band
    band = op[y_top:y_bot]
    cols = np.where(band.any(0))[0]
    cx = (cols.min() + cols.max()) / 2
    L = np.zeros_like(op); R = np.zeros_like(op)
    for y in range(y_top, y_bot):
        xs = np.where(op[y])[0]
        if len(xs) == 0: continue
        # left arm = leftmost run separated from torso by outline
        x = xs.min()
        run = []
        while x < w and op[y, x]:
            run.append(x); x += 1
        if run and run[-1] < cx - 5 and len(run) <= 7:
            L[y, run] = True
        x = xs.max()
        run = []
        while x >= 0 and op[y, x]:
            run.append(x); x -= 1
        if run and run[-1] > cx + 5 and len(run) <= 7:
            R[y, run] = True
    return L, R


def swing_part(arr, src, m, dx, dy, fill_dir):
    """Move a limb mask by (dx, dy); vacated pixels are filled from the body side
    (fill_dir = (fx, fy) step pointing from the limb into the body)."""
    if dx == 0 and dy == 0:
        return arr
    s = np.zeros_like(src); s[m] = src[m]
    arr[m] = 0
    fx, fy = fill_dir
    ys, xs = np.where(m)
    H, W = m.shape
    for y, x in zip(ys, xs):
        yy, xx = y, x
        while 0 <= yy < H and 0 <= xx < W and m[yy, xx]:
            yy += fy; xx += fx
        if 0 <= yy < H and 0 <= xx < W and src[yy, xx, 3] > 0:
            arr[y, x] = src[yy, xx]
    s2 = _v6_shift(s, dx, dy)
    m2 = s2[:, :, 3] > 0
    arr[m2] = s2[m2]
    # outline the moved limb where it overlaps body
    return arr


def swing_arms(arr, src, arms):
    """arms: list of (mask, dy, side) side=-1 left arm, +1 right arm."""
    op = src[:, :, 3] > 0
    for m, d, side in arms:
        if d == 0: continue
        s = np.zeros_like(src); s[m] = src[m]
        arr[m] = 0
        # fill vacated pixels from the torso-side neighbour (skip arm pixels)
        ys, xs = np.where(m)
        step = -side  # towards torso
        for y, x in zip(ys, xs):
            xx = x
            while 0 <= xx < src.shape[1] and m[y, xx]:
                xx += step
            if 0 <= xx < src.shape[1] and src[y, xx, 3] > 0:
                arr[y, x] = src[y, xx]
            else:
                # outer pixel: take colour from above
                yy = y - 1
                while yy >= 0 and m[yy, x]:
                    yy -= 1
                if yy >= 0 and src[yy, x, 3] > 0 and not m[yy, x]:
                    arr[y, x] = src[yy, x]
        s2 = _v6_shift(s, 0, d)
        m2 = s2[:, :, 3] > 0
        arr[m2] = s2[m2]
    return arr


def frontback_cycle(base, back=False):
    src = _v6_pad(base)
    comps, feet = split_lr(src, 69)
    assert len(comps) >= 2, len(comps)
    Lm = comps[0][1]; Rm = comps[-1][1]
    w0 = 14
    if not back:
        arms = (flood_arm(src, (53, w0 + 3), (w0, 46, w0 + 8, 64), set(range(w0 + 6, w0 + 9))),
                flood_arm(src, (53, w0 + 33), (w0 + 28, 46, w0 + 37, 64), set(range(w0 + 28, w0 + 31))))
    else:
        w1 = base.shape[1]
        arms = (flood_arm(src, (54, w0 + 2), (w0 - 1, 46, w0 + 7, 63), set(range(w0 + 6, w0 + 9))),
                flood_arm(src, (54, w0 + w1 - 3), (w0 + w1 - 8, 46, w0 + w1, 63), set(range(w0 + w1 - 9, w0 + w1 - 6))))
    other = feet & ~Lm & ~Rm
    out = []
    for i in range(8):
        ldx, ll, rdx, rl = FB_SEQ[i]
        arr = src.copy()
        pieces = []
        for m, dx, dy in ((Lm, ldx, -ll), (Rm, rdx, -rl)):
            s = np.zeros_like(src); s[m] = src[m]
            if dy < 0:
                s = darken(s, 0.92)
            pieces.append((_v6_shift(s, dx, dy), dy))
        arr[Lm | Rm] = 0
        pieces.sort(key=lambda t: t[1])  # planted first, lifted on top
        (f, _), (n, nd) = pieces
        fm = f[:, :, 3] > 0; nm = n[:, :, 3] > 0
        arr[fm] = f[fm]; arr[nm] = n[nm]
        if nd < 0:
            sep = _v6_ring(nm) & (fm | (arr[:, :, 3] > 0)) & ~nm
            arr[sep] = OUT
        # leg fill: when a foot lifts, fill the column above it with leg colour
        out.append(arr)
    return out


def flood_arm(src, seed, box, gap_cols):
    op = src[:, :, 3] > 0
    ol = is_outline(src) & op
    x0, y0, x1, y1 = box
    m = np.zeros_like(op)
    st = [seed]; m[seed] = True
    while st:
        cy, cx = st.pop()
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                yy, xx = cy + dy, cx + dx
                if not (x0 <= xx <= x1 and y0 <= yy <= y1): continue
                if m[yy, xx] or not op[yy, xx]: continue
                if ol[yy, xx] and xx in gap_cols: continue
                m[yy, xx] = True; st.append((yy, xx))
    # include the arm's own outer outline? already included except gap cols; add arm outline pixels adjacent
    r = _v6_ring(m) | m
    add = r & op & ~m
    # add outline pixels that border the arm but are not torso-side separators only if they are outer (touch transparent)
    transp = ~op
    outer = np.zeros_like(op)
    outer[1:] |= transp[:-1]; outer[:-1] |= transp[1:]; outer[:, 1:] |= transp[:, :-1]; outer[:, :-1] |= transp[:, 1:]
    m |= add & outer
    return m


# ------------------------------------------------------------------ side (W faces left)
def foot_stamp(src, y0, x0=None, x1=None):
    s = np.zeros_like(src)
    s[y0:] = src[y0:]
    if x0 is not None: s[:, :x0] = 0
    if x1 is not None: s[:, x1:] = 0
    return s


def compress_x(s, factor, anchor_x=None):
    ys, xs = np.where(s[:, :, 3] > 0)
    a, b = xs.min(), xs.max()
    w = b - a + 1; nw = max(2, int(round(w * factor)))
    o = np.zeros_like(s)
    off = (w - nw) // 2
    for k in range(nw):
        sx = a + int(round(k * (w - 1) / (nw - 1)))
        col = s[:, sx].copy()
        o[:, a + off + k] = col
    # restore outline on left/right edges per row
    m = o[:, :, 3] > 0
    for y in range(o.shape[0]):
        xs2 = np.where(m[y])[0]
        if len(xs2) >= 2:
            o[y, xs2.min()] = OUT; o[y, xs2.max()] = OUT
    return o


def leg_column(arr, src_leg, xt, xb, ytop, ybot, width, far):
    """Draw a leg from (xt,ytop) to (xb,ybot) using colours sampled from src_leg."""
    pass


# sequence for side: (near dx, near lift, far dx, far lift) ; dx negative = forward (left)
SIDE_SEQ = [(-5, 0, 5, 0),
            (-4, 0, 4, 2),
            (-2, 0, 2, 3),
            (1, 0, -1, 0),
            (5, 0, -5, 0),
            (4, 2, -4, 0),
            (2, 3, -2, 0),
            (-1, 0, 1, 0)]


def side_cycle(base):
    src = _v6_pad(base, 14, 14)
    FY = 68
    foot = foot_stamp(src, FY)
    foot = compress_x(foot, 0.62)
    hipx = None
    out = []
    for i, (ndx, nl, fdx, fl) in enumerate(SIDE_SEQ):
        arr = src.copy()
        arr[FY:] = 0
        # keep tail? tail is above FY
        far = darken(_shift_dummy := _v6_shift(foot, fdx + 1, -fl), 0.78)
        near = _v6_shift(foot, ndx, -nl)
        # legs: connect from body bottom (row FY-1) to each foot top
        for f, dx, lf, is_far in ((far, fdx + 1, fl, True), (near, ndx, nl, False)):
            fm = f[:, :, 3] > 0
            if lf > 0:
                xs = np.where(fm.any(0))[0]
                top = np.where(fm.any(1))[0].min()
                for y in range(FY - 1, top):
                    t = (y - (FY - 1)) / max(1, top - (FY - 1))
                    # leg leans
                    pass
        farm = far[:, :, 3] > 0; nearm = near[:, :, 3] > 0
        # draw leg connectors behind feet
        def legs(f, is_far):
            fm = f[:, :, 3] > 0
            if not fm.any(): return
            top = np.where(fm.any(1))[0].min()
            xs = np.where(fm[min(top + 1, fm.shape[0] - 1)])[0]
            if len(xs) == 0: xs = np.where(fm.any(0))[0]
            cx = int(round(xs.mean()))
            col = src[FY - 2, np.clip(cx, 0, src.shape[1] - 1)]
            body = src[FY - 3, np.clip(cx, 0, src.shape[1] - 1)]
            fill = body if body[3] > 0 and not is_outline(body) else col
            if is_far:
                fill = fill.copy(); fill[:3] = (fill[:3].astype(float) * 0.78).astype(np.uint8)
            for y in range(FY - 2, top + 1):
                for x in range(cx - 3, cx + 3):
                    if 0 <= x < arr.shape[1]:
                        if x == cx - 3 or x == cx + 2:
                            arr[y, x] = OUT
                        else:
                            arr[y, x] = fill
        legs(far, True)
        legs(near, False)
        arm = flood_arm(src, (56, 20), (15, 47, 25, 64), {22, 23, 24})
        adx = int(np.clip(round(-ndx * 0.5), -2, 2))
        swing_part(arr, src, arm, adx, 0, (1, 0))
        arr[farm] = far[farm]
        arr[nearm] = near[nearm]
        sep = _v6_ring(nearm) & farm & ~nearm
        arr[sep] = OUT
        out.append(arr)
    return out


# ------------------------------------------------------------------ back diagonal (NW)
# (near/screen-left foot dx, lift), (far/screen-right foot dx, lift)
NWD_SEQ = [(-2, 0, 1, 1),
           (-3, 0, 2, 2),
           (-2, 0, 1, 1),
           (0, 0, 0, 0),
           (2, 0, -2, 0),
           (3, 0, -3, 1),
           (2, 0, -2, 1),
           (0, 0, 0, 0)]


def nw_cycle(base):
    src = _v6_pad(base)
    op = src[:, :, 3] > 0
    feet = np.zeros_like(op); feet[68:] = op[68:]
    cols = np.where(feet.any(0))[0]
    gaps = [x for x in range(cols.min(), cols.max()) if not feet[:, x].any()]
    split = int(round(np.mean(gaps))) if gaps else src.shape[1] // 2
    Lm = feet.copy(); Lm[:, split:] = False
    Rm = feet.copy(); Rm[:, :split] = False
    near = np.zeros_like(src); near[Lm] = src[Lm]
    # far foot: reuse near-foot stamp, lifted 2px (farther away) and darkened
    far = darken(_v6_shift(near, 0, -2), 0.82)
    # align far stamp centre x with original far foot centre
    fx = np.where(Rm.any(0))[0]; nx = np.where(Lm.any(0))[0]
    far = _v6_shift(far, int(round(fx.mean() - nx.mean())), 0)
    body_keep = src.copy(); body_keep[Lm | Rm] = 0
    out = []
    for i, (ndx, nl, fdx, fl) in enumerate(NWD_SEQ):
        arr = body_keep.copy()
        f = _v6_shift(far, fdx, -fl)
        n = _v6_shift(near, ndx, -nl)
        fm = f[:, :, 3] > 0; nm = n[:, :, 3] > 0
        arr[fm] = f[fm]
        # outline the far foot where it meets the body
        arr[_v6_ring(fm) & (arr[:, :, 3] > 0) & ~fm & ~nm] = OUT
        arr[nm] = n[nm]
        arr[_v6_ring(nm) & fm & ~nm] = OUT
        out.append(arr)
    return out


def _v6_imgs(arrs):
    return [Image.fromarray(np.ascontiguousarray(a, dtype=np.uint8), "RGBA") for a in arrs]


def v6_front_walk(idle_im):
    return _v6_imgs(frontback_cycle(np.array(idle_im.convert("RGBA")), back=False))


def v6_back_walk(idle_im):
    return _v6_imgs(frontback_cycle(np.array(idle_im.convert("RGBA")), back=True))


def v6_side_walk(idle_im):
    return _v6_imgs(side_cycle(np.array(idle_im.convert("RGBA"))))


def v6_backdiag_walk(idle_im):
    return _v6_imgs(nw_cycle(np.array(idle_im.convert("RGBA"))))


# ---------------------------------------------------------------- v7 cycles (S, N, W/E, NW/NE)
"""v7 walk cycles for S, N, W/E, NW/NE from the clean idle sprites."""

_v7_OUT = np.array([0x98, 0x51, 0x65, 255], np.uint8)


def _v7_pad(a, p=16):
    h, w = a.shape[:2]
    o = np.zeros((h + 8, w + 2 * p, 4), np.uint8)
    o[:h, p:p + w] = a
    return o, p


def _v7_shift(s, dx, dy):
    h, w = s.shape[:2]
    o = np.zeros_like(s)
    ys, xs = np.where(s[:, :, 3] > 0)
    ny, nx = ys + dy, xs + dx
    ok = (ny >= 0) & (ny < h) & (nx >= 0) & (nx < w)
    o[ny[ok], nx[ok]] = s[ys[ok], xs[ok]]
    return o


def _v7_is_out(px):
    return (px[..., 0] < 170) & (px[..., 1] < 110)


def _v7_ring4(m):
    r = np.zeros_like(m)
    r[1:] |= m[:-1]; r[:-1] |= m[1:]; r[:, 1:] |= m[:, :-1]; r[:, :-1] |= m[:, 1:]
    return r & ~m


def _v7_darken(s, f):
    o = s.copy()
    m = (o[:, :, 3] > 0) & ~_v7_is_out(o)
    o[m, :3] = (o[m, :3].astype(float) * f).astype(np.uint8)
    return o


def stamp_mask(s):
    return s[:, :, 3] > 0


def _v7_put(arr, s, over=True):
    m = s[:, :, 3] > 0
    if over:
        arr[m] = s[m]
    else:
        mm = m & (arr[:, :, 3] == 0)
        arr[mm] = s[mm]


def outline_against(arr, m, others):
    """draw outline on pixels of `others` adjacent to mask m (separation line)."""
    sel = _v7_ring4(m) & others & ~m
    arr[sel] = _v7_OUT


def _v7_trim(a):
    m = a[:, :, 3] > 0
    ys = np.where(m.any(1))[0]; xs = np.where(m.any(0))[0]
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


# ------------------------------------------------------------- arm swing
def arm_by_runs(src, y0, y1, side, max_len=7, margin=5):
    op = src[:, :, 3] > 0
    h, w = op.shape
    band = op[y0:y1]
    cols = np.where(band.any(0))[0]
    cx = (cols.min() + cols.max()) / 2
    m = np.zeros_like(op)
    for y in range(y0, y1):
        xs = np.where(op[y])[0]
        if len(xs) == 0:
            continue
        if side < 0:
            x = xs.min(); run = []
            while x < w and op[y, x]:
                run.append(x); x += 1
            if run[-1] < cx - margin and len(run) <= max_len:
                m[y, run] = True
        else:
            x = xs.max(); run = []
            while x >= 0 and op[y, x]:
                run.append(x); x -= 1
            if run[-1] > cx + margin and len(run) <= max_len:
                m[y, run] = True
    return m


def move_arm(arr, src, m, dx, dy):
    """move arm mask; vacated pixels get torso colour from the inner side."""
    if dx == 0 and dy == 0:
        return
    s = np.zeros_like(src); s[m] = src[m]
    arr[m] = 0
    op = src[:, :, 3] > 0
    ys, xs = np.where(m)
    cxm = xs.mean()
    body_cx = np.where(op.any(0))[0].mean()
    inward = 1 if cxm < body_cx else -1
    for y, x in zip(ys, xs):
        xx = x + inward
        while 0 <= xx < m.shape[1] and m[y, xx]:
            xx += inward
        if 0 <= xx < m.shape[1] and op[y, xx]:
            arr[y, x] = src[y, xx]
    s2 = _v7_shift(s, dx, dy)
    _v7_put(arr, s2)


# ------------------------------------------------------------- front / back
# (L dx, L lift, R dx, R lift)
FB = [(0, 0, 0, 0),
      (-1, 0, 1, 2),
      (-1, 0, 2, 4),
      (0, 0, 1, 1),
      (0, 0, 0, 0),
      (1, 2, -1, 0),
      (2, 4, -1, 0),
      (1, 1, 0, 0)]


def frontback(base, back=False):
    src, P = _v7_pad(np.array(base.convert('RGBA')))
    op = src[:, :, 3] > 0
    h, w = op.shape
    FY = 69
    feet = np.zeros_like(op); feet[FY:] = op[FY:]
    cols = np.where(feet.any(0))[0]
    gaps = [x for x in range(cols.min(), cols.max()) if not feet[:, x].any()]
    split = int(round(np.mean(gaps)))
    Lm = feet.copy(); Lm[:, split:] = False
    Rm = feet.copy(); Rm[:, :split] = False
    L = np.zeros_like(src); L[Lm] = src[Lm]
    R = np.zeros_like(src); R[Rm] = src[Rm]
    # leg colours just above the feet
    body = src.copy(); body[Lm | Rm] = 0
    if back:
        arms = [arm_by_runs(src, 54, 66, -1, 8, 8), arm_by_runs(src, 54, 66, +1, 8, 8)]
    else:
        arms = [arm_by_runs(src, 50, 64, -1, 7, 6), arm_by_runs(src, 50, 64, +1, 7, 6)]
    out = []
    for i, (ldx, ll, rdx, rl) in enumerate(FB):
        arr = body.copy()
        # arm swing: arm on the side of the lifted foot swings forward (down on screen for front)
        la = [0, 1, 1, 0, 0, -1, -1, 0][i]
        ra = -la
        if back:
            la, ra = -la, -ra
        move_arm(arr, src, arms[0], 0, la)
        move_arm(arr, src, arms[1], 0, ra)
        pieces = []
        for f, m, dx, lf in ((L, Lm, ldx, ll), (R, Rm, rdx, rl)):
            s = _v7_shift(f, dx, -lf)
            if lf > 0:
                s = lift_sole(s, back)
            pieces.append((s, lf, m, dx))
        pieces.sort(key=lambda t: t[1])
        for s, lf, m, dx in pieces:
            sm = s[:, :, 3] > 0
            if lf > 0:
                # leg visible above the lifted foot: copy leg pixels from just above foot top
                fill_leg(arr, src, m, dx, lf, FY)
            _v7_put(arr, s)
            if lf > 0:
                outline_against(arr, sm, arr[:, :, 3] > 0)
        out.append(_v7_trim(arr))
    return out


def lift_sole(s, back):
    """lifted foot: slightly darker, and bottom row becomes a sole shade."""
    o = _v7_darken(s, 0.9)
    m = o[:, :, 3] > 0
    ys = np.where(m.any(1))[0]
    bot = ys.max()
    for x in np.where(m[bot])[0]:
        if not _v7_is_out(o[bot, x]):
            o[bot, x, :3] = (o[bot, x, :3].astype(float) * 0.8).astype(np.uint8)
    return o


def fill_leg(arr, src, m, dx, lf, FY):
    """when a foot is lifted, the leg above it stays: copy rows FY-lf..FY-1 of the
    foot's top rows upward so no hole appears between body and lifted foot."""
    top = np.where(m.any(1))[0].min()
    xs = np.where(m[top])[0]
    for k in range(lf):
        y_src = top + k
        y_dst = top - lf + k
        for x in xs:
            if src[y_src, x, 3] > 0:
                px = src[y_src, x]
                if _v7_is_out(px) and x not in (xs.min(), xs.max()):
                    px = src[y_src, xs[len(xs) // 2]]
                arr[y_dst, x + dx] = px
        # outlines at sides
        arr[y_dst, xs.min() + dx] = _v7_OUT
        arr[y_dst, xs.max() + dx] = _v7_OUT



def split_feet(src, FY):
    op = src[:, :, 3] > 0
    feet = np.zeros_like(op); feet[FY:] = op[FY:]
    cols = np.where(feet.any(0))[0]
    gaps = [x for x in range(cols.min(), cols.max()) if not feet[:, x].any()]
    split = int(round(np.mean(gaps)))
    Lm = feet.copy(); Lm[:, split:] = False
    Rm = feet.copy(); Rm[:, :split] = False
    return Lm, Rm, split

# (which foot lifted: 'L'/'R'/None, lift, lifted dx, planted dx)
SEQ = [(None, 0, 0, 0),
       ('R', 2, 1, -1),
       ('R', 3, 1, -1),
       ('R', 1, 0, 0),
       (None, 0, 0, 0),
       ('L', 2, -1, 1),
       ('L', 3, -1, 1),
       ('L', 1, 0, 0)]

def front_cycle(base, back=False, seq=SEQ):
    src, P = _v7_pad(np.array(base.convert('RGBA')))
    FY = 69
    Lm, Rm, split = split_feet(src, FY)
    masks = {'L': Lm, 'R': Rm}
    stamps = {}
    for k, m in masks.items():
        s = np.zeros_like(src); s[m] = src[m]; stamps[k] = s
    out = []
    for i, (lifted, lf, ldx, pdx) in enumerate(seq):
        arr = src.copy()
        if lifted is None:
            out.append(_v7_trim(arr)); continue
        planted = 'R' if lifted == 'L' else 'L'
        lm = masks[lifted]
        top = np.where(lm.any(1))[0].min()
        xs = np.where(lm.any(0))[0]
        x0, x1 = xs.min(), xs.max()
        # remove lifted foot
        arr[lm] = 0
        # shorten the leg above: remove rows top-lf..top-1 within foot span, then
        # the body bottom edge moves down: copy row top-lf-1 outline? Simpler: fill the
        # removed leg rows by shifting the rows above down by lf within the span.
        # Instead: draw leg continuing from body to lifted foot top.
        for y in range(top - lf, top):
            arr[y, x0:x1 + 1] = 0
        # leg: rows top-lf .. top-1 : take source rows top-2*lf .. top-lf-1 ? Use source leg rows just above foot
        for k in range(lf):
            ysrc = top - lf + k  # original leg row
            ydst = top + k       # moved down by lf
            # but ydst may overlap lifted foot; leg should end at lifted foot top = top-lf
        # draw leg from body to lifted foot: rows (top - lf) .. (top - 1) using source rows (top - lf .. top - 1) shifted? 
        # Simpler: the leg is visible between body bottom and lifted foot. Body bottom is around top-1 (foot attaches at top).
        # After removing rows top-lf..top-1, body ends at top-lf-1. Fill rows top-lf .. top-1 with leg pixels from source rows top-lf..top-1,
        # shifted by ldx, and outline sides.
        for y in range(top - lf, top):
            for x in range(x0, x1 + 1):
                px = src[y, x]
                if px[3] == 0:
                    continue
                xx = x + ldx
                if x == x0 or x == x1:
                    arr[y, xx] = _v7_OUT
                else:
                    arr[y, xx] = px
        # bottom edge of body above removed area: ensure outline under body where leg doesn't continue
        s = _v7_shift(stamps[lifted], ldx, -lf)
        s = _v7_darken(s, 0.9)
        # sole: bottom row darker
        sm = s[:, :, 3] > 0
        b = np.where(sm.any(1))[0].max()
        for x in np.where(sm[b])[0]:
            if not _v7_is_out(s[b, x]):
                s[b, x, :3] = (s[b, x, :3].astype(float) * 0.78).astype(np.uint8)
        _v7_put(arr, s)
        # planted foot _v7_shift
        if pdx:
            pm = masks[planted]
            arr[pm] = 0
            _v7_put(arr, _v7_shift(stamps[planted], pdx, 0))
        out.append(_v7_trim(arr))
    return out



SEQ = [(-4, 0, 4, 0),
       (-3, 0, 3, 1),
       (-1, 0, 0, 2),
       (2, 0, -2, 0),
       (4, 0, -4, 0),
       (3, 1, -3, 0),
       (0, 2, -1, 0),
       (-2, 0, 2, 0)]

def side_cycle(base, seq=SEQ, far_dark=0.8):
    src, P = _v7_pad(np.array(base.convert('RGBA')), 18)
    op = src[:, :, 3] > 0
    bot = np.where(op.any(1))[0].max()
    # original leg columns
    legcols = np.where(op[bot - 2])[0]
    lx0, lx1 = legcols.min(), legcols.max()
    hipcols = np.where(op[bot - 6])[0]
    hipx = (hipcols.min() + hipcols.max()) / 2
    fill = src[bot - 2, int(round((lx0 + lx1) / 2))].copy()
    shade = src[bot - 2, lx1 - 1].copy()
    out = []
    for (ndx, nl, fdx, fl) in seq:
        arr = src.copy()
        # legs: from row bot-5 down to the top of each foot
        arr[bot - 4:, lx0:lx1 + 1] = 0
        feet = []
        for dx, lf, far in ((fdx, fl, True), (ndx, nl, False)):
            f0, f1 = lx0 + dx, lx1 + dx
            top = bot - 3 - lf
            feet.append((f0, f1, top, lf, far, dx))
        for f0, f1, top, lf, far, dx in feet:
            # leg from bot-5 to top
            cx_top = hipx + (1.5 if far else -1.5)
            cx_bot = (f0 + f1) / 2
            for y in range(bot - 5, top + 1):
                t = (y - (bot - 5)) / max(1, top - (bot - 5))
                cx = cx_top + (cx_bot - cx_top) * t
                half = (lx1 - lx0) / 2 - (0.5 if far else 0)
                x0 = int(round(cx - half)); x1 = int(round(cx + half))
                for x in range(x0, x1 + 1):
                    if x == x0 or x == x1:
                        px = _v7_OUT
                    elif x >= x1 - 1:
                        px = shade
                    else:
                        px = fill
                    if far:
                        px = px.copy()
                        if not (px[0] < 170 and px[1] < 110):
                            px[:3] = (px[:3].astype(float) * far_dark).astype(np.uint8)
                        if arr[y, x, 3] > 0 and not far:
                            pass
                    arr[y, x] = px
            # foot: copy original rows bot-3..bot shifted
            for y in range(bot - 3, bot + 1):
                for x in range(lx0, lx1 + 1):
                    if src[y, x, 3] == 0:
                        continue
                    px = src[y, x].copy()
                    if far and not _v7_is_out(px):
                        px[:3] = (px[:3].astype(float) * far_dark).astype(np.uint8)
                    if lf > 0 and y == bot and not _v7_is_out(px):
                        px[:3] = (px[:3].astype(float) * 0.8).astype(np.uint8)
                    yy = y - lf; xx = x + dx
                    arr[yy, xx] = px
        out.append(_v7_trim(arr))
    return out



# (near dx, near lift, far dx, far lift)
SEQ = [(-2, 0, 2, 0),
       (-3, 0, 2, 1),
       (-1, 0, 0, 2),
       (1, 0, -1, 0),
       (2, 0, -2, 0),
       (2, 1, -3, 0),
       (0, 2, -1, 0),
       (-1, 0, 1, 0)]

def nw_cycle(base, seq=SEQ):
    src, P = _v7_pad(np.array(base.convert('RGBA')))
    op = src[:, :, 3] > 0
    bot = np.where(op.any(1))[0].max()
    # gap between feet in rows bot-4..bot
    band = np.zeros_like(op); band[bot - 2:bot] = op[bot - 2:bot]
    cols = np.where(band.any(0))[0]
    gaps = [x for x in range(cols.min(), cols.max()) if not band[:, x].any()]
    split = int(round(np.mean(gaps)))
    allc = np.where(op[bot - 4:bot + 1].any(0))[0]
    near_cols = allc[allc < split]; far_cols = allc[allc > split]
    nx0, nx1 = near_cols.min(), near_cols.max()
    fx0, fx1 = far_cols.min(), far_cols.max()
    # leg span above feet
    out = []
    for ndx, nl, fdx, fl in seq:
        arr = src.copy()
        legs = [('near', nx0, nx1, ndx, nl), ('far', fx0, fx1, fdx, fl)]
        # erase legs+feet below bot-6 within each span
        for name, x0, x1, dx, lf in legs:
            arr[bot - 5:, x0:x1 + 1] = 0
        # the far foot's idle bottom sits above the near foot's; when the near foot
        # lifts, drop the planted far foot to the ground baseline
        far_bottom = max(y for y in range(src.shape[0]) if any(src[y, x, 3] > 0 for x in range(fx0, fx1 + 1)))
        order = sorted(legs, key=lambda t: 0 if t[0] == 'far' else 1)
        for name, x0, x1, dx, lf in order:
            far = name == 'far'
            top = bot - 3 - lf   # foot occupies top..bot-lf (4 rows)
            # leg rows bot-5 .. top
            cx = (x0 + x1) / 2
            for y in range(bot - 5, top + 1):
                for x in range(x0, x1 + 1):
                    px = src[min(y, bot - 4), x] if src[min(y, bot - 4), x, 3] > 0 else src[bot - 4, int(cx)]
                    xx = x + int(round(dx * (y - (bot - 5)) / max(1, top - (bot - 5))))
                    if x == x0 or x == x1:
                        px = _v7_OUT
                    arr[y, xx] = px
            drop = (bot - far_bottom) if (far and nl > 0 and fl == 0) else 0
            y_end = far_bottom if far else bot
            for y in range(bot - 3, y_end + 1):
                for x in range(x0, x1 + 1):
                    if src[y, x, 3] == 0:
                        continue
                    px = src[y, x].copy()
                    if lf > 0 and y == y_end and not _v7_is_out(px):
                        px[:3] = (px[:3].astype(float) * 0.8).astype(np.uint8)
                    yy = y - lf + drop
                    if drop and y == y_end:
                        # stretch: repeat bottom rows downward
                        for k in range(drop + 1):
                            arr[y - lf + k, x + dx] = px if k < drop else src[y_end, x]
                        continue
                    arr[yy, x + dx] = px
            if drop:
                # outline bottom of dropped far foot
                for x in range(x0, x1 + 1):
                    if src[y_end, x, 3] > 0:
                        arr[y_end + drop, x + dx] = _v7_OUT
            if not far:
                # outline near foot/leg where it overlaps far
                pass
        out.append(_v7_trim(arr))
    return out


def _v7_imgs(arrs):
    return [Image.fromarray(np.ascontiguousarray(a, dtype=np.uint8), "RGBA") for a in arrs]


def v7_front_walk(idle_im):
    return _v7_imgs(front_cycle(idle_im, back=False))


def v7_back_walk(idle_im):
    return _v7_imgs(front_cycle(idle_im, back=True))


def v7_side_walk(idle_im):
    return _v7_imgs(side_cycle(idle_im))


def v7_backdiag_walk(idle_im):
    return _v7_imgs(nw_cycle(idle_im))


WALK_V3 = "walk-v3"


def v8_back_walk(idle_n):
    """Back (N) walk derived from walk-v3 N idle with crisp alternating legs
    and anti-phase arm swing matching NW/NE (zero scanline gaps, locked 74px height)."""
    im = pad_canvas(idle_n, pad=8)
    base = np.array(im.convert("RGBA"))
    h, w = base.shape[:2]
    m = base[:, :, 3] > 0
    cx = int(round(torso_centroid_x(im)))

    L_leg = np.zeros((h, w), bool)
    R_leg = np.zeros((h, w), bool)
    L_leg[h - 10:, :cx] = m[h - 10:, :cx]
    R_leg[h - 10:, cx:] = m[h - 10:, cx:]

    tail = np.zeros((h, w), bool)
    tail[h - 16:h - 6, cx - 5:cx + 6] = m[h - 16:h - 6, cx - 5:cx + 6]

    # Outer arm blocks below collar (y=49..62, outer 5px on each side)
    L_arm = np.zeros((h, w), bool)
    R_arm = np.zeros((h, w), bool)
    for y in range(49, 63):
        xs = np.where(m[y])[0]
        if len(xs) >= 12:
            L_arm[y, xs.min():xs.min() + 5] = True
            R_arm[y, xs.max() - 4:xs.max() + 1] = True

    def shift_arm(arr, mask, dx, dy):
        if dx == 0 and dy == 0:
            return
        src_a = arr.copy()
        ys, xs = np.where(mask)
        if len(ys) == 0:
            return
        arr[ys, xs] = 0
        # Backfill cleared pixels from inward torso neighbor
        for y, x in zip(ys, xs):
            for step in (1, 2, 3, 4):
                xx = x + step if x < cx else x - step
                if 0 <= xx < w and src_a[y, xx, 3] > 0 and not mask[y, xx]:
                    arr[y, x] = src_a[y, xx]
                    break
        # Paste rigid shifted arm (no scanline gaps!)
        for y, x in zip(ys, xs):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w:
                arr[ny, nx] = src_a[y, x]
        # Connect shoulder seam cleanly if arm moved outward/downward
        y_top = int(ys.min())
        for x in xs[ys == y_top]:
            for ky in range(min(0, dy), max(0, dy) + 1):
                for kx in range(min(0, dx), max(0, dx) + 1):
                    ny, nx = y_top + ky, x + kx
                    if 0 <= ny < h and 0 <= nx < w and arr[ny, nx, 3] == 0:
                        arr[ny, nx] = src_a[y_top, x]

    l_leg_dy = [0, -1, -3, -1, 0,  0,  0,  0]
    r_leg_dy = [0,  0,  0,  0, 0, -1, -3, -1]
    l_leg_dx = [0, -1, -1,  0, 0,  0,  0,  0]
    r_leg_dx = [0,  0,  0,  0, 0,  1,  1,  0]
    # Anti-phase arms: left leg steps (1,2,3) -> right arm swings out/down, left arm tucks in/up
    l_adx = [0,  1,  1,  0, 0, -1, -2, -1]
    l_ady = [0, -1, -2, -1, 0,  1,  2,  1]
    r_adx = [0,  1,  2,  1, 0, -1, -1,  0]
    r_ady = [0,  1,  2,  1, 0, -1, -2, -1]
    t_dx  = [0,  1,  1,  0, 0, -1, -1,  0]

    out = []
    for i in range(8):
        arr = base.copy()
        move_part(arr, tail, t_dx[i], 0)
        move_part(arr, L_leg, l_leg_dx[i], l_leg_dy[i])
        move_part(arr, R_leg, r_leg_dx[i], r_leg_dy[i])
        shift_arm(arr, L_arm, l_adx[i], l_ady[i])
        shift_arm(arr, R_arm, r_adx[i], r_ady[i])
        out.append(Image.fromarray(arr, "RGBA"))
    return out


# ---------------------------------------------------------------- front (S) walk arm swing
_FS_PAD = 4
_FS_SW = {
    "L": dict(dy=[0, -2, -3, -2, 0, 2, 3, 2], dx=[0, -1, -2, -1, 0, 1, 2, 1]),
    "R": dict(dy=[0, 2, 3, 2, 0, -2, -3, -2], dx=[0, 1, 2, 1, 0, -1, -2, -1]),
}

def _fs_dark(p):
    return p[3] > 0 and p[0] < 175 and p[1] < 115

def _fs_luma_dark(px):
    return px[3] > 0 and (int(px[0]) + int(px[1]) + int(px[2])) < 470

def _fs_arm_mask(a, side, ox, y0=47, y1=58, gap=11):
    h, w = a.shape[:2]
    op = a[:, :, 3] > 0
    m = np.zeros((h, w), bool)
    for y in range(y0, min(y1 + 1, h)):
        xs = np.where(op[y])[0]
        if len(xs) == 0:
            continue
        if side == "L":
            x = int(xs.min()); limit = ox - gap; xx = x
            while xx + 1 <= limit and op[y, xx + 1]:
                if xx > x + 1 and _fs_luma_dark(a[y, xx + 1]) and not _fs_luma_dark(a[y, xx]):
                    break
                xx += 1
            end = xx
            if end + 1 < w and op[y, end + 1] and _fs_luma_dark(a[y, end + 1]) and end + 1 <= limit + 1:
                end += 1
            m[y, x:end + 1] = op[y, x:end + 1]
        else:
            x = int(xs.max()); limit = ox + gap; xx = x
            while xx - 1 >= limit and op[y, xx - 1]:
                if xx < x - 1 and _fs_luma_dark(a[y, xx - 1]) and not _fs_luma_dark(a[y, xx]):
                    break
                xx -= 1
            end = xx
            if end - 1 >= 0 and op[y, end - 1] and _fs_luma_dark(a[y, end - 1]) and end - 1 >= limit - 1:
                end -= 1
            m[y, end:x + 1] = op[y, end:x + 1]
    # include outer outline pixels
    for y in np.where(m.any(axis=1))[0]:
        row = np.where(m[y])[0]
        if side == "L":
            x = row.min() - 1
            while x >= 0 and a[y, x, 3] > 0 and _fs_dark(a[y, x]):
                m[y, x] = True; x -= 1
        else:
            x = row.max() + 1
            while x < w and a[y, x, 3] > 0 and _fs_dark(a[y, x]):
                m[y, x] = True; x += 1
    return m

def _fs_components(mask):
    h, w = mask.shape
    seen = np.zeros((h, w), bool)
    comps = []
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not seen[y, x]:
                stack = [(y, x)]; seen[y, x] = True; pts = []
                while stack:
                    cy, cx = stack.pop(); pts.append((cy, cx))
                    for ny in range(cy - 1, cy + 2):
                        for nx in range(cx - 1, cx + 2):
                            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                                seen[ny, nx] = True; stack.append((ny, nx))
                comps.append(pts)
    return comps

def _fs_swing_one(a, side, ox, dx, dy):
    if dx == 0 and dy == 0:
        return a
    h, w = a.shape[:2]
    m = _fs_arm_mask(a, side, ox)
    if not m.any():
        return a
    src = a.copy()
    sprite = np.zeros_like(src); sprite[m] = src[m]
    op = src[:, :, 3] > 0
    ys, xs = np.where(m)
    ytop, ybot = ys.min(), ys.max()
    def edge(y):
        r = np.where(op[y])[0]
        if len(r) == 0: return None
        return int(r.min()) if side == "L" else int(r.max())
    ya = ytop - 1
    while ya > 0 and edge(ya) is None: ya -= 1
    yb = ybot + 1
    while yb < h - 1 and edge(yb) is None: yb += 1
    ea, eb = edge(ya), edge(yb)
    step = 1 if side == "L" else -1
    dark = op & (src[:, :, 0] < 175) & (src[:, :, 1] < 115)
    px = src[dark]; vals, counts = np.unique(px.reshape(-1, 4), axis=0, return_counts=True)
    outl = vals[counts.argmax()]
    a[ys, xs] = 0
    for y in np.unique(ys):
        t = (y - ya) / max(1, (yb - ya))
        e = int(round(ea + (eb - ea) * t))
        fill = None
        for k in range(0, 6):
            c = e + step * (2 + k)
            if 0 <= c < w and src[y, c, 3] > 0 and not m[y, c] and not _fs_dark(src[y, c]):
                fill = src[y, c].copy(); break
        if fill is None:
            fill = src[y, min(max(e + step * 2, 0), w - 1)].copy()
        for x in np.where(m[y])[0]:
            inside = (x >= e) if side == "L" else (x <= e)
            if inside:
                a[y, x] = outl if x == e else fill
    moved = np.zeros_like(src)
    for y, x in zip(ys, xs):
        ny, nx = y + dy, x + dx
        if 0 <= ny < h and 0 <= nx < w:
            moved[ny, nx] = sprite[y, x]
    top_xs = np.where(m[ytop])[0]
    if dy < 0:
        for k in range(dy + 1, 1):
            for x in top_xs:
                ny, nx = ytop + k, x + dx
                if 0 <= ny < h and 0 <= nx < w and moved[ny, nx, 3] == 0:
                    moved[ny, nx] = sprite[ytop, x]
    elif dy > 0:
        for k in range(0, dy):
            for x in top_xs:
                ny, nx = ytop + k, x + dx
                if 0 <= ny < h and 0 <= nx < w and moved[ny, nx, 3] == 0:
                    moved[ny, nx] = sprite[ytop, x]
    mm = moved[:, :, 3] > 0
    a[mm] = moved[mm]
    comps = _fs_components(a[:, :, 3] > 0)
    if len(comps) > 1:
        big = max(comps, key=len)
        for c in comps:
            if c is big: continue
            for y, x in c: a[y, x] = 0
    return a

def front_walk_arm_swing(im, phase):
    """Front (S) walk: clear alternating left/right arm swing in anti-phase with the
    stepping legs. Each arm is lifted off, the torso side restored, then the same
    arm pixels are re-posed rigidly from the shoulder (no duplicate arms)."""
    c = Image.new("RGBA", (im.width + 2 * _FS_PAD, im.height), (0, 0, 0, 0))
    c.alpha_composite(im, (_FS_PAD, 0))
    a = np.array(c).copy()
    ox = int(round(torso_centroid_x(c)))
    for s in "LR":
        a = _fs_swing_one(a, s, ox, _FS_SW[s]["dx"][phase], _FS_SW[s]["dy"][phase])
    return Image.fromarray(a, "RGBA")


_FS_ROT = [0, -11, -17, -11, 0, 11, 17, 11]

def _fs_rot_one(a, side, ox, ang):
    if ang == 0:
        return a
    h, w = a.shape[:2]
    m = _fs_arm_mask(a, side, ox)
    if not m.any():
        return a
    src = a.copy()
    sp = np.zeros_like(src); sp[m] = src[m]
    ys, xs = np.where(m)
    ytop, ybot = ys.min(), ys.max()
    op = src[:, :, 3] > 0

    def edge(y):
        r = np.where(op[y])[0]
        if len(r) == 0:
            return None
        return int(r.min()) if side == "L" else int(r.max())

    ya = ytop - 1
    while ya > 0 and edge(ya) is None:
        ya -= 1
    yb = ybot + 1
    while yb < h - 1 and edge(yb) is None:
        yb += 1
    ea, eb = edge(ya), edge(yb)
    step = 1 if side == "L" else -1
    dark = op & (src[:, :, 0] < 175) & (src[:, :, 1] < 115)
    px = src[dark]
    vals, counts = np.unique(px.reshape(-1, 4), axis=0, return_counts=True)
    outl = vals[counts.argmax()]
    a[ys, xs] = 0
    for y in np.unique(ys):
        t = (y - ya) / max(1, (yb - ya))
        e = int(round(ea + (eb - ea) * t))
        fill = None
        for k in range(0, 6):
            c = e + step * (2 + k)
            if 0 <= c < w and src[y, c, 3] > 0 and not m[y, c] and not _fs_dark(src[y, c]):
                fill = src[y, c].copy(); break
        if fill is None:
            fill = src[y, min(max(e + step * 2, 0), w - 1)].copy()
        for x in np.where(m[y])[0]:
            inside = (x >= e) if side == "L" else (x <= e)
            if inside:
                a[y, x] = outl if x == e else fill
    top_xs = xs[ys <= ytop + 1]
    piv = (int(top_xs.max()) if side == "L" else int(top_xs.min()), int(ytop))
    sgn = 1 if side == "L" else -1
    rot = Image.fromarray(sp).rotate(sgn * ang, resample=Image.Resampling.NEAREST, center=piv, expand=False)
    ra = np.array(rot)
    rm = ra[:, :, 3] >= 128
    ra[~rm] = 0
    ra[rm, 3] = 255
    a[rm] = ra[rm]
    # keep the shoulder socket filled: restore the original top arm row pixels
    for x in top_xs:
        if a[ytop, x, 3] == 0:
            a[ytop, x] = sp[ytop, x]
    comps = _fs_components(a[:, :, 3] > 0)
    if len(comps) > 1:
        big = max(comps, key=len)
        for c in comps:
            if c is big:
                continue
            for y, x in c:
                a[y, x] = 0
    return a


def front_walk_arm_swing(im, phase):
    """Front (S) walk: clear alternating arm swing. Each arm is lifted off, the torso
    side restored, and the same arm pixels rotated around the shoulder socket so the
    paw swings outward/forward and back, alternating left/right (no duplicate arms)."""
    c = Image.new("RGBA", (im.width + 2 * _FS_PAD, im.height), (0, 0, 0, 0))
    c.alpha_composite(im, (_FS_PAD, 0))
    a = np.array(c).copy()
    ox = int(round(torso_centroid_x(c)))
    for s in "LR":
        ang = _FS_ROT[phase] * (1 if s == "L" else -1)
        a = _fs_rot_one(a, s, ox, ang)
    return Image.fromarray(a, "RGBA")
