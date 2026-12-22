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
# Katana shape for every job.
#
# Jobs without Katana (1117) sprites used to borrow their own weapon sprite
# (mace, rod, dagger, pistol, ...), so the sakura recolour kept that weapon's
# shape: an acolyte held a pink mace. Now every such job gets the swordsman's
# sakura katana, moved so its grip sits where that job holds its own weapon.
#
# The renderer draws a weapon layer at (0, 0) and places it with the frame's
# ox/oy only (action offsets are ignored for weapons), so a frame's position
# is fixed wherever it is used. Frames are rebuilt per (frame, direction
# pair), because one frame can serve several directions (acolyte male).
import math
from PIL import Image


def _index_image(path):
    return Image.open(path).convert("RGBA")


def _frame_pixels(img, fr, ox_off=0, oy_off=0):
    """Opaque pixels of a frame in character space: (x, y) -> (r, g, b, a).
    Index images store the palette index in the red channel."""
    x0, y0, w, h, ox, oy = fr
    out = {}
    for y in range(h):
        for x in range(w):
            p = img.getpixel((x0 + x, y0 + y))
            if p[3]:
                out[(x - ox, y - oy)] = p
    return out


def _cen(ps):
    ps = list(ps)
    return (sum(p[0] for p in ps) / len(ps), sum(p[1] for p in ps) / len(ps))


def _ends(pts):
    cx, cy = _cen(pts)
    sxx = sum((p[0] - cx) ** 2 for p in pts)
    syy = sum((p[1] - cy) ** 2 for p in pts)
    sxy = sum((p[0] - cx) * (p[1] - cy) for p in pts)
    th = 0.5 * math.atan2(2 * sxy, sxx - syy)
    ux, uy = math.cos(th), math.sin(th)
    proj = sorted(((p[0] - cx) * ux + (p[1] - cy) * uy, p) for p in pts)
    lo, hi = proj[0][0], proj[-1][0]
    span = max(1e-6, hi - lo)
    a = [p for t, p in proj if t < lo + span * 0.2]
    b = [p for t, p in proj if t > hi - span * 0.2]
    return _cen(a), _cen(b)


def _body_grip(wpix, body):
    a, b = _ends(list(wpix))
    bc = _cen(body)
    return a if math.dist(a, bc) < math.dist(b, bc) else b


def _katana_grip(wpix, body):
    handle = [p for p, c in wpix.items() if c[0] > 180 and c[0] - c[1] > 60]
    # The sakura handle is saturated pink; the palette stores indices, so this
    # is only used on recoloured pixels. Fall back to the end near the body.
    return _cen(handle) if handle else _body_grip(wpix, body)


def _tip_angle(wpix, grip):
    a, b = _ends(list(wpix))
    tip = b if math.dist(a, grip) < math.dist(b, grip) else a
    return math.atan2(tip[1] - grip[1], tip[0] - grip[0])


def _angdiff(a, b):
    return abs((a - b + math.pi) % (2 * math.pi) - math.pi)


class _Sheet:
    def __init__(self, rel, palette=None):
        d = json.loads((FRONT / rel).read_text())
        base = (FRONT / rel).parent
        self.d = d
        self.index = _index_image(base / d["image"])
        pal = Image.open(base / (palette or d["palette"])).convert("RGBA")
        self.pal = pal
        self.frames = d["frames"]
        self.actions = d["actions"]

    def action(self, name):
        return self.actions.get(name) or self.actions["idle"]

    def rgba_frame(self, i):
        """Frame pixels recoloured with this sheet's palette (for grip colours)."""
        raw = _frame_pixels(self.index, self.frames[i])
        out = {}
        for p, c in raw.items():
            pc = self.pal.getpixel((c[0], 0))
            if c[0] == 0 and pc[3] == 0:
                continue
            out[p] = pc
        return out

    def raw_frame(self, i):
        return _frame_pixels(self.index, self.frames[i])


def _pose(body, weapon, act, d, o):
    """Returns (body pixels, weapon pixels or None, weapon frame index)."""
    idle = act in ("idle", "sit")
    ba = body.action(act)
    l = ba["dirs"][d % len(ba["dirs"])]
    bi = min(0, len(l) - 1) if idle else o % len(l)
    bpix = body.rgba_frame(l[bi][0])
    wpix, wi = None, -1
    if weapon:
        wa = weapon.action(act)
        wl = wa["dirs"][d % len(wa["dirs"])]
        k = min(0, len(wl) - 1) if idle else o % len(wl)
        wi = wl[k][0]
        if wi >= 0:
            wpix = weapon.rgba_frame(wi)
    return bpix, wpix, wi


def _body_rel(manifest, job, g):
    bodies = manifest["characters"]["bodies"]
    if job in bodies and g in bodies[job]:
        return bodies[job][g]["json"]
    return None


def katana_shapes(manifest):
    made = []
    sources = {}
    for g in "mf":
        sw = _Sheet(manifest["equipment"]["weapons"]["swordsman"][g][str(ID)])
        sb = _Sheet(_body_rel(manifest, "swordsman", g))
        cands = {}
        for d in range(8):
            lst = []
            for act in ("ready", "attack2"):
                n = len(sb.action(act)["dirs"][d])
                for o in range(n):
                    bp, wp, wi = _pose(sb, sw, act, d, o)
                    if wp is None:
                        continue
                    kg = _katana_grip(wp, bp)
                    lst.append(dict(act=act, frame=wi, grip=kg, ang=_tip_angle(wp, kg)))
            cands[d] = lst
        sources[g] = (sw, cands)

    done_files = set()
    for job, genders in manifest["equipment"]["weapons"].items():
        for g, table in genders.items():
            if table.get(str(LOOK)) or str(ID) not in table:
                continue  # already the Katana shape
            rel = table[str(ID)]
            if rel in done_files:
                continue
            done_files.add(rel)
            body_rel = _body_rel(manifest, job, g)
            if not body_rel:
                print("no body", job, g)
                continue
            _rebuild(job, g, rel, body_rel, sources[g])
            made.append(f"{job}_{g}")
    print("katana shape", len(made), " ".join(made))
    return made


def _rebuild(job, g, rel, body_rel, source):
    sw, cands = source
    tgt = json.loads((FRONT / rel).read_text())
    body = _Sheet(body_rel)
    old = _Sheet(rel)
    # Uses of each frame: (action, dir, order)
    uses = {}
    for act, v in tgt["actions"].items():
        for d, dd in enumerate(v["dirs"]):
            for o, e in enumerate(dd):
                if e[0] >= 0:
                    uses.setdefault(e[0], []).append((act, d, o))

    # Grip per use, tracking along each action from the ready pose.
    grip_of = {}
    ready_grip = {}
    for d in range(8):
        bp, wp, wi = _pose(body, old, "ready", d, 0)
        ready_grip[d] = _body_grip(wp, bp) if wp else None
    for act, v in tgt["actions"].items():
        for d, dd in enumerate(v["dirs"]):
            prev = ready_grip[d]
            for o in range(len(dd)):
                bp, wp, wi = _pose(body, old, act, d, o)
                if wp is None:
                    continue
                if act == "ready" or len(wp) < 12 or prev is None:
                    gp = _body_grip(wp, bp) if len(wp) >= 12 or prev is None else prev
                else:
                    a, b = _ends(list(wp))
                    gp = a if math.dist(a, prev) <= math.dist(b, prev) else b
                grip_of[(act, d, o)] = (gp, wp)
                if len(wp) >= 12:
                    prev = gp

    new_frames = []
    tiles = []
    remap = {}  # (old frame, dir pair) -> new frame
    for fi, flist in sorted(uses.items()):
        groups = {}
        for act, d, o in flist:
            groups.setdefault(d // 2, []).append((act, d, o))
        for pair, members in sorted(groups.items()):
            # Average the grip over the uses of this frame in this direction pair.
            gs = [grip_of[m][0] for m in members if m in grip_of]
            if not gs:
                continue
            gp = _cen(gs)
            d = members[0][1]
            wp = grip_of[members[0]][1] if members[0] in grip_of else None
            ready_only = all(m[0] == "ready" for m in members)
            pool = [c for c in cands[d] if c["act"] == "ready"] if ready_only else cands[d]
            if not pool:
                pool = cands[d]
            if ready_only or wp is None or len(wp) < 12:
                pick = pool[0]
            else:
                ang = _tip_angle(wp, gp)
                pick = min(pool, key=lambda c: _angdiff(c["ang"], ang))
            dx = round(gp[0] - pick["grip"][0])
            dy = round(gp[1] - pick["grip"][1])
            sx, sy, w, h, ox, oy = sw.frames[pick["frame"]]
            tile = sw.index.crop((sx, sy, sx + w, sy + h))
            remap[(fi, pair)] = len(new_frames)
            new_frames.append([0, 0, w, h, ox - dx, oy - dy])
            tiles.append(tile)

    # Frames never drawn keep a slot so indices stay simple.
    for fi in range(len(tgt["frames"])):
        if fi not in uses:
            pass

    width = sum(t.width + 1 for t in tiles) or 1
    height = max((t.height for t in tiles), default=1)
    sheet = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    x = 0
    for i, t in enumerate(tiles):
        sheet.paste(t, (x, 0))
        new_frames[i][0] = x
        x += t.width + 1

    for act, v in tgt["actions"].items():
        for d, dd in enumerate(v["dirs"]):
            for o, e in enumerate(dd):
                if e[0] >= 0:
                    key = (e[0], d // 2)
                    e[0] = remap.get(key, -1)

    name = Path(rel).stem
    sheet.save(EQUIP / f"{name}.png", optimize=True)
    sw.pal.save(EQUIP / f"{name}.pal.png", optimize=True)
    tgt["image"] = f"{name}.png"
    tgt["palette"] = f"{name}.pal.png"
    tgt["frames"] = new_frames
    (FRONT / rel).write_text(json.dumps(tgt, separators=(",", ":")))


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
    apply_frame_adjust()
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
