import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  CRUSADER_ADVANCED_SKILL_IDS,
  CRUSADER_RESET_SHEETS,
  CRUSADER_RESET_SKILL_IDS,
  hasCrusaderResetVfx,
  isCrusaderAdvancedSkill,
} from "../ro-survivors-frontend-2026-12-02/standalone-crusader-reset-vfx.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FRONTEND = path.join(ROOT, "ro-survivors-frontend-2026-12-02");
const CUSTOM_ICONS = path.join(ROOT, "custom-assets", "icons");
const FRONTEND_ICONS = path.join(FRONTEND, "assets", "icons");

const EXPECTED_SKILLS = [
  "grand_cross",
  "shield_boomerang",
  "auto_guard",
  "spear_quicken",
  "shield_charge",
  "holy_cross",
  "advanced_martyr",
  "advanced_defender",
  "advanced_pressure",
  "advanced_gospel",
  "advanced_shield_chain",
  "advanced_reflect_shield",
];

const EXPECTED_ICONS = [
  "cr_grandcross.png",
  "cr_shieldboomerang.png",
  "cr_spearquicken.png",
  "cr_shieldcharge.png",
  "cr_holycross.png",
  "cr_autoguard.png",
  "cr_providence.png",
  "cr_devotion.png",
  "cr_trust.png",
  "cr_shrink.png",
  "pa_sacrifice.png",
  "cr_defender.png",
  "pa_pressure.png",
  "pa_gospel.png",
  "pa_shieldchain.png",
  "cr_reflectshield.png",
];

const PROTECTED_CREATOR_CR_ICONS = [
  "cr_aciddemonstration.png",
  "cr_alchemy.png",
  "cr_cultivation.png",
  "cr_fullprotection.png",
  "cr_slimpitcher.png",
  "cr_synthesispotion.png",
];

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `valid PNG signature: ${filePath}`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25];
  return { width, height, colorType, size: buf.length };
}

test("Crusader & Paladin reset module registers all 12 skills with valid pre-baked manifests & PNGs", () => {
  assert.deepEqual([...CRUSADER_RESET_SKILL_IDS].sort(), [...EXPECTED_SKILLS].sort());
  assert.equal(CRUSADER_ADVANCED_SKILL_IDS.length, 6);

  for (const id of EXPECTED_SKILLS) {
    assert.equal(hasCrusaderResetVfx(id), true, `hasCrusaderResetVfx(${id})`);
    assert.equal(isCrusaderAdvancedSkill(id), id.startsWith("advanced_"), `isCrusaderAdvancedSkill(${id})`);

    const cfg = CRUSADER_RESET_SHEETS[id];
    assert.ok(cfg, `sheet config exists for ${id}`);
    const pngPath = path.join(FRONTEND, cfg.png);
    const jsonPath = path.join(FRONTEND, cfg.json);
    assert.ok(fs.existsSync(pngPath), `PNG exists: ${cfg.png}`);
    assert.ok(fs.existsSync(jsonPath), `JSON exists: ${cfg.json}`);

    const dims = readPngDimensions(pngPath);
    assert.equal(dims.colorType, 6, `RGBA PNG for ${id}`);
    assert.ok(dims.size > 10000, `non-empty spritesheet PNG for ${id}`);

    const meta = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    assert.ok(Array.isArray(meta.frames) && meta.frames.length >= 16, `frames array valid for ${id}`);
    assert.equal(meta.frameCount, meta.frames.length, `frameCount matches frames.length for ${id}`);
    assert.equal(meta.fps, 30, `30fps manifest for ${id}`);
    assert.ok(meta.frameWidth > 0 && meta.frameHeight > 0, `positive frame dimensions for ${id}`);
    assert.ok(Array.isArray(meta.anchor) && meta.anchor.length === 2, `anchor pair for ${id}`);

    for (const f of meta.frames) {
      assert.ok(f.x >= 0 && f.y >= 0, `non-negative frame origin for ${id}`);
      assert.ok(f.x + f.w <= dims.width, `frame x+w within PNG width for ${id}`);
      assert.ok(f.y + f.h <= dims.height, `frame y+h within PNG height for ${id}`);
    }
  }
});

test("standalone-crusader-reset-vfx.js enforces zero-lag pre-baked architecture (no CanvasTexture, pooled, nearest)", () => {
  const src = fs.readFileSync(path.join(FRONTEND, "standalone-crusader-reset-vfx.js"), "utf8");
  assert.doesNotMatch(src, /CanvasTexture/, "must NOT use THREE.CanvasTexture");
  assert.doesNotMatch(src, /createElement\(\s*["']canvas["']\s*\)/, "must NOT allocate runtime canvas");
  assert.doesNotMatch(src, /getContext\(\s*["']2d["']\s*\)/, "must NOT draw on 2D canvas at runtime");
  assert.match(src, /minFilter\s*=\s*map\.magFilter\s*=\s*1003/, "must use THREE.NearestFilter (1003)");
  assert.match(src, /scaleMode\s*=\s*["']nearest["']/, "must use Pixi nearest scaleMode");
  assert.match(src, /const pool = \[\]/, "must pool billboard meshes");
  assert.match(src, /function preloadSheet\(/, "must preload sheets");
});

test("All 16 Crusader & Paladin 96x96 icons are RGBA, byte-identical across both dirs, and 6 Creator cr_* icons are untouched", () => {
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

  // Collision guard: all 6 Creator cr_* icons must remain identical to origin/main
  const guardedPaths = PROTECTED_CREATOR_CR_ICONS.flatMap(name => [
    `custom-assets/icons/${name}`,
    `ro-survivors-frontend-2026-12-02/assets/icons/${name}`,
  ]);
  const diff = execFileSync(
    "git",
    ["diff", "--name-only", "origin/main", "--", ...guardedPaths],
    { cwd: ROOT, encoding: "utf8" },
  ).trim();
  assert.equal(diff, "", "All 6 Creator cr_* icons must NOT be modified");
});

test("standalone-skill-animations.js and index.html cleanly wire Crusader reset VFX", () => {
  const sa = fs.readFileSync(path.join(FRONTEND, "standalone-skill-animations.js"), "utf8");
  assert.match(sa, /standalone-crusader-reset-vfx\.js/);
  assert.match(sa, /hasCrusaderResetVfx\(id\)/);
  assert.match(sa, /preloadCrusaderResetVfx\(id\)/);
  assert.match(sa, /createShieldBoomerangProjectileView/);
  assert.match(sa, /playCrusaderAdvanced/);
  for (const fn of ["playGrandCross", "playAutoGuard", "playSpearQuicken", "playShieldCharge", "playHolyCross"]) {
    assert.match(sa, new RegExp(fn), `standalone-skill-animations.js calls ${fn}`);
  }

  const html = fs.readFileSync(path.join(FRONTEND, "index.html"), "utf8");
  assert.match(html, /href="\.\/standalone-crusader-reset-vfx\.js"/);
});
