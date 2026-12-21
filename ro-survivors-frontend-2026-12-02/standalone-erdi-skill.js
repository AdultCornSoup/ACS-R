// 二弟's active skill 「總有刁民想害朕！」 (erdi_roar).
//
// With the 兔二弟 pet out in a normal battle the HUD gets one extra button,
// just right of the skill bar (R on a keyboard, tap on a phone). A cast:
//   - 二弟 shouts the line in his speech bubble and a dust shockwave (the
//     str_dust of his trial's 兔兔震地波) bursts around the player;
//   - enemies within ERDI_SKILL.radius are knocked back and stunned 1.5 s;
//     bosses and MVPs cannot be stunned or pushed, they are slowed 30% 1.5 s;
//   - the player takes 30% less damage for 4 s (the "erdiRoar" buff, shown in
//     the buff row; erdiRoarDamage in standalone-erdi.js applies it);
//   - no damage. Cooldown 45 s at Leal (忠誠, MAX intimacy), otherwise 60 s.
//   - at Leal the range is the whole screen: every enemy on screen is hit,
//     and the dust shockwave is spread over the screen.
// Q would be the obvious key but Q / E already turn the battle camera, so the
// skill uses R, the next free key on that row.
// Like the other pet effects it is off in the erdi trial and in PvP.

import { ERDI_STAGE, ERDI_ROAR_BUFF } from "./standalone-erdi.js";

export const ERDI_SKILL = Object.freeze({
  id: "erdi_roar",
  icon: "erdi_roar",
  key: "r",
  radius: 200,       // the revive shockwave's radius (perkRevive knocks back within 200)
  screenBursts: 9,   // at Leal: dust bursts spread around the player, over the screen
  knock: 320,        // the Enlarge Weight brace push
  stun: 1.5,
  bossSlow: .3,      // bosses and MVPs: 30% slower instead of a stun
  slowTime: 1.5,
  reduction: .3,     // 30% less damage taken
  guardTime: 4,
  cooldown: Object.freeze({ max: 45, base: 60 }),
  emote: 5,          // the angry emote of the pet's hurt line
});

let translate = (es, en, zh) => zh;
const t = (...args) => translate(...args);
export const setErdiSkillText = tr => { if (tr) translate = tr; };

export const erdiSkillName = () => t("¡Siempre hay plebeyos que quieren hacerme daño!", "There's always some peasant out to get Us!",
  "總有刁民想害朕！", "Sempre tem plebeu querendo me fazer mal!", "朕を害そうとする刁民が絶えぬ！");

export function erdiSkillText(level = 1) {
  const cd = erdiSkillCooldown(level);
  return t(`Empuja y aturde {s} s a ${level >= 2 ? "todos los enemigos en pantalla" : "los enemigos cercanos"} (jefes y MVP: −30% de velocidad), y recibes −30% de daño {g} s. Sin daño. Recarga {c} s.`,
    `Knocks back and stuns ${level >= 2 ? "every enemy on screen" : "nearby enemies"} for {s} s (bosses and MVPs: 30% slower), and you take 30% less damage for {g} s. No damage. Cooldown {c} s.`,
    (level >= 2 ? "震退全畫面敵人" : "震退周圍敵人") + "並暈眩 {s} 秒（BOSS／MVP 改為減速 30%），自身受到傷害 -30% 持續 {g} 秒；不造成傷害。冷卻 {c} 秒。",
    `Empurra e atordoa ${level >= 2 ? "todos os inimigos na tela" : "inimigos próximos"} por {s} s (chefes e MVPs: 30% mais lentos), e você recebe 30% menos dano por {g} s. Sem dano. Recarga {c} s.`,
    `${level >= 2 ? "画面全体の敵" : "周囲の敵"}をノックバックし{s}秒スタン（ボス・MVPは30%減速）、自分の被ダメージ-30%を{g}秒。ダメージなし。再使用{c}秒。`)
    .replace("{s}", String(ERDI_SKILL.stun)).replace("{g}", String(ERDI_SKILL.guardTime)).replace("{c}", String(cd));
}

// The buff row entry for the guard (the bundle's buff table, key ERDI_ROAR_BUFF).
export const erdiRoarBuffInfo = Object.freeze({
  color: 0xffc46b,
  text: value => t("−{n}% de daño recibido", "{n}% less damage taken", "受到的傷害 -{n}%", "−{n}% de dano recebido", "被ダメージ-{n}%")
    .replace("{n}", String(Math.round(value * 100))),
});

// The buff tooltip's title (the bundle falls back to the skill id).
export const erdiSkillLabel = id => id === ERDI_SKILL.id ? erdiSkillName() : id;

export const erdiSkillCooldown = level => level >= 2 ? ERDI_SKILL.cooldown.max : ERDI_SKILL.cooldown.base;

const isPvp = game => !!(game.pvp || game.duel || game.standaloneParty?.room?.pvpRules === "duel");

// 0: no skill; 1: below Leal; 2: Leal. applyErdiPet sets stats.ext.erdiGuard
// only while the erdi pet is out and allowed (never for PvP fighters).
export function erdiSkillLevel(game) {
  if (!game || game.stageId === ERDI_STAGE || game.script?.erdiTrial || isPvp(game) || game.coop?.replica) return 0;
  return Math.min(2, game.stats?.ext?.erdiGuard ?? 0);
}

const skillState = game => game.erdiSkill ?? (game.erdiSkill = { readyAt: 0, total: 0, slowed: [] });

// Seconds left on the cooldown (0 when ready).
export function erdiSkillLeft(game) {
  const state = game.erdiSkill;
  return state ? Math.max(0, state.readyAt - game.time) : 0;
}

export function erdiSkillReady(game) {
  return erdiSkillLevel(game) > 0 && game.state === "playing" && !game.player?.dead && erdiSkillLeft(game) <= 0;
}

// Ends the boss slows that ran out (or all of them with all = true).
export function releaseErdiSlows(game, all = false) {
  const state = game.erdiSkill;
  if (!state?.slowed?.length) return;
  state.slowed = state.slowed.filter(entry => {
    if (!all && entry.until > game.time && !entry.enemy.dead) return true;
    entry.enemy.speedMult = (entry.enemy.speedMult ?? 1) / (1 - ERDI_SKILL.bossSlow);
    entry.enemy.erdiSlowUntil = 0;
    return false;
  });
}

// One str_dust burst, the shockwave of his trial's 兔兔震地波 (radius 230
// there), plus its screen shake. More bursts would hide the whole screen.
function shockwave(game, kit, x, y, fullScreen = false) {
  const fx = kit.strFx?.("str_dust", x, y, fullScreen ? 2.2 : 1);
  if (fx) game.addFx?.(fx);
  if (fullScreen) screenBursts(game, kit, x, y);
  game.shake?.(.3, 7);
  try { kit.audio?.play?.("ef_magnumbreak", .45, 2); } catch {}
}

// Extra dust bursts spread over the visible area around the player (Leal).
function screenBursts(game, kit, x, y) {
  if (!kit.strFx) return;
  const reach = 260;
  for (let i = 0; i < ERDI_SKILL.screenBursts - 1; i++) {
    const a = i / (ERDI_SKILL.screenBursts - 1) * Math.PI * 2;
    const r = reach * (i % 2 ? .55 : 1);
    try {
      const fx = kit.strFx("str_dust", x + Math.cos(a) * r * 1.4, y + Math.sin(a) * r, 1.3);
      if (fx) game.addFx?.(fx);
    } catch {}
  }
}

const onScreen = (game, enemy) => {
  try { if (typeof game.onScreen === "function") return game.onScreen(enemy.x, enemy.y); } catch {}
  return true;
};

// The enemies the roar reaches: within ERDI_SKILL.radius, or at Leal (level 2)
// every enemy on screen.
export function erdiSkillTargets(game, level = erdiSkillLevel(game)) {
  const p = game.player;
  if (level >= 2) return (game.enemies ?? []).filter(e => e && !e.dead && !e.removed && !(e.hiddenUntil > game.time) && onScreen(game, e));
  return (game.enemiesInRadius?.(p.x, p.y, ERDI_SKILL.radius) ?? [])
    .filter(enemy => !enemy.dead && !(Math.hypot(enemy.x - p.x, enemy.y - p.y) > ERDI_SKILL.radius + (enemy.def?.radius ?? 0)));
}

// Casts the skill. Returns null when it is not ready, else what it hit.
export function castErdiSkill(game, kit = {}) {
  if (!erdiSkillReady(game)) return null;
  const level = erdiSkillLevel(game);
  const state = skillState(game);
  const total = erdiSkillCooldown(level);
  state.total = total;
  state.readyAt = game.time + total;
  const p = game.player;
  const result = { stunned: 0, slowed: 0, level, cooldown: total };
  const near = erdiSkillTargets(game, level);
  result.fullScreen = level >= 2;
  for (const enemy of near) {
    if (enemy.def?.boss) {
      if (!(enemy.erdiSlowUntil > game.time)) {
        enemy.speedMult = (enemy.speedMult ?? 1) * (1 - ERDI_SKILL.bossSlow);
        state.slowed.push({ enemy, until: game.time + ERDI_SKILL.slowTime });
      }
      enemy.erdiSlowUntil = game.time + ERDI_SKILL.slowTime;
      const entry = state.slowed.find(value => value.enemy === enemy);
      if (entry) entry.until = enemy.erdiSlowUntil;
      result.slowed++;
      continue;
    }
    // Push first: a stunned enemy is "stopped" and ignores knockback.
    game.applyStatus(enemy, { knock: ERDI_SKILL.knock, fromX: p.x, fromY: p.y });
    game.applyStatus(enemy, { stun: ERDI_SKILL.stun });
    result.stunned++;
  }
  game.addBuff?.(ERDI_ROAR_BUFF, ERDI_SKILL.reduction, ERDI_SKILL.guardTime, ERDI_SKILL.id);
  shockwave(game, kit, p.x, p.y, level >= 2);
  const line = erdiSkillName();
  if (game.petTalk && !game.petTalk.off) game.petTalk.say([line], ERDI_SKILL.emote);
  else game.events?.onAnnounce?.(line);
  return result;
}

// ---- HUD button -------------------------------------------------------------

const STYLE = `
#erdi-skill{position:fixed;z-index:6;width:58px;height:58px;padding:0;border-radius:50%;pointer-events:auto;cursor:pointer;
  touch-action:none;-webkit-user-select:none;user-select:none;background:var(--hud-panel,#f6f8fd);border:1px solid var(--ro-border,#6b7ba8);
  box-shadow:var(--hud-shadow,0 2px 6px #0004);transition:transform .08s}
#erdi-skill.hidden{display:none}
#erdi-skill.skill-slot{overflow:visible}
#erdi-skill .erdi-face{position:absolute;inset:3px;border-radius:50%;overflow:hidden}
#erdi-skill .erdi-face img{width:100%;height:100%;display:block;image-rendering:auto}
#erdi-skill .cd{inset:3px;border-radius:50%}
#erdi-skill .cdt{font-size:18px}
#erdi-skill kbd{position:absolute;right:-3px;bottom:-3px;min-width:16px;height:16px;padding:0 3px;border-radius:5px;box-sizing:border-box;
  font:900 10px/14px Nunito,"Segoe UI",sans-serif;text-align:center;color:#fff;background:#3a559ad9;border:1px solid #fff;pointer-events:none}
html.touch #erdi-skill kbd{display:none}
#erdi-skill.down{transform:scale(.92)}
#erdi-skill.ready{box-shadow:0 0 0 2px #ffc46b,0 0 10px #ffb347cc,var(--hud-shadow,0 2px 6px #0004)}
html.touch #erdi-skill{width:52px;height:52px}
`;

const typing = target => !!target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName ?? ""));

// Portrait phones: the skill bar spans the bottom and the consumables row
// (#runitems) sits right above it, so "above the bar's right end" landed on
// that row's stats button, under the right-side auto strip. Put the button
// instead just above the consumables row, left of the auto strip (#battle-controls),
// still in the right thumb's reach. Landscape phones and desktop keep the spot below.
export function erdiPortraitPhoneSpot(items, controls, size, view) {
  const gap = 8, margin = 8;
  const stripLeft = controls && controls.width > 0 ? controls.left : view.width - margin;
  const left = Math.max(margin, Math.min(stripLeft - gap - size, view.width - size - margin));
  const top = Math.max(margin, items.top - gap - size);
  return { left: Math.round(left), top: Math.round(top) };
}

// Places the button just right of the skill bar, centred on it; when that
// would leave the screen, it goes above the bar's right end.
export function erdiButtonSpot(bar, size, view) {
  const gap = 10, margin = 8;
  let left = bar.right + gap, top = bar.top + bar.height / 2 - size / 2;
  if (left + size > view.width - margin) { left = bar.right - size; top = bar.top - size - gap; }
  top = Math.min(top, view.height - size - margin);
  return { left: Math.round(left), top: Math.round(top) };
}

export function mountErdiSkill({ game, text, icon, kit = {}, doc = globalThis.document, win = globalThis.window }) {
  if (!game || !doc?.body) return null;
  setErdiSkillText(text);
  if (!doc.getElementById("erdi-skill-style")) {
    const style = doc.createElement("style");
    style.id = "erdi-skill-style";
    style.textContent = STYLE;
    doc.head.append(style);
  }
  doc.getElementById("erdi-skill")?.remove();
  const button = doc.createElement("button");
  button.type = "button";
  button.id = "erdi-skill";
  button.className = "skill-slot hidden";
  button.dataset.skill = ERDI_SKILL.id;
  button.innerHTML = '<span class="erdi-face"><img alt=""></span><div class="cd"></div><span class="cdt"></span><kbd>' + ERDI_SKILL.key.toUpperCase() + "</kbd>";
  const img = button.querySelector("img"), cd = button.querySelector(".cd"), cdt = button.querySelector(".cdt");
  const src = typeof icon === "function" ? icon() : icon;
  if (src) img.src = src;
  doc.body.append(button);
  const cast = () => {
    const result = castErdiSkill(game, kit);
    if (result) { button.classList.remove("cast"); void button.offsetWidth; button.classList.add("cast"); }
    update();
    return result;
  };
  const onDown = event => {
    event.preventDefault();
    event.stopPropagation();
    button.classList.add("down");
    cast();
  };
  const onUp = () => button.classList.remove("down");
  const onKey = event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
    if ((event.key ?? "").toLowerCase() !== ERDI_SKILL.key && event.code !== "KeyR") return;
    if (erdiSkillLevel(game) <= 0) return;
    event.preventDefault();
    cast();
  };
  button.addEventListener("pointerdown", onDown);
  button.addEventListener("pointerup", onUp);
  button.addEventListener("pointerleave", onUp);
  button.addEventListener("pointercancel", onUp);
  button.addEventListener("click", event => event.stopPropagation());
  win?.addEventListener("keydown", onKey);
  let lastSig = "", lastSpot = "", lastLevel = -1;
  function place() {
    const bar = doc.getElementById("skillbar");
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    if (!rect.width) return;
    const size = button.offsetWidth || 58;
    const view = { width: win?.innerWidth ?? 1280, height: win?.innerHeight ?? 900 };
    let spot = erdiButtonSpot(rect, size, view);
    const items = doc.getElementById("runitems");
    if (items && doc.documentElement.classList.contains("phone-ui") && view.height > view.width
      && (win?.matchMedia?.("(orientation: portrait)").matches ?? true)) {
      const itemsRect = items.getBoundingClientRect();
      if (itemsRect.width) {
        const controls = doc.getElementById("battle-controls");
        const controlsRect = controls && !controls.hidden ? controls.getBoundingClientRect() : null;
        spot = erdiPortraitPhoneSpot(itemsRect, controlsRect, size, view);
      }
    }
    const sig = spot.left + "," + spot.top;
    if (sig === lastSpot) return;
    lastSpot = sig;
    button.style.left = spot.left + "px";
    button.style.top = spot.top + "px";
  }
  function update() {
    releaseErdiSlows(game);
    const level = erdiSkillLevel(game);
    const hud = doc.getElementById("hud");
    const shown = level > 0 && game.state !== "over" && !(hud && hud.classList.contains("hidden"));
    button.classList.toggle("hidden", !shown);
    if (!shown) return;
    if (level !== lastLevel) {
      lastLevel = level;
      button.title = erdiSkillName() + " (" + ERDI_SKILL.key.toUpperCase() + ")\n" + erdiSkillText(level);
      button.setAttribute("aria-label", erdiSkillName());
    }
    if (!img.getAttribute("src")) { const value = typeof icon === "function" ? icon() : icon; if (value) img.src = value; }
    place();
    const left = erdiSkillLeft(game), total = game.erdiSkill?.total || erdiSkillCooldown(level);
    const sig = Math.ceil(left) + "|" + (left > 0 ? (left / total).toFixed(3) : "0");
    if (sig === lastSig) return;
    lastSig = sig;
    cd.style.setProperty("--p", left > 0 ? (left / total).toFixed(3) : "0");
    cdt.textContent = left > 0 ? String(Math.ceil(left)) : "";
    button.classList.toggle("ready", left <= 0);
  }
  update();
  return {
    button, cast, update,
    destroy() {
      win?.removeEventListener("keydown", onKey);
      releaseErdiSlows(game, true);
      button.remove();
    },
  };
}
