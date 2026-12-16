#!/usr/bin/env python3
"""Build the 小青 (Chung E) pet assets from the monster's own sprite.

Usage: python3 scripts/build-chung-e-pet.py

* sprites/chung_e_pet.json: the monster sheet's walk action (4 directions,
  mirrored for the other four) over the same chung_e.png, so no new picture
  is needed. The monster's own "idle" is a tall translucent apparition, so a
  pet stands on the first walk frame of each facing instead. The
  attack/hurt/die rows are left out.
* items/9151.png: the pet egg icon, the purple egg of 9001 turned green.
* assets/manifest.json: the sheet and the item entry.
"""
import colorsys, json
from pathlib import Path
from PIL import Image

ASSETS = Path(__file__).resolve().parent.parent / "ro-survivors-frontend-2026-12-02" / "assets"
EGG_ID = "9151"


def build_sheet():
    src = json.loads((ASSETS / "sprites" / "chung_e.json").read_text())
    walk = {**src["actions"]["walk"], "sounds": {}}
    stand = [[dirs[0], dirs[0]] for dirs in walk["dirs"]]
    sheet = {"image": src["image"], "frames": src["frames"],
             "actions": {"idle": {"delay": 400, "dirs": stand, "sounds": {}}, "walk": walk}}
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
