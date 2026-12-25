// 神秘挑戰 — 一百層月餅塔（單人版、按需載入）
// 由力力 NPC 動態 import() 載入，完全不佔主遊戲開場包額度。

import {
  CHAPTER_NAME,
  HERO_INFO,
  VIEW_H,
  WORLD_W,
  buildLevel,
  continueFromDown,
  createGame,
  emptyPad,
  platX,
  stepGame,
  teleportFloor,
  themeOf,
} from "./standalone-mystery-challenge-sim.js";
import {
  LEADERBOARD_LIMIT,
  MAX_NAME_LENGTH,
  escapeHtml,
  loadLeaderboard,
  loadMeta,
  saveMeta,
  submitScore,
} from "./standalone-mystery-challenge-board.js";
import {
  LILI_BLESSING_SCORE,
  liliBlessingCount,
  settleMysteryBlessing,
} from "./standalone-lili-blessing.js";

const ASSET_BASE = new URL("./minigames/mystery-challenge/", import.meta.url);
const CSS_URL = new URL("./standalone-mystery-challenge.css", import.meta.url).href;

const PAL = {
  frost: { bg: "#2a1a32", deep: "#140c1c", wall: "#3d2848", plat: "#f3c1d4", top: "#fff0f6", trim: "#c45b86", glow: "#ff8fb3" },
  bunny: { bg: "#3a2038", deep: "#1c1020", wall: "#4d2c4c", plat: "#ffb3cc", top: "#ffe4ef", trim: "#e4547a", glow: "#ff8fb3" },
  husky: { bg: "#1a2744", deep: "#0e1628", wall: "#243656", plat: "#b7c9ee", top: "#eef3ff", trim: "#3d6ec4", glow: "#4c86e8" },
  yolk: { bg: "#3a2a18", deep: "#1c140c", wall: "#4e381c", plat: "#f0c36a", top: "#ffe7b0", trim: "#c47a20", glow: "#f0c14a" },
  sesame: { bg: "#16141c", deep: "#0c0b10", wall: "#26232e", plat: "#8a8060", top: "#e6d7b0", trim: "#3a3428", glow: "#d9c48a" },
  lotus: { bg: "#163028", deep: "#0c1a16", wall: "#21483c", plat: "#8fd0b0", top: "#e7fff4", trim: "#2f8f68", glow: "#7dcea0" },
  nut: { bg: "#2c1c16", deep: "#160e0c", wall: "#3d261c", plat: "#d08a5c", top: "#f6d2b4", trim: "#7a3e22", glow: "#e09058" },
  moon: { bg: "#1a1830", deep: "#0e0e1c", wall: "#2c2a4c", plat: "#efe0b0", top: "#fff8e4", trim: "#c6a24a", glow: "#f0c14a" },
};

let bankPromise = null;
let activeController = null;

function assetUrl(rel) {
  return new URL(rel, ASSET_BASE).href;
}

function ensureStylesheet() {
  if (document.querySelector('link[data-mc-style="1"]')) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = CSS_URL;
  link.dataset.mcStyle = "1";
  document.head.appendChild(link);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite: ${src}`));
    img.src = src;
  });
}

function rowUrls(name, face) {
  return [0, 1, 2, 3, 4, 5].map(i => assetUrl(`sprites/${name}/${face}-${i}.webp`));
}

function loadBank() {
  if (!bankPromise) {
    bankPromise = Promise.all([
      Promise.all(rowUrls("erdi", "front").map(loadImage)),
      Promise.all(rowUrls("erdi", "sideB").map(loadImage)),
      Promise.all(rowUrls("erdi", "sideA").map(loadImage)),
      Promise.all(rowUrls("lili", "front").map(loadImage)),
      Promise.all(rowUrls("lili", "sideA").map(loadImage)),
      Promise.all(rowUrls("lili", "sideB").map(loadImage)),
      Promise.all([1, 2, 3, 4].map(i => loadImage(assetUrl(`sprites/mooncake/walk-${i}.webp`)))),
    ]).then(([ef, el, er, lf, ll, lr, moon]) => ({
      erdi: { front: ef, left: el, right: er },
      lili: { front: lf, left: ll, right: lr },
      moon,
    })).catch(err => {
      bankPromise = null;
      throw err;
    });
  }
  return bankPromise;
}

// --- Audio Bus ---

// 16 拍、120 BPM，剛好 8 秒。檔案前後各多留 0.25 秒同樣的循環內容，
// 吸收 MP3 解碼頭尾的誤差（scripts/build-stair-bgm.py）。
const BGM = { file: "audio/bgm-loop.mp3", start: 0.25, length: 8 };

function createAudio() {
  let ctx = null;
  let muted = false;
  let wantMusic = false;
  let buffer = null;
  let loading = false;
  let source = null;
  let musicGain = null;
  let closed = false;

  function ac() {
    if (muted || closed) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, gain, at, slide = 0) {
    const context = ac();
    if (!context) return;
    const o = context.createOscillator();
    const g = context.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), at + dur);
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(context.destination);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  function stopLoop() {
    if (!source) return;
    try { source.stop(); } catch { /* already stopped */ }
    try { source.disconnect(); } catch { /* ignore */ }
    source = null;
  }

  function startLoop() {
    const context = ac();
    if (!context || context.state !== "running" || !wantMusic || source || closed) return;
    if (!buffer) {
      if (loading) return;
      loading = true;
      void fetch(assetUrl(BGM.file))
        .then(res => {
          if (!res.ok) throw new Error("bgm fetch failed");
          return res.arrayBuffer();
        })
        .then(raw => context.decodeAudioData(raw))
        .then(decoded => {
          buffer = decoded;
          loading = false;
          if (!closed) startLoop();
        })
        .catch(() => {
          loading = false;
        });
      return;
    }
    const g = musicGain ?? context.createGain();
    g.gain.value = 0.42;
    if (!musicGain) {
      g.connect(context.destination);
      musicGain = g;
    }
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.loop = true;
    node.loopStart = BGM.start;
    node.loopEnd = BGM.start + BGM.length;
    node.connect(g);
    node.start(0, BGM.start);
    source = node;
  }

  return {
    unlock() {
      ac();
      startLoop();
    },
    setMuted(v) {
      muted = Boolean(v);
      if (muted) {
        stopLoop();
        if (ctx && ctx.state === "running") void ctx.suspend().catch(() => {});
      } else {
        ac();
        startLoop();
      }
    },
    play(kind) {
      const context = ac();
      if (!context) return;
      const t = context.currentTime;
      if (kind === "jump") tone(420, 0.12, "square", 0.05, t, 280);
      if (kind === "stomp") {
        tone(180, 0.14, "square", 0.06, t, -80);
        tone(520, 0.08, "triangle", 0.04, t);
      }
      if (kind === "hurt") tone(320, 0.22, "sawtooth", 0.05, t, -220);
      if (kind === "pick") {
        tone(660, 0.08, "square", 0.04, t);
        tone(880, 0.1, "square", 0.04, t + 0.07);
      }
      if (kind === "break") tone(140, 0.18, "square", 0.05, t, -60);
      if (kind === "open") {
        tone(523, 0.12, "triangle", 0.05, t);
        tone(659, 0.12, "triangle", 0.05, t + 0.1);
        tone(784, 0.18, "triangle", 0.05, t + 0.2);
      }
      if (kind === "win") {
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, "triangle", 0.05, t + i * 0.12));
      }
    },
    tickMusic(playing) {
      wantMusic = Boolean(playing);
      if (!wantMusic || muted || closed) {
        stopLoop();
        return;
      }
      startLoop();
    },
    dispose() {
      closed = true;
      wantMusic = false;
      stopLoop();
      if (musicGain) {
        try { musicGain.disconnect(); } catch { /* ignore */ }
        musicGain = null;
      }
      if (ctx) {
        const c = ctx;
        ctx = null;
        void c.close().catch(() => {});
      }
    },
  };
}

// --- Canvas Renderer (faithful port of render.ts) ---

function mixTheme(floor) {
  return PAL[themeOf(Math.max(1, Math.min(100, floor)))];
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function heart(ctx, x, y, s, fill) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 2.2);
  ctx.bezierCurveTo(-3.2, -0.4, -3.4, -3.2, -1.2, -3.4);
  ctx.bezierCurveTo(0, -3.5, 0.6, -2.2, 0, -1.2);
  ctx.bezierCurveTo(-0.2, -2.2, 0.4, -3.5, 1.6, -3.4);
  ctx.bezierCurveTo(3.6, -3.2, 3.4, -0.2, 0, 2.2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function drawSprite(ctx, img, footX, footY, dh, sx = 1, sy = 1) {
  if (!img || !img.height) return;
  const dw = img.width * (dh / img.height);
  ctx.save();
  ctx.translate(Math.round(footX), Math.round(footY));
  ctx.scale(sx, sy);
  ctx.drawImage(img, Math.round(-dw / 2), Math.round(-dh), Math.round(dw), Math.round(dh));
  ctx.restore();
}

function actorFrame(bank, p) {
  const set = bank[p.id];
  const moving = Math.abs(p.vx) > 18 || !p.grounded;
  const row = moving ? (p.facing < 0 ? set.left : set.right) : set.front;
  const i = Math.floor(p.anim) % row.length;
  return row[i] ?? row[0];
}

function drawSky(ctx, g, pal) {
  const grd = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grd.addColorStop(0, pal.bg);
  grd.addColorStop(1, pal.deep);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, WORLD_W, VIEW_H);

  const moonY = 90 + ((g.camY * 0.15) % 40);
  ctx.fillStyle = pal.glow;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(380, moonY, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = pal.deep;
  ctx.beginPath();
  ctx.arc(394, moonY - 6, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = pal.wall;
  for (let i = 0; i < 8; i++) {
    const y = ((i * 140 - g.camY * 0.35) % (VIEW_H + 80)) - 40;
    roundRect(ctx, 10, y, 22, 48, 4);
    ctx.fill();
    roundRect(ctx, WORLD_W - 32, y + 50, 22, 48, 4);
    ctx.fill();
  }

  ctx.fillStyle = "rgba(255,244,228,0.35)";
  for (let i = 0; i < 18; i++) {
    const x = (i * 73 + 20) % WORLD_W;
    const y = (i * 97 + g.camY * 0.05) % VIEW_H;
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawPlatforms(ctx, g, pal) {
  for (const plat of g.level.platforms) {
    if (g.gone.has(plat.id)) continue;
    if (plat.y < g.camY - 40 || plat.y > g.camY + VIEW_H + 40) continue;
    const local = PAL[plat.theme];
    const crack = g.crumble.get(plat.id) ?? 0;
    const jx = crack > 0.25 ? Math.sin(g.time * 46) * Math.min(4, crack * 6) : 0;
    const x = Math.round(platX(plat, g.time) + jx);
    const y = plat.y;
    ctx.fillStyle = local.trim;
    roundRect(ctx, x, y, plat.w, plat.h + 8, 8);
    ctx.fill();
    ctx.fillStyle = local.plat;
    roundRect(ctx, x, y, plat.w, plat.h, 8);
    ctx.fill();
    ctx.fillStyle = local.top;
    ctx.fillRect(x + 8, y + 4, plat.w - 16, 6);
    ctx.fillStyle = local.trim;
    for (let d = 18; d < plat.w - 10; d += 28) {
      ctx.fillRect(x + d, y + plat.h - 2, 8, 7);
    }
    if (plat.kind === "bounce") {
      ctx.fillStyle = "#fff4e4";
      ctx.fillRect(x + plat.w / 2 - 16, y - 6, 32, 6);
      ctx.fillStyle = pal.glow;
      ctx.fillRect(x + plat.w / 2 - 10, y - 10, 6, 8);
      ctx.fillRect(x + plat.w / 2 + 4, y - 10, 6, 8);
    }
    if (plat.kind === "slide") {
      ctx.fillStyle = local.trim;
      ctx.fillRect(x + 10, y + 12, plat.w - 20, 3);
    }
    if (plat.kind === "checkpoint" || plat.kind === "start") {
      ctx.fillStyle = PAL.moon.glow;
      ctx.fillRect(x + 8, y - 16, 6, 16);
      ctx.beginPath();
      ctx.arc(x + 11, y - 18, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (crack > 0.2) {
      ctx.strokeStyle = local.deep ?? PAL.sesame.deep;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + plat.w * 0.35, y + 4);
      ctx.lineTo(x + plat.w * 0.48, y + plat.h - 4);
      ctx.moveTo(x + plat.w * 0.62, y + 6);
      ctx.lineTo(x + plat.w * 0.55, y + plat.h - 2);
      ctx.stroke();
    }
    if (plat.floor % 5 === 0 || plat.floor === 1) {
      ctx.fillStyle = "rgba(26,18,34,0.72)";
      ctx.font = "700 13px 'Noto Sans TC', 'WenQuanYi Zen Hei', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(String(plat.floor), x + 12, y + 18);
    }
  }
}

function drawSpikes(ctx, g) {
  ctx.fillStyle = "#5a4030";
  for (const s of g.level.spikes) {
    if (s.y < g.camY - 20 || s.y > g.camY + VIEW_H + 20) continue;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(s.x + i * 11, s.y + s.h);
      ctx.lineTo(s.x + i * 11 + 5, s.y);
      ctx.lineTo(s.x + i * 11 + 10, s.y + s.h);
      ctx.fill();
    }
  }
}

function drawPickups(ctx, g) {
  for (const item of g.level.pickups) {
    if (g.picked.has(item.id)) continue;
    if (item.y < g.camY - 30 || item.y > g.camY + VIEW_H + 30) continue;
    const bob = Math.sin(g.time * 3 + item.id) * 4;
    const x = item.x;
    const y = item.y + bob;
    if (item.kind === "star") {
      ctx.fillStyle = "#f0c14a";
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + 4, y - 1);
      ctx.lineTo(x + 10, y);
      ctx.lineTo(x + 4, y + 2);
      ctx.lineTo(x, y + 9);
      ctx.lineTo(x - 4, y + 2);
      ctx.lineTo(x - 10, y);
      ctx.lineTo(x - 4, y - 1);
      ctx.closePath();
      ctx.fill();
    } else if (item.kind === "heart") {
      heart(ctx, x, y, 3.1, "#ff8fb3");
    } else if (item.kind === "carrot") {
      ctx.fillStyle = "#3aaa78";
      ctx.fillRect(x - 1, y - 14, 3, 6);
      ctx.fillStyle = "#f08a3c";
      ctx.beginPath();
      ctx.moveTo(x, y + 8);
      ctx.lineTo(x + 7, y - 8);
      ctx.lineTo(x - 7, y - 8);
      ctx.fill();
    } else {
      ctx.fillStyle = "#f4f1ea";
      ctx.beginPath();
      ctx.arc(x - 7, y, 5, 0, Math.PI * 2);
      ctx.arc(x + 7, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - 7, y - 3, 14, 6);
    }
  }
}

function drawDoor(ctx, g) {
  const d = g.level.door;
  if (d.y < g.camY - 120 || d.y > g.camY + VIEW_H + 20) return;
  const open = g.enemies.some(e => e.kind === "boss" && e.state === "dead");
  ctx.fillStyle = "#2a2418";
  roundRect(ctx, d.x, d.y, d.w, d.h, 8);
  ctx.fill();
  ctx.fillStyle = open ? "#fff4e4" : "#4a3b28";
  roundRect(ctx, d.x + 6, d.y + 8, d.w - 12, d.h - 8, 6);
  ctx.fill();
  if (open) {
    ctx.fillStyle = "#f0c14a";
    ctx.globalAlpha = 0.35 + Math.sin(g.time * 4) * 0.15;
    ctx.fillRect(d.x + 10, d.y + 16, d.w - 20, d.h - 28);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = "#f0c14a";
    ctx.beginPath();
    ctx.arc(d.x + d.w / 2, d.y + 48, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a1222";
    ctx.beginPath();
    ctx.arc(d.x + d.w / 2 - 4, d.y + 46, 2, 0, Math.PI * 2);
    ctx.arc(d.x + d.w / 2 + 4, d.y + 46, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#fff4e4";
  ctx.font = "700 12px 'Noto Sans TC', 'WenQuanYi Zen Hei', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(open ? "出口" : "封印", d.x + d.w / 2, d.y - 8);
}

function drawEnemies(ctx, g, bank) {
  ctx.imageSmoothingEnabled = false;
  for (const e of g.enemies) {
    if (e.state === "dead") continue;
    if (e.y < g.camY - 80 || e.y > g.camY + VIEW_H + 40) continue;
    if (e.state === "warn") {
      const plat = g.level.platforms.find(p => p.id === e.platformId);
      if (plat) {
        ctx.fillStyle = "rgba(240,193,74,0.45)";
        ctx.beginPath();
        ctx.ellipse(e.x, plat.y - 2, 18, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const frame = bank.moon[Math.floor(g.time * 8 + e.id) % bank.moon.length] ?? bank.moon[0];
    const hop = e.kind === "boss" || e.kind === "hopper"
      ? Math.abs(Math.sin(g.time * (e.kind === "boss" ? 6 : 8) + e.id)) * (e.kind === "boss" ? 10 : 6)
      : 0;
    const dh = e.kind === "boss" ? 132 : 62;
    const sy = e.state === "stun" ? 0.72 : 1;
    const sx = (e.dir < 0 ? -1 : 1) * (e.state === "stun" ? 1.18 : 1);
    if (e.state === "stun") ctx.globalAlpha = 0.75;
    ctx.imageSmoothingEnabled = false;
    drawSprite(ctx, frame, e.x, e.y - hop, dh, sx, sy);
    ctx.globalAlpha = 1;
    if (e.kind === "boss" && e.hp > 0) {
      ctx.fillStyle = "#1a1222";
      ctx.fillRect(e.x - 24, e.y - e.h - 16, 48, 6);
      ctx.fillStyle = "#f0c14a";
      ctx.fillRect(e.x - 23, e.y - e.h - 15, 46 * (e.hp / 3), 4);
    }
  }
  ctx.imageSmoothingEnabled = true;
}

function drawPlayer(ctx, g, bank, p) {
  if (p.invuln > 0 && Math.floor(p.invuln * 14) % 2 === 0 && p.ghost <= 0) return;
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = p.ghost > 0 ? 0.4 : 1;
  const img = actorFrame(bank, p);
  const sy = p.squash > 0 ? 0.82 : 1;
  const sx = p.squash > 0 ? 1.12 : 1;
  const shadowW = p.id === "lili" ? 28 : 24;
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 2, shadowW, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  drawSprite(ctx, img, p.x, p.y + (p.grounded ? 2 : 0), p.id === "lili" ? 92 : 88, sx, sy);
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, g) {
  for (const part of g.particles) {
    ctx.globalAlpha = Math.max(0, part.life / part.max);
    ctx.fillStyle = part.color;
    ctx.fillRect(part.x, part.y, part.s, part.s);
  }
  ctx.globalAlpha = 1;
  ctx.font = "700 16px 'Noto Sans TC', 'WenQuanYi Zen Hei', sans-serif";
  ctx.textAlign = "center";
  for (const f of g.floaters) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillStyle = "#fff4e4";
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, g, pal) {
  const lead = g.players[0];
  ctx.fillStyle = "rgba(26,18,34,0.62)";
  roundRect(ctx, 12, 12, 228, 68, 14);
  ctx.fill();
  ctx.fillStyle = "#fff4e4";
  ctx.textAlign = "left";
  ctx.font = "900 22px 'Noto Sans TC', 'WenQuanYi Zen Hei', sans-serif";
  ctx.fillText(`${lead.floor}/100`, 24, 36);
  ctx.font = "700 13px 'Noto Sans TC', 'WenQuanYi Zen Hei', sans-serif";
  ctx.fillStyle = pal.glow;
  ctx.fillText(CHAPTER_NAME[themeOf(lead.floor)], 24, 54);

  const y = 74;
  ctx.fillStyle = lead.id === "erdi" ? "#ff8fb3" : "#4c86e8";
  ctx.font = "700 12px 'Noto Sans TC', 'WenQuanYi Zen Hei', sans-serif";
  ctx.fillText(lead.id === "erdi" ? "二弟" : "力力", 24, y);
  for (let h = 0; h < 5; h++) {
    heart(ctx, 72 + h * 16, y - 4, 2.15, h < lead.hearts ? "#ff8fb3" : "rgba(255,244,228,0.25)");
  }

  ctx.fillStyle = "#f0c14a";
  ctx.font = "900 16px 'Noto Sans TC', 'WenQuanYi Zen Hei', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(String(g.score), 226, 36);

  ctx.fillStyle = "rgba(255,244,228,0.2)";
  ctx.fillRect(16, 88, WORLD_W - 150, 4);
  ctx.fillStyle = "#f0c14a";
  ctx.fillRect(16, 88, (WORLD_W - 150) * (lead.floor / 100), 4);
}

function drawBanner(ctx, g) {
  ctx.globalAlpha = Math.min(1, g.bannerT);
  ctx.fillStyle = "rgba(26,18,34,0.72)";
  roundRect(ctx, 90, 150, 300, 54, 16);
  ctx.fill();
  ctx.fillStyle = "#fff4e4";
  ctx.textAlign = "center";
  ctx.font = "900 26px 'Noto Sans TC', 'WenQuanYi Zen Hei', sans-serif";
  ctx.fillText(g.banner, WORLD_W / 2, 186);
  ctx.globalAlpha = 1;
}

function drawTip(ctx, text) {
  ctx.fillStyle = "rgba(26,18,34,0.78)";
  roundRect(ctx, 48, VIEW_H - 200, WORLD_W - 96, 42, 12);
  ctx.fill();
  ctx.fillStyle = "#fff4e4";
  ctx.textAlign = "center";
  ctx.font = "700 16px 'Noto Sans TC', 'WenQuanYi Zen Hei', sans-serif";
  ctx.fillText(text, WORLD_W / 2, VIEW_H - 173);
}

function paint(ctx, g, bank, mode) {
  const pal = mixTheme(Math.round((g.camY + 360 - 280) / 150) + 1);
  const shakeX = g.shake > 0 ? (Math.random() - 0.5) * 10 * Math.min(1, g.shake * 4) : 0;
  const shakeY = g.shake > 0 ? (Math.random() - 0.5) * 6 * Math.min(1, g.shake * 4) : 0;

  ctx.clearRect(0, 0, WORLD_W, VIEW_H);
  drawSky(ctx, g, pal);
  ctx.save();
  ctx.translate(shakeX, shakeY - Math.round(g.camY));
  drawPlatforms(ctx, g, pal);
  drawSpikes(ctx, g);
  drawPickups(ctx, g);
  drawDoor(ctx, g);
  drawEnemies(ctx, g, bank);
  for (const p of g.players) drawPlayer(ctx, g, bank, p);
  drawParticles(ctx, g);
  ctx.restore();

  drawHud(ctx, g, pal);
  if (mode === "play" && g.bannerT > 0) drawBanner(ctx, g);
  const tip = g.level.tips.find(t => g.players.some(p => p.floor === t.floor && p.ghost <= 0));
  if (mode === "play" && tip) drawTip(ctx, tip.text);
}

function paintTitle(ctx, level, bank, time) {
  const fake = {
    level,
    camY: 80 + Math.sin(time * 0.6) * 10,
    time,
    gone: new Set(),
    crumble: new Map(),
    picked: new Set(),
    players: [],
    enemies: [],
    particles: [],
    floaters: [],
    shake: 0,
    banner: "",
    bannerT: 0,
    score: 0,
    stomps: 0,
  };

  ctx.clearRect(0, 0, WORLD_W, VIEW_H);
  drawSky(ctx, fake, PAL.frost);
  ctx.save();
  ctx.translate(0, -Math.round(fake.camY));
  drawPlatforms(ctx, fake, PAL.frost);
  const start = level.platforms.find(p => p.kind === "start");
  const moonPlat = level.platforms.find(p => p.floor === 5);
  ctx.imageSmoothingEnabled = true;
  const bob = Math.sin(time * 2) * 3;
  if (bank?.erdi.front[0]) {
    drawSprite(ctx, bank.erdi.front[Math.floor(time * 2) % 6] ?? bank.erdi.front[0], start.x + 120, start.y + bob, 100);
  }
  if (bank?.lili.front[0]) {
    drawSprite(ctx, bank.lili.front[Math.floor(time * 2 + 1) % 6] ?? bank.lili.front[0], start.x + 230, start.y + bob, 104);
  }
  if (moonPlat && bank?.moon[0]) {
    ctx.imageSmoothingEnabled = false;
    const mf = bank.moon[Math.floor(time * 6) % bank.moon.length];
    drawSprite(ctx, mf, moonPlat.x + moonPlat.w * 0.6, moonPlat.y, 70, Math.sin(time) > 0 ? 1 : -1, 1);
  }
  ctx.restore();

  const grd = ctx.createLinearGradient(0, VIEW_H * 0.35, 0, VIEW_H);
  grd.addColorStop(0, "rgba(26,18,34,0)");
  grd.addColorStop(1, "rgba(26,18,34,0.35)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, WORLD_W, VIEW_H);
}

function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const bw = Math.round(WORLD_W * dpr);
  const bh = Math.round(VIEW_H * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  return dpr;
}

function padFromInput(keys, touch) {
  return {
    left: keys.has("ArrowLeft") || keys.has("KeyA") || touch.left,
    right: keys.has("ArrowRight") || keys.has("KeyD") || touch.right,
    jump: keys.has("ArrowUp") || keys.has("Space") || keys.has("KeyW") || touch.jump,
    down: keys.has("ArrowDown") || keys.has("KeyS") || touch.down,
  };
}

function renderBoardHtml(entries, highlightId = null, title = "🏆 積分榜 Top 10") {
  const listHtml = entries.length
    ? '<ol class="mc-board-list">' + entries.map((item, idx) => {
        const rank = idx + 1;
        const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`;
        const topClass = rank <= 3 ? ` mc-top${rank}` : "";
        const hiClass = highlightId && item.id === highlightId ? " mc-highlight" : "";
        const heroName = HERO_INFO[item.hero]?.name ?? "二弟";
        const floorText = item.cleared ? "通關" : `${item.floor}F`;
        return (
          `<li class="mc-board-row${topClass}${hiClass}" data-entry-id="${escapeHtml(item.id)}">` +
          `<span class="mc-rank">${medal}</span>` +
          `<span class="mc-name">${escapeHtml(item.name)}</span>` +
          `<span class="mc-tag">${heroName} · ${floorText}</span>` +
          `<span class="mc-score">${item.score.toLocaleString()}</span>` +
          `</li>`
        );
      }).join("") + "</ol>"
    : '<p class="mc-board-empty">還沒有紀錄，快成為第一位上榜的挑戰者！</p>';
  return (
    '<div class="mc-board-box">' +
    `<div class="mc-board-title">${escapeHtml(title)}<span>僅保留前 ${LEADERBOARD_LIMIT} 名</span></div>` +
    listHtml +
    "</div>"
  );
}

export function openMysteryChallenge({ lobby = null, audio = null, characterName = "", onClose = null, getCharacter = null, saveCharacter = null } = {}) {
  if (activeController) return activeController;
  ensureStylesheet();

  // Pause & isolate main game lobby + BGM
  const prevHush = audio ? Boolean(audio.hush) : false;
  if (audio) {
    audio.hush = true;
    audio.applyVolumes?.();
  }
  const clearLobby = () => {
    lobby?.keys?.clear?.();
    if (lobby) {
      lobby.movePath = null;
      lobby.talkTo = null;
      lobby.closeMenu?.();
    }
  };
  clearLobby();

  const meta = loadMeta();
  let best = meta.best;
  let muted = meta.muted;
  let defaultName = meta.lastName || String(characterName || "").trim();
  let board = loadLeaderboard();

  const level = buildLevel();
  const sfxAudio = createAudio();
  sfxAudio.setMuted(muted);

  let bank = null;
  let ready = false;
  let loadError = false;
  let who = "erdi";
  let screen = "title"; // "title" | "board" | "pick" | "play" | "pause" | "down" | "win"
  let game = null;
  let submittedRunId = null;
  // 力力的祝福: runIds that already earned one, so redraws never pay twice.
  const blessingRuns = new Map();
  let blessingResult = null;
  // Settles the run whenever its result screen shows: the 「愛心用完了」 screen or
  // the win screen. 「從安全層繼續」 keeps the runId, so a run pays at most once.
  function settleBlessing() {
    blessingResult = null;
    if (!game || typeof getCharacter !== "function") return;
    if (screen !== "win" && screen !== "down") return;
    let character = null;
    try { character = getCharacter(); } catch { character = null; }
    blessingResult = settleMysteryBlessing({
      runId: game.runId,
      score: game.score,
      character,
      settledRuns: blessingRuns,
      save: saveCharacter,
    });
  }
  function blessingCountNow() {
    try { return typeof getCharacter === "function" ? liliBlessingCount(getCharacter()) : 0; } catch { return 0; }
  }
  function blessingRuleHtml() {
    return `<p class="mc-blessing-rule">🎁 單局積分達 ${LILI_BLESSING_SCORE.toLocaleString()} 分即可免費獲得「力力的祝福 ×1」（不限次數）。` +
      `「力力的祝福」可在鐵匠處精練 +4 以上的二弟的閻魔刀時使用，防止精練失敗。<br>目前持有：力力的祝福 ×${blessingCountNow()}</p>`;
  }
  function blessingResultHtml(score) {
    if (!blessingResult) {
      return `<p class="mc-blessing-rule">🎁 單局積分達 ${LILI_BLESSING_SCORE.toLocaleString()} 分可獲得「力力的祝福 ×1」（不限次數）。` +
        `目前持有：力力的祝福 ×${blessingCountNow()}</p>`;
    }
    const line = blessingResult.awarded
      ? `🎉 本局積分 ${score.toLocaleString()} 分，獲得「力力的祝福 ×1」！`
      : `本局積分 ${score.toLocaleString()} 分，未達 ${LILI_BLESSING_SCORE.toLocaleString()} 分，這次沒有獲得「力力的祝福」。`;
    return `<div class="mc-feedback mc-blessing${blessingResult.awarded ? "" : " mc-miss"}" data-blessing="${blessingResult.awarded ? "awarded" : "none"}">${line}` +
      `<br>目前持有：力力的祝福 ×${blessingResult.count}</div>`;
  }
  let lastSubmitResult = null;
  let destroyed = false;

  const keys = new Set();
  const touch = emptyPad();

  // Build Overlay DOM
  const root = document.createElement("div");
  root.className = "mc-overlay";
  root.dataset.nosound = "1";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "神秘挑戰：一百層月餅塔");

  root.innerHTML = `
    <aside class="mc-lore">
      <p class="mc-kicker">力力的神秘挑戰</p>
      <h2>一百層月餅塔</h2>
      <p>二弟和力力從塔頂醒過來。月餅怪一層層冒出來擋路。往下跳、從頭頂踩扁他們，走到第一百層的月光大門就過關！</p>
      <div class="mc-side-board"></div>
    </aside>
    <div class="mc-stage">
      <canvas width="${WORLD_W}" height="${VIEW_H}"></canvas>
      <div class="mc-hud-bar">
        <button class="mc-hud-btn mc-mute" type="button" aria-label="聲音開關"></button>
        <button class="mc-hud-btn mc-pause" type="button" aria-label="暫停" hidden>⏸</button>
        <button class="mc-hud-btn mc-close" type="button" aria-label="返回廣場">✕</button>
      </div>
      <div class="mc-touch" hidden>
        <div class="mc-pad">
          <button class="mc-key mc-left" type="button" data-pad="left" aria-label="左">◀</button>
          <button class="mc-key mc-right" type="button" data-pad="right" aria-label="右">▶</button>
          <button class="mc-key mc-down" type="button" data-pad="down" aria-label="穿過樓梯">▼</button>
          <button class="mc-key mc-jump" type="button" data-pad="jump" aria-label="跳">▲</button>
        </div>
      </div>
      <div class="mc-modal-wrap">
        <section class="mc-panel"></section>
      </div>
    </div>
    <aside class="mc-help">
      <h2>怎麼玩（單人版）</h2>
      <ol>
        <li>方向鍵或 A / D 左右移動，走到邊緣就落到下一層。</li>
        <li>上、W 或空白鍵跳躍，短按可控制跳躍高度。</li>
        <li>下或 S 可穿過腳下樓梯，快速下樓。</li>
        <li>踩到月餅怪頭頂不會受傷；第 100 層踩扁大月餅 3 次大門就會開啟！</li>
      </ol>
      <p>每 10 層有一盞安全燈。結束挑戰時可以留下姓名，競爭前 10 名積分榜！</p>
      <p class="mc-blessing-rule">🎁 單局積分達 5,000 分即可免費獲得「力力的祝福 ×1」（不限次數），可在鐵匠處保護 +4 以上的二弟的閻魔刀精練不失敗。</p>
      <button class="mc-btn mc-btn-ghost mc-side-exit" type="button">返回普隆德拉廣場</button>
    </aside>
  `;

  document.body.appendChild(root);

  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const panel = root.querySelector(".mc-panel");
  const modalWrap = root.querySelector(".mc-modal-wrap");
  const touchBar = root.querySelector(".mc-touch");
  const muteBtn = root.querySelector(".mc-mute");
  const pauseBtn = root.querySelector(".mc-pause");
  const closeBtn = root.querySelector(".mc-close");
  const sideBoard = root.querySelector(".mc-side-board");
  const sideExitBtn = root.querySelector(".mc-side-exit");

  function syncMuteBtn() {
    muteBtn.textContent = muted ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-label", muted ? "開啟聲音" : "關閉聲音");
  }

  function syncSideBoard() {
    const hi = lastSubmitResult?.madeBoard ? lastSubmitResult.entry.id : null;
    sideBoard.innerHTML = renderBoardHtml(board, hi, "🏆 神秘挑戰 Top 10");
  }

  function resetTouch() {
    touch.left = false;
    touch.right = false;
    touch.jump = false;
    touch.down = false;
  }

  function updateHudVisibility() {
    const inRun = screen === "play" || screen === "pause" || screen === "down" || screen === "win";
    pauseBtn.hidden = !inRun || screen === "down" || screen === "win";
    pauseBtn.textContent = screen === "pause" ? "▶" : "⏸";
    pauseBtn.setAttribute("aria-label", screen === "pause" ? "繼續" : "暫停");
    touchBar.hidden = screen !== "play";
    modalWrap.hidden = screen === "play";
  }

  function begin(hero) {
    who = hero === "lili" ? "lili" : "erdi";
    game = createGame(who, { best, muted });
    submittedRunId = null;
    lastSubmitResult = null;
    resetTouch();
    keys.clear();
    screen = "play";
    sfxAudio.unlock();
    sfxAudio.play("open");
    renderOverlay();
  }

  function pause() {
    if (!game || screen !== "play") return;
    game.mode = "pause";
    resetTouch();
    screen = "pause";
    renderOverlay();
  }

  function resume() {
    if (!game || screen !== "pause") return;
    game.mode = "play";
    screen = "play";
    renderOverlay();
  }

  function retryCheckpoint() {
    if (!game || screen !== "down") return;
    continueFromDown(game);
    screen = "play";
    renderOverlay();
  }

  function toggleMute() {
    muted = !muted;
    sfxAudio.setMuted(muted);
    if (game) game.muted = muted;
    saveMeta({ best, muted, lastName: defaultName });
    syncMuteBtn();
  }

  function handleScoreSubmit(rawName, cleared) {
    if (!game || submittedRunId === game.runId) return;
    const floor = Math.max(...game.players.map(p => p.floor));
    const res = submitScore({
      name: rawName,
      score: game.score,
      floor,
      stomps: game.stomps,
      hero: game.hero,
      cleared,
    });
    submittedRunId = game.runId;
    lastSubmitResult = res;
    board = res.entries;
    if (game.score > best) best = game.score;
    defaultName = res.entry.name;
    saveMeta({ best, muted, lastName: defaultName });
    syncSideBoard();
    renderOverlay();
  }

  function renderOverlay() {
    updateHudVisibility();
    syncSideBoard();
    if (screen === "play") return;

    if (screen === "title") {
      const statusText = loadError
        ? "素材載入失敗，請重新開啟再試一次。"
        : !ready
          ? "正在載入月餅塔素材…"
          : "下到第一百層，閃躲或踩扁月餅怪！踩到頭不會受傷，只有牠會受傷。";
      panel.innerHTML = `
        <p class="mc-kicker">二弟 · 力力</p>
        <h1>一百層月餅塔</h1>
        <p class="mc-lede">${statusText}</p>
        <div class="mc-stack">
          <button class="mc-btn mc-btn-gold" type="button" data-act="pick" ${ready ? "" : "disabled"}>${ready ? "開始挑戰" : "載入中…"}</button>
          <button class="mc-btn mc-btn-ghost" type="button" data-act="board">🏆 查看積分榜（前 ${LEADERBOARD_LIMIT} 名）</button>
          <button class="mc-btn mc-btn-ghost" type="button" data-act="exit">返回廣場</button>
        </div>
        <ul class="mc-tips">
          <li><b>1</b><span>左右移動，走出邊緣就落到下一層。</span></li>
          <li><b>2</b><span>跳躍可以閃避，往下鍵會穿過腳下樓梯。</span></li>
          <li><b>3</b><span>踩到月餅怪的頭只會傷害牠。第 100 層踩扁大月餅門就會開！</span></li>
        </ul>
        <p class="mc-best">個人最高分：${best.toLocaleString()}</p>
        ${blessingRuleHtml()}
      `;
    } else if (screen === "board") {
      const hi = lastSubmitResult?.madeBoard ? lastSubmitResult.entry.id : null;
      panel.innerHTML = `
        <p class="mc-kicker">神秘挑戰</p>
        <h1>積分榜</h1>
        ${renderBoardHtml(board, hi, "🏆 單人挑戰 Top 10")}
        <div class="mc-stack">
          <button class="mc-btn mc-btn-gold" type="button" data-act="pick" ${ready ? "" : "disabled"}>開始挑戰</button>
          <button class="mc-btn mc-btn-ghost" type="button" data-act="title">返回標題</button>
        </div>
      `;
    } else if (screen === "pick") {
      panel.innerHTML = `
        <p class="mc-kicker">單人挑戰</p>
        <h1>選擇挑戰角色</h1>
        <div class="mc-picks">
          <button class="mc-pick ${who === "erdi" ? "on" : ""}" type="button" data-hero="erdi">
            <img src="${assetUrl("sprites/erdi/front-0.webp")}" alt="二弟" />
            二弟
            <small>粉紅兔</small>
          </button>
          <button class="mc-pick ${who === "lili" ? "on" : ""}" type="button" data-hero="lili">
            <img src="${assetUrl("sprites/lili/front-0.webp")}" alt="力力" />
            力力
            <small>哈士奇</small>
          </button>
        </div>
        <div class="mc-stack">
          <button class="mc-btn mc-btn-gold" type="button" data-act="start">開始下樓</button>
          <button class="mc-btn mc-btn-ghost" type="button" data-act="title">返回</button>
        </div>
      `;
    } else if (screen === "pause") {
      panel.innerHTML = `
        <p class="mc-kicker">暫停</p>
        <h1>樓梯上休息</h1>
        <div class="mc-stack">
          <button class="mc-btn mc-btn-gold" type="button" data-act="resume">繼續下樓</button>
          <button class="mc-btn mc-btn-ghost" type="button" data-act="restart">重新開始</button>
          <button class="mc-btn mc-btn-ghost" type="button" data-act="title">回標題</button>
          <button class="mc-btn mc-btn-ghost" type="button" data-act="exit">返回廣場</button>
        </div>
      `;
    } else if (screen === "down" || screen === "win") {
      const cleared = screen === "win";
      const floor = game ? Math.max(...game.players.map(p => p.floor)) : 1;
      const score = game ? game.score : 0;
      const stomps = game ? game.stomps : 0;
      const isSubmitted = Boolean(game && submittedRunId === game.runId);
      const hi = isSubmitted && lastSubmitResult?.madeBoard ? lastSubmitResult.entry.id : null;
      settleBlessing();

      let formOrFeedback = "";
      if (isSubmitted && lastSubmitResult) {
        formOrFeedback = lastSubmitResult.madeBoard
          ? `<div class="mc-feedback">🎉 已登錄積分榜！目前第 ${lastSubmitResult.rank} 名</div>`
          : `<div class="mc-feedback mc-miss">已結算本次積分（${score.toLocaleString()} 分），未進入前 ${LEADERBOARD_LIMIT} 名</div>`;
      } else {
        formOrFeedback = `
          <form class="mc-submit-form" data-act="submit-form">
            <label for="mc-player-name">留下姓名登錄積分榜（最多 ${MAX_NAME_LENGTH} 字）：</label>
            <div class="mc-input-row">
              <input id="mc-player-name" class="mc-input" type="text" maxlength="${MAX_NAME_LENGTH}"
                placeholder="輸入你的名字" value="${escapeHtml(defaultName)}" autocomplete="off" />
              <button class="mc-btn mc-btn-gold" type="submit">登錄積分</button>
            </div>
          </form>
        `;
      }

      const continueBtn = !cleared && !isSubmitted
        ? '<button class="mc-btn mc-btn-blush" type="button" data-act="continue">從安全層繼續（不結束）</button>'
        : "";

      panel.innerHTML = `
        <p class="mc-kicker">${cleared ? "第一百層通關" : "愛心用完了"}</p>
        <h1>${cleared ? "月光大門開了！" : "挑戰結算"}</h1>
        <div class="mc-stat">
          <div>積分<strong>${score.toLocaleString()}</strong></div>
          <div>到達樓層<strong>${floor} / 100</strong></div>
          <div>踩扁月餅怪<strong>${stomps} 隻</strong></div>
        </div>
        ${formOrFeedback}
        ${blessingResultHtml(score)}
        ${renderBoardHtml(board, hi, "🏆 積分榜 Top 10")}
        <div class="mc-stack">
          ${continueBtn}
          <div class="mc-row">
            <button class="mc-btn mc-btn-gold" type="button" data-act="restart">再下一趟</button>
            <button class="mc-btn mc-btn-ghost" type="button" data-act="title">回標題</button>
          </div>
          <button class="mc-btn mc-btn-ghost" type="button" data-act="exit">返回廣場</button>
        </div>
      `;
    }
  }

  // Event delegation inside panel
  panel.addEventListener("click", e => {
    const heroBtn = e.target.closest("[data-hero]");
    if (heroBtn) {
      who = heroBtn.dataset.hero === "lili" ? "lili" : "erdi";
      renderOverlay();
      return;
    }
    const actBtn = e.target.closest("[data-act]");
    if (!actBtn) return;
    const act = actBtn.dataset.act;
    if (act === "pick") {
      screen = "pick";
      renderOverlay();
    } else if (act === "board") {
      screen = "board";
      renderOverlay();
    } else if (act === "title") {
      screen = "title";
      game = null;
      renderOverlay();
    } else if (act === "start" || act === "restart") {
      begin(who);
    } else if (act === "resume") {
      resume();
    } else if (act === "continue") {
      retryCheckpoint();
    } else if (act === "exit") {
      close();
    }
  });

  panel.addEventListener("submit", e => {
    const form = e.target.closest('[data-act="submit-form"]');
    if (!form) return;
    e.preventDefault();
    const input = form.querySelector("#mc-player-name");
    handleScoreSubmit(input ? input.value : "", screen === "win");
  });

  muteBtn.addEventListener("click", toggleMute);
  pauseBtn.addEventListener("click", () => (screen === "pause" ? resume() : pause()));
  closeBtn.addEventListener("click", () => close());
  sideExitBtn.addEventListener("click", () => close());

  // Touch controls
  for (const btn of touchBar.querySelectorAll("[data-pad]")) {
    const key = btn.dataset.pad;
    const set = on => { touch[key] = on; };
    btn.addEventListener("pointerdown", e => {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      sfxAudio.unlock();
      set(true);
    });
    btn.addEventListener("pointerup", () => set(false));
    btn.addEventListener("pointercancel", () => set(false));
    btn.addEventListener("lostpointercapture", () => set(false));
  }

  // Keyboard isolation (capture phase so NO keys leak to plaza / main game)
  const onKeyDown = e => {
    e.stopImmediatePropagation();
    const inInput = e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA");
    if (inInput) {
      if (e.code === "Escape") e.target.blur();
      return;
    }
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
    sfxAudio.unlock();
    if (e.code === "Escape") {
      e.preventDefault();
      if (screen === "play") pause();
      else if (screen === "pause") resume();
      else if (screen === "pick" || screen === "board") {
        screen = "title";
        renderOverlay();
      } else if (screen === "title") {
        close();
      }
    }
  };
  const onKeyUp = e => {
    e.stopImmediatePropagation();
    keys.delete(e.code);
  };
  const onBlur = () => {
    keys.clear();
    resetTouch();
  };

  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("keyup", onKeyUp, true);
  window.addEventListener("blur", onBlur);

  syncMuteBtn();
  renderOverlay();

  // Lazy load sprites
  loadBank()
    .then(loaded => {
      if (destroyed) return;
      bank = loaded;
      ready = true;
      renderOverlay();
    })
    .catch(() => {
      if (destroyed) return;
      loadError = true;
      renderOverlay();
    });

  // Main animation loop
  let raf = 0;
  let last = performance.now();
  let acc = 0;
  const loop = now => {
    if (destroyed) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (ctx && bank) {
      const dpr = fitCanvas(canvas);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (game && (screen === "play" || screen === "pause" || screen === "down" || screen === "win")) {
        if (screen === "play") {
          acc += dt;
          const pad = padFromInput(keys, touch);
          let n = 0;
          while (acc >= 1 / 60 && n < 5) {
            stepGame(game, pad, 1 / 60);
            acc -= 1 / 60;
            n++;
          }
          const ev = game.events.splice(0, game.events.length);
          for (const sfx of ev) sfxAudio.play(sfx);
          if (game.mode !== "play") {
            screen = game.mode;
            if (game.score > best) {
              best = game.score;
              saveMeta({ best, muted, lastName: defaultName });
            }
            renderOverlay();
          }
        }
        sfxAudio.tickMusic(true);
        paint(ctx, game, bank, screen === "play" ? "play" : game.mode);
      } else {
        acc = 0;
        paintTitle(ctx, level, bank, now / 1000);
        sfxAudio.tickMusic(true);
      }
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  function close() {
    if (destroyed) return;
    destroyed = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("keyup", onKeyUp, true);
    window.removeEventListener("blur", onBlur);
    sfxAudio.dispose();
    root.remove();
    if (window.__mysteryChallengeTest) delete window.__mysteryChallengeTest;
    activeController = null;
    clearLobby();
    if (audio) {
      audio.hush = prevHush;
      audio.applyVolumes?.();
    }
    onClose?.();
  }

  window.__mysteryChallengeTest = {
    isReady: () => ready,
    getScreen: () => screen,
    getScore: () => game?.score ?? 0,
    getFloor: () => game?.players[0]?.floor ?? 0,
    start(hero = "erdi") { begin(hero); },
    teleport(floor) { if (game) teleportFloor(game, floor); },
    forceEnd(mode = "down", score = null) {
      if (!game) return;
      if (typeof score === "number") game.score = score;
      game.mode = mode === "win" ? "win" : "down";
      screen = game.mode;
      renderOverlay();
    },
    close,
  };

  activeController = { close };
  return activeController;
}
