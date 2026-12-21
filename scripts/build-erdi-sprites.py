#!/usr/bin/env python3
"""Build the 兔二弟 sheets and egg icon from the source art.

Usage: python3 scripts/build-erdi-sprites.py path/to/erdi_source_folder

Sources (1254x1254 RGBA): erdi_lying.png (plaza NPC and the fallen boss),
erdi_lying_back.png (the plaza NPC seen from behind: the "back" action, shown
when the camera is turned round),
erdi_battle_1..3.png (boss stance), erdi_pet_{front,back,left,right}.png
(2 rows x 4 columns of walk frames) and erdi_egg.png (pet egg).

Faint pixels (alpha < 90, including the light haze behind the left-facing
pet sheet) are cleared and the egg loses its blue drop shadow.
"""
import json, sys
from pathlib import Path
from PIL import Image

FRONT = Path(__file__).resolve().parent.parent / "ro-survivors-frontend-2026-12-02" / "assets"
SPRITES, ITEMS = FRONT / "sprites", FRONT / "items"
EGG_ID = 9152
BOSS_HEIGHT = 150     # the trial boss towers over the ~100 px player
NPC_WIDTH = 132       # plaza NPC lying down, about as wide as the other NPCs
PET_HEIGHT = 42       # half a player character (~84 px on screen), as asked
COLORS = 64


def clean(img, cut=90):
    img = img.convert("RGBA")
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if a < cut:
                px[x, y] = (0, 0, 0, 0)
    return img


def fit(img, scale):
    box = img.getbbox()
    img = img.crop(box)
    return img.resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.LANCZOS)


def pack(frames, name, actions):
    """frames: list of (image, anchorX, anchorY); writes name.png / name.json."""
    width = sum(f[0].width + 1 for f in frames)
    height = max(f[0].height for f in frames)
    out = Image.new("RGBA", (width, height))
    rects, x = [], 0
    for img, ax, ay in frames:
        out.paste(img, (x, 0))
        rects.append([x, 0, img.width, img.height, round(ax), round(ay)])
        x += img.width + 1
    out = out.quantize(colors=COLORS, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    out.save(SPRITES / f"{name}.png", optimize=True)
    data = {"image": f"{name}.png", "frames": rects, "actions": actions}
    (SPRITES / f"{name}.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(name, out.size, len(rects), "frames")


def same(ids, delay):
    return {"delay": delay, "dirs": [list(ids) for _ in range(8)], "sounds": {}}


def main(src):
    src = Path(src)
    lying = clean(Image.open(src / "erdi_lying.png"))
    battle = [clean(Image.open(src / f"erdi_battle_{i}.png")) for i in (1, 2, 3)]

    # Plaza NPC: the lying pose, feet (bottom centre) on the spot.
    npc_scale = NPC_WIDTH / lying.crop(lying.getbbox()).width
    npc = fit(lying, npc_scale)
    # The back view, drawn at the same size on the same canvas: same scale and
    # anchor, so it sits on the same spot of the flower bed.
    back = fit(clean(Image.open(src / "erdi_lying_back.png")), npc_scale)
    # Every engine action is the front frame: the trial boss is reskinned to it
    # when he falls. Only the plaza uses "back" (standalone-erdi.js).
    lie = same([0], 1000)
    pack([(npc, npc.width / 2, npc.height - 4), (back, back.width / 2, back.height - 4)], "npc_erdi",
         {"idle": lie, "walk": lie, "attack": lie, "hurt": lie, "die": lie, "back": same([1], 1000)})

    # Trial boss: three stance frames; "die" is the lying pose at the same scale.
    scale = BOSS_HEIGHT / max(b.crop(b.getbbox()).height for b in battle)
    frames = [fit(b, scale) for b in battle] + [fit(lying, scale)]
    placed = [(f, f.width / 2, f.height - 6) for f in frames]
    pack(placed, "erdi", {
        "idle": same([0, 1, 2, 1], 220), "walk": same([0, 1, 2, 1], 180),
        "attack": same([2, 1, 2], 140), "hurt": same([1, 0], 150), "die": same([3], 1000)})

    # Pet: 4 directions x 8 frames; idle uses the two neutral frames.
    order, frames = ["front", "back", "left", "right"], []
    cells = {}
    for side in order:
        sheet = clean(Image.open(src / f"erdi_pet_{side}.png"))
        cw, ch = sheet.width / 4, sheet.height / 2
        crops = []
        for row in range(2):
            for col in range(4):
                crops.append(sheet.crop((round(col * cw), round(row * ch), round((col + 1) * cw), round((row + 1) * ch))))
        tallest = max(c.crop(c.getbbox()).height for c in crops)
        ids = []
        for c in crops:
            box = c.getbbox()
            img = fit(c, PET_HEIGHT / tallest)
            s = PET_HEIGHT / tallest
            ax = (c.width / 2 - box[0]) * s
            ay = (box[3] - box[1]) * s
            frames.append((img, ax, ay))
            ids.append(len(frames) - 1)
        cells[side] = ids
    f, b, l, r = (cells[k] for k in order)
    # RO directions: 0 S, 1 SW, 2 W, 3 NW, 4 N, 5 NE, 6 E, 7 SE.
    walk = [f, l, l, b, b, b, r, r]
    idle = [[d[0], d[4]] for d in walk]
    pack(frames, "erdi_pet", {"idle": {"delay": 400, "dirs": idle, "sounds": {}},
                              "walk": {"delay": 90, "dirs": walk, "sounds": {}}})

    # Egg icon: drop the soft blue shadow under the egg, then 24x24 like the others.
    egg = clean(Image.open(src / "erdi_egg.png"))
    px = egg.load()
    for y in range(egg.height):
        for x in range(egg.width):
            rr, gg, bb, aa = px[x, y]
            if aa and bb > rr + 10 and bb > gg:
                px[x, y] = (0, 0, 0, 0)
    egg = egg.crop(egg.getbbox())
    side = max(egg.size)
    square = Image.new("RGBA", (side, side))
    square.paste(egg, ((side - egg.width) // 2, (side - egg.height) // 2))
    square.resize((24, 24), Image.LANCZOS).save(ITEMS / f"{EGG_ID}.png", optimize=True)
    square.resize((96, 96), Image.LANCZOS).save(src / "erdi_egg_clean_preview.png")
    print("egg", EGG_ID)


if __name__ == "__main__":
    main(sys.argv[1])
