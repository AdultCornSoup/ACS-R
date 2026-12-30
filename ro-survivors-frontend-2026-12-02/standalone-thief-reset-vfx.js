// Candy Kingdom Thief 1st-job pre-baked spritesheet VFX (Batch C: 8 skills, 10 sheets).
// Preloaded transparent PNG + JSON spritesheets, nearest-neighbor scaling, pooled world3d billboards & PixiJS sprite frames.
import { fetchAsset } from "./standalone-asset-timeout.js";

const SHEET_DIR = "assets/vfx/";

export const THIEF_RESET_SKILLS = Object.freeze([
  "envenom",
  "hiding",
  "sand_attack",
  "throw_stone",
  "poison_bomb",
  "shadowstep",
  "fan_of_knives",
  "caltrops",
]);

export const THIEF_RESET_SHEETS = Object.freeze({
  envenom: {
    json: "candy-envenom.json",
    png: "candy-envenom.png",
    loop: false,
  },
  hiding: {
    json: "candy-hiding.json",
    png: "candy-hiding.png",
    renderOrder: 20,
    baseScale: 1.08,
    loop: false,
  },
  sand_attack: {
    json: "candy-sand-attack.json",
    png: "candy-sand-attack.png",
    renderOrder: 20,
    baseRange: 170,
    loop: false,
  },
  throw_stone_proj: {
    json: "candy-throw-stone-proj.json",
    png: "candy-throw-stone-proj.png",
    loop: true,
  },
  throw_stone_hit: {
    json: "candy-throw-stone-hit.json",
    png: "candy-throw-stone-hit.png",
    loop: false,
  },
  poison_bomb_proj: {
    json: "candy-poison-bomb-proj.json",
    png: "candy-poison-bomb-proj.png",
    loop: true,
  },
  poison_bomb_splash: {
    json: "candy-poison-bomb-splash.json",
    png: "candy-poison-bomb-splash.png",
    renderOrder: 20,
    baseRadius: 96,
    loop: false,
  },
  shadowstep: {
    json: "candy-shadowstep.json",
    png: "candy-shadowstep.png",
    renderOrder: 20,
    baseDist: 150,
    loop: false,
  },
  fan_of_knives: {
    json: "candy-fan-of-knives.json",
    png: "candy-fan-of-knives.png",
    renderOrder: 20,
    baseRadius: 102,
    loop: false,
  },
  caltrops: {
    json: "candy-caltrops.json",
    png: "candy-caltrops.png",
    renderOrder: 1.5, // terrain=0, water=1, back/ground=1.5, characters/enemies=2..3, front=20
    baseRadius: 33.6,
    loop: true,
  },
});

export function hasThiefResetVfx(id) {
  return THIEF_RESET_SKILLS.includes(id);
}

const VERT = `
  uniform vec3 camRight;
  uniform vec3 camUp;
  uniform vec3 center;
  uniform vec4 rect;
  uniform vec4 uvRect;
  uniform vec2 turn;
  varying vec2 vUv;
  void main() {
    vec2 c = vec2(position.x + 0.5, 0.5 - position.y);
    vUv = uvRect.xy + c * uvRect.zw;
    vec2 p = rect.xy + c * rect.zw;
    vec2 q = vec2(p.x * turn.x - p.y * turn.y, p.x * turn.y + p.y * turn.x);
    vec3 wp = center + camRight * q.x - camUp * q.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }`;

const FRAG = `
  uniform sampler2D map;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(map, vUv);
    if (t.a <= 0.004) discard;
    gl_FragColor = t;
  }`;

const assets = Object.create(null);
const loadings = Object.create(null);
const sharedTextures = Object.create(null);
const pixiFrameCache = Object.create(null);
const runtimes = new WeakMap();

function preloadSheet(sheetId) {
  const cfg = THIEF_RESET_SHEETS[sheetId];
  if (!cfg || globalThis.__roHeadless || typeof document === "undefined") return;
  if (assets[sheetId]) return Promise.resolve(assets[sheetId]);
  return loadings[sheetId] ??= (async () => {
    const jsonRes = await fetchAsset(fetch, SHEET_DIR + cfg.json, {}, 15000);
    if (!jsonRes.ok) throw Error(`Thief reset VFX ${sheetId} JSON HTTP ${jsonRes.status}`);
    const meta = await jsonRes.json();
    const imgRes = await fetchAsset(fetch, SHEET_DIR + cfg.png, {}, 15000);
    if (!imgRes.ok) throw Error(`Thief reset VFX ${sheetId} PNG HTTP ${imgRes.status}`);
    const blobUrl = URL.createObjectURL(await imgRes.blob());
    const image = new Image();
    try {
      image.src = blobUrl;
      await image.decode();
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
    const frames = (Array.isArray(meta.frames) ? meta.frames : []).map(entry => ({
      x: entry.x,
      y: entry.y,
      w: entry.w ?? meta.frameWidth,
      h: entry.h ?? meta.frameHeight,
    }));
    const frameW = meta.frameWidth ?? frames[0]?.w ?? 128;
    const frameH = meta.frameHeight ?? frames[0]?.h ?? 128;
    const anchorX = Array.isArray(meta.anchor) ? meta.anchor[0] : frameW / 2;
    const anchorY = Array.isArray(meta.anchor) ? meta.anchor[1] : frameH / 2;
    assets[sheetId] = {
      image,
      texW: image.naturalWidth || (meta.columns ? meta.columns * frameW : frameW),
      texH: image.naturalHeight || (meta.rows ? meta.rows * frameH : frameH),
      fps: meta.fps || 30,
      frameCount: meta.frameCount || frames.length,
      frameW,
      frameH,
      anchorX,
      anchorY,
      loop: meta.loop ?? cfg.loop,
      renderOrder: cfg.renderOrder ?? 20,
      frames,
    };
    return assets[sheetId];
  })().catch(error => {
    loadings[sheetId] = undefined;
    console.warn(`Cannot load thief reset VFX ${sheetId}`, error);
  });
}

export function preloadThiefResetVfx(id) {
  if (id === "throw_stone") {
    return Promise.all([preloadSheet("throw_stone_proj"), preloadSheet("throw_stone_hit")]);
  }
  if (id === "poison_bomb") {
    return Promise.all([preloadSheet("poison_bomb_proj"), preloadSheet("poison_bomb_splash")]);
  }
  if (THIEF_RESET_SHEETS[id]) return preloadSheet(id);
}

export function preloadAllThiefResetVfx() {
  return Promise.all(Object.keys(THIEF_RESET_SHEETS).map(preloadSheet));
}

function getRuntime(w3, sheetId, Texture) {
  let byId = runtimes.get(w3);
  if (!byId) {
    byId = Object.create(null);
    runtimes.set(w3, byId);
  }
  if (byId[sheetId]) return byId[sheetId];
  const asset = assets[sheetId];
  const pool = [];
  function instance() {
    const V3 = w3.shared.camUp.value.constructor;
    const Shader = w3.terrainMaterial.constructor;
    const center = { value: new V3() };
    sharedTextures[sheetId] ??= Texture.from(asset.image);
    const probe = w3.addGroundSprite(sharedTextures[sheetId], false, true);
    const Mesh = probe.mesh.constructor;
    const Plane = probe.mesh.geometry.constructor;
    const { map, blending, side } = probe.mat;
    probe.dispose();
    // Nearest-neighbor scaling (THREE.NearestFilter = 1003), no mipmaps, raw sRGB.
    if (map.minFilter !== 1003 || map.magFilter !== 1003 || map.colorSpace !== "" || map.generateMipmaps) {
      map.colorSpace = "";
      map.minFilter = map.magFilter = 1003;
      map.generateMipmaps = false;
      map.needsUpdate = true;
    }
    const rect = { value: { x: 0, y: 0, z: 0, w: 0 } };
    const uvRect = { value: { x: 0, y: 0, z: 0, w: 0 } };
    const turn = { value: { x: 1, y: 0 } };
    const mesh = new Mesh(new Plane(1, 1), new Shader({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        camRight: w3.shared.camRight,
        camUp: w3.shared.camUp,
        center,
        rect,
        uvRect,
        turn,
        map: { value: map },
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending,
      side,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = asset.renderOrder;
    mesh.visible = false;
    w3.scene.add(mesh);
    w3.keep.add(mesh);

    let scale = 1;
    let flipX = false;
    let flipY = false;
    return {
      start(x, y, s, fx, fy, angle) {
        center.value.set(x, w3.heightAt(x, y), y);
        scale = s;
        flipX = !!fx;
        flipY = !!fy;
        turn.value.x = Math.cos(angle || 0);
        turn.value.y = Math.sin(angle || 0);
      },
      show(frame) {
        const f = frame >= 0 ? asset.frames[frame] : null;
        mesh.visible = !!f;
        if (!f) return;
        const uv = uvRect.value;
        const r = rect.value;
        if (flipX) {
          uv.x = (f.x + f.w) / asset.texW;
          uv.z = -f.w / asset.texW;
          r.x = -(f.w - asset.anchorX) * scale;
        } else {
          uv.x = f.x / asset.texW;
          uv.z = f.w / asset.texW;
          r.x = -asset.anchorX * scale;
        }
        if (flipY) {
          uv.y = (f.y + f.h) / asset.texH;
          uv.w = -f.h / asset.texH;
          r.y = -(f.h - asset.anchorY) * scale;
        } else {
          uv.y = f.y / asset.texH;
          uv.w = f.h / asset.texH;
          r.y = -asset.anchorY * scale;
        }
        r.z = f.w * scale;
        r.w = f.h * scale;
      },
    };
  }
  const rt = {
    take: () => pool.pop() ?? instance(),
    give: item => { item.show(-1); pool.push(item); },
  };
  byId[sheetId] = rt;
  return rt;
}

function playWorldSheet(game, Sprite, Container, sheetId, x, y, options = {}) {
  const w3 = game?.world3d;
  if (!w3?.scene || !w3.addGroundSprite || !Sprite || !Container) return false;
  const asset = assets[sheetId];
  if (!asset) {
    preloadSheet(sheetId);
    return false;
  }
  const probe = new Sprite();
  const Texture = probe.texture?.constructor;
  probe.destroy?.();
  if (!Texture?.from) return false;

  const {
    scale = 1,
    flipX = false,
    flipY = false,
    angle = 0,
    durationMs = 0,
    loop = asset.loop,
  } = options;

  const rt = getRuntime(w3, sheetId, Texture);
  const item = rt.take();
  item.start(x, y, scale, flipX, flipY, angle);
  item.show(0);

  const view = new Container();
  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      rt.give(item);
    }
  };
  const origDestroy = view.destroy?.bind(view);
  if (origDestroy) {
    view.destroy = (...args) => {
      release();
      return origDestroy(...args);
    };
  }

  let elapsed = 0;
  let shown = 0;
  const fps = asset.fps;
  const totalFrames = asset.frameCount;
  const maxMs = loop ? (durationMs > 0 ? durationMs : 4300) : 0;

  game.addFx({
    view,
    upright: true,
    animation: "candy_" + sheetId,
    anchor: { x, y },
    update(ms) {
      elapsed += ms;
      if (loop) {
        if (elapsed >= maxMs) {
          release();
          return true;
        }
        const frame = Math.floor(elapsed * fps / 1000) % totalFrames;
        if (frame !== shown) item.show(shown = frame);
        return false;
      }
      const frame = Math.floor(elapsed * fps / 1000);
      if (frame >= totalFrames) {
        release();
        return true;
      }
      if (frame !== shown) item.show(shown = frame);
      return false;
    },
  }, false);
  return true;
}

export function playHiding(game, Sprite, Container, x, y) {
  return playWorldSheet(game, Sprite, Container, "hiding", x, y, {
    scale: THIEF_RESET_SHEETS.hiding.baseScale,
    loop: false,
  });
}

export function playSandAttack(game, Sprite, Container, x, y, angle, reach) {
  const r = Number.isFinite(reach) && reach > 0 ? reach : 180;
  const a = Number.isFinite(angle) ? angle : 0;
  const cs = Math.cos(a);
  const sn = Math.sin(a) * 0.72;
  const screenAngle = Math.atan2(sn, cs);
  const projLen = Math.hypot(cs, sn);
  const flipY = Math.cos(screenAngle) < 0;
  const scale = (r / THIEF_RESET_SHEETS.sand_attack.baseRange) * Math.max(0.75, projLen);
  return playWorldSheet(game, Sprite, Container, "sand_attack", x, y, {
    scale,
    flipX: false,
    flipY,
    angle: screenAngle,
    loop: false,
  });
}

export function playPoisonBombSplash(game, Sprite, Container, x, y, radius) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : 110;
  const scale = (r / THIEF_RESET_SHEETS.poison_bomb_splash.baseRadius) * 1.15;
  return playWorldSheet(game, Sprite, Container, "poison_bomb_splash", x, y, {
    scale,
    loop: false,
  });
}

export function playShadowstep(game, Sprite, Container, x, y, dist, angle) {
  const d = Number.isFinite(dist) && dist > 0 ? dist : THIEF_RESET_SHEETS.shadowstep.baseDist;
  const a = Number.isFinite(angle) ? angle : 0;
  const cs = Math.cos(a);
  const sn = Math.sin(a) * 0.72;
  const screenAngle = Math.atan2(sn, cs);
  const projLen = Math.hypot(cs, sn);
  const flipY = Math.cos(screenAngle) < 0;
  const rawScale = (d / THIEF_RESET_SHEETS.shadowstep.baseDist) * Math.max(0.75, projLen);
  const scale = Math.max(0.85, Math.min(2.2, rawScale));
  return playWorldSheet(game, Sprite, Container, "shadowstep", x, y, {
    scale,
    flipX: false,
    flipY,
    angle: screenAngle,
    loop: false,
  });
}

export function playFanOfKnives(game, Sprite, Container, x, y, radius) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : 140;
  const scale = r / THIEF_RESET_SHEETS.fan_of_knives.baseRadius;
  return playWorldSheet(game, Sprite, Container, "fan_of_knives", x, y, {
    scale,
    loop: false,
  });
}

export function playCaltrops(game, Sprite, Container, x, y, radius, durationMs) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : THIEF_RESET_SHEETS.caltrops.baseRadius;
  const dur = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 4300;
  const scale = (r / THIEF_RESET_SHEETS.caltrops.baseRadius) * 0.92;
  return playWorldSheet(game, Sprite, Container, "caltrops", x, y, {
    scale,
    loop: true,
    durationMs: dur,
  });
}

function getPixiFrames(Sprite, sheetId) {
  const asset = assets[sheetId];
  if (!asset || !Sprite) return null;
  if (pixiFrameCache[sheetId]) return pixiFrameCache[sheetId];
  const probe = new Sprite();
  const Texture = probe.texture?.constructor;
  const Rect = probe.texture?.frame?.constructor;
  probe.destroy?.();
  if (!Texture?.from || !Rect) return null;
  const base = Texture.from(asset.image);
  if (base.source) base.source.scaleMode = "nearest";
  const frames = asset.frames.map(f => {
    const tex = new Texture({
      source: base.source,
      frame: new Rect(f.x, f.y, f.w, f.h),
    });
    if (tex.source) tex.source.scaleMode = "nearest";
    return tex;
  });
  pixiFrameCache[sheetId] = { asset, frames };
  return pixiFrameCache[sheetId];
}

function createPixiProjectileView(Sprite, Container, sheetId, spriteScale, fallback) {
  const view = new Container();
  let sprite = null;
  let placeholder = null;
  let elapsed = 0;
  let shown = -1;

  function attach() {
    const pack = getPixiFrames(Sprite, sheetId);
    if (!pack) {
      preloadSheet(sheetId);
      return false;
    }
    sprite = new Sprite(pack.frames[0]);
    sprite.anchor.set(
      pack.asset.anchorX / pack.asset.frameW,
      pack.asset.anchorY / pack.asset.frameH,
    );
    sprite.scale?.set?.(spriteScale);
    view.addChild(sprite);
    shown = 0;
    if (placeholder) {
      placeholder.destroy?.();
      placeholder = null;
    }
    return true;
  }

  if (!attach() && fallback) {
    placeholder = fallback();
    if (placeholder) view.addChild(placeholder);
  }

  view.update = ms => {
    elapsed += ms;
    if (!sprite && !attach()) return;
    const pack = pixiFrameCache[sheetId];
    if (!pack) return;
    const frame = Math.floor(elapsed * pack.asset.fps / 1000) % pack.asset.frameCount;
    if (frame !== shown) {
      shown = frame;
      sprite.texture = pack.frames[frame];
    }
  };
  view.animation = "candy_" + sheetId;
  return view;
}

function createPixiHitEffect(Sprite, Container, sheetId, spriteScale, x, y) {
  const pack = getPixiFrames(Sprite, sheetId);
  if (!pack) {
    preloadSheet(sheetId);
    return null;
  }
  const view = new Container();
  view.position.set(x, y);
  const sprite = new Sprite(pack.frames[0]);
  sprite.anchor.set(
    pack.asset.anchorX / pack.asset.frameW,
    pack.asset.anchorY / pack.asset.frameH,
  );
  sprite.scale?.set?.(spriteScale);
  view.addChild(sprite);
  let elapsed = 0;
  let shown = 0;
  return {
    view,
    upright: true,
    anchor: { x, y },
    animation: "candy_" + sheetId,
    update(ms) {
      elapsed += ms;
      const frame = Math.floor(elapsed * pack.asset.fps / 1000);
      if (frame >= pack.asset.frameCount) return true;
      if (frame !== shown) {
        shown = frame;
        sprite.texture = pack.frames[frame];
      }
      return false;
    },
  };
}

export function createEnvenomHitEffect(Sprite, Container, x, y) {
  return createPixiHitEffect(Sprite, Container, "envenom", 0.95, x, y);
}

export function createThrowStoneProjectileView(Sprite, Container, fallback) {
  return createPixiProjectileView(Sprite, Container, "throw_stone_proj", 0.82, fallback);
}

export function createThrowStoneHitEffect(Sprite, Container, x, y) {
  return createPixiHitEffect(Sprite, Container, "throw_stone_hit", 0.92, x, y);
}

export function createPoisonBombProjectileView(Sprite, Container, fallback) {
  return createPixiProjectileView(Sprite, Container, "poison_bomb_proj", 0.48, fallback);
}
