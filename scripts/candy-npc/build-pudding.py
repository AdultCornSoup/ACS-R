#!/usr/bin/env python3
"""Pack 布丁熊, the 塔之守護者, into two game sheets.

npc_tower holds the breathing idle, which ships with the opening download like every
plaza NPC. tower_bear_run holds the eight-way run, four times larger, and is fetched
only once the player stands in the plaza.

    python3 scripts/candy-npc/build-pudding.py            # preview only, in test-results/candy-npc/
    python3 scripts/candy-npc/build-pudding.py --write    # also writes the game sheets

Standing comes from assets-src/candy-npc/pudding.webp through the same style pass as the
other town NPCs (build.py). The run frames in assets-src/pudding-bear/run_atlas.png are
approved art at game size and are copied pixel for pixel: 8 rows in the game's direction
order, 8 cells of 96x100 each, feet on row 95, centred on x 48.
"""
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
import build as town

ROOT = town.ROOT
RUN = ROOT / "assets-src/pudding-bear/run_atlas.png"
CFG = {"outline": "#8a5442", "sourceOutline": "#a3725e", "fur": .006}
CELL, ANCHOR = (96, 100), (48, 96)
# The approved run draws the small mouth by hand; 90 px cannot hold it on its own.
MOUTH = ["x..x..x", ".xx.xx."]
RUN_DELAY, IDLE_DELAY = 95, 700
WIDTH = 1024


def run_frames():
    atlas = np.array(Image.open(RUN).convert("RGBA"))
    w, h = CELL
    return [[atlas[r * h:r * h + h, c * w:c * w + w] for c in range(8)] for r in range(8)]


def draw_mouth(art, palette):
    """Replace the blurred mouth between chin and eyes with the run's own."""
    inside = nd.binary_erosion(art[..., 3] > 0, iterations=4)
    dark = inside & (art[..., :3] @ town.LUMA < 222)
    dark[:37] = dark[42:] = False
    ys, xs = np.nonzero(dark)
    middle = np.abs(xs - np.median(xs)) < 7
    cy, cx = int(ys[middle].min()), round((xs[middle].min() + xs[middle].max()) / 2)
    art[cy - 1:cy + 3, cx - 4:cx + 5, :3] = art[cy + 3, cx, :3]
    ink = palette[((palette - [112, 72, 62]) ** 2).sum(-1).argmin()]
    for j, row in enumerate(MOUTH):
        for i, mark in enumerate(row):
            if mark == "x":
                art[cy + j, cx - 3 + i, :3] = ink


def idle_frames(palette):
    figs = dict(zip(town.VIEWS, town.views(town.SRC / "pudding.webp")))
    rows = np.nonzero((figs["front"][..., 3] > 128).any(1))[0]
    scale = town.HEIGHT / (rows[-1] - rows[0] + 1)
    out = []
    for n, view in enumerate(town.DIRS):
        base, mask, edge, ok = town.resample(figs[view], scale)
        lab, k = nd.label(mask, np.ones((3, 3)))
        if k > 1:
            size = np.bincount(lab.ravel())
            mask &= size[lab] >= 12
        c, _ = town.style(base, mask, edge, ok, CFG, n + 7)
        # The run's own colours, so nothing flickers when he sets off.
        near = ((c[:, :, None] - palette[None, None]) ** 2).sum(-1).argmin(-1)
        rgba = np.dstack([palette[near], mask * 255]).astype(np.uint8)
        rgba[~mask] = 0
        ys, xs = np.nonzero(mask)
        feet = np.nonzero(mask[ys.max() - 7:ys.max() + 1].any(0))[0]
        rgba, ax = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1], round((feet.min() + feet.max()) / 2) - xs.min()
        rgba = rgba.copy()
        if view.startswith("front"):
            draw_mouth(rgba, palette)
        h = rgba.shape[0]
        # Breathing: the part above the belly sinks one pixel, the feet stay.
        out.append([(rgba, int(ax), h), (np.delete(rgba, round(h * .78), 0), int(ax), h - 1)])
    return out


def trim(cell):
    ys, xs = np.nonzero(cell[..., 3])
    x, y = int(xs.min()), int(ys.min())
    return cell[y:ys.max() + 1, x:xs.max() + 1], ANCHOR[0] - x, ANCHOR[1] - y


def build():
    run = run_frames()
    # Both sheets share the run's palette.
    solid = np.concatenate([c[c[..., 3] > 0][:, :3] for row in run for c in row])
    palette = np.unique(solid, axis=0)
    return {"npc_tower": pack("npc_tower", "idle", IDLE_DELAY, idle_frames(palette.astype(float)), palette),
            "tower_bear_run": pack("tower_bear_run", "walk", RUN_DELAY, [[trim(c) for c in row] for row in run], palette)}


def pack(name, action, delay, rows, palette):
    frames, dirs = [], []
    for row in rows:
        dirs.append(list(range(len(frames), len(frames) + len(row))))
        frames += row
    x = y = high = 0
    meta = []
    for art, ax, ay in frames:
        h, w = art.shape[:2]
        if x + w > WIDTH:
            x, y, high = 0, y + high + 1, 0
        meta.append([x, y, w, h, ax, ay])
        x, high = x + w + 1, max(high, h)
    colours = {tuple(c): i + 1 for i, c in enumerate(palette.tolist())}
    sheet = np.zeros((y + high, WIDTH), np.uint8)
    for (art, _, _), (fx, fy, w, h, _, _) in zip(frames, meta):
        for j, i in zip(*np.nonzero(art[..., 3])):
            sheet[fy + j, fx + i] = colours[tuple(art[j, i, :3].tolist())]
    image = Image.fromarray(sheet, "P")
    image.putpalette([0, 0, 0] + palette.ravel().tolist())
    return image, {"image": name + ".png", "frames": meta,
                   "actions": {action: {"delay": delay, "dirs": dirs, "sounds": {}}}}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()
    preview = ROOT / "test-results/candy-npc"
    preview.mkdir(parents=True, exist_ok=True)
    for name, (image, data) in build().items():
        for target in [preview] + ([town.OUT] if args.write else []):
            image.save(target / f"{name}.png", transparency=0, optimize=False, compress_level=9)
            (target / f"{name}.json").write_text(json.dumps(data, separators=(",", ":")))
        print(name, image.size, len(data["frames"]), "frames", (preview / f"{name}.png").stat().st_size, "bytes")
