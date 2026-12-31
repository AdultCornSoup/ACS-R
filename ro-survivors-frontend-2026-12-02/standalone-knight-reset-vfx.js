// Pre-baked Candy Kingdom skill reset VFX for Knight (2nd job) & Lord Knight (3rd job):
//   Knight (6): bowling_bash, spear_boomerang, brandish_spear, charge_attack, pierce, auto_counter
//   Lord Knight (6): advanced_spiral, advanced_aura_blade (v2), advanced_concentration,
//                    advanced_parrying, advanced_berserk, advanced_tension_relax
//
// Zero-lag runtime architecture (mirrors standalone-swordsman-reset-vfx.js & standalone-thief-reset-vfx.js):
// - Transparent pre-baked RGBA spritesheets + JSON frame manifests (preloaded once).
// - Object-pooled billboard shader meshes per sheet (zero per-frame GPU texture upload).
// - Nearest-neighbor scaling (THREE.NearestFilter = 1003, Pixi scaleMode = "nearest"), no mipmaps.
// - Zero dynamic canvas textures, zero live pixel drawing.

export const KNIGHT_RESET_SHEETS = {
  bowling_bash: {
    png: "./assets/vfx/candy-bowling-bash.png",
    json: "./assets/vfx/candy-bowling-bash.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  spear_boomerang: {
    png: "./assets/vfx/candy-spear-boomerang.png",
    json: "./assets/vfx/candy-spear-boomerang.json",
    fps: 30,
    loop: true,
    renderOrder: 63,
  },
  brandish_spear: {
    png: "./assets/vfx/candy-brandish-spear.png",
    json: "./assets/vfx/candy-brandish-spear.json",
    fps: 30,
    loop: false,
    renderOrder: 61,
    baseRadius: 165,
  },
  charge_attack: {
    png: "./assets/vfx/candy-charge-attack.png",
    json: "./assets/vfx/candy-charge-attack.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
    baseDist: 220,
  },
  pierce: {
    png: "./assets/vfx/candy-pierce.png",
    json: "./assets/vfx/candy-pierce.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  auto_counter: {
    png: "./assets/vfx/candy-auto-counter.png",
    json: "./assets/vfx/candy-auto-counter.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
    baseRadius: 90,
  },
  advanced_spiral: {
    png: "./assets/vfx/candy-lk-spiral.png",
    json: "./assets/vfx/candy-lk-spiral.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
  },
  advanced_aura_blade: {
    png: "./assets/vfx/candy-lk-aura-blade.png",
    json: "./assets/vfx/candy-lk-aura-blade.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  advanced_concentration: {
    png: "./assets/vfx/candy-lk-concentration.png",
    json: "./assets/vfx/candy-lk-concentration.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  advanced_parrying: {
    png: "./assets/vfx/candy-lk-parrying.png",
    json: "./assets/vfx/candy-lk-parrying.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  advanced_berserk: {
    png: "./assets/vfx/candy-lk-berserk.png",
    json: "./assets/vfx/candy-lk-berserk.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
  },
  advanced_tension_relax: {
    png: "./assets/vfx/candy-lk-tension-relax.png",
    json: "./assets/vfx/candy-lk-tension-relax.json",
    fps: 30,
    loop: false,
    renderOrder: 61,
  },
};

export const KNIGHT_RESET_SKILL_IDS = Object.freeze(Object.keys(KNIGHT_RESET_SHEETS));

const SKILL_SET = new Set(KNIGHT_RESET_SKILL_IDS);

export const KNIGHT_ADVANCED_SKILL_IDS = Object.freeze([
  "advanced_spiral",
  "advanced_aura_blade",
  "advanced_concentration",
  "advanced_parrying",
  "advanced_berserk",
  "advanced_tension_relax",
]);

const ADVANCED_SET = new Set(KNIGHT_ADVANCED_SKILL_IDS);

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
const lastPierceTime = new WeakMap();

export function hasKnightResetVfx(id) {
  return SKILL_SET.has(id);
}

export function isKnightAdvancedSkill(id) {
  return ADVANCED_SET.has(id);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load Knight VFX image: ${url}`));
    img.src = url;
  });
}

function preloadSheet(sheetId) {
  if (assets[sheetId]) return Promise.resolve(assets[sheetId]);
  if (loading[sheetId]) return loading[sheetId];
  const cfg = KNIGHT_RESET_SHEETS[sheetId];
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
        loop: typeof meta.loop === "boolean" ? meta.loop : !!cfg.loop,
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
      console.warn(`[knight-reset-vfx] failed to load ${sheetId}:`, err);
      delete loading[sheetId];
      return null;
    });
  return loading[sheetId];
}

export function preloadKnightResetVfx(id) {
  if (KNIGHT_RESET_SHEETS[id]) return preloadSheet(id);
  return Promise.resolve(null);
}

export function preloadAllKnightResetVfx() {
  return Promise.all(KNIGHT_RESET_SKILL_IDS.map(preloadSheet));
}

export function isKnightResetReady(id) {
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
// Knight 2nd-Job Active Skills (6)
// =========================================================================

export function playBowlingBash(game, Sprite, Container, x, y, radius) {
  const worldAngle = angleFromPlayer(game, x, y);
  const { screenAngle, projLen, flipY } = projectDirection(worldAngle);
  const baseScale = Number.isFinite(radius) && radius > 0 ? Math.max(0.75, Math.min(1.4, radius / 180)) : 0.88;
  return playWorldSheet(game, Sprite, Container, "bowling_bash", x, y, {
    scale: baseScale * Math.max(0.82, projLen),
    flipX: false,
    flipY,
    angle: screenAngle,
    loop: false,
  });
}

export function playBrandishSpear(game, Sprite, Container, x, y, radius) {
  const p = game?.player;
  const ox = p ? p.x : x;
  const oy = p ? p.y : y;
  const worldAngle = angleFromPlayer(game, x, y);
  const { screenAngle, projLen, flipY } = projectDirection(worldAngle);
  const r = Number.isFinite(radius) && radius > 0 ? radius : KNIGHT_RESET_SHEETS.brandish_spear.baseRadius;
  const scale = Math.max(0.78, Math.min(1.7, (r / KNIGHT_RESET_SHEETS.brandish_spear.baseRadius) * Math.max(0.8, projLen)));
  return playWorldSheet(game, Sprite, Container, "brandish_spear", ox, oy, {
    scale,
    flipX: false,
    flipY,
    angle: screenAngle,
    loop: false,
  });
}

export function playChargeAttack(game, Sprite, Container, x, y, dist, angle) {
  const worldAngle = Number.isFinite(angle) ? angle : angleFromPlayer(game, x, y);
  const { screenAngle, projLen, flipY } = projectDirection(worldAngle);
  const d = Number.isFinite(dist) && dist > 0 ? dist : KNIGHT_RESET_SHEETS.charge_attack.baseDist;
  const scale = Math.max(0.85, Math.min(1.85, (d / KNIGHT_RESET_SHEETS.charge_attack.baseDist) * Math.max(0.78, projLen)));
  return playWorldSheet(game, Sprite, Container, "charge_attack", x, y, {
    scale,
    flipX: false,
    flipY,
    angle: screenAngle,
    loop: false,
  });
}

export function playPierce(game, Sprite, Container, x, y) {
  // Pierce fires a 3-hit burst (0.09s apart); the pre-baked sheet already animates all 3 thrusts.
  const now = Number.isFinite(game?.time) ? game.time : performance.now() / 1000;
  const prev = lastPierceTime.get(game) ?? -Infinity;
  if (now - prev >= 0 && now - prev < 0.22) return true;
  lastPierceTime.set(game, now);

  const p = game?.player;
  const ox = p ? p.x : x;
  const oy = p ? p.y : y;
  const worldAngle = angleFromPlayer(game, x, y);
  const { screenAngle, projLen, flipY } = projectDirection(worldAngle);
  return playWorldSheet(game, Sprite, Container, "pierce", ox, oy, {
    scale: 0.92 * Math.max(0.8, projLen),
    flipX: false,
    flipY,
    angle: screenAngle,
    loop: false,
  });
}

export function playAutoCounter(game, Sprite, Container, x, y, radius) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : KNIGHT_RESET_SHEETS.auto_counter.baseRadius;
  const scale = Math.max(0.85, Math.min(1.6, r / KNIGHT_RESET_SHEETS.auto_counter.baseRadius));
  return playWorldSheet(game, Sprite, Container, "auto_counter", x, y, {
    scale,
    loop: false,
    follow: game?.player ?? null,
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

export function createSpearBoomerangProjectileView(Sprite, Container, fallback) {
  const view = new Container();
  let sprite = null;
  let placeholder = null;
  let elapsed = 0;
  let shown = -1;

  function attach() {
    const pack = getPixiFrames(Sprite, "spear_boomerang");
    if (!pack) {
      preloadSheet("spear_boomerang");
      return false;
    }
    sprite = new Sprite(pack.frames[0]);
    sprite.anchor.set(
      pack.asset.anchorX / pack.asset.frameW,
      pack.asset.anchorY / pack.asset.frameH,
    );
    sprite.scale?.set?.(0.72);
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
    const pack = pixiFrameCache.spear_boomerang;
    if (!pack) return;
    const frame = Math.floor(elapsed * pack.asset.fps / 1000) % pack.asset.frameCount;
    if (frame !== shown) {
      shown = frame;
      sprite.texture = pack.frames[frame];
    }
  };
  view.animation = "candy_spear_boomerang";
  return view;
}

// =========================================================================
// Lord Knight 3rd-Job Advanced Skills (6)
// =========================================================================

export function playAdvancedSpiral(game, Sprite, Container, at) {
  const tx = at?.x ?? game?.player?.x ?? 0;
  const ty = at?.y ?? game?.player?.y ?? 0;
  const p = game?.player;
  const ox = p ? p.x : tx;
  const oy = p ? p.y : ty;
  const worldAngle = angleFromPlayer(game, tx, ty);
  const { screenAngle, projLen, flipY } = projectDirection(worldAngle);
  return playWorldSheet(game, Sprite, Container, "advanced_spiral", ox, oy, {
    scale: 1.0 * Math.max(0.82, projLen),
    flipX: false,
    flipY,
    angle: screenAngle,
    loop: false,
  });
}

export function playAdvancedAuraBlade(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_aura_blade", x, y, {
    scale: 0.95,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playAdvancedConcentration(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_concentration", x, y, {
    scale: 0.92,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playAdvancedParrying(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_parrying", x, y, {
    scale: 0.92,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playAdvancedBerserk(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_berserk", x, y, {
    scale: 1.0,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playAdvancedTensionRelax(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_tension_relax", x, y, {
    scale: 0.95,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playKnightAdvanced(game, Sprite, Container, id, at) {
  switch (id) {
    case "advanced_spiral": return playAdvancedSpiral(game, Sprite, Container, at);
    case "advanced_aura_blade": return playAdvancedAuraBlade(game, Sprite, Container, at);
    case "advanced_concentration": return playAdvancedConcentration(game, Sprite, Container, at);
    case "advanced_parrying": return playAdvancedParrying(game, Sprite, Container, at);
    case "advanced_berserk": return playAdvancedBerserk(game, Sprite, Container, at);
    case "advanced_tension_relax": return playAdvancedTensionRelax(game, Sprite, Container, at);
    default: return false;
  }
}
