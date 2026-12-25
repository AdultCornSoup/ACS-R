// The looks of 二弟的閻魔刀 (standalone-enma.js has its rules):
//   dimensionSlash  次元斬: one single sweeping cut in front of the player, and
//                   cherry petals that drift down after it.
//   drawWrapMark    斬痕: rings of cuts that close around the body of an enemy that was hit.
//   zetsuOverlay    次元斬絕: the picture on screen itself cracks, breaks into
//                   pieces along the cuts and falls apart.
// Nothing here deals damage or changes a range or a time.

const PINK = 0xff5fa8, CYAN = 0x7ad7ff, PALE = 0xffd0e6, WHITE = 0xffffff;
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const easeOut = v => 1 - (1 - clamp(v)) ** 3;
const rnd = (a, b) => a + Math.random() * (b - a);

// ---- 次元斬 -------------------------------------------------------------------

export const SLASH = Object.freeze({
  ms: 1250,       // the whole effect: the last petal
  cut: 330,       // the cut itself is gone after this
  sweep: 120,     // the blade's way from one side to the other
  half: 1.57,     // radians to each side: the half-circle that is hit, never round the back
  width: .4,      // of the crescent at its thickest, as a share of the reach
  petals: 16,
});

// Thickness of the crescent, u from 0 (its tail) to 1 (the blade's tip): fullest close behind the tip.
export const crescent = u => Math.sin(Math.PI * clamp(u) ** 1.7);

// A ribbon along points, thick in the middle and pointed at both ends. depth(i): 0..1 of the width there.
export function ribbon(points, width, depth = () => 1) {
  const n = points.length - 1, left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const p = points[Math.max(0, i - 1)], q = points[Math.min(n, i + 1)];
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, w = width * Math.sin(Math.PI * i / n) ** .8 / 2 * depth(i);
    left.push(points[i].x - dy / d * w, points[i].y + dx / d * w);
    right.unshift(points[i].x + dy / d * w, points[i].y - dx / d * w);
  }
  return [...left, ...right];
}

// The effect of one swing for the engine's addFx, or null without its drawing classes.
export function dimensionSlash(game, x, y, angle, reach) {
  const { Container, Graphics } = game?._noahPixi ?? {};
  if (!Container || !Graphics || !game.fxLayer || typeof game.screenPos !== "function") return null;
  const g = new Graphics();
  game.fxLayer.addChild(g);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const at = (front, side, up) => game.screenPos(x + cos * front - sin * side, y + sin * front + cos * side, up);
  const way = Math.random() < .5 ? 1 : -1;
  // a point of the blade's way, k from -1 (where it starts, low) to 1 (where it ends, high)
  const on = (k, r) => at(Math.cos(k * SLASH.half) * r, Math.sin(k * SLASH.half) * r * way, 6 + reach * (.1 + .1 * k));
  // the part of the crescent between two shares of its thickness, measured from the edge
  const blade = (from, to, r, thick, a, b) => {
    const outer = [], inner = [], n = 32;
    for (let i = 0; i <= n; i++) {
      const u = i / n, k = from + (to - from) * u, w = thick * crescent(u), p = on(k, r - w * a), q = on(k, r - w * b);
      outer.push(p.x, p.y); inner.unshift(q.x, q.y);
    }
    return [...outer, ...inner];
  };
  const petals = Array.from({ length: SLASH.petals }, (_, i) => {
    const k = -1 + 2 * (i + Math.random()) / SLASH.petals, r = reach * rnd(.45, 1.05), t = k * SLASH.half;
    return { at: (k + 1) / 2 * SLASH.sweep + rnd(0, 60), front: Math.cos(t) * r, side: Math.sin(t) * r * way, up: reach * rnd(.35, .7),
      push: rnd(10, 34), sway: rnd(5, 12), phase: rnd(0, TAU), turn: rnd(3, 6) * (Math.random() < .5 ? 1 : -1), size: rnd(6, 10), life: rnd(850, 1060), color: [0xffc4de, 0xff8fbf, 0xffa9cf][i % 3] };
  });
  let age = 0;
  return {
    view: new Container(),
    update(dt) {
      age += dt;
      g.clear();
      if (age >= SLASH.ms) { g.destroy(); return true; }
      const unit = game.pixelScale?.(x, y) ?? 1;
      if (age < SLASH.cut) {
        const to = easeOut(age / SLASH.sweep) * 2 - 1, from = easeOut((age - 95) / (SLASH.cut - 95)) * 2 - 1;
        const fade = 1 - clamp((age - 170) / (SLASH.cut - 170)), thin = .35 + .65 * fade;
        if (to - from > .02) {
          const thick = reach * SLASH.width * thin * ((to - from) / 2) ** .8;   // slim while short, at both ends of its way
          for (const [r, w, a, b, color, alpha] of [
            [1.05, 1.3, 0, 1, PINK, .16],         // glow
            [1, 1, 0, 1, PINK, .26], [1, 1, 0, .8, PINK, .34], [1, 1, 0, .6, PINK, .5],   // light, denser towards the edge
            [1, 1, 0, .43, 0xff9fcd, .8],
            [1, 1, .7, .735, CYAN, .75],          // a thin wake inside it
            [1, 1, 0, .25, WHITE, 1],             // the edge
          ]) g.poly(blade(from, to, reach * r, thick * w, a, b)).fill({ color, alpha: alpha * fade });
          // a glint on the tip while it moves
          if (age < SLASH.sweep + 40) {
            const p = on(to, reach), l = reach * .2 * unit * (1 - age / (SLASH.sweep + 40) * .6);
            for (const [u, v] of [[l, l * .1], [l * .1, l]]) g.poly([p.x - u, p.y, p.x, p.y - v, p.x + u, p.y, p.x, p.y + v]).fill({ color: WHITE, alpha: .9 });
          }
        }
      }
      // petals shaken loose by the cut, drifting down to the ground
      for (const s of petals) {
        const ms = age - s.at, t = ms / s.life;
        if (t <= 0 || t >= 1) continue;
        const out = s.push * easeOut(t * 2.5), d = Math.hypot(s.front, s.side) || 1;
        const p = at(s.front * (1 + out / d), s.side * (1 + out / d), 2 + s.up * (1 - t) * (1 + .3 * Math.sin(t * Math.PI)));
        const swing = Math.sin(s.phase + t * 7), px = p.x + swing * s.sway * unit;
        g.poly(petal(px, p.y, s.size * unit, s.phase + s.turn * t + swing * .5, .35 + .65 * Math.abs(Math.cos(s.phase + t * 6))))
          .fill({ color: s.color, alpha: Math.min(1, ms / 60, (1 - t) * 4) });
      }
      return false;
    },
  };
}

// A cherry petal with its notched tip; flat: how much of its width is seen as it turns.
const PETAL = [[0, 1], [.5, .55], [.68, -.05], [.5, -.7], [.22, -1], [0, -.68], [-.22, -1], [-.5, -.7], [-.68, -.05], [-.5, .55]];
export function petal(x, y, size, turn, flat = 1) {
  const c = Math.cos(turn), s = Math.sin(turn);
  return PETAL.flatMap(([u, v]) => { const a = u * size * flat, b = v * size; return [x + a * c - b * s, y + a * s + b * c]; });
}

// ---- 斬痕 ---------------------------------------------------------------------

// The rings round an enemy: tilt, how open the ring is seen, start, way round, colour.
const MARK_CUTS = [[-.38, .36, 0, 1, "#ff5fa8"], [.46, .34, .05, -1, "#7ad7ff"], [1.25, .4, .1, 1, "#ffb3d9"], [-1.2, .42, .15, -1, "#ff5fa8"]];

// t: 0..1 of the mark's life.
export function drawWrapMark(ctx, cx, cy, size, t, seed, cuts = MARK_CUTS.length) {
  if (t < 0 || t >= 1) return;
  const R = Math.max(18, size * .6);
  ctx.save();
  const flash = 1 - t / .25;
  if (flash > 0) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, "rgba(255,255,255,.8)"); g.addColorStop(.45, "rgba(255,200,230,.3)"); g.addColorStop(1, "rgba(255,120,190,0)");
    ctx.globalAlpha = .35 * flash; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
  }
  // a shell of light that closes on the body
  const shell = Math.min(1, t * 8) * (1 - t), sr = R * (1.12 - .22 * easeOut(t));
  const glow = ctx.createRadialGradient(cx, cy, sr * .5, cx, cy, sr);
  glow.addColorStop(0, "rgba(255,95,168,0)"); glow.addColorStop(.8, "rgba(255,120,190,.3)"); glow.addColorStop(.94, "rgba(255,215,235,.6)"); glow.addColorStop(1, "rgba(122,215,255,0)");
  ctx.globalAlpha = shell; ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, sr, 0, TAU); ctx.fill();
  for (const [tilt, flat, delay, way, color] of MARK_CUTS.slice(0, cuts)) {
    const life = (t - delay) / (1 - delay);
    if (life <= 0) continue;
    const head = easeOut(life / .32), tail = easeOut((life - .3) / .7), start = seed + tilt;
    if (head - tail < .02) continue;
    const r = R * (1.12 - .2 * easeOut(life)), rot = tilt + Math.sin(seed) * .15;   // the ring tightens
    const c = Math.cos(rot), s = Math.sin(rot), span = 6.1 * way, near = [];
    const pts = Array.from({ length: 31 }, (_, i) => {
      const a = start + span * (tail + (head - tail) * i / 30), ex = Math.cos(a) * r, ey = Math.sin(a) * r * flat;
      near.push(.62 + .38 * Math.sin(a));                      // thin behind the body, thick in front
      return { x: cx + ex * c - ey * s, y: cy + ex * s + ey * c };
    });
    for (const [w, col, alpha] of [[.42, color, .28], [.24, color, .85], [.09, "#fff", 1]]) {
      const p = ribbon(pts, R * w, i => near[i]);
      ctx.globalAlpha = alpha * Math.min(1, (1 - life) * 2.2);
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let i = 0; i < p.length; i += 2) i ? ctx.lineTo(p[i], p[i + 1]) : ctx.moveTo(p[i], p[i + 1]);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

// ---- 次元斬絕 -----------------------------------------------------------------

const area = poly => Math.abs(poly.reduce((s, [x, y], i) => { const [u, v] = poly[(i + 1) % poly.length]; return s + x * v - u * y; }, 0)) / 2;
const middle = poly => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];

// Cuts a convex polygon along the line through (x, y) at angle a: one or two polygons.
export function splitPolygon(poly, x, y, a) {
  const nx = -Math.sin(a), ny = Math.cos(a), side = p => (p[0] - x) * nx + (p[1] - y) * ny;
  const one = [], two = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], d = side(p), e = side(q);
    if (d >= 0) one.push(p);
    if (d <= 0) two.push(p);
    if (d * e < 0) { const k = d / (d - e), m = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; one.push(m); two.push(m); }
  });
  return [one, two].filter(p => p.length > 2 && area(p) > 1);
}

// The screen broken along the cuts ({ x, y, a }), its big pieces broken again. Covers it without gaps.
export function breakScreen(W, H, cuts, { cap = 90, share = .034 } = {}) {
  let list = [[[0, 0], [W, 0], [W, H], [0, H]]];
  for (const c of cuts) if (list.length < cap) list = list.flatMap(p => splitPolygon(p, c.x, c.y, c.a));
  for (let round = 0; round < 6 && list.length < cap; round++) {
    let room = cap - list.length;
    list = list.flatMap(p => {
      const [x, y] = middle(p), off = Math.hypot(x - W / 2, y - H / 2) / (Math.hypot(W, H) / 2);   // finer in the middle
      if (area(p) < W * H * share * (.3 + off) || room <= 0) return [p];
      room--;
      let far = [0, 0, 0];                                      // across its longest way, so no splinters
      for (const [u, v] of p) for (const [m, n] of p) { const d = Math.hypot(u - m, v - n); if (d > far[0]) far = [d, m - u, n - v]; }
      return splitPolygon(p, x, y, Math.atan2(far[2], far[1]) + Math.PI / 2 + rnd(-.5, .5));
    });
  }
  return list;
}

const STYLE_FONT = "px 'Noto Serif TC','Noto Sans TC',serif";

// name: the words of the cut-in; delay: seconds to the cut; seconds, interval: the storm after it.
// The pieces keep showing the running game, shifted, so nothing on screen is hidden for long.
// Without a copy of it they are only clear glass over the game itself.
// onCrack runs once, with the first crack: the sound of it is timed from there (scripts/build-enma-shatter.py).
export const CRACK_AT = .55;    // share of the delay after which the cracks start
export function zetsuOverlay({ name, delay, seconds, interval, onCrack }, doc = globalThis.document, win = globalThis.window) {
  if (!doc?.body || !win?.requestAnimationFrame) return null;
  doc.getElementById("enma-zetsu")?.remove();
  const canvas = doc.createElement("canvas"), ctx = canvas.getContext("2d");
  if (!ctx) return null;
  canvas.id = "enma-zetsu";
  const dpr = Math.min(1.5, win.devicePixelRatio || 1), W = win.innerWidth, H = win.innerHeight, diag = Math.hypot(W, H);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  (doc.getElementById("stage") ?? doc.body).append(canvas);          // over the game, under the HUD
  ctx.scale(dpr, dpr);
  const calm = !!win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const cutAt = delay * 1000, total = cutAt + seconds * 1000, fallAt = cutAt + seconds * 500, cx = W / 2, cy = H / 2;

  const cuts = Array.from({ length: 9 }, (_, i) => ({
    x: cx + rnd(-.26, .26) * W, y: cy + rnd(-.24, .24) * H, a: (i % 2 ? -1 : 1) * rnd(.15, .8) + (i % 4 === 0 ? Math.PI / 2 : 0),
    at: cutAt + i * 20 + rnd(0, 14), w: rnd(2, 4), glow: i % 3 ? "#ff5fa8" : "#7ad7ff",
  }));
  const pieces = breakScreen(W, H, cuts, { cap: Math.min(W, H) < 600 ? 55 : 90 }).map(poly => {
    const [x, y] = middle(poly), out = Math.atan2(y - cy, x - cx) + rnd(-.5, .5), far = Math.hypot(x - cx, y - cy) / (diag / 2);
    const slip = rnd(6, 24) * Math.min(1.3, diag / 1100);
    const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]), left = Math.max(0, Math.min(...xs) - 1), top = Math.max(0, Math.min(...ys) - 1);
    const box = [left, top, Math.min(W, Math.max(...xs) + 1) - left, Math.min(H, Math.max(...ys) + 1) - top];
    return { poly, box, x, y, dx: Math.cos(out) * slip, dy: Math.sin(out) * slip, rot: rnd(-.035, .035), zoom: rnd(.97, 1.05),
      shake: rnd(0, TAU), vx: Math.cos(out) * rnd(120, 420), vy: Math.sin(out) * rnd(60, 260) - 60, spin: rnd(-1.8, 1.8),
      go: fallAt + far * 180 + rnd(0, 120), tint: Math.random() < .5 ? "#ffd0e6" : "#bfeaff" };
  });
  const petals = Array.from({ length: 40 }, () => ({ x: cx + rnd(-.45, .45) * W, y: cy + rnd(-.4, .4) * H, vx: rnd(-160, 160), vy: rnd(-120, 60), r: rnd(3, 7), rot: rnd(0, TAU), vr: rnd(-6, 6) }));

  // what lies behind the broken picture
  const rift = doc.createElement("canvas");
  rift.width = Math.max(1, Math.round(W / 2)); rift.height = Math.max(1, Math.round(H / 2));
  const r = rift.getContext("2d");
  r.fillStyle = "#1d0840"; r.fillRect(0, 0, rift.width, rift.height);
  for (let i = 0; i < 7; i++) {
    const x = rnd(0, rift.width), y = rnd(0, rift.height), R = rnd(.2, .45) * rift.width, g = r.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, i % 2 ? "rgba(255,90,185,.85)" : "rgba(90,200,255,.75)"); g.addColorStop(1, "rgba(20,5,43,0)");
    r.fillStyle = g; r.fillRect(0, 0, rift.width, rift.height);
  }
  r.fillStyle = "#fff";
  for (let i = 0; i < 130; i++) { r.globalAlpha = rnd(.3, 1); r.fillRect(rnd(0, rift.width), rnd(0, rift.height), rnd(.6, 1.8), rnd(.6, 1.8)); }

  // The running picture, copied right after the game has drawn it: its canvases are empty at any other time.
  const shot = doc.createElement("canvas"), shotScale = Math.min(1, 1280 / W);
  shot.width = Math.max(1, Math.round(W * shotScale)); shot.height = Math.max(1, Math.round(H * shotScale));
  const sctx = shot.getContext("2d");
  let seen = false, frozen = false, cost = 0;
  const capture = () => {
    if (frozen) return;
    const began = performance.now();
    try {
      let any = false;
      for (const c of doc.querySelectorAll("#stage canvas")) {
        if (!c.width || !c.height || c.style.display === "none") continue;
        const b = c.getBoundingClientRect();
        if (b.width < W * .5 || b.height < H * .5) continue;
        any = true;                                              // not cleared: a frame the game skipped keeps the last picture
        sctx.drawImage(c, b.left * shotScale, b.top * shotScale, b.width * shotScale, b.height * shotScale);
      }
      if (!seen && any) {                                        // an empty copy must never black out the screen
        const px = doc.createElement("canvas").getContext("2d", { willReadFrequently: true });
        px.drawImage(shot, 0, 0, 8, 8);
        const d = px.getImageData(0, 0, 8, 8).data;
        let full = 0;
        for (let i = 3; i < d.length; i += 4) full += d[i] > 200;
        seen = full > 56;
      }
    } catch { seen = false; frozen = true; }
    cost = cost * .7 + (performance.now() - began) * .3;
    if (cost > 9) frozen = true;                                 // a slow device keeps the last picture, see also frame()
  };

  const path = poly => { ctx.beginPath(); poly.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); };
  const slash = (l, k, alpha, width = l.w) => {
    const dx = Math.cos(l.a) * diag, dy = Math.sin(l.a) * diag, x0 = l.x - dx * .6, y0 = l.y - dy * .6;
    ctx.lineCap = "round";
    for (const [w, color, a] of [[7, l.glow, .22], [3, l.glow, .8], [1, "#fff", 1]]) {
      ctx.globalAlpha = alpha * a; ctx.strokeStyle = color; ctx.lineWidth = width * w;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * 1.2 * k, y0 + dy * 1.2 * k); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  const drawPiece = (p, ms) => {
    const open = easeOut((ms - cutAt - 30) / 260), t = Math.max(0, ms - p.go) / 1000;
    const kick = calm ? 0 : Math.max(0, 1 - ((ms - cutAt) % (interval * 1000)) / 90) * 3;   // every cut of the storm knocks the pieces
    const alpha = 1 - clamp(t / .42);
    if (alpha <= 0) return;
    const move = calm ? 0 : t;
    ctx.save();
    ctx.translate(p.x + p.dx * open + Math.cos(p.shake) * kick + p.vx * move, p.y + p.dy * open + Math.sin(p.shake) * kick + p.vy * move + 900 * move * move);
    ctx.rotate(p.rot * open + p.spin * move);
    const z = 1 + (p.zoom - 1) * open - .5 * clamp(move / .42);
    ctx.scale(z, z);
    ctx.translate(-p.x, -p.y);
    path(p.poly);
    ctx.globalAlpha = alpha;
    ctx.save(); ctx.clip();
    if (seen) { const [l, t0, w, h] = p.box; ctx.drawImage(shot, l * shotScale, t0 * shotScale, w * shotScale, h * shotScale, l, t0, w, h); }
    ctx.fillStyle = p.tint; ctx.globalAlpha = alpha * (seen ? .06 + .1 * Math.abs(Math.sin(p.shake)) : .1);
    ctx.fill(); ctx.restore();
    // lit edges, one side pink and one blue, like broken glass
    const edge = alpha * Math.min(1, open * 1.5);
    ctx.lineJoin = "round"; ctx.lineWidth = 3.5; ctx.strokeStyle = "#ff5fa8"; ctx.globalAlpha = .5 * edge; ctx.stroke();
    ctx.lineWidth = 1.3; ctx.strokeStyle = "#fff"; ctx.globalAlpha = .9 * edge; ctx.stroke();
    ctx.translate(1.6, 1.2); path(p.poly);
    ctx.lineWidth = 1; ctx.strokeStyle = "#7ad7ff"; ctx.globalAlpha = .7 * edge; ctx.stroke();
    ctx.restore();
  };

  const start = performance.now();
  let last = 0, slow = 0, cracked = false;
  const frame = now => {
    const ms = now - start;
    if (last && now - last > 45 && ++slow > 5) frozen = seen;
    last = now;
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    if (ms >= total || !canvas.isConnected) { canvas.remove(); return; }
    if (!cracked && ms >= cutAt * CRACK_AT) { cracked = true; if (ms < cutAt) try { onCrack?.(); } catch {} }   // too late: better silent than out of step
    if (ms > cutAt - 60) capture();
    if (ms < cutAt) {
      ctx.fillStyle = "rgba(18,0,28," + (.62 * Math.min(1, ms / 160)).toFixed(3) + ")";
      ctx.fillRect(0, 0, W, H);
      for (const l of cuts.slice(0, 3)) if (ms > l.at - cutAt + 130 && ms < l.at - cutAt + 220) slash(l, 1, .7, 1.2);
      // cracks run out from the middle before it breaks
      const crack = clamp((ms - cutAt * CRACK_AT) / (cutAt * (1 - CRACK_AT)));
      if (crack > 0) {
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, diag * .5 * crack * crack, 0, TAU); ctx.clip();
        ctx.strokeStyle = "#ffe3f1"; ctx.lineWidth = 1.2; ctx.globalAlpha = .75;
        for (const p of pieces) { path(p.poly); ctx.stroke(); }
        ctx.restore();
      }
    } else {
      const back = 1 - clamp((ms - fallAt - 60) / 330);           // the rift closes as the pieces fall
      if (back > 0 && seen) { ctx.globalAlpha = back; ctx.drawImage(rift, 0, 0, W, H); ctx.globalAlpha = 1; }
      for (const p of pieces) drawPiece(p, ms);
      for (const l of cuts) { const age = ms - l.at; if (age > 0 && age < 420) slash(l, Math.min(1, age / 70), 1 - age / 420); }
      // the storm: a fresh cut every interval while the picture holds
      const n = Math.floor((ms - cutAt) / (interval * 1000)), age = (ms - cutAt) % (interval * 1000);
      if (n > 0 && ms < fallAt + 150) { const l = cuts[n * 4 % cuts.length]; slash({ ...l, a: l.a + n * .7, glow: n % 2 ? "#7ad7ff" : "#ff5fa8" }, Math.min(1, age / 60), 1 - age / (interval * 1000)); }
      const f = 1 - (ms - cutAt) / 170;
      if (f > 0) { ctx.globalAlpha = 1; ctx.fillStyle = "rgba(255,240,248," + ((calm ? .3 : .8) * f).toFixed(3) + ")"; ctx.fillRect(0, 0, W, H); }
      const dt = (ms - cutAt) / 1000;
      ctx.fillStyle = "#ffb3d1";
      for (const p of petals) {
        ctx.save(); ctx.globalAlpha = Math.max(0, 1 - dt / 1.2);
        ctx.translate(p.x + p.vx * dt, p.y + p.vy * dt + 60 * dt * dt); ctx.rotate(p.rot + p.vr * dt);
        ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * .55, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
    const nameA = ms < cutAt ? Math.min(1, ms / 140) : 1 - (ms - cutAt) / 300;
    if (nameA > 0) {
      const s = Math.min(W, H) / 7 * (ms < cutAt ? 1.25 - .25 * Math.min(1, ms / 220) : 1 + (ms - cutAt) / 1200);
      ctx.save();
      ctx.globalAlpha = nameA; ctx.font = "900 " + Math.round(s) + STYLE_FONT;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.shadowColor = "#ff5fa8"; ctx.shadowBlur = 28; ctx.fillStyle = "#fff"; ctx.fillText(name, cx, cy);
      ctx.shadowBlur = 0; ctx.lineWidth = 2; ctx.strokeStyle = "#ff9ccf"; ctx.strokeText(name, cx, cy);
      ctx.restore();
    }
    win.requestAnimationFrame(frame);
  };
  // Asked for between two frames, so that this runs after the game's own drawing in each frame.
  win.setTimeout(() => win.requestAnimationFrame(frame), 0);
  return canvas;
}
