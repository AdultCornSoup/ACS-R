// 兔二弟: a lying bunny on the fountain plaza, just east of the fountain.
// Talking to him offers a solo trial. In the trial he stands up and is
// invincible. The player has to last ERDI_TRIAL.seconds while dodging his
// telegraphed skills. Each skill hit counts, and ERDI_TRIAL.maxHits hits fail
// the trial. A hit always takes ERDI_TRIAL.hitShare of max HP but never kills,
// so the fail is counted in hits and does not depend on HP, defence,
// revives or pets. Lasting the full time knocks him over (the plaza art). The
// player then gets the title 「二弟認可的BRO」 (character.erdiBro). Each
// character's first clear also gives the 兔二弟 pet egg (character.erdiEgg).
//
// The pet "erdi" is registered with the other pets (main bundle, Ft()). It only
// comes from this trial: canDrop() is false and the trial boss never dies.
// Its ability depends on the intimacy tier, like every pet:
//   below Leal (忠誠): lethal hit leaves 1 HP and 2 s invincibility, at most
//                      twice per rolling 2 minutes; 1 full-HP revive per run.
//   Leal (MAX):        the same guard at most once per 60 s; all stats +20,
//                      max HP +20%; 2 full-HP revives per run.
// Pet effects are left out inside the trial and in PvP (erdiPetAllowed,
// erdiGuard).

export const ERDI_NPC = Object.freeze({ id: "erdi", sheet: "npc_erdi", x: 280, y: 45, dir: 0 });
export const ERDI_STAGE = "erdi_trial";
export const ERDI_EGG = 9150;
export const ERDI_TRIAL = Object.freeze({ seconds: 30, maxHits: 10, hitShare: .1, invulnerable: .6, exitDelay: 2600 });
export const ERDI_GUARD = Object.freeze({
  base: { charges: 2, window: 120 }, // below Leal: twice per rolling 2 minutes
  max: { charges: 1, window: 60 },   // Leal: once per 60 seconds
  hp: 1, invincible: 2,
});
const STATS = ["str", "agi", "vit", "int", "dex", "luk"];

let translate = (es, en, zh) => zh;
const t = (...args) => translate(...args);
export const erdiName = () => t("Conejo Erdi", "Bunny Erdi", "兔二弟", "Coelho Erdi", "ウサギ二弟");
export const erdiTitle = () => t("Bro aprobado por Erdi", "Erdi-approved BRO", "二弟認可的BRO", "BRO aprovado por Erdi", "二弟公認のBRO");

// ---- pet -----------------------------------------------------------------

// The intimacy multiplier is 1 at Leal (910+), the top tier; lower tiers give
// .5 / .75. Anything below 1 is "not loyal yet".
const isMax = mult => mult >= 1 - 1e-9;

export function erdiPetText(mult) {
  const guard = isMax(mult)
    ? t("Golpe mortal: quedas con 1 HP e invencible 2 s (1 vez cada 60 s)",
      "Lethal hit: survive with 1 HP and 2 s invincibility (once per 60 s)",
      "致命傷害時保留 1 HP 並無敵 2 秒（每 60 秒 1 次）",
      "Golpe fatal: fica com 1 HP e invencível 2 s (1 vez a cada 60 s)",
      "致命傷でHP1残り2秒無敵（60秒に1回）")
    : t("Golpe mortal: quedas con 1 HP e invencible 2 s (máx. 2 veces cada 2 min)",
      "Lethal hit: survive with 1 HP and 2 s invincibility (up to twice per 2 min)",
      "致命傷害時保留 1 HP 並無敵 2 秒（每 2 分鐘最多 2 次）",
      "Golpe fatal: fica com 1 HP e invencível 2 s (até 2 vezes a cada 2 min)",
      "致命傷でHP1残り2秒無敵（2分に最大2回）");
  const revive = isMax(mult)
    ? t("Revives 2 veces por partida con toda la vida", "Revive with full HP twice per run",
      "每場可滿血復活 2 次", "Revive com vida cheia 2 vezes por partida", "1回の出撃で2回HP全快復活")
    : t("Revives una vez por partida con toda la vida", "Revive with full HP once per run",
      "每場可滿血復活 1 次", "Revive com vida cheia 1 vez por partida", "1回の出撃で1回HP全快復活");
  const skill = t("Habilidad activa (R / botón) «¡Siempre hay plebeyos que quieren hacerme daño!»: empuja y aturde a los enemigos cercanos, −30% de daño recibido; recarga {c} s",
    "Active skill (R / button) “There's always some peasant out to get Us!”: knocks back and stuns nearby enemies, 30% less damage taken; cooldown {c} s",
    "主動技能（R 鍵／觸控按鈕）「總有刁民想害朕！」：震退並暈眩周圍敵人、受到傷害 -30%；冷卻 {c} 秒",
    "Habilidade ativa (R / botão) “Sempre tem plebeu querendo me fazer mal!”: empurra e atordoa inimigos próximos, −30% de dano recebido; recarga {c} s",
    "アクティブスキル（R／ボタン）「朕を害そうとする刁民が絶えぬ！」：周囲の敵をノックバック＆スタン、被ダメージ-30%；再使用{c}秒")
    .replace("{c}", String(isMax(mult) ? 45 : 60));
  const extra = isMax(mult) ? [t("Todos los atributos +20", "All stats +20", "全屬性 +20", "Todos os atributos +20", "全ステータス+20"),
    t("+20% de HP máximo", "+20% max HP", "最大 HP +20%", "+20% de HP máximo", "最大HP+20%")] : [];
  return [guard, ...extra, revive, skill].join(" · ");
}

export function applyErdiPet(stats, mult) {
  const max = isMax(mult);
  stats.revives = (stats.revives ?? 0) + (max ? 2 : 1);
  stats.ext = stats.ext ?? {};
  stats.ext.erdiGuard = Math.max(stats.ext.erdiGuard ?? 0, max ? 2 : 1);
  if (max) {
    for (const id of STATS) stats[id] = (stats[id] ?? 0) + 20;
    stats.maxHpPct = (stats.maxHpPct ?? 0) + .2;
  }
}

export const ERDI_BONUSES = Object.freeze([Object.freeze({ apply: applyErdiPet, text: erdiPetText })]);

export const ERDI_PET = Object.freeze({
  scale: 1, // the sheet is drawn 42 px tall: half a player character
  extraGap: 0,
  canDrop: () => false,
  hint(text) {
    return text("Supera la prueba del Conejo Erdi en la plaza (el huevo, la primera vez de cada personaje).",
      "Pass Bunny Erdi's trial on the plaza (egg on each character's first clear).",
      "通過噴泉廣場兔二弟的試煉（每個角色首次通關獲得寵物蛋）。",
      "Passe na prova do Coelho Erdi na praça (ovo na primeira vez de cada personagem).",
      "広場のウサギ二弟の試練を突破（各キャラ初回クリアで卵）。");
  },
  lines(text) {
    return {
      start: [text("¡Bro, vamos!", "Let's go, bro!", "BRO，走起！", "Bora, bro!", "行くぞ、BRO！")],
      hurt: [text("¡Nadie toca a mi bro!", "Nobody touches my bro!", "誰敢動朕的BRO！", "Ninguém toca no meu bro!", "朕のBROに手を出すな！")],
      streak: [text("¡Eres un bro de verdad!", "A true bro!", "不愧是合格的BRO！", "Um bro de verdade!", "さすが合格のBRO！")],
      death: [text("Descansa, bro.", "Rest up, bro.", "BRO，先休息吧。", "Descansa, bro.", "BRO、休もう。")],
    };
  },
});

// Off inside the trial and for PvP fighters (snapshot or build).
let trialLaunching = false;
export function erdiPetAllowed(character, petId) {
  if (petId !== "erdi") return true;
  return !trialLaunching && !character?.pvpPets && !character?.pvpWeapon && !character?.pvpShield;
}

// The 「總有刁民想害朕！」 skill's guard (standalone-erdi-skill.js): the buff
// value is the share of damage it takes off.
export const ERDI_ROAR_BUFF = "erdiRoar";
export function erdiRoarDamage(game, damage) {
  const cut = game?.buffValue?.(ERDI_ROAR_BUFF) ?? 0;
  if (!(cut > 0) || !(damage > 0) || game.stageId === ERDI_STAGE || game.pvp) return damage;
  return Math.max(1, Math.round(damage * (1 - Math.min(.9, cut))));
}

// Called by hurtPlayer just before the damage is taken from HP. Returns the
// damage to take.
export function erdiGuard(game, damage) {
  damage = erdiRoarDamage(game, damage);
  const level = game?.stats?.ext?.erdiGuard ?? 0;
  if (!level || game.stageId === ERDI_STAGE || game.pvp || !(damage >= game.hp) || game.hp <= ERDI_GUARD.hp) return damage;
  const rule = level >= 2 ? ERDI_GUARD.max : ERDI_GUARD.base;
  const now = game.time;
  const log = (game.erdiGuardLog ?? []).filter(at => now - at < rule.window);
  if (log.length >= rule.charges) { game.erdiGuardLog = log; return damage; }
  log.push(now);
  game.erdiGuardLog = log;
  game.addBuff?.("immune", 1, ERDI_GUARD.invincible);
  try { game.passiveFx?.("blessing"); } catch {} // a flash of light on the player
  return Math.max(0, game.hp - ERDI_GUARD.hp);
}

// ---- trial stage -----------------------------------------------------------

export const ERDI_MONSTER = Object.freeze({
  id: "erdi", name: "兔二弟", level: 99, hp: 1e9, speed: 0, damage: 0, exp: 0, radius: 34, boss: "mvp",
});

export const ERDI_SCRIPT = Object.freeze({
  map: "endless", bgm: "endless", runLength: 1e9, charExp: 0, jobExp: 0, jobCap: 1, gemExp: 0,
  waves: [{ from: 0, to: 1e9, pool: ["poring"], perSecond: 0, maxAlive: 0 }],
  // Never reached: listed so the sheets load with the stage.
  bosses: [{ t: 1e9, id: "erdi" }],
  sheets: ["npc_erdi", "fx_arrow", "fx_blast", "fx_smoke"],
  erdiTrial: true,
});

// Every hurtPlayer is ignored in the trial: only the trial's own hits count.
export const erdiBlocksHurt = game => game?.stageId === ERDI_STAGE;

export function erdiTrialHit(state, hitShare = ERDI_TRIAL.hitShare) {
  if (state.done || state.time < state.safeUntil) return null;
  state.hits += 1;
  state.safeUntil = state.time + ERDI_TRIAL.invulnerable;
  if (state.hits >= ERDI_TRIAL.maxHits) state.done = "fail";
  return { hits: state.hits, share: hitShare, fail: state.done === "fail" };
}

// HP after one hit: hitShare of max HP, never below 1.
export const erdiHitHp = (hp, maxHp, share = ERDI_TRIAL.hitShare) => Math.max(1, hp - maxHp * share);

// The skill rotation. Each entry names an MVP pattern it borrows from.
export const ERDI_SKILLS = Object.freeze([
  { id: "carrot_meteor", from: "Dark Lord / Maya: Meteor Storm", zh: "胡蘿蔔流星雨" },
  { id: "bunny_quake", from: "Baphomet / Orc Lord: Earthquake", zh: "兔兔震地波" },
  { id: "carrot_volley", from: "Hydra / Archer Skeleton: arrow fan", zh: "蘿蔔飛彈連射" },
  { id: "thunder_chase", from: "Lord of Death: chasing Lightning", zh: "雷霆追擊" },
  { id: "cross_slash", from: "Thanatos: cross of blasts", zh: "十字斬擊" },
]);

// Rewards for a clear. Mutates character and pets; first is the egg flag.
export function grantErdiClear(character, pets, now = Date.now()) {
  const first = !character.erdiEgg;
  const prev = character.erdiBro && typeof character.erdiBro === "object" ? character.erdiBro : null;
  character.erdiBro = { at: prev?.at ?? now, last: now, clears: (prev?.clears ?? 0) + 1 };
  let hatched = false;
  if (first) {
    character.erdiEgg = true;
    pets.pets = pets.pets ?? {};
    if (!pets.pets.erdi) { pets.pets.erdi = { intimacy: 250, at: now }; hatched = true; }
  }
  return { first, hatched };
}

export const hasErdiTitle = character => !!character?.erdiBro;

let session = null; // { charId, getCharacter, saveCharacter, pets, endBattle, showDialog }

function hud() {
  let el = document.getElementById("erdi-hud");
  if (!el) {
    el = document.createElement("div");
    el.id = "erdi-hud";
    el.style.cssText = "position:fixed;top:72px;left:50%;transform:translateX(-50%);z-index:40;pointer-events:none;" +
      "display:flex;gap:14px;align-items:center;padding:6px 16px;border-radius:12px;background:rgba(40,12,40,.78);" +
      "border:2px solid #ff9ccf;color:#fff;font:700 18px/1.2 sans-serif;text-shadow:0 1px 2px #000";
    el.innerHTML = '<span>' + t("Prueba de Erdi", "Erdi's trial", "二弟的試煉", "Prova do Erdi", "二弟の試練") +
      '</span><span data-erdi-time></span><span data-erdi-hits></span>';
    document.body.append(el);
  }
  return el;
}
const removeHud = () => { if (typeof document !== "undefined") document.getElementById("erdi-hud")?.remove(); };

function drawHud(state) {
  const el = hud();
  const left = Math.max(0, ERDI_TRIAL.seconds - state.time);
  el.querySelector("[data-erdi-time]").textContent = "⏱ " + left.toFixed(1) + "s";
  const hits = el.querySelector("[data-erdi-hits]");
  hits.textContent = t("Golpes", "Hits", "被擊中", "Golpes", "被弾") + " " + state.hits + "/" + ERDI_TRIAL.maxHits;
  hits.style.color = state.hits >= 7 ? "#ff6b6b" : "#fff";
}

const rnd = () => Math.random();

function hitPlayer(game, kit) {
  const state = game.erdi;
  const hit = erdiTrialHit(state);
  if (!hit) return;
  const max = game.stats.maxHp;
  const before = game.hp;
  game.hp = erdiHitHp(game.hp, max);
  const p = game.player;
  game.addNumber?.(Math.round(before - game.hp), p.x, p.y, 70, 16733525, 1.6);
  game.shake?.(.12, 4);
  kit.audio?.play?.("ef_hit2", .5, 3);
  drawHud(state);
  if (hit.fail) fail(game, kit);
}

function strike(game, kit, x, y, r, warn, fx, onBoom) {
  const state = game.erdi;
  game.groundWarning(x, y, r, warn, state.boss, () => {
    if (state.done) return;
    const f = fx && kit.strFx?.(fx, x, y);
    if (f) game.addFx(f);
    onBoom?.();
    const p = game.player;
    if (Math.hypot(p.x - x, p.y - y) < r + 8) hitPlayer(game, kit);
  });
}

function projectile(game, kit, x, y, angle, speed, range) {
  const state = game.erdi;
  if (!kit.Sprite || !kit.Container || !kit.assets) return;
  const view = new kit.Container();
  const sprite = new kit.Sprite(kit.assets.sheet("fx_arrow"), "a2");
  sprite.scale.set(1.2);
  view.addChild(sprite);
  const vx = Math.cos(angle) * speed, vy = Math.sin(angle) * speed;
  let travelled = 0;
  const fx = {
    view, upright: true, lift: 35, anchor: { x, y },
    update(ms) {
      const dt = ms / 1000;
      x += vx * dt; y += vy * dt; travelled += speed * dt;
      fx.anchor = { x, y };
      const a = game.world3d.project(x, y), b = game.world3d.project(x + vx * .05, y + vy * .05);
      sprite.rotation = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI;
      if (state.done) return true;
      const p = game.player;
      if (Math.hypot(p.x - x, p.y - y) < 24) { hitPlayer(game, kit); return true; }
      return travelled > range;
    },
  };
  game.addFx(fx);
}

// Casts one skill; returns its length in seconds (the next starts after it).
function cast(game, kit, index) {
  const state = game.erdi, boss = state.boss, p = game.player;
  const hard = state.time >= 15; // second half: more and faster
  // He does not walk: like Baphomet he blinks back next to a player who ran off.
  if (Math.hypot(p.x - boss.x, p.y - boss.y) > 300) {
    const a = rnd() * Math.PI * 2;
    const dust = kit.strFx?.("str_dust", boss.x, boss.y);
    if (dust) game.addFx(dust);
    boss.x = p.x + Math.cos(a) * 180; boss.y = p.y + Math.sin(a) * 180;
    boss.view?.position?.set?.(boss.x, boss.y);
  }
  boss.setState?.("attack");
  const skill = ERDI_SKILLS[index % ERDI_SKILLS.length].id;
  const say = name => game.events.onAnnounce?.(erdiName() + "：" + name);
  if (skill === "carrot_meteor") {
    say(t("¡Lluvia de zanahorias!", "Carrot meteor shower!", "胡蘿蔔流星雨！", "Chuva de cenouras!", "ニンジン流星雨！"));
    const count = hard ? 7 : 5;
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2, d = i === 0 ? 0 : 60 + rnd() * 160;
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      game.schedule(i * .12, () => !state.done && strike(game, kit, x, y, 72, hard ? 1.0 : 1.2, "str_meteor" + (1 + (i % 4))));
    }
    return 2.4;
  }
  if (skill === "bunny_quake") {
    say(t("¡Terremoto conejil!", "Bunny quake!", "兔兔震地波！", "Terremoto coelho!", "ウサギ地震波！"));
    strike(game, kit, boss.x, boss.y, hard ? 260 : 230, 1.6, "str_dust", () => game.shake?.(.4, 9));
    // A second ring trap around the player for the second half.
    if (hard) game.schedule(.9, () => !state.done && strike(game, kit, p.x, p.y, 110, 1.1, "str_firehit"));
    return 2.6;
  }
  if (skill === "carrot_volley") {
    say(t("¡Ráfaga de zanahorias!", "Carrot volley!", "蘿蔔飛彈連射！", "Rajada de cenouras!", "ニンジン連射！"));
    const telegraph = kit.strFx?.("str_concentration", boss.x, boss.y);
    if (telegraph) game.addFx(telegraph);
    const volleys = hard ? 4 : 3, spread = 7;
    for (let v = 0; v < volleys; v++) {
      game.schedule(.7 + v * .5, () => {
        if (state.done) return;
        const aim = Math.atan2(p.y - boss.y, p.x - boss.x) + (v % 2 ? .12 : 0);
        for (let i = 0; i < spread; i++) projectile(game, kit, boss.x, boss.y, aim + (i - (spread - 1) / 2) * .26, 270, 900);
      });
    }
    return .7 + volleys * .5 + .8;
  }
  if (skill === "thunder_chase") {
    say(t("¡Trueno perseguidor!", "Chasing thunder!", "雷霆追擊！", "Trovão perseguidor!", "追撃の雷！"));
    const strikes = hard ? 5 : 4;
    for (let i = 0; i < strikes; i++)
      game.schedule(i * .45, () => !state.done && strike(game, kit, p.x, p.y, 62, .8, "str_lightning"));
    return strikes * .45 + 1.1;
  }
  // cross_slash: blasts along a + and an x through the player's spot.
  say(t("¡Tajo en cruz!", "Cross slash!", "十字斬擊！", "Corte em cruz!", "十字斬！"));
  const cx = p.x, cy = p.y, diag = hard;
  const dirs = [[1, 0], [0, 1], ...(diag ? [[Math.SQRT1_2, Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2]] : [])];
  for (const [dx, dy] of dirs)
    for (let k = -3; k <= 3; k++) strike(game, kit, cx + dx * k * 82, cy + dy * k * 82, 44, 1.25, k % 2 ? "str_firehit1" : "str_windhit1");
  return 2.3;
}

function start(game, kit) {
  const p = game.player;
  const boss = game.spawnBoss("erdi", p.x, p.y - 190, false);
  if (!boss) return null;
  boss.hpFloor = boss.maxHp;          // hits land but never lower his HP
  boss.guard = 1; boss.guardUntil = Infinity; // and only ever show 1
  boss.tierFury = true;
  const state = { game, boss, time: 0, hits: 0, safeUntil: 0, next: 1.2, skill: 0, done: null, charId: session?.charId ?? null };
  game.erdi = state;
  game.events.onAnnounce?.(erdiName() + "：" + t("¡Siempre hay alguien que quiere hacerme daño!", "There's always someone out to get me!",
    "總有刁民想害朕!", "Sempre tem alguém querendo me fazer mal!", "朕を害そうとする者が絶えぬ！"));
  drawHud(state);
  state.watch = setInterval(() => {
    if (game.state === "over" || game.erdi !== state || state.left) { clearInterval(state.watch); removeHud(); }
  }, 400);
  return state;
}

// Called every battle step with dt in seconds (only while the run is playing).
export function erdiTick(game, dt, kit = {}) {
  if (game.stageId !== ERDI_STAGE) return;
  const state = game.erdi ?? start(game, kit);
  if (!state) return;
  const boss = state.boss;
  if (boss && !boss.dead) boss.hp = boss.maxHp;
  if (game.hp < 1) game.hp = 1;
  if (state.done) { if (state.done === "clear" && boss) boss.speed = 0; return; }
  state.time += dt;
  if (state.time >= ERDI_TRIAL.seconds) return clear(game, kit);
  if (state.time >= state.next) {
    state.next = state.time + cast(game, kit, state.skill++) * (state.time >= 15 ? .85 : 1);
  }
  drawHud(state);
}

function leave(game, after) {
  const state = game.erdi;
  if (!state || state.left) return;
  setTimeout(() => {
    if (state.left) return;
    state.left = true;
    clearInterval(state.watch);
    removeHud();
    trialLaunching = false;
    const s = session;
    session = null;
    Promise.resolve(s?.endBattle?.()).then(() => after?.(s)).catch(error => console.error("[erdi]", error));
  }, ERDI_TRIAL.exitDelay);
}

function fail(game, kit) {
  const state = game.erdi;
  state.done = "fail";
  drawHud(state);
  const text = t("¡¡Descalificado como bro de Erdi!!", "Disqualified as Erdi's BRO!!", "二弟認證的BRO失格!!",
    "Desclassificado como BRO do Erdi!!", "二弟認定のBRO失格！！");
  game.events.onAnnounce?.(text);
  leave(game, s => s?.showDialog?.(t("Anuncio", "Announcement", "公告", "Anúncio", "お知らせ"),
    '<div class="erdi-result erdi-fail" data-erdi-result="fail"><p><b>' + text + "</b></p><p>" +
    t("Te alcanzaron {n} golpes. Vuelve a intentarlo cuando quieras.", "You took {n} hits. Try again any time.",
      "被二弟的技能擊中 {n} 次，被送回了城鎮。隨時可以再來挑戰！", "Você levou {n} golpes. Tente de novo quando quiser.",
      "{n}回被弾して町に戻された。いつでも再挑戦できる。").replace("{n}", String(state.hits)) + "</p></div>",
    [{ label: t("Vale", "OK", "確定", "OK", "OK"), primary: true }]));
}

function clear(game, kit) {
  const state = game.erdi;
  state.done = "clear";
  const boss = state.boss;
  if (boss) {
    game.bossBrains?.delete?.(boss);
    boss.speed = 0;
    boss.reskin?.("npc_erdi"); // he falls over: the plaza art
    const p = game.player;
    game.camFocus = { x: (boss.x + p.x) / 2, y: (boss.y + p.y) / 2 + 40 };
  }
  drawHud(state);
  game.events.onAnnounce?.(erdiName() + "：" + t("¡Vale, vale! Eres un BRO de verdad.", "Fine, fine! You're a qualified BRO.",
    "好啦好啦！你是個合格的BRO！", "Tá bom! Você é um BRO de verdade.", "参った！君は合格のBROだ！"));
  let reward = null;
  const s = session;
  if (s) {
    const character = s.getCharacter();
    if (character) {
      const pets = s.pets?.read?.() ?? { pets: {} };
      reward = grantErdiClear(character, pets);
      s.saveCharacter(character);
      if (reward.first) s.pets?.write?.(pets);
    }
  }
  leave(game, after => after?.showDialog?.(erdiName(), '<div class="erdi-result erdi-clear" data-erdi-result="clear"><p><b>' +
    t("Erdi se cae y te reconoce como un BRO de verdad.", "Erdi falls over and accepts you as a qualified BRO.",
      "二弟跌倒了，承認你是個合格的BRO！", "Erdi cai e reconhece você como um BRO de verdade.", "二弟は転んで、君を合格のBROと認めた！") + "</b></p><p>" +
    t("Título", "Title", "獲得稱號", "Título", "称号") + "：<b>「" + erdiTitle() + "」</b></p>" +
    (reward?.first ? "<p>" + t("Erdi te da un clon suyo: ¡Huevo de Erdi! Ya está en el álbum de pets.",
      "Erdi splits off a clone for you: Erdi Egg! It is now in your pet album.",
      "二弟分出一道分身成為你的寵物：獲得「兔二弟寵物蛋」！已加入寵物圖鑑，可從圖鑑召喚。",
      "Erdi te dá um clone: Ovo de Erdi! Já está no álbum de pets.", "二弟の分身：ウサギ二弟の卵を獲得！ペット図鑑に追加。") + "</p>" : "") +
    "</div>", [{ label: t("Vale", "OK", "確定", "OK", "OK"), primary: true }]));
}

// ---- plaza ---------------------------------------------------------------

// translate(es, en, zh-TW, pt-BR, ja) is the game's S() helper.
// launch() leaves the plaza and starts the ERDI_STAGE battle; endBattle()
// closes the battle and returns to the plaza; pets read/write the pet store.
export function mountErdi({ lobby, showDialog, getCharacter, saveCharacter, translate: tr, launch, endBattle,
  pets, pendingRun, dropRun, position = ERDI_NPC }) {
  if (tr) translate = tr;
  trialLaunching = false;
  removeHud();
  // A trial interrupted by a reload is not resumed.
  try { if (pendingRun?.()?.stage === ERDI_STAGE) dropRun?.(); } catch {}
  let destroyed = false;
  const name = erdiName();
  const stop = () => {
    lobby.keys?.clear?.();
    lobby.movePath = null;
    lobby.talkTo = null;
    lobby.closeMenu?.();
  };
  function begin() {
    const character = getCharacter();
    if (destroyed || !character || !launch) return;
    session = { charId: character.id, getCharacter, saveCharacter, pets, endBattle, showDialog };
    trialLaunching = true;
    Promise.resolve(launch()).catch(error => { trialLaunching = false; console.error("[erdi]", error); });
  }
  function open() {
    if (destroyed) return;
    stop();
    const character = getCharacter();
    const title = hasErdiTitle(character)
      ? '<p class="erdi-title">' + t("Ya eres", "You are already", "你已經是", "Você já é", "君はもう") + " <b>「" + erdiTitle() + "」</b></p>" : "";
    showDialog(name, '<div class="erdi-talk"><p><b>' +
      t("¡Siempre hay alguien que quiere hacerme daño! Si superas mi prueba, te reconoceré como un BRO.",
        "There's always someone out to get me! Pass my trial and I'll accept you as a BRO!",
        "總有刁民想害朕! 如果你能通過我的考驗二弟我就承認你是個BRO!",
        "Sempre tem alguém querendo me fazer mal! Passe na minha prova e eu te reconheço como BRO!",
        "朕を害そうとする者が絶えぬ！試練を越えたらBROと認めよう！") + "</b></p>" +
      "<p>" + t("Prueba en solitario: aguanta {s} s. {n} golpes de sus habilidades y quedas fuera.",
        "Solo trial: last {s} s. {n} skill hits and you're out.",
        "單人試煉：撐過 {s} 秒；被技能擊中 {n} 次即失敗。", "Prova solo: aguente {s} s. {n} golpes e você está fora.",
        "ソロ試練：{s}秒耐える。{n}回被弾で失敗。").replace("{s}", String(ERDI_TRIAL.seconds)).replace("{n}", String(ERDI_TRIAL.maxHits)) + "</p>" +
      title + "</div>", [
      { label: t("Cancelar", "Cancel", "取消", "Cancelar", "キャンセル") },
      { label: t("Aceptar", "OK", "確定", "OK", "OK"), primary: true, run: begin },
    ]);
  }
  lobby.addNpc(position.id, position.sheet, name, t("Hablar con Erdi", "Talk to Erdi", "跟兔二弟說話", "Falar com Erdi", "二弟と話す"),
    position.x, position.y, position.dir, open);
  const npc = lobby.npcs?.find(value => value.id === position.id) ?? null;
  return { npc, open, begin, destroy() { destroyed = true; } };
}
