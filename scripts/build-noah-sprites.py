#!/usr/bin/env python3
"""Build playable Noah (諾亞) body sprite sheets (bare, briefcase, basketball)
and cropped bunny head job icons from /workspace/noah-sprites/.

Outputs:
  ro-survivors-frontend-2026-12-02/assets/parts/body_noah_m.{json,png,pal.png}       (unarmed / bare)
  ro-survivors-frontend-2026-12-02/assets/parts/body_noah_bag_m.{json,png,pal.png}   (melee / pink briefcase)
  ro-survivors-frontend-2026-12-02/assets/parts/body_noah_ball_m.{json,png,pal.png}  (ranged / pink basketball)
  ro-survivors-frontend-2026-12-02/assets/noah_basketball.png                       (8-frame thrown pink basketball strip)
  ro-survivors-frontend-2026-12-02/assets/icons/job_noah.png
  ro-survivors-frontend-2026-12-02/assets/icons/job_rabbit_walker.png
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "ro-survivors-frontend-2026-12-02" / "assets"
PARTS = ASSETS / "parts"
ICONS = ASSETS / "icons"
DEFAULT_SRC = Path("/workspace/noah-sprites")

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ro_asset_packing import pack_sprite_atlas, save_png
import noah_walk_v2 as nv2

TARGET_STAND_H = 74  # Matches RO standing character height (body_taekwon_m is ~73 px)


def clean_alpha(img, cut=90):
    arr = np.array(img.convert("RGBA"))
    arr[arr[:, :, 3] < cut] = 0
    arr[arr[:, :, 3] >= cut, 3] = 255
    return Image.fromarray(arr, "RGBA")


def slice_uniform(path, count):
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    cw = w / count
    out = []
    for i in range(count):
        x0 = round(i * cw)
        x1 = round((i + 1) * cw)
        out.append(clean_alpha(im.crop((x0, 0, x1, h))))
    return out


def slice_by_gaps(path, expected_count):
    im = clean_alpha(Image.open(path))
    arr = np.array(im)[:, :, 3]
    col_has = arr.max(axis=0) > 0
    segs = []
    in_seg = False
    start = 0
    for x, v in enumerate(col_has):
        if v and not in_seg:
            in_seg = True
            start = x
        elif not v and in_seg:
            in_seg = False
            segs.append((start, x))
    if in_seg:
        segs.append((start, len(col_has)))
    segs = [(a, b) for a, b in segs if b - a >= 20]
    assert len(segs) == expected_count, f"{path.name}: expected {expected_count} segs, got {len(segs)}"
    return [im.crop((a, 0, b, im.height)) for a, b in segs]


def normalize_frame(img, scale, y_shift=0):
    """Trim transparent margin, scale consistently, and compute foot anchor (ox, oy)."""
    box = img.getbbox()
    if not box:
        blank = Image.new("RGBA", (2, 2), (0, 0, 0, 0))
        return blank, (1, 1)
    cropped = img.crop(box)
    nw = max(1, round(cropped.width * scale))
    nh = max(1, round(cropped.height * scale))
    resized = clean_alpha(cropped.resize((nw, nh), Image.Resampling.LANCZOS), cut=110)
    ox = nw // 2
    oy = nh - 4 - y_shift
    return resized, (ox, oy)


PINK_BALL_SHEET = "15_pink_basketball_8frames.png"
PINK_BALL_HELD_H = 24  # held ball height in game pixels (bunny stands ~74 px)
PINK_BALL_PROJECTILE_H = 32  # projectile strip frame height
_pink_ball_cache = {}


def load_pink_basketball_frames(src_dir):
    """Cut the 8 rotation frames of the user's pink lace winged-heart basketball
    (4x2 grid) and remove the background AND the dark, semi-transparent ground-shadow
    ellipse under each ball. Returns 8 RGBA frames on one shared canvas, each ball
    centred, so rotation does not jitter."""
    key = str(src_dir)
    if key in _pink_ball_cache:
        return _pink_ball_cache[key]
    sheet = Image.open(Path(src_dir) / PINK_BALL_SHEET).convert("RGBA")
    arr = np.array(sheet).astype(np.int32)
    alpha = arr[:, :, 3]
    rgb = arr[:, :, :3]
    # Ball pixels are (almost) opaque; the ground shadow is dark grey with alpha ~60..150.
    # Soft pink edge pixels of the ball itself are kept when they are clearly pink.
    pink_edge = (rgb[:, :, 0] - rgb[:, :, 1] > 35) & (alpha >= 60)
    keep = (alpha >= 170) | pink_edge
    arr[~keep] = 0
    arr[keep, 3] = 255
    clean = Image.fromarray(arr.astype(np.uint8), "RGBA")
    w, h = clean.size
    cells = []
    for i in range(8):
        r, c = divmod(i, 4)
        cell = clean.crop((c * w // 4, r * h // 2, (c + 1) * w // 4, (r + 1) * h // 2))
        box = cell.getbbox()
        assert box, f"pink basketball frame {i} is empty"
        cells.append(cell.crop(box))
    mw = max(c.width for c in cells)
    mh = max(c.height for c in cells)
    frames = []
    for c in cells:
        canvas = Image.new("RGBA", (mw, mh), (0, 0, 0, 0))
        canvas.alpha_composite(c, ((mw - c.width) // 2, (mh - c.height) // 2))
        frames.append(canvas)
    _pink_ball_cache[key] = frames
    return frames


def scale_pink_ball(frame, height):
    width = max(1, round(frame.width * height / frame.height))
    small = frame.resize((width, height), Image.Resampling.LANCZOS)
    arr = np.array(small)
    mask = arr[:, :, 3] >= 110
    arr[~mask] = 0
    arr[mask, 3] = 255
    return Image.fromarray(arr, "RGBA")


def build_projectile_strip(src_dir):
    """Export assets/noah_basketball.png: 8 cleaned rotation frames side by side."""
    frames = [scale_pink_ball(f, PINK_BALL_PROJECTILE_H) for f in load_pink_basketball_frames(src_dir)]
    fw = max(f.width for f in frames)
    strip = Image.new("RGBA", (fw * len(frames), PINK_BALL_PROJECTILE_H), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        strip.alpha_composite(f, (i * fw + (fw - f.width) // 2, 0))
    out = ASSETS / "noah_basketball.png"
    strip.save(out, optimize=True)
    print(f"Built noah_basketball.png: {len(frames)} frames of {fw}x{PINK_BALL_PROJECTILE_H}, {out.stat().st_size} bytes")
    return strip


def overlay_basketball(frame_img, anchor, pos_xy, ball_img, behind=False):
    """Composite a basketball onto a normalized bunny frame, expanding canvas if needed."""
    bw, bh = ball_img.size
    bx = round(pos_xy[0] - bw / 2)
    by = round(pos_xy[1] - bh / 2)
    x0 = min(0, bx)
    y0 = min(0, by)
    x1 = max(frame_img.width, bx + bw)
    y1 = max(frame_img.height, by + bh)
    out = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
    if behind:
        out.alpha_composite(ball_img, (bx - x0, by - y0))
        out.alpha_composite(frame_img, (-x0, -y0))
    else:
        out.alpha_composite(frame_img, (-x0, -y0))
        out.alpha_composite(ball_img, (bx - x0, by - y0))
    return out, (anchor[0] - x0, anchor[1] - y0)


def quantize_to_indexed_atlas(rgba_frames):
    """Quantize all frames in a sprite sheet to a shared 255-color palette.
    Returns (indexed_frames_as_rgba_R_channel, pal_image_256x1).
    """
    # Collect all opaque pixels across all frames to build a single optimal palette
    samples = []
    for img, _ in rgba_frames:
        arr = np.array(img.convert("RGBA"))
        opaque = arr[arr[:, :, 3] > 0][:, :3]
        if len(opaque):
            samples.append(opaque)
    all_rgb = np.concatenate(samples, axis=0)
    # Build a small 2D strip of all opaque pixels for PIL median-cut quantization (max 255 colors)
    n = len(all_rgb)
    w = min(256, n)
    h = math.ceil(n / w)
    padded = np.zeros((w * h, 3), dtype=np.uint8)
    padded[:n] = all_rgb
    sample_im = Image.fromarray(padded.reshape((h, w, 3)), "RGB")
    q = sample_im.quantize(colors=254, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal_raw = q.getpalette()[: 254 * 3]
    # Build 256x1 RGBA palette image: index 0 is transparent, indices 1..254 are RGB+255
    pal_img = Image.new("RGBA", (256, 1), (0, 0, 0, 0))
    pal_px = pal_img.load()
    pal_colors = np.zeros((254, 3), dtype=np.int32)
    for i in range(254):
        r, g, b = pal_raw[i * 3 : i * 3 + 3]
        pal_px[i + 1, 0] = (r, g, b, 255)
        pal_colors[i] = (r, g, b)

    # Map each frame's opaque pixels to nearest palette index (1..254)
    indexed_frames = []
    for img, anchor in rgba_frames:
        arr = np.array(img.convert("RGBA"))
        out = np.zeros_like(arr)
        mask = arr[:, :, 3] > 0
        if mask.any():
            rgb = arr[mask][:, :3].astype(np.int32)
            # Chunked nearest-neighbor for speed and low memory
            idxs = np.empty(len(rgb), dtype=np.uint8)
            chunk = 4096
            for start in range(0, len(rgb), chunk):
                sub = rgb[start : start + chunk]
                diff = sub[:, None, :] - pal_colors[None, :, :]
                dist = (diff * diff).sum(axis=2)
                idxs[start : start + chunk] = (np.argmin(dist, axis=1) + 1).astype(np.uint8)
            out[mask, 0] = idxs
            out[mask, 3] = 255
        indexed_frames.append((Image.fromarray(out, "RGBA"), anchor))
    return indexed_frames, pal_img


# ---------------------------------------------------------------------------
# New 8-direction idle + walk (walk-v2 sources). See noah_walk_v2.py for the
# shadow removal, uniform scaling and anchoring rules.
# ---------------------------------------------------------------------------
BASELINE_PAD = 4  # oy = feet_bottom_edge - 4 (same convention as normalize_frame)
_v2_cache = {}

_v5_cache = {}


def _fast_cc(mask):
    """Fast run-length 4-connected component labeling using numpy LUT."""
    h, w = mask.shape
    labels = np.zeros((h, w), np.int32)
    parent = [0]

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    prev_runs = []
    padded = np.zeros((h, w + 2), dtype=np.int8)
    padded[:, 1:-1] = mask
    diff = np.diff(padded, axis=1)
    for y in range(h):
        starts = np.nonzero(diff[y] == 1)[0]
        ends = np.nonzero(diff[y] == -1)[0]
        runs = []
        pi = 0
        plen = len(prev_runs)
        for s, e in zip(starts, ends):
            lab = len(parent)
            parent.append(lab)
            while pi < plen and prev_runs[pi][1] <= s:
                pi += 1
            pj = pi
            while pj < plen and prev_runs[pj][0] < e:
                ra, rb = find(lab), find(prev_runs[pj][2])
                if ra != rb:
                    parent[rb] = ra
                pj += 1
            labels[y, s:e] = lab
            runs.append((s, e, lab))
        prev_runs = runs
    lut = np.zeros(len(parent), dtype=np.int32)
    for i in range(1, len(parent)):
        lut[i] = find(i)
    return lut[labels]


def _remove_shadow_v5(im):
    """Remove baked grey oval ground shadows below the ankles while preserving
    Noah's white belly, pink fur/feet, briefcase, and basketball."""
    a = np.array(im.convert("RGBA")).copy()
    h = a.shape[0]
    y0 = int(h * 0.79)
    bot = a[y0:]
    rgb = bot[:, :, :3].astype(int)
    al = bot[:, :, 3].astype(int)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    br = rgb.mean(axis=2)
    shadow = (
        ((sat <= 36) & (al >= 30) & (br >= 115) & (br <= 222))
        | ((sat <= 45) & (al >= 20) & (al < 200) & (br >= 110))
    )
    bot[shadow] = 0
    a[y0:] = bot
    a[a[:, :, 3] < 110] = 0
    a[a[:, :, 3] >= 110, 3] = 255
    return a


def _extract_8_frames_v5(path):
    """Extract 8 clean bunny frames left-to-right via 2D connected components."""
    a = _remove_shadow_v5(Image.open(path))
    labels = _fast_cc(a[:, :, 3] > 0)
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    big = np.where(counts >= 20000)[0]
    items = []
    for cid in big:
        ys, xs = np.where(labels == cid)
        items.append((float(xs.mean()), int(cid), int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1))
    items.sort(key=lambda t: t[0])
    assert len(items) == 8, f"{path}: expected 8 frames, got {len(items)}"
    out = []
    for _, cid, y0, y1, x0, x1 in items:
        sub = a[y0:y1, x0:x1].copy()
        sub[labels[y0:y1, x0:x1] != cid] = 0
        out.append((Image.fromarray(sub, "RGBA"), y0, y1 - 1))
    return out


def _head_centroid_x(im, body_h=TARGET_STAND_H):
    """Horizontal centroid of Noah's head (22%..50% of body height), unaffected by held props."""
    a = np.array(im)[:, :, 3] > 0
    ya = int(round(body_h * 0.22))
    yb = min(im.height, int(round(body_h * 0.50)))
    ys, xs = np.where(a[ya:yb])
    if len(xs) == 0:
        ys, xs = np.where(a)
    return float(xs.mean())


def load_walk_v5(src_dir):
    """Load Noah V3 8-direction walk strips for bare, bag, and ball from walk-v5/.
    Returns dict[mode][dir_idx] -> list of 8 (RGBA Image, (ox, oy), body_h) tuples.
    All bunny bodies are uniformly scaled to TARGET_STAND_H (74px) with foot baseline
    locked at oy = 70 (74 - BASELINE_PAD), even when a bouncing basketball or briefcase
    dips slightly below the feet."""
    key = str(src_dir)
    if key in _v5_cache:
        return _v5_cache[key]
    v5 = Path(src_dir) / "walk-v5"
    if not (v5 / "bare").is_dir():
        return None

    raw = {}
    for mode in ("bare", "bag", "ball"):
        raw[mode] = {}
        for d, dname in enumerate(DIR_NAMES):
            raw[mode][d] = _extract_8_frames_v5(v5 / mode / f"walk_{dname.lower()}.png")

    result = {m: {} for m in ("bare", "bag", "ball")}
    for mode in ("bare", "bag", "ball"):
        for d in range(8):
            seq = []
            for i in range(8):
                im, y0, y1 = raw[mode][d][i]
                _, by0, by1 = raw["bare"][d][i]
                if mode != "bare" and abs(y0 - by0) <= 5:
                    body_raw_h = by1 - by0 + 1
                    foot_rel = max(body_raw_h - 1, by1 - y0)
                else:
                    body_raw_h = y1 - y0 + 1
                    foot_rel = body_raw_h - 1
                scale = nv2.TARGET_H / body_raw_h
                nw = max(1, round(im.width * scale))
                nh = max(nv2.TARGET_H, round(im.height * scale))
                scaled = nv2.harden(im.resize((nw, nh), Image.Resampling.LANCZOS), cut=110)
                arr = np.array(scaled)[:, :, 3] > 0
                cols = np.where(arr.any(axis=0))[0]
                rows = np.where(arr.any(axis=1))[0]
                c0, c1 = int(cols.min()), int(cols.max()) + 1
                r0, r1 = int(rows.min()), int(rows.max()) + 1
                trimmed = scaled.crop((c0, r0, c1, r1))
                foot_y = round(foot_rel * scale) - r0
                if mode == "bare" or abs(y0 - by0) > 5:
                    oy = trimmed.height - BASELINE_PAD
                else:
                    oy = (foot_y + 1) - BASELINE_PAD
                ox = int(round(_head_centroid_x(trimmed, nv2.TARGET_H)))
                seq.append((trimmed, (ox, oy), nv2.TARGET_H))
            result[mode][d] = seq
    _v5_cache[key] = result
    return result



def place_locked(im, body_ref=None):
    """Anchor a game-scale frame: lowest foot on a fixed baseline, torso centroid at
    a fixed centre x. Returns (trimmed_image, (ox, oy), metrics)."""
    im = im.convert("RGBA")
    cx = nv2.torso_centroid_x(body_ref if body_ref is not None else im)
    foot = nv2.lowest_foot_row(body_ref if body_ref is not None else im)
    # generous canvas
    cw = im.width + 80
    ch = im.height + 40
    base_edge = ch - 10  # exclusive bottom edge of feet
    left = round(cw / 2 - cx)
    top = base_edge - (foot + 1)
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    canvas.alpha_composite(im, (left, top))
    ax = cw / 2
    ay = base_edge - BASELINE_PAD
    box = canvas.getbbox()
    cropped = canvas.crop(box)
    ox = int(round(ax - box[0]))
    oy = int(round(ay - box[1]))
    return cropped, (ox, oy)


def build_v2_sets(src_dir):
    """Return dict with idle[8], walk[8][8], and predeath[10] bare game-scale frames
    from walk-v3 source strips, keyed by RO dir (0=S,1=SW,2=W,3=NW,4=N,5=NE,6=E,7=SE)."""
    key = str(src_dir)
    if key in _v2_cache:
        return _v2_cache[key]
    v3 = Path(src_dir) / nv2.WALK_V3
    idle_src = nv2.load_clean_strip(v3 / "01_idle_8dir.png", "idle", 8)
    se_src   = nv2.load_clean_strip(v3 / "02_walk_se.png", "walk", 8)
    sw_src   = nv2.load_clean_strip(v3 / "03_walk_sw.png", "walk", 8)
    s_src    = nv2.load_clean_strip(v3 / "04_walk_s.png", "walk", 8)
    w_src    = nv2.load_clean_strip(v3 / "05_walk_w.png", "walk", 8)
    ne_src   = nv2.load_clean_strip(v3 / "06_walk_ne.png", "walk", 8)
    nw_src   = nv2.load_clean_strip(v3 / "07_walk_nw.png", "walk", 8)
    pd_src   = nv2.load_clean_strip(v3 / "08_predeath_spin.png", "walk", 10)

    scales = []
    def scaled_list(src):
        out = []
        for f in src:
            t, s = nv2.uniform_scale_to_height(f)
            out.append(t)
            scales.append(s)
        return out

    idle_scaled = scaled_list(idle_src)
    # Verified column order of 01_idle_8dir.png: [0:S, 1:SW, 2:SE, 3:W, 4:N, 5:E, 6:NW, 7:NE]
    idle_map = [0, 1, 3, 6, 4, 7, 5, 2]
    idle = {d: idle_scaled[idle_map[d]] for d in range(8)}

    s_walk  = scaled_list(s_src)
    sw_walk = scaled_list(sw_src)
    w_walk  = scaled_list(w_src)
    nw_walk = scaled_list(nw_src)
    ne_walk = scaled_list(ne_src)
    se_walk = scaled_list(se_src)

    walk = {
        0: [nv2.front_walk_arm_swing(nv2.pad_canvas(f), i) for i, f in enumerate(s_walk)],
        1: [nv2.pad_canvas(f) for f in sw_walk],
        2: [nv2.pad_canvas(f) for f in w_walk],
        3: [nv2.pad_canvas(f) for f in nw_walk],
        4: nv2.v8_back_walk(idle[4]),
        5: [nv2.pad_canvas(f) for f in ne_walk],
        6: [ImageOps.mirror(nv2.pad_canvas(f)) for f in w_walk],
        7: [nv2.pad_canvas(f) for f in se_walk],
    }

    # Pre-death 10-frame >< spin-flail: single uniform scale from upright frame 0
    # so leaning frames (#5, #6) preserve exact physical head/body size.
    pd_scale = nv2.TARGET_H / pd_src[0].height
    predeath = []
    for f in pd_src:
        fc = f.crop(f.getbbox())
        nw = max(1, round(fc.width * pd_scale))
        nh = max(1, round(fc.height * pd_scale))
        sf = nv2.harden(fc.resize((nw, nh), Image.Resampling.LANCZOS))
        predeath.append(nv2.pad_canvas(sf))

    res = {"idle": idle, "walk": walk, "predeath": predeath, "scales": scales}
    _v2_cache[key] = res
    return res

def load_briefcase_sprites(src_dir):
    """Extract the pink briefcase (with its handle) from 02_bag_idle_4dir.png by
    separating it from 09_bare_idle_4dir.png along its dark outline.
    Returns dict view -> (sprite_at_game_scale, dx_from_torso_cx, bottom_above_feet)."""
    bag = np.array(Image.open(Path(src_dir) / "02_bag_idle_4dir.png").convert("RGBA"))
    bare = np.array(Image.open(Path(src_dir) / "09_bare_idle_4dir.png").convert("RGBA"))
    w = bag.shape[1] // 4
    out = {}
    for i, view in enumerate(("S", "E", "N", "W")):
        b = bag[:, i * w:(i + 1) * w]
        r = bare[:, i * w:(i + 1) * w]
        sprite = nv2.extract_briefcase(b, r)
        ys, xs = np.where(r[:, :, 3] > 128)
        top, bot = ys.min(), ys.max()
        band = r[int(top + (bot - top) * 0.45):int(top + (bot - top) * 0.75), :, 3] > 128
        cx = np.where(band)[1].mean()
        body_h = bot - top + 1
        sc = nv2.TARGET_H / body_h
        bb = sprite.getbbox()
        sprite = sprite.crop(bb)
        nw = max(1, round(sprite.width * sc))
        nh = max(1, round(sprite.height * sc))
        sprite = nv2.harden(sprite.resize((nw, nh), Image.Resampling.LANCZOS))
        dx = ((bb[0] + bb[2]) / 2 - cx) * sc
        bottom_above = (bot + 1 - bb[3]) * sc
        out[view] = (sprite, dx, bottom_above)
    return out


def overlay_sprite_at(frame_img, anchor, sprite, cx_off, bottom_y_rel_feet, behind=False):
    """Place sprite so its centre x = anchor_x + cx_off and its bottom edge is
    bottom_y_rel_feet above the feet bottom edge. Keeps anchor stable."""
    ox, oy = anchor
    feet_edge = oy + BASELINE_PAD
    bx = round(ox + cx_off - sprite.width / 2)
    by = round(feet_edge - bottom_y_rel_feet - sprite.height)
    x0 = min(0, bx)
    y0 = min(0, by)
    x1 = max(frame_img.width, bx + sprite.width)
    y1 = max(frame_img.height, by + sprite.height)
    out = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
    if behind:
        out.alpha_composite(sprite, (bx - x0, by - y0))
        out.alpha_composite(frame_img, (-x0, -y0))
    else:
        out.alpha_composite(frame_img, (-x0, -y0))
        out.alpha_composite(sprite, (bx - x0, by - y0))
    return out, (ox - x0, oy - y0)

DIR_NAMES = ["S", "SW", "W", "NW", "N", "NE", "E", "SE"]


def verify_body_consistency(name, metrics):
    """Assert body height is identical across all idle/walk frames and directions,
    and that the foot baseline (oy) is locked on every frame.
    metrics rows: (action, dir, frame, w, body_h, ox, oy, placed_h)."""
    hs = [m[4] for m in metrics]
    print(f"[{name}] body consistency table (body = shadow-stripped character, ear tips to lowest foot):")
    print(f"  {'act':5} {'dir':3} {'fr':2} {'w':>3} {'h':>3} {'ox':>3} {'oy':>3} {'char_h':>6} {'feet-oy':>7}")
    feet = []
    for act, d, fr, w, bh, ox, oy, ph in metrics:
        feet.append(ph - 1 - oy)
        print(f"  {act:5} {DIR_NAMES[d]:3} {fr:2d} {w:3d} {ph:3d} {ox:3d} {oy:3d} {bh:6d} {ph - 1 - oy:7d}")
    print(f"[{name}] {len(metrics)} idle/walk frames: body height min={min(hs)} max={max(hs)} "
          f"variance={max(hs)-min(hs)}px; feet offset from oy min={min(feet)} max={max(feet)}")
    assert max(hs) - min(hs) <= 2, f"{name}: body height variance {max(hs)-min(hs)} > 2"
    assert all(abs(h - nv2.TARGET_H) <= 1 for h in hs), f"{name}: body height off target {sorted(set(hs))}"
    assert max(feet) - min(feet) == 0, f"{name}: foot baseline drifts: {sorted(set(feet))}"



def _clean128(im):
    a = np.array(im)
    m = a[:, :, 3] >= 128
    a[~m] = 0
    a[m, 3] = 255
    return Image.fromarray(a)


def briefcase_handle(sp):
    a = np.array(sp)[:, :, 3] > 0
    ys, xs = np.where(a)
    top = ys.min()
    return (float(xs[ys <= top + 1].mean()), float(top + 1))


def rotate_briefcase(sp, ang):
    """Rotate a briefcase around its handle; return (sprite, handle_xy)."""
    hx, hy = briefcase_handle(sp)
    pad = 14
    c = Image.new("RGBA", (sp.width + 2 * pad, sp.height + 2 * pad), (0, 0, 0, 0))
    c.alpha_composite(sp, (pad, pad))
    hx += pad
    hy += pad
    r = c.rotate(ang, resample=Image.Resampling.NEAREST, expand=False, center=(hx, hy))
    r = _clean128(r)
    bb = r.getbbox()
    r = r.crop(bb)
    return r, (hx - bb[0], hy - bb[1])


def overlay_by_handle(frame_img, anchor, sprite, hpos, hx, hy, behind=False):
    """Place sprite so its handle point hpos lands at (anchor_x + hx, feet - hy)."""
    ox, oy = anchor
    feet_edge = oy + BASELINE_PAD
    bx = int(round(ox + hx - hpos[0]))
    by = int(round(feet_edge - hy - hpos[1]))
    x0 = min(0, bx)
    y0 = min(0, by)
    x1 = max(frame_img.width, bx + sprite.width)
    y1 = max(frame_img.height, by + sprite.height)
    out = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
    if behind:
        out.alpha_composite(sprite, (bx - x0, by - y0))
        out.alpha_composite(frame_img, (-x0, -y0))
    else:
        out.alpha_composite(frame_img, (-x0, -y0))
        out.alpha_composite(sprite, (bx - x0, by - y0))
    return out, (ox - x0, oy - y0)


def erase_side_arm_keep(body, side):
    """Remove one side arm (S-style side arm mask) and restore the torso edge."""
    c = Image.new("RGBA", (body.width + 8, body.height), (0, 0, 0, 0))
    c.alpha_composite(body, (4, 0))
    a = np.array(c).copy()
    ox = int(round(nv2.torso_centroid_x(c)))
    m = nv2._fs_arm_mask(a, side, ox)
    src = a.copy()
    op = src[:, :, 3] > 0
    ys, xs = np.where(m)
    if len(ys) == 0:
        return body
    ytop, ybot = ys.min(), ys.max()

    def edge(y):
        r = np.where(op[y])[0]
        if len(r) == 0:
            return None
        return int(r.min()) if side == "L" else int(r.max())

    ya = ytop - 1
    while ya > 0 and edge(ya) is None:
        ya -= 1
    yb = ybot + 1
    while yb < c.height - 1 and edge(yb) is None:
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
            cc = e + step * (2 + k)
            if 0 <= cc < c.width and src[y, cc, 3] > 0 and not m[y, cc] and not nv2._fs_dark(src[y, cc]):
                fill = src[y, cc].copy()
                break
        if fill is None:
            fill = src[y, min(max(e + step * 2, 0), c.width - 1)].copy()
        for x in np.where(m[y])[0]:
            inside = (x >= e) if side == "L" else (x <= e)
            if inside:
                a[y, x] = outl if x == e else fill
    return Image.fromarray(a).crop((4, 0, 4 + body.width, body.height))




DRIBBLE_SIDE = {0: "R", 1: "R", 2: "L", 6: "R", 7: "R"}


def dribble_repose_arm(body, side, dy, dx):
    """Move the dribbling arm itself: lift the original arm off (torso restored),
    then put the same arm pixels back shifted down/toward the ball, bridging the
    shoulder so the arm stays attached. Returns (image, pad) on a canvas padded by 8."""
    P = 8
    c = Image.new("RGBA", (body.width + 2 * P, body.height), (0, 0, 0, 0))
    c.alpha_composite(body, (P, 0))
    a = np.array(c).copy()
    ox = int(round(nv2.torso_centroid_x(c)))
    m = nv2._fs_arm_mask(a, side, ox)
    ys, xs = np.where(m)
    if len(ys) == 0:
        return c, P
    src = a.copy()
    sp = np.zeros_like(src)
    sp[m] = src[m]
    h, w = a.shape[:2]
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
            cc = e + step * (2 + k)
            if 0 <= cc < w and src[y, cc, 3] > 0 and not m[y, cc] and not nv2._fs_dark(src[y, cc]):
                fill = src[y, cc].copy()
                break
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
            moved[ny, nx] = sp[y, x]
    if dy > 0:
        row = sp[min(ytop + 1, h - 1)]
        for k in range(0, dy):
            for x in np.where(row[:, 3] > 0)[0]:
                ny = ytop + k
                nx = x + int(round(dx * k / max(1, dy)))
                if 0 <= ny < h and 0 <= nx < w and moved[ny, nx, 3] == 0:
                    moved[ny, nx] = row[x]
    mm = moved[:, :, 3] > 0
    a[mm] = moved[mm]
    return Image.fromarray(a, "RGBA"), P



# ---------------------------------------------------------------------------
# V3 fixes: briefcase standing pose + constant-size dribbling basketball
# ---------------------------------------------------------------------------
_FX_W = _FX_H = 200
_FX_AX = 100
_FX_FEET = 150  # exclusive bottom edge of the feet on the work canvas
_FX_AY = _FX_FEET - BASELINE_PAD


def _fx_canvas(im, anc):
    c = np.zeros((_FX_H, _FX_W, 4), np.uint8)
    a = np.array(im.convert("RGBA"))
    h, w = a.shape[:2]
    x0 = _FX_AX - anc[0]
    y0 = _FX_AY - anc[1]
    c[y0:y0 + h, x0:x0 + w] = a
    return c


def _fx_shift(c, dx, dy):
    o = np.zeros_like(c)
    ys = slice(max(0, dy), min(_FX_H, _FX_H + dy))
    xs = slice(max(0, dx), min(_FX_W, _FX_W + dx))
    ys2 = slice(max(0, -dy), min(_FX_H, _FX_H - dy))
    xs2 = slice(max(0, -dx), min(_FX_W, _FX_W - dx))
    o[ys, xs] = c[ys2, xs2]
    return o


def _fx_trim(c):
    m = c[:, :, 3] > 0
    ys, xs = np.where(m)
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    return Image.fromarray(c[y0:y1, x0:x1].copy(), "RGBA"), (_FX_AX - x0, _FX_AY - y0)


def _fx_dil(m, r=1):
    o = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            o |= np.roll(np.roll(m, dy, 0), dx, 1)
    return o


def _fx_score(A, B, r0, r1):
    m = (A[:, :, 3] > 0) | (B[:, :, 3] > 0)
    m[:r0] = False
    m[r1:] = False
    dd = np.abs(A.astype(int) - B.astype(int)).sum(2)
    return dd[m].mean() if m.any() else 1e9


def _fx_best(A, B, rng, r0, r1):
    best = None
    for dy in range(-rng, rng + 1):
        for dx in range(-rng, rng + 1):
            sc = _fx_score(A, _fx_shift(B, dx, dy), r0, r1)
            if best is None or sc < best[0]:
                best = (sc, dx, dy)
    return best[1], best[2]


def _fx_align_bare_to_prop(Bw, Gw):
    best = None
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            S = _fx_shift(Bw, dx, dy)
            m = (S[:, :, 3] > 0) & (Gw[:, :, 3] > 0)
            dd = np.abs(S.astype(int) - Gw.astype(int))[:, :, :3].sum(axis=2)
            sc = (dd[m] < 30).mean() - 0.001 * (abs(dx) + abs(dy))
            if best is None or sc > best[0]:
                best = (sc, dx, dy)
    return best[1], best[2]


def _fx_headmatch(I, Bw):
    best = None
    mi = I[:, :, 3] > 0
    for dy in range(-4, 5):
        for dx in range(-4, 5):
            S = _fx_shift(Bw, dx, dy)
            ms = S[:, :, 3] > 0
            top = slice(_FX_FEET - 74, _FX_FEET - 40)
            sc = (mi[top] != ms[top]).sum() + (np.abs(I[top].astype(int) - S[top].astype(int)).sum() / 255) * 0.2
            if best is None or sc < best[0]:
                best = (sc, dx, dy)
    return best[1], best[2]


def build_bag_idle_v3(idle_img, bare_walk, bag_walk, thr=70):
    """Standing briefcase frame: take the bare standing pose and copy the briefcase
    (plus the hand holding it) from V3 walk frame 0 of the same direction, after
    aligning bare-walk to bag-walk and bare-walk head to the standing head."""
    I = _fx_canvas(*place_locked(idle_img))
    Bw = _fx_canvas(bare_walk[0], bare_walk[1])
    Gw = _fx_canvas(bag_walk[0], bag_walk[1])
    dx, dy = _fx_align_bare_to_prop(Bw, Gw)
    Bw = _fx_shift(Bw, dx, dy)
    sx, sy = _fx_headmatch(I, Bw)
    Bw = _fx_shift(Bw, sx, sy)
    Gw = _fx_shift(Gw, sx, sy)
    dd = np.abs(Gw.astype(int) - Bw.astype(int)).sum(axis=2)
    diff = (dd > thr) | ((Gw[:, :, 3] > 0) & (Bw[:, :, 3] == 0))
    lower = np.zeros_like(diff)
    lower[_FX_FEET - 40:, :] = True
    m = diff & lower
    prot = (Gw[:, :, 3] > 0) & (Bw[:, :, 3] == 0) & lower
    lab = _fast_cc(m)
    ids = set(np.unique(lab[_fx_dil(prot, 1) & m]).tolist()) - {0}
    keep = np.isin(lab, list(ids)) if ids else np.zeros_like(m)
    pm = keep & (Gw[:, :, 3] > 0)
    o = I.copy()
    o[pm] = Gw[pm]
    return _fx_trim(o)


BALL_WALK_DIAM = 18  # constant dribbling basketball diameter (game px) on every walk frame
_BALL_SIDE = {0: (4, 34), 1: (-4, 30), 2: (-26, 14), 3: (-34, -4), 4: (-36, -4), 5: (4, 36), 6: (-14, 26), 7: (-30, 4)}
_BALL_BEHIND = {3, 4, 5}  # NW, N, NE: ball is carried behind the body


def _ball_templates(src_dir, diams):
    out = []
    for ti, t in enumerate(load_pink_basketball_frames(src_dir)):
        for dia in diams:
            h = max(1, round(t.height * dia / t.width))
            tt = np.array(t.resize((dia, h), Image.Resampling.LANCZOS))
            m = tt[:, :, 3] > 128
            g = tt[:, :, :3].astype(np.float32).mean(2)
            out.append((ti, dia, g, m, dia, h))
    return out


def _ball_match(img, T, region):
    from numpy.lib.stride_tricks import sliding_window_view as swv
    G = img[:, :, :3].astype(np.float32).mean(2)
    M = img[:, :, 3] > 0
    x0, y0, x1, y1 = region
    best = None
    for ti, dia, g, m, w, h in T:
        win = swv(G, (h, w))
        wm = swv(M, (h, w))
        tv = g[m]
        tv = tv - tv.mean()
        tn = np.sqrt((tv * tv).sum()) + 1e-6
        wv = win[:, :, m]
        wc = wv - wv.mean(2, keepdims=True)
        sc = (wc * tv).sum(2) / (np.sqrt((wc * wc).sum(2)) * tn + 1e-6)
        sc = np.where(wm[:, :, m].mean(2) > 0.85, sc, -1)
        cx = np.arange(sc.shape[1])[None, :] + w / 2
        cy = np.arange(sc.shape[0])[:, None] + h / 2
        sc = np.where((cx >= x0) & (cx <= x1) & (cy >= y0) & (cy <= y1), sc, -1)
        k = np.unravel_index(np.argmax(sc), sc.shape)
        if best is None or sc[k] > best[0]:
            best = (float(sc[k]), dia, int(k[1]), int(k[0]), w, h, ti)
    return best


def _ball_diff_center(G, B, d):
    dd = np.abs(G.astype(int) - B.astype(int)).sum(2)
    sx0, sx1 = _BALL_SIDE[d]
    reg = np.zeros(dd.shape, bool)
    reg[_FX_FEET - 36:_FX_FEET + 10, _FX_AX + sx0 - 4:_FX_AX + sx1 + 4] = True
    changed = (dd > 60) & reg & (G[:, :, 3] > 0)
    prot = changed & (B[:, :, 3] == 0)
    lab = _fast_cc(changed)
    ids = set(np.unique(lab[_fx_dil(prot, 1) & changed]).tolist()) - {0}
    if not ids:
        ids = set(np.unique(lab[changed]).tolist()) - {0}
    if not ids:
        return None
    k = max(ids, key=lambda k: ((lab == k) & prot).sum() * 10 + (lab == k).sum())
    cy_, cx_ = np.where(lab == k)
    return ((cx_.min() + cx_.max() + 1) / 2, (cy_.min() + cy_.max() + 1) / 2)


def build_ball_walk_v3(src_dir, walk_v5):
    """Dribbling walk: bare V3 walk body + one constant-size basketball placed at the
    ball centre detected on each V3 basketball walk frame. Returns [d][i] -> (img, anc)."""
    T = _ball_templates(src_dir, range(14, 23))
    balls = [scale_pink_ball(f, BALL_WALK_DIAM) for f in load_pink_basketball_frames(src_dir)]
    out = []
    for d in range(8):
        bases, centers = [], []
        for i in range(8):
            G = _fx_canvas(walk_v5["ball"][d][i][0], walk_v5["ball"][d][i][1])
            B0 = _fx_canvas(walk_v5["bare"][d][i][0], walk_v5["bare"][d][i][1])
            dx, dy = _fx_best(G, B0, 4, _FX_AY - 85, _FX_FEET - 26)
            B = _fx_shift(B0, dx, dy)
            sx0, sx1 = _BALL_SIDE[d]
            v, dia, x, y, w, h, ti = _ball_match(G, T, (_FX_AX + sx0, _FX_FEET - 34, _FX_AX + sx1, _FX_FEET + 8))
            tc = (x + w / 2, y + h / 2, v)
            dc = _ball_diff_center(G, B, d)
            if dc is None:
                c = tc[:2]
            else:
                dist = ((tc[0] - dc[0]) ** 2 + (tc[1] - dc[1]) ** 2) ** 0.5
                c = tc[:2] if (v >= 0.75 or dist <= 5) else dc
            # express the centre relative to the unshifted bare body
            centers.append([c[0] - dx, c[1] - dy, tc[:2], dc, (dx, dy)])
            bases.append(B0)
        mx = float(np.median([c[0] for c in centers]))
        my = float(np.median([c[1] for c in centers]))
        seq = []
        for i, c in enumerate(centers):
            cx, cy = c[0], c[1]
            if ((cx - mx) ** 2 + (cy - my) ** 2) ** 0.5 > 9:
                alts = []
                ddx, ddy = c[4]
                if c[3] is not None:
                    alts.append((c[3][0] - ddx, c[3][1] - ddy))
                alts.append((c[2][0] - ddx, c[2][1] - ddy))
                ok = [a for a in alts if ((a[0] - mx) ** 2 + (a[1] - my) ** 2) ** 0.5 <= 9]
                cx, cy = ok[0] if ok else (mx, my)
            base = bases[i]
            ball = np.array(balls[i % 8])
            bh, bw = ball.shape[:2]
            x0 = int(round(cx - bw / 2))
            y0 = int(round(cy - bh / 2))
            lay = np.zeros_like(base)
            lay[y0:y0 + bh, x0:x0 + bw] = ball
            m = lay[:, :, 3] > 0
            if d in _BALL_BEHIND:
                m &= ~(base[:, :, 3] > 0)
            res = base.copy()
            res[m] = lay[m]
            seq.append(_fx_trim(res))
        out.append(seq)
    return out


def build_variant(src_dir, name, mode):
    """Build one Noah body sprite sheet: mode in ('bare', 'bag', 'ball')."""
    prefix = "01_bag" if mode == "bag" else "08_bare"
    if mode == "bag":
        idle_f = slice_uniform(src_dir / "02_bag_idle_4dir.png", 4)
        walk_f = slice_uniform(src_dir / "01_bag_walk.png", 8)
        atk_l = slice_uniform(src_dir / "03_bag_attack_left.png", 9)
        atk_bl = slice_uniform(src_dir / "04_bag_attack_back_lift.png", 4)
        atk_bs = slice_uniform(src_dir / "05_bag_attack_back_slam.png", 5)
        atk_r = slice_uniform(src_dir / "06_bag_attack_right.png", 9)
    else:
        idle_f = slice_uniform(src_dir / "09_bare_idle_4dir.png", 4)
        walk_f = slice_uniform(src_dir / "08_bare_walk.png", 8)
        atk_l = slice_uniform(src_dir / "10_bare_attack_left.png", 9)
        atk_bl = slice_uniform(src_dir / "11_bare_attack_back_lift.png", 4)
        atk_bs = slice_uniform(src_dir / "12_bare_attack_back_slam.png", 5)
        atk_r = slice_uniform(src_dir / "13_bare_attack_right.png", 9)

    sit_f = slice_uniform(src_dir / "07_sit_8dir.png", 8)
    dead_f = slice_by_gaps(src_dir / "14_dead_8dir.png", 8)

    # Compute uniform scale from idle South bunny height
    idle_s_box = idle_f[0].getbbox()
    idle_scale = TARGET_STAND_H / (idle_s_box[3] - idle_s_box[1])

    walk_box = walk_f[0].getbbox()
    walk_scale = TARGET_STAND_H / (walk_box[3] - walk_box[1])

    atk_l_box = atk_l[0].getbbox()
    atk_lr_scale = TARGET_STAND_H / (atk_l_box[3] - atk_l_box[1])

    atk_bl_box = atk_bl[0].getbbox()
    atk_bl_scale = TARGET_STAND_H / (atk_bl_box[3] - atk_bl_box[1])

    atk_bs_box = atk_bs[0].getbbox()
    # Back slam is leaning slightly, match height ~0.88 of standing
    atk_bs_scale = (TARGET_STAND_H * 0.88) / (atk_bs_box[3] - atk_bs_box[1])

    sit_box = sit_f[1].getbbox()
    sit_scale = (TARGET_STAND_H * 0.88) / (sit_box[3] - sit_box[1])

    dead_box = dead_f[0].getbbox()
    dead_scale = (TARGET_STAND_H * 0.72) / (dead_box[3] - dead_box[1])

    ball = scale_pink_ball(load_pink_basketball_frames(src_dir)[0], PINK_BALL_HELD_H) if mode == "ball" else None

    frames = []  # list of (RGBA Image, (ox, oy))

    def add_frame(img, anchor):
        idx = len(frames)
        frames.append((img, anchor))
        return idx

    # 1+2. New 8-direction idle, walk, and pre-death spin from walk-v3 sheets
    v2 = build_v2_sets(src_dir)
    briefcase = load_briefcase_sprites(src_dir) if mode == "bag" else None
    # Single consistent side arm carry: ALWAYS Noah's LEFT hand across all 8 dirs.
    # (briefcase_view, cx_off, bottom_above_feet, behind)
    # 8-direction briefcase: cardinal views keep their source sprite; diagonal
    # views rotate the side/back sprite so the case turns with the direction of
    # travel. (view, rotation_deg, handle_x_off, handle_above_feet, behind)
    bag_cfg = {
        0: ("S",   0,  16, 23, False),   # S: edge-on, viewer's right, in front
        1: ("W",   0,  15, 24, False),   # SW: source 3/4 view, angled down-left with travel
        2: ("W",   0,   2, 25, False),   # W: side view on the near arm
        3: ("W",   0, -13, 24, True),    # NW: source 3/4 view, angled up-left, behind
        4: ("N",   0, -16, 23, True),    # N: edge-on, behind
        5: ("E",   0, -15, 24, True),    # NE: source 3/4 view, angled up-right, behind
        6: ("E",   0,  10, 25, True),    # E: far arm, behind
        7: ("E",   0,  15, 24, False),   # SE: source 3/4 view, angled down-right with travel
    }
    bag_rot_cache = {}
    bag_sway = [0, 1, 1, 0, 0, -1, -1, 0]

    # Active dribbling basketball (Noah's LEFT hand) with 8-frame rotation + bounce + hand motion
    balls_rot = [scale_pink_ball(f, 22) for f in load_pink_basketball_frames(src_dir)] if mode == "ball" else None
    balls_squash = [
        nv2.harden(b.resize((b.width + 2, max(1, b.height - 2)), Image.Resampling.LANCZOS))
        for b in balls_rot
    ] if balls_rot else None
    paw_r = v2["idle"][0].crop((v2["idle"][0].width - 8, 51, v2["idle"][0].width, 61)) if mode == "ball" else None
    paw_l = ImageOps.mirror(paw_r) if paw_r is not None else None
    # (ball_cx_off, idle_above_feet, behind, paw_side)
    ball_cfg = {
        0: ( 15, 11, False, "R"),
        1: ( 14, 11, False, "R"),
        2: (-11, 10, False, "L"),
        3: (-16, 11, True,  "L"),
        4: (-16, 11, True,  "L"),
        5: (-16, 11, True,  "L"),
        6: ( 11, 10, False, "R"),
        7: ( 14, 11, False, "R"),
    }
    DRIBBLE_SHOULDER = {0: (10, 26), 1: (10, 26), 2: (-6, 25), 6: (6, 25), 7: (10, 26)}
    DRIBBLE_ERASE = {0: "R", 1: "R", 2: "L", 6: "R", 7: "R"}
    dribble_y     = [13,  6,  0,  7, 13,  6,  0,  7]
    dribble_paw_y = [25, 20, 19, 22, 25, 20, 19, 22]

    body_metrics = []  # (label, dir, frame, body_w, body_h, ox, oy)


    def draw_dribble_arm(placed, anc, sh, tgt):
        """One outlined arm from the shoulder socket to the dribbling paw on the ball."""
        ox, oy = anc
        feet_edge = oy + BASELINE_PAD
        x0, y0 = ox + sh[0], feet_edge - sh[1]
        x1, y1 = ox + tgt[0], feet_edge - tgt[1]
        dr = ImageDraw.Draw(placed)
        dr.line([(x0, y0), (x1, y1)], fill=(150, 80, 105, 255), width=6)
        dr.line([(x0, y0), (x1, y1)], fill=(244, 172, 194, 255), width=4)
        dr.ellipse([x1 - 4, y1 - 3, x1 + 3, y1 + 3], fill=(150, 80, 105, 255))
        dr.ellipse([x1 - 3, y1 - 2, x1 + 2, y1 + 2], fill=(244, 172, 194, 255))
        placed.putpixel((int(round(x1 - 1)), int(round(y1 - 1))), (252, 205, 218, 255))

    def draw_arm_bridge(img, anc, paw_cx, paw_above, paw_side):
        """Connect shoulder to active dribbling paw so the paw never detaches at low bounce."""
        ox, oy = anc
        feet_edge = oy + BASELINE_PAD
        # Shoulder sits around ~25px above feet, ~9px from center
        sh_x = ox + (9 if paw_side == "R" else -9)
        sh_y = feet_edge - 25
        px = ox + paw_cx
        py = feet_edge - paw_above - 4
        dr = ImageDraw.Draw(img)
        # Dark-pink outline + Noah pink fill
        dr.line([(sh_x, sh_y), (px, py)], fill=(170, 95, 120, 255), width=5)
        dr.line([(sh_x, sh_y), (px, py)], fill=(246, 178, 198, 255), width=3)

    def dress(body_img, d, phase, action):
        """Place bare body with locked anchors, then add weapon for bag/ball."""
        placed, anc = place_locked(body_img)
        a = np.array(body_img)[:, :, 3] > 0
        rows = np.where(a.any(axis=1))[0]
        body_h = int(rows.max() - rows.min() + 1)
        body_metrics.append((action, d, phase, body_img.width, body_h, anc[0], anc[1], placed.height))
        if mode == "bag":
            view, ang, hx, hy, behind = bag_cfg[d]
            key = (view, ang)
            if key not in bag_rot_cache:
                base = briefcase[view][0]
                bag_rot_cache[key] = (base, briefcase_handle(base)) if ang == 0 else rotate_briefcase(base, ang)
            sp, hpos = bag_rot_cache[key]
            sw = bag_sway[phase] if action == "walk" else 0
            if d in (0, 2, 4, 6):
                # cardinal views: keep the established centre/bottom placement
                cx_off = {0: 16, 2: 2, 4: -16, 6: 10}[d]
                above = {0: 8, 2: 6, 4: 8, 6: 6}[d]
                placed, anc = overlay_sprite_at(placed, anc, sp, cx_off + sw, above, behind=behind)
            else:
                placed, anc = overlay_by_handle(placed, anc, sp, hpos, hx + sw, hy, behind=behind)
        elif mode == "ball" and balls_rot is not None:
            cx_off, idle_above, behind, paw_side = ball_cfg[d]
            drib_ref = None
            if action == "walk" and d in DRIBBLE_SIDE:
                side = DRIBBLE_SIDE[d]
                ref = Image.new("RGBA", (body_img.width + 16, body_img.height), (0, 0, 0, 0))
                ref.alpha_composite(body_img, (8, 0))
                ra = np.array(ref)
                m = nv2._fs_arm_mask(ra, side, int(round(nv2.torso_centroid_x(ref))))
                ys, xs = np.where(m)
                bl0 = balls_rot[phase % 8]
                foot = nv2.lowest_foot_row(ref)
                btop = (foot + 1) - dribble_y[phase] - bl0.height
                if len(ys):
                    ybot = ys.max()
                    pawx = xs[ys >= ybot - 2].mean()
                    dy = int(round(max(0, (btop + 2) - ybot) * 0.6))
                    bcx = 8 + nv2.torso_centroid_x(ref) + cx_off
                    dx = int(round(np.clip(((bcx + (-4 if side == "R" else 4)) - pawx) * 0.5, -3, 3)))
                else:
                    dy, dx = 0, 0
                body_img, _ = dribble_repose_arm(body_img, side, dy, dx)
                drib_ref = ref
            if drib_ref is not None:
                placed, anc = place_locked(body_img, body_ref=drib_ref)
            
            if action == "walk":
                b_above = dribble_y[phase]
                bi = balls_squash[phase % 8] if b_above == 0 else balls_rot[phase % 8]
                placed, anc = overlay_sprite_at(placed, anc, bi, cx_off, b_above, behind=behind)
            else:
                placed, anc = overlay_sprite_at(placed, anc, balls_rot[0], cx_off, idle_above, behind=behind)
        return placed, anc

    walk_v5 = load_walk_v5(src_dir)
    idle_ids = []
    for d in range(8):
        if mode == "bag" and walk_v5 is not None:
            # Standing briefcase follows the V3 walk carry (same hand, side and height).
            im, anc = build_bag_idle_v3(v2["idle"][d], walk_v5["bare"][d][0], walk_v5["bag"][d][0])
            a = np.array(v2["idle"][d])[:, :, 3] > 0
            rows = np.where(a.any(axis=1))[0]
            body_metrics.append(("idle", d, 0, v2["idle"][d].width, int(rows.max() - rows.min() + 1), anc[0], anc[1], anc[1] + BASELINE_PAD))
        else:
            im, anc = dress(v2["idle"][d], d, 0, "idle")
        idle_ids.append(add_frame(im, anc))

    walk_ids = []  # walk_ids[d] = list of 8 frame indices
    for d in range(8):
        seq = []
        if walk_v5 is not None and mode == "ball":
            # Constant-size basketball: bare V3 body + uniform ball at the detected centre.
            if d == 0:
                ball_walk_fixed = build_ball_walk_v3(src_dir, walk_v5)
            for i, (im, anc) in enumerate(ball_walk_fixed[d]):
                bim = walk_v5["bare"][d][i][0]
                a = np.array(bim)[:, :, 3] > 0
                rows = np.where(a.any(axis=1))[0]
                body_metrics.append(("walk", d, i, bim.width, nv2.TARGET_H, anc[0], anc[1], anc[1] + BASELINE_PAD))
                seq.append(add_frame(im, anc))
        elif walk_v5 is not None:
            for i, (im, anc, bh) in enumerate(walk_v5[mode][d]):
                body_metrics.append(("walk", d, i, im.width, bh, anc[0], anc[1], anc[1] + BASELINE_PAD))
                seq.append(add_frame(im, anc))
        else:
            for i, fr in enumerate(v2["walk"][d]):
                im, anc = dress(fr, d, i, "walk")
                seq.append(add_frame(im, anc))
        walk_ids.append(seq)

    verify_body_consistency(name, body_metrics)

    # 3. Attack Left (9 frames) & Attack Right (9 frames)
    # In attack_left, frames 0-1 windup, 2-3 slam/release, 4-8 follow-through/raise
    atk_l_ids = []
    for i, raw in enumerate(atk_l):
        im, anc = normalize_frame(raw, atk_lr_scale)
        if ball is not None:
            w, h = im.size
            # Ball trajectory for left-facing throw: held -> raised -> launched left
            ball_pos = [
                (w * 0.26, h * 0.66), (w * 0.20, h * 0.56), (w * 0.10, h * 0.48),
                (w * 0.04, h * 0.42), (w * 0.18, h * 0.44), (w * 0.42, h * 0.22),
                (w * 0.46, h * 0.20), (w * 0.26, h * 0.44), (w * 0.22, h * 0.66),
            ][i]
            im, anc = overlay_basketball(im, anc, ball_pos, ball, behind=False)
        atk_l_ids.append(add_frame(im, anc))

    atk_r_ids = []
    for i, raw in enumerate(atk_r):
        im, anc = normalize_frame(raw, atk_lr_scale)
        if ball is not None:
            w, h = im.size
            ball_pos = [
                (w * 0.78, h * 0.66), (w * 0.74, h * 0.44), (w * 0.54, h * 0.20),
                (w * 0.58, h * 0.22), (w * 0.82, h * 0.44), (w * 0.96, h * 0.42),
                (w * 0.90, h * 0.48), (w * 0.80, h * 0.56), (w * 0.74, h * 0.66),
            ][i]
            im, anc = overlay_basketball(im, anc, ball_pos, ball, behind=False)
        atk_r_ids.append(add_frame(im, anc))

    # 4. Attack Back (4 lift + 5 slam = 9 frames) + mirrored for NE
    atk_back_ids = []
    atk_back_mir_ids = []
    for i, raw in enumerate(atk_bl):
        im, anc = normalize_frame(raw, atk_bl_scale)
        if ball is not None:
            w, h = im.size
            bp = [(w * 0.25, h * 0.68), (w * 0.16, h * 0.46), (w * 0.18, h * 0.34), (w * 0.16, h * 0.36)][i]
            im, anc = overlay_basketball(im, anc, bp, ball, behind=False)
        atk_back_ids.append(add_frame(im, anc))
        mir = ImageOps.mirror(im)
        atk_back_mir_ids.append(add_frame(mir, (mir.width - anc[0], anc[1])))

    for i, raw in enumerate(atk_bs):
        im, anc = normalize_frame(raw, atk_bs_scale)
        if ball is not None:
            w, h = im.size
            bp = (w * 0.16, h * 0.54)
            im, anc = overlay_basketball(im, anc, bp, ball, behind=False)
        atk_back_ids.append(add_frame(im, anc))
        mir = ImageOps.mirror(im)
        atk_back_mir_ids.append(add_frame(mir, (mir.width - anc[0], anc[1])))

    # 5. Sit 8 dirs: contact sheet order is [0:N, 1:S, 2:SE, 3:NE, 4:NW, 5:SW, 6:E, 7:W]
    sit_raw_ids = []
    for raw in sit_f:
        im, anc = normalize_frame(raw, sit_scale)
        sit_raw_ids.append(add_frame(im, anc))
    # Map to RO 8 dirs [S, SW, W, NW, N, NE, E, SE]
    sit_dir_map = [1, 5, 7, 4, 0, 3, 6, 2]

    # 6. Pre-death 10-frame >< spin-flail + Dead 8 dirs (collapsed pose)
    predeath_ids = []
    for pd_im in v2["predeath"]:
        im, anc = place_locked(pd_im)
        predeath_ids.append(add_frame(im, anc))

    dead_raw_ids = []
    for raw in dead_f:
        im, anc = normalize_frame(raw, dead_scale)
        dead_raw_ids.append(add_frame(im, anc))
    # Contact sheet dead order: [0:SE, 1:SW, 2:W, 3:NW, 4:NE, 5:E, 6:S, 7:S2]
    dead_dir_map = [6, 1, 2, 3, 4, 4, 5, 0]

    # Quantize & pack atlas
    indexed_frames, pal_img = quantize_to_indexed_atlas(frames)
    atlas, packed_frames, unique_count = pack_sprite_atlas(indexed_frames, share_mirrors=False)

    # Helper to build action dirs: each frame entry is [frameIdx, 0, -50]
    def mk(seq):
        return [[f, 0, -50] for f in seq]

    idle_dirs = [mk([idle_ids[d]]) for d in range(8)]
    walk_dirs = [mk(walk_ids[d]) for d in range(8)]
    # Attack order: for right-facing, frames 0,1,2,3,4,5,6,7,8; for left-facing, reverse so windup->hit->recover matches
    atk_l_seq = [atk_l_ids[8], atk_l_ids[7], atk_l_ids[6], atk_l_ids[5], atk_l_ids[4], atk_l_ids[3], atk_l_ids[2], atk_l_ids[1], atk_l_ids[0]]
    atk_r_seq = atk_r_ids
    attack_dirs = [
        mk(atk_r_seq),         # 0 S
        mk(atk_l_seq),         # 1 SW
        mk(atk_l_seq),         # 2 W
        mk(atk_back_ids),      # 3 NW
        mk(atk_back_ids),      # 4 N
        mk(atk_back_mir_ids),  # 5 NE
        mk(atk_r_seq),         # 6 E
        mk(atk_r_seq),         # 7 SE
    ]
    sit_dirs = [mk([sit_raw_ids[sit_dir_map[d]]]) for d in range(8)]
    dead_dirs = [mk(predeath_ids + [dead_raw_ids[dead_dir_map[d]]]) for d in range(8)]

    actions = {
        "idle":    {"delay": 100, "dirs": idle_dirs,   "sounds": {}},
        "walk":    {"delay": 95,  "dirs": walk_dirs,   "sounds": {}},
        "sit":     {"delay": 100, "dirs": sit_dirs,    "sounds": {}},
        "pickup":  {"delay": 85,  "dirs": attack_dirs, "sounds": {}},
        "ready":   {"delay": 100, "dirs": idle_dirs,   "sounds": {}},
        "attack":  {"delay": 65,  "dirs": attack_dirs, "sounds": {}},
        "hurt":    {"delay": 100, "dirs": idle_dirs,   "sounds": {}},
        "freeze":  {"delay": 100, "dirs": idle_dirs,   "sounds": {}},
        "dead":    {"delay": 90,  "dirs": dead_dirs,   "sounds": {}},
        "freeze2": {"delay": 100, "dirs": idle_dirs,   "sounds": {}},
        "attack2": {"delay": 65,  "dirs": attack_dirs, "sounds": {}},
        "attack3": {"delay": 65,  "dirs": attack_dirs, "sounds": {}},
        "cast":    {"delay": 75,  "dirs": attack_dirs, "sounds": {}},
    }

    png_name = f"{name}.png"
    pal_name = f"{name}.pal.png"
    json_name = f"{name}.json"

    save_png(atlas, PARTS / png_name)
    save_png(pal_img, PARTS / pal_name)
    (PARTS / json_name).write_text(
        json.dumps(
            {
                "image": png_name,
                "palette": pal_name,
                "palettes": 1,
                "frames": packed_frames,
                "actions": actions,
            },
            separators=(",", ":"),
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"Built {json_name}: {len(packed_frames)} frames ({unique_count} unique), atlas={atlas.size}")
    return frames, idle_ids, walk_ids, atk_r_ids


def build_head_icon(src_dir):
    """Crop a clean front-facing bunny head portrait icon (48x48) from 09_bare_idle_4dir.png."""
    idle_f = slice_uniform(src_dir / "09_bare_idle_4dir.png", 4)
    front = idle_f[0]
    box = front.getbbox()
    cropped = front.crop(box)
    w, h = cropped.size
    # Take upper 62% (ears + face + tie collar) centered into a square
    head_h = int(h * 0.66)
    head = cropped.crop((0, 0, w, head_h))
    side = max(head.width, head.height) + 16
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.alpha_composite(head, ((side - head.width) // 2, (side - head.height) // 2))
    icon = sq.resize((48, 48), Image.Resampling.LANCZOS)
    for out_name in ("job_noah.png", "job_rabbit_walker.png"):
        save_png(icon, ICONS / out_name)
    print("Built job_noah.png and job_rabbit_walker.png (48x48)")
    return icon


def update_manifest():
    mpath = ASSETS / "manifest.json"
    manifest = json.loads(mpath.read_text(encoding="utf-8"))
    bodies = manifest["characters"]["bodies"]
    for key, fname in (
        ("noah", "parts/body_noah_m.json"),
        ("noah_bag", "parts/body_noah_bag_m.json"),
        ("noah_ball", "parts/body_noah_ball_m.json"),
        ("rabbit_walker", "parts/body_noah_m.json"),
    ):
        bodies[key] = {
            "m": {"json": fname, "palettes": 1},
            "f": {"json": fname, "palettes": 1},
        }
    manifest["icons"]["job_noah"] = "icons/job_noah.png"
    manifest["icons"]["job_rabbit_walker"] = "icons/job_rabbit_walker.png"
    mpath.write_text(json.dumps(manifest, separators=(",", ":")) + "\n", encoding="utf-8")
    print("Updated assets/manifest.json")


def save_preview(variants, icon, out_path):
    """Save a 2x zoom preview sheet of bare, briefcase, basketball, and head icon."""
    out = Image.new("RGBA", (780, 420), (34, 38, 48, 255))
    draw = ImageDraw.Draw(out)
    y = 12
    for label, (frames, idle_ids, walk_ids, atk_r_ids) in variants:
        draw.text((12, y), label, fill=(255, 220, 240, 255))
        x = 12
        picks = [idle_ids[0], idle_ids[1], idle_ids[2], idle_ids[3], walk_ids[0][0], atk_r_ids[2], atk_r_ids[5]]
        for idx in picks:
            im, _ = frames[idx]
            z = im.resize((im.width * 2, im.height * 2), Image.Resampling.NEAREST)
            # Align bottoms
            out.alpha_composite(z, (x, y + 18 + (160 - z.height) // 2))
            x += max(96, z.width + 10)
        y += 130
    # Icon on top-right
    iz = icon.resize((96, 96), Image.Resampling.NEAREST)
    draw.text((665, 12), "Icon 2x", fill=(255, 220, 240, 255))
    out.alpha_composite(iz, (665, 32))
    out.save(out_path)
    print(f"Saved preview sheet: {out_path}")


def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    v_bare = build_variant(src, "body_noah_m", "bare")
    v_bag = build_variant(src, "body_noah_bag_m", "bag")
    v_ball = build_variant(src, "body_noah_ball_m", "ball")
    build_projectile_strip(src)
    icon = build_head_icon(src)
    update_manifest()
    preview_dir = Path("/workspace/noah-class")
    preview_dir.mkdir(parents=True, exist_ok=True)
    save_preview([("Bare (Unarmed)", v_bare), ("Briefcase (Melee)", v_bag), ("Basketball (Ranged)", v_ball)], icon, preview_dir / "sprites_preview.png")


if __name__ == "__main__":
    main()
