import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  ROGUE_ADVANCED_SKILL_IDS,
  ROGUE_RESET_SHEETS,
  ROGUE_RESET_SKILL_IDS,
  hasRogueResetVfx,
  isRogueAdvancedSkill,
} from "../ro-survivors-frontend-2026-12-02/standalone-rogue-reset-vfx.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FRONTEND = path.join(ROOT, "ro-survivors-frontend-2026-12-02");
const CUSTOM_ICONS = path.join(ROOT, "custom-assets", "icons");
const FRONTEND_ICONS = path.join(FRONTEND, "assets", "icons");

const EXPECTED_SKILLS = [
  "back_stab",
  "raid",
  "divest_weapon",
  "intimidate",
  "steal_coin",
  "graffiti",
  "advanced_close_confine",
  "advanced_reject_sword",
  "advanced_full_strip",
  "advanced_preserve",
  "advanced_chase_walk",
  "advanced_strip_armor",
];

const EXPECTED_ICONS = [
  "rg_backstap.png",
  "rg_raid.png",
  "rg_stripweapon.png",
  "rg_intimidate.png",
  "rg_stealcoin.png",
  "rg_graffiti.png",
  "rg_cleaner.png",
  "rg_flaggraffiti.png",
  "rg_gangster.png",
  "rg_plagiarism.png",
  "rg_snatcher.png",
  "rg_compulsion.png",
  "rg_closeconfine.png",
  "st_rejectsword.png",
  "st_fullstrip.png",
  "st_preserve.png",
  "st_chasewalk.png",
  "rg_striparmor.png",
  "rg_striphelm.png",
  "rg_stripshield.png",
  "rg_tunneldrive.png",
  "st_stealbackpack.png",
];

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `valid PNG signature: ${filePath}`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25];
  return { width, height, colorType, size: buf.length };
}

test("Rogue & Stalker reset module registers all 12 skills with valid pre-baked manifests & PNGs", () => {
  assert.deepEqual([...ROGUE_RESET_SKILL_IDS], EXPECTED_SKILLS);
  assert.deepEqual([...ROGUE_ADVANCED_SKILL_IDS], EXPECTED_SKILLS.slice(6));
  for (const id of EXPECTED_SKILLS) {
    assert.equal(hasRogueResetVfx(id), true, `hasRogueResetVfx(${id})`);
    const cfg = ROGUE_RESET_SHEETS[id];
    assert.ok(cfg, `sheet config exists for ${id}`);
    const pngPath = path.join(FRONTEND, cfg.png.replace(/^\.\//, ""));
    const jsonPath = path.join(FRONTEND, cfg.json.replace(/^\.\//, ""));
    assert.ok(fs.existsSync(pngPath), `PNG exists: ${pngPath}`);
    assert.ok(fs.existsSync(jsonPath), `JSON exists: ${jsonPath}`);
    const png = readPngDimensions(pngPath);
    assert.equal(png.colorType, 6, `${id} spritesheet must be RGBA (colorType 6)`);
    const meta = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    assert.ok(Array.isArray(meta.frames) && meta.frames.length >= 12, `${id} has >= 12 frames`);
    assert.equal(meta.frameCount, meta.frames.length, `${id} frameCount matches frames.length`);
    assert.equal(meta.fps, 30, `${id} fps === 30`);
    assert.ok(Array.isArray(meta.anchor) && meta.anchor.length === 2, `${id} has [x,y] anchor`);
    for (const f of meta.frames) {
      assert.ok(f.x >= 0 && f.y >= 0 && f.w > 0 && f.h > 0, `${id} frame bounds positive`);
      assert.ok(f.x + f.w <= png.width && f.y + f.h <= png.height, `${id} frame fits inside spritesheet PNG`);
    }
  }
  for (const id of EXPECTED_SKILLS.slice(0, 6)) {
    assert.equal(isRogueAdvancedSkill(id), false, `${id} is not advanced`);
  }
  for (const id of EXPECTED_SKILLS.slice(6)) {
    assert.equal(isRogueAdvancedSkill(id), true, `${id} is advanced`);
  }
});

test("standalone-rogue-reset-vfx.js enforces zero-lag pre-baked architecture (no CanvasTexture, pooled, nearest)", () => {
  const src = fs.readFileSync(path.join(FRONTEND, "standalone-rogue-reset-vfx.js"), "utf8");
  assert.doesNotMatch(src, /CanvasTexture|createElement\(["']canvas["']\)|getContext\(["']2d["']\)/, "no dynamic canvas textures");
  assert.match(src, /minFilter\s*=\s*map\.magFilter\s*=\s*1003/, "THREE.NearestFilter enforced");
  assert.match(src, /generateMipmaps\s*=\s*false/, "mipmaps disabled");
  assert.match(src, /pool\.pop\(\)\s*\?\?\s*instance\(\)/, "object pooling enabled");
});

test("All 22 Rogue & Stalker 96x96 RGBA icons are installed in both custom-assets/icons and frontend assets/icons with 0 pure-black pixels", () => {
  for (const name of EXPECTED_ICONS) {
    const customPath = path.join(CUSTOM_ICONS, name);
    const frontPath = path.join(FRONTEND_ICONS, name);
    assert.ok(fs.existsSync(customPath), `custom icon exists: ${name}`);
    assert.ok(fs.existsSync(frontPath), `frontend icon exists: ${name}`);
    const customBytes = fs.readFileSync(customPath);
    const frontBytes = fs.readFileSync(frontPath);
    assert.ok(customBytes.equals(frontBytes), `icon bytes match across custom-assets and frontend: ${name}`);
    const info = readPngDimensions(frontPath);
    assert.equal(info.width, 96, `${name} width === 96`);
    assert.equal(info.height, 96, `${name} height === 96`);
    assert.equal(info.colorType, 6, `${name} RGBA`);
  }
  const pyOut = execFileSync("python3", [
    "-c",
    `
import sys
from PIL import Image
paths = sys.argv[1:]
bad = []
for p in paths:
    im = Image.open(p).convert("RGBA")
    pb = sum(1 for r,g,b,a in im.getdata() if a > 0 and r == 0 and g == 0 and b == 0)
    if pb > 0:
        bad.append((p, pb))
if bad:
    print("PURE_BLACK:", bad)
    sys.exit(1)
print("OK", len(paths))
`,
    ...EXPECTED_ICONS.map(n => path.join(FRONTEND_ICONS, n)),
  ], { encoding: "utf8" });
  assert.match(pyOut, /OK 22/);
});

test("standalone-skill-animations.js, index.html, and soul_linker wire Rogue & Stalker reset VFX cleanly", () => {
  const sa = fs.readFileSync(path.join(FRONTEND, "standalone-skill-animations.js"), "utf8");
  assert.match(sa, /standalone-rogue-reset-vfx\.js/);
  assert.match(sa, /hasRogueResetVfx\(id\)/);
  assert.match(sa, /preloadRogueResetVfx\(id\)/);
  for (const id of ["back_stab", "raid", "divest_weapon", "intimidate", "steal_coin", "graffiti"]) {
    assert.ok(sa.includes('id === "' + id + '" && !legacy(id)'), "dispatches " + id);
  }
  assert.match(sa, /playRogueAdvanced\(game, Sprite, Container, id, at, radius\)/);

  const html = fs.readFileSync(path.join(FRONTEND, "index.html"), "utf8");
  assert.match(html, /href="\.\/standalone-rogue-reset-vfx\.js"/);

  const soul = fs.readFileSync(path.join(FRONTEND, "build", "soul_linker-JI7_ZzFw.js"), "utf8");
  assert.ok(soul.includes('skillFX.play(e,"graffiti",s.x,s.y,r)'), "soul_linker calls skillFX.play for graffiti");
});
