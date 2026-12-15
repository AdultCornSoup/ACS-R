#!/usr/bin/env python3
"""Build the 力力 (husky) town NPC sheet from a 6x4 source sheet.

Usage: python3 scripts/build-lili-npc.py path/to/lili_sheet_source.png

Rows of the source: front (south), back (north), facing left (west),
facing right (east). Each row has six idle frames. The source already has a
transparent background; any leftover near-white pixels connected to a frame's
border are flood-filled away so the dog's cream fur is kept.
"""
import json, sys
from collections import deque
from pathlib import Path
from PIL import Image

SCALE = 0.38          # ~90 px tall, a little shorter than the human NPCs
DELAY = 160           # ms per idle frame
COLORS = 64           # keeps the sheet small enough for the startup pack budget
# The plaza shows him facing front, so that row keeps all six frames; the
# back and side rows keep every other frame.
KEEP = [range(6), range(0, 6, 2), range(0, 6, 2), range(0, 6, 2)]
ROOT = Path(__file__).resolve().parent.parent / "ro-survivors-frontend-2026-12-02" / "assets" / "sprites"


def bands(mask_line, length):
    out, start = [], None
    for i in range(length + 1):
        filled = i < length and mask_line(i)
        if filled and start is None:
            start = i
        if not filled and start is not None:
            out.append((start, i - 1))
            start = None
    return out


def clear_edge_white(img):
    px = img.load()
    w, h = img.size
    seen = set()
    queue = deque([(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)])
    while queue:
        x, y = queue.popleft()
        if (x, y) in seen or not (0 <= x < w and 0 <= y < h):
            continue
        seen.add((x, y))
        r, g, b, a = px[x, y]
        if a < 40 or min(r, g, b) > 238:
            px[x, y] = (0, 0, 0, 0)
            queue.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    return img


def main(source):
    sheet = Image.open(source).convert("RGBA")
    w, h = sheet.size
    alpha = sheet.getchannel("A").point(lambda v: 255 if v > 128 else 0)
    ap = alpha.load()
    row_has = [any(ap[x, y] for x in range(w)) for y in range(h)]
    col_has = [any(ap[x, y] for y in range(h)) for x in range(w)]
    rows = [b for b in bands(lambda i: row_has[i], h) if b[1] - b[0] > 40]
    cols = [b for b in bands(lambda i: col_has[i], w) if b[1] - b[0] > 40]
    assert len(rows) == 4 and len(cols) == 6, (rows, cols)
    frames, placed = [], []
    for keep, (y0, y1) in zip(KEEP, rows):
        row = []
        for x0, x1 in (cols[i] for i in keep):
            cell = clear_edge_white(sheet.crop((x0, y0, x1 + 1, y1 + 1)))
            box = cell.getbbox()
            cell = cell.crop(box)
            # Anchor: centre of the column band, bottom of the row band, so the
            # dog keeps the small bob and sway it has in the source.
            ax = (x0 + x1) / 2 - (x0 + box[0])
            ay = (y1 + 1) - (y0 + box[1])
            nw, nh = max(1, round(cell.width * SCALE)), max(1, round(cell.height * SCALE))
            row.append((cell.resize((nw, nh), Image.LANCZOS), ax * SCALE, ay * SCALE))
        placed.append(row)
    total = sum(f[0].width + 1 for r in placed for f in r)
    height = max(f[0].height for r in placed for f in r)
    out = Image.new("RGBA", (total, height))
    x = 0
    index = []
    for r in placed:
        ids = []
        for img, ax, ay in r:
            out.paste(img, (x, 0))
            frames.append([x, 0, img.width, img.height, round(ax), round(ay)])
            ids.append(len(frames) - 1)
            x += img.width + 1
        index.append(ids)
    front, back, left, right = index
    # RO directions: 0 S, 1 SW, 2 W, 3 NW, 4 N, 5 NE, 6 E, 7 SE.
    dirs = [front, left, left, back, back, back, right, right]
    data = {"image": "npc_lili.png", "frames": frames,
            "actions": {"idle": {"delay": DELAY, "dirs": dirs, "sounds": {}}}}
    # Indexed colours with alpha, like the extracted RO sprites; about 18 KB.
    out = out.quantize(colors=COLORS, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    out.save(ROOT / "npc_lili.png", optimize=True)
    (ROOT / "npc_lili.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(out.size, len(frames), "frames")


if __name__ == "__main__":
    main(sys.argv[1])
