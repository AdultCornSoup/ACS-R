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
- Jobs without Katana sprites get the swordsman's sakura katana itself (same
  shape), shifted frame by frame so its grip sits in that job's hand; see
  katana_shapes().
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



# ---------------------------------------------------------------------------
# Katana shape for every job, aligned to that job's own native weapon.
#
# Rule (from the user): where the job's own weapon sprite is, put the Enma
# katana there. Priority for the reference: the job's own Katana (1117, already
# the right shape and place, only recoloured), else its own one-handed sword,
# else its dagger, else another melee held weapon (mace). Jobs with no such
# native weapon sprite (gunslinger: pistols only) get no 1199 sheet, so they
# show empty hands.
#
# Why the male assassin / assassin cross had the blade across the head: jobs
# without 1117 borrowed the swordsman's katana, whose ready pose holds the
# blade up beside the head, and the grip estimate then put that blade over the
# assassin's head; the later per-frame offsets only moved it.
#
# The renderer draws a weapon layer at (0, 0) and places it with the frame's
# ox/oy only, so a frame's position is fixed wherever it is used. Each 1199
# sheet copies the action table of the job's native reference weapon, and each
# reference frame is replaced by the swordsman sakura katana frame whose blade
# angle is closest, shifted so the katana grip sits on the reference grip.
import math
import numpy as np

EMPTY_HANDS = {("gunslinger", "m"), ("gunslinger", "f")}
REF_PRIORITY = ["sword", "dagger", "mace", "rod"]


def _arr(img):
    return np.asarray(img)


def _frame_pixels(arr, fr):
    """Opaque pixels of a frame in character space: (x, y) -> palette index."""
    x0, y0, w, h, ox, oy = fr[:6]
    sub = arr[y0:y0 + h, x0:x0 + w]
    ys, xs = np.nonzero(sub[..., 3])
    return {(int(x) - ox, int(y) - oy): int(sub[y, x, 0]) for x, y in zip(xs, ys)}


def _cen(ps):
    ps = list(ps)
    return (sum(p[0] for p in ps) / len(ps), sum(p[1] for p in ps) / len(ps))


def _axis(pts):
    cx, cy = _cen(pts)
    sxx = sum((p[0] - cx) ** 2 for p in pts)
    syy = sum((p[1] - cy) ** 2 for p in pts)
    sxy = sum((p[0] - cx) * (p[1] - cy) for p in pts)
    th = 0.5 * math.atan2(2 * sxy, sxx - syy)
    ux, uy = math.cos(th), math.sin(th)
    return sorted((((p[0] - cx) * ux + (p[1] - cy) * uy), p) for p in pts)


def _contact(wp, body):
    out = set()
    for x, y in wp:
        if any((x + dx, y + dy) in body for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
            out.add((x, y))
    return out


def grip_tip(wp, body):
    """Grip = the end of the weapon's long axis nearest where it touches the
    body (the hand); tip = the other end."""
    proj = _axis(list(wp))
    lo, hi = proj[0][0], proj[-1][0]
    span = max(1e-6, hi - lo)
    a = [p for t, p in proj if t < lo + span * 0.15]
    b = [p for t, p in proj if t > hi - span * 0.15]
    ca, cb = _cen(a), _cen(b)
    cs = _contact(wp, body)
    if cs:
        cpos = [t for t, p in proj if p in cs]
        cmean = sum(cpos) / len(cpos)
        near_lo = abs(cmean - lo) < abs(cmean - hi)
    else:
        bc = _cen(body)
        near_lo = math.dist(ca, bc) < math.dist(cb, bc)
    return (ca, cb) if near_lo else (cb, ca)


def _ang(grip, tip):
    return math.atan2(tip[1] - grip[1], tip[0] - grip[0])


def _angdiff(a, b):
    return abs((a - b + math.pi) % (2 * math.pi) - math.pi)


class _Sheet:
    def __init__(self, rel):
        self.rel = rel
        self.d = json.loads((FRONT / rel).read_text())
        base = (FRONT / rel).parent
        self.img = Image.open(base / self.d["image"]).convert("RGBA")
        self.arr = _arr(self.img)

    def pixels(self, i):
        return _frame_pixels(self.arr, self.d["frames"][i])


def _body_rel(manifest, job, g):
    bodies = manifest["characters"]["bodies"]
    if job in bodies and g in bodies[job]:
        return bodies[job][g]["json"]
    return None


def _body_pixels(body, act, d, o):
    ba = body.d["actions"].get(act) or body.d["actions"]["idle"]
    lst = ba["dirs"][d % len(ba["dirs"])]
    idle = act in ("idle", "sit")
    bi = min(0, len(lst) - 1) if idle else o % len(lst)
    return body.pixels(lst[bi][0])


def _uses(sheet_d):
    uses = {}
    for act, v in sheet_d["actions"].items():
        for d, dd in enumerate(v["dirs"]):
            for o, e in enumerate(dd):
                if e[0] >= 0:
                    uses.setdefault(e[0], []).append((act, d, o))
    return uses


def _katana_library(manifest, g):
    sw = _Sheet(manifest["equipment"]["weapons"]["swordsman"][g][str(ID)])
    body = _Sheet(_body_rel(manifest, "swordsman", g))
    lib = []
    for fi, us in sorted(_uses(sw.d).items()):
        fr = sw.d["frames"][fi]
        wp = sw.pixels(fi)
        if len(wp) < 60 or (fr[2] <= 8 and fr[3] <= 8):
            continue  # slash effects, not the blade
        act, d, o = us[0]
        grip, tip = grip_tip(wp, _body_pixels(body, act, d, o))
        lib.append(dict(fi=fi, grip=grip, ang=_ang(grip, tip)))
    return sw, lib


def native_reference(table):
    """The job's own native weapon sprite to align to: sword, dagger, mace."""
    names = {k: v for k, v in table.items() if k != str(ID)}
    for kind in REF_PRIORITY:
        for k, v in names.items():
            if Path(v).name.endswith(f"_{kind}.json"):
                return k, v
    return None, None


def katana_shapes(manifest):
    aligned, emptied = [], []
    libs = {g: _katana_library(manifest, g) for g in "mf"}
    for job, genders in manifest["equipment"]["weapons"].items():
        for g, table in genders.items():
            if (job, g) in EMPTY_HANDS:
                if table.pop(str(ID), None):
                    emptied.append(f"{job}_{g}")
                for ext in (".json", ".png", ".pal.png"):
                    f = EQUIP / f"wpn_{job}_{g}_{ID}{ext}"
                    if f.exists():
                        f.unlink()
                continue
            if table.get(str(LOOK)) or str(ID) not in table:
                continue  # native Katana sheet, already in the right place
            _, ref = native_reference(table)
            body_rel = _body_rel(manifest, job, g)
            if not ref or not body_rel:
                print("no reference", job, g)
                continue
            _align(job, g, table[str(ID)], ref, body_rel, libs[g])
            aligned.append(f"{job}_{g}<-{Path(ref).name}")
    print("aligned", len(aligned), " ".join(aligned))
    print("empty hands", len(emptied), " ".join(emptied))
    return aligned


def _align(job, g, rel, ref_rel, body_rel, library):
    sw, lib = library
    ref = _Sheet(ref_rel)
    body = _Sheet(body_rel)
    name = Path(rel).stem
    uses = _uses(ref.d)
    frames = []
    tiles = []
    remap = {}
    for fi, us in sorted(uses.items()):
        wp = ref.pixels(fi)
        if not wp:
            continue
        grips, angs = [], []
        for act, d, o in us:
            grip, tip = grip_tip(wp, _body_pixels(body, act, d, o))
            grips.append(grip)
            angs.append(_ang(grip, tip))
        gp = _cen(grips)
        ang = math.atan2(sum(math.sin(a) for a in angs), sum(math.cos(a) for a in angs))
        pick = min(lib, key=lambda c: _angdiff(c["ang"], ang))
        dx = round(gp[0] - pick["grip"][0])
        dy = round(gp[1] - pick["grip"][1])
        sx, sy, w, h, ox, oy = sw.d["frames"][pick["fi"]][:6]
        remap[fi] = len(frames)
        frames.append([0, 0, w, h, ox - dx, oy - dy])
        tiles.append(sw.img.crop((sx, sy, sx + w, sy + h)))
    width = sum(t.width + 1 for t in tiles) or 1
    height = max((t.height for t in tiles), default=1)
    sheet = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    x = 0
    for i, t in enumerate(tiles):
        sheet.paste(t, (x, 0))
        frames[i][0] = x
        x += t.width + 1
    out = json.loads(json.dumps(ref.d))
    for act, v in out["actions"].items():
        for d, dd in enumerate(v["dirs"]):
            for e in dd:
                if e[0] >= 0:
                    e[0] = remap.get(e[0], -1)
    sheet.save(EQUIP / f"{name}.png", optimize=True)
    sw_pal = Image.open((FRONT / sw.rel).parent / json.loads((FRONT / sw.rel).read_text())["palette"]).convert("RGBA")
    sw_pal.save(EQUIP / f"{name}.pal.png", optimize=True)
    out["image"] = f"{name}.png"
    out["palette"] = f"{name}.pal.png"
    out["frames"] = frames
    (FRONT / rel).write_text(json.dumps(out, separators=(",", ":")))


def apply_frame_adjust():
    """Final per-frame placement of the Enma katana (ox/oy), reviewed visually
    for every job and gender: the grip-based placement put the blade over the
    head of the female assassin (and a few others) when facing away. The
    reviewed offsets live in scripts/enma-katana-frame-adjust.json."""
    path = Path(__file__).resolve().parent / "enma-katana-frame-adjust.json"
    if not path.exists():
        return
    for name, frames in json.loads(path.read_text()).items():
        f = EQUIP / f"{name}.json"
        d = json.loads(f.read_text())
        for i, (ox, oy) in frames.items():
            d["frames"][int(i)][4] = ox
            d["frames"][int(i)][5] = oy
        f.write_text(json.dumps(d, separators=(",", ":")))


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
    katana_shapes(manifest)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
