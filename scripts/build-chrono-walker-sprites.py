#!/usr/bin/env python3
"""Build playable Chrono Walker (力力 / 時序行者) body sprite atlases for ACS-R.

Follows 指令 5 (打包圖集):
- Deterministic output (re-running yields byte-identical PNG, PAL.PNG, and JSON).
- Reuses ro_asset_packing (pack_sprite_atlas, save_png) and build-noah-sprites.py
  (quantize_to_indexed_atlas) without modifying any Noah or npc_lili files.
- share_mirrors=False to prevent left/right accessory swapping.
- Uniform scaling per set so standing height (ear tips to feet) is 74 px.
- Supports partial / trial builds: missing source sheets are listed and left as []
  in action dirs (never fabricated, copied from other dirs, or mirrored).
"""
import argparse
import importlib.util
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "ro-survivors-frontend-2026-12-02" / "assets"
PARTS = ASSETS / "parts"
SPRITES = ASSETS / "sprites"
DEFAULT_SRC = ROOT / "sprite-src" / "chrono_walker"

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ro_asset_packing import pack_sprite_atlas, save_png


def _load_noah_quantizer():
    spec = importlib.util.spec_from_file_location(
        "build_noah_sprites",
        Path(__file__).resolve().parent / "build-noah-sprites.py",
    )
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.quantize_to_indexed_atlas


quantize_to_indexed_atlas = _load_noah_quantizer()

TARGET_STAND_H = 74
BASELINE_PAD = 4  # oy = feet_bottom - 4 (standing 74px -> oy = 70)
FRAME_OFFSET = (0, -50)  # [frame_idx, 0, -50], matching body_noah_m.json

DIR_NAMES = ("s", "sw", "w", "nw", "n", "ne", "e", "se")
DIAG_DIRS = ("sw", "nw", "ne", "se")
# For 4-diagonal actions: S&SW->sw, W&NW->nw, N&NE->ne, E&SE->se
DIR_TO_DIAG = ("sw", "sw", "nw", "nw", "ne", "ne", "se", "se")

ALL_ACTIONS = (
    "idle",
    "walk",
    "sit",
    "pickup",
    "ready",
    "attack",
    "hurt",
    "freeze",
    "dead",
    "freeze2",
    "attack2",
    "attack3",
    "cast",
)

# (source_frames, grid_cols, grid_rows, play_order, delay_ms, dir_mode)
# dir_mode: "8dir", "sit_all", "4diag", "derived"
ACTION_SPECS = {
    "idle":    (3, 3, 1, [0, 1, 2],                   100, "8dir"),
    "walk":    (8, 4, 2, [0, 1, 2, 3, 4, 5, 6, 7],     95, "8dir"),
    "sit":     (1, 4, 2, [0, 0, 0],                   100, "sit_all"),
    "pickup":  (2, 2, 1, [0, 1, 0],                   100, "4diag"),
    "ready":   (3, 3, 1, [0, 1, 2, 2, 1, 0],          100, "4diag"),
    "attack":  (5, 4, 2, [0, 1, 2, 3, 4],             100, "4diag"),
    "hurt":    (2, 2, 1, [0, 1, 0],                   100, "4diag"),
    "freeze":  (0, 0, 0, [],                          100, "derived"),  # hurt frame 2 (idx 1)
    "dead":    (1, 1, 1, [0],                         100, "4diag"),
    "freeze2": (0, 0, 0, [],                          100, "derived"),  # ready frame 1 (idx 0)
    "attack2": (9, 3, 3, [0, 1, 2, 3, 4, 5, 6, 7, 8], 100, "4diag"),
    "attack3": (8, 4, 2, [0, 1, 2, 3, 4, 5, 6, 7],    100, "4diag"),
    "cast":    (6, 4, 2, [0, 1, 2, 3, 4, 5],          100, "4diag"),
}

SETS = [
    ("1",         "bare",  "chrono_walker_1",                 "body_chrono_walker_1_m"),
    ("1",         "sword", "chrono_walker_1_sword",           "body_chrono_walker_1_sword_m"),
    ("2",         "bare",  "chrono_walker_2",                 "body_chrono_walker_2_m"),
    ("2",         "sword", "chrono_walker_2_sword",           "body_chrono_walker_2_sword_m"),
    ("2a",        "bare",  "chrono_walker_2a",                "body_chrono_walker_2a_m"),
    ("2a",        "sword", "chrono_walker_2a_sword",          "body_chrono_walker_2a_sword_m"),
    ("2a_awaken", "bare",  "chrono_walker_2a_awaken",         "body_chrono_walker_2a_awaken_m"),
    ("2a_awaken", "sword", "chrono_walker_2a_awaken_sword",   "body_chrono_walker_2a_awaken_sword_m"),
]


def expected_source_files_for_set():
    """Return ordered list of relative filenames expected in one {look}/{mode}/ dir."""
    files = []
    for act in ALL_ACTIONS:
        _, _, _, _, _, mode = ACTION_SPECS[act]
        if mode == "8dir":
            for d in DIR_NAMES:
                files.append(f"{act}_{d}.png")
        elif mode == "sit_all":
            files.append("sit_all.png")
        elif mode == "4diag":
            for d in DIAG_DIRS:
                files.append(f"{act}_{d}.png")
    return files


def _dilate4(mask):
    out = mask.copy()
    out[1:, :] |= mask[:-1, :]
    out[:-1, :] |= mask[1:, :]
    out[:, 1:] |= mask[:, :-1]
    out[:, :-1] |= mask[:, 1:]
    return out


def _is_magenta_residual(arr):
    """Detect any remaining magenta-tinted opaque pixel."""
    a = arr[:, :, 3] > 0
    r = arr[:, :, 0].astype(np.int32)
    g = arr[:, :, 1].astype(np.int32)
    b = arr[:, :, 2].astype(np.int32)
    return (
        a
        & (r >= 110)
        & (b >= 110)
        & (r - g >= 40)
        & (b - g >= 40)
        & (np.abs(r - b) <= 60)
    )


def key_out_magenta(cell_img):
    """Remove #FF00FF background and anti-aliased magenta border halos cleanly.

    Returns an RGBA image where alpha is strictly 0 or 255 and transparent pixels
    have RGB=(0,0,0) so subsequent LANCZOS scaling cannot bleed magenta.
    """
    arr = np.array(cell_img.convert("RGBA")).copy()
    r = arr[:, :, 0].astype(np.int32)
    g = arr[:, :, 1].astype(np.int32)
    b = arr[:, :, 2].astype(np.int32)
    a = arr[:, :, 3].astype(np.int32)

    # 1. Primary magenta background (exact #FF00FF and near-magenta)
    bg = (
        (a < 128)
        | (
            (r >= 170)
            & (b >= 170)
            & (g <= 115)
            & ((r - g) >= 60)
            & ((b - g) >= 60)
            & (np.abs(r - b) <= 65)
        )
    )
    arr[bg] = 0

    # 2. Two-pass edge defringing on pixels adjacent to transparent background
    for _ in range(2):
        trans = arr[:, :, 3] == 0
        border = (~trans) & _dilate4(trans)
        r = arr[:, :, 0].astype(np.int32)
        g = arr[:, :, 1].astype(np.int32)
        b = arr[:, :, 2].astype(np.int32)
        halo = (
            border
            & (r > g + 22)
            & (b > g + 22)
            & (np.abs(r - b) <= 55)
            & (
                (((r + b) // 2 - g) >= 48)
                | ((g <= 25) & (r >= 75) & (b >= 75))
            )
        )
        if not halo.any():
            break
        arr[halo] = 0

    # 3. Mild despill on remaining border pixels with slight magenta cast
    trans = arr[:, :, 3] == 0
    border = (~trans) & _dilate4(trans)
    r = arr[:, :, 0].astype(np.int32)
    g = arr[:, :, 1].astype(np.int32)
    b = arr[:, :, 2].astype(np.int32)
    spill = border & (r > g + 20) & (b > g + 20) & (np.abs(r - b) <= 50)
    if spill.any():
        ys, xs = np.where(spill)
        for y, x in zip(ys, xs):
            rv, gv, bv = int(arr[y, x, 0]), int(arr[y, x, 1]), int(arr[y, x, 2])
            cap = min(255, gv + 18)
            arr[y, x, 0] = min(rv, cap)
            arr[y, x, 2] = min(bv, min(255, gv + 30))

    # Ensure strictly binary alpha and zero RGB on transparent pixels
    arr[arr[:, :, 3] < 128] = 0
    arr[arr[:, :, 3] >= 128, 3] = 255
    return Image.fromarray(arr, "RGBA")


def slice_sheet(path, cols, rows, count):
    """Slice a grid action strip into count keyed RGBA frames."""
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    assert w % cols == 0 and h % rows == 0, (
        f"{path.name}: size {im.size} not evenly divisible by {cols}x{rows}"
    )
    cw, ch = w // cols, h // rows
    frames = []
    for i in range(count):
        r_idx, c_idx = divmod(i, cols)
        cell = im.crop((c_idx * cw, r_idx * ch, (c_idx + 1) * cw, (r_idx + 1) * ch))
        keyed = key_out_magenta(cell)
        arr = np.array(keyed)
        fg = arr[:, :, 3] > 0
        if not fg.any():
            raise ValueError(f"{path.name} frame {i+1}: empty frame after keying")
        ys, xs = np.where(fg)
        y0, y1, x0, x1 = int(ys.min()), int(ys.max()), int(xs.min()), int(xs.max())
        if x0 == 0 or x1 == cw - 1 or y0 == 0 or y1 == ch - 1:
            raise ValueError(
                f"{path.name} frame {i+1}: sprite touches cell border "
                f"bbox=({x0},{y0})-({x1},{y1}) in {cw}x{ch}"
            )
        frames.append(keyed.crop((x0, y0, x1 + 1, y1 + 1)))
    return frames


def scale_and_anchor(cropped_rgba, scale, label):
    """Scale uniformly by scale, harden alpha, trim, and compute (ox, oy)."""
    nw = max(1, round(cropped_rgba.width * scale))
    nh = max(1, round(cropped_rgba.height * scale))
    resized = cropped_rgba.resize((nw, nh), Image.Resampling.LANCZOS)
    arr = np.array(resized)
    arr[arr[:, :, 3] < 120] = 0
    arr[arr[:, :, 3] >= 120, 3] = 255

    # Post-scale safety despill for any residual magenta pixel
    mag = _is_magenta_residual(arr)
    if mag.any():
        trans = arr[:, :, 3] == 0
        border_mag = mag & _dilate4(trans)
        arr[border_mag] = 0
        mag2 = _is_magenta_residual(arr)
        if mag2.any():
            ys, xs = np.where(mag2)
            for y, x in zip(ys, xs):
                gv = int(arr[y, x, 1])
                arr[y, x, 0] = min(int(arr[y, x, 0]), min(255, gv + 15))
                arr[y, x, 2] = min(int(arr[y, x, 2]), min(255, gv + 25))

    fg = arr[:, :, 3] > 0
    if not fg.any():
        raise ValueError(f"{label}: empty frame after scaling")
    ys, xs = np.where(fg)
    y0, y1, x0, x1 = int(ys.min()), int(ys.max()), int(xs.min()), int(xs.max())
    trimmed_arr = arr[y0 : y1 + 1, x0 : x1 + 1]
    trimmed = Image.fromarray(trimmed_arr, "RGBA")

    # ox: horizontal centroid of head/upper-body band (18%..48% of height) so tail doesn't skew center
    th, tw = trimmed_arr.shape[:2]
    band_a = int(round(th * 0.18))
    band_b = max(band_a + 1, int(round(th * 0.48)))
    band_mask = trimmed_arr[band_a:band_b, :, 3] > 0
    _, bxs = np.where(band_mask)
    if len(bxs) == 0:
        _, bxs = np.where(trimmed_arr[:, :, 3] > 0)
    ox = int(round(float(bxs.mean())))
    ox = max(0, min(tw - 1, ox))
    oy = th - BASELINE_PAD
    return trimmed, (ox, oy)


def decode_indexed_atlas(atlas_path, pal_path):
    """Decode an indexed R-channel atlas + 256x1 palette PNG back to RGBA Image."""
    atlas_arr = np.array(Image.open(atlas_path).convert("RGBA"))
    pal_arr = np.array(Image.open(pal_path).convert("RGBA"))[0]  # (256, 4)
    idx = atlas_arr[:, :, 0]
    alpha = atlas_arr[:, :, 3]
    out = pal_arr[idx].copy()
    out[alpha == 0] = 0
    return Image.fromarray(out, "RGBA")


def build_set(src_root, look, mode, manifest_key, out_name):
    set_dir = src_root / look / mode
    if not set_dir.is_dir():
        return None

    raw_by_key = {}
    present_files = []
    for act in ALL_ACTIONS:
        count, cols, rows, _, _, dir_mode = ACTION_SPECS[act]
        if dir_mode == "8dir":
            for d in DIR_NAMES:
                p = set_dir / f"{act}_{d}.png"
                if p.is_file():
                    present_files.append(p.name)
                    raw_by_key[(act, d)] = slice_sheet(p, cols, rows, count)
        elif dir_mode == "sit_all":
            p = set_dir / "sit_all.png"
            if p.is_file():
                present_files.append(p.name)
                sit_frames = slice_sheet(p, cols, rows, 8)
                for d_idx, d in enumerate(DIR_NAMES):
                    raw_by_key[("sit", d)] = [sit_frames[d_idx]]
        elif dir_mode == "4diag":
            for d in DIAG_DIRS:
                p = set_dir / f"{act}_{d}.png"
                if p.is_file():
                    present_files.append(p.name)
                    raw_by_key[(act, d)] = slice_sheet(p, cols, rows, count)

    if not raw_by_key:
        return None

    # Compute ONE uniform scale factor from standing idle frames (fallback: walk)
    stand_heights = [
        im.height
        for (act, _), flist in raw_by_key.items()
        if act == "idle"
        for im in flist
    ]
    if not stand_heights:
        stand_heights = [
            im.height
            for (act, _), flist in raw_by_key.items()
            if act == "walk"
            for im in flist
        ]
    stand_h = float(np.median(stand_heights))
    scale = TARGET_STAND_H / stand_h

    frames_rgba = []
    frame_meta = []
    id_map = {}

    for act in ALL_ACTIONS:
        _, _, _, _, _, dir_mode = ACTION_SPECS[act]
        dirs_iter = DIR_NAMES if dir_mode in ("8dir", "sit_all") else (DIAG_DIRS if dir_mode == "4diag" else ())
        for d in dirs_iter:
            if (act, d) not in raw_by_key:
                continue
            ids = []
            for fi, raw_im in enumerate(raw_by_key[(act, d)]):
                label = f"{out_name}:{act}_{d}[{fi+1}]"
                scaled_im, anchor = scale_and_anchor(raw_im, scale, label)
                ids.append(len(frames_rgba))
                frames_rgba.append((scaled_im, anchor))
                frame_meta.append({
                    "label": label,
                    "action": act,
                    "dir": d,
                    "frame_no": fi + 1,
                    "w": scaled_im.width,
                    "h": scaled_im.height,
                    "ox": anchor[0],
                    "oy": anchor[1],
                })
            id_map[(act, d)] = ids

    indexed_frames, pal_img = quantize_to_indexed_atlas(frames_rgba)
    atlas, packed_frames, unique_count = pack_sprite_atlas(indexed_frames, share_mirrors=False)

    def mk(seq):
        return [[f, FRAME_OFFSET[0], FRAME_OFFSET[1]] for f in seq]

    actions = {}
    for act in ALL_ACTIONS:
        _, _, _, play_order, delay_ms, dir_mode = ACTION_SPECS[act]
        dirs_out = []
        if dir_mode in ("8dir", "sit_all"):
            for d in DIR_NAMES:
                ids = id_map.get((act, d))
                dirs_out.append(mk([ids[i] for i in play_order]) if ids else [])
        elif dir_mode == "4diag":
            for d_idx in range(8):
                diag = DIR_TO_DIAG[d_idx]
                ids = id_map.get((act, diag))
                dirs_out.append(mk([ids[i] for i in play_order]) if ids else [])
        elif act == "freeze":
            for d_idx in range(8):
                diag = DIR_TO_DIAG[d_idx]
                ids = id_map.get(("hurt", diag))
                dirs_out.append(mk([ids[1]]) if ids and len(ids) >= 2 else [])
        elif act == "freeze2":
            for d_idx in range(8):
                diag = DIR_TO_DIAG[d_idx]
                ids = id_map.get(("ready", diag))
                dirs_out.append(mk([ids[0]]) if ids and len(ids) >= 1 else [])
        actions[act] = {"delay": delay_ms, "dirs": dirs_out, "sounds": {}}

    png_name = f"{out_name}.png"
    pal_name = f"{out_name}.pal.png"
    json_name = f"{out_name}.json"

    png_path = PARTS / png_name
    pal_path = PARTS / pal_name
    json_path = PARTS / json_name

    save_png(atlas, png_path)
    save_png(pal_img, pal_path)
    payload = {
        "image": png_name,
        "palette": pal_name,
        "palettes": 1,
        "frames": packed_frames,
        "actions": actions,
    }
    json_path.write_text(json.dumps(payload, separators=(",", ":")) + "\n", encoding="utf-8")

    verify_stats = run_auto_checks(png_path, pal_path, json_path, frame_meta)
    return {
        "manifest_key": manifest_key,
        "out_name": out_name,
        "json_rel": f"parts/{json_name}",
        "present_files": present_files,
        "stand_h_raw": stand_h,
        "scale": scale,
        "atlas_size": atlas.size,
        "frame_count": len(packed_frames),
        "unique_count": unique_count,
        "frame_meta": frame_meta,
        "verify": verify_stats,
    }


def run_auto_checks(png_path, pal_path, json_path, frame_meta):
    """Run all 指令 5 automatic checks; raise AssertionError with exact frame on failure."""
    meta = json.loads(json_path.read_text(encoding="utf-8"))
    atlas_im = Image.open(png_path).convert("RGBA")
    pal_im = Image.open(pal_path).convert("RGBA")
    aw, ah = atlas_im.size
    assert aw <= 4096 and ah <= 4096, f"Atlas exceeds 4096: {atlas_im.size}"
    assert pal_im.size == (256, 1), f"Palette size must be 256x1, got {pal_im.size}"

    pal_arr = np.array(pal_im)[0]
    assert pal_arr[0, 3] == 0, "Palette index 0 must be transparent"
    atlas_arr = np.array(atlas_im)
    used_indices = set(np.unique(atlas_arr[:, :, 0][atlas_arr[:, :, 3] > 0]).tolist())
    assert 0 not in used_indices, "Opaque pixel uses transparent index 0"
    assert len(used_indices) <= 254, f"Palette uses {len(used_indices)} > 254 colors"

    decoded_atlas = decode_indexed_atlas(png_path, pal_path)
    decoded_arr = np.array(decoded_atlas)

    frames = meta["frames"]
    for idx, fr in enumerate(frames):
        x, y, w, h, ox, oy = fr[:6]
        assert w > 0 and h > 0, f"Frame {idx} has zero size: {fr}"
        assert 0 <= x and 0 <= y and x + w <= aw and y + h <= ah, (
            f"Frame {idx} out of atlas bounds {atlas_im.size}: {fr}"
        )
        crop = decoded_arr[y : y + h, x : x + w]
        opaque = crop[:, :, 3] > 0
        assert opaque.any(), f"Frame {idx} ({frame_meta[idx]['label']}) is completely blank"
        mag = _is_magenta_residual(crop)
        assert not mag.any(), (
            f"Frame {idx} ({frame_meta[idx]['label']}) has {int(mag.sum())} magenta residual pixels"
        )
        assert (h - oy) == BASELINE_PAD, (
            f"Frame {idx} ({frame_meta[idx]['label']}) foot baseline h-oy={h-oy} != {BASELINE_PAD}"
        )

    iw_heights = [m["h"] for m in frame_meta if m["action"] in ("idle", "walk")]
    iw_min, iw_max = (min(iw_heights), max(iw_heights)) if iw_heights else (0, 0)
    assert (iw_max - iw_min) <= 2, (
        f"idle/walk height spread {iw_min}..{iw_max} ({iw_max - iw_min} px) exceeds 2 px"
    )

    assert list(meta["actions"].keys()) == list(ALL_ACTIONS), "Actions keys mismatch"
    for act, adata in meta["actions"].items():
        dirs = adata["dirs"]
        assert len(dirs) == 8, f"{act}: expected 8 dirs, got {len(dirs)}"
        expected_play_len = (
            1 if act in ("freeze", "freeze2") else len(ACTION_SPECS[act][3])
        )
        for d_idx, seq in enumerate(dirs):
            if len(seq) == 0:
                continue
            assert len(seq) == expected_play_len, (
                f"{act} dir {DIR_NAMES[d_idx]}: expected {expected_play_len} frames, got {len(seq)}"
            )
            for entry in seq:
                fidx = entry[0]
                assert 0 <= fidx < len(frames), f"{act} dir {d_idx}: invalid frame index {fidx}"

    return {
        "atlas_size": (aw, ah),
        "used_colors": len(used_indices),
        "idle_walk_h_range": (iw_min, iw_max),
        "magenta_residual_px": 0,
    }


def update_manifest(built_results):
    mpath = ASSETS / "manifest.json"
    manifest = json.loads(mpath.read_text(encoding="utf-8"))
    bodies = manifest["characters"]["bodies"]
    for res in built_results:
        bodies[res["manifest_key"]] = {
            "m": {"json": res["json_rel"], "palettes": 1},
            "f": {"json": res["json_rel"], "palettes": 1},
        }
    mpath.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def write_missing_report(src_root, out_path):
    expected = expected_source_files_for_set()
    lines = []
    total_expected = len(expected) * len(SETS)
    total_present = 0
    total_missing = 0
    lines.append("Chrono Walker (力力) 缺少來源圖清單")
    lines.append("=" * 50)
    per_set_summary = []
    for look, mode, mkey, out_name in SETS:
        set_dir = src_root / look / mode
        missing = []
        present = []
        for fn in expected:
            if (set_dir / fn).is_file():
                present.append(fn)
            else:
                missing.append(fn)
        total_present += len(present)
        total_missing += len(missing)
        per_set_summary.append((f"{look}/{mode}", out_name, len(present), len(missing), missing))

    lines.append(f"全部 8 套總計：應有 {total_expected} 張、已有 {total_present} 張、缺少 {total_missing} 張")
    lines.append("")
    for tag, out_name, pcnt, mcnt, missing in per_set_summary:
        lines.append(f"[{tag}] ({out_name})：已有 {pcnt}/{len(expected)} 張，缺 {mcnt} 張")
        if pcnt > 0:
            for fn in missing:
                lines.append(f"  - {tag}/{fn}")
        else:
            lines.append(f"  (整套 49 張尚未提供：{tag}/idle_*.png x8, walk_*.png x8, sit_all.png x1, pickup/ready/attack/attack2/attack3/cast/hurt/dead x4斜向)")
        lines.append("")

    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return {
        "total_expected": total_expected,
        "total_present": total_present,
        "total_missing": total_missing,
        "per_set": [(t, p, m) for t, _, p, m, _ in per_set_summary],
    }


def render_previews(out_name, preview_dir):
    """Render preview sheet, 1x/4x GIFs, and Noah + npc_lili size comparison from actual packed files."""
    preview_dir.mkdir(parents=True, exist_ok=True)
    json_path = PARTS / f"{out_name}.json"
    png_path = PARTS / f"{out_name}.png"
    pal_path = PARTS / f"{out_name}.pal.png"

    meta = json.loads(json_path.read_text(encoding="utf-8"))
    decoded = decode_indexed_atlas(png_path, pal_path)
    frames = meta["frames"]

    def get_frame_img(fidx):
        x, y, w, h, ox, oy = frames[fidx][:6]
        return decoded.crop((x, y, x + w, y + h)), (ox, oy)

    bg_col = (28, 32, 42, 255)
    grid_col = (52, 58, 74, 255)
    text_col = (235, 240, 250, 255)
    miss_col = (220, 120, 130, 255)
    ground_col = (90, 190, 140, 255)

    populated_acts = [a for a in ALL_ACTIONS if any(len(d) > 0 for d in meta["actions"][a]["dirs"])]
    cell_w, cell_h = 96, 104
    label_w = 135
    max_cols = max(
        max((len(d) for d in meta["actions"][a]["dirs"]), default=0)
        for a in populated_acts
    )
    row_specs = []
    for act in populated_acts:
        for d_idx, dname in enumerate(DIR_NAMES):
            seq = meta["actions"][act]["dirs"][d_idx]
            row_specs.append((act, dname.upper(), seq))

    header_h = 40
    row_heights = [cell_h if len(seq) > 0 else 22 for _, _, seq in row_specs]
    total_w = label_w + max_cols * cell_w + 16
    total_h = header_h + sum(row_heights) + 16

    sheet = Image.new("RGBA", (total_w, total_h), bg_col)
    draw = ImageDraw.Draw(sheet)
    draw.text(
        (12, 12),
        f"{out_name}  |  atlas={decoded.size[0]}x{decoded.size[1]}  frames={len(frames)}  (decoded from packed PNG+PAL+JSON)",
        fill=(180, 220, 255, 255),
    )

    cur_y = header_h
    for (act, dlabel, seq), rh in zip(row_specs, row_heights):
        draw.line([(0, cur_y), (total_w, cur_y)], fill=grid_col, width=1)
        if len(seq) == 0:
            draw.text((12, cur_y + 4), f"{act:7s} {dlabel:2s} : [MISSING]", fill=miss_col)
        else:
            draw.text((12, cur_y + 12), f"{act:7s} {dlabel:2s}", fill=text_col)
            draw.text((12, cur_y + 30), f"({len(seq)} frames)", fill=(160, 175, 195, 255))
            draw.text((12, cur_y + 46), f"delay={meta['actions'][act]['delay']}ms", fill=(160, 175, 195, 255))
            ground_y = cur_y + cell_h - 14
            draw.line([(label_w, ground_y), (total_w - 8, ground_y)], fill=ground_col, width=1)
            for ci, entry in enumerate(seq):
                fidx = entry[0]
                fim, (ox, oy) = get_frame_img(fidx)
                cx = label_w + ci * cell_w + cell_w // 2
                px = cx - ox
                py = (ground_y - BASELINE_PAD) - oy
                sheet.alpha_composite(fim, (px, py))
                draw.text((label_w + ci * cell_w + 4, cur_y + 4), f"#{ci+1} ({fim.width}x{fim.height})", fill=(170, 185, 205, 255))
        cur_y += rh

    preview_path = preview_dir / f"{out_name}_preview.png"
    sheet.save(preview_path)

    # 1x and 4x GIFs for idle, walk, attack, cast (SE dir = index 7)
    gif_paths = []
    for act in ("idle", "walk", "attack", "cast"):
        adata = meta["actions"][act]
        seq = adata["dirs"][7]
        if not seq:
            continue
        delay = adata["delay"]
        cw, ch = 104, 96
        anchor_x, anchor_y = cw // 2, ch - 12
        gif_frames_1x = []
        gif_frames_4x = []
        for entry in seq:
            fim, (ox, oy) = get_frame_img(entry[0])
            canvas = Image.new("RGBA", (cw, ch), (34, 38, 48, 255))
            cdraw = ImageDraw.Draw(canvas)
            cdraw.line([(0, anchor_y), (cw, anchor_y)], fill=(70, 120, 95, 255), width=1)
            px = anchor_x - ox
            py = (anchor_y - BASELINE_PAD) - oy
            canvas.alpha_composite(fim, (px, py))
            gif_frames_1x.append(canvas.convert("P", palette=Image.Palette.ADAPTIVE, colors=255))
            z4 = canvas.resize((cw * 4, ch * 4), Image.Resampling.NEAREST)
            gif_frames_4x.append(z4.convert("P", palette=Image.Palette.ADAPTIVE, colors=255))

        p1 = preview_dir / f"{act}_1x.gif"
        p4 = preview_dir / f"{act}_4x.gif"
        gif_frames_1x[0].save(p1, save_all=True, append_images=gif_frames_1x[1:], duration=delay, loop=0, disposal=2)
        gif_frames_4x[0].save(p4, save_all=True, append_images=gif_frames_4x[1:], duration=delay, loop=0, disposal=2)
        gif_paths.extend([p1, p4])

    # Actual size & foot baseline comparison: body_chrono_walker_1_m vs body_noah_m vs npc_lili
    noah_meta = json.loads((PARTS / "body_noah_m.json").read_text(encoding="utf-8"))
    noah_dec = decode_indexed_atlas(PARTS / noah_meta["image"], PARTS / noah_meta["palette"])

    lili_meta = json.loads((SPRITES / "npc_lili.json").read_text(encoding="utf-8"))
    lili_im = Image.open(SPRITES / lili_meta["image"]).convert("RGBA")

    def extract(im, meta_obj, act, d_idx, f_pos, is_part=True):
        entry = meta_obj["actions"][act]["dirs"][d_idx][f_pos]
        if is_part:
            fidx, dx, dy = entry
        else:
            fidx, dx, dy = entry, 0, 0
        x, y, w, h, ox, oy = meta_obj["frames"][fidx][:6]
        return im.crop((x, y, x + w, y + h)), (ox, oy, dx, dy, w, h)

    items = [
        ("Lili CW1 idle SE",   *extract(decoded, meta, "idle", 7, 0, True), True),
        ("Lili CW1 walk SE",   *extract(decoded, meta, "walk", 7, 0, True), True),
        ("Noah idle SE",       *extract(noah_dec, noah_meta, "idle", 7, 0, True), True),
        ("Noah walk SE",       *extract(noah_dec, noah_meta, "walk", 7, 0, True), True),
        ("npc_lili idle SE",   *extract(lili_im, lili_meta, "idle", 7, 0, False), False),
        ("npc_lili idle S",    *extract(lili_im, lili_meta, "idle", 0, 0, False), False),
    ]

    slot_w = 88
    comp_w = slot_w * len(items) + 20
    comp_h = 140
    ground_y = 104
    comp = Image.new("RGBA", (comp_w, comp_h), (28, 32, 42, 255))
    cdraw = ImageDraw.Draw(comp)
    cdraw.line([(0, ground_y), (comp_w, ground_y)], fill=(90, 220, 140, 255), width=1)
    cdraw.line([(0, ground_y - TARGET_STAND_H), (comp_w, ground_y - TARGET_STAND_H)], fill=(220, 170, 90, 160), width=1)

    for idx, (label, fim, (ox, oy, dx, dy, w, h), is_part) in enumerate(items):
        cx = 10 + idx * slot_w + slot_w // 2
        if is_part:
            px = cx + dx - ox
            py = (ground_y + 46) + dy - oy
        else:
            px = cx - ox
            py = ground_y - oy
        comp.alpha_composite(fim, (px, py))

    p_comp_1x = preview_dir / "size_compare_1x.png"
    comp.save(p_comp_1x)

    comp_4x = comp.resize((comp_w * 4, comp_h * 4), Image.Resampling.NEAREST)
    d4 = ImageDraw.Draw(comp_4x)
    d4.text((16, 12), "Actual Size & Foot Baseline Comparison (4x nearest)  |  Green = Ground Line  |  Gold = 74px Stand Height", fill=(220, 235, 255, 255))
    for idx, (label, fim, (ox, oy, dx, dy, w, h), is_part) in enumerate(items):
        cx4 = (10 + idx * slot_w + slot_w // 2) * 4
        y4 = ground_y * 4 + 14
        d4.text((cx4 - 140, y4), label, fill=(240, 245, 255, 255))
        d4.text((cx4 - 140, y4 + 18), f"{w}x{h}  ox={ox} oy={oy} dy={dy}", fill=(170, 190, 215, 255))

    p_comp_4x = preview_dir / "size_compare_4x.png"
    comp_4x.save(p_comp_4x)

    return {
        "preview": preview_path,
        "gifs": gif_paths,
        "size_compare_1x": p_comp_1x,
        "size_compare_4x": p_comp_4x,
    }


def main():
    parser = argparse.ArgumentParser(description="Build Chrono Walker (力力) body sprite atlases.")
    parser.add_argument("--src-dir", type=Path, default=DEFAULT_SRC, help="Root sprite-src/chrono_walker directory")
    parser.add_argument("--preview-dir", type=Path, default=None, help="Directory for preview PNGs, GIFs, and missing_sources.txt")
    parser.add_argument("--only", nargs="*", default=None, help="Optional manifest keys or out_names to build (default: all present sets)")
    args = parser.parse_args()

    only_set = set(args.only) if args.only else None
    built = []
    for look, mode, mkey, out_name in SETS:
        if only_set is not None and mkey not in only_set and out_name not in only_set:
            continue
        res = build_set(args.src_dir, look, mode, mkey, out_name)
        if res is not None:
            built.append(res)
            v = res["verify"]
            print(
                f"Built {out_name}: frames={res['frame_count']} (unique={res['unique_count']}), "
                f"atlas={v['atlas_size']}, colors={v['used_colors']}/254, "
                f"scale={res['scale']:.5f} (raw_stand={res['stand_h_raw']:.1f}), "
                f"idle+walk_h={v['idle_walk_h_range']}, magenta_residual={v['magenta_residual_px']}"
            )

    if not built:
        raise SystemExit(f"No source sprites found under {args.src_dir}")

    update_manifest(built)
    print(f"Updated manifest.json with {len(built)} set(s): {[r['manifest_key'] for r in built]}")

    if args.preview_dir is not None:
        args.preview_dir.mkdir(parents=True, exist_ok=True)
        miss = write_missing_report(args.src_dir, args.preview_dir / "missing_sources.txt")
        print(
            f"Missing report: {miss['total_present']}/{miss['total_expected']} present, "
            f"{miss['total_missing']} missing -> {args.preview_dir / 'missing_sources.txt'}"
        )
        for res in built:
            pinfo = render_previews(res["out_name"], args.preview_dir)
            print(f"Previews saved for {res['out_name']}: {pinfo['preview']}")


if __name__ == "__main__":
    main()
