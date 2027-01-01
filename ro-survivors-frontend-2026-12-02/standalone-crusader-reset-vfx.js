// Pre-baked Candy Kingdom skill reset VFX for Crusader (2nd job) & Paladin (3rd job):
//   Crusader (6): grand_cross, shield_boomerang, auto_guard, spear_quicken (v2),
//                 shield_charge (v2), holy_cross (v2)
//   Paladin (6):  advanced_martyr, advanced_defender, advanced_pressure,
//                 advanced_gospel, advanced_shield_chain, advanced_reflect_shield
//
// Zero-lag runtime architecture (mirrors standalone-knight-reset-vfx.js & standalone-swordsman-reset-vfx.js):
// - Transparent pre-baked RGBA spritesheets + JSON frame manifests (preloaded once).
// - Object-pooled billboard shader meshes per sheet (zero per-frame GPU texture upload).
// - Nearest-neighbor scaling (THREE.NearestFilter = 1003, Pixi scaleMode = "nearest"), no mipmaps.
// - Zero dynamic canvas textures, zero live pixel drawing.

export const CRUSADER_RESET_SHEETS = {
  grand_cross: {
    png: "./assets/vfx/candy-grand-cross.png",
    json: "./assets/vfx/candy-grand-cross.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
    baseRadius: 160,
  },
  shield_boomerang: {
    png: "./assets/vfx/candy-shield-boomerang.png",
    json: "./assets/vfx/candy-shield-boomerang.json",
    fps: 30,
    loop: true,
    renderOrder: 63,
  },
  auto_guard: {
    png: "./assets/vfx/candy-auto-guard.png",
    json: "./assets/vfx/candy-auto-guard.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  spear_quicken: {
    png: "./assets/vfx/candy-spear-quicken.png",
    json: "./assets/vfx/candy-spear-quicken.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  shield_charge: {
    png: "./assets/vfx/candy-shield-charge.png",
    json: "./assets/vfx/candy-shield-charge.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
  },
  holy_cross: {
    png: "./assets/vfx/candy-holy-cross.png",
    json: "./assets/vfx/candy-holy-cross.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  advanced_martyr: {
    png: "./assets/vfx/candy-pa-martyr.png",
    json: "./assets/vfx/candy-pa-martyr.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
  },
  advanced_defender: {
    png: "./assets/vfx/candy-pa-defender.png",
    json: "./assets/vfx/candy-pa-defender.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  advanced_pressure: {
    png: "./assets/vfx/candy-pa-pressure.png",
    json: "./assets/vfx/candy-pa-pressure.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
  },
  advanced_gospel: {
    png: "./assets/vfx/candy-pa-gospel.png",
    json: "./assets/vfx/candy-pa-gospel.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  advanced_shield_chain: {
    png: "./assets/vfx/candy-pa-shield-chain.png",
    json: "./assets/vfx/candy-pa-shield-chain.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
  },
  advanced_reflect_shield: {
    png: "./assets/vfx/candy-pa-reflect-shield.png",
    json: "./assets/vfx/candy-pa-reflect-shield.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
};

export const CRUSADER_RESET_SKILL_IDS = Object.freeze(Object.keys(CRUSADER_RESET_SHEETS));

const SKILL_SET = new Set(CRUSADER_RESET_SKILL_IDS);

export const CRUSADER_ADVANCED_SKILL_IDS = Object.freeze([
  "advanced_martyr",
  "advanced_defender",
  "advanced_pressure",
  "advanced_gospel",
  "advanced_shield_chain",
  "advanced_reflect_shield",
]);

const ADVANCED_SET = new Set(CRUSADER_ADVANCED_SKILL_IDS);

const VERT = `
  uniform vec3 camRight, camUp, center;
  uniform vec4 rect, uvRect;
  uniform vec2 turn;
  varying vec2 vUv;
  void main() {
    vec2 k = vec2(position.x + 0.5, 0.5 - position.y);
    vec2 l = rect.xy + k * rect.zw;
    vec2 p = vec2(l.x * turn.x - l.y * turn.y, l.x * turn.y + l.y * turn.x);
    vUv = vec2(uvRect.x + k.x * uvRect.z, 1.0 - (uvRect.y + k.y * uvRect.w));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(center + camRight * p.x - camUp * p.y, 1.0);
  }
`;

const FRAG = `
  uniform sampler2D map;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(map, vUv);
    if (t.a < 0.01) discard;
    gl_FragColor = t;
  }
`;

const assets = Object.create(null);
const loading = Object.create(null);
const sharedTextures = Object.create(null);
const pixiFrameCache = Object.create(null);
const runtimes = new WeakMap();
const lastHolyCrossTime = new WeakMap();

export function hasCrusaderResetVfx(id) {
  return SKILL_SET.has(id);
}

export function isCrusaderAdvancedSkill(id) {
  return ADVANCED_SET.has(id);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load Crusader VFX image: ${url}`));
    img.src = url;
  });
}

function preloadSheet(sheetId) {
  if (assets[sheetId]) return Promise.resolve(assets[sheetId]);
  if (loading[sheetId]) return loading[sheetId];
  const cfg = CRUSADER_RESET_SHEETS[sheetId];
  if (!cfg) return Promise.resolve(null);
  loading[sheetId] = Promise.all([
    fetch(cfg.json).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${cfg.json}`);
      return r.json();
    }),
    loadImage(cfg.png),
  ])
    .then(([meta, image]) => {
      const frames = Array.isArray(meta.frames) ? meta.frames : [];
      const frameW = Number(meta.frameWidth) || (frames[0]?.w ?? 128);
      const frameH = Number(meta.frameHeight) || (frames[0]?.h ?? 128);
      const anchor = Array.isArray(meta.anchor) ? meta.anchor : [frameW / 2, frameH / 2];
      const loaded = {
        id: sheetId,
        image,
        texW: image.naturalWidth || image.width,
        texH: image.naturalHeight || image.height,
        frameW,
        frameH,
        anchorX: Number(anchor[0]) || 0,
        anchorY: Number(anchor[1]) || 0,
        fps: Number(meta.fps) || cfg.fps || 30,
        loop: typeof cfg.loop === "boolean" ? cfg.loop : !!meta.loop,
        renderOrder: cfg.renderOrder ?? 62,
        frameCount: frames.length,
        frames: frames.map(f => ({
          x: Number(f.x) || 0,
          y: Number(f.y) || 0,
          w: Number(f.w) || frameW,
          h: Number(f.h) || frameH,
        })),
      };
      assets[sheetId] = loaded;
      return loaded;
    })
    .catch(err => {
      console.warn(`[crusader-reset-vfx] failed to load ${sheetId}:`, err);
      delete loading[sheetId];
      return null;
    });
  return loading[sheetId];
}

export function preloadCrusaderResetVfx(id) {
  if (CRUSADER_RESET_SHEETS[id]) return preloadSheet(id);
  return Promise.resolve(null);
}

export function preloadAllCrusaderResetVfx() {
  return Promise.all(CRUSADER_RESET_SKILL_IDS.map(preloadSheet));
}

export function isCrusaderResetReady(id) {
  return Boolean(assets[id]);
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
    // Nearest-neighbor scaling (THREE.NearestFilter = 1003), no mipmaps, raw sRGB — ONCE per texture.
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
      move(x, y, s, fx, fy, angle) {
        center.value.set(x, w3.heightAt(x, y), y);
        if (s !== undefined) scale = s;
        if (fx !== undefined) flipX = !!fx;
        if (fy !== undefined) flipY = !!fy;
        if (angle !== undefined) {
          turn.value.x = Math.cos(angle || 0);
          turn.value.y = Math.sin(angle || 0);
        }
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

function projectDirection(angle) {
  const a = Number.isFinite(angle) ? angle : 0;
  const cs = Math.cos(a);
  const sn = Math.sin(a) * 0.72;
  const screenAngle = Math.atan2(sn, cs);
  const projLen = Math.hypot(cs, sn);
  const flipY = Math.cos(screenAngle) < 0;
  return { screenAngle, projLen, flipY };
}

function angleFromPlayer(game, tx, ty) {
  const p = game?.player;
  if (!p || !Number.isFinite(tx) || !Number.isFinite(ty)) return 0;
  const dx = tx - p.x;
  const dy = ty - p.y;
  if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) {
    return Math.atan2(p.facingY || 0, p.facingX || 1);
  }
  return Math.atan2(dy, dx);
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
    follow = null,
  } = options;

  const rt = getRuntime(w3, sheetId, Texture);
  const item = rt.take();
  const ax = follow ? follow.x : x;
  const ay = follow ? follow.y : y;
  item.start(ax, ay, scale, flipX, flipY, angle);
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
  const maxMs = loop ? (durationMs > 0 ? durationMs : 10000) : 0;
  const anchor = { x: ax, y: ay };

  game.addFx({
    view,
    upright: true,
    animation: "candy_" + sheetId,
    anchor,
    update(ms) {
      elapsed += ms;
      if (follow) {
        anchor.x = follow.x;
        anchor.y = follow.y;
        item.move(follow.x, follow.y);
      }
      if (loop) {
        if (elapsed >= maxMs) {
          release();
          return true;
        }
        const frame = Math.floor(elapsed * fps / 1000) % totalFrames;
        if (frame !== shown) {
          shown = frame;
          item.show(frame);
        }
        return false;
      }
      const frame = Math.floor(elapsed * fps / 1000);
      if (frame >= totalFrames) {
        release();
        return true;
      }
      if (frame !== shown) {
        shown = frame;
        item.show(frame);
      }
      return false;
    },
  });
  return true;
}

// =========================================================================
// Crusader 2nd-Job Active Skills (6)
// =========================================================================

export function playGrandCross(game, Sprite, Container, x, y, radius) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : CRUSADER_RESET_SHEETS.grand_cross.baseRadius;
  const scale = Math.max(0.88, Math.min(1.85, (r / CRUSADER_RESET_SHEETS.grand_cross.baseRadius) * 1.15));
  return playWorldSheet(game, Sprite, Container, "grand_cross", x, y, {
    scale,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playAutoGuard(game, Sprite, Container, x, y) {
  return playWorldSheet(game, Sprite, Container, "auto_guard", x, y, {
    scale: 0.92,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playSpearQuicken(game, Sprite, Container, x, y) {
  return playWorldSheet(game, Sprite, Container, "spear_quicken", x, y, {
    scale: 0.92,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playShieldCharge(game, Sprite, Container, x, y, radius) {
  const p = game?.player;
  const ox = p ? p.x : x;
  const oy = p ? p.y : y;
  const worldAngle = angleFromPlayer(game, x, y);
  const { screenAngle, projLen, flipY } = projectDirection(worldAngle);
  const baseScale = Number.isFinite(radius) && radius > 0 ? Math.max(0.82, Math.min(1.45, radius / 90)) : 0.96;
  return playWorldSheet(game, Sprite, Container, "shield_charge", ox, oy, {
    scale: baseScale * Math.max(0.82, projLen),
    flipX: false,
    flipY,
    angle: screenAngle,
    loop: false,
    follow: p ?? null,
  });
}

export function playHolyCross(game, Sprite, Container, x, y, anchorActor) {
  // Holy Cross fires a 2-hit burst (0.12s apart); the pre-baked sheet already animates the full holy cross.
  const now = Number.isFinite(game?.time) ? game.time : performance.now() / 1000;
  const prev = lastHolyCrossTime.get(game) ?? -Infinity;
  if (now - prev >= 0 && now - prev < 0.18) return true;
  lastHolyCrossTime.set(game, now);

  return playWorldSheet(game, Sprite, Container, "holy_cross", x, y, {
    scale: 0.92,
    loop: false,
    follow: anchorActor ?? null,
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

export function createShieldBoomerangProjectileView(Sprite, Container, fallback) {
  const view = new Container();
  let sprite = null;
  let placeholder = null;
  let elapsed = 0;
  let shown = -1;

  function attach() {
    const pack = getPixiFrames(Sprite, "shield_boomerang");
    if (!pack) {
      preloadSheet("shield_boomerang");
      return false;
    }
    sprite = new Sprite(pack.frames[0]);
    sprite.anchor.set(
      pack.asset.anchorX / pack.asset.frameW,
      pack.asset.anchorY / pack.asset.frameH,
    );
    sprite.scale?.set?.(0.68);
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
    const pack = pixiFrameCache.shield_boomerang;
    if (!pack) return;
    const frame = Math.floor(elapsed * pack.asset.fps / 1000) % pack.asset.frameCount;
    if (frame !== shown) {
      shown = frame;
      sprite.texture = pack.frames[frame];
    }
  };
  view.animation = "candy_shield_boomerang";
  return view;
}

// =========================================================================
// Paladin 3rd-Job Advanced Skills (6)
// =========================================================================

export function playAdvancedMartyr(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_martyr", x, y, {
    scale: 1.05,
    loop: false,
  });
}

export function playAdvancedDefender(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_defender", x, y, {
    scale: 0.95,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playAdvancedPressure(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_pressure", x, y, {
    scale: 1.05,
    loop: false,
  });
}

export function playAdvancedGospel(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_gospel", x, y, {
    scale: 1.0,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playAdvancedShieldChain(game, Sprite, Container, at) {
  const tx = at?.x ?? game?.player?.x ?? 0;
  const ty = at?.y ?? game?.player?.y ?? 0;
  const p = game?.player;
  const ox = p ? p.x : tx;
  const oy = p ? p.y : ty;
  const worldAngle = angleFromPlayer(game, tx, ty);
  const { screenAngle, projLen, flipY } = projectDirection(worldAngle);
  return playWorldSheet(game, Sprite, Container, "advanced_shield_chain", ox, oy, {
    scale: 0.98 * Math.max(0.82, projLen),
    flipX: false,
    flipY,
    angle: screenAngle,
    loop: false,
  });
}

export function playAdvancedReflectShield(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_reflect_shield", x, y, {
    scale: 0.95,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playCrusaderAdvanced(game, Sprite, Container, id, at) {
  switch (id) {
    case "advanced_martyr": return playAdvancedMartyr(game, Sprite, Container, at);
    case "advanced_defender": return playAdvancedDefender(game, Sprite, Container, at);
    case "advanced_pressure": return playAdvancedPressure(game, Sprite, Container, at);
    case "advanced_gospel": return playAdvancedGospel(game, Sprite, Container, at);
    case "advanced_shield_chain": return playAdvancedShieldChain(game, Sprite, Container, at);
    case "advanced_reflect_shield": return playAdvancedReflectShield(game, Sprite, Container, at);
    default: return false;
  }
}
