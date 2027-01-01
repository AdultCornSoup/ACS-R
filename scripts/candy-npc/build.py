#!/usr/bin/env python3
"""Turn an eight-view character picture into a 糖果王國 town NPC sheet.

    python3 scripts/candy-npc/build.py                 # previews only, in test-results/candy-npc/
    python3 scripts/candy-npc/build.py --write         # also writes the sheets npcs.json assigns

The pictures live in assets-src/candy-npc/<id>.webp: two rows of four, transparent,
front, front-right, right, back-right / back, back-left, left, front-left.
npcs.json says which game sheet each character replaces ("sheet": null = not used yet).

What the style pass does (docs/plush-art-style.md has the reasons):
  - every character is resampled to the same art pixel, about 90 px tall like 力力;
  - the source outline is taken off and redrawn exactly 1 px wide, in a dark shade of
    the main colour (never black), props keep their own hue;
  - near-black cloth and feathers move to a soft plum, colours lean towards cream;
  - a light from above, a darker lower edge and faint fur strokes;
  - every pixel is fully opaque or fully clear.
"""
import argparse, colorsys, json
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets-src/candy-npc"
OUT = ROOT / "ro-survivors-frontend-2026-12-02/assets/sprites"
CONFIG = json.loads((Path(__file__).parent / "npcs.json").read_text("utf8"))
HEIGHT = 90
COLORS = 56
VIEWS = ["front", "front-right", "right", "back-right", "back", "back-left", "left", "front-left"]
# The game counts clockwise from south as seen on screen: S SW W NW N NE E SE.
DIRS = ["front", "front-left", "left", "back-left", "back", "back-right", "right", "front-right"]
LUMA = np.array([.299, .587, .114])


def views(path):
    a = np.array(Image.open(path).convert("RGBA"))
    small = cv2.resize((a[..., 3] > 128).astype(np.uint8), None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)
    lab, _ = nd.label(cv2.dilate(small, np.ones((3, 3))))
    found = [(i + 1, o) for i, o in enumerate(nd.find_objects(lab)) if o[0].stop - o[0].start > 90]
    if len(found) != 8:
        raise SystemExit(f"{path.name}: found {len(found)} figures, expected 8")
    found.sort(key=lambda f: (f[1][0].start * 4 > a.shape[0] / 2 - 60, f[1][1].start))
    out = []
    for i, (y, x) in found:
        y0, x0 = max(0, y.start * 4 - 8), max(0, x.start * 4 - 8)
        crop = a[y0:y.stop * 4 + 8, x0:x.stop * 4 + 8].copy()
        own = cv2.resize((lab[y0 // 4:y.stop + 3, x0 // 4:x.stop + 3] == i).astype(np.uint8),
                         (crop.shape[1], crop.shape[0]), interpolation=cv2.INTER_NEAREST)
        crop[own == 0] = 0
        out.append(crop)
    return out


def luma(c):
    return np.asarray(c, float) @ LUMA


def with_luma(rgb, target, sat=None):
    """Same hue, another brightness."""
    h, l, s = colorsys.rgb_to_hls(*(np.clip(rgb, 0, 255) / 255))
    s = s if sat is None else sat
    lo, hi = 0., 1.
    for _ in range(18):
        mid = (lo + hi) / 2
        if luma(np.array(colorsys.hls_to_rgb(h, mid, s)) * 255) < target: lo = mid
        else: hi = mid
    return np.array(colorsys.hls_to_rgb(h, lo, s)) * 255


def hex_rgb(s):
    return np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], float)


def resample(fig, scale, detail=9):
    """Area resampling that keeps thin dark lines (mouths, stitches, seams)."""
    rgb, al = fig[..., :3].astype(np.float32), fig[..., 3]
    mask = al > 128
    # Smooth the source's own coarse stair steps before cutting new ones.
    soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 3.2) > .5
    lum = rgb @ LUMA.astype(np.float32)
    depth = cv2.distanceTransform(soft.astype(np.uint8), cv2.DIST_L2, 5)
    # The painted outline: near the edge and clearly darker than the brightest paint beside it.
    beside = cv2.dilate(cv2.GaussianBlur(np.where(mask, lum, 0), (0, 0), 1.5), np.ones((19, 19), np.uint8))
    line = (depth <= 14) & (lum < beside - 24) | ~mask
    fill = nd.distance_transform_edt(line, return_distances=False, return_indices=True)
    body = rgb[fill[0], fill[1]]
    h, w = mask.shape
    size = (max(1, round(w * scale)), max(1, round(h * scale)))
    area = lambda x: cv2.resize(x.astype(np.float32), size, interpolation=cv2.INTER_AREA)
    cover = area(soft)
    base = area(body * soft[..., None]) / np.maximum(cover, 1e-3)[..., None]
    # Inner lines: where at least 40% of the cell is much darker than its surroundings, use the line.
    blum = body @ LUMA.astype(np.float32)
    dark = soft & (blum < cv2.GaussianBlur(blum, (0, 0), 14) - 16)
    dc = area(dark)
    dcol = area(body * dark[..., None]) / np.maximum(dc, 1e-3)[..., None]
    lcol = area(body * (soft & ~dark)[..., None]) / np.maximum(area(soft & ~dark), 1e-3)[..., None]
    share = dc / np.maximum(cover, 1e-3)
    base = np.where((share > .4)[..., None], dcol, np.where((share > .12)[..., None], lcol * .8 + base * .2, base))
    # Thin light details (a scar, a gold chain) the same way.
    bright = soft & (depth > 14) & (blum > cv2.GaussianBlur(blum, (0, 0), 14) + detail)
    wide = cv2.morphologyEx(bright.astype(np.uint8), cv2.MORPH_OPEN, np.ones((15, 15), np.uint8)) > 0
    thin = bright & ~cv2.dilate(wide.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    tc = area(thin)
    tcol = area(body * thin[..., None]) / np.maximum(tc, 1e-3)[..., None]
    base = np.where(((tc / np.maximum(cover, 1e-3) > .36) & (tc > dc * .8))[..., None], tcol, base)
    edge = area(rgb * (line & mask)[..., None]) / np.maximum(area(line & mask), 1e-3)[..., None]
    edge_ok = area(line & mask) > .08
    return base, cover > .5, edge, edge_ok


def outline_of(mask):
    return mask & ~nd.binary_erosion(mask, nd.generate_binary_structure(2, 1), border_value=0)


def style(base, mask, edge, edge_ok, cfg, seed):
    c = base.astype(float).copy()
    lum = c @ LUMA
    sat = c.max(-1) - c.min(-1)
    # Black cloth and feathers become plum. Faces keep their deep eye colour.
    if cfg.get("dark"):
        tone = hex_rgb(cfg["dark"])
        k = np.clip((112 - lum) / 34, 0, 1) * np.clip((46 - sat) / 18, 0, 1)
        shade = np.clip(.60 + lum / 128, .7, 1.45)[..., None]
        c = c * (1 - k[..., None]) + tone * shade * k[..., None]
        lum = c @ LUMA
    # A little less saturated, highlights towards cream, shadows towards rose-violet.
    g = (c @ LUMA)[..., None]
    c = g + (c - g) * .93
    hi = np.clip((g - 170) / 85, 0, 1) * .16
    c = c * (1 - hi) + np.array([255, 240, 226]) * hi
    lo = np.clip((120 - g) / 90, 0, 1) * .07
    c = c * (1 - lo) + np.array([98, 62, 112]) * lo
    # Light from above, darker towards the lower edge.
    ys, xs = np.nonzero(mask)
    t = (np.arange(mask.shape[0]) - ys.min()) / max(1, np.ptp(ys))
    depth = nd.distance_transform_edt(np.pad(mask, 1))[1:-1, 1:-1]
    below = nd.distance_transform_edt(np.pad(np.where(np.roll(mask, -4, 0), mask, False), 1))[1:-1, 1:-1]
    light = 1.03 - .07 * t[:, None] - .09 * np.exp(-np.minimum(depth, below + 1) / 1.6)
    # Faint fur: short vertical strokes, only on flat areas so faces and trims stay clean.
    rng = np.random.default_rng(seed)
    fur = nd.gaussian_filter(rng.normal(size=mask.shape), (1.15, .45)); fur /= fur.std()
    l2 = c @ LUMA
    flat = np.exp(-(nd.maximum_filter(l2, 3) - nd.minimum_filter(l2, 3)) / 12)
    c = c * light[..., None] * (1 + cfg.get("fur", .022) * np.clip(fur, -2, 2) * flat)[..., None]
    # Outline.
    ring = outline_of(mask)
    main = hex_rgb(cfg["outline"])
    src = hex_rgb(cfg["sourceOutline"])
    fill = nd.distance_transform_edt(~edge_ok, return_distances=False, return_indices=True)
    e = edge[fill[0], fill[1]]
    floor = min(luma(main), 84)
    for y, x in zip(*np.nonzero(ring)):
        col = e[y, x]
        chroma = lambda v: (v - luma(v)) / (luma(v) + 40)
        if np.abs(chroma(col) - chroma(src)).max() < .17:
            c[y, x] = main
        else:
            c[y, x] = with_luma(col, np.clip(luma(col), floor, 104))
    return np.clip(c, 0, 255), ring


def main_():
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--out", default=str(ROOT / "test-results/candy-npc"))
    args = ap.parse_args()
    out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
    for cid, cfg in CONFIG["characters"].items():
        if args.ids and cid not in args.ids: continue
        figs = dict(zip(VIEWS, views(SRC / f"{cid}.webp")))
        front = figs["front"]
        rows = np.nonzero((front[..., 3] > 128).any(1))[0]
        scale = cfg.get("height", HEIGHT) / (rows[-1] - rows[0] + 1)
        art = []
        for n, name in enumerate(DIRS):
            base, mask, edge, ok = resample(figs[name], scale, cfg.get("detail", 9))
            lab, k = nd.label(mask, np.ones((3, 3)))
            if k > 1:   # crumbs left by the cut
                size = nd.sum(mask, lab, range(1, k + 1))
                mask = np.isin(lab, [i + 1 for i, s in enumerate(size) if s >= 12])
            c, ring = style(base, mask, edge, ok, cfg, n + 7)
            ys, xs = np.nonzero(mask)
            box = np.s_[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
            # Fine marks that a 90 px figure cannot hold on its own, as fractions of the figure.
            for x0, y0, x1, y1 in cfg.get("marks", {}).get(name, []):
                h, w = np.ptp(ys), np.ptp(xs)
                n = round(max(abs(x1 - x0) * w, abs(y1 - y0) * h)) + 1
                for t in np.linspace(0, 1, n):
                    py, px = ys.min() + round((y0 + (y1 - y0) * t) * h), xs.min() + round((x0 + (x1 - x0) * t) * w)
                    if c[py, px] @ LUMA > 120:
                        c[py, px] = hex_rgb(cfg["markColor"])
            # The feet stand on the shadow: centre of the lowest rows.
            feet = np.nonzero(mask[ys.max() - 7:ys.max() + 1].any(0))[0]
            rgba = np.dstack([np.rint(c), mask * 255]).astype(np.uint8)
            rgba[~mask] = 0
            art.append((rgba[box], int(round((feet.min() + feet.max()) / 2) - xs.min())))
        # Breathing: the part above the belly sinks one pixel, the feet stay.
        frames = []
        for rgba, ax in art:
            h = rgba.shape[0]
            cut = round(h * .78)
            frames += [(rgba, ax, h), (np.delete(rgba, cut, 0), ax, h - 1)]
        width = sum(f[0].shape[1] + 1 for f in frames)
        sheet = np.zeros((max(f[2] for f in frames), width, 4), np.uint8)
        meta, x = [], 0
        for rgba, ax, h in frames:
            w = rgba.shape[1]
            sheet[:h, x:x + w] = rgba
            meta.append([x, 0, w, h, ax, h])
            x += w + 1
        im = Image.fromarray(sheet)
        rgb = Image.new("RGB", im.size, (255, 0, 255)); rgb.paste(im, mask=im.getchannel("A"))
        # Small accents (a heart, blush) count for more than their area, or fur would take every colour.
        px = sheet[sheet[..., 3] > 0][:, :3]
        _, group, count = np.unique(px // 20, axis=0, return_inverse=True, return_counts=True)
        group = group.ravel()
        step = np.maximum(1, (count ** .55 / 1.5).astype(int))
        order = np.argsort(group, kind="stable")
        rank = np.arange(len(px)) - np.repeat(np.cumsum(count) - count, count)
        opaque = Image.fromarray(px[order][rank % step[group[order]] == 0][None].copy())
        pal = opaque.quantize(COLORS, method=Image.Quantize.MEDIANCUT, kmeans=3, dither=Image.Dither.NONE)
        idx = np.array(rgb.quantize(palette=pal, dither=Image.Dither.NONE)) + 1
        idx[sheet[..., 3] == 0] = 0
        final = Image.fromarray(idx.astype(np.uint8), "P")
        final.putpalette([0, 0, 0] + pal.getpalette()[:COLORS * 3])
        name = cfg.get("sheet") or f"npc_candy_{cid}"
        data = {"image": Path(name).name + ".png", "frames": meta, "actions": {"idle": {"delay": 700,
                "dirs": [[2 * d, 2 * d + 1] for d in range(8)], "sounds": {}}}}
        targets = [out / Path(name).name] + ([OUT / name] if args.write and cfg.get("sheet") else [])
        for t in targets:
            final.save(f"{t}.png", transparency=0, optimize=False, compress_level=9)
            Path(f"{t}.json").write_text(json.dumps(data, separators=(",", ":")))
        print(f"{cid:10} -> {name:18} {final.size[0]}x{final.size[1]} {Path(f'{targets[0]}.png').stat().st_size} bytes")


if __name__ == "__main__":
    main_()
