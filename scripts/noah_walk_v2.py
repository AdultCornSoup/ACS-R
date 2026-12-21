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
