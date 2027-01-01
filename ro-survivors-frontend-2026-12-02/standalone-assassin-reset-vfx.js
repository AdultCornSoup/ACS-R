// Candy Kingdom Assassin / Assassin Cross pre-baked hi-bit spritesheet VFX v2
// (6 skills, 7 sheet pairs: sonic_blow, grimtooth, venom_knife [proj+hit], venom_dust,
//  advanced_meteor_assault, advanced_soul_rend [v4 3-stage choreography]).
// Preloaded transparent PNG + JSON spritesheets, nearest-neighbor scaling,
// object-pooled world3d billboards & PixiJS sprite frames, zero dynamic canvas textures.
import { fetchAsset } from "./standalone-asset-timeout.js";

const SHEET_DIR = "assets/vfx/";

export const ASSASSIN_RESET_SKILLS = Object.freeze([
  "sonic_blow",
  "grimtooth",
  "venom_knife",
  "venom_dust",
  "advanced_meteor_assault",
  "advanced_soul_rend",
]);

export const ASSASSIN_RESET_SHEETS = Object.freeze({
  sonic_blow: {
    json: "candy-sonic-blow.json",
    png: "candy-sonic-blow.png",
    renderOrder: 20,
    baseScale: 0.85,
    loop: false,
  },
  grimtooth: {
    json: "candy-grimtooth.json",
    png: "candy-grimtooth.png",
    renderOrder: 20,
    baseRange: 246,
    loop: false,
  },
  venom_knife_proj: {
    json: "candy-venom-knife-proj.json",
    png: "candy-venom-knife-proj.png",
    loop: true,
  },
  venom_knife_hit: {
    json: "candy-venom-knife-hit.json",
    png: "candy-venom-knife-hit.png",
    loop: false,
  },
  venom_dust: {
    json: "candy-venom-dust.json",
    png: "candy-venom-dust.png",
    renderOrder: 1.5, // terrain=0, water=1, back/ground=1.5, characters/enemies=2..3, front=20
    baseRadius: 100,
    loop: true,
  },
  advanced_meteor_assault: {
    json: "candy-meteor-assault.json",
    png: "candy-meteor-assault.png",
    renderOrder: 20,
    baseRadius: 155,
    baseScale: 1.08,
    loop: false,
  },
  advanced_soul_rend: {
    json: "candy-soul-breaker.json",
    png: "candy-soul-breaker.png",
    renderOrder: 20,
    baseRadius: 95,
    baseScale: 0.96,
    loop: false,
  },
});

export function hasAssassinResetVfx(id) {
  return ASSASSIN_RESET_SKILLS.includes(id);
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
  const cfg = ASSASSIN_RESET_SHEETS[sheetId];
  if (!cfg || globalThis.__roHeadless || typeof document === "undefined") return;
  if (assets[sheetId]) return Promise.resolve(assets[sheetId]);
  return loadings[sheetId] ??= (async () => {
    const jsonRes = await fetchAsset(fetch, SHEET_DIR + cfg.json, {}, 15000);
    if (!jsonRes.ok) throw Error(`Assassin reset VFX ${sheetId} JSON HTTP ${jsonRes.status}`);
    const meta = await jsonRes.json();
    const imgRes = await fetchAsset(fetch, SHEET_DIR + cfg.png, {}, 15000);
    if (!imgRes.ok) throw Error(`Assassin reset VFX ${sheetId} PNG HTTP ${imgRes.status}`);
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
      frameW,
      frameH,
      fps: meta.fps ?? 30,
      frameCount: frames.length,
      anchorX,
      anchorY,
      loop: meta.loop ?? cfg.loop,
      renderOrder: cfg.renderOrder ?? 20,
      frames,
    };
    return assets[sheetId];
  })().catch(error => {
    loadings[sheetId] = undefined;
    console.warn(`Cannot load assassin reset VFX ${sheetId}`, error);
  });
}

export function preloadAssassinResetVfx(id) {
  if (id === "venom_knife") {
    return Promise.all([preloadSheet("venom_knife_proj"), preloadSheet("venom_knife_hit")]);
  }
  if (ASSASSIN_RESET_SHEETS[id]) return preloadSheet(id);
}

export function preloadAllAssassinResetVfx() {
  return Promise.all(Object.keys(ASSASSIN_RESET_SHEETS).map(preloadSheet));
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
  const maxMs = loop ? (durationMs > 0 ? durationMs : 6000) : 0;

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

export function playSonicBlow(game, Sprite, Container, x, y) {
  const p = game?.player;
  let flipX = false;
  if (p) {
    const dx = x - p.x;
    if (Math.abs(dx) >= 1) flipX = dx < 0;
    else if (typeof p.facingX === "number" && p.facingX !== 0) flipX = p.facingX < 0;
  }
  return playWorldSheet(game, Sprite, Container, "sonic_blow", x, y, {
    scale: ASSASSIN_RESET_SHEETS.sonic_blow.baseScale,
    flipX,
    loop: false,
  });
}

export function playGrimtooth(game, Sprite, Container, x, y, angle, reach) {
  const r = Number.isFinite(reach) && reach > 0 ? reach : 250;
  const a = Number.isFinite(angle) ? angle : 0;
  const cs = Math.cos(a);
  const sn = Math.sin(a) * 0.72;
  const screenAngle = Math.atan2(sn, cs);
  const projLen = Math.hypot(cs, sn);
  const flipY = Math.cos(screenAngle) < 0;
  const scale = (r / ASSASSIN_RESET_SHEETS.grimtooth.baseRange) * Math.max(0.72, projLen);
  return playWorldSheet(game, Sprite, Container, "grimtooth", x, y, {
    scale,
    flipX: false,
    flipY,
    angle: screenAngle,
    loop: false,
  });
}

export function playVenomDust(game, Sprite, Container, x, y, radius, durationMs) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : ASSASSIN_RESET_SHEETS.venom_dust.baseRadius;
  const dur = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 6000;
  const scale = r / ASSASSIN_RESET_SHEETS.venom_dust.baseRadius;
  return playWorldSheet(game, Sprite, Container, "venom_dust", x, y, {
    scale,
    loop: true,
    durationMs: dur,
  });
}

function directionToTarget(game, at) {
  const p = game?.player;
  if (!p) return 0;
  const a = game.screenPos?.(p.x, p.y);
  const b = game.screenPos?.(at.x, at.y);
  const dx = b && a ? b.x - a.x : at.x - p.x;
  const dy = b && a ? b.y - a.y : (at.y - p.y) * 0.75;
  return Math.hypot(dx, dy) > 0.001
    ? Math.atan2(dy, dx)
    : Math.atan2((p.facingY || 0) * 0.75, p.facingX || 1);
}

export function playMeteorAssault(game, Sprite, Container, x, y, radius) {
  const cfg = ASSASSIN_RESET_SHEETS.advanced_meteor_assault;
  const r = Number.isFinite(radius) && radius > 0 ? radius : cfg.baseRadius;
  const scale = Math.max(0.85, Math.min(1.65, (r / cfg.baseRadius) * cfg.baseScale));
  return playWorldSheet(game, Sprite, Container, "advanced_meteor_assault", x, y, {
    scale,
    loop: false,
  });
}

export function playSoulRend(game, Sprite, Container, at, radius) {
  if (!Number.isFinite(at?.x) || !Number.isFinite(at?.y)) return false;
  const cfg = ASSASSIN_RESET_SHEETS.advanced_soul_rend;
  const r = Number.isFinite(radius) && radius > 0 ? radius : cfg.baseRadius;
  const scale = Math.max(0.85, Math.min(1.5, (r / cfg.baseRadius) * cfg.baseScale));
  const screenAngle = directionToTarget(game, at);
  const flipY = Math.cos(screenAngle) < 0;
  return playWorldSheet(game, Sprite, Container, "advanced_soul_rend", at.x, at.y, {
    scale,
    flipX: false,
    flipY,
    angle: screenAngle,
    loop: false,
  });
}

export function playAssassinAdvanced(game, Sprite, Container, id, at, radius) {
  if (!Number.isFinite(at?.x) || !Number.isFinite(at?.y)) return false;
  if (id === "advanced_meteor_assault") {
    return playMeteorAssault(game, Sprite, Container, at.x, at.y, radius);
  }
  if (id === "advanced_soul_rend") {
    return playSoulRend(game, Sprite, Container, at, radius);
  }
  return false;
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

export function createVenomKnifeProjectileView(Sprite, Container, fallback) {
  const view = new Container();
  let sprite = null;
  let placeholder = null;
  let elapsed = 0;
  let shown = -1;

  function attach() {
    const pack = getPixiFrames(Sprite, "venom_knife_proj");
    if (!pack) {
      preloadSheet("venom_knife_proj");
      return false;
    }
    sprite = new Sprite(pack.frames[0]);
    sprite.anchor.set(
      pack.asset.anchorX / pack.asset.frameW,
      pack.asset.anchorY / pack.asset.frameH,
    );
    sprite.scale?.set?.(0.52);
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
    const pack = pixiFrameCache.venom_knife_proj;
    if (!pack) return;
    const frame = Math.floor(elapsed * pack.asset.fps / 1000) % pack.asset.frameCount;
    if (frame !== shown) {
      shown = frame;
      sprite.texture = pack.frames[frame];
    }
  };
  view.animation = "candy_venom_knife_proj";
  return view;
}

export function createVenomKnifeHitEffect(Sprite, Container, x, y) {
  const pack = getPixiFrames(Sprite, "venom_knife_hit");
  if (!pack) {
    preloadSheet("venom_knife_hit");
    return null;
  }
  const view = new Container();
  view.position.set(x, y);
  const sprite = new Sprite(pack.frames[0]);
  sprite.anchor.set(
    pack.asset.anchorX / pack.asset.frameW,
    pack.asset.anchorY / pack.asset.frameH,
  );
  sprite.scale?.set?.(0.64);
  view.addChild(sprite);
  let elapsed = 0;
  let shown = 0;
  return {
    view,
    upright: true,
    anchor: { x, y },
    animation: "candy_venom_knife_hit",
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
