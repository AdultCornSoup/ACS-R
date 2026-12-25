#!/usr/bin/env python3
"""Build the 「二弟的閻魔刀」 (item 1199) assets.

Usage: python3 scripts/build-enma-katana.py

- items/1199.png and items/1199_art.png: the inventory icon and the item art,
  copied from assets-src/enma.
- parts/equip/wpn_<job>_<g>_1199.json + .png + .pal.png: the sword of the item
  art (enma_held.py) in every job's hand.

Rule (from the user): the sword goes where the job's own weapon is, held like a
katana, with the fist right under the guard and not at the end of the handle.
The reference is the job's own Katana (1117), else its sword, dagger, mace or
rod. Every frame is measured on its own: where the fist is, which way the
weapon points. Jobs with no such weapon sprite (gunslinger: pistols only) get no
1199 sheet, so they show empty hands.
"""
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image

import enma_held as held

ROOT = Path(__file__).resolve().parent.parent
FRONT = ROOT / "ro-survivors-frontend-2026-12-02" / "assets"
ITEMS, EQUIP = FRONT / "items", FRONT / "parts" / "equip"
SOURCE = ROOT / "assets-src" / "enma"
ID, LOOK = 1199, 1117

EMPTY_HANDS = {("gunslinger", "m"), ("gunslinger", "f")}
REF_PRIORITY = ["sword", "dagger", "mace", "rod"]
SMALL = 42  # fewer pixels than this is a loose piece (a pommel over the shoulder), not a held weapon

# Poses whose weapon is so hidden that the wrong end looks held (reviewed by eye).
TURNED = {("wpn_soul_linker_m_1199", "ready", 2), ("wpn_soul_linker_m_1199", "ready", 3),
          ("wpn_soul_linker_m_1199", "ready", 4), ("wpn_soul_linker_m_1199", "ready", 5)}


class Sheet:
    def __init__(self, rel):
        self.d = json.loads((FRONT / rel).read_text())
        folder = (FRONT / rel).parent
        self.arr = np.asarray(Image.open(folder / self.d["image"]).convert("RGBA"))
        self.colors = np.asarray(Image.open(folder / self.d["palette"]).convert("RGBA"))[0].astype(int)

    def pixels(self, i):
        """Opaque pixels of a frame in character space: (x, y) -> palette index."""
        x0, y0, w, h, ox, oy = self.d["frames"][i][:6]
        sub = self.arr[y0:y0 + h, x0:x0 + w]
        return {(int(x) - ox, int(y) - oy): int(sub[y, x, 0]) for y, x in zip(*np.nonzero(sub[..., 3]))}


def native_reference(table):
    """(kind, sheet) of the job's own weapon to follow."""
    if str(LOOK) in table:
        return "sword", table[str(LOOK)]
    for kind in REF_PRIORITY:
        for k, v in table.items():
            if k != str(ID) and Path(v).name.endswith(f"_{kind}.json"):
                return kind, v
    return None, None


def edge_out(angle, reach, height, native):
    """Which side the blade bulges to (+1: 90 degrees clockwise of its
    direction, on screen). The bulging side is the cutting edge, and it always
    faces away from the holder: down and outward for a raised or level blade,
    as on the native Katana; outward for one hanging down behind a raised arm.
    reach: how far right of the body's middle the fist is. height: how far above
    the feet. native: the native
    Katana's own curve, which decides the poses that point down."""
    c, s = np.cos(angle), np.sin(angle)
    if s < .35:                          # raised or level
        if abs(c) < .2:                  # upright: away from the body
            return (1 if reach >= 0 else -1) * (1 if s < 0 else -1)
        return 1 if c > 0 else -1
    if abs(native) >= .001:
        return -1 if native > 0 else 1
    down = 1 if c > 0 else -1            # a low cut: edge to the ground
    low = s < .72 or (s < .9 and height < 48)
    return down if low else -down        # hanging: edge outward


def build_sheet(name, ref_rel, kind, body_rels):
    ref = Sheet(ref_rel)
    bodies = [Sheet(b) for b in body_rels]
    uses = {}
    for act, v in ref.d["actions"].items():
        for d, steps in enumerate(v["dirs"]):
            for o, step in enumerate(steps):
                if step[0] >= 0:
                    uses.setdefault(step[0], set()).add((act, d, o))

    def poses(fi):
        out = {}
        for body in bodies:
            for act, d, o in uses[fi]:
                dirs = (body.d["actions"].get(act) or body.d["actions"]["idle"])["dirs"]
                steps = dirs[d % len(dirs)]
                bi = steps[o % len(steps)][0]
                out[id(body), bi] = body.pixels(bi).keys()
        return list(out.values())
    held_frames = {}
    for fi in sorted(uses):
        px = ref.pixels(fi)
        if len(px) >= SMALL:
            behind = poses(fi)
            held_frames[fi] = (behind, *held.hold(px, behind, kind, ref.colors,
                                                       any((name, a, d) in TURNED for a, d, _ in uses[fi])))
    longest = max((h[3] for h in held_frames.values()), default=1)
    tiles, remap = [], {}
    for fi, (behind, fist, angle, length, curve) in held_frames.items():
        scale = held.LENGTH * min(1, max(.72, length / longest))
        middle = np.mean([x for b in behind for x, _ in b])
        bend = edge_out(angle, fist[0] - middle, -fist[1], curve if str(LOOK) in Path(ref_rel).name else 0)
        body = set.intersection(*(set(b) for b in behind))
        px = held.lay(fist, angle, scale, bend, body)
        xs, ys = [p[0] for p in px], [p[1] for p in px]
        x0, y0 = int(min(xs)), int(min(ys))
        tile = np.zeros((max(ys) - y0 + 1, max(xs) - x0 + 1), np.uint8)
        for (x, y), slot in px.items():
            tile[y - y0, x - x0] = slot
        remap[fi] = len(tiles)
        tiles.append((tile, -x0, -y0))
    # rows of at most 1000 px, tallest tiles first, equal tiles once
    place, x, y, row = {}, 0, 0, 0
    for tile in sorted((t[0] for t in tiles), key=lambda t: -t.shape[0]):
        key = tile.shape, tile.tobytes()
        if key in place:
            continue
        h, w = tile.shape
        if x and x + w > 1000:
            x, y, row = 0, y + row + 1, 0
        place[key] = (x, y)
        x, row = x + w + 1, max(row, h)
    width = max(p[0] + k[0][1] for k, p in place.items())
    sheet = np.zeros((y + row, width, 4), np.uint8)
    for ((h, w), data), (px, py) in place.items():
        tile = np.frombuffer(data, np.uint8).reshape(h, w)
        sheet[py:py + h, px:px + w, 0] = tile
        sheet[py:py + h, px:px + w, 3] = np.where(tile, 255, 0)
    out = json.loads(json.dumps(ref.d))
    for v in out["actions"].values():
        for steps in v["dirs"]:
            for step in steps:
                step[0] = remap.get(step[0], -1)
    out["image"], out["palette"] = f"{name}.png", f"{name}.pal.png"
    out["frames"] = [[*place[t.shape, t.tobytes()], t.shape[1], t.shape[0], ox, oy] for t, ox, oy in tiles]
    Image.fromarray(sheet, "RGBA").save(EQUIP / out["image"], optimize=True)
    held.palette().save(EQUIP / out["palette"], optimize=True)
    (EQUIP / f"{name}.json").write_text(json.dumps(out, separators=(",", ":")))


def held_sprites(manifest):
    bodies, jobs = manifest["characters"]["bodies"], {}
    for job, genders in manifest["equipment"]["weapons"].items():
        for g, table in genders.items():
            if (job, g) in EMPTY_HANDS:
                table.pop(str(ID), None)
                for ext in (".json", ".png", ".pal.png"):
                    (EQUIP / f"wpn_{job}_{g}_{ID}{ext}").unlink(missing_ok=True)
                continue
            kind, ref = native_reference(table)
            if not ref:
                continue
            # Jobs sharing a Katana sheet (lord knight uses the knight's) share this one too.
            name = Path(ref).name.replace(f"_{LOOK}.json", f"_{ID}") if str(LOOK) in table else f"wpn_{job}_{g}_{ID}"
            table[str(ID)] = f"parts/equip/{name}.json"
            sheet = jobs.setdefault(name, (ref, kind, []))
            if job in bodies and g in bodies[job]:
                sheet[2].append(bodies[job][g]["json"])
    for name, (ref, kind, body_rels) in jobs.items():
        build_sheet(name, ref, kind, body_rels)
    print("held sprites", len(jobs))


def main():
    manifest_path = FRONT / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    shutil.copyfile(SOURCE / "katana_icon.png", ITEMS / f"{ID}.png")
    shutil.copyfile(SOURCE / "katana_art.png", ITEMS / f"{ID}_art.png")
    manifest["items"][str(ID)] = {
        "name": "二弟的閻魔刀", "slots": 0, "icon": f"items/{ID}.png", "art": f"items/{ID}_art.png",
        "description": ["二弟從The☆Crystal兔那裏偷來的武器，具有斬裂次元之能", "_______________________",
                        "Type: Two-Handed Sword", "Weapon Level: 4", "_______________________",
                        "Requirement:", "All classes"],
    }
    held_sprites(manifest)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
