// Candy Kingdom Swordsman 1st-job pre-baked spritesheet VFX (Batch D: 6 active skills, 7 sheets).
// Preloaded transparent PNG + JSON spritesheets, nearest-neighbor scaling, pooled world3d billboards & PixiJS sprite frames.
// Pure preloaded spritesheets and pooled billboards; zero per-frame GPU re-uploads.
import { fetchAsset } from "./standalone-asset-timeout.js";

const SHEET_DIR = "assets/vfx/";

export const SWORDSMAN_RESET_SKILLS = Object.freeze([
  "sword_dance",
  "endure",
  "shield_bash",
  "provoke",
  "demoralizing_shout",
  "hp_recovery",
]);

export const SWORDSMAN_RESET_SHEETS = Object.freeze({
  sword_dance: {
    json: "candy-sword-dance.json",
    png: "candy-sword-dance.png",
    renderOrder: 20,
    baseRadius: 185,
    loop: false,
  },
  endure: {
    json: "candy-endure.json",
    png: "candy-endure.png",
    renderOrder: 22,
    baseScale: 1.05,
    loop: false,
  },
  shield_bash_proj: {
    json: "candy-shield-bash-proj.json",
    png: "candy-shield-bash-proj.png",
    renderOrder: 21,
    baseScale: 0.92,
    loop: true,
  },
  shield_bash_hit: {
    json: "candy-shield-bash-hit.json",
    png: "candy-shield-bash-hit.png",
    renderOrder: 21,
    baseRadius: 68,
    loop: false,
  },
  provoke: {
    json: "candy-provoke.json",
    png: "candy-provoke.png",
    loop: false,
  },
  demoralizing_shout: {
    json: "candy-demoralizing-shout.json",
    png: "candy-demoralizing-shout.png",
    renderOrder: 20,
    baseRadius: 170,
    loop: false,
  },
  hp_recovery: {
    json: "candy-hp-recovery.json",
    png: "candy-hp-recovery.png",
    renderOrder: 21,
    baseScale: 1.0,
    loop: true,
  },
});

const VERT = `
  uniform vec3 camRight, camUp, center;
  uniform vec4 rect, uvRect;
  uniform vec2 turn;
  varying vec2 vUv;
  void main() {
    vec2 c = vec2(position.x + 0.5, 0.5 - position.y);
    vUv = uvRect.xy + c * uvRect.zw;
    vec2 p = rect.xy + c * rect.zw;
    vec2 q = vec2(p.x * turn.x - p.y * turn.y, p.x * turn.y + p.y * turn.x);
    vec3 wp = center + camRight * q.x - camUp * q.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
`;

const FRAG = `
  uniform sampler2D map;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(map, vUv);
    if (t.a <= 0.004) discard;
    gl_FragColor = t;
  }
`;

const assets = Object.create(null);
const loading = Object.create(null);
const sharedTextures = Object.create(null);
const pixiFrameCache = Object.create(null);
const runtimes = new WeakMap();

export function hasSwordsmanResetVfx(id) {
  return SWORDSMAN_RESET_SKILLS.includes(id);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image load failed: " + url));
    img.src = url;
  });
}

async function fetchJson(url) {
  const res = await fetchAsset(fetch, url, {}, 15000);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

function preloadSheet(sheetId) {
  if (assets[sheetId]) return Promise.resolve(assets[sheetId]);
  if (loading[sheetId]) return loading[sheetId];
  const cfg = SWORDSMAN_RESET_SHEETS[sheetId];
  if (!cfg) return Promise.resolve(null);
  const jsonUrl = SHEET_DIR + cfg.json;
  const pngUrl = SHEET_DIR + cfg.png;
  loading[sheetId] = Promise.all([fetchJson(jsonUrl), loadImage(pngUrl)])
    .then(([meta, image]) => {
      const frames = Array.isArray(meta.frames) ? meta.frames : [];
      const texW = image.naturalWidth || image.width || (meta.columns * meta.frameWidth);
      const texH = image.naturalHeight || image.height || (meta.rows * meta.frameHeight);
      const anchor = Array.isArray(meta.anchor) ? meta.anchor : [meta.frameWidth / 2, meta.frameHeight / 2];
      const loaded = {
        id: sheetId,
        image,
        texW,
        texH,
        fps: Number(meta.fps) || 30,
        frameCount: frames.length || Number(meta.frameCount) || 1,
        frameW: Number(meta.frameWidth) || (frames[0]?.w ?? 128),
        frameH: Number(meta.frameHeight) || (frames[0]?.h ?? 128),
        anchorX: Number(anchor[0]) || 0,
        anchorY: Number(anchor[1]) || 0,
        loop: Boolean(cfg.loop ?? meta.loop),
        renderOrder: cfg.renderOrder ?? 20,
        frames: frames.map(f => ({
          x: Number(f.x) || 0,
          y: Number(f.y) || 0,
          w: Number(f.w) || Number(meta.frameWidth) || 128,
          h: Number(f.h) || Number(meta.frameHeight) || 128,
        })),
      };
      assets[sheetId] = loaded;
      return loaded;
    })
    .catch(err => {
      console.warn(`[swordsman-reset-vfx] failed to load ${sheetId}:`, err);
      delete loading[sheetId];
      return null;
    });
  return loading[sheetId];
}

export function preloadSwordsmanResetVfx(id) {
  if (id === "shield_bash") {
    return Promise.all([preloadSheet("shield_bash_proj"), preloadSheet("shield_bash_hit")]);
  }
  if (SWORDSMAN_RESET_SHEETS[id]) return preloadSheet(id);
  return Promise.resolve(null);
}

export function preloadAllSwordsmanResetVfx() {
  return Promise.all(Object.keys(SWORDSMAN_RESET_SHEETS).map(preloadSheet));
}

export function isSwordsmanResetReady(id) {
  if (id === "shield_bash") return Boolean(assets.shield_bash_proj && assets.shield_bash_hit);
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
      if (follow && !follow.dead) {
        anchor.x = follow.x;
        anchor.y = follow.y;
        item.move(follow.x, follow.y);
      }
      if (loop) {
        if (elapsed >= maxMs || (follow && follow.dead)) {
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

export function playSwordDance(game, Sprite, Container, x, y, radius, durationMs) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : SWORDSMAN_RESET_SHEETS.sword_dance.baseRadius;
  const scale = (r / SWORDSMAN_RESET_SHEETS.sword_dance.baseRadius) * 1.15;
  return playWorldSheet(game, Sprite, Container, "sword_dance", x, y, {
    scale,
    loop: false,
    durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 1000,
    follow: game?.player || null,
  });
}

export function playEndure(game, Sprite, Container, x, y) {
  return playWorldSheet(game, Sprite, Container, "endure", x, y, {
    scale: SWORDSMAN_RESET_SHEETS.endure.baseScale,
    loop: false,
    follow: game?.player || null,
  });
}

export function playDemoralizingShout(game, Sprite, Container, x, y, radius) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : SWORDSMAN_RESET_SHEETS.demoralizing_shout.baseRadius;
  const scale = (r / SWORDSMAN_RESET_SHEETS.demoralizing_shout.baseRadius) * 1.45;
  return playWorldSheet(game, Sprite, Container, "demoralizing_shout", x, y, {
    scale,
    loop: false,
  });
}

export function playHpRecovery(game, Sprite, Container, x, y, durationMs) {
  const dur = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 10000;
  return playWorldSheet(game, Sprite, Container, "hp_recovery", x, y, {
    scale: SWORDSMAN_RESET_SHEETS.hp_recovery.baseScale,
    loop: true,
    durationMs: dur,
    follow: game?.player || null,
  });
}

export function playShieldBashHit(game, Sprite, Container, x, y, radius) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : SWORDSMAN_RESET_SHEETS.shield_bash_hit.baseRadius;
  const scale = (r / SWORDSMAN_RESET_SHEETS.shield_bash_hit.baseRadius) * 0.92;
  return playWorldSheet(game, Sprite, Container, "shield_bash_hit", x, y, {
    scale,
    loop: false,
  });
}

export function createShieldBashModel(game, Sprite, Container, size = 1, hooks = {}) {
  const w3 = game?.world3d;
  let rt = null;
  let item = null;
  let formK = 0;
  let launched = false;
  let elapsed = 0;
  let shown = -1;
  let last = null;
  let disposed = false;

  function ensureItem() {
    if (item || disposed || !w3?.scene || !w3.addGroundSprite || !Sprite) return false;
    const asset = assets.shield_bash_proj;
    if (!asset) {
      preloadSheet("shield_bash_proj");
      return false;
    }
    const probe = new Sprite();
    const Texture = probe.texture?.constructor;
    probe.destroy?.();
    if (!Texture?.from) return false;
    rt = getRuntime(w3, "shield_bash_proj", Texture);
    item = rt.take();
    return true;
  }

  return {
    animation: "candy_shield_bash_proj",
    form(k) {
      formK = k;
    },
    update(x, y, angle, dtSec, alpha) {
      if (disposed) return;
      last = { x, y, a: angle };
      if (!launched && formK >= 1) {
        launched = true;
        hooks.launch?.(x, y, angle);
      }
      if (!ensureItem()) return;
      const asset = assets.shield_bash_proj;
      elapsed += (Number.isFinite(dtSec) ? dtSec : 0.016) * 1000;
      const cs = Math.cos(angle || 0);
      const sn = Math.sin(angle || 0) * 0.72;
      const screenAngle = Math.atan2(sn, cs);
      const flipY = Math.cos(screenAngle) < 0;
      const windupScale = launched ? 1 : (0.5 + 0.5 * Math.min(1, formK));
      const base = SWORDSMAN_RESET_SHEETS.shield_bash_proj.baseScale * Math.max(0.5, size * 0.55) * windupScale;
      item.move(x, y, base, false, flipY, screenAngle);
      const frame = Math.floor(elapsed * asset.fps / 1000) % asset.frameCount;
      if (frame !== shown) {
        shown = frame;
        item.show(frame);
      } else {
        item.show(shown);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (last && launched) {
        hooks.end?.(last.x, last.y, last.a);
      }
      if (item && rt) {
        rt.give(item);
        item = null;
      }
    },
  };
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

export function createProvokeHitEffect(Sprite, Container, x, y) {
  const pack = getPixiFrames(Sprite, "provoke");
  if (!pack) {
    preloadSheet("provoke");
    return null;
  }
  const view = new Container();
  view.position.set(x, y);
  const sprite = new Sprite(pack.frames[0]);
  sprite.anchor.set(
    pack.asset.anchorX / pack.asset.frameW,
    pack.asset.anchorY / pack.asset.frameH,
  );
  sprite.scale?.set?.(0.88);
  view.addChild(sprite);
  let elapsed = 0;
  let shown = 0;
  return {
    view,
    upright: true,
    lift: 28,
    anchor: { x, y },
    animation: "candy_provoke",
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
