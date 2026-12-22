// 一百層月餅塔 — 單人版核心關卡與物理模擬（純 JS、無 DOM 依賴）
// 移植自使用者提供之 Stair Game 核心（level.ts + sim.ts）

export const WORLD_W = 480;
export const VIEW_H = 800;
export const FLOORS = 100;
export const FLOOR_DY = 150;
export const PLAT_H = 26;
export const ORIGIN_Y = 280;

export const CHAPTER_NAME = Object.freeze({
  frost: "糖霜玄關",
  bunny: "粉紅兔梯",
  husky: "藍莓狗道",
  yolk: "蛋黃彈簧",
  sesame: "芝麻夜路",
  lotus: "蓮蓉滑階",
  nut: "五仁暴風",
  moon: "月光大門",
});

export const HERO_INFO = Object.freeze({
  erdi: Object.freeze({ id: "erdi", name: "二弟", title: "粉紅兔" }),
  lili: Object.freeze({ id: "lili", name: "力力", title: "哈士奇" }),
});

export function themeOf(floor) {
  if (floor <= 12) return "frost";
  if (floor <= 25) return "bunny";
  if (floor <= 40) return "husky";
  if (floor <= 55) return "yolk";
  if (floor <= 70) return "sesame";
  if (floor <= 85) return "lotus";
  if (floor <= 95) return "nut";
  return "moon";
}

export function chapterIndex(theme) {
  return ["frost", "bunny", "husky", "yolk", "sesame", "lotus", "nut", "moon"].indexOf(theme);
}

function maxGapFor(theme) {
  switch (theme) {
    case "frost": return -28;
    case "bunny": return -8;
    case "husky": return 12;
    case "yolk": return 8;
    case "sesame": return 26;
    case "lotus": return 6;
    case "nut": return 34;
    case "moon": return -36;
    default: return 0;
  }
}

function widthFor(floor, theme) {
  if (floor === 1) return 360;
  if (floor === 100) return 440;
  if (floor % 10 === 0) return 300;
  const base = {
    frost: 248,
    bunny: 214,
    husky: 196,
    yolk: 188,
    sesame: 176,
    lotus: 206,
    nut: 168,
    moon: 280,
  };
  return base[theme] + (floor % 3) * 14;
}

function kindFor(floor, theme) {
  if (floor === 1) return "start";
  if (floor === 100) return "goal";
  if (floor % 10 === 0) return "checkpoint";
  if (theme === "yolk" && floor % 3 === 0) return "bounce";
  if (theme === "lotus" && floor % 2 === 0) return "slide";
  if ((theme === "sesame" && floor % 4 === 1) || (theme === "nut" && floor % 5 === 2)) return "crumble";
  return "solid";
}

function shiftFor(floor, theme) {
  const mag = {
    frost: 46,
    bunny: 72,
    husky: 92,
    yolk: 84,
    sesame: 104,
    lotus: 64,
    nut: 112,
    moon: 36,
  };
  const sign = Math.sin(floor * 0.85 + 0.4) >= 0 ? 1 : -1;
  const wobble = 0.82 + (floor % 4) * 0.08;
  return sign * mag[theme] * wobble;
}

function enemyKind(floor, theme) {
  if (floor < 5 || floor % 10 === 0 || floor === 100) return null;
  if (floor === 5) return "waddle";
  if (theme === "frost") return floor % 4 === 0 ? "waddle" : null;
  if (theme === "bunny") return floor % 3 === 0 ? "waddle" : null;
  if (theme === "husky") return floor % 2 === 0 ? "hopper" : "waddle";
  if (theme === "yolk") return floor % 2 === 0 ? "hopper" : null;
  if (theme === "sesame") return floor % 3 === 0 ? "dropper" : floor % 2 === 0 ? "waddle" : null;
  if (theme === "lotus") return floor % 2 === 1 ? "chaser" : null;
  if (theme === "nut") return floor % 2 === 0 ? "chaser" : "hopper";
  if (theme === "moon" && floor < 100) return "waddle";
  return null;
}

function clampX(x, w) {
  return Math.max(16, Math.min(WORLD_W - 16 - w, x));
}

function sep(aL, aR, bL, bR) {
  const overlap = Math.min(aR, bR) - Math.max(aL, bL);
  return -overlap;
}

function pullTo(prev, x, w, maxGap) {
  let L = x;
  const pL = prev.x;
  const pR = prev.x + prev.w;
  if (sep(pL, pR, L, L + w) <= maxGap) return clampX(L, w);
  const centerPrev = (pL + pR) / 2;
  const center = L + w / 2;
  if (center >= centerPrev) L = pR + maxGap;
  else L = pL - maxGap - w;
  L = clampX(L, w);
  if (sep(pL, pR, L, L + w) > maxGap + 4) {
    const mid = (pL + pR) / 2 - w / 2;
    L = clampX(mid, w);
  }
  return L;
}

export function platX(p, time) {
  if (p.kind !== "slide") return p.x;
  return p.x + Math.sin(time * p.speed + p.phase) * p.amp;
}

export function buildLevel() {
  const platforms = [];
  const enemies = [];
  const pickups = [];
  const spikes = [];
  let pid = 1;
  let eid = 1;
  let kid = 1;
  let sid = 1;

  const yOf = floor => ORIGIN_Y + (floor - 1) * FLOOR_DY;

  const pushPlat = (floor, x, w, kind, theme) => {
    const p = {
      id: pid++,
      floor,
      x,
      y: yOf(floor),
      w,
      h: PLAT_H,
      kind,
      theme,
      amp: kind === "slide" ? 46 + (floor % 3) * 8 : 0,
      speed: kind === "slide" ? 0.85 + (floor % 4) * 0.12 : 0,
      phase: floor * 0.7,
    };
    platforms.push(p);
    return p;
  };

  const first = pushPlat(1, 60, 360, "start", "frost");
  let prevs = [{ x: first.x, w: first.w }];

  for (let floor = 2; floor <= 100; floor++) {
    const theme = themeOf(floor);
    const kind = kindFor(floor, theme);
    const gap = maxGapFor(theme);
    const made = [];
    if (floor === 100) {
      made.push(pushPlat(100, 20, 440, "goal", "moon"));
    } else {
      const w = widthFor(floor, theme);
      const anchor = prevs[Math.floor(prevs.length / 2)];
      const desired = anchor.x + anchor.w / 2 + shiftFor(floor, theme) - w / 2;
      let x = pullTo(anchor, desired, w, gap);
      for (const prev of prevs) x = pullTo(prev, x, w, gap);
      made.push(pushPlat(floor, x, w, kind, theme));
    }

    prevs = made.map(p => ({ x: p.x, w: p.w }));

    for (const p of made) {
      const ek = floor === 100 ? null : enemyKind(floor, theme);
      if (ek && p === made[0]) {
        const speed = ek === "chaser" ? 78 : ek === "hopper" ? 54 : ek === "dropper" ? 48 : 42;
        enemies.push({
          id: eid++,
          kind: ek,
          floor,
          platformId: p.id,
          homeX: p.x + p.w * (ek === "dropper" ? 0.5 : 0.68),
          hp: 1,
          speed,
        });
      }
      if (floor === 100 && p.kind === "goal") {
        enemies.push({
          id: eid++,
          kind: "boss",
          floor,
          platformId: p.id,
          homeX: p.x + p.w * 0.42,
          hp: 3,
          speed: 62,
        });
      }

      if (floor % 10 !== 0 && floor !== 1 && floor !== 100 && p === made[0]) {
        pickups.push({ id: kid++, kind: "star", x: p.x + p.w * 0.28, y: p.y - 48, floor });
      }
      if (theme === "bunny" && floor % 4 === 2 && p === made[0]) {
        pickups.push({ id: kid++, kind: "carrot", x: p.x + p.w * 0.78, y: p.y - 42, floor });
      }
      if (theme === "husky" && floor % 4 === 3 && p === made[0]) {
        pickups.push({ id: kid++, kind: "bone", x: p.x + p.w * 0.22, y: p.y - 40, floor });
      }
      if ([15, 30, 45, 60, 75, 90].includes(floor) && p === made[0]) {
        pickups.push({ id: kid++, kind: "heart", x: p.x + p.w * 0.5, y: p.y - 56, floor });
      }
      if (theme === "nut" && p.w > 150 && p.kind === "solid" && floor % 2 === 1) {
        spikes.push({ id: sid++, x: p.x + p.w * 0.5 - 16, y: p.y - 14, w: 32, h: 14, floor });
      }
    }
  }

  const goal = platforms.find(p => p.kind === "goal");
  return {
    platforms,
    enemies,
    pickups,
    spikes,
    door: { x: goal.x + goal.w - 78, y: goal.y - 108, w: 62, h: 108, floor: 100 },
    tips: [
      { floor: 1, text: "走到邊緣，就會落到下一層" },
      { floor: 2, text: "按往下，可以穿過樓梯" },
      { floor: 3, text: "跳躍可以閃過，或跳得更遠" },
      { floor: 5, text: "踩到頭就不會受傷，只有月餅怪會受傷" },
    ],
  };
}

export function validateLevel(level) {
  const issues = [];
  const byFloor = new Map();
  for (const p of level.platforms) {
    const list = byFloor.get(p.floor) ?? [];
    list.push(p);
    byFloor.set(p.floor, list);
  }
  for (let f = 2; f <= 100; f++) {
    const prev = byFloor.get(f - 1) ?? [];
    const cur = byFloor.get(f) ?? [];
    if (!cur.length) {
      issues.push(`missing floor ${f}`);
      continue;
    }
    const limit = maxGapFor(themeOf(f)) + 28;
    for (const c of cur) {
      const best = Math.min(...prev.map(p => sep(p.x, p.x + p.w, c.x, c.x + c.w)));
      if (best > limit) issues.push(`floor ${f} gap ${best.toFixed(0)} > ${limit}`);
    }
  }
  return issues;
}

// --- Physics & Simulation ---

const MOVE = 235;
const ACCEL = 3800;
const AIR = 2600;
const FRICTION = 3200;
const GRAV = 2500;
const GRAV_FALL = 3900;
const JUMP_V = -660;
const TERM = 980;
const COYOTE = 0.12;
const BUFFER = 0.14;

export function emptyPad() {
  return { left: false, right: false, jump: false, down: false };
}

function makePlayer(id, x, y) {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    w: id === "lili" ? 34 : 32,
    h: 40,
    facing: id === "lili" ? -1 : 1,
    grounded: true,
    groundId: null,
    coyote: COYOTE,
    buffer: 0,
    drop: 0,
    holdJump: false,
    cut: false,
    hearts: 3,
    invuln: 1.2,
    ghost: 0,
    floor: 1,
    checkpoint: 1,
    squash: 0,
    anim: 0,
    alive: true,
  };
}

function spawnEnemy(s, level) {
  const plat = level.platforms.find(p => p.id === s.platformId);
  const boss = s.kind === "boss";
  const h = boss ? 78 : s.kind === "hopper" ? 40 : 36;
  const w = boss ? 86 : 42;
  return {
    id: s.id,
    kind: s.kind,
    floor: s.floor,
    platformId: s.platformId,
    x: s.homeX,
    y: plat.y,
    vx: 0,
    vy: 0,
    w,
    h,
    dir: s.homeX > plat.x + plat.w / 2 ? -1 : 1,
    offset: s.homeX - plat.x,
    hp: s.hp,
    speed: s.speed,
    state: s.kind === "dropper" ? "wait" : "walk",
    timer: 0.4 + (s.id % 5) * 0.15,
    hop: 0.8 + (s.id % 4) * 0.25,
    active: false,
  };
}

export function createGame(who = "erdi", { best = 0, muted = false } = {}) {
  const hero = who === "lili" ? "lili" : "erdi";
  const level = buildLevel();
  const start = level.platforms.find(p => p.kind === "start");
  const player = makePlayer(hero, start.x + start.w * 0.5, start.y);
  player.groundId = start.id;
  return {
    level,
    hero,
    players: [player],
    enemies: level.enemies.map(e => spawnEnemy(e, level)),
    picked: new Set(),
    gone: new Set(),
    crumble: new Map(),
    time: 0,
    score: 0,
    stomps: 0,
    mode: "play",
    duo: false,
    shake: 0,
    banner: CHAPTER_NAME.frost,
    bannerT: 2.4,
    particles: [],
    floaters: [],
    camY: start.y - 280,
    best,
    muted,
    pitLock: new Set(),
    events: [],
    runId: `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  };
}

function platById(level, id) {
  if (id == null) return undefined;
  return level.platforms.find(p => p.id === id);
}

function axOf(pad) {
  return (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
}

function burst(g, x, y, color, n, up = 180) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * up;
    g.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 40,
      life: 0.35 + Math.random() * 0.35,
      max: 0.7,
      color,
      s: 3 + Math.random() * 4,
    });
  }
  if (g.particles.length > 180) g.particles.splice(0, g.particles.length - 180);
}

function floatText(g, x, y, text) {
  g.floaters.push({ x, y, text, life: 0.9 });
  if (g.floaters.length > 12) g.floaters.shift();
}

function addScore(g, n, x, y, label) {
  g.score += n;
  floatText(g, x, y, label);
}

function failRun(g) {
  g.mode = "down";
  g.shake = 0.4;
}

function hurtPlayer(g, p, fromX) {
  if (p.invuln > 0 || p.ghost > 0 || g.mode !== "play") return;
  p.hearts -= 1;
  p.invuln = 1.45;
  p.vy = -340;
  p.vx = p.x < fromX ? -180 : 180;
  p.grounded = false;
  g.shake = 0.28;
  burst(g, p.x, p.y - 20, "#ff8fb3", 10, 120);
  g.events.push("hurt");
  if (p.hearts <= 0) failRun(g);
}

export function continueFromDown(g) {
  const floor = Math.max(...g.players.map(p => p.checkpoint));
  const plats = g.level.platforms.filter(p => p.floor === floor && !g.gone.has(p.id));
  const plat = plats[0] ?? g.level.platforms[0];
  for (const p of g.players) {
    p.hearts = 3;
    p.ghost = 0;
    p.invuln = 1.6;
    p.vx = 0;
    p.vy = 0;
    p.grounded = true;
    p.groundId = plat.id;
    p.x = plat.x + plat.w * 0.5;
    p.y = plat.y;
    p.floor = plat.floor;
    p.alive = true;
  }
  g.pitLock.clear();
  g.mode = "play";
  g.banner = `第 ${floor} 層再出發`;
  g.bannerT = 1.6;
}

function playerFloorUpdate(g, p, plat) {
  if (plat.floor > p.floor) {
    const prevTheme = themeOf(p.floor);
    const nextTheme = themeOf(plat.floor);
    p.floor = plat.floor;
    if (nextTheme !== prevTheme) {
      g.banner = CHAPTER_NAME[nextTheme] ?? "";
      g.bannerT = 2.2;
    }
  } else if (plat.floor > 0) {
    p.floor = Math.max(p.floor, plat.floor);
  }
  if (plat.kind === "checkpoint" || plat.kind === "start" || plat.kind === "goal" || plat.floor % 10 === 0) {
    p.checkpoint = Math.max(p.checkpoint, plat.floor);
  }
}

function headBand(e) {
  return Math.max(22, e.h * 0.48);
}

function overlapsX(p, e, inset = 0) {
  const l = e.x - e.w / 2 + inset;
  const r = e.x + e.w / 2 - inset;
  const pl = p.x - p.w / 2;
  const pr = p.x + p.w / 2;
  return pr > l && pl < r;
}

function soleOnHead(p, e) {
  if (e.state === "dead" || e.state === "warn" || e.state === "wait") return false;
  if (!overlapsX(p, e)) return false;
  const top = e.y - e.h;
  return p.y >= top - 8 && p.y <= top + headBand(e);
}

function applyStomp(g, p, e) {
  const top = e.y - e.h;
  p.y = top;
  p.vy = e.kind === "boss" ? -560 : -500;
  p.grounded = false;
  p.groundId = null;
  p.squash = 0.12;
  e.hp -= 1;
  e.timer = 0.45;
  e.state = e.hp <= 0 ? "dead" : "stun";
  g.stomps += 1;
  g.shake = e.kind === "boss" ? 0.34 : 0.16;
  const pts = e.kind === "boss" ? (e.hp <= 0 ? 500 : 150) : 100;
  addScore(g, pts, e.x, top - 10, e.hp <= 0 ? `+${pts}` : "踩！");
  burst(g, e.x, top, "#f0c14a", e.kind === "boss" ? 18 : 8, 160);
  g.events.push(e.kind === "boss" && e.hp <= 0 ? "open" : "stomp");
  if (e.kind === "boss" && e.hp <= 0) {
    g.banner = "大門開了！";
    g.bannerT = 2.2;
  } else if (e.kind === "boss") {
    e.speed += 22;
    g.banner = `大月餅還有 ${e.hp} 下`;
    g.bannerT = 1.2;
  }
}

function tryStomp(g, p, prevBottom) {
  if (p.vy < 0 || p.ghost > 0) return false;
  for (const e of g.enemies) {
    if (e.state === "dead" || e.state === "warn" || e.state === "wait") continue;
    if (!overlapsX(p, e)) continue;
    const top = e.y - e.h;
    const band = headBand(e);
    if (prevBottom > top + band) continue;
    if (p.y < top - 2) continue;
    applyStomp(g, p, e);
    return true;
  }
  return false;
}

function landOn(g, p, plat) {
  const wasAir = !p.grounded;
  p.y = plat.y;
  p.vy = 0;
  p.grounded = true;
  p.groundId = plat.id;
  p.coyote = COYOTE;
  p.cut = false;
  if (wasAir) p.squash = 0.1;
  if (plat.kind === "bounce") {
    p.vy = -820;
    p.grounded = false;
    p.groundId = null;
    p.squash = 0.14;
    burst(g, p.x, plat.y, "#f0c14a", 6, 80);
  }
  playerFloorUpdate(g, p, plat);
  if (plat.kind === "crumble") {
    const t = g.crumble.get(plat.id) ?? 0;
    if (t === 0) g.crumble.set(plat.id, 0.001);
  }
}

function overlapPlat(p, plat, time, pad = 14) {
  const x = platX(plat, time);
  const l = p.x - p.w / 2 - pad;
  const r = p.x + p.w / 2 + pad;
  return r > x && l < x + plat.w;
}

function takePickup(g, p, item) {
  g.picked.add(item.id);
  if (item.kind === "star") addScore(g, 50, item.x, item.y, "+50");
  if (item.kind === "carrot") addScore(g, p.id === "erdi" ? 80 : 30, item.x, item.y, "紅蘿蔔");
  if (item.kind === "bone") addScore(g, p.id === "lili" ? 80 : 30, item.x, item.y, "骨頭");
  if (item.kind === "heart") {
    p.hearts = Math.min(5, p.hearts + 1);
    floatText(g, item.x, item.y, "愛心");
    burst(g, item.x, item.y, "#ff8fb3", 8, 90);
    g.events.push("pick");
    return;
  }
  burst(g, item.x, item.y, item.kind === "bone" ? "#e7eefc" : "#f0c14a", 6, 70);
  g.events.push("pick");
}

function pit(g, p) {
  if (g.pitLock.has(p.id) || g.mode !== "play") return;
  g.pitLock.add(p.id);
  p.hearts -= 1;
  g.shake = 0.25;
  if (p.hearts <= 0) {
    failRun(g);
    return;
  }
  const floor = p.checkpoint;
  const plat = g.level.platforms.find(pl => pl.floor === floor && !g.gone.has(pl.id)) ?? g.level.platforms[0];
  p.x = plat.x + plat.w / 2;
  p.y = plat.y;
  p.vx = 0;
  p.vy = 0;
  p.grounded = true;
  p.groundId = plat.id;
  p.invuln = 1.5;
  p.floor = plat.floor;
  g.banner = "小心下一階";
  g.bannerT = 1.1;
  g.pitLock.delete(p.id);
}

function win(g) {
  if (g.mode === "win") return;
  const bonus = Math.max(0, Math.floor(420 - g.time));
  g.score += 1000 + bonus;
  g.mode = "win";
  if (g.score > g.best) g.best = g.score;
  burst(g, WORLD_W / 2, g.level.door.y + 40, "#fff4e4", 24, 220);
  g.events.push("win");
}

function stepPlayer(g, p, pad, dt) {
  const ax = axOf(pad);
  if (ax) p.facing = ax > 0 ? 1 : -1;
  const accel = p.grounded ? ACCEL : AIR;
  if (ax) p.vx += ax * accel * dt;
  else {
    const f = FRICTION * dt * (p.grounded ? 1 : 0.25);
    if (Math.abs(p.vx) <= f) p.vx = 0;
    else p.vx -= Math.sign(p.vx) * f;
  }
  p.vx = Math.max(-MOVE, Math.min(MOVE, p.vx));

  if (pad.jump) p.buffer = BUFFER;
  else p.buffer = Math.max(0, p.buffer - dt);

  if (p.grounded) p.coyote = COYOTE;
  else p.coyote = Math.max(0, p.coyote - dt);

  const wantJump = p.buffer > 0 && (p.grounded || p.coyote > 0);
  if (wantJump) {
    p.vy = JUMP_V;
    p.grounded = false;
    p.groundId = null;
    p.coyote = 0;
    p.buffer = 0;
    p.cut = false;
    p.holdJump = true;
    p.squash = 0.08;
    g.events.push("jump");
  }
  if (!pad.jump && p.holdJump && p.vy < 0 && !p.cut) {
    p.vy *= 0.48;
    p.cut = true;
  }
  p.holdJump = pad.jump;

  if (pad.down && p.grounded && p.groundId != null) {
    p.drop = 0.28;
    p.grounded = false;
    p.vy = 80;
    p.groundId = null;
  }
  p.drop = Math.max(0, p.drop - dt);

  if (!p.grounded) {
    let gvy = p.vy < 0 ? GRAV : GRAV_FALL;
    if (Math.abs(p.vy) < 90) gvy *= 0.62;
    p.vy = Math.min(TERM, p.vy + gvy * dt);
  }

  p.x += p.vx * dt;
  p.x = Math.max(p.w / 2 + 10, Math.min(WORLD_W - p.w / 2 - 10, p.x));

  const steps = Math.max(1, Math.ceil(Math.abs(p.vy * dt) / 8));
  const sub = dt / steps;
  let stomped = false;
  for (let s = 0; s < steps; s++) {
    const before = p.y;
    p.y += p.vy * sub;
    if (p.vy >= 0 && p.drop <= 0) {
      if (tryStomp(g, p, before)) {
        stomped = true;
        break;
      }
      let landed = null;
      for (const plat of g.level.platforms) {
        if (g.gone.has(plat.id)) continue;
        if (!overlapPlat(p, plat, g.time, 12)) continue;
        if (before <= plat.y + 2 && p.y >= plat.y && p.y - plat.y < 22) {
          if (!landed || plat.y < landed.y) landed = plat;
        }
      }
      if (landed) {
        landOn(g, p, landed);
        break;
      }
    }
  }

  if (p.grounded && p.groundId != null && !stomped) {
    const plat = platById(g.level, p.groundId);
    if (!plat || g.gone.has(plat.id) || !overlapPlat(p, plat, g.time, 8)) {
      p.grounded = false;
      p.groundId = null;
    } else {
      const prevX = platX(plat, g.time - dt);
      const nowX = platX(plat, g.time);
      p.x += nowX - prevX;
      p.y = plat.y;
      p.vy = 0;
      p.x = Math.max(p.w / 2 + 10, Math.min(WORLD_W - p.w / 2 - 10, p.x));
    }
  }

  if (!p.grounded && p.y - p.h > g.camY + VIEW_H + 48) {
    pit(g, p);
    return;
  }

  if (p.invuln > 0) p.invuln -= dt;
  if (p.squash > 0) p.squash -= dt;
  p.anim += dt * (Math.abs(p.vx) > 20 && p.grounded ? 10 : 3);

  if (p.ghost <= 0 && p.invuln <= 0) {
    for (const e of g.enemies) {
      if (e.state === "dead" || e.state === "warn" || e.state === "wait") continue;
      if (soleOnHead(p, e)) {
        if (!stomped && p.vy >= 0) {
          applyStomp(g, p, e);
          stomped = true;
        }
        continue;
      }
      if (stomped || e.state === "stun") continue;
      const l = e.x - e.w / 2 + 6;
      const r = e.x + e.w / 2 - 6;
      const top = e.y - e.h + headBand(e);
      const bot = e.y - 4;
      const pl = p.x - p.w / 2;
      const pr = p.x + p.w / 2;
      const pt = p.y - p.h;
      const pb = p.y;
      if (pr > l && pl < r && pb > top && pt < bot) hurtPlayer(g, p, e.x);
    }
    if (!stomped) {
      for (const sp of g.level.spikes) {
        const pl = p.x - p.w / 2;
        const pr = p.x + p.w / 2;
        if (pr > sp.x && pl < sp.x + sp.w && p.y > sp.y && p.y - p.h < sp.y + sp.h && p.vy >= -20) {
          hurtPlayer(g, p, sp.x + sp.w / 2);
        }
      }
    }
  }

  for (const item of g.level.pickups) {
    if (g.picked.has(item.id)) continue;
    const dx = p.x - item.x;
    const dy = p.y - 20 - item.y;
    if (dx * dx + dy * dy < 34 * 34) takePickup(g, p, item);
  }

  const door = g.level.door;
  const boss = g.enemies.find(e => e.kind === "boss");
  if (boss && boss.state === "dead") {
    const pl = p.x - p.w / 2;
    const pr = p.x + p.w / 2;
    if (pr > door.x && pl < door.x + door.w && p.y > door.y && p.y - p.h < door.y + door.h) {
      win(g);
    }
  }
}

function nearestOnFloor(g, floor) {
  const list = g.players.filter(p => p.ghost <= 0 && Math.abs(p.floor - floor) <= 1);
  return list[0] ?? null;
}

function lowestPlayer(g) {
  return g.players.reduce((a, b) => (a.y > b.y ? a : b));
}

function stepEnemy(g, e, dt) {
  const plat = platById(g.level, e.platformId);
  if (!plat || e.state === "dead") return;
  const lead = lowestPlayer(g);
  if (!e.active && lead.y > plat.y - 640) e.active = true;
  if (!e.active) {
    e.x = platX(plat, g.time) + e.offset;
    e.y = plat.y;
    return;
  }
  if (g.gone.has(plat.id) && e.kind !== "boss") {
    e.state = "dead";
    return;
  }

  if (e.state === "stun") {
    e.timer -= dt;
    e.x = platX(plat, g.time) + e.offset;
    e.y = plat.y;
    if (e.timer <= 0) e.state = "walk";
    return;
  }

  if (e.kind === "dropper" && e.state === "wait") {
    if (lead.floor >= e.floor - 1 && lead.y > plat.y - 420) {
      e.state = "warn";
      e.timer = 0.7;
      e.offset = plat.w * 0.5;
      e.x = platX(plat, g.time) + e.offset;
    }
    return;
  }
  if (e.state === "warn") {
    e.timer -= dt;
    e.offset = plat.w * 0.5;
    e.x = platX(plat, g.time) + e.offset;
    e.y = plat.y - 160;
    if (e.timer <= 0) {
      e.state = "fall";
      e.vy = 40;
    }
    return;
  }
  if (e.state === "fall") {
    e.vy = Math.min(TERM, e.vy + GRAV_FALL * dt);
    e.y += e.vy * dt;
    if (e.y >= plat.y) {
      e.y = plat.y;
      e.vy = 0;
      e.state = "walk";
      burst(g, e.x, plat.y, "#f0c14a", 6, 80);
    }
    return;
  }

  const target = nearestOnFloor(g, e.floor) ?? lead;
  const px = platX(plat, g.time);
  const minO = e.w / 2 + 4;
  const maxO = plat.w - e.w / 2 - 4;
  const place = () => {
    e.offset = Math.max(minO, Math.min(maxO, e.offset));
    e.x = px + e.offset;
  };

  if (e.kind === "hopper") {
    e.hop -= dt;
    if (e.hop <= 0 && e.y >= plat.y - 1) {
      e.vy = -520;
      e.dir = target.x < e.x ? -1 : 1;
      e.vx = e.dir * 70;
      e.hop = 1.55;
    }
    e.vy = Math.min(TERM, e.vy + GRAV * dt);
    e.offset += e.vx * dt;
    e.y += e.vy * dt;
    if (e.y >= plat.y && e.vy > 0) {
      e.y = plat.y;
      e.vy = 0;
      e.vx = 0;
    }
    if (e.offset < minO) {
      e.offset = minO;
      e.dir = 1;
      e.vx = Math.abs(e.vx);
    }
    if (e.offset > maxO) {
      e.offset = maxO;
      e.dir = -1;
      e.vx = -Math.abs(e.vx);
    }
    e.x = px + e.offset;
    return;
  }

  let speed = e.speed;
  if (e.kind === "chaser" || e.kind === "boss") {
    e.dir = target.x < e.x ? -1 : 1;
    if (e.kind === "boss") speed += (3 - e.hp) * 18;
  }
  e.offset += e.dir * speed * dt;
  if (e.offset < minO) {
    e.offset = minO;
    e.dir = 1;
  }
  if (e.offset > maxO) {
    e.offset = maxO;
    e.dir = -1;
  }
  place();
  e.y = plat.y;
}

function stepWorld(g, dt) {
  for (const plat of g.level.platforms) {
    if (plat.kind !== "crumble" || g.gone.has(plat.id)) continue;
    const stood = g.players.some(p => p.grounded && p.groundId === plat.id && p.ghost <= 0);
    if (!stood && !g.crumble.has(plat.id)) continue;
    const t = (g.crumble.get(plat.id) ?? 0) + (stood ? dt : 0);
    g.crumble.set(plat.id, t);
    if (t > 0.95) {
      g.gone.add(plat.id);
      burst(g, plat.x + plat.w / 2, plat.y, "#c4b48a", 8, 100);
      g.events.push("break");
      for (const p of g.players) {
        if (p.groundId === plat.id) {
          p.grounded = false;
          p.groundId = null;
        }
      }
    }
  }

  for (const e of g.enemies) stepEnemy(g, e, dt);

  for (const part of g.particles) {
    part.life -= dt;
    part.x += part.vx * dt;
    part.y += part.vy * dt;
    part.vy += 500 * dt;
  }
  g.particles = g.particles.filter(p => p.life > 0);
  for (const f of g.floaters) {
    f.life -= dt;
    f.y -= 28 * dt;
  }
  g.floaters = g.floaters.filter(f => f.life > 0);
  if (g.shake > 0) g.shake -= dt;
  if (g.bannerT > 0) g.bannerT -= dt;

  const focus = g.players.filter(p => p.ghost <= 0);
  const pack = focus.length ? focus : g.players;
  const framed = pack.filter(p => {
    if (p.grounded) return true;
    const anchor = g.level.platforms.find(pl => pl.floor === p.floor);
    return !anchor || p.y <= anchor.y + 360;
  });
  if (framed.length) {
    const low = framed.reduce((a, b) => (a.y > b.y ? a : b));
    const target = low.y - 300;
    const follow = 1 - Math.exp(-dt * 6);
    g.camY += (target - g.camY) * follow;
    const maxCam = g.level.platforms[g.level.platforms.length - 1].y - 220;
    g.camY = Math.max(40, Math.min(maxCam, g.camY));
  }
}

export function stepGame(g, pad, dt) {
  if (g.mode !== "play") return;
  const step = Math.min(dt, 0.033);
  g.time += step;
  stepPlayer(g, g.players[0], pad, step);
  if (g.mode !== "play") return;
  stepWorld(g, step);
}

export function teleportFloor(g, floor) {
  const plat = g.level.platforms.find(p => p.floor === floor);
  if (!plat) return;
  for (const p of g.players) {
    p.x = plat.x + plat.w / 2;
    p.y = plat.y;
    p.vx = 0;
    p.vy = 0;
    p.grounded = true;
    p.groundId = plat.id;
    p.floor = floor;
    p.checkpoint = Math.max(1, floor - (floor % 10));
    p.hearts = 3;
    p.ghost = 0;
    p.invuln = 0.4;
  }
  g.camY = plat.y - 300;
  g.mode = "play";
  for (const e of g.enemies) {
    if (e.floor <= floor) e.active = true;
  }
}
