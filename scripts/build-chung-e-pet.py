#!/usr/bin/env python3
"""Build the 小青 (Chung E) pet assets from the monster's own sprite.

Usage: python3 scripts/build-chung-e-pet.py

* sprites/chung_e_pet.json: the monster sheet's stand and walk actions (4
  directions, mirrored for the other four) over the same chung_e.png. The
  stand ("idle") is the monster's own idle, the RagnaPlace sprite 1631 stand
  where a translucent soul behind the girl fades in and out ("souls" on, the
  default). The same stand with the soul removed (every pixel that is not
  fully opaque cleared) is appended below the atlas as "idle_body"
  ("souls" off). The attack/hurt/die rows are left out.
* items/9151.png: the pet egg icon, the purple egg of 9001 turned green.
* assets/manifest.json: the sheet and the item entry.
"""
import colorsys, json
from pathlib import Path
from PIL import Image

ASSETS = Path(__file__).resolve().parent.parent / "ro-survivors-frontend-2026-12-02" / "assets"
EGG_ID = "9151"


MONSTER_FRAMES = 192  # frames of the monster sheet; body copies follow them


def build_sheet():
    src = json.loads((ASSETS / "sprites" / "chung_e.json").read_text())
    image_path = ASSETS / "sprites" / src["image"]
    base = Image.open(image_path).convert("RGBA")
    frames = [list(f) for f in src["frames"]]
    idle = src["actions"]["idle"]
    stand_ids = sorted({i for dirs in idle["dirs"] for i in dirs})

    # Drop body frames appended by an earlier run so the script can run again.
    assert len(frames) == MONSTER_FRAMES
    height = max(f[1] + f[3] for f in frames)
    base = base.crop((0, 0, base.width, height))

    rects = []
    for i in stand_ids:
        r = tuple(frames[i][:4])
        if r not in rects:
            rects.append(r)
    width = base.width
    pad = 1
    row_h = max(r[3] for r in rects)
    placed = {}
    x, y = pad, height + pad
    for r in rects:
        if x + r[2] + pad > width:
            x = pad
            y += row_h + pad
        placed[r] = (x, y)
        x += r[2] + pad
    out = Image.new("RGBA", (width, y + row_h + pad), (0, 0, 0, 0))
    out.paste(base, (0, 0))
    for r, (px, py) in placed.items():
        crop = base.crop((r[0], r[1], r[0] + r[2], r[1] + r[3]))
        body = Image.new("RGBA", crop.size)
        body.putdata([(q[0], q[1], q[2], 255) if q[3] == 255 else (0, 0, 0, 0)
                      for q in crop.get_flattened_data()])
        out.paste(body, (px, py))

    body_index = {}
    for i in stand_ids:
        f = frames[i]
        px, py = placed[tuple(f[:4])]
        body_index[i] = len(frames)
        frames.append([px, py] + f[2:])

    walk = {**src["actions"]["walk"], "sounds": {}}
    sheet = {"image": src["image"], "frames": frames,
             "actions": {
                 "idle": {"delay": idle["delay"], "dirs": idle["dirs"], "sounds": {}},
                 "idle_body": {"delay": idle["delay"],
                               "dirs": [[body_index[i] for i in dirs] for dirs in idle["dirs"]],
                               "sounds": {}},
                 "walk": walk}}
    out.save(image_path, optimize=True)
    (ASSETS / "sprites" / "chung_e_pet.json").write_text(json.dumps(sheet, separators=(",", ":")))


def build_egg():
    img = Image.open(ASSETS / "items" / "9001.png").convert("RGBA")
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if not a:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if s > 0.05:
                h = (h - 130 / 360) % 1
                s = min(1, s * 1.25)
            r, g, b = (round(c * 255) for c in colorsys.hsv_to_rgb(h, s, v))
            px[x, y] = (r, g, b, a)
    img.save(ASSETS / "items" / f"{EGG_ID}.png", optimize=True)


def update_manifest():
    path = ASSETS / "manifest.json"
    text = path.read_text()
    manifest = json.loads(text)
    manifest["sprites"]["chung_e_pet"] = "sprites/chung_e_pet.json"
    manifest["items"][EGG_ID] = {
        "name": "小青寵物蛋", "slots": 0, "icon": f"items/{EGG_ID}.png",
        "description": ["牠的蛋由小青掉落。", "Type: Monster Egg"],
    }
    path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + ("\n" if text.endswith("\n") else ""))


if __name__ == "__main__":
    build_sheet()
    build_egg()
    update_manifest()
