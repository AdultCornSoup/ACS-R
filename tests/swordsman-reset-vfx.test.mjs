import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const FRONTEND = path.resolve("ro-survivors-frontend-2026-12-02");
const VFX_DIR = path.join(FRONTEND, "assets/vfx");
const ICONS_DIR = path.join(FRONTEND, "assets/icons");
const CUSTOM_ICONS_DIR = path.resolve("custom-assets/icons");
const VFX_MODULE = path.join(FRONTEND, "standalone-swordsman-reset-vfx.js");

const EXPECTED_SHEETS = [
  "candy-sword-dance",
  "candy-endure",
  "candy-shield-bash-proj",
  "candy-shield-bash-hit",
  "candy-provoke",
  "candy-demoralizing-shout",
  "candy-hp-recovery",
];

const EXPECTED_ICONS = [
  "kn_brandishspear.png",
  "sm_endure.png",
  "sm_autoberserk.png",
  "sm_bash.png",
  "dc_scream.png",
  "sm_recovery.png",
  "sm_sword.png",
  "sm_twohand.png",
  "sm_fatalblow.png",
  "sm_movingrecovery.png",
];

test("standalone-swordsman-reset-vfx.js exports expected skills, sheets and zero-leak architecture", async () => {
  const src = fs.readFileSync(VFX_MODULE, "utf8");
  assert.doesNotMatch(src, /CanvasTexture/, "must not use CanvasTexture");
  assert.doesNotMatch(src, /createElement/, "must not call document.createElement");
  assert.ok(src.includes("pool.pop()"), "must reuse pooled world3d billboards");
  assert.ok(src.includes("pool.push("), "must return billboards to pool");
  assert.ok(src.includes("minFilter = map.magFilter = 1003"), "must use NearestFilter (1003)");

  const mod = await import("../ro-survivors-frontend-2026-12-02/standalone-swordsman-reset-vfx.js");
  assert.deepEqual([...mod.SWORDSMAN_RESET_SKILLS], [
    "sword_dance",
    "endure",
    "shield_bash",
    "provoke",
    "demoralizing_shout",
    "hp_recovery",
  ]);
  for (const s of mod.SWORDSMAN_RESET_SKILLS) {
    assert.equal(mod.hasSwordsmanResetVfx(s), true);
  }
  assert.equal(mod.hasSwordsmanResetVfx("bash"), false);
  assert.equal(typeof mod.playSwordDance, "function");
  assert.equal(typeof mod.playEndure, "function");
  assert.equal(typeof mod.playDemoralizingShout, "function");
  assert.equal(typeof mod.playHpRecovery, "function");
  assert.equal(typeof mod.playShieldBashHit, "function");
  assert.equal(typeof mod.createShieldBashModel, "function");
  assert.equal(typeof mod.createProvokeHitEffect, "function");
});

test("all 7 Swordsman VFX PNG+JSON pairs and CREDITS-pixelfx.txt exist and are valid", () => {
  for (const stem of EXPECTED_SHEETS) {
    const pngPath = path.join(VFX_DIR, `${stem}.png`);
    const jsonPath = path.join(VFX_DIR, `${stem}.json`);
    assert.ok(fs.existsSync(pngPath), `missing ${pngPath}`);
    assert.ok(fs.existsSync(jsonPath), `missing ${jsonPath}`);
    const meta = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    assert.ok(meta.frameCount >= 1 && meta.frameCount <= 36, `${stem} frameCount ${meta.frameCount} out of 1..36`);
    assert.equal(meta.frames.length, meta.frameCount, `${stem} frames length mismatch`);
    assert.ok(meta.frameWidth > 0 && meta.frameHeight > 0, `${stem} invalid frame dimensions`);
    assert.ok(Array.isArray(meta.anchor) && meta.anchor.length === 2, `${stem} missing anchor`);
  }
  const shoutMeta = JSON.parse(fs.readFileSync(path.join(VFX_DIR, "candy-demoralizing-shout.json"), "utf8"));
  assert.equal(shoutMeta.pixelfxId, "explosions/plasma-explosion");
  const creditsPath = path.join(VFX_DIR, "CREDITS-pixelfx.txt");
  assert.ok(fs.existsSync(creditsPath), "missing CREDITS-pixelfx.txt");
  assert.match(fs.readFileSync(creditsPath, "utf8"), /MIT/i, "CREDITS-pixelfx.txt must include MIT license");
});

test("all 10 Swordsman 96x96 PNG icons exist in assets/icons and custom-assets/icons", () => {
  for (const name of EXPECTED_ICONS) {
    for (const dir of [ICONS_DIR, CUSTOM_ICONS_DIR]) {
      const p = path.join(dir, name);
      assert.ok(fs.existsSync(p), `missing ${p}`);
      const buf = fs.readFileSync(p);
      assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${p} is not PNG`);
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      assert.equal(w, 96, `${p} width != 96`);
      assert.equal(h, 96, `${p} height != 96`);
    }
  }
});

test("index.html and standalone-skill-animations.js wire standalone-swordsman-reset-vfx.js", () => {
  const html = fs.readFileSync(path.join(FRONTEND, "index.html"), "utf8");
  assert.match(html, /standalone-swordsman-reset-vfx.js/);
  const sa = fs.readFileSync(path.join(FRONTEND, "standalone-skill-animations.js"), "utf8");
  assert.ok(sa.includes("standalone-swordsman-reset-vfx.js"));
  assert.match(sa, /hasSwordsmanResetVfx/);
  assert.match(sa, /playSwordDance/);
  assert.match(sa, /playEndure/);
  assert.match(sa, /playDemoralizingShout/);
  assert.match(sa, /playHpRecovery/);
  assert.match(sa, /playShieldBashHit/);
  assert.match(sa, /createProvokeHitEffect/);
  assert.match(sa, /createShieldBashModel/);
});
