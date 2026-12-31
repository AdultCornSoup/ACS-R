import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { execFileSync } from "node:child_process";

import {
  KNIGHT_ADVANCED_SKILL_IDS,
  KNIGHT_RESET_SHEETS,
  KNIGHT_RESET_SKILL_IDS,
  hasKnightResetVfx,
  isKnightAdvancedSkill,
  isKnightResetReady,
} from "../ro-survivors-frontend-2026-12-02/standalone-knight-reset-vfx.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const FRONTEND = path.join(ROOT, "ro-survivors-frontend-2026-12-02");
const CUSTOM_ICONS = path.join(ROOT, "custom-assets", "icons");
const FRONTEND_ICONS = path.join(FRONTEND, "assets", "icons");

const EXPECTED_SKILLS = [
  "bowling_bash",
  "spear_boomerang",
  "brandish_spear",
  "charge_attack",
  "pierce",
  "auto_counter",
  "advanced_spiral",
  "advanced_aura_blade",
  "advanced_concentration",
  "advanced_parrying",
  "advanced_berserk",
  "advanced_tension_relax",
];

const EXPECTED_ICONS = [
  "kn_bowlingbash.png",
  "kn_spearboomerang.png",
  "pr_brandishspear.png",
  "kn_chargeatk.png",
  "kn_pierce.png",
  "kn_autocounter.png",
  "kn_riding.png",
  "kn_cavaliermastery.png",
  "kn_spearmastery.png",
  "lk_fury.png",
  "kn_twohandquicken.png",
  "lk_spiralpierce.png",
  "lk_aurablade.png",
  "lk_concentration.png",
  "lk_parrying.png",
  "lk_berserk.png",
  "lk_tensionrelax.png",
];

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${filePath} must be PNG`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    colorType: buf[25],
    size: buf.length,
  };
}

test("all 12 Knight & Lord Knight reset VFX sheets and JSON manifests exist and are valid", () => {
  assert.deepEqual([...KNIGHT_RESET_SKILL_IDS].sort(), [...EXPECTED_SKILLS].sort());
  assert.equal(KNIGHT_ADVANCED_SKILL_IDS.length, 6);

  for (const id of EXPECTED_SKILLS) {
    assert.equal(hasKnightResetVfx(id), true, `hasKnightResetVfx(${id})`);
    assert.equal(isKnightResetReady(id), false, `not preloaded yet in node: ${id}`);
    assert.equal(isKnightAdvancedSkill(id), id.startsWith("advanced_"), `isKnightAdvancedSkill(${id})`);

    const cfg = KNIGHT_RESET_SHEETS[id];
    assert.ok(cfg, `sheet config exists for ${id}`);
    const pngPath = path.join(FRONTEND, cfg.png);
    const jsonPath = path.join(FRONTEND, cfg.json);
    assert.ok(fs.existsSync(pngPath), `PNG exists: ${pngPath}`);
    assert.ok(fs.existsSync(jsonPath), `JSON exists: ${jsonPath}`);

    const png = readPngDimensions(pngPath);
    assert.ok(png.width > 0 && png.height > 0, `PNG dims positive: ${id}`);
    assert.equal(png.colorType, 6, `PNG must be RGBA (colorType 6): ${id}`);

    const meta = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    assert.ok(Array.isArray(meta.frames) && meta.frames.length >= 16, `frames >= 16: ${id}`);
    assert.equal(meta.frames.length, meta.frameCount, `frameCount matches frames.length: ${id}`);
    assert.equal(meta.fps, 30, `fps === 30: ${id}`);
    for (const f of meta.frames) {
      assert.ok(f.x >= 0 && f.y >= 0 && f.w > 0 && f.h > 0, `frame rect valid: ${id}`);
      assert.ok(f.x + f.w <= png.width && f.y + f.h <= png.height, `frame inside PNG bounds: ${id}`);
    }
    if (id === "advanced_aura_blade") {
      assert.equal(meta.version, "v2", "advanced_aura_blade must be locked v2");
    }
  }
});

test("standalone-knight-reset-vfx.js enforces zero-lag pre-baked architecture (zero CanvasTexture)", () => {
  const src = fs.readFileSync(path.join(FRONTEND, "standalone-knight-reset-vfx.js"), "utf8");
  assert.doesNotMatch(src, /CanvasTexture/, "must NOT use CanvasTexture");
  assert.doesNotMatch(src, /getContext\s*\(/, "must NOT draw live on 2D canvas");
  assert.doesNotMatch(src, /createElement\s*\(\s*["']canvas["']\s*\)/, "must NOT create offscreen canvas");
  assert.match(src, /minFilter\s*=\s*map\.magFilter\s*=\s*1003/, "must set NearestFilter (1003)");
  assert.match(src, /pool\.pop\(\)\s*\?\?\s*instance\(\)/, "must pool billboard meshes");
  assert.match(src, /pool\.push\(item\)/, "must recycle pooled meshes");
});

test("all 17 Knight & Lord Knight 96x96 RGBA icons exist in custom-assets and frontend and kn_brandishspear.png is untouched", () => {
  assert.equal(EXPECTED_ICONS.length, 17);
  assert.equal(EXPECTED_ICONS.includes("kn_brandishspear.png"), false, "never include kn_brandishspear.png");

  for (const name of EXPECTED_ICONS) {
    const customPath = path.join(CUSTOM_ICONS, name);
    const frontPath = path.join(FRONTEND_ICONS, name);
    assert.ok(fs.existsSync(customPath), `custom-assets icon exists: ${name}`);
    assert.ok(fs.existsSync(frontPath), `frontend icon exists: ${name}`);

    const dims = readPngDimensions(frontPath);
    assert.equal(dims.width, 96, `icon width 96: ${name}`);
    assert.equal(dims.height, 96, `icon height 96: ${name}`);
    assert.equal(dims.colorType, 6, `icon RGBA: ${name}`);
    assert.ok(dims.size > 1000, `icon non-empty: ${name}`);
    assert.deepEqual(fs.readFileSync(customPath), fs.readFileSync(frontPath), `custom/frontend byte-identical: ${name}`);
  }

  // Collision guard: kn_brandishspear.png must remain identical to origin/main
  const diff = execFileSync(
    "git",
    ["diff", "--name-only", "origin/main", "--", "custom-assets/icons/kn_brandishspear.png", "ro-survivors-frontend-2026-12-02/assets/icons/kn_brandishspear.png"],
    { cwd: ROOT, encoding: "utf8" },
  ).trim();
  assert.equal(diff, "", "kn_brandishspear.png (Swordsman sword_dance) must NOT be modified");
});

test("standalone-skill-animations.js and index.html cleanly wire Knight reset VFX", () => {
  const sa = fs.readFileSync(path.join(FRONTEND, "standalone-skill-animations.js"), "utf8");
  assert.match(sa, /standalone-knight-reset-vfx\.js/);
  assert.match(sa, /hasKnightResetVfx\(id\)/);
  assert.match(sa, /preloadKnightResetVfx\(id\)/);
  assert.match(sa, /createSpearBoomerangProjectileView/);
  assert.match(sa, /playKnightAdvanced/);
  for (const fn of ["playBowlingBash", "playBrandishSpear", "playChargeAttack", "playPierce", "playAutoCounter"]) {
    assert.match(sa, new RegExp(fn), `standalone-skill-animations.js calls ${fn}`);
  }

  const html = fs.readFileSync(path.join(FRONTEND, "index.html"), "utf8");
  assert.match(html, /href="\.\/standalone-knight-reset-vfx\.js"/);
});
