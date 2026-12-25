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
//   - it is drawn as one sweeping cut with cherry petals drifting down after it
//     (standalone-enma-fx.js); without the engine's drawing classes it is the
//     game's own cone sweep, tinted ENMA.color.
// Every release that starts the attack cooldown (a swing with nothing hit
// still counts) adds 1 to the counter shown above the basic attack slot.
// At ENMA.release the counter goes back to 0 and 「次元斬絕」 fires: a
// full-screen slash that kills every non-boss enemy on the field, hidden or
// outside the view included. The cut lands ENMA.delay s after the cut-in and
// then repeats until ENMA.storm.cuts full-field cuts have landed in all, the
// last one ENMA.storm.seconds after the first, so enemies that spawn while the
// effect plays are cut too; it stops cleanly when the effect ends. Bosses and
// MVPs are instead slowed 50%, deal 30% less damage (the engine's
// weakUntil / weak) and bleed 1% of max HP per second, all for 5 s.
// Every enemy a 次元斬 actually damages gets a 「斬痕」 (slash mark): four
// rings of cuts that close around the enemy, drawn procedurally (no new assets)
// on one canvas over the game. See ENMA.hitFx.
// Nothing changes in PvP (duels, PvP fighters): the attack stays a plain
// two-handed swing.

import { dimensionSlash, drawWrapMark, zetsuOverlay } from "./standalone-enma-fx.js";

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
  storm: Object.freeze({
    seconds: 2,            // the full-screen effect lasts this long after the cut (overlay: cutAt + 2000 ms)
    cuts: 20,              // full-field cuts in all: the first as it lands, the last as the effect ends
    interval: 2 / 19,      // even spacing of the 19 follow-up cuts over those 2 s
  }),
  shatter: Object.freeze({ id: "enma_shatter", gain: 1.2 }),   // the screen breaking (assets/sounds)
  hitFx: Object.freeze({
    ms: 400,               // a slash mark lasts 0.4 s
    cap: 32,               // slash marks on screen at once; past it the oldest goes
    slashes: 4,            // rings of cuts per mark
  }),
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
    t("Cada {n} ataques: «Corte dimensional definitivo», que durante {d} s asesta {c} cortes a todo el campo y mata una y otra vez a todo enemigo salvo jefes, incluidos los ocultos y los que están fuera de la vista; a los jefes: −50% velocidad, −30% de daño y sangrado 1% HP/s durante {s} s",
      "Every {n} attacks: “Dimension Slash: Zetsu” lands {c} cuts across the whole field over {d} s, repeatedly killing every non-boss, hidden enemies and those outside the view included; bosses: 50% slower, 30% less damage dealt and 1% max HP bleed per second for {s} s",
      "每成功釋放 {n} 次觸發「次元斬絕」：{d} 秒內對全場連續斬擊 {c} 次，連續秒殺全場所有非BOSS敵人（無視隱身與視野），直到特效結束；BOSS 改為緩速 50%、造成傷害 -30%、每秒流血 1% 最大HP，持續 {s} 秒",
      "A cada {n} ataques: “Corte dimensional supremo” desfere {c} cortes em todo o campo durante {d} s, matando repetidamente todo inimigo exceto chefes, inclusive os ocultos e os fora da visão; chefes: −50% de velocidade, −30% de dano e sangramento de 1% do HP/s por {s} s",
      "{n}回攻撃ごとに「次元斬・絶」：{d}秒間にフィールド全体へ{c}回斬撃し、隠密中や視界外を含むボス以外の敵すべてを演出が終わるまで連続で即死；ボスは{s}秒間 速度-50%・与ダメ-30%・毎秒最大HP1%の出血")
      .replace("{c}", String(ENMA.storm.cuts)).replace("{d}", String(ENMA.storm.seconds))
      .replace("{n}", String(ENMA.release)).replace("{s}", String(ENMA.boss.seconds)),
    t("Equipada, cuenta como cualquier tipo de arma para los talentos pasivos y skills que exigen un arma concreta, en todas las clases",
      "While equipped, it counts as every weapon type for weapon-restricted passive talents and skills of every class",
      "裝備時視為符合所有武器類型，可發動各職業限定武器種類的被動天賦與技能",
      "Equipada, conta como qualquer tipo de arma para talentos passivos e habilidades que exigem uma arma específica, em todas as classes",
      "装備中はすべての武器タイプとして扱われ、各職業の武器限定のパッシブ才能とスキルを発動できる"),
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
    bonuses: [0, 1, 2].map(i => ({ apply() {}, text: () => "★ " + lines()[i] })),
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
  armHitFx(game, weapon);
  const startCooldown = weapon.startCooldown;
  weapon.startCooldown = function (g, ...rest) {
    const out = startCooldown?.call(this, g, ...rest);
    enmaRelease(g ?? game, kit);
    return out;
  };
  weapon.enma = true;
  const state = { count: 0, triggers: 0, marks: [], kit };
  game.enma = state;
  loadShatter(kit);
  mountCounter(game);
  return state;
}

function slashFx(game, kit, x, y, angle, reach, half) {
  try {
    const own = dimensionSlash(game, x, y, angle, reach);
    if (own) return own;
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

// The targets of a 次元斬絕 right now: every living enemy on the field, whether
// it is hidden (hiddenUntil) or outside the screen / view.
export function enmaTargets(game) {
  const list = (game.enemies ?? []).filter(e => e && !e.dead && !e.removed);
  return { mobs: list.filter(e => !e.def?.boss), bosses: list.filter(e => e.def?.boss) };
}

// Has the sound of the breaking screen ready, so that its first time is in step too.
function loadShatter(kit) {
  try {
    const audio = kit?.audio, url = audio?.assets?.sounds?.get(ENMA.shatter.id);
    if (url && audio.ctx) audio.bank?.load(url, audio.ctx);
  } catch {}
}

// 次元斬絕: the cut-in now, the cut after ENMA.delay seconds.
export function enmaZetsu(game, kit = game?.enma?.kit ?? {}) {
  const state = game.enma ?? (game.enma = { count: 0, triggers: 1, marks: [], kit });
  drawCounter(game);
  try { kit.audio?.play?.("sonicblow", .6, 2); } catch {}
  loadShatter(kit);
  game.events?.onAnnounce?.(enmaZetsuName() + "！");
  zetsuOverlay({ name: enmaZetsuName(), delay: ENMA.delay, seconds: ENMA.storm.seconds, interval: ENMA.storm.interval,
    onBreak: () => kit.audio?.play?.(ENMA.shatter.id, ENMA.shatter.gain, 1) });
  const cut = () => {
    const result = enmaCut(game, kit);
    beginStorm(game, state);
    return result;
  };
  if (typeof game.schedule === "function" && ENMA.delay > 0) game.schedule(ENMA.delay, cut);
  else return cut();
  return state;
}

// The cut has landed (cut 1 of ENMA.storm.cuts): keep repeating the full-field
// cut until all of them have landed. done counts the cuts so far, the first included.
function beginStorm(game, state) {
  if (!game || game.state === "over" || game.destroyed) { state.storm = null; return; }
  const now = game.time ?? 0;
  state.storm = { start: now, done: 1, total: ENMA.storm.cuts, cuts: 0 };
}

// Every battle step while the effect plays: cut k (k = 1 … total-1, counted from
// the first cut) lands at start + k × seconds / (total-1), so the last cut lands
// exactly when the effect ends, however the frames fall; then clear the storm.
function stormTick(game, state) {
  const storm = state.storm;
  if (!storm) return;
  if (game.state === "over" || game.destroyed) { state.storm = null; return; }
  const now = game.time ?? 0, eps = 1e-6, kit = state.kit ?? {};
  const span = Math.max(1, storm.total - 1);
  let guard = 0;
  while (state.storm === storm && storm.done < storm.total && guard++ < 64) {
    const next = storm.start + storm.done * ENMA.storm.seconds / span;
    if (now + eps < next) break;
    storm.done++;
    storm.cuts++;
    enmaCut(game, kit, { repeat: true });
  }
  if (state.storm === storm && storm.done >= storm.total) state.storm = null;
}

// The cut itself: kills the mobs, marks the bosses. Returns what it did.
// opts.repeat: a follow-up cut during the same effect (quieter sound, no shake).
export function enmaCut(game, kit = game?.enma?.kit ?? {}, opts = {}) {
  if (!game || game.state === "over") return null;
  const state = game.enma ?? (game.enma = { count: 0, triggers: 0, marks: [], kit });
  const repeat = !!opts.repeat;
  const { mobs, bosses } = enmaTargets(game);
  const result = { killed: 0, bosses: 0 };
  if (repeat) {
    try { if (mobs.length) kit.audio?.play?.("bowling_bash", .3, 2); } catch {}
  } else {
    try { kit.audio?.play?.("bowling_bash", .45, 2); kit.audio?.play?.("ef_magnumbreak", .18, 2); } catch {}   // under the sound of the screen breaking
    game.shake?.(.45, 12);
  }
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
      mark.next = now + 1;
    } else if (!repeat) {
      // a new 次元斬絕 restarts the bleed; follow-up cuts of the same effect only refresh it
      mark.next = now + 1;
      mark.ticks = 0;
    }
    mark.until = now + b.seconds;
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
// kit.trueHit ignores hiddenUntil, but the engine's damageEnemy returns at once
// for a hidden enemy, so the fallback lifts the hidden state for that one call.
function hit(game, kit, enemy, amount, color) {
  try {
    if (typeof kit.trueHit === "function") return kit.trueHit(game, enemy, amount, color);
    const hidden = enemy.hiddenUntil, wasHidden = hidden > (game.time ?? 0);
    if (wasHidden) enemy.hiddenUntil = 0;
    try { game.damageEnemy?.(enemy, amount, { final: true, src: game.basicAttack, part: enmaZetsuName(), numColor: color }); }
    finally { if (wasHidden) enemy.hiddenUntil = hidden; }
  } catch (error) { console.error("[enma]", error); }
}
const kit = game => game?.enma?.kit ?? {};

// Every battle step: boss bleed and the end of the slows; the counter badge.
export function enmaTick(game, dt) {
  const state = game?.enma;
  if (!state) return;
  stormTick(game, state);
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
  state.storm = null;
}

// ---- 斬痕: the slash mark on every enemy a 次元斬 hits ------------------------

// The engine calls hit.afterHit(game, enemy, damage, opts) for every hit of
// the attack that lands (the main target and every other enemy in the fan),
// so the mark appears exactly on the enemies that were hit, never on a miss.
function armHitFx(game, weapon) {
  const prev = weapon.cfg.hit;
  weapon.cfg = {
    ...weapon.cfg,
    hit: (level, self) => {
      let base = {};
      try { base = (typeof prev === "function" ? prev(level, self) : prev) ?? {}; } catch {}
      const prevAfter = base.afterHit;
      return {
        ...base,
        afterHit(g, enemy, amount, opts) {
          try { prevAfter?.call(base, g, enemy, amount, opts); } catch {}
          spawnHitFx(g ?? game, enemy);
        },
      };
    },
  };
}

// Enemy size in world units: its sprite height, else its collision radius.
function enemySize(enemy) {
  const h = enemy?.sprite?.height, r = enemy?.radius ?? enemy?.def?.radius;
  const scale = enemy?.def?.scale ?? 1;
  if (h > 0) return Math.max(28, Math.min(260, h));
  if (r > 0) return Math.max(28, Math.min(260, r * 2.6));
  return 64 * scale;
}

// Starts (or restarts) the slash mark on one enemy. Returns the mark.
export function spawnHitFx(game, enemy, now = performance.now()) {
  const state = game?.enma;
  if (!state || !enemy || !Number.isFinite(enemy.x) || !Number.isFinite(enemy.y)) return null;
  const list = state.hitFx ?? (state.hitFx = []);
  let mark = list.find(m => m.enemy === enemy);
  if (mark) list.splice(list.indexOf(mark), 1);
  else { mark = { enemy, seed: Math.random() * Math.PI * 2 }; state.hitFxSpawned = (state.hitFxSpawned ?? 0) + 1; }
  Object.assign(mark, { born: now, x: enemy.x, y: enemy.y, size: enemySize(enemy) });
  list.push(mark);
  while (list.length > ENMA.hitFx.cap) list.shift();
  startHitFxLoop(game);
  return mark;
}

// Drops marks older than ENMA.hitFx.ms. Returns the live marks.
export function pruneHitFx(game, now = performance.now()) {
  const state = game?.enma;
  if (!state?.hitFx?.length) return [];
  state.hitFx = state.hitFx.filter(m => now - m.born < ENMA.hitFx.ms && now >= m.born - 1);
  return state.hitFx;
}

let fxCanvas = null, fxLoop = 0, fxGame = null;
function startHitFxLoop(game, doc = globalThis.document, win = globalThis.window) {
  fxGame = game;
  if (!doc?.body || !win?.requestAnimationFrame || fxLoop) return;
  const step = () => {
    fxLoop = 0;
    const g = fxGame, live = pruneHitFx(g);
    const over = !g || g.state === "over" || g.destroyed;
    drawHitFx(g, over ? [] : live, doc, win);
    if (live.length && !over) fxLoop = win.requestAnimationFrame(step);
    else if (over) { fxCanvas?.remove(); fxCanvas = null; }
  };
  fxLoop = win.requestAnimationFrame(step);
}

// Screen position of a world point (CSS px of the window).
function projector(game) {
  if (typeof game?.screenPos === "function") return (x, y, lift = 0) => game.screenPos(x, y, lift);
  const w = game?.world3d;
  if (w && typeof w.project === "function") return (x, y) => w.project(x, y);
  return null;
}

function drawHitFx(game, live, doc, win) {
  if (!live.length) { if (fxCanvas) fxCanvas.style.display = "none"; return; }
  const project = projector(game);
  if (!project) return;
  if (!fxCanvas || !fxCanvas.isConnected) {
    fxCanvas = doc.getElementById("enma-hitfx") ?? doc.createElement("canvas");
    fxCanvas.id = "enma-hitfx";
    if (!fxCanvas.isConnected) doc.body.append(fxCanvas);
  }
  const dpr = Math.min(2, win.devicePixelRatio || 1), W = win.innerWidth, H = win.innerHeight;
  if (fxCanvas.width !== Math.round(W * dpr) || fxCanvas.height !== Math.round(H * dpr)) {
    fxCanvas.width = Math.round(W * dpr); fxCanvas.height = Math.round(H * dpr);
    fxCanvas.style.width = W + "px"; fxCanvas.style.height = H + "px";
  }
  fxCanvas.style.display = "block";
  const ctx = fxCanvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const now = performance.now();
  for (const m of live) {
    const e = m.enemy;
    if (e && !e.removed && Number.isFinite(e.x)) { m.x = e.x; m.y = e.y; }
    const foot = project(m.x, m.y, 0);
    if (!foot || foot.x < -1e4) continue;
    let scale = 1;
    try { scale = game.pixelScale?.(m.x, m.y) ?? 1; } catch {}
    if (!(scale > 0)) { const q = project(m.x + 20, m.y, 0); scale = Math.hypot(q.x - foot.x, q.y - foot.y) / 20 || 1; }
    const cx = foot.x, cy = foot.y - m.size * .48 * scale;
    if (cx < -200 || cy < -200 || cx > W + 200 || cy > H + 200) continue;
    drawWrapMark(ctx, cx, cy, m.size * scale, (now - m.born) / ENMA.hitFx.ms, m.seed, ENMA.hitFx.slashes);
  }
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
#enma-hitfx{position:fixed;inset:0;z-index:4;pointer-events:none}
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
