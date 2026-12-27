(() => {
  const W = 1672;
  const H = 941;
  const SCALE = 2;
  const MIN_DIST = 92;
  const TALK_MIN = 100;
  const TALK_MAX = 130;
  const QUAD = [
    [330, 700],
    [700, 700],
    [1090, 935],
    [300, 935],
  ];
  const CAKE = { x: 973, y: 655, w: 60 };
  const MOON = { x: 430, y: 160 };
  const FONT = '24px "WenQuanYi Micro Hei", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
  const LINES = [
    "今晚的月亮好圓喔！",
    "哼，街上好吵喔。",
    "要不要來一場決鬥!!",
    "……夜風好涼。",
    "你看那邊的燈籠！",
    "哼，普通而已啦。",
    "我可以跳過那道柵門！",
    "……我、我不敢看。",
    "😮 真的假的啦？",
    "😆 你好好笑喔。",
  ];
  const PERSONA_LINES = {
    frost: [3, 7],
    cocoa: [1, 5],
    honey: [0, 4],
    lili: [2, 6],
  };
  const REACT_LINES = [8, 9];

  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const viewport = document.getElementById("viewport");
  const bgmBtn = document.getElementById("bgmBtn");
  ctx.imageSmoothingEnabled = false;

  const keys = new Set();
  const assets = window.STREET_CORNER_ASSETS;
  const images = {};
  const sheets = {};
  let cakeImg = null;
  let bgImg = null;
  let bgm = null;
  let bgmOn = false;
  let ready = false;
  let lastTs = 0;
  let silence = 0;
  let clickTarget = null;
  let talks = [];
  let nextTalkAt = 1.2;
  let lineCursor = 0;

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function readPalette(img) {
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, img.width, 1).data;
    const pal = [];
    for (let i = 0; i < 256; i++) {
      pal.push([data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]]);
    }
    return pal;
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return [h * 60, s, l];
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function isCream(r, g, b) {
    const [h, s, l] = rgbToHsl(r, g, b);
    return l >= 0.84 && (r - g) <= 28 && h <= 40 && s < 0.95;
  }

  function isEye(r, g, b) {
    return rgbToHsl(r, g, b)[2] <= 0.24;
  }

  function recolorPalette(pal, hue, satMul, lightAdd, lightMul) {
    return pal.map((c, i) => {
      if (i === 0) return c;
      const [r, g, b, a] = c;
      if (isEye(r, g, b) || isCream(r, g, b)) return c;
      const [, s, l] = rgbToHsl(r, g, b);
      const ns = Math.min(1, Math.max(0.05, s * satMul));
      const nl = Math.min(0.95, Math.max(0.08, l * lightMul + lightAdd));
      const [nr, ng, nb] = hslToRgb(hue, ns, nl);
      return [nr, ng, nb, a];
    });
  }

  function colorizeSheet(img, pal) {
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const image = g.getImageData(0, 0, c.width, c.height);
    const d = image.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const p = pal[d[i]] || [0, 0, 0, 255];
      d[i] = p[0];
      d[i + 1] = p[1];
      d[i + 2] = p[2];
    }
    g.putImageData(image, 0, 0);
    return c;
  }

  function pointInQuad(x, y) {
    let inside = false;
    for (let i = 0, j = QUAD.length - 1; i < QUAD.length; j = i++) {
      const xi = QUAD[i][0], yi = QUAD[i][1];
      const xj = QUAD[j][0], yj = QUAD[j][1];
      const hit = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-6) + xi);
      if (hit) inside = !inside;
    }
    return inside;
  }

  function closestOnSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return [ax + dx * t, ay + dy * t];
  }

  function clampToQuad(x, y) {
    if (pointInQuad(x, y)) return [x, y];
    let best = [QUAD[0][0], QUAD[0][1]];
    let bestD = Infinity;
    for (let i = 0; i < QUAD.length; i++) {
      const a = QUAD[i];
      const b = QUAD[(i + 1) % QUAD.length];
      const p = closestOnSegment(x, y, a[0], a[1], b[0], b[1]);
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    const cx = (QUAD[0][0] + QUAD[1][0] + QUAD[2][0] + QUAD[3][0]) / 4;
    const cy = (QUAD[0][1] + QUAD[1][1] + QUAD[2][1] + QUAD[3][1]) / 4;
    return [best[0] + (cx - best[0]) * 0.01, best[1] + (cy - best[1]) * 0.01];
  }

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function facingDir(dx, dy) {
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ax < ay * 0.414) return dy >= 0 ? 0 : 4;
    if (ay < ax * 0.414) return dx >= 0 ? 6 : 2;
    if (dx >= 0 && dy >= 0) return 7;
    if (dx < 0 && dy >= 0) return 1;
    if (dx < 0 && dy < 0) return 3;
    return 5;
  }

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function wrapLine(text) {
    const chars = Array.from(text);
    if (chars.length <= 14) return [text];
    return [chars.slice(0, 14).join(""), chars.slice(14, 28).join("")];
  }

  function lineDuration(text) {
    return Math.max(2.5, 1.6 + Array.from(text).length * 0.12);
  }

  function makeActor(spec) {
    return {
      ...spec,
      dir: spec.dir ?? 0,
      action: "idle",
      frame: 0,
      animT: 0,
      vx: 0,
      vy: 0,
      dest: null,
      mode: "idle",
      idleUntil: rand(4, 10),
      idleKind: "stand",
      talkId: null,
      bounceT: 0,
      passTimer: 0,
    };
  }

  const player = makeActor({
    id: "noah",
    name: "諾亞",
    kind: "player",
    sheet: "noah",
    x: 530,
    y: 880,
    speed: 150,
    dir: 4,
  });

  const npcs = [
    makeActor({ id: "honey", name: "蜂蜜", kind: "npc", sheet: "honey", x: 400, y: 790, speed: 128, dir: 6 }),
    makeActor({ id: "cocoa", name: "苦可", kind: "npc", sheet: "cocoa", x: 575, y: 755, speed: 124, dir: 2 }),
    makeActor({ id: "frost", name: "糖霜", kind: "npc", sheet: "frost", x: 760, y: 805, speed: 120, dir: 6 }),
    makeActor({ id: "lili", name: "力力", kind: "npc", sheet: "lili", x: 910, y: 835, speed: 132, dir: 2 }),
  ];

  const actors = [player, ...npcs];

  function othersOf(actor) {
    return actors.filter((a) => a !== actor);
  }

  function occupied(x, y, self, minDist = MIN_DIST) {
    return othersOf(self).some((o) => Math.hypot(o.x - x, o.y - y) < minDist);
  }

  function randomFreeSpot(self, minDist = MIN_DIST + 8) {
    for (let i = 0; i < 40; i++) {
      const x = rand(340, 1040);
      const y = rand(720, 920);
      const [cx, cy] = clampToQuad(x, y);
      if (!occupied(cx, cy, self, minDist)) return { x: cx, y: cy };
    }
    return { x: self.x, y: self.y };
  }

  function nearbyFreeSpot(self, tx, ty) {
    const [cx, cy] = clampToQuad(tx, ty);
    if (!occupied(cx, cy, self)) return { x: cx, y: cy };
    for (let r = 40; r <= 180; r += 20) {
      for (let k = 0; k < 12; k++) {
        const a = (Math.PI * 2 * k) / 12;
        const [nx, ny] = clampToQuad(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        if (!occupied(nx, ny, self)) return { x: nx, y: ny };
      }
    }
    return randomFreeSpot(self);
  }

  function standBeside(walker, target) {
    const base = Math.atan2(walker.y - target.y, walker.x - target.x);
    const want = 116;
    for (let i = 0; i < 24; i++) {
      const ang = base + (i % 2 === 0 ? 1 : -1) * Math.floor(i / 2) * 0.28;
      const [x, y] = clampToQuad(target.x + Math.cos(ang) * want, target.y + Math.sin(ang) * want);
      const d = Math.hypot(x - target.x, y - target.y);
      const blocked = othersOf(walker).some((o) => o !== target && Math.hypot(o.x - x, o.y - y) < MIN_DIST + 6);
      if (d >= TALK_MIN && d <= TALK_MAX && !blocked) {
        return { x, y };
      }
    }
    return nearbyFreeSpot(walker, target.x + Math.cos(base) * 116, target.y + Math.sin(base) * 116);
  }

  function tooCloseAfterMove(actor, nx, ny) {
    for (const other of othersOf(actor)) {
      const nextD = Math.hypot(nx - other.x, ny - other.y);
      const curD = Math.hypot(actor.x - other.x, actor.y - other.y);
      if (nextD < MIN_DIST && nextD <= curD + 0.2) return true;
    }
    return false;
  }

  function tryStep(actor, nx, ny) {
    [nx, ny] = clampToQuad(nx, ny);
    if (!tooCloseAfterMove(actor, nx, ny)) {
      actor.x = nx;
      actor.y = ny;
      return true;
    }
    const slides = [
      [nx, actor.y],
      [actor.x, ny],
      [actor.x + (nx - actor.x) * 0.4, actor.y + (ny - actor.y) * 0.4],
    ];
    for (const [sx, sy] of slides) {
      const [cx, cy] = clampToQuad(sx, sy);
      if (!tooCloseAfterMove(actor, cx, cy)) {
        actor.x = cx;
        actor.y = cy;
        return true;
      }
    }
    return false;
  }

  function separateAll() {
    for (let iter = 0; iter < 6; iter++) {
      for (let i = 0; i < actors.length; i++) {
        for (let j = i + 1; j < actors.length; j++) {
          const a = actors[i];
          const b = actors[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d = Math.hypot(dx, dy) || 0.001;
          if (d >= MIN_DIST) continue;
          const push = (MIN_DIST - d) / 2 + 0.4;
          const nx = dx / d;
          const ny = dy / d;
          const [ax, ay] = clampToQuad(a.x + nx * push, a.y + ny * push);
          const [bx, by] = clampToQuad(b.x - nx * push, b.y - ny * push);
          a.x = ax; a.y = ay;
          b.x = bx; b.y = by;
        }
      }
    }
  }

  function blockerToward(actor, tx, ty) {
    const dx = tx - actor.x;
    const dy = ty - actor.y;
    const len = Math.hypot(dx, dy) || 1;
    let best = null;
    let bestD = Infinity;
    for (const other of othersOf(actor)) {
      const ox = other.x - actor.x;
      const oy = other.y - actor.y;
      const along = (ox * dx + oy * dy) / len;
      if (along < 8 || along > len + 20) continue;
      const distLine = Math.abs(ox * dy - oy * dx) / len;
      const d = Math.hypot(ox, oy);
      if (distLine < MIN_DIST + 8 && d < bestD) {
        best = other;
        bestD = d;
      }
    }
    return best;
  }

  function sideWaypoint(actor, blocker, tx, ty) {
    const ang = Math.atan2(ty - actor.y, tx - actor.x);
    const options = [Math.PI / 2, -Math.PI / 2, Math.PI / 2 + 0.5, -Math.PI / 2 - 0.5];
    let best = null;
    let bestScore = Infinity;
    for (const off of options) {
      const [x, y] = clampToQuad(blocker.x + Math.cos(ang + off) * 130, blocker.y + Math.sin(ang + off) * 130);
      if (occupied(x, y, actor, MIN_DIST)) continue;
      const score = Math.hypot(x - tx, y - ty) + Math.hypot(x - actor.x, y - actor.y) * 0.25;
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
    return best;
  }

  function moveToward(actor, tx, ty, dt) {
    if (actor.waypoint && Math.hypot(actor.waypoint.x - actor.x, actor.waypoint.y - actor.y) < 10) {
      actor.waypoint = null;
    }
    const gx = actor.waypoint ? actor.waypoint.x : tx;
    const gy = actor.waypoint ? actor.waypoint.y : ty;
    const dx = gx - actor.x;
    const dy = gy - actor.y;
    const d = Math.hypot(dx, dy);
    if (!actor.waypoint && Math.hypot(tx - actor.x, ty - actor.y) < 4) {
      actor.action = "idle";
      actor.vx = 0;
      actor.vy = 0;
      actor.stuckT = 0;
      return true;
    }
    const step = Math.min(Math.max(d, 0.001), actor.speed * dt);
    const baseAng = Math.atan2(dy, dx);
    actor.dir = facingDir(tx - actor.x, ty - actor.y);
    let moved = tryStep(actor, actor.x + Math.cos(baseAng) * step, actor.y + Math.sin(baseAng) * step);
    if (!moved) {
      const blocker = blockerToward(actor, gx, gy);
      if (blocker) actor.waypoint = sideWaypoint(actor, blocker, tx, ty);
      const angles = [0.7, -0.7, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4];
      for (const da of angles) {
        const ang = baseAng + da;
        if (tryStep(actor, actor.x + Math.cos(ang) * step, actor.y + Math.sin(ang) * step)) {
          moved = true;
          actor.dir = facingDir(Math.cos(ang), Math.sin(ang));
          break;
        }
      }
    }
    actor.action = actor.sheet === "lili" ? "idle" : (moved ? "walk" : "idle");
    if (moved) actor.bounceT += dt;
    const remain = Math.hypot(tx - actor.x, ty - actor.y);
    if (actor.lastRemain == null || remain < actor.lastRemain - 0.4) actor.stuckT = 0;
    else actor.stuckT = (actor.stuckT || 0) + dt;
    actor.lastRemain = remain;
    return false;
  }

  function lookAt(actor, tx, ty) {
    actor.dir = facingDir(tx - actor.x, ty - actor.y);
  }

  function npcById(id) {
    return npcs.find((n) => n.id === id);
  }

  function busy(npc) {
    return npc.mode === "seek" || npc.mode === "talk" || npc.mode === "leave";
  }

  function nextLineIndex(prefer) {
    if (prefer && prefer.length) {
      const idx = prefer[lineCursor % prefer.length];
      lineCursor += 1;
      return idx;
    }
    const idx = lineCursor % LINES.length;
    lineCursor += 1;
    return idx;
  }

  function buildScript(a, b) {
    const count = 2 + Math.floor(Math.random() * 3);
    const script = [];
    let speaker = a;
    for (let i = 0; i < count; i++) {
      const who = speaker;
      let line;
      if (i === 0) line = LINES[nextLineIndex(PERSONA_LINES[who.id])];
      else if (i % 2 === 1) line = LINES[nextLineIndex(REACT_LINES)];
      else line = LINES[nextLineIndex(PERSONA_LINES[who.id])];
      script.push({ speakerId: who.id, text: line, dur: lineDuration(line) });
      speaker = speaker === a ? b : a;
    }
    return script;
  }

  function startTalk() {
    if (talks.length >= 2) return false;
    const free = npcs.filter((n) => !busy(n));
    if (free.length < 2) return false;
    let a = free[0];
    let b = free[1];
    let best = Infinity;
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        const d = dist(free[i], free[j]);
        if (d < best) {
          best = d;
          a = free[i];
          b = free[j];
        }
      }
    }
    if (Math.random() < 0.5) {
      const tmp = a; a = b; b = tmp;
    }
    const talk = {
      id: talks.length + "-" + performance.now(),
      a: a.id,
      b: b.id,
      phase: "seek",
      script: null,
      line: 0,
      timer: 0,
      bubble: null,
      seekT: 0,
    };
    a.mode = "seek";
    a.talkId = talk.id;
    a.dest = standBeside(a, b);
    a.stuckT = 0;
    b.mode = "talk";
    b.talkId = talk.id;
    b.dest = null;
    b.action = "idle";
    talks.push(talk);
    return true;
  }

  function finishTalk(talk) {
    const a = npcById(talk.a);
    const b = npcById(talk.b);
    for (const n of [a, b]) {
      n.mode = "leave";
      n.talkId = null;
      n.dest = randomFreeSpot(n);
      n.idleUntil = rand(4, 10);
    }
    talks = talks.filter((t) => t !== talk);
    nextTalkAt = rand(1.2, 3.5);
  }

  function updateTalks(dt) {
    for (const talk of talks.slice()) {
      const a = npcById(talk.a);
      const b = npcById(talk.b);
      if (talk.phase === "seek") {
        talk.seekT += dt;
        lookAt(b, a.x, a.y);
        if (!a.dest || (a.stuckT || 0) > 0.8) {
          a.dest = standBeside(a, b);
          a.stuckT = 0;
        }
        const arrived = a.dest ? moveToward(a, a.dest.x, a.dest.y, dt) : true;
        const d = dist(a, b);
        if (talk.seekT > 9) {
          finishTalk(talk);
          continue;
        }
        if (d >= TALK_MIN && d <= TALK_MAX) {
          a.action = "idle";
          b.action = "idle";
          a.mode = "talk";
          a.dest = null;
          lookAt(a, b.x, b.y);
          lookAt(b, a.x, a.y);
          talk.phase = "chat";
          talk.script = buildScript(a, b);
          talk.line = 0;
          talk.timer = talk.script[0].dur;
          talk.bubble = talk.script[0];
        } else if (arrived || d < TALK_MIN) {
          a.dest = standBeside(a, b);
        } else if (!a.dest || Math.hypot(a.dest.x - b.x, a.dest.y - b.y) < TALK_MIN || Math.hypot(a.dest.x - b.x, a.dest.y - b.y) > TALK_MAX) {
          a.dest = standBeside(a, b);
        }
      } else if (talk.phase === "chat") {
        const d = dist(a, b);
        if (d < TALK_MIN || d > TALK_MAX) {
          const spot = standBeside(a, b);
          moveToward(a, spot.x, spot.y, dt);
        }
        lookAt(a, b.x, b.y);
        lookAt(b, a.x, a.y);
        if (d >= TALK_MIN && d <= TALK_MAX) {
          a.action = "idle";
          b.action = "idle";
        }
        talk.timer -= dt;
        if (talk.timer <= 0) {
          talk.line += 1;
          if (talk.line >= talk.script.length) {
            talk.bubble = null;
            finishTalk(talk);
          } else {
            talk.bubble = talk.script[talk.line];
            talk.timer = talk.bubble.dur;
          }
        }
      }
    }
  }

  function updateNpcIdle(npc, dt) {
    if (npc.mode === "leave") {
      if ((npc.stuckT || 0) > 1.1) {
        npc.dest = randomFreeSpot(npc);
        npc.stuckT = 0;
      }
      if (!npc.dest || moveToward(npc, npc.dest.x, npc.dest.y, dt)) {
        npc.mode = "idle";
        npc.dest = null;
        npc.action = "idle";
        npc.idleUntil = rand(4, 10);
      }
      return;
    }
    if (npc.mode !== "idle") return;
    npc.idleUntil -= dt;
    if (npc.dest) {
      if (moveToward(npc, npc.dest.x, npc.dest.y, dt)) {
        npc.dest = null;
        npc.action = "idle";
        if (npc.idleKind === "moon") lookAt(npc, MOON.x, MOON.y);
        if (npc.idleKind === "cake") lookAt(npc, CAKE.x, CAKE.y);
      }
      return;
    }
    npc.action = "idle";
    if (npc.idleKind === "moon") lookAt(npc, MOON.x, MOON.y);
    if (npc.idleKind === "cake") lookAt(npc, CAKE.x, CAKE.y);
    if (npc.idleUntil <= 0) {
      npc.idleUntil = rand(4, 10);
      npc.idleKind = pick(["stand", "moon", "cake", "pace", "pace"]);
      if (npc.idleKind === "pace") npc.dest = randomFreeSpot(npc);
      else if (npc.idleKind === "moon") lookAt(npc, MOON.x, MOON.y);
      else if (npc.idleKind === "cake") lookAt(npc, CAKE.x, CAKE.y);
      else npc.dir = pick([0, 1, 2, 6, 7]);
    }
  }

  function updatePlayer(dt) {
    let dx = 0;
    let dy = 0;
    if (keys.has("ArrowLeft") || keys.has("a") || keys.has("A")) dx -= 1;
    if (keys.has("ArrowRight") || keys.has("d") || keys.has("D")) dx += 1;
    if (keys.has("ArrowUp") || keys.has("w") || keys.has("W")) dy -= 1;
    if (keys.has("ArrowDown") || keys.has("s") || keys.has("S")) dy += 1;
    if (dx || dy) {
      clickTarget = null;
      const len = Math.hypot(dx, dy);
      const nx = player.x + (dx / len) * player.speed * dt;
      const ny = player.y + (dy / len) * player.speed * dt;
      player.dir = facingDir(dx, dy);
      player.action = tryStep(player, nx, ny) ? "walk" : "idle";
    } else if (clickTarget) {
      if (moveToward(player, clickTarget.x, clickTarget.y, dt)) {
        clickTarget = null;
        player.action = "idle";
      }
    } else {
      player.action = "idle";
    }
  }

  function updateAnim(actor, dt) {
    const meta = sheets[actor.sheet].meta;
    const actionName = actor.sheet === "lili" ? "idle" : actor.action;
    const action = meta.actions[actionName] || meta.actions.idle;
    const delay = (action.delay || 100) / 1000;
    actor.animT += dt;
    const frames = action.dirs[actor.dir] || action.dirs[0];
    const count = frames.length;
    if (actor.animT >= delay) {
      actor.animT -= delay;
      actor.frame = (actor.frame + 1) % count;
    }
    if (actor.frame >= count) actor.frame = 0;
  }

  function frameIndex(actor) {
    const meta = sheets[actor.sheet].meta;
    const actionName = actor.sheet === "lili" ? "idle" : actor.action;
    const action = meta.actions[actionName] || meta.actions.idle;
    const frames = action.dirs[actor.dir] || action.dirs[0];
    const entry = frames[actor.frame % frames.length];
    if (actor.sheet === "lili") return entry;
    return Array.isArray(entry) ? entry[0] : entry;
  }

  function spriteHeight(actor) {
    const meta = sheets[actor.sheet].meta;
    const fi = frameIndex(actor);
    return meta.frames[fi][3] * SCALE;
  }

  function drawShadow(actor) {
    ctx.save();
    ctx.fillStyle = "rgba(150, 118, 186, 0.38)";
    ctx.beginPath();
    ctx.ellipse(actor.x, actor.y + 4, actor.sheet === "lili" ? 34 : 26, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawActor(actor) {
    const sheet = sheets[actor.sheet];
    const fi = frameIndex(actor);
    const fr = sheet.meta.frames[fi];
    const [sx, sy, sw, sh, ax, ay] = fr;
    let bounce = 0;
    if (actor.sheet === "lili" && actor.dest && actor.mode !== "talk") {
      bounce = Math.sin(actor.bounceT * 10) * 5;
    }
    ctx.drawImage(
      sheet.canvas,
      sx, sy, sw, sh,
      Math.round(actor.x - ax * SCALE),
      Math.round(actor.y - ay * SCALE + bounce),
      sw * SCALE,
      sh * SCALE
    );
  }

  function measureBubble(text) {
    const lines = wrapLine(text);
    ctx.font = FONT;
    let tw = 0;
    for (const line of lines) tw = Math.max(tw, ctx.measureText(line).width);
    const padX = 18;
    const padY = 12;
    const lineH = 30;
    return {
      lines,
      w: Math.ceil(tw + padX * 2),
      h: padY * 2 + lines.length * lineH,
      padX,
      padY,
      lineH,
    };
  }

  function rectsOverlap(a, b, gap = 8) {
    return !(a.x + a.w + gap < b.x || b.x + b.w + gap < a.x || a.y + a.h + gap < b.y || b.y + b.h + gap < a.y);
  }

  function layoutBubbles(active) {
    const placed = [];
    for (const item of active) {
      const speaker = npcById(item.speakerId);
      const m = measureBubble(item.text);
      let x = speaker.x - m.w / 2;
      let y = speaker.y - spriteHeight(speaker) - m.h - 28;
      const tries = [
        [0, 0], [0, -36], [0, -72], [-70, 0], [70, 0], [-70, -36], [70, -36],
        [0, 40], [-110, -20], [110, -20], [0, -110],
      ];
      let chosen = null;
      for (const [ox, oy] of tries) {
        let nx = x + ox;
        let ny = y + oy;
        nx = Math.max(8, Math.min(W - m.w - 8, nx));
        ny = Math.max(8, Math.min(H - m.h - 8, ny));
        const rect = { x: nx, y: ny, w: m.w, h: m.h };
        if (!placed.some((p) => rectsOverlap(rect, p))) {
          chosen = rect;
          break;
        }
      }
      if (!chosen) {
        chosen = {
          x: Math.max(8, Math.min(W - m.w - 8, x)),
          y: Math.max(8, Math.min(H - m.h - 8, y - placed.length * 20)),
          w: m.w,
          h: m.h,
        };
      }
      placed.push({ ...chosen, speaker, ...m, text: item.text });
    }
    return placed;
  }

  function drawBubble(b) {
    const r = 16;
    ctx.save();
    ctx.fillStyle = "#fffbf8";
    ctx.strokeStyle = "#a77bbd";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x + r, b.y);
    ctx.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, r);
    ctx.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, r);
    ctx.arcTo(b.x, b.y + b.h, b.x, b.y, r);
    ctx.arcTo(b.x, b.y, b.x + b.w, b.y, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const tailX = Math.max(b.x + 22, Math.min(b.x + b.w - 22, b.speaker.x));
    const tailTop = b.y + b.h - 1;
    const tipY = Math.min(H - 6, Math.max(tailTop + 16, b.speaker.y - spriteHeight(b.speaker) + 10));
    ctx.beginPath();
    ctx.moveTo(tailX - 11, tailTop);
    ctx.lineTo(b.speaker.x, tipY);
    ctx.lineTo(tailX + 11, tailTop);
    ctx.closePath();
    ctx.fillStyle = "#fffbf8";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tailX - 11, tailTop);
    ctx.lineTo(b.speaker.x, tipY);
    ctx.lineTo(tailX + 11, tailTop);
    ctx.strokeStyle = "#a77bbd";
    ctx.stroke();
    ctx.fillStyle = "#fffbf8";
    ctx.fillRect(tailX - 10, tailTop - 3, 20, 6);

    ctx.fillStyle = "#5b3a63";
    ctx.font = FONT;
    ctx.textBaseline = "top";
    b.lines.forEach((line, i) => {
      ctx.fillText(line, b.x + b.padX, b.y + b.padY + i * b.lineH);
    });
    ctx.restore();
  }

  function drawCake() {
    const h = Math.round(CAKE.w * cakeImg.height / cakeImg.width);
    ctx.drawImage(cakeImg, Math.round(CAKE.x - CAKE.w / 2), Math.round(CAKE.y - h), CAKE.w, h);
  }

  function layoutCanvas() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const portrait = vh > vw;
    if (portrait) {
      const scale = vh / H;
      canvas.style.width = `${W * scale}px`;
      canvas.style.height = `${H * scale}px`;
      canvas.style.top = "0px";
      const viewW = vw / scale;
      let camX = player.x - viewW / 2;
      camX = Math.max(0, Math.min(W - viewW, camX));
      canvas.style.left = `${-camX * scale}px`;
    } else {
      const scale = Math.min(vw / W, vh / H);
      const dw = W * scale;
      const dh = H * scale;
      canvas.style.width = `${dw}px`;
      canvas.style.height = `${dh}px`;
      canvas.style.left = `${(vw - dw) / 2}px`;
      canvas.style.top = `${(vh - dh) / 2}px`;
    }
  }

  function canvasPoint(ev) {
    const rect = canvas.getBoundingClientRect();
    const src = ev.changedTouches ? ev.changedTouches[0] : ev;
    return {
      x: ((src.clientX - rect.left) / rect.width) * W,
      y: ((src.clientY - rect.top) / rect.height) * H,
    };
  }

  function onPointer(ev) {
    if (ev.target === bgmBtn) return;
    const p = canvasPoint(ev);
    const [x, y] = clampToQuad(p.x, p.y);
    clickTarget = nearbyFreeSpot(player, x, y);
  }

  function update(dt) {
    updatePlayer(dt);
    updateTalks(dt);
    for (const npc of npcs) updateNpcIdle(npc, dt);
    separateAll();
    for (const actor of actors) {
      const [x, y] = clampToQuad(actor.x, actor.y);
      actor.x = x;
      actor.y = y;
      updateAnim(actor, dt);
    }

    const speaking = talks.some((t) => t.bubble);
    if (speaking) silence = 0;
    else silence += dt;

    nextTalkAt -= dt;
    if (talks.length < 2 && (nextTalkAt <= 0 || silence > 4.5)) {
      if (startTalk()) nextTalkAt = rand(0.8, 2.2);
    }
    if (silence > 8 && talks.length < 2) startTalk();
  }

  function render() {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(bgImg, 0, 0, W, H);
    drawCake();
    const ordered = actors.slice().sort((a, b) => a.y - b.y);
    for (const actor of ordered) drawShadow(actor);
    for (const actor of ordered) drawActor(actor);
    const active = talks.map((t) => t.bubble).filter(Boolean);
    const bubbles = layoutBubbles(active);
    for (const b of bubbles) drawBubble(b);
  }

  function loop(ts) {
    if (!ready) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    update(dt);
    render();
    layoutCanvas();
    requestAnimationFrame(loop);
  }

  async function boot() {
    const loads = [
      loadImage(assets.bg).then((img) => { bgImg = img; }),
      loadImage(assets.cake).then((img) => { cakeImg = img; }),
      loadImage(assets.noah.img),
      loadImage(assets.noah.pal),
      loadImage(assets.rabbit.img),
      loadImage(assets.rabbit.pal),
      loadImage(assets.lili.img),
    ];
    const [, , noahImg, noahPalImg, rabbitImg, rabbitPalImg, liliImg] = await Promise.all(loads);
    const noahPal = readPalette(noahPalImg);
    const rabbitPal = readPalette(rabbitPalImg);
    sheets.noah = { canvas: colorizeSheet(noahImg, noahPal), meta: assets.noah.meta };
    sheets.honey = { canvas: colorizeSheet(rabbitImg, recolorPalette(rabbitPal, 42, 0.78, 0.02, 1.05)), meta: assets.rabbit.meta };
    sheets.cocoa = { canvas: colorizeSheet(rabbitImg, recolorPalette(rabbitPal, 22, 0.72, -0.08, 0.82)), meta: assets.rabbit.meta };
    sheets.frost = { canvas: colorizeSheet(rabbitImg, recolorPalette(rabbitPal, 168, 0.55, 0.04, 1.02)), meta: assets.rabbit.meta };
    sheets.lili = { canvas: liliImg, meta: assets.lili.meta };

    bgm = new Audio(assets.bgm);
    bgm.loop = true;
    bgm.muted = true;
    bgm.volume = 0.45;

    bgmBtn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      bgmOn = !bgmOn;
      bgm.muted = !bgmOn;
      if (bgmOn) {
        try { await bgm.play(); } catch (_) {}
        bgmBtn.textContent = "靜音";
      } else {
        bgm.pause();
        bgmBtn.textContent = "音樂";
      }
    });

    window.addEventListener("keydown", (e) => {
      keys.add(e.key);
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => keys.delete(e.key));
    canvas.addEventListener("pointerdown", onPointer);
    window.addEventListener("resize", layoutCanvas);

    ready = true;
    layoutCanvas();
    requestAnimationFrame(loop);
  }

  boot();
})();
