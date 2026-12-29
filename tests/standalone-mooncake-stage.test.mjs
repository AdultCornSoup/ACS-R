import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import {
  MOONCAKE_STAGE, MOONCAKE_SCRIPT, MOONCAKE_MONSTERS, MOONCAKE_ENTRY_COST, POISON_CHECK_TIMES, HORDE_TIMES, KING_CARD_CHANCE, MOONCAKE_FREE_VERSION, spawnMooncakeHorde,
  GIFT_QUALITY_WEIGHTS, chargeMooncakeEntry, mooncakeFreeAvailable, liliGiftCount, addLiliGifts,
  openLiliGifts, collectCardPool, collectGearPool, mooncakeTick, mooncakeKill, settleMooncakeClear,
  createMooncakeDialogs, alignYolkAttack, pickWeightedQuality,
} from "../ro-survivors-frontend-2026-12-02/standalone-mooncake-stage.js";
import { BIOLAB_STAGE } from "../ro-survivors-frontend-2026-12-02/standalone-biolab.js";

const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const read = rel => readFileSync(new URL(rel, root), "utf8");
const buildDir = new URL("build/", root);
const mainName = readdirSync(buildDir).filter(n => n.startsWith("main-") && n.endsWith(".js"));
const bundle = readFileSync(new URL(mainName[0], buildDir), "utf8");
const manifest = JSON.parse(read("assets/manifest.json"));

function seeded(seed) {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- dialogs ---------------------------------------------------------------

function dialogHarness({ jobLevel = 40, kafra = 0, character = {} } = {}) {
  const hero = { id: "hero", jobLevel, inventory: [], cards: {}, ...character };
  const stash = { kafra };
  const dialogs = [];
  let launches = 0, saves = 0;
  const api = createMooncakeDialogs({
    showDialog: (name, html, buttons) => dialogs.push({ name, html, buttons }),
    getCharacter: () => hero,
    saveCharacter: () => { saves++; },
    launch: () => { launches++; },
    stop: () => {},
    getKafra: () => stash.kafra,
    spendKafra: delta => { stash.kafra = Math.max(0, stash.kafra + delta); },
    catalog: { cards: [4001], gear: [1101], makeGear: (id, quality) => ({ uid: "x", itemId: id, quality }) },
  });
  const press = label => dialogs.at(-1).buttons.find(b => b.label === label).run();
  return { hero, stash, dialogs, api, press, launches: () => launches, saves: () => saves };
}

test("力力 asks for help with the mooncake line and lists the entry conditions", () => {
  const h = dialogHarness({ kafra: 250000 });
  h.api.openStage();
  const d = h.dialogs.at(-1);
  assert.equal(d.name, "力力");
  assert.ok(d.html.includes("我不喜歡吃月餅，因為他們超派！！幫我解決他們！！！"));
  assert.ok(d.html.includes("是否協助力力進入消滅月餅怪大作戰"));
  assert.ok(d.html.includes("JOB 等級 40 以上"));
  assert.ok(d.html.includes("本角色本次免費"));
  assert.ok(d.buttons.some(b => b.label === "協助"));
});

test("JOB below 40 is refused without cost or free use", () => {
  const h = dialogHarness({ jobLevel: 39, kafra: 500000 });
  h.api.openStage();
  h.press("協助");
  assert.ok(h.dialogs.at(-1).html.includes("你看起來還不夠專業"));
  assert.equal(h.launches(), 0);
  assert.equal(h.stash.kafra, 500000);
  assert.equal(mooncakeFreeAvailable(h.hero), true);
});

test("first entry is free per character, later entries cost 100,000 kafra", () => {
  const h = dialogHarness({ jobLevel: 40, kafra: 250000 });
  h.api.openStage();
  h.press("協助");
  assert.equal(h.launches(), 1);
  assert.equal(h.hero.mooncakeFreeVersion, MOONCAKE_FREE_VERSION);
  assert.equal(mooncakeFreeAvailable(h.hero), false);
  assert.equal(h.stash.kafra, 250000);

  h.api.openStage();
  assert.ok(h.dialogs.at(-1).html.includes('需花費 <span class="candy-crystal-icon" aria-hidden="true"></span>100,000 水晶'));
  assert.ok(h.dialogs.at(-1).html.includes("250,000"));
  h.press("協助");
  assert.equal(h.launches(), 2);
  assert.equal(h.stash.kafra, 150000);

  // Another character still has its own free entry.
  const other = { id: "other", jobLevel: 50 };
  const stash = { kafra: 0 };
  const r = chargeMooncakeEntry({ character: other, getKafra: () => stash.kafra, spendKafra: d => { stash.kafra += d; } });
  assert.equal(r.ok, true);
  assert.equal(r.free, true);
});

test("insufficient kafra refuses entry", () => {
  const h = dialogHarness({ jobLevel: 45, kafra: 99999, character: { mooncakeFreeUsed: true, mooncakeFreeVersion: 2 } });
  h.api.openStage();
  h.press("協助");
  assert.ok(h.dialogs.at(-1).html.includes("水晶不足"));
  assert.equal(h.launches(), 0);
  assert.equal(h.stash.kafra, 99999);
  assert.equal(MOONCAKE_ENTRY_COST, 100000);
});

test("free entry reset: old saves that used the v1 free entry get one free entry again", () => {
  assert.equal(MOONCAKE_FREE_VERSION, 2);
  // Old save from before this update: mooncakeFreeUsed true, no version.
  const h = dialogHarness({ jobLevel: 45, kafra: 250000, character: { mooncakeFreeUsed: true } });
  assert.equal(mooncakeFreeAvailable(h.hero), true);
  // Round-trip through JSON like a save code / export.
  const restored = JSON.parse(JSON.stringify(h.hero));
  assert.equal(mooncakeFreeAvailable(restored), true);
  h.api.openStage();
  assert.ok(h.dialogs.at(-1).html.includes("本角色本次免費"));
  h.press("協助");
  assert.equal(h.launches(), 1);
  assert.equal(h.stash.kafra, 250000);
  assert.equal(h.hero.mooncakeFreeVersion, 2);
  assert.equal(mooncakeFreeAvailable(JSON.parse(JSON.stringify(h.hero))), false);

  // Next entry costs 100,000 kafra.
  h.api.openStage();
  assert.ok(h.dialogs.at(-1).html.includes('需花費 <span class="candy-crystal-icon" aria-hidden="true"></span>100,000 水晶'));
  h.press("協助");
  assert.equal(h.launches(), 2);
  assert.equal(h.stash.kafra, 150000);

  // Version 1 recorded explicitly is reset too; a brand-new character is free once.
  assert.equal(mooncakeFreeAvailable({ mooncakeFreeUsed: true, mooncakeFreeVersion: 1 }), true);
  assert.equal(mooncakeFreeAvailable({}), true);
  assert.equal(mooncakeFreeAvailable({ mooncakeFreeVersion: 2 }), false);
});

test("力力 menu offers the stage and the gift box", () => {
  const lili = read("standalone-lili.js");
  assert.ok(lili.includes("mooncakeMenuLabels(getCharacter?.()).stage"));
  assert.ok(lili.includes("mooncakeMenuLabels(getCharacter?.()).gifts"));
  assert.ok(bundle.includes("globalThis.__liliMooncakeBridge={"));
  assert.ok(bundle.includes("Zi(u,void 0,{...An},MOONCAKE_STAGE)"));
});

// ---- stage -----------------------------------------------------------------

test("stage parameters: 10 minutes, exp multipliers, biolab curves at double density", () => {
  assert.equal(MOONCAKE_SCRIPT.runLength, 600);
  assert.equal(MOONCAKE_SCRIPT.charExp, 0.1);
  assert.equal(MOONCAKE_SCRIPT.jobExp, 10);
  assert.equal(MOONCAKE_SCRIPT.jobCap, Infinity);
  assert.equal(MOONCAKE_SCRIPT.map, "mooncake_grove");
  assert.deepEqual(MOONCAKE_SCRIPT.bosses, [{ t: 600, id: "mooncake_king" }]);
  assert.equal(MOONCAKE_SCRIPT.waves.length, BIOLAB_STAGE.waves.length);
  MOONCAKE_SCRIPT.waves.forEach((wave, i) => {
    const ref = BIOLAB_STAGE.waves[i];
    assert.equal(wave.perSecond, ref.perSecond * 2);
    assert.equal(wave.maxAlive, ref.maxAlive * 2);
    assert.deepEqual(wave.pool, ["mooncake", "mooncake_yolk"]);
  });
  for (const key of ["climb", "hpClimb", "mobHp", "mobAtk", "mobDmg", "gemExp", "mobExp"]) {
    assert.equal(MOONCAKE_SCRIPT[key], BIOLAB_STAGE[key], key);
  }
  assert.deepEqual(MOONCAKE_SCRIPT.mobCurve, BIOLAB_STAGE.mobCurve);
  const king = MOONCAKE_MONSTERS.find(m => m.id === "mooncake_king");
  assert.equal(king.scale, 1.9);
  assert.ok(bundle.includes("mooncake_king: mooncakeSkills("));
  assert.ok(bundle.includes("globalThis.__registerMooncakeStage?.(Xe,pt)"));
});

test("jobCap Infinity never decays job exp", () => {
  const offset = rank => (rank - 1) * 10;
  const cap = (MOONCAKE_SCRIPT.jobCap ?? Infinity) + offset(1) - offset(2);
  assert.equal(cap, Infinity);
  for (const jobLevel of [1, 40, 70, 99, 200]) {
    const n = jobLevel - cap;
    assert.ok(!(n >= 0));
    assert.ok(!Number.isNaN(n));
  }
});

test("mooncakes only appear in the mooncake stage", () => {
  const sl = readdirSync(buildDir).filter(n => n.startsWith("soul_linker-") && n.endsWith(".js"));
  const data = readFileSync(new URL(sl[0], buildDir), "utf8");
  const i = data.indexOf("prontera:{map:");
  assert.ok(i >= 0);
  assert.ok(!data.slice(i, i + 3000).includes("mooncake"));
  assert.ok(!read("extensions/local.js").includes("mooncake"));
  assert.ok(!existsSync(new URL("extensions/mooncake/index.js", root)));
});

test("map is registered and flat", () => {
  assert.equal(manifest.maps.mooncake_grove, "maps/mooncake_grove/map.json");
  const meta = JSON.parse(read("assets/maps/mooncake_grove/map.json"));
  const walk = readFileSync(new URL("assets/maps/mooncake_grove/walk.bin", root));
  assert.equal(walk.length, meta.collision.w * meta.collision.h);
  assert.ok(walk.every(v => v === 1));
  assert.equal(manifest.sprites.mooncake_yolk, "sprites/mooncake.json");
  const sheets = new Map([
    ["mooncake", { actions: { attack: "palm", spit: "spit" } }],
    ["mooncake_yolk", { actions: { attack: "palm", spit: "spit" } }],
  ]);
  assert.equal(alignYolkAttack(sheets), true);
  assert.equal(sheets.get("mooncake_yolk").actions.attack, "spit");
  assert.equal(sheets.get("mooncake").actions.attack, "palm");
});

// ---- poison intrusions -------------------------------------------------------

function fakeGame(stageId = MOONCAKE_STAGE) {
  const spawned = [];
  const announced = [];
  return {
    stageId, time: 0, mobHp: 1, enemies: spawned, spawned, announced,
    events: { onAnnounce: m => announced.push(m) },
    player: { x: 1500, y: 1500 },
    spawnEnemy(id, hp, elite, at) {
      const e = { def: { id }, x: at?.x ?? 0, y: at?.y ?? 0, hpScale: hp, at, sprite: { tint: 0xffffff }, dead: false };
      spawned.push(e);
      return e;
    },
    dropPickup(...args) { this.drops ??= []; this.drops.push(args); },
    rollGearQuality() { return this.qualityQueue?.length ? this.qualityQueue.shift() : 1; },
  };
}

test("poison mooncakes: nine checks from 1:00 to 9:00, none at 10:00", () => {
  assert.deepEqual([...POISON_CHECK_TIMES], [60, 120, 180, 240, 300, 360, 420, 480, 540]);
  // Always succeed: one per minute, 9 total, and repeated ticks in the same minute do nothing.
  const game = fakeGame();
  for (let t = 0; t <= 660; t += 5) {
    game.time = t;
    mooncakeTick(game, 0, { random: () => 0 });
  }
  const poison = g => g.spawned.filter(e => e.def.id === "mooncake_poison");
  assert.equal(poison(game).length, 9);
  assert.equal(game.announced.filter(m => m.includes("中毒特殊月餅")).length, 9);
  assert.ok(game.announced.some(m => m.includes("傳說或聖物")));
  assert.ok(poison(game).every(e => e.sprite.tint === 0x9a6fd0));

  // Always fail: none.
  const none = fakeGame();
  for (let t = 0; t <= 660; t += 5) { none.time = t; mooncakeTick(none, 0, { random: () => 0.1 }); }
  assert.equal(poison(none).length, 0);

  // Exactly 10% boundary: 0.0999 succeeds, 0.1 fails; count the rolls.
  // Exactly 10% boundary: 0.0999 succeeds, 0.1 fails; each of the nine minutes is checked once.
  const counted = fakeGame();
  for (let t = 0; t <= 700; t += 1) { counted.time = t; mooncakeTick(counted, 0, { random: () => 0.5 }); }
  assert.equal(counted.mooncakeState.nextCheck, 9);
  const edge = fakeGame();
  for (let t = 0; t <= 700; t += 1) { edge.time = t; mooncakeTick(edge, 0, { random: () => 0.0999 }); }
  assert.equal(poison(edge).length, 9);

  const other = fakeGame("biolab_b1");
  other.time = 300;
  mooncakeTick(other, 0, { random: () => 0 });
  assert.equal(other.spawned.length, 0);
});

// ---- drops -----------------------------------------------------------------

const gearPool = [1101, 1201, 2301];

// ---- hordes ----------------------------------------------------------------

test("mooncake hordes: fixed once per minute from 1:00 to 9:00, never repeated, none at 10:00", () => {
  assert.deepEqual([...HORDE_TIMES], [60, 120, 180, 240, 300, 360, 420, 480, 540]);
  const game = fakeGame();
  game.nextHordeAt = 120;
  const hordeAnnounces = () => game.announced.filter(m => m.includes("怪物潮")).length;
  const seen = [];
  for (let t = 0; t <= 660; t += 1) {
    game.time = t;
    mooncakeTick(game, 0, { random: () => 0.5 });   // poison roll 0.5 fails, so only hordes spawn
    mooncakeTick(game, 0, { random: () => 0.5 });   // repeated tick in the same second
    seen.push(hordeAnnounces());
    assert.equal(game.nextHordeAt, Infinity, "default 2-minute horde disabled");
  }
  assert.equal(hordeAnnounces(), 9);
  assert.equal(game.mooncakeState.hordes, 9);
  for (const minute of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    assert.equal(seen[minute * 60 - 1], minute - 1, "before " + minute);
    assert.equal(seen[minute * 60], minute, "at " + minute);
  }
  assert.equal(seen[0], 0);
  assert.equal(seen[600], 9);
  assert.equal(seen[660], 9);

  const horde = game.spawned.filter(e => e.mooncakeHorde);
  assert.ok(horde.length > 300, String(horde.length));
  assert.ok(horde.every(e => ["mooncake", "mooncake_yolk"].includes(e.def.id)));
  const kinds = fakeGame();
  kinds.time = 300;
  spawnMooncakeHorde(kinds, seeded(9));
  assert.ok(kinds.spawned.some(e => e.def.id === "mooncake") && kinds.spawned.some(e => e.def.id === "mooncake_yolk"));
  // Surround the player: every horde member spawns on a ring around the player.
  for (const e of horde) {
    const d = Math.hypot(e.x - game.player.x, e.y - game.player.y);
    assert.ok(d >= 980 && d <= 1220, String(d));
  }
  assert.equal(game.spawned.filter(e => e.def.id === "mooncake_poison").length, 0);

  // A time jump across several minutes fires each missed horde once.
  const jump = fakeGame();
  jump.time = 250;
  mooncakeTick(jump, 0, { random: () => 0.5 });
  assert.equal(jump.mooncakeState.hordes, 4);
  mooncakeTick(jump, 0, { random: () => 0.5 });
  assert.equal(jump.mooncakeState.hordes, 4);

  const other = fakeGame("biolab_b1");
  other.nextHordeAt = 120;
  other.time = 300;
  mooncakeTick(other, 0, { random: () => 0 });
  assert.equal(other.spawned.length, 0);
  assert.equal(other.nextHordeAt, 120);
});

test("mooncake horde size follows the normal horde and respects the alive cap", () => {
  const game = fakeGame();
  game.time = 60;
  assert.equal(spawnMooncakeHorde(game, seeded(1)), Math.round(36 + 60 / 8));
  const late = fakeGame();
  late.time = 540;
  assert.equal(spawnMooncakeHorde(late, seeded(2)), Math.round(36 + 540 / 8));
  // Crowded field: alive count is capped at 1.5x the current wave maxAlive.
  const crowd = fakeGame();
  crowd.time = 30;   // wave maxAlive 130 -> cap 195
  for (let i = 0; i < 190; i++) crowd.enemies.push({ def: { id: "mooncake" }, dead: false });
  assert.equal(spawnMooncakeHorde(crowd, seeded(3)), 5);
});

test("normal mooncakes drop ordinary to legendary gear at normal rates", () => {
  const random = seeded(7);
  const counts = [0, 0, 0, 0, 0, 0];
  let drops = 0;
  const trials = 200000;
  for (let i = 0; i < trials; i++) {
    const game = fakeGame();
    game.rollGearQuality = () => Math.floor(random() * 6);
    const enemy = { def: { id: i % 2 ? "mooncake" : "mooncake_yolk" }, x: 0, y: 0 };
    const r = mooncakeKill(game, enemy, { gearPool, random });
    for (const d of r.drops) { counts[d.quality]++; drops++; }
  }
  assert.ok(drops > 0);
  assert.equal(counts[5], 0, "no relic");
  assert.ok(counts[4] > 0, "legendary drops");
  assert.ok(counts[3] > 0, "epic drops");
  for (const q of [0, 1, 2]) assert.ok(counts[q] > 0, "quality " + q);
  // Expected drop chance per kill: sum of two creamy rows times 2.
  const chance = rate => {
    const s = Math.min(1, Math.max(0, (Math.log(rate) - Math.log(2)) / (Math.log(2000) - Math.log(2))));
    return (15e-5 + 15e-5 * s) * 3 * 2;
  };
  const expected = chance(10) + chance(2);
  assert.ok(Math.abs(drops / trials - expected) < expected * 0.1, `${drops / trials} vs ${expected}`);
});

test("poison mooncake always drops legendary 90% or relic 10%", () => {
  const random = seeded(11);
  const counts = {};
  const n = 100000;
  for (let i = 0; i < n; i++) {
    const game = fakeGame();
    const r = mooncakeKill(game, { def: { id: "mooncake_poison" }, x: 0, y: 0 }, { gearPool, random });
    assert.equal(r.drops.length, 1);
    assert.equal(game.drops.length, 1);
    counts[r.drops[0].quality] = (counts[r.drops[0].quality] ?? 0) + 1;
  }
  assert.ok(Math.abs(counts[4] / n - 0.9) < 0.01);
  assert.ok(Math.abs(counts[5] / n - 0.1) < 0.01);
  assert.equal(Object.keys(counts).length, 2);
});

test("king drops legendary 30% / relic 70% gear and one gift; clear adds one more", () => {
  const random = seeded(3);
  const character = { id: "hero", inventory: [], cards: {} };
  const game = fakeGame();
  const qualities = new Set();
  for (let i = 0; i < 2000; i++) {
    const r = mooncakeKill(game, { def: { id: "mooncake_king" }, x: 0, y: 0 }, { gearPool, character, random });
    assert.equal(r.drops.length, 1);
    qualities.add(r.drops[0].quality);
  }
  assert.deepEqual([...qualities].sort(), [4, 5]);
  assert.equal(liliGiftCount(character), 1);

  const q = { 4: 0, 5: 0 };
  const r2 = seeded(5);
  for (let i = 0; i < 100000; i++) {
    const g = fakeGame();
    q[mooncakeKill(g, { def: { id: "mooncake_king" }, x: 0, y: 0 }, { gearPool, random: r2 }).drops[0].quality]++;
  }
  assert.ok(Math.abs(q[4] / 100000 - 0.3) < 0.01, String(q[4] / 100000));
  assert.ok(Math.abs(q[5] / 100000 - 0.7) < 0.01, String(q[5] / 100000));

  const clear = settleMooncakeClear({ game, win: true, character });
  assert.equal(clear.awarded, true);
  assert.equal(liliGiftCount(character), 2);
  assert.equal(settleMooncakeClear({ game, win: true, character }).awarded, false);
  assert.equal(liliGiftCount(character), 2);

  const lost = { id: "hero2" };
  const g2 = fakeGame();
  mooncakeKill(g2, { def: { id: "mooncake_king" }, x: 0, y: 0 }, { gearPool, character: lost, random });
  assert.equal(settleMooncakeClear({ game: g2, win: false, character: lost }).awarded, false);
  assert.equal(liliGiftCount(lost), 1);
  assert.ok(bundle.includes("globalThis.__settleMooncakeClear?.({game:W,win:a,character:Ht"));
});

test("king drops one random card from the whole card pool with 3% chance", () => {
  assert.equal(KING_CARD_CHANCE, 0.03);
  const sl = readdirSync(buildDir).filter(n => n.startsWith("soul_linker-") && n.endsWith(".js"))[0];
  const data = readFileSync(new URL(sl, buildDir), "utf8");
  const defs = {};
  for (const m of data.matchAll(/(?<![\w$])de\((\d+),/g)) defs[m[1]] = {};
  const cardPool = collectCardPool(manifest.cards, defs);
  const random = seeded(21);
  const n = 100000;
  let cards = 0;
  const seen = new Set();
  for (let i = 0; i < n; i++) {
    const g = fakeGame();
    const r = mooncakeKill(g, { def: { id: "mooncake_king" }, x: 100, y: 100 }, { gearPool, cardPool, cardName: id => "卡" + id, random });
    const cardDrops = (g.drops ?? []).filter(d => d[0] === "card");
    if (r.card != null) {
      cards++;
      seen.add(r.card);
      assert.ok(cardPool.includes(r.card));
      assert.equal(cardDrops.length, 1);
      assert.equal(cardDrops[0][4], r.card);
      assert.ok(g.announced.some(m => m.includes("月餅大王掉落了卡片")));
    } else {
      assert.equal(cardDrops.length, 0);
    }
    assert.equal(r.drops.length, 1, "gear still drops");
  }
  assert.ok(Math.abs(cards / n - 0.03) < 0.003, String(cards / n));
  assert.ok(seen.size > cardPool.length * 0.9, `${seen.size}/${cardPool.length}`);
  assert.ok(!seen.has(94147));
  for (const id of [4001, 4146, 4318, 4625]) assert.ok(cardPool.includes(id));

  // Forced drop via the 力力 bridge catalog when no pool is passed; only once per king.
  const prev = globalThis.__liliMooncakeBridge;
  globalThis.__liliMooncakeBridge = { catalog: { cards: cardPool, cardName: () => "波利卡片" } };
  try {
    const g = fakeGame();
    const r = mooncakeKill(g, { def: { id: "mooncake_king" }, x: 0, y: 0 }, { gearPool, random: () => 0.01 });
    assert.ok(cardPool.includes(r.card));
    assert.ok(g.announced.some(m => m.includes("波利卡片")));
    const again = mooncakeKill(g, { def: { id: "mooncake_king" }, x: 0, y: 0 }, { gearPool, random: () => 0.01 });
    assert.equal(again.card, null);
  } finally {
    if (prev === undefined) delete globalThis.__liliMooncakeBridge; else globalThis.__liliMooncakeBridge = prev;
  }
  // Other mooncakes never drop cards.
  const poisonNoCard = fakeGame();
  mooncakeKill(poisonNoCard, { def: { id: "mooncake_poison" }, x: 0, y: 0 }, { gearPool, cardPool, random: () => 0 });
  assert.ok(!(poisonNoCard.drops ?? []).some(d => d[0] === "card"));
});

// ---- gifts -----------------------------------------------------------------

test("gift card pool covers normal, boss, MVP, special dungeon and world boss cards", () => {
  const sl = readdirSync(buildDir).filter(n => n.startsWith("soul_linker-") && n.endsWith(".js"))[0];
  const data = readFileSync(new URL(sl, buildDir), "utf8");
  const defs = {};
  for (const m of data.matchAll(/(?<![\w$])de\((\d+),/g)) defs[m[1]] = {};
  const pool = collectCardPool(manifest.cards, defs);
  for (const id of Object.keys(manifest.cards)) assert.ok(pool.includes(Number(id)), "manifest card " + id);
  for (const id of Object.keys(defs)) assert.ok(pool.includes(Number(id)), "defined card " + id);
  assert.ok(pool.includes(4001), "poring");
  assert.ok(pool.includes(4146), "maya world boss card");
  assert.ok(pool.includes(4318) && pool.includes(4324), "christmas unique cards");
  assert.ok(pool.includes(4625), "clock tower card");
  assert.ok(!pool.includes(94147));
  assert.ok(pool.length >= 174);
});

test("gift opening: 1% card, 99% gear with 12/12/12/26/26/12 qualities", () => {
  assert.deepEqual([...GIFT_QUALITY_WEIGHTS], [12, 12, 12, 26, 26, 12]);
  const random = seeded(99);
  const cards = collectCardPool(manifest.cards, {});
  const gear = [1101, 1201, 2301, 2101];
  const character = { id: "hero", inventory: [], cards: {} };
  const n = 200000;
  addLiliGifts(character, n);
  const results = openLiliGifts({
    character, count: Infinity, random,
    catalog: { cards, gear, makeGear: (id, quality) => ({ uid: String(Math.random()), itemId: id, quality, cards: [] }) },
  });
  assert.equal(results.length, n);
  assert.equal(liliGiftCount(character), 0);
  assert.equal(character.liliGifts, undefined);
  const cardResults = results.filter(r => r.kind === "card");
  assert.ok(Math.abs(cardResults.length / n - 0.01) < 0.002, String(cardResults.length / n));
  const q = [0, 0, 0, 0, 0, 0];
  for (const r of results) if (r.kind === "gear") q[r.quality]++;
  const gearTotal = n - cardResults.length;
  [0.12, 0.12, 0.12, 0.26, 0.26, 0.12].forEach((p, i) => {
    assert.ok(Math.abs(q[i] / gearTotal - p) < 0.01, `${i}: ${q[i] / gearTotal}`);
  });
  assert.equal(character.inventory.length, gearTotal);
  assert.equal(Object.values(character.cards).reduce((a, b) => a + b, 0), cardResults.length);
  assert.equal(pickWeightedQuality([0, 1], () => 0.5), 1);
});

test("gift and free-entry flags live on the character save", () => {
  const c = {};
  addLiliGifts(c, 2);
  const saved = JSON.parse(JSON.stringify({ ...c, mooncakeFreeUsed: true, mooncakeFreeVersion: 2 }));
  assert.equal(liliGiftCount(saved), 2);
  assert.equal(saved.mooncakeFreeVersion, 2);
  const lili = read("standalone-lili.js");
  assert.ok(lili.includes("saveCharacter"));
});

test("gear pool is every equipment with a slot", () => {
  const pool = collectGearPool({ 1: { id: 1, slot: "weapon" }, 2: { id: 2 }, 3: { id: 3, slot: "armor", starter: true } });
  assert.deepEqual(pool, [1, 3]);
});

// ---- highest tier drops -----------------------------------------------------

const soulName = readdirSync(buildDir).filter(n => n.startsWith("soul_linker-") && n.endsWith(".js"));
const soulBundle = readFileSync(new URL(soulName[0], buildDir), "utf8");

// 遊戲的裝備 Tier 表（soul_linker 的 Wb=[w0(1),w0(2),...]）。
function realTierTable() {
  const start = soulBundle.indexOf(",Wb=[");
  assert.ok(start >= 0, "tier table Wb not found");
  const end = soulBundle.indexOf("];", start);
  const body = soulBundle.slice(start + 5, end);
  return [...body.matchAll(/w0\((\d+)\)|tier:(\d+)/g)].map(m => ({ tier: Number(m[1] ?? m[2]) }));
}

// 關卡選單定義（main 的 We）。
function realStages() {
  const start = bundle.indexOf("const We=[");
  assert.ok(start >= 0, "stage list We not found");
  const end = bundle.indexOf("];", start);
  const body = bundle.slice(start + 10, end);
  return body.split(/\},\s*\{/).map(chunk => ({
    tier: Number((chunk.match(/tier:(\d+)/) || [])[1]),
    levels: (chunk.match(/levels:"([^"]*)"/) || [])[1] ?? "",
  })).filter(s => Number.isFinite(s.tier));
}

test("max equipment tier is resolved dynamically from the game's tier table and stages", async () => {
  const { resolveMaxEquipmentTier, resolveMaxItemLevel } = await import("../ro-survivors-frontend-2026-12-02/standalone-mooncake-stage.js");
  const table = realTierTable();
  const stages = realStages();
  assert.ok(table.length >= 4 && stages.length >= 20);
  const expected = Math.max(...table.map(t => t.tier), ...stages.map(s => s.tier));
  assert.equal(resolveMaxEquipmentTier(table, stages), expected);
  assert.equal(expected, 4, "current game tops out at Tier 4");
  const topLevel = Math.max(...stages.filter(s => s.tier === expected).map(s => Number(s.levels.match(/\d+/g).pop())));
  assert.equal(resolveMaxItemLevel(stages, expected), topLevel);
  assert.equal(topLevel, 99); // 上游 2.15.0 無名島修道院 T4 Lv 95–99
});

test("max equipment tier follows future higher tiers (Tier 5 / Tier 6)", async () => {
  const { resolveMaxEquipmentTier, resolveMaxItemLevel } = await import("../ro-survivors-frontend-2026-12-02/standalone-mooncake-stage.js");
  const table = realTierTable();
  const stages = realStages();
  // 只在 Tier 表新增 Tier 5
  assert.equal(resolveMaxEquipmentTier([...table, { tier: 5 }], stages), 5);
  // 新關卡帶 Tier 5（81–85）與 Tier 6（86–90）
  const future = [...stages, { tier: 5, levels: "81–85" }, { tier: 6, levels: "86–90" }];
  const futureTable = [...table, { tier: 5 }, { tier: 6 }];
  assert.equal(resolveMaxEquipmentTier(futureTable, future), 6);
  assert.equal(resolveMaxItemLevel(future, 6), 90);
  assert.equal(resolveMaxEquipmentTier(null, future), 6);
  assert.equal(resolveMaxEquipmentTier([], []), 1);
});

test("normal, poison and king mooncake drops and 力力的禮物 gear use the dynamic highest tier", async () => {
  // 地面掉落：撿起時以 game.itemLevel()/itemTier() 決定 ilvl/tier 與詞綴，月餅關卡改為動態最高 Tier。
  assert.ok(bundle.includes('itemTier(){return this.stageId===MOONCAKE_STAGE?resolveMaxEquipmentTier(EQUIPMENT_TIER_TABLE,We):xn(this.stageId)}'));
  assert.ok(bundle.includes('itemLevel(){return this.stageId===MOONCAKE_STAGE?resolveMaxItemLevel(We,resolveMaxEquipmentTier(EQUIPMENT_TIER_TABLE,We)):Ch(this.stageId)}'));
  assert.ok(bundle.includes("bq as EQUIPMENT_TIER_TABLE"));
  assert.ok(bundle.includes("case\"loot\":{checkpointImportantRun(this);const worldLoot=!!BOSSES[e.src]&&!!this.script?.worldRun,n=Math.max(0,e.quality),o=worldLoot?WORLD_BOSS_LOOT_LEVEL:this.itemLevel(),i=worldLoot?WORLD_BOSS_LOOT_TIER:this.itemTier()"));
  // 力力的禮物開箱裝備
  assert.ok(bundle.includes("tier:resolveMaxEquipmentTier(EQUIPMENT_TIER_TABLE,We),isNew:!0"));
  assert.ok(!bundle.includes("MOONCAKE_ITEM_TIER") && !bundle.includes("MOONCAKE_ITEM_LEVEL"));

  // 三種月餅怪的掉落都走 dropGear → dropPickup("loot")，因此共用上面的 itemTier()/itemLevel()。
  const drops = [];
  const game = { stageId: MOONCAKE_STAGE, time: 0, rollGearQuality: () => 0,
    dropPickup: (kind, x, y, v, id, quality) => drops.push({ kind, id, quality }) };
  const always = () => 0;
  for (const id of ["mooncake", "mooncake_yolk", "mooncake_poison", "mooncake_king"]) {
    mooncakeKill(game, { def: { id }, x: 0, y: 0 }, { gearPool: [1101], random: always, character: {} });
  }
  assert.ok(drops.length >= 4 && drops.every(d => d.kind === "loot"));
});
