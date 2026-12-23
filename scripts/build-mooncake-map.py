"""Build the flat 消滅月餅怪大作戰 arena whose ground is the purple meadow picture, painted once.

The picture is not tileable, so every ground tile takes its own piece of the
picture: tile (x, z) maps to u = x / width and v = z / height of one atlas that
holds the picture once (with a small padded border so filtering never samples
past the edge). The whole floor is flat and walkable.

Usage: python3 scripts/build-mooncake-map.py [scene.webp]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "ro-survivors-frontend-2026-12-02"
MAP_ID = "mooncake_grove"
SOURCE = ROOT / "assets-src" / "mooncake" / "mooncake_scene.webp"
TILES = 48          # ground tiles per side
PAD = 4             # atlas border in pixels, repeats the edge pixels
ATLAS = 1254        # picture size inside the atlas


def build(source=SOURCE):
    dest = GAME / "assets" / "maps" / MAP_ID
    dest.mkdir(parents=True, exist_ok=True)
    picture = Image.open(source).convert("RGB").resize((ATLAS, ATLAS), Image.Resampling.LANCZOS)
    size = ATLAS + 2 * PAD
    atlas = Image.new("RGB", (size, size))
    atlas.paste(picture, (PAD, PAD))
    # Pad the border by repeating edge pixels.
    px = np.asarray(atlas).copy()
    px[:PAD, :] = px[PAD:PAD + 1, :]
    px[-PAD:, :] = px[-PAD - 1:-PAD, :]
    px[:, :PAD] = px[:, PAD:PAD + 1]
    px[:, -PAD:] = px[:, -PAD - 1:-PAD]
    atlas = Image.fromarray(px).quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
    atlas.save(dest / "atlas.png", optimize=True)

    n = TILES
    cells = np.zeros((n, n, 8), dtype="<f4")
    lo, hi = PAD / size, (PAD + ATLAS) / size
    span = hi - lo
    for z in range(n):
        for x in range(n):
            u0, u1 = lo + span * x / n, lo + span * (x + 1) / n
            v0, v1 = lo + span * z / n, lo + span * (z + 1) / n
            cells[z, x] = [u0, v0, u1, v0, u0, v1, u1, v1]
    cells.tofile(dest / "cells.bin")
    np.zeros((n, n, 4), dtype="<f4").tofile(dest / "heights.bin")
    np.zeros((2 * n, 2 * n, 4), dtype="<f4").tofile(dest / "altitude.bin")
    np.ones((2 * n, 2 * n), dtype="u1").tofile(dest / "walk.bin")
    (dest / "walls.bin").write_bytes(b"")

    light_size = n * 6
    Image.new("L", (light_size, light_size), 255).save(dest / "shadow.png", optimize=True)
    Image.new("RGB", (light_size, light_size), (0, 0, 0)).save(dest / "light.png", optimize=True)
    picture.resize((192, 192), Image.Resampling.LANCZOS).save(dest / "minimap.png", optimize=True)

    meta = {
        "name": MAP_ID, "source": "mooncake scene picture",
        "collision": {"file": "walk.bin", "w": 2 * n, "h": 2 * n},
        "altitude": {"file": "altitude.bin", "w": 2 * n, "h": 2 * n},
        "width": n, "height": n, "zoom": 10.0, "lightmapCell": 6,
        "atlas": "atlas.png", "cells": "cells.bin", "heights": "heights.bin", "walls": "walls.bin",
        "shadow": "shadow.png", "light": "light.png", "minimap": "minimap.png",
        "warps": [], "start": [n, n], "fires": [],
    }
    (dest / "map.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")

    manifest_path = GAME / "assets" / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf8"))
    if manifest["maps"].get(MAP_ID) != f"maps/{MAP_ID}/map.json":
        manifest["maps"][MAP_ID] = f"maps/{MAP_ID}/map.json"
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    total = sum(p.stat().st_size for p in dest.iterdir())
    print(f"{MAP_ID}: {n}x{n} tiles, {total} bytes")


if __name__ == "__main__":
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else SOURCE)
