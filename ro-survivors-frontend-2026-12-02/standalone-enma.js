// 「二弟的閻魔刀」 (Erdi's Enma): the weapon 二弟 lends a character that clears
// his hell trial (standalone-erdi.js). Lore: 二弟從The☆Crystal兔那裏偷來的武器，
// 具有斬裂次元之能.
//
// A two-handed sword any job can equip (the katana look: its sprites are the
// Katana's for the swordsman line, and each other job's own sword or dagger
// sprites, recoloured sakura pink). While it is the equipped weapon
// the normal attack becomes 「次元斬」 (Dimension Slash):
//   - a fan of ENMA.angle degrees in front of the player, reach ENMA.rangeMult
//     times the two-handed sword's; every enemy inside takes the full normal
//     attack damage (ENMA.pct = 1, the same rule as the infused melee cone);
//   - the slash is the game's own cone sweep (the infused melee one), tinted
//     ENMA.color.
// Every release that starts the attack cooldown (a swing with nothing hit
// still counts) adds 1 to the counter shown above the basic attack slot.
// At ENMA.release the counter goes back to 0 and 「次元斬絕」 fires: a
// full-screen slash that kills every non-boss enemy on screen once. Bosses and
// MVPs on screen are instead slowed 50%, deal 30% less damage (the engine's
// weakUntil / weak) and bleed 1% of max HP per second, all for 5 s.
// Nothing changes in PvP (duels, PvP fighters): the attack stays a plain
// two-handed swing.

export const ENMA_ID = 1199;
export const ENMA = Object.freeze({
  id: ENMA_ID,
  wtype: "양손검",          // two-handed sword: the katana family
  jobs: null,              // every job can equip it
  look: 1117,              // sprites borrowed from the Katana, recoloured
  quality: 5,              // Relic (the Maya last-hit quality)
  tier: 4, ilvl: 60,
  angle: 180,              // fan width in degrees: a half-circle in front
  rangeMult: 1.35,         // 110 → ~150 before reach bonuses (+30 px body)
  pct: 1,                  // every enemy in the fan takes 100% of the hit
  release: 100,            // releases per 次元斬絕
  boss: Object.freeze({ slow: .5, weak: .3, bleed: .01, seconds: 5 }),
  color: 0xff5fa8,
  delay: .55,              // seconds from the cut-in to the cut
});

let translate = (es, en, zh) => zh;
const t = (...args) => translate(...args);
export const setEnmaText = tr => { if (tr) translate = tr; };

export const enmaName = () => t("Enma de Erdi", "Erdi's Enma", "二弟的閻魔刀", "Enma do Erdi", "二弟の閻魔刀");
export const enmaSlashName = () => t("Corte dimensional", "Dimension Slash", "次元斬", "Corte dimensional", "次元斬");
export const enmaZetsuName = () => t("Corte dimensional definitivo", "Dimension Slash: Zetsu", "次元斬絕", "Corte dimensional supremo", "次元斬・絶");
export const enmaLore = () => t("Un arma que Erdi le robó al Conejo The☆Crystal; puede cortar dimensiones.",
  "A weapon Erdi stole from The☆Crystal Bunny, able to cut through dimensions.",
  "二弟從The☆Crystal兔那裏偷來的武器，具有斬裂次元之能",
  "Uma arma que o Erdi roubou do Coelho The☆Crystal; corta dimensões.",
  "二弟がThe☆Crystalウサギから盗んだ武器。次元を斬り裂く力を持つ。");

export function enmaText() {
  return [
    t("Ataque normal → «Corte dimensional»: tajo en abanico de {a}° que golpea a todos los enemigos delante (100% del daño)",
      "Normal attack → “Dimension Slash”: a {a}° fan slash hitting every enemy in front (100% damage each)",
      "普攻變為「次元斬」：前方 {a}° 扇形斬擊，範圍內所有敵人各受 100% 普攻傷害",
      "Ataque normal → “Corte dimensional”: corte em leque de {a}° que atinge todos os inimigos à frente (100% do dano)",
      "通常攻撃→「次元斬」：前方{a}°の扇形斬撃、範囲内の敵すべてに100%ダメージ").replace("{a}", String(ENMA.angle)),
    t("Cada {n} ataques: «Corte dimensional definitivo», mata a todo enemigo en pantalla salvo jefes; a los jefes: −50% velocidad, −30% de daño y sangrado 1% HP/s durante {s} s",
      "Every {n} attacks: “Dimension Slash: Zetsu” kills every non-boss on screen; bosses: 50% slower, 30% less damage dealt and 1% max HP bleed per second for {s} s",
      "每成功釋放 {n} 次觸發「次元斬絕」：秒殺畫面上所有非BOSS敵人；BOSS 改為緩速 50%、造成傷害 -30%、每秒流血 1% 最大HP，持續 {s} 秒",
      "A cada {n} ataques: “Corte dimensional supremo” mata todo inimigo na tela exceto chefes; chefes: −50% de velocidade, −30% de dano e sangramento de 1% do HP/s por {s} s",
      "{n}回攻撃ごとに「次元斬・絶」：ボス以外の画面内の敵を即死；ボスは{s}秒間 速度-50%・与ダメ-30%・毎秒最大HP1%の出血")
      .replace("{n}", String(ENMA.release)).replace("{s}", String(ENMA.boss.seconds)),
  ];
}

// Gear table entry (the bundle's gear definitions, keyed by item id). The two
// text-only bonuses put the weapon's rules in its tooltip.
export function enmaGearDefinition() {
  const lines = () => enmaText();
  return {
    id: ENMA_ID, slot: "weapon", cardSlots: 0, rare: true, enma: true,
    wtype: ENMA.wtype, ...(ENMA.jobs ? { jobs: [...ENMA.jobs] } : {}),
    base: { atk: 150, matk: 0, def: 0, wlv: 4, elv: 1 },
    bonuses: [0, 1].map(i => ({ apply() {}, text: () => "★ " + lines()[i] })),
  };
}

export function registerEnmaGear(gear) {
  if (!gear || gear[ENMA_ID]) return gear?.[ENMA_ID] ?? null;
  return (gear[ENMA_ID] = enmaGearDefinition());
}

// The item a hell clear lends. roll(quality, tier, id, job) is the bundle's
// affix roller; slots(id, quality) its card slot count.
export function makeEnmaItem(character, { uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36), roll, slots } = {}) {
  const count = typeof slots === "function" ? slots(ENMA_ID, ENMA.quality) : 0;
  return {
    uid: uid(), itemId: ENMA_ID, cards: Array.from({ length: count }, () => null),
    quality: ENMA.quality, ilvl: ENMA.ilvl, tier: ENMA.tier,
    affixes: typeof roll === "function" ? roll(ENMA.quality, ENMA.tier, ENMA_ID, character?.job) : [],
    ...(character?.id ? { owner: character.id } : {}),
  };
}

export const isEnmaWeapon = weapon => !!weapon && (weapon.itemId ?? weapon.id) === ENMA_ID;

const isPvp = game => !!(game?.pvp || game?.duel || game?.standaloneParty?.room?.pvpRules === "duel");

// ---- battle ---------------------------------------------------------------

// Called right after the battle creates the basic attack. weapon: the basic
// attack (a melee ActiveWeapon with a cfg); loadoutWeapon: { itemId, wtype }.
export function armEnma(game, weapon, loadoutWeapon, kit = {}) {
  if (!game || !weapon?.cfg || weapon.enma || !isEnmaWeapon(loadoutWeapon) || isPvp(game)) return null;
  setEnmaText(kit.text);
  const cfg = weapon.cfg, range = cfg.range;
  weapon.cfg = {
    ...cfg,
    range: level => range(level) * ENMA.rangeMult,
    cone: { pct: ENMA.pct, angle: ENMA.angle, fx: (g, x, y, angle, reach, half) => slashFx(g, kit, x, y, angle, reach, half) },
    coneByReach: true,
  };
  const startCooldown = weapon.startCooldown;
  weapon.startCooldown = function (g, ...rest) {
    const out = startCooldown?.call(this, g, ...rest);
    enmaRelease(g ?? game, kit);
    return out;
  };
  weapon.enma = true;
  const state = { count: 0, triggers: 0, marks: [], kit };
  game.enma = state;
  mountCounter(game);
  return state;
}

function slashFx(game, kit, x, y, angle, reach, half) {
  try {
    if (kit.coneFx) return kit.coneFx(game, x, y, angle, reach, half, ENMA.color);
  } catch {}
  return null;
}

// One release of the weapon's attack (it entered its cooldown).
export function enmaRelease(game, kit = game?.enma?.kit ?? {}) {
  const state = game?.enma;
  if (!state) return null;
  state.count += 1;
  if (state.count >= ENMA.release) {
    state.count = 0;
    state.triggers += 1;
    return enmaZetsu(game, kit);
  }
  drawCounter(game);
  return null;
}

const onScreen = (game, enemy) => {
  try {
    if (typeof game.onScreen === "function") return game.onScreen(enemy.x, enemy.y);
    if (typeof game.inView === "function") return game.inView(enemy.x, enemy.y);
  } catch {}
  return true;
};

// The targets of a 次元斬絕 right now.
export function enmaTargets(game) {
  const list = (game.enemies ?? []).filter(e => e && !e.dead && !e.removed && !(e.hiddenUntil > game.time) && onScreen(game, e));
  return { mobs: list.filter(e => !e.def?.boss), bosses: list.filter(e => e.def?.boss) };
}

// 次元斬絕: the cut-in now, the cut after ENMA.delay seconds.
export function enmaZetsu(game, kit = game?.enma?.kit ?? {}) {
  const state = game.enma ?? (game.enma = { count: 0, triggers: 1, marks: [], kit });
  drawCounter(game);
  try { kit.audio?.play?.("sonicblow", .6, 2); } catch {}
  game.events?.onAnnounce?.(enmaZetsuName() + "！");
  zetsuOverlay(game);
  const cut = () => enmaCut(game, kit);
  if (typeof game.schedule === "function" && ENMA.delay > 0) game.schedule(ENMA.delay, cut);
  else return cut();
  return state;
}

// The cut itself: kills the mobs, marks the bosses. Returns what it did.
export function enmaCut(game, kit = game?.enma?.kit ?? {}) {
  if (!game || game.state === "over") return null;
  const state = game.enma ?? (game.enma = { count: 0, triggers: 0, marks: [], kit });
  const { mobs, bosses } = enmaTargets(game);
  const result = { killed: 0, bosses: 0 };
  try { kit.audio?.play?.("bowling_bash", .7, 2); kit.audio?.play?.("ef_magnumbreak", .5, 2); } catch {}
  game.shake?.(.45, 12);
  let fx = 0;
  for (const enemy of mobs) {
    if (enemy.dead || enemy.hpFloor > 0) continue; // scripted enemies that must not die
    hit(game, kit, enemy, Math.max(1, Math.ceil(enemy.hp)), ENMA.color);
    if (!enemy.dead && enemy.hp > 0 && typeof game.killEnemy === "function") {
      try { enemy.hp = 0; game.killEnemy(enemy); } catch {}
    }
    if (enemy.dead || enemy.hp <= 0) result.killed++;
    if (fx < 24) {
      if (cutFx(game, kit, enemy, 110, .3)) fx++;
    }
  }
  const b = ENMA.boss, now = game.time ?? 0;
  for (const enemy of bosses) {
    let mark = state.marks.find(m => m.enemy === enemy);
    if (!mark) {
      enemy.speedMult = (enemy.speedMult ?? 1) * (1 - b.slow);
      mark = { enemy, until: 0, next: 0, ticks: 0 };
      state.marks.push(mark);
    }
    mark.until = now + b.seconds;
    mark.next = now + 1;
    mark.ticks = 0;
    enemy.enmaUntil = mark.until;
    enemy.weak = Math.max(enemy.weakUntil > now ? enemy.weak ?? 0 : 0, b.weak);
    enemy.weakUntil = Math.max(enemy.weakUntil ?? 0, mark.until);
    cutFx(game, kit, enemy, 200, .45);
    result.bosses++;
  }
  state.last = result;
  return result;
}

// One diagonal slash arc (the game's own cone slash, tinted) across an enemy.
function cutFx(game, kit, enemy, reach, half) {
  try {
    const a = Math.random() * Math.PI * 2;
    const f = kit.coneFx?.(game, enemy.x - Math.cos(a) * reach * .55, enemy.y - Math.sin(a) * reach * .55, a, reach, half, ENMA.color);
    if (f) game.addFx?.(f);
    return !!f;
  } catch { return false; }
}

// Exact damage: kit.trueHit (the bundle's own fixed-damage path, the one the
// Endure reflect uses) when there is one, else a final damageEnemy.
function hit(game, kit, enemy, amount, color) {
  try {
    if (typeof kit.trueHit === "function") return kit.trueHit(game, enemy, amount, color);
    game.damageEnemy?.(enemy, amount, { final: true, src: game.basicAttack, part: enmaZetsuName(), numColor: color });
  } catch (error) { console.error("[enma]", error); }
}
const kit = game => game?.enma?.kit ?? {};

// Every battle step: boss bleed and the end of the slows; the counter badge.
export function enmaTick(game, dt) {
  const state = game?.enma;
  if (!state) return;
  const b = ENMA.boss, now = game.time ?? 0;
  if (state.marks.length) {
    state.marks = state.marks.filter(mark => {
      const enemy = mark.enemy;
      while (!enemy.dead && mark.ticks < b.seconds && now >= mark.next) {
        mark.ticks++;
        mark.next += 1;
        hit(game, kit(game), enemy, Math.max(1, Math.round((enemy.maxHp ?? 0) * b.bleed)), 0xff3b6b);
      }
      if (!enemy.dead && now < mark.until) return true;
      enemy.speedMult = (enemy.speedMult ?? 1) / (1 - b.slow);
      enemy.enmaUntil = 0;
      return false;
    });
  }
  drawCounter(game);
}

// Ends every boss slow (the run is over).
export function releaseEnma(game) {
  const state = game?.enma;
  if (!state) return;
  for (const mark of state.marks) {
    mark.enemy.speedMult = (mark.enemy.speedMult ?? 1) / (1 - ENMA.boss.slow);
    mark.enemy.enmaUntil = 0;
  }
  state.marks = [];
}

// ---- HUD --------------------------------------------------------------------

const STYLE = `
#enma-counter{position:fixed;z-index:6;pointer-events:none;display:flex;align-items:center;gap:3px;padding:1px 6px 1px 3px;
  border-radius:9px;background:rgba(40,10,32,.82);border:1px solid #ff9ccf;color:#fff;font:800 11px/16px Nunito,"Segoe UI",sans-serif;
  text-shadow:0 1px 1px #000;white-space:nowrap;transform:translate(-50%,-100%)}
#enma-counter.hidden{display:none}
#enma-counter img{width:14px;height:14px;image-rendering:pixelated}
#enma-counter.near{border-color:#ffd36b;box-shadow:0 0 8px #ff5fa8}
#enma-counter.fire{animation:enma-pop .6s ease-out}
@keyframes enma-pop{0%{transform:translate(-50%,-100%) scale(1.6);box-shadow:0 0 18px #fff}100%{transform:translate(-50%,-100%) scale(1)}}
#enma-zetsu{position:fixed;inset:0;z-index:5;pointer-events:none}
`;

let watch = 0;
function mountCounter(game, doc = globalThis.document) {
  if (!doc?.body) return;
  if (!doc.getElementById("enma-style")) {
    const style = doc.createElement("style");
    style.id = "enma-style";
    style.textContent = STYLE;
    doc.head.append(style);
  }
  doc.getElementById("enma-counter")?.remove();
  const el = doc.createElement("div");
  el.id = "enma-counter";
  el.className = "hidden";
  el.innerHTML = '<img alt=""><span data-enma-n></span>';
  doc.body.append(el);
  game.enma.el = el;
  clearInterval(watch);
  watch = setInterval(() => {
    if (game.enma?.el !== el || !el.isConnected) { clearInterval(watch); return; }
    const hud = doc.getElementById("hud");
    if (game.state === "over" || game.destroyed || (hud && hud.classList.contains("hidden"))) {
      el.classList.add("hidden");
      if (game.state === "over" || game.destroyed) { releaseEnma(game); el.remove(); clearInterval(watch); }
    }
  }, 500);
  drawCounter(game);
}

function drawCounter(game, doc = globalThis.document) {
  const state = game?.enma, el = state?.el;
  if (!el || !doc) return;
  const hud = doc.getElementById("hud");
  const slot = doc.querySelector("#skillbar .skill-slot.basic");
  const hidden = game.state === "over" || !slot || (hud && hud.classList.contains("hidden"));
  el.classList.toggle("hidden", !!hidden);
  if (hidden) return;
  const icon = state.kit?.icon?.();
  const img = el.querySelector("img");
  if (icon && img.getAttribute("src") !== icon) img.src = icon;
  const basicImg = slot.querySelector("img");
  if (icon && basicImg && basicImg.getAttribute("src") !== icon) basicImg.src = icon;
  if (slot.dataset.enma !== "1") { slot.dataset.enma = "1"; slot.title = enmaSlashName() + " · " + enmaName(); }
  const text = state.count + "/" + ENMA.release;
  const n = el.querySelector("[data-enma-n]");
  if (n.textContent !== text) {
    n.textContent = text;
    el.classList.toggle("near", state.count >= ENMA.release * .9);
    if (state.count === 0 && state.triggers > 0) { el.classList.remove("fire"); void el.offsetWidth; el.classList.add("fire"); }
  }
  const rect = slot.getBoundingClientRect();
  const spot = Math.round(rect.left + rect.width / 2) + "," + Math.round(rect.top - 3);
  if (el.dataset.spot !== spot) {
    el.dataset.spot = spot;
    el.style.left = Math.round(rect.left + rect.width / 2) + "px";
    el.style.top = Math.round(rect.top - 3) + "px";
  }
}

// The full-screen cut: a dark cut-in with the name, then a flash and a storm
// of slash lines (white cores, sakura and dimension-blue glow) that split
// open and fade, with petals. Plain canvas 2D over the game, about 1.8 s.
function zetsuOverlay(game, doc = globalThis.document, win = globalThis.window) {
  if (!doc?.body || !win?.requestAnimationFrame) return null;
  doc.getElementById("enma-zetsu")?.remove();
  const canvas = doc.createElement("canvas");
  canvas.id = "enma-zetsu";
  const dpr = Math.min(2, win.devicePixelRatio || 1);
  const W = win.innerWidth, H = win.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  doc.body.append(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) { canvas.remove(); return null; }
  ctx.scale(dpr, dpr);
  const cutAt = ENMA.delay * 1000, total = cutAt + 1300;
  const diag = Math.hypot(W, H);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const lines = Array.from({ length: 15 }, (_, i) => {
    const a = (i % 2 ? -1 : 1) * rnd(.15, .75) + (i % 5 === 0 ? Math.PI / 2 : 0);
    return { x: W / 2 + rnd(-.32, .32) * W, y: H / 2 + rnd(-.3, .3) * H, a, delay: cutAt + i * 22 + rnd(0, 18), w: rnd(2, 4.5),
      glow: i % 3 === 0 ? "#7ad7ff" : "#ff5fa8" };
  });
  const pre = Array.from({ length: 3 }, () => ({ x: W / 2 + rnd(-.2, .2) * W, y: H / 2 + rnd(-.2, .2) * H, a: rnd(-.6, .6), t: rnd(120, 420) }));
  const petals = Array.from({ length: 46 }, () => ({ x: W / 2 + rnd(-.45, .45) * W, y: H / 2 + rnd(-.4, .4) * H,
    vx: rnd(-160, 160), vy: rnd(-120, 60), r: rnd(3, 7), rot: rnd(0, 6.3), vr: rnd(-6, 6) }));
  const name = enmaZetsuName();
  const start = performance.now();
  const blade = (l, k, spread, alpha) => {
    const len = diag * 1.2 * k, dx = Math.cos(l.a), dy = Math.sin(l.a), nx = -dy, ny = dx;
    const x0 = l.x - dx * diag * .6, y0 = l.y - dy * diag * .6;
    const x1 = x0 + dx * len, y1 = y0 + dy * len;
    for (const side of spread ? [-1, 1] : [0]) {
      const ox = nx * spread * side, oy = ny * spread * side;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.shadowColor = l.glow; ctx.shadowBlur = 22;
      ctx.strokeStyle = l.glow; ctx.lineWidth = l.w * 3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x0 + ox, y0 + oy); ctx.lineTo(x1 + ox, y1 + oy); ctx.stroke();
      ctx.shadowBlur = 0; ctx.strokeStyle = "#fff"; ctx.lineWidth = l.w;
      ctx.beginPath(); ctx.moveTo(x0 + ox, y0 + oy); ctx.lineTo(x1 + ox, y1 + oy); ctx.stroke();
      ctx.restore();
    }
  };
  const frame = now => {
    const ms = now - start;
    ctx.clearRect(0, 0, W, H);
    if (ms >= total || !canvas.isConnected) { canvas.remove(); return; }
    // dark cut-in, fading out after the cut
    const dim = ms < cutAt ? Math.min(1, ms / 160) : Math.max(0, 1 - (ms - cutAt - 300) / 900);
    ctx.fillStyle = "rgba(18,0,28," + (.62 * dim).toFixed(3) + ")";
    ctx.fillRect(0, 0, W, H);
    // name card
    const nameA = ms < cutAt ? Math.min(1, ms / 140) : Math.max(0, 1 - (ms - cutAt) / 380);
    if (nameA > 0) {
      const s = Math.min(W, H) / 7 * (ms < cutAt ? 1.25 - .25 * Math.min(1, ms / 220) : 1 + (ms - cutAt) / 1200);
      ctx.save();
      ctx.globalAlpha = nameA;
      ctx.font = "900 " + Math.round(s) + "px 'Noto Serif TC','Noto Sans TC',serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.shadowColor = "#ff5fa8"; ctx.shadowBlur = 28; ctx.fillStyle = "#fff";
      ctx.fillText(name, W / 2, H / 2);
      ctx.shadowBlur = 0; ctx.lineWidth = 2; ctx.strokeStyle = "#ff9ccf"; ctx.strokeText(name, W / 2, H / 2);
      ctx.restore();
    }
    // flickers before the cut
    for (const p of pre) if (ms > p.t && ms < p.t + 90) blade({ ...p, w: 1.2, glow: "#ff9ccf" }, 1, 0, .7);
    // the cut: lines shoot across, then split open and fade
    for (const l of lines) {
      const age = ms - l.delay;
      if (age <= 0) continue;
      const k = Math.min(1, age / 70);
      const open = age > 120 ? Math.min(1, (age - 120) / 500) : 0;
      blade(l, k, open * 7, Math.max(0, 1 - Math.max(0, age - 260) / 800));
    }
    // flash
    if (ms >= cutAt) {
      const f = Math.max(0, 1 - (ms - cutAt) / 280);
      if (f > 0) { ctx.fillStyle = "rgba(255,240,248," + (.92 * f).toFixed(3) + ")"; ctx.fillRect(0, 0, W, H); }
      const dt = (ms - cutAt) / 1000;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - dt / 1.2);
      for (const p of petals) {
        const x = p.x + p.vx * dt, y = p.y + p.vy * dt + 60 * dt * dt;
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot + p.vr * dt);
        ctx.fillStyle = "#ffb3d1"; ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * .55, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    win.requestAnimationFrame(frame);
  };
  win.requestAnimationFrame(frame);
  return canvas;
}
