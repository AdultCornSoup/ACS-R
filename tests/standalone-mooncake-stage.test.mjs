import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import {
  MOONCAKE_STAGE, MOONCAKE_SCRIPT, MOONCAKE_MONSTERS, MOONCAKE_ENTRY_COST, POISON_CHECK_TIMES,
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
  assert.equal(h.hero.mooncakeFreeUsed, true);
  assert.equal(h.stash.kafra, 250000);

  h.api.openStage();
  assert.ok(h.dialogs.at(-1).html.includes("需花費 100,000 卡普拉幣"));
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
  const h = dialogHarness({ jobLevel: 45, kafra: 99999, character: { mooncakeFreeUsed: true } });
  h.api.openStage();
  h.press("協助");
  assert.ok(h.dialogs.at(-1).html.includes("卡普拉幣不足"));
  assert.equal(h.launches(), 0);
  assert.equal(h.stash.kafra, 99999);
  assert.equal(MOONCAKE_ENTRY_COST, 100000);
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
  assert.equal(MOONCAKE_SCRIPT.jobExp, 8);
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
    spawnEnemy(id) {
      const e = { def: { id }, x: 0, y: 0, sprite: { tint: 0xffffff }, dead: false };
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
  assert.equal(game.spawned.length, 9);
  assert.equal(game.announced.length, 9);
  assert.ok(game.spawned.every(e => e.def.id === "mooncake_poison" && e.sprite.tint === 0x9a6fd0));

  // Always fail: none.
  const none = fakeGame();
  for (let t = 0; t <= 660; t += 5) { none.time = t; mooncakeTick(none, 0, { random: () => 0.1 }); }
  assert.equal(none.spawned.length, 0);

  // Exactly 10% boundary: 0.0999 succeeds, 0.1 fails; count the rolls.
  let rolls = 0;
  const counted = fakeGame();
  for (let t = 0; t <= 700; t += 1) { counted.time = t; mooncakeTick(counted, 0, { random: () => { rolls++; return 0.5; } }); }
  assert.equal(rolls, 9);

  const other = fakeGame("biolab_b1");
  other.time = 300;
  mooncakeTick(other, 0, { random: () => 0 });
  assert.equal(other.spawned.length, 0);
});

// ---- drops -----------------------------------------------------------------

const gearPool = [1101, 1201, 2301];

test("normal mooncakes drop ordinary to epic gear at normal rates", () => {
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
  assert.equal(counts[4] + counts[5], 0);
  assert.ok(counts[3] > 0, "epic drops");
  // Expected drop chance per kill: sum of two creamy rows times 2.
  const chance = rate => {
    const s = Math.min(1, Math.max(0, (Math.log(rate) - Math.log(2)) / (Math.log(2000) - Math.log(2))));
    return (15e-5 + 15e-5 * s) * 3 * 2;
  };
  const expected = chance(10) + chance(2);
  assert.ok(Math.abs(drops / trials - expected) < expected * 0.1, `${drops / trials} vs ${expected}`);
});

test("poison mooncake always drops epic 90% or legendary 10%", () => {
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
  assert.ok(Math.abs(counts[3] / n - 0.9) < 0.01);
  assert.ok(Math.abs(counts[4] / n - 0.1) < 0.01);
  assert.equal(Object.keys(counts).length, 2);
});

test("king drops legendary~relic gear and one gift; clear adds one more", () => {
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
  const saved = JSON.parse(JSON.stringify({ ...c, mooncakeFreeUsed: true }));
  assert.equal(liliGiftCount(saved), 2);
  assert.equal(saved.mooncakeFreeUsed, true);
  const lili = read("standalone-lili.js");
  assert.ok(lili.includes("saveCharacter"));
});

test("gear pool is every equipment with a slot", () => {
  const pool = collectGearPool({ 1: { id: 1, slot: "weapon" }, 2: { id: 2 }, 3: { id: 3, slot: "armor", starter: true } });
  assert.deepEqual(pool, [1, 3]);
});
