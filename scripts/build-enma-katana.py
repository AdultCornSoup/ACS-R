#!/usr/bin/env python3
"""Build the 「二弟的閻魔刀」 (item 1199) assets.

Usage: python3 scripts/build-enma-katana.py

- items/1199.png: the 24x24 inventory icon, drawn pixel by pixel in the
  style of the other sword icons (tip top-left, grip bottom-right) after the
  user's sakura katana art: pale pink blade, sakura tsuba with a gold rim and
  a pearl, pink wrapped grip with cream diamonds.
- items/1199_art.png: the 75x100 item art, the katana from the user's cut-out
  (ART_SOURCE, black background removed) laid diagonally like 1117_art.
- parts/equip/wpn_<job>_<g>_1199.json + .pal.png: the Katana (1117) weapon
  sprites with a sakura palette (the indexed images are shared, only the
  palette changes), and the manifest entries for them.
"""
import colorsys, json, sys
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
FRONT = ROOT / "ro-survivors-frontend-2026-12-02" / "assets"
ITEMS, EQUIP = FRONT / "items", FRONT / "parts" / "equip"
ART_SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/workspace/enma-katana/katana_only.png")
ID, LOOK = 1199, 1117

C = dict(
    out=(122, 46, 80), edge=(236, 120, 165), blade=(255, 214, 230), hi=(255, 250, 252),
    gold=(226, 170, 60), goldd=(164, 108, 30), petal=(247, 150, 186), petald=(214, 92, 140),
    pearl=(255, 250, 236), hand=(244, 140, 178), handd=(196, 82, 128), wrap=(255, 236, 214),
)


def icon():
    S = 24
    img = Image.new("RGBA", (S, S))
    px = img.load()

    def put(x, y, c):
        if 0 <= x < S and 0 <= y < S:
            px[x, y] = C[c] + (255,)
    cells = set()
    for i in range(101):  # a gently curved blade from the guard to the tip
        t = i / 100
        x = (1 - t) ** 2 * 14.0 + 2 * (1 - t) * t * 7.0 + t * t * 1.5
        y = (1 - t) ** 2 * 14.0 + 2 * (1 - t) * t * 9.2 + t * t * 1.5
        cells.add((int(round(x)), int(round(y))))
    for x, y in cells:
        put(x, y, "blade")
    for x, y in sorted(cells):
        if (x - 1, y + 1) not in cells and (x, y + 1) not in cells and px[x, y + 1][3] == 0:
            put(x, y + 1, "edge")
    for x, y in cells:
        if 5 <= x <= 10 and (x + y) % 3 == 0:
            put(x, y, "hi")
    for dx, dy, c in [(0, -1, "petal"), (-1, 0, "petal"), (1, 0, "petal"), (0, 1, "petal"), (0, 0, "pearl"),
                      (-1, -1, "gold"), (1, 1, "gold"), (1, -1, "petald"), (-1, 1, "petald")]:
        put(15 + dx, 15 + dy, c)
    for x, y, c in [(16, 13, "gold"), (13, 16, "gold"), (17, 15, "goldd"), (15, 17, "goldd")]:
        put(x, y, c)
    for i in range(5):
        x = y = 17 + i
        put(x, y, "hand" if i % 2 == 0 else "wrap")
        put(x + 1, y, "handd")
        put(x, y + 1, "hand")
    for x, y, c in [(22, 22, "gold"), (23, 22, "goldd"), (22, 23, "goldd")]:
        put(x, y, c)
    filled = [[px[x, y][3] > 0 for y in range(S)] for x in range(S)]
    for x in range(S):  # a dark rose outline under the blade
        for y in range(1, S):
            if not filled[x][y] and filled[x][y - 1]:
                px[x, y] = C["out"] + (255,)
    img.save(ITEMS / f"{ID}.png", optimize=True)
    return img


def art():
    k = Image.open(ART_SOURCE).convert("RGBA")
    r = k.rotate(28, resample=Image.BICUBIC, expand=True)
    r = r.crop(r.getbbox())
    scale = min(71 / r.width, 96 / r.height)
    r = r.resize((max(1, round(r.width * scale)), max(1, round(r.height * scale))), Image.LANCZOS)
    out = Image.new("RGBA", (75, 100))
    out.paste(r, ((75 - r.width) // 2, (100 - r.height) // 2), r)
    out.save(ITEMS / f"{ID}_art.png", optimize=True)


def sakura(rgb):
    """Katana palette colour -> sakura version. Silver blade -> pale pink,
    beige/grey grip -> pink, warm metal (the guard) -> gold."""
    r, g, b = (v / 255 for v in rgb)
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    if s > .3 and (h < .14 or h > .95):        # warm, saturated: guard metal -> gold
        h, s, v = .11, max(s, .65), min(1, v * 1.15)
    elif .5 < h < .9:                           # cool silver: the blade -> pale sakura
        h, s, v = .94, .1 + .28 * (1 - v), min(1, v * 1.05 + .1)
    else:                                       # beige / grey grip -> pink wrap
        h, s, v = .93, min(.7, .42 + .3 * (1 - v)), min(1, v * 1.08)
    r, g, b = colorsys.hsv_to_rgb(h, s, v)
    return tuple(round(x * 255) for x in (r, g, b))


# Jobs without Katana sprites borrow their own blade sprites (a sword, else a
# dagger), else whatever they hold (mace, rod, pistol...), recoloured sakura.
BORROW = ["sword", "dagger", "mace", "rod", "pistol"]


def borrowed(job, gender, table):
    names = {k: Path(v).name for k, v in table.items() if k != str(ID)}
    for kind in BORROW:
        for k, n in names.items():
            if n.endswith(f"_{kind}.json"):
                return table[k]
    return next(iter(table.values()), None)


def sprites(manifest):
    made = 0
    borrowed_made = []
    for job, genders in manifest["equipment"]["weapons"].items():
        for gender, table in genders.items():
            src = table.get(str(LOOK))
            if not src:
                src = borrowed(job, gender, table)
                if not src:
                    continue
                borrowed_made.append(f"{job}_{gender}<-{Path(src).name}")
            data = json.loads((FRONT / src).read_text())
            pal_src = FRONT / Path(src).parent / data["palette"]
            pal = Image.open(pal_src).convert("RGBA")
            out = Image.new("RGBA", pal.size)
            for i in range(pal.width):
                r, g, b, a = pal.getpixel((i, 0))
                out.putpixel((i, 0), (sakura((r, g, b)) + (a,)) if i else (r, g, b, a))
            # Keep the source sheet's own name (lord knight shares the knight's
            # Katana sheet), so shared sheets stay shared.
            name = Path(src).name.replace(f"_{LOOK}.json", f"_{ID}") if table.get(str(LOOK)) else f"wpn_{job}_{gender}_{ID}"
            out.save(EQUIP / f"{name}.pal.png", optimize=True)
            data["palette"] = f"{name}.pal.png"
            (EQUIP / f"{name}.json").write_text(json.dumps(data, separators=(",", ":")))
            table[str(ID)] = f"parts/equip/{name}.json"
            made += 1
    print("borrowed", len(borrowed_made), " ".join(borrowed_made))
    return made


def main():
    manifest_path = FRONT / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    icon()
    art()
    manifest["items"][str(ID)] = {
        "name": "二弟的閻魔刀", "slots": 0, "icon": f"items/{ID}.png", "art": f"items/{ID}_art.png",
        "description": ["二弟從The☆Crystal兔那裏偷來的武器，具有斬裂次元之能", "_______________________",
                        "Type: Two-Handed Sword", "Weapon Level: 4", "_______________________",
                        "Requirement:", "All classes"],
    }
    print("sprites", sprites(manifest))
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
