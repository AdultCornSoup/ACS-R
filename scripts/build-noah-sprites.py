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
    """Return dict with idle[8] and walk[8][8] bare game-scale frames keyed by RO dir
    (0=S,1=SW,2=W,3=NW,4=N,5=NE,6=E,7=SE), plus scale factors."""
    key = str(src_dir)
    if key in _v2_cache:
        return _v2_cache[key]
    v2 = Path(src_dir) / nv2.WALK_V2
    idle_src = nv2.load_clean_strip(v2 / "01_idle_8dir_a.png", "idle", 8)
    front_src = nv2.load_clean_strip(v2 / "02_walk_front.png", "walk", 8)
    se_src = nv2.load_clean_strip(v2 / "04_walk_se.png", "walk", 8)
    sw_src = nv2.load_clean_strip(v2 / "05_walk_sw.png", "walk", 8)

    scales = []
    idle_scaled = []
    for f in idle_src:
        t, s = nv2.uniform_scale_to_height(f)
        idle_scaled.append(t)
        scales.append(s)
    # source order of 01_idle_8dir_a: [S, SW, SE, W, N, E, NW, NE]
    idle_map = [0, 1, 3, 6, 4, 7, 5, 2]
    idle = {d: idle_scaled[idle_map[d]] for d in range(8)}

    def scaled_list(src):
        out = []
        for f in src:
            t, s = nv2.uniform_scale_to_height(f)
            out.append(t)
            scales.append(s)
        return out

    se = scaled_list(se_src)
    sw = scaled_list(sw_src)
    front = scaled_list(front_src)

    walk = {}
    # S: source frames 6,7 turn the head sideways; rebuild a symmetric frontal loop
    # from the clean frontal frame 0 with alternating foot steps.
    walk[0] = nv2.v7_front_walk(idle[0])
    walk[1] = [nv2.pad_canvas(f) for f in sw]
    walk[7] = [nv2.pad_canvas(f) for f in se]
    walk[2] = nv2.v7_side_walk(idle[2])
    walk[3] = nv2.v7_backdiag_walk(idle[3])
    walk[4] = nv2.v7_back_walk(idle[4])
    walk[6] = [ImageOps.mirror(f) for f in walk[2]]
    walk[5] = [ImageOps.mirror(f) for f in walk[3]]
    res = {"idle": idle, "walk": walk, "scales": scales}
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

    # 1+2. New 8-direction idle and walk from walk-v2 sheets (bare body), with
    # uniform scaling to one body height and locked foot baseline / centre x.
    v2 = build_v2_sets(src_dir)
    briefcase = load_briefcase_sprites(src_dir) if mode == "bag" else None
    # briefcase view per RO dir: S/SE -> front, E -> side(E), W -> side(W), SW -> side,
    # back dirs -> N view
    brief_view = {0: "S", 7: "E", 6: "E", 1: "W", 2: "W", 3: "N", 4: "N", 5: "N"}
    swing = [0, 1, 1, 0, 0, -1, -1, 0]
    # (dx, dy) grip adjustment per RO dir so the handle meets the paw
    bag_grip = {0: (-2, 3), 1: (2, 3), 2: (2, 3), 3: (2, 2), 4: (2, 2), 5: (-2, 2), 6: (-2, 3), 7: (-2, 3)}
    # ball bottom height above feet per walk frame: paw -> ground -> paw, twice
    dribble = [9, 5, 1, 5, 9, 5, 1, 5]
    bob = [0, -1, 0, 1, 0, -1, 0, 1]

    body_metrics = []  # (label, dir, frame, body_w, body_h, ox, oy)

    def dress(body_img, d, phase, action):
        """Place bare body with locked anchors, then add weapon for bag/ball."""
        placed, anc = place_locked(body_img)
        a = np.array(body_img)[:, :, 3] > 0
        rows = np.where(a.any(axis=1))[0]
        body_h = int(rows.max() - rows.min() + 1)
        body_metrics.append((action, d, phase, body_img.width, body_h, anc[0], anc[1], placed.height))
        if mode == "bag":
            sprite, dx, above = briefcase[brief_view[d]]
            sw = swing[phase] if action == "walk" else 0
            # lift the briefcase and tuck it toward the body so its handle sits in
            # the gripping paw: the briefcase is carried in the hand (手提), not
            # resting beside the feet.
            gx, gy = bag_grip[d]
            # swing along facing: small horizontal sway, never vertical (keeps baseline)
            placed, anc = overlay_sprite_at(placed, anc, sprite, dx + gx + sw, above + gy, behind=(d in (3, 4, 5)))
        elif mode == "ball" and ball is not None:
            # dribbling (運球): while walking the ball bounces between the paw and
            # the ground twice per cycle; idle holds it up beside the hip.
            # (centre x offset from torso centroid, ball bottom height above feet)
            pos = {0: (13, 9), 7: (14, 9), 6: (13, 9), 1: (-14, 9), 2: (-13, 9),
                   3: (14, 9), 4: (13, 9), 5: (-14, 9)}[d]
            feet_above = dribble[phase] if action == "walk" else pos[1]
            placed, anc = overlay_sprite_at(placed, anc, ball, pos[0], feet_above, behind=(d in (3, 4, 5)))
        return placed, anc

    idle_ids = []
    for d in range(8):
        im, anc = dress(v2["idle"][d], d, 0, "idle")
        idle_ids.append(add_frame(im, anc))

    walk_ids = []  # walk_ids[d] = list of 8 frame indices
    for d in range(8):
        seq = []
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

    # 6. Dead 8 dirs
    dead_raw_ids = []
    for raw in dead_f:
        im, anc = normalize_frame(raw, dead_scale)
        dead_raw_ids.append(add_frame(im, anc))
    # Contact sheet dead order: [0:SE, 1:SW, 2:W, 3:NW, 4:NE, 5:E, 6:S, 7:S2]
    dead_dir_map = [6, 1, 2, 3, 4, 4, 5, 0]

    # Quantize & pack atlas
    indexed_frames, pal_img = quantize_to_indexed_atlas(frames)
    atlas, packed_frames, unique_count = pack_sprite_atlas(indexed_frames, share_mirrors=True)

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
    dead_dirs = [mk([dead_raw_ids[dead_dir_map[d]]]) for d in range(8)]

    actions = {
        "idle":    {"delay": 100, "dirs": idle_dirs,   "sounds": {}},
        "walk":    {"delay": 95,  "dirs": walk_dirs,   "sounds": {}},
        "sit":     {"delay": 100, "dirs": sit_dirs,    "sounds": {}},
        "pickup":  {"delay": 85,  "dirs": attack_dirs, "sounds": {}},
        "ready":   {"delay": 100, "dirs": idle_dirs,   "sounds": {}},
        "attack":  {"delay": 65,  "dirs": attack_dirs, "sounds": {}},
        "hurt":    {"delay": 100, "dirs": idle_dirs,   "sounds": {}},
        "freeze":  {"delay": 100, "dirs": idle_dirs,   "sounds": {}},
        "dead":    {"delay": 100, "dirs": dead_dirs,   "sounds": {}},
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
