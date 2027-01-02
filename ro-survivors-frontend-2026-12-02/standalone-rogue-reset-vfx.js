// Pre-baked Candy Kingdom skill reset VFX for Rogue (2nd job) & Stalker (3rd job):
//   Rogue (6):   back_stab, raid, divest_weapon, intimidate, steal_coin, graffiti
//   Stalker (6): advanced_close_confine, advanced_reject_sword, advanced_full_strip,
//                advanced_preserve, advanced_chase_walk, advanced_strip_armor
//
// Zero-lag runtime architecture (mirrors standalone-crusader-reset-vfx.js & standalone-knight-reset-vfx.js):
// - Transparent pre-baked RGBA spritesheets + JSON frame manifests (preloaded once).
// - Object-pooled billboard shader meshes per sheet (zero per-frame GPU texture upload).
// - Nearest-neighbor scaling (THREE.NearestFilter = 1003), no mipmaps.
// - Zero dynamic canvas textures, zero live pixel drawing.

export const ROGUE_RESET_SHEETS = {
  back_stab: {
    png: "./assets/vfx/candy-back-stab.png",
    json: "./assets/vfx/candy-back-stab.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
  },
  raid: {
    png: "./assets/vfx/candy-raid.png",
    json: "./assets/vfx/candy-raid.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
    baseRadius: 130,
  },
  divest_weapon: {
    png: "./assets/vfx/candy-divest-weapon.png",
    json: "./assets/vfx/candy-divest-weapon.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
  },
  intimidate: {
    png: "./assets/vfx/candy-intimidate.png",
    json: "./assets/vfx/candy-intimidate.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
  },
  steal_coin: {
    png: "./assets/vfx/candy-steal-coin.png",
    json: "./assets/vfx/candy-steal-coin.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
  },
  graffiti: {
    png: "./assets/vfx/candy-graffiti.png",
    json: "./assets/vfx/candy-graffiti.json",
    fps: 30,
    loop: false,
    renderOrder: 61,
    baseRadius: 110,
  },
  advanced_close_confine: {
    png: "./assets/vfx/candy-st-close-confine.png",
    json: "./assets/vfx/candy-st-close-confine.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
    baseRadius: 145,
  },
  advanced_reject_sword: {
    png: "./assets/vfx/candy-st-reject-sword.png",
    json: "./assets/vfx/candy-st-reject-sword.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  advanced_full_strip: {
    png: "./assets/vfx/candy-st-full-strip.png",
    json: "./assets/vfx/candy-st-full-strip.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
    baseRadius: 132,
  },
  advanced_preserve: {
    png: "./assets/vfx/candy-st-preserve.png",
    json: "./assets/vfx/candy-st-preserve.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
  },
  advanced_chase_walk: {
    png: "./assets/vfx/candy-st-chase-walk.png",
    json: "./assets/vfx/candy-st-chase-walk.json",
    fps: 30,
    loop: false,
    renderOrder: 62,
  },
  advanced_strip_armor: {
    png: "./assets/vfx/candy-st-strip-armor.png",
    json: "./assets/vfx/candy-st-strip-armor.json",
    fps: 30,
    loop: false,
    renderOrder: 63,
    baseRadius: 115,
  },
};

export const ROGUE_RESET_SKILL_IDS = Object.freeze(Object.keys(ROGUE_RESET_SHEETS));

const SKILL_SET = new Set(ROGUE_RESET_SKILL_IDS);

export const ROGUE_ADVANCED_SKILL_IDS = Object.freeze([
  "advanced_close_confine",
  "advanced_reject_sword",
  "advanced_full_strip",
  "advanced_preserve",
  "advanced_chase_walk",
  "advanced_strip_armor",
]);

const ADVANCED_SET = new Set(ROGUE_ADVANCED_SKILL_IDS);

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
const runtimes = new WeakMap();

export function hasRogueResetVfx(id) {
  return SKILL_SET.has(id);
}

export function isRogueAdvancedSkill(id) {
  return ADVANCED_SET.has(id);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load Rogue VFX image: ${url}`));
    img.src = url;
  });
}

function preloadSheet(sheetId) {
  if (assets[sheetId]) return Promise.resolve(assets[sheetId]);
  if (loading[sheetId]) return loading[sheetId];
  const cfg = ROGUE_RESET_SHEETS[sheetId];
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
      console.warn(`[rogue-reset-vfx] failed to load ${sheetId}:`, err);
      delete loading[sheetId];
      return null;
    });
  return loading[sheetId];
}

export function preloadRogueResetVfx(id) {
  if (ROGUE_RESET_SHEETS[id]) return preloadSheet(id);
  return Promise.resolve(null);
}

export function preloadAllRogueResetVfx() {
  return Promise.all(ROGUE_RESET_SKILL_IDS.map(preloadSheet));
}

export function isRogueResetReady(id) {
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
// Rogue 2nd-Job Active Skills (6)
// =========================================================================

export function playBackStab(game, Sprite, Container, x, y) {
  const px = game?.player?.x ?? x;
  return playWorldSheet(game, Sprite, Container, "back_stab", x, y, {
    scale: 0.98,
    flipX: x < px,
    loop: false,
  });
}

export function playRaid(game, Sprite, Container, x, y, radius) {
  const base = ROGUE_RESET_SHEETS.raid.baseRadius;
  const r = Number.isFinite(radius) && radius > 0 ? radius : base;
  const scale = Math.max(0.85, Math.min(1.85, (r / base) * 1.12));
  return playWorldSheet(game, Sprite, Container, "raid", x, y, {
    scale,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playDivestWeapon(game, Sprite, Container, x, y, target) {
  const tx = target?.x ?? x;
  const ty = target?.y ?? y;
  return playWorldSheet(game, Sprite, Container, "divest_weapon", tx, ty, {
    scale: 0.95,
    loop: false,
    follow: target ?? null,
  });
}

export function playIntimidate(game, Sprite, Container, x, y) {
  const px = game?.player?.x ?? x;
  return playWorldSheet(game, Sprite, Container, "intimidate", x, y, {
    scale: 1.0,
    flipX: x < px,
    loop: false,
  });
}

export function playStealCoin(game, Sprite, Container, x, y, target) {
  const tx = target?.x ?? x;
  const ty = target?.y ?? y;
  return playWorldSheet(game, Sprite, Container, "steal_coin", tx, ty, {
    scale: 0.95,
    loop: false,
    follow: target ?? null,
  });
}

export function playGraffiti(game, Sprite, Container, x, y, radius) {
  const base = ROGUE_RESET_SHEETS.graffiti.baseRadius;
  const r = Number.isFinite(radius) && radius > 0 ? radius : base;
  const scale = Math.max(0.85, Math.min(1.85, (r / base) * 1.15));
  return playWorldSheet(game, Sprite, Container, "graffiti", x, y, {
    scale,
    loop: false,
  });
}

// =========================================================================
// Stalker 3rd-Job Advanced Skills (6)
// =========================================================================

export function playAdvancedCloseConfine(game, Sprite, Container, at, radius) {
  const base = ROGUE_RESET_SHEETS.advanced_close_confine.baseRadius;
  const r = Number.isFinite(radius) && radius > 0 ? radius : base;
  const scale = Math.max(0.88, Math.min(1.75, (r / base) * 1.12));
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_close_confine", x, y, {
    scale,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playAdvancedRejectSword(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_reject_sword", x, y, {
    scale: 1.0,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playAdvancedFullStrip(game, Sprite, Container, at, radius) {
  const base = ROGUE_RESET_SHEETS.advanced_full_strip.baseRadius;
  const r = Number.isFinite(radius) && radius > 0 ? radius : base;
  const scale = Math.max(0.88, Math.min(1.75, (r / base) * 1.12));
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_full_strip", x, y, {
    scale,
    loop: false,
  });
}

export function playAdvancedPreserve(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_preserve", x, y, {
    scale: 1.02,
    loop: false,
  });
}

export function playAdvancedChaseWalk(game, Sprite, Container, at) {
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_chase_walk", x, y, {
    scale: 1.0,
    loop: false,
    follow: game?.player ?? null,
  });
}

export function playAdvancedStripArmor(game, Sprite, Container, at, radius) {
  const base = ROGUE_RESET_SHEETS.advanced_strip_armor.baseRadius;
  const r = Number.isFinite(radius) && radius > 0 ? radius : base;
  const scale = Math.max(0.88, Math.min(1.75, (r / base) * 1.10));
  const x = at?.x ?? game?.player?.x ?? 0;
  const y = at?.y ?? game?.player?.y ?? 0;
  return playWorldSheet(game, Sprite, Container, "advanced_strip_armor", x, y, {
    scale,
    loop: false,
  });
}

export function playRogueAdvanced(game, Sprite, Container, id, at, radius) {
  switch (id) {
    case "advanced_close_confine": return playAdvancedCloseConfine(game, Sprite, Container, at, radius);
    case "advanced_reject_sword": return playAdvancedRejectSword(game, Sprite, Container, at);
    case "advanced_full_strip": return playAdvancedFullStrip(game, Sprite, Container, at, radius);
    case "advanced_preserve": return playAdvancedPreserve(game, Sprite, Container, at);
    case "advanced_chase_walk": return playAdvancedChaseWalk(game, Sprite, Container, at);
    case "advanced_strip_armor": return playAdvancedStripArmor(game, Sprite, Container, at, radius);
    default: return false;
  }
}
