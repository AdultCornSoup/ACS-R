import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";
import {
  THIEF_RESET_SHEETS,
  THIEF_RESET_SKILLS,
  createEnvenomHitEffect,
  createPoisonBombProjectileView,
  createThrowStoneHitEffect,
  createThrowStoneProjectileView,
  hasThiefResetVfx,
  playCaltrops,
  playFanOfKnives,
  playHiding,
  playPoisonBombSplash,
  playSandAttack,
  playShadowstep,
  preloadAllThiefResetVfx,
  preloadThiefResetVfx,
} from "../ro-survivors-frontend-2026-12-02/standalone-thief-reset-vfx.js";

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const vfxDir = new URL("../ro-survivors-frontend-2026-12-02/assets/vfx/", import.meta.url);
const iconDir = new URL("../ro-survivors-frontend-2026-12-02/assets/icons/", import.meta.url);
const customIconDir = new URL("../custom-assets/icons/", import.meta.url);

function pngSize(buf) {
  assert.deepEqual(buf.subarray(0, 8), PNG_SIG, "valid PNG signature");
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

const EXPECTED_SHEETS = {
  envenom: { frames: 16, fps: 30, loop: false, fw: 128, fh: 128, w: 512, h: 512 },
  hiding: { frames: 18, fps: 30, loop: false, fw: 128, fh: 128, w: 768, h: 384 },
  sand_attack: { frames: 14, fps: 30, loop: false, fw: 192, fh: 128, w: 1344, h: 256 },
  throw_stone_proj: { frames: 8, fps: 30, loop: true, fw: 80, fh: 48, w: 320, h: 96 },
  throw_stone_hit: { frames: 10, fps: 30, loop: false, fw: 96, fh: 96, w: 480, h: 192 },
  poison_bomb_proj: { frames: 8, fps: 30, loop: true, fw: 64, fh: 64, w: 256, h: 128 },
  poison_bomb_splash: { frames: 16, fps: 30, loop: false, fw: 192, fh: 144, w: 768, h: 576 },
  shadowstep: { frames: 14, fps: 30, loop: false, fw: 192, fh: 96, w: 1344, h: 192 },
  fan_of_knives: { frames: 16, fps: 30, loop: false, fw: 224, fh: 224, w: 896, h: 896 },
  caltrops: { frames: 18, fps: 24, loop: true, fw: 96, fh: 72, w: 576, h: 216 },
};

const EXPECTED_ICONS = [
  "tf_poison.png",
  "tf_hiding.png",
  "tf_sprinklesand.png",
  "tf_throwstone.png",
  "tf_double.png",
  "tf_miss.png",
  "tf_steal.png",
  "tf_poisonbomb.png",
  "tf_shadowstep.png",
  "tf_fanofknives.png",
  "tf_caltrops.png",
  "tf_pickstone.png",
  "tf_detoxify.png",
  "tf_backsliding.png",
];

test("all 10 pre-baked thief spritesheets and JSON metadata exist with exact dimensions", () => {
  assert.deepEqual(THIEF_RESET_SKILLS, [
    "envenom",
    "hiding",
    "sand_attack",
    "throw_stone",
    "poison_bomb",
    "shadowstep",
    "fan_of_knives",
    "caltrops",
  ]);
  for (const id of THIEF_RESET_SKILLS) assert.ok(hasThiefResetVfx(id));
  assert.equal(hasThiefResetVfx("sonic_blow"), false);

  for (const [id, exp] of Object.entries(EXPECTED_SHEETS)) {
    const cfg = THIEF_RESET_SHEETS[id];
    assert.ok(cfg, `config exists for ${id}`);
    const meta = JSON.parse(readFileSync(new URL(cfg.json, vfxDir), "utf8"));
    const png = readFileSync(new URL(cfg.png, vfxDir));
    const [w, h] = pngSize(png);
    assert.equal(w, exp.w, `${id} PNG width`);
    assert.equal(h, exp.h, `${id} PNG height`);
    assert.equal(meta.frameCount, exp.frames, `${id} frameCount`);
    assert.equal(meta.fps, exp.fps, `${id} fps`);
    assert.equal(meta.loop, exp.loop, `${id} loop`);
    assert.equal(meta.frameWidth, exp.fw, `${id} frameWidth`);
    assert.equal(meta.frameHeight, exp.fh, `${id} frameHeight`);
    assert.equal(meta.frames.length, exp.frames, `${id} frames array length`);
    for (const f of meta.frames) {
      assert.ok(f.x >= 0 && f.y >= 0 && f.x + f.w <= w && f.y + f.h <= h, `${id} frame in bounds`);
    }
  }
});

test("all 14 thief 96x96 icons exist in assets/icons and custom-assets/icons without touching Assassin icons", () => {
  for (const name of EXPECTED_ICONS) {
    const mainUrl = new URL(name, iconDir);
    const customUrl = new URL(name, customIconDir);
    assert.ok(existsSync(mainUrl), `assets/icons/${name} exists`);
    assert.ok(existsSync(customUrl), `custom-assets/icons/${name} exists`);
    const mainBuf = readFileSync(mainUrl);
    const customBuf = readFileSync(customUrl);
    assert.deepEqual(pngSize(mainBuf), [96, 96], `assets/icons/${name} is 96x96`);
    assert.deepEqual(mainBuf, customBuf, `custom-assets/icons/${name} matches assets/icons/${name}`);
  }
  assert.ok(existsSync(new URL("as_sonicblow.png", customIconDir)));
  assert.ok(existsSync(new URL("asc_edp.png", customIconDir)));
});

test("thief reset VFX runtime preloads, renders nearest-neighbor, scales, rotates, and loops cleanly", async () => {
  const before = {
    document: globalThis.document,
    fetch: globalThis.fetch,
    Image: globalThis.Image,
    URL: globalThis.URL,
  };
  try {
    globalThis.document = {};
    const NativeURL = globalThis.URL;
    globalThis.URL = Object.assign(function(...a) { return new NativeURL(...a); }, { createObjectURL: () => "blob:test", revokeObjectURL() {} });
    globalThis.Image = class {
      naturalWidth = 0;
      naturalHeight = 0;
      async decode() {}
    };
    globalThis.fetch = async url => {
      const file = String(url).replace(/^assets\/vfx\//, "");
      const body = readFileSync(new URL(file, vfxDir));
      return {
        ok: true,
        status: 200,
        async json() { return JSON.parse(body.toString("utf8")); },
        async blob() { return body; },
      };
    };

    await preloadAllThiefResetVfx();
    await preloadThiefResetVfx("throw_stone");
    await preloadThiefResetVfx("poison_bomb");

    class Vec { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; } }
    class Plane { dispose() { this.disposed = true; } }
    class Shader { constructor(opts) { Object.assign(this, opts); } dispose() { this.disposed = true; } }
    class Mesh { constructor(geometry, material) { Object.assign(this, { geometry, material }); } }
    class Rect { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } }
    class Texture {
      constructor(opts = {}) {
        this.source = opts.source ?? { scaleMode: "linear" };
        this.frame = opts.frame ?? new Rect(0, 0, 1, 1);
      }
      static from(image) { return new Texture({ source: { image, scaleMode: "linear" } }); }
    }
    class Sprite {
      constructor(tex) {
        this.texture = tex ?? new Texture();
        this.anchor = { set(x, y = x) { this.x = x; this.y = y; } };
        this.scale = { set(x, y = x) { this.x = x; this.y = y; } };
      }
      destroy() {}
    }
    class Container {
      children = [];
      position = { set(x, y) { this.x = x; this.y = y; } };
      addChild(c) { this.children.push(c); }
      destroy() { this.destroyed = true; }
    }

    const meshes = new Set();
    const maps = [];
    const world = {
      scene: { add: m => meshes.add(m), remove: m => meshes.delete(m) },
      keep: new Set(),
      shared: { camRight: { value: new Vec() }, camUp: { value: new Vec() } },
      terrainMaterial: new Shader({}),
      heightAt: () => 5,
      addGroundSprite: () => {
        const map = { minFilter: 1006, magFilter: 1006, generateMipmaps: true, colorSpace: "srgb" };
        maps.push(map);
        return { mesh: new Mesh(new Plane()), mat: { map, blending: 1, side: 2 }, dispose() {} };
      },
    };
    const fxList = [];
    const game = { player: { x: 100, y: 100 }, world3d: world, addFx(e) { fxList.push(e); } };

    // 1. envenom: PixiJS 16f @ 30fps = 533.3ms
    const envFx = createEnvenomHitEffect(Sprite, Container, 150, 120);
    assert.ok(envFx);
    assert.equal(envFx.view.children[0].texture.source.scaleMode, "nearest");
    assert.equal(envFx.update(530), false);
    assert.equal(envFx.update(10), true);

    // 2. hiding: 18f @ 30fps = 600ms, front renderOrder=20
    assert.ok(playHiding(game, Sprite, Container, 100, 100));
    const hidFx = fxList.at(-1);
    assert.equal(hidFx.update(599), false);
    assert.equal(hidFx.update(2), true);

    // 3. sand_attack: 14f @ 30fps = 466.7ms, cone rotated
    assert.ok(playSandAttack(game, Sprite, Container, 100, 100, Math.PI, 180));
    const saFx = fxList.at(-1);
    assert.equal(saFx.update(460), false);
    assert.equal(saFx.update(10), true);

    // 4. throw_stone: projectile (8f @ 30fps loop) + hit (10f @ 30fps = 333.3ms)
    const tsProj = createThrowStoneProjectileView(Sprite, Container);
    assert.equal(tsProj.children.length, 1);
    assert.equal(tsProj.children[0].texture.source.scaleMode, "nearest");
    tsProj.update(100);
    tsProj.update(300);

    const tsHit = createThrowStoneHitEffect(Sprite, Container, 210, 130);
    assert.ok(tsHit);
    assert.equal(tsHit.update(330), false);
    assert.equal(tsHit.update(10), true);

    // 5. poison_bomb: projectile (8f @ 30fps loop) + splash (16f @ 30fps = 533.3ms)
    const pbProj = createPoisonBombProjectileView(Sprite, Container);
    assert.equal(pbProj.children.length, 1);
    assert.equal(pbProj.children[0].texture.source.scaleMode, "nearest");
    pbProj.update(150);

    assert.ok(playPoisonBombSplash(game, Sprite, Container, 200, 150, 110));
    const pbFx = fxList.at(-1);
    assert.equal(pbFx.update(530), false);
    assert.equal(pbFx.update(10), true);

    // 6. shadowstep: 14f @ 30fps = 466.7ms
    assert.ok(playShadowstep(game, Sprite, Container, 260, 140, 180, 0.3));
    const ssFx = fxList.at(-1);
    assert.equal(ssFx.update(460), false);
    assert.equal(ssFx.update(10), true);

    // 7. fan_of_knives: 16f @ 30fps = 533.3ms
    assert.ok(playFanOfKnives(game, Sprite, Container, 100, 100, 140));
    const fkFx = fxList.at(-1);
    assert.equal(fkFx.update(530), false);
    assert.equal(fkFx.update(10), true);

    // 8. caltrops: 18f @ 24fps loop, ground renderOrder=1.5 (< 2)
    assert.ok(playCaltrops(game, Sprite, Container, 130, 110, 33.6, 4300));
    const ctFx = fxList.at(-1);
    const ctMesh = [...meshes].find(m => m.renderOrder === 1.5);
    assert.ok(ctMesh, "caltrops renders below characters (renderOrder=1.5)");
    assert.equal(ctFx.update(2000), false);
    assert.equal(ctFx.update(2299), false);
    assert.equal(ctFx.update(2), true);

    // All world3d textures use THREE.NearestFilter = 1003
    for (const m of maps) {
      assert.equal(m.minFilter, 1003);
      assert.equal(m.magFilter, 1003);
      assert.equal(m.generateMipmaps, false);
    }
  } finally {
    for (const [k, v] of Object.entries(before)) {
      if (v === undefined) delete globalThis[k]; else globalThis[k] = v;
    }
  }
});

test("standalone-skill-animations.js and soul_linker bundle wire all 8 thief reset skills", () => {
  const animSrc = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/standalone-skill-animations.js", import.meta.url), "utf8");
  for (const sym of [
    "hasThiefResetVfx",
    "preloadThiefResetVfx",
    "createEnvenomHitEffect",
    "playHiding",
    "playSandAttack",
    "createThrowStoneProjectileView",
    "createThrowStoneHitEffect",
    "createPoisonBombProjectileView",
    "playPoisonBombSplash",
    "playShadowstep",
    "playFanOfKnives",
    "playCaltrops",
  ]) {
    assert.ok(animSrc.includes(sym), `standalone-skill-animations.js uses ${sym}`);
  }
  const bundleSrc = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js", import.meta.url), "utf8");
  assert.ok(bundleSrc.includes('skillFX.movingView("throw_stone"'), "throw_stone uses movingView");
  assert.ok(bundleSrc.includes('skillFX.movingView("poison_bomb"'), "poison_bomb uses movingView");
  assert.ok(bundleSrc.includes('skillFX.play(a,"poison_bomb"'), "poison_bomb splash uses skillFX.play");
  assert.ok(bundleSrc.includes('skillFX.play(e,"shadowstep"'), "shadowstep uses skillFX.play");
  assert.ok(bundleSrc.includes('skillFX.play(e,"fan_of_knives"'), "fan_of_knives uses skillFX.play");
  assert.ok(bundleSrc.includes('skillFX.play(e,"caltrops"'), "caltrops uses skillFX.play");
});
