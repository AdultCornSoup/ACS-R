(() => {
  const W = 1672;
  const H = 941;
  const SCALE = 2;
  const MIN_DIST = 92;
  const TALK_MIN = 100;
  const TALK_MAX = 130;
  const HEAR_NPC = 240;
  const HEAR_PLAYER = 260;
  const NIGHT_LEN = 300;
  const QUAD = [
    [330, 700],
    [700, 700],
    [1090, 935],
    [300, 935],
  ];
  const CAKE = { x: 973, y: 655, w: 60 };
  const CAKE_SPOT = { x: 900, y: 860 };
  const MOON = { x: 430, y: 160 };
  const FONT = '24px "WenQuanYi Micro Hei", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
  const LINES = window.STREET_LINES;
  const ACTION_TEXT = {
    eat: "吃了蛋糕",
    give: "把蛋糕送給力力",
    frame: "藏起蛋糕並說是苦可拿的",
    alone: "力力吃了蛋糕",
  };

  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const bgmBtn = document.getElementById("bgmBtn");
  const cakePanel = document.getElementById("cakePanel");
  const replyPanel = document.getElementById("replyPanel");
  const talkHint = document.getElementById("talkHint");
  ctx.imageSmoothingEnabled = false;

  const params = new URLSearchParams(location.search);
  const SEED = Number(params.get("seed") || (Date.now() % 1000000000));
  const LOG = params.get("log") === "1";
  let rngState = SEED >>> 0;

  const keys = new Set();
  const assets = window.STREET_CORNER_ASSETS;
  const sheets = {};
  let cakeImg = null;
  let bgImg = null;
  let dawnImg = null;
  let bgm = null;
  let bgmOn = false;
  let ready = false;
  let lastTs = 0;
  let silence = 0;
  let clickTarget = null;
  let talks = [];
  let solos = [];
  let nextTalkAt = 1.2;
  let nightT = 0;
  let cakePresent = true;
  let truth = null;
  let eventAt = 0;
  let aloneAt = 52 + (SEED % 17);
  let aloneActor = null;
  let dawn = 0;
  let phase = "night";
  let farewell = null;
  let debugOn = false;
  let chat = null;
  let cakeMenu = false;
  let maxSilence = 0;
  let minPair = 999;
  let closeSince = {};
  const spokenAt = new Map();
  const beliefs = { honey: null, cocoa: null, lili: null, frost: null };
  const stance = { honey: null, cocoa: null, lili: null, frost: null };
  const denySpread = { honey: false, cocoa: false, lili: false, frost: false };
  const logLines = [];

  function random() {
    rngState |= 0;
    rngState = (rngState + 0x6D2B79F5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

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
    return a + random() * (b - a);
  }

  function pick(arr) {
    return arr[Math.floor(random() * arr.length)];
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
      dest: null,
      mode: "idle",
      idleUntil: rand(4, 10),
      idleKind: "stand",
      talkId: null,
      bounceT: 0,
      stuckT: 0,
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
    makeActor({ id: "frost", name: "糖霜", kind: "npc", sheet: "frost", x: 840, y: 760, speed: 120, dir: 5 }),
    makeActor({ id: "lili", name: "力力", kind: "npc", sheet: "lili", x: 1000, y: 800, speed: 132, dir: 2 }),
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
      if (d >= TALK_MIN && d <= TALK_MAX && !blocked) return { x, y };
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

  function actorById(id) {
    return actors.find((a) => a.id === id);
  }

  function busy(npc) {
    return npc.mode === "seek" || npc.mode === "talk" || npc.mode === "leave" || npc.mode === "chat" || npc.mode === "act" || npc.mode === "farewell";
  }

  const reservedLines = new Set();

  function freshLine(options) {
    const open = options.filter((line) => !reservedLines.has(line) && nightT - (spokenAt.get(line) ?? -999) >= 90);
    if (!open.length) return null;
    const chosen = pick(open);
    reservedLines.add(chosen);
    return chosen;
  }

  function anyFresh(groups) {
    for (const group of groups) {
      const line = freshLine(group);
      if (line) return line;
    }
    return null;
  }

  function remember(speakerId, text, kind) {
    spokenAt.set(text, nightT);
    reservedLines.delete(text);
    const belief = beliefs[speakerId] || null;
    logLines.push({
      t: Number(nightT.toFixed(2)),
      speakerId,
      text,
      kind,
      seed: SEED,
      knew: !!belief,
      outcome: belief ? belief.outcome : null,
      level: belief ? belief.level : null,
    });
  }

  function saySolo(speakerId, text, kind) {
    const line = text;
    spokenAt.set(line, nightT);
    solos.push({ speakerId, text: line, timer: lineDuration(line), kind });
    remember(speakerId, line, kind);
    silence = 0;
  }

  function canSee(npc, ex, ey) {
    const d = Math.hypot(npc.x - ex, npc.y - ey);
    if (d > 360) return false;
    if (d < 180) return true;
    const want = facingDir(ex - npc.x, ey - npc.y);
    const diff = Math.min(Math.abs(npc.dir - want), 8 - Math.abs(npc.dir - want));
    return diff <= 2;
  }

  function setBelief(id, belief) {
    beliefs[id] = belief;
  }

  function witnessEvent(outcome, actorName, ex, ey) {
    truth = { outcome, actor: actorName };
    eventAt = nightT;
    cakePresent = false;
    cakeMenu = false;
    cakePanel.hidden = true;
    for (const npc of npcs) {
      if (npc.id === actorName || canSee(npc, ex, ey)) {
        setBelief(npc.id, {
          outcome,
          actor: actorName,
          action: ACTION_TEXT[outcome],
          level: 0,
          source: "親眼",
          trust: 1,
          hops: 0,
        });
      }
    }
    if (outcome === "alone") {
      setBelief("lili", {
        outcome, actor: "lili", action: ACTION_TEXT.alone, level: 0, source: "親眼", trust: 1, hops: 0,
      });
    }
  }

  function spokenLevel(speaker, belief) {
    let level = belief.level;
    if (belief.hops > 0 || belief.source !== "親眼") {
      if (speaker.id === "honey") level = Math.min(3, level + 1);
      else if (speaker.id === "lili" && random() < 0.55) level = Math.min(3, level + 1);
      else if (speaker.id === "cocoa" && random() < 0.35) level = Math.min(3, level + 1);
    }
    return level;
  }

  function gossipLine(speaker, belief) {
    if (denySpread[speaker.id] && belief.outcome !== "alone" && random() < 0.7) {
      const denyText = freshLine(LINES.denySpread[speaker.id]);
      if (denyText) {
        denySpread[speaker.id] = false;
        return { text: denyText, level: belief.level, outcome: belief.outcome };
      }
    }
    const level = spokenLevel(speaker, belief);
    const pools = [];
    for (let lv = level; lv >= 0; lv--) pools.push(LINES.gossip[speaker.id][belief.outcome][lv]);
    const text = anyFresh(pools);
    if (!text) return null;
    if (speaker.id === "honey") belief.level = Math.max(belief.level, level);
    return { text, level, outcome: belief.outcome };
  }

  function hearVersion(listener, speaker, heard) {
    if (!heard) return "none";
    const mine = beliefs[listener.id];
    if (mine && mine.outcome !== heard.outcome) return "argue";
    let doubt = listener.id === "cocoa" ? 0.34 : listener.id === "frost" ? 0.2 : 0.14;
    if (speaker && beliefs[speaker.id] && beliefs[speaker.id].trust < 0.45) doubt += 0.2;
    if (random() < doubt) return "doubt";
    const nextTrust = Math.max(0.35, (speaker && beliefs[speaker.id] ? beliefs[speaker.id].trust : 0.7) - 0.05);
    if (!mine || heard.level >= mine.level || mine.trust < nextTrust) {
      setBelief(listener.id, {
        outcome: heard.outcome,
        actor: heard.outcome === "alone" ? "lili" : (heard.outcome === "frame" && heard.level >= 1 ? "cocoa" : "noah"),
        action: ACTION_TEXT[heard.outcome],
        level: heard.level,
        source: speaker ? speaker.name : "聽說",
        trust: nextTrust,
        hops: (speaker && beliefs[speaker.id] ? beliefs[speaker.id].hops : 0) + 1,
      });
    }
    return "hear";
  }

  function pushFresh(script, speaker, pool, kind, dur) {
    const text = freshLine(pool);
    if (!text) return false;
    script.push({ speakerId: speaker.id, text, dur: dur || lineDuration(text), kind });
    return true;
  }

  function buildScript(a, b) {
    const script = [];
    const ba = beliefs[a.id];
    const bb = beliefs[b.id];
    if (ba && bb && ba.outcome !== bb.outcome) {
      pushFresh(script, a, LINES.argue[a.id], "argue", 2.6);
      pushFresh(script, b, LINES.argue[b.id], "argue", 2.6);
      const winner = ba.trust >= bb.trust ? a : b;
      const loser = winner === a ? b : a;
      const said = gossipLine(winner, beliefs[winner.id]);
      if (said) {
        script.push({ speakerId: winner.id, text: said.text, dur: lineDuration(said.text), kind: "gossip", heard: said });
        hearVersion(loser, winner, said);
        pushFresh(script, loser, LINES.hear[loser.id], "react", 2.6);
      }
    } else {
      const teller = ba && (!bb || ba.level >= (bb.level || 0)) ? a : (bb ? b : null);
      if (teller) {
        const listener = teller === a ? b : a;
        const said = gossipLine(teller, beliefs[teller.id]);
        if (said) {
          script.push({ speakerId: teller.id, text: said.text, dur: lineDuration(said.text), kind: "gossip", heard: said });
          const result = hearVersion(listener, teller, said);
          if (result === "doubt") pushFresh(script, listener, LINES.doubt[listener.id], "doubt", 2.7);
          else if (result === "argue") pushFresh(script, listener, LINES.argue[listener.id], "argue", 2.7);
          else pushFresh(script, listener, LINES.hear[listener.id], "react", 2.6);
          if (random() < 0.55 && beliefs[listener.id]) {
            const said2 = gossipLine(listener, beliefs[listener.id]);
            if (said2) script.push({ speakerId: listener.id, text: said2.text, dur: lineDuration(said2.text), kind: "gossip", heard: said2 });
          }
        }
      } else {
        const count = 2 + Math.floor(random() * 3);
        let speaker = a;
        for (let i = 0; i < count; i++) {
          pushFresh(script, speaker, LINES.idle[speaker.id], "idle");
          speaker = speaker === a ? b : a;
        }
      }
    }
    if (!script.length) {
      pushFresh(script, a, LINES.idle[a.id], "idle");
      pushFresh(script, b, LINES.idle[b.id], "idle");
    }
    return script;
  }

  function choosePair(free) {
    const know = free.filter((n) => beliefs[n.id]);
    const unknown = free.filter((n) => !beliefs[n.id]);
    if (truth && know.length && unknown.length) {
      let best = null;
      let bestD = Infinity;
      for (const a of know) {
        for (const b of unknown) {
          const d = dist(a, b);
          if (d < bestD) {
            bestD = d;
            best = [a, b];
          }
        }
      }
      if (best) return best;
    }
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
    return random() < 0.5 ? [a, b] : [b, a];
  }

  function startTalk() {
    if (phase !== "night" || talks.length >= 2 || chat || cakeMenu) return false;
    const free = npcs.filter((n) => !busy(n));
    if (free.length < 2) return false;
    const [a, b] = choosePair(free);
    const talk = {
      id: talks.length + "-" + nightT,
      a: a.id,
      b: b.id,
      phase: "seek",
      script: null,
      line: 0,
      timer: 0,
      bubble: null,
      seekT: 0,
      awkward: false,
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
      if (!n) continue;
      n.mode = "leave";
      n.talkId = null;
      n.dest = randomFreeSpot(n);
      n.idleUntil = rand(4, 10);
      n.leaveT = 0;
    }
    if (talk.script) {
      for (const line of talk.script) reservedLines.delete(line.text);
    }
    talks = talks.filter((t) => t !== talk);
    nextTalkAt = rand(1.2, 3.2);
  }

  function talkIsBadmouth(talk) {
    if (!talk.script) return false;
    return talk.script.some((line) => line.kind === "gossip" && line.heard && line.heard.outcome !== "give" && line.heard.outcome !== "alone");
  }

  function overhear(talk) {
    if (!talk.bubble || talk.bubble.kind !== "gossip" || !talk.bubble.heard) return;
    const speaker = npcById(talk.bubble.speakerId);
    for (const npc of npcs) {
      if (npc.id === talk.a || npc.id === talk.b) continue;
      if (dist(npc, speaker) <= HEAR_NPC) hearVersion(npc, speaker, talk.bubble.heard);
    }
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
        if (talk.seekT > 6.5) {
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
          if (!talk.script.length) {
            finishTalk(talk);
            continue;
          }
          talk.line = 0;
          talk.timer = talk.script[0].dur;
          talk.bubble = talk.script[0];
          remember(talk.bubble.speakerId, talk.bubble.text, talk.bubble.kind);
          overhear(talk);
        } else if (arrived || d < TALK_MIN) {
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
        if (!talk.awkward && talkIsBadmouth(talk) && (dist(player, a) < 90 || dist(player, b) < 90)) {
          talk.awkward = true;
          const who = dist(player, a) < dist(player, b) ? a : b;
          const awkward = freshLine(LINES.awkward[who.id]) || LINES.awkward[who.id][0];
          talk.bubble = { speakerId: who.id, text: awkward, dur: 2.5, kind: "awkward" };
          talk.timer = 2.5;
          talk.line = talk.script.length;
          remember(who.id, talk.bubble.text, "awkward");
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
            remember(talk.bubble.speakerId, talk.bubble.text, talk.bubble.kind);
            overhear(talk);
          }
        }
      }
    }
  }

  function updateNpcIdle(npc, dt) {
    if (npc.mode === "leave") {
      npc.leaveT = (npc.leaveT || 0) + dt;
      if ((npc.stuckT || 0) > 1.1) {
        npc.dest = randomFreeSpot(npc);
        npc.stuckT = 0;
      }
      if (!npc.dest || moveToward(npc, npc.dest.x, npc.dest.y, dt) || npc.leaveT > 3.2) {
        npc.mode = "idle";
        npc.dest = null;
        npc.action = "idle";
        npc.idleUntil = rand(4, 10);
        npc.leaveT = 0;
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

  function nearestNpc(maxD) {
    let best = null;
    let bestD = maxD;
    for (const npc of npcs) {
      const d = dist(player, npc);
      if (d < bestD) {
        bestD = d;
        best = npc;
      }
    }
    return best;
  }

  function openChat(npc) {
    if (!npc || phase !== "night" || chat || cakeMenu) return;
    if (busy(npc) && npc.mode !== "idle" && npc.mode !== "leave") return;
    for (const talk of talks.slice()) {
      if (talk.a === npc.id || talk.b === npc.id) finishTalk(talk);
    }
    npc.mode = "chat";
    npc.dest = null;
    npc.action = "idle";
    lookAt(npc, player.x, player.y);
    lookAt(player, npc.x, npc.y);
    chat = { id: npc.id, stage: "speak", timer: 0 };
    if (beliefs[npc.id]) {
      const said = gossipLine(npc, beliefs[npc.id]);
      const text = said ? said.text : (freshLine(LINES.idle[npc.id]) || LINES.idle[npc.id][0]);
      saySolo(npc.id, text, said ? "player-gossip" : "idle");
      chat.timer = lineDuration(text);
      chat.stage = "wait-line";
      chat.needsReply = !!said;
    } else {
      const text = freshLine(LINES.unknownChat[npc.id]) || LINES.unknownChat[npc.id][0];
      saySolo(npc.id, text, "unknown");
      chat.timer = lineDuration(text);
      chat.stage = "wait-line";
      chat.needsReply = false;
    }
  }

  function closeChat() {
    if (!chat) return;
    const npc = npcById(chat.id);
    if (npc) {
      npc.mode = "leave";
      npc.dest = randomFreeSpot(npc);
    }
    chat = null;
    replyPanel.hidden = true;
  }

  function answerChat(kind) {
    if (!chat || chat.stage !== "reply") return;
    const npc = npcById(chat.id);
    const belief = beliefs[npc.id];
    if (belief) {
      if (kind === "admit") belief.trust = Math.min(1, belief.trust + 0.22);
      if (kind === "deny") {
        belief.trust = Math.max(0.15, belief.trust - 0.28);
        denySpread[npc.id] = true;
      }
      if (kind === "deflect") belief.trust = Math.max(0.2, belief.trust - 0.05);
    }
    stance[npc.id] = kind;
    const pool = kind === "admit" ? LINES.admitReact : kind === "deny" ? LINES.denyReact : LINES.deflectReact;
    const text = freshLine(pool[npc.id]) || pool[npc.id][0];
    saySolo(npc.id, text, "reply");
    replyPanel.hidden = true;
    chat.stage = "after";
    chat.timer = lineDuration(text);
  }

  function resolveCake(outcome) {
    if (!cakePresent || truth) return;
    const actorName = outcome === "alone" ? "lili" : "noah";
    const ex = outcome === "alone" ? npcById("lili").x : player.x;
    const ey = outcome === "alone" ? npcById("lili").y : player.y;
    witnessEvent(outcome, actorName, ex, ey);
    cakeMenu = false;
    cakePanel.hidden = true;
  }

  function updateCake(dt) {
    if (phase !== "night") return;
    if (cakePresent && !truth) {
      const near = Math.hypot(player.x - CAKE_SPOT.x, player.y - CAKE_SPOT.y) < 100;
      if (near && !chat) {
        cakeMenu = true;
        cakePanel.hidden = false;
      } else if (!near) {
        cakeMenu = false;
        cakePanel.hidden = true;
      }
      if (!cakeMenu && nightT >= aloneAt && !aloneActor) {
        const lili = npcById("lili");
        if (!busy(lili) || lili.mode === "idle" || lili.mode === "leave") {
          for (const talk of talks.slice()) {
            if (talk.a === "lili" || talk.b === "lili") finishTalk(talk);
          }
          aloneActor = lili;
          lili.mode = "act";
          lili.actT = 0;
          lili.dest = nearbyFreeSpot(lili, CAKE_SPOT.x, CAKE_SPOT.y);
        }
      }
      if (aloneActor) {
        aloneActor.actT = (aloneActor.actT || 0) + dt;
        lookAt(aloneActor, CAKE.x, CAKE.y);
        const arrived = aloneActor.dest ? moveToward(aloneActor, aloneActor.dest.x, aloneActor.dest.y, dt) : false;
        if ((arrived && aloneActor.actT > 0.6) || aloneActor.actT > 10) {
          lookAt(aloneActor, CAKE.x, CAKE.y);
          saySolo("lili", "這塊蛋糕看起來好好吃！", "alone");
          resolveCake("alone");
          aloneActor.mode = "leave";
          aloneActor.dest = randomFreeSpot(aloneActor);
          aloneActor = null;
        }
      }
    }
  }

  function updateOpening(dt) {
    const frost = npcById("frost");
    if (nightT < 3.4) {
      frost.mode = "idle";
      frost.dest = null;
      frost.action = "idle";
      lookAt(frost, CAKE.x, CAKE.y);
    }
    if (nightT < 1.2 && !spokenAt.has(LINES.open[0])) {
      const frost = npcById("frost");
      lookAt(frost, CAKE.x, CAKE.y);
      saySolo("frost", LINES.open[0], "open");
    }
    if (nightT > 3.4 && nightT < 3.4 + dt + 0.02 && !spokenAt.has(LINES.open[1])) {
      saySolo("frost", LINES.open[1], "open");
      const frost = npcById("frost");
      frost.mode = "leave";
      frost.dest = nearbyFreeSpot(frost, 700, 820);
    }
  }

  function startDawn() {
    phase = "dawn";
    cakeMenu = false;
    cakePanel.hidden = true;
    closeChat();
    for (const talk of talks.slice()) finishTalk(talk);
    solos = [];
    farewell = { index: 0, stage: "walk", timer: 0 };
    for (const npc of npcs) {
      npc.mode = "farewell";
      npc.dest = null;
    }
  }

  function updateDawn(dt) {
    dawn = Math.min(1, dawn + dt / 2.4);
    if (!farewell) return;
    const order = ["frost", "honey", "cocoa", "lili"];
    if (farewell.index >= order.length) {
      phase = "ended";
      return;
    }
    const npc = npcById(order[farewell.index]);
    if (farewell.stage === "walk") {
      const spot = standBeside(npc, player);
      npc.dest = spot;
      const arrived = moveToward(npc, spot.x, spot.y, dt) || dist(npc, player) <= 140;
      lookAt(npc, player.x, player.y);
      if (arrived || farewell.timer > 4.5) {
        const belief = beliefs[npc.id];
        const key = belief ? belief.outcome : "none";
        const text = LINES.farewell[npc.id][key];
        saySolo(npc.id, text, "farewell");
        farewell.stage = "speak";
        farewell.timer = lineDuration(text) + 0.4;
      } else {
        farewell.timer += dt;
      }
    } else if (farewell.stage === "speak") {
      lookAt(npc, player.x, player.y);
      farewell.timer -= dt;
      if (farewell.timer <= 0) {
        npc.mode = "leave";
        npc.dest = randomFreeSpot(npc);
        farewell.index += 1;
        farewell.stage = "walk";
        farewell.timer = 0;
      }
    }
  }

  function updatePlayer(dt) {
    if (chat && chat.stage === "reply") {
      player.action = "idle";
      return;
    }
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
    if (chat && dist(player, npcById(chat.id)) > 160) closeChat();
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
    if (actor.sheet === "lili" && (actor.dest || actor.action === "walk") && actor.mode !== "talk" && actor.mode !== "chat") {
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
      const speaker = actorById(item.speakerId);
      const heard = Math.hypot(player.x - speaker.x, player.y - speaker.y) <= HEAR_PLAYER;
      const shown = heard ? item.text : "……";
      const m = measureBubble(shown);
      let x = speaker.x - m.w / 2;
      let y = speaker.y - spriteHeight(speaker) - m.h - 28;
      const tries = [
        [0, 0], [0, -36], [0, -72], [-70, 0], [70, 0], [-70, -36], [70, -36],
        [0, 40], [-110, -20], [110, -20], [0, -110],
      ];
      let chosen = null;
      for (const [ox, oy] of tries) {
        let nx = Math.max(8, Math.min(W - m.w - 8, x + ox));
        let ny = Math.max(8, Math.min(H - m.h - 8, y + oy));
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
      placed.push({ ...chosen, speaker, ...m, text: shown });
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
    if (!cakePresent) return;
    const h = Math.round(CAKE.w * cakeImg.height / cakeImg.width);
    ctx.drawImage(cakeImg, Math.round(CAKE.x - CAKE.w / 2), Math.round(CAKE.y - h), CAKE.w, h);
  }

  function drawDebug() {
    if (!debugOn) return;
    ctx.save();
    ctx.font = '18px "WenQuanYi Micro Hei", "Noto Sans TC", sans-serif';
    ctx.fillStyle = "rgba(255,251,248,0.88)";
    ctx.strokeStyle = "#a77bbd";
    ctx.lineWidth = 2;
    ctx.fillRect(16, 16, 430, 132);
    ctx.strokeRect(16, 16, 430, 132);
    ctx.fillStyle = "#5b3a63";
    const ids = ["frost", "honey", "cocoa", "lili"];
    ids.forEach((id, i) => {
      const npc = npcById(id);
      const b = beliefs[id];
      const text = b ? `${npc.name}：${b.action}（程度${b.level}）` : `${npc.name}：不知道`;
      ctx.fillText(text, 28, 28 + i * 28);
    });
    ctx.restore();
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
    const hit = npcs.find((n) => Math.hypot(n.x - p.x, n.y - p.y) < 46);
    if (hit && dist(player, hit) < 130) {
      openChat(hit);
      return;
    }
    const [x, y] = clampToQuad(p.x, p.y);
    clickTarget = nearbyFreeSpot(player, x, y);
  }

  function trackMetrics(dt) {
    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const d = dist(actors[i], actors[j]);
        if (d < minPair) minPair = d;
        const key = actors[i].id + ":" + actors[j].id;
        if (d < 90) closeSince[key] = (closeSince[key] || 0) + dt;
        else closeSince[key] = 0;
      }
    }
  }

  function update(dt) {
    nightT += dt;
    if (phase === "night" && nightT >= NIGHT_LEN) startDawn();
    if (phase === "night") {
      updateOpening(dt);
      updateCake(dt);
      updatePlayer(dt);
      updateTalks(dt);
      for (const npc of npcs) {
        if (npc.mode === "act" || npc.mode === "chat" || npc.mode === "farewell") continue;
        updateNpcIdle(npc, dt);
      }
      if (chat) {
        const npc = npcById(chat.id);
        lookAt(npc, player.x, player.y);
        chat.timer -= dt;
        if (chat.stage === "wait-line" && chat.timer <= 0) {
          if (chat.needsReply) {
            chat.stage = "reply";
            replyPanel.hidden = false;
          } else closeChat();
        } else if (chat.stage === "after" && chat.timer <= 0) {
          closeChat();
        }
      }
      separateAll();
      const speaking = talks.some((t) => t.bubble) || solos.length > 0;
      if (speaking) silence = 0;
      else silence += dt;
      if (silence > maxSilence) maxSilence = silence;
      nextTalkAt -= dt;
      if (talks.length < 2 && (nextTalkAt <= 0 || silence > 4.5)) {
        if (startTalk()) nextTalkAt = rand(0.8, 2.2);
      }
      if (silence > 8 && talks.length < 2) startTalk();
      if (silence > 5.2 && !talks.some((t) => t.bubble) && !solos.length) {
        const free = npcs.find((n) => n.mode === "idle" || n.mode === "leave" || n.mode === "seek");
        if (free) {
          const text = freshLine(LINES.idle[free.id]) || freshLine(LINES.unknownChat[free.id]);
          if (text) saySolo(free.id, text, "idle");
        }
        if (silence > 8) {
          for (const talk of talks.slice()) {
            if (talk.phase === "seek" && talk.seekT > 3) finishTalk(talk);
          }
        }
      }
    } else {
      updatePlayer(dt);
      updateDawn(dt);
      if (phase === "dawn" && !solos.length && farewell && farewell.stage === "walk" && farewell.timer > 3.2) {
        const order = ["frost", "honey", "cocoa", "lili"];
        const npc = npcById(order[farewell.index]);
        if (npc) {
          const belief = beliefs[npc.id];
          const key = belief ? belief.outcome : "none";
          saySolo(npc.id, LINES.farewell[npc.id][key], "farewell");
          farewell.stage = "speak";
          farewell.timer = lineDuration(LINES.farewell[npc.id][key]) + 0.4;
        }
      }
      for (const npc of npcs) {
        if (npc.mode === "leave") updateNpcIdle(npc, dt);
      }
      separateAll();
    }

    for (const solo of solos) solo.timer -= dt;
    solos = solos.filter((s) => s.timer > 0);

    for (const actor of actors) {
      const [x, y] = clampToQuad(actor.x, actor.y);
      actor.x = x;
      actor.y = y;
      updateAnim(actor, dt);
    }
    trackMetrics(dt);

    const near = nearestNpc(130);
    talkHint.hidden = !(phase === "night" && near && !chat && !cakeMenu);
    if (LOG) {
      window.__night = {
        seed: SEED,
        nightT,
        phase,
        cakePresent,
        truth,
        beliefs,
        stance,
        logLines,
        maxSilence,
        minPair,
        closeSince,
        player: { x: player.x, y: player.y },
        actors: actors.map((a) => ({ id: a.id, x: a.x, y: a.y, dir: a.dir, mode: a.mode })),
        cakeMenu,
        chat,
      };
    }
  }

  function render() {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(bgImg, 0, 0, W, H);
    if (dawn > 0) {
      ctx.save();
      ctx.globalAlpha = dawn;
      ctx.drawImage(dawnImg, 0, 0, W, H);
      ctx.restore();
    }
    drawCake();
    const ordered = actors.slice().sort((a, b) => a.y - b.y);
    for (const actor of ordered) drawShadow(actor);
    for (const actor of ordered) drawActor(actor);
    const active = talks.map((t) => t.bubble).filter(Boolean).concat(solos);
    const bubbles = layoutBubbles(active);
    for (const b of bubbles) drawBubble(b);
    drawDebug();
  }

  const SIM = params.get("sim") === "1";

  function loop(ts) {
    if (!ready) return;
    if (SIM) {
      for (let i = 0; i < 30 && phase !== "ended"; i++) update(0.05);
      render();
      if (phase === "ended") window.__simDone = true;
      requestAnimationFrame(loop);
      return;
    }
    const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    update(dt);
    render();
    layoutCanvas();
    requestAnimationFrame(loop);
  }

  function tryInteract() {
    if (cakeMenu) return;
    const npc = nearestNpc(130);
    if (npc) openChat(npc);
  }

  async function boot() {
    const loads = [
      loadImage(assets.bg).then((img) => { bgImg = img; }),
      loadImage(assets.dawn).then((img) => { dawnImg = img; }),
      loadImage(assets.cake).then((img) => { cakeImg = img; }),
      loadImage(assets.noah.img),
      loadImage(assets.noah.pal),
      loadImage(assets.rabbit.img),
      loadImage(assets.rabbit.pal),
      loadImage(assets.lili.img),
    ];
    const [, , , noahImg, noahPalImg, rabbitImg, rabbitPalImg, liliImg] = await Promise.all(loads);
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

    cakePanel.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        resolveCake(btn.dataset.outcome);
      });
    });
    replyPanel.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        answerChat(btn.dataset.reply);
      });
    });

    window.addEventListener("keydown", (e) => {
      keys.add(e.key);
      if (e.key === "b" || e.key === "B") debugOn = !debugOn;
      if (e.key === "e" || e.key === "E" || e.key === " ") tryInteract();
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
