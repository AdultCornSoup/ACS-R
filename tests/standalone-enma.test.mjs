import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ENMA, ENMA_ID, enmaGearDefinition, registerEnmaGear, makeEnmaItem, isEnmaWeapon, armEnma, enmaRelease,
  enmaCut, enmaTick, enmaTargets, releaseEnma, enmaText, enmaLore, enmaName, spawnHitFx, pruneHitFx,
} from "../ro-survivors-frontend-2026-12-02/standalone-enma.js";
import { SLASH, crescent, dimensionSlash, drawWrapMark, splitPolygon, breakScreen, zetsuOverlay } from "../ro-survivors-frontend-2026-12-02/standalone-enma-fx.js";

const front = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("assets/manifest.json", front)));

test("二弟的閻魔刀 is a two-handed sword every job can equip, with its lore and rules", () => {
  assert.equal(ENMA_ID, 1199);
  const def = enmaGearDefinition();
  assert.equal(def.slot, "weapon");
  assert.equal(def.wtype, "양손검");
  assert.equal(def.jobs, undefined, "no job list: every job can equip it");
  assert.equal("jobs" in def, false);
  assert.equal(enmaName(), "二弟的閻魔刀");
  assert.equal(enmaLore(), "二弟從The☆Crystal兔那裏偷來的武器，具有斬裂次元之能");
  const lines = def.bonuses.map(b => b.text(1));
  assert.match(lines[0], /次元斬/);
  assert.match(lines[0], /180°/);
  assert.doesNotMatch(lines[0], /120°/);
  assert.match(lines[1], /次元斬絕/);
  assert.match(lines[1], /緩速 50%、造成傷害 -30%、每秒流血 1% 最大HP，持續 5 秒/);
  assert.equal(enmaText().length, 3);
  const gear = {};
  assert.equal(registerEnmaGear(gear), gear[ENMA_ID]);
  assert.equal(registerEnmaGear(gear), gear[ENMA_ID], "registering twice keeps one entry");
});

test("the manifest has the item, its icon and art, and the sakura katana sprites", () => {
  const item = manifest.items[String(ENMA_ID)];
  assert.equal(item.name, "二弟的閻魔刀");
  assert.equal(item.icon, "items/1199.png");
  assert.equal(item.art, "items/1199_art.png");
  assert.equal(item.description[0], "二弟從The☆Crystal兔那裏偷來的武器，具有斬裂次元之能");
  assert.equal(item.description.at(-1), "All classes", "the item lists no job requirement");
  const png = readFileSync(new URL("assets/items/1199.png", front));
  assert.equal(png.readUInt32BE(16), 24, "24 px wide like the other item icons");
  assert.equal(png.readUInt32BE(20), 24);
  let sheets = 0, borrowed = 0;
  for (const [job, genders] of Object.entries(manifest.equipment.weapons))
    for (const table of Object.values(genders)) {
      if (!table["1117"]) {
        if (job === "gunslinger") {
          // 神槍手只有手槍圖，沒有對應的原生近戰持武器圖：依使用者規則直接空手。
          assert.equal(table["1199"], undefined, job + ": no native melee weapon sprite, shows empty hands");
          continue;
        }
        assert.ok(table["1199"], job + ": every job that draws a held weapon has the 閻魔刀");
        const sheet = JSON.parse(readFileSync(new URL("assets/" + table["1199"], front)));
        // Jobs without Katana sprites used to borrow their own weapon image (mace,
        // rod, dagger, pistol...), which kept that weapon's shape. They now get
        // their own sheet cut from the swordsman's sakura katana.
        assert.equal(sheet.image, table["1199"].split("/").pop().replace(/\.json$/, ".png"), job + ": has its own katana sheet");
        const source = Object.entries(table).filter(([k]) => k !== "1199").map(([, v]) => JSON.parse(readFileSync(new URL("assets/" + v, front))));
        assert.ok(!source.some(s => s.image === sheet.image), job + ": no longer borrows the job's own weapon image");
        readFileSync(new URL("assets/parts/equip/" + sheet.image, front));
        readFileSync(new URL("assets/parts/equip/" + sheet.palette, front));
        borrowed++;
        continue;
      }
      const sheet = JSON.parse(readFileSync(new URL("assets/" + table["1199"], front)));
      const katana = JSON.parse(readFileSync(new URL("assets/" + table["1117"], front)));
      assert.equal(sheet.image, table["1199"].split("/").pop().replace(/\.json$/, ".png"), "the item-art sword has its own image");
      assert.notEqual(sheet.palette, katana.palette, "and has its own palette");
      readFileSync(new URL("assets/parts/equip/" + sheet.image, front));
      readFileSync(new URL("assets/parts/equip/" + sheet.palette, front));
      sheets++;
    }
  assert.equal(sheets, 18);
  assert.equal(borrowed, 54, "every other job/gender weapon table except gunslinger");
  const bodies = Object.keys(manifest.characters.bodies).filter(j => !manifest.equipment.weapons[j]);
  assert.deepEqual(bodies.sort(), ["noah", "noah_bag", "noah_ball", "noah_enma", "rabbit_walker", "star_gladiator", "taekwon"], "these jobs never draw a held weapon");
});

test("the lent item is a Relic T4 piece bound to its character", () => {
  const item = makeEnmaItem({ id: "c1", job: "knight" }, { uid: () => "u1", roll: (q, tier, id, job) => [{ q, tier, id, job }], slots: () => 4 });
  assert.deepEqual(item, { uid: "u1", itemId: 1199, cards: [null, null, null, null], quality: 5, ilvl: 60, tier: 4,
    affixes: [{ q: 5, tier: 4, id: 1199, job: "knight" }], owner: "c1" });
  assert.equal(isEnmaWeapon({ itemId: 1199 }), true);
  assert.equal(isEnmaWeapon({ id: 1199 }), true);
  assert.equal(isEnmaWeapon({ itemId: 1117 }), false);
  assert.equal(isEnmaWeapon(null), false);
});

function basicAttack() {
  return { id: "atk_twohand", cooldowns: 0, cfg: { cd: () => 1.6, dmg: () => 37.6, range: () => 110 },
    startCooldown() { this.cooldowns++; } };
}
function battle(enemies = []) {
  const hits = [];
  const game = { time: 0, state: "playing", enemies, events: { onAnnounce() {} }, shake() {},
    onScreen: x => Math.abs(x) < 1000 };
  const kit = { trueHit: (g, e, amount) => { hits.push([e.def.id, amount]); e.hp -= amount; if (e.hp <= 0) e.dead = true; } };
  return { game, kit, hits };
}
const enemy = (id, x, hp, boss) => ({ def: { id, ...(boss ? { boss } : {}) }, x, y: 0, hp, maxHp: hp, speedMult: 1 });

test("次元斬: the basic attack becomes a 180° fan at 1.35x reach, full damage to all in it", () => {
  const { game, kit } = battle();
  const weapon = basicAttack();
  assert.equal(armEnma(game, weapon, { itemId: 1117 }, kit), null, "another weapon: untouched");
  assert.equal(weapon.cfg.cone, undefined);
  const state = armEnma(game, weapon, { itemId: ENMA_ID, wtype: "양손검" }, kit);
  assert.ok(state);
  assert.equal(weapon.cfg.cone.angle, 180);
  assert.equal(weapon.cfg.cone.pct, 1);
  assert.equal(weapon.cfg.coneByReach, true);
  assert.ok(Math.abs(weapon.cfg.range(1) - 148.5) < 1e-9);
  assert.equal(weapon.cfg.dmg(1), 37.6, "damage stays the normal attack's");
  assert.equal(armEnma(game, weapon, { itemId: ENMA_ID }, kit), null, "never armed twice");
});

test("PvP keeps the plain two-handed swing", () => {
  for (const extra of [{ pvp: {} }, { duel: {} }, { standaloneParty: { room: { pvpRules: "duel" } } }]) {
    const { game, kit } = battle();
    Object.assign(game, extra);
    const weapon = basicAttack();
    assert.equal(armEnma(game, weapon, { itemId: ENMA_ID }, kit), null);
    assert.equal(weapon.cfg.cone, undefined);
  }
});

test("every release that starts the cooldown counts; the 100th fires 次元斬絕 and resets", () => {
  const mobs = [enemy("poring", 100, 500), enemy("orc", -400, 9000), enemy("far_away", 5000, 50)];
  const boss = enemy("baphomet", 200, 100000, "mvp");
  const { game, kit, hits } = battle([...mobs, boss]);
  const weapon = basicAttack();
  armEnma(game, weapon, { itemId: ENMA_ID }, kit);
  for (let i = 0; i < 99; i++) weapon.startCooldown(game);
  assert.equal(weapon.cooldowns, 99, "the engine's own cooldown still starts");
  assert.equal(game.enma.count, 99);
  assert.equal(hits.length, 0);
  weapon.startCooldown(game); // 100th: no game.schedule here, so the cut is immediate
  assert.equal(game.enma.count, 0);
  assert.equal(game.enma.triggers, 1);
  assert.equal(mobs[0].dead, true);
  assert.equal(mobs[1].dead, true, "any HP: one cut kills every non-boss on the field");
  assert.equal(mobs[2].dead, true, "off screen: cut all the same");
  assert.equal(boss.dead, undefined);
  assert.equal(boss.hp, 100000, "the cut itself does not hurt bosses");
  assert.equal(boss.speedMult, .5);
  assert.equal(boss.weak, .3);
  assert.equal(boss.weakUntil, 5);
  // Bleed: 1% max HP per second for 5 s, then the slow ends.
  // the debuff is refreshed until the last cut at 2 s, so it ends 7 s after the first cut
  for (let i = 0; i < 71; i++) { game.time += .1; enmaTick(game, .1); }
  const bleed = hits.filter(([id]) => id === "baphomet");
  assert.equal(bleed.length, 5);
  assert.ok(bleed.every(([, amount]) => amount === 1000));
  assert.equal(boss.hp, 95000);
  assert.equal(boss.speedMult, 1, "speed restored after 5 s");
  assert.equal(game.enma.marks.length, 0);
});

test("a second 次元斬絕 on a slowed boss refreshes it instead of stacking", () => {
  const boss = enemy("eddga", 0, 50000, "mvp");
  boss.weak = .5; boss.weakUntil = 99;
  const { game, kit } = battle([boss]);
  game.enma = { count: 0, triggers: 0, marks: [], kit };
  enmaCut(game, kit);
  game.time = 3;
  enmaCut(game, kit);
  assert.equal(boss.speedMult, .5);
  assert.equal(boss.weak, .5, "a stronger weaken already on the boss is kept");
  assert.equal(game.enma.marks[0].until, 8);
  releaseEnma(game);
  assert.equal(boss.speedMult, 1);
});

test("dead, removed and scripted enemies are skipped; hidden ones are cut", () => {
  const hidden = enemy("hidden", 0, 10); hidden.hiddenUntil = 5;
  const dead = enemy("dead", 0, 10); dead.dead = true;
  const removed = enemy("removed", 0, 10); removed.removed = true;
  const scripted = enemy("escort", 0, 10); scripted.hpFloor = 10;
  const { game, kit, hits } = battle([hidden, dead, removed, scripted]);
  assert.deepEqual(enmaTargets(game).mobs.map(e => e.def.id), ["hidden", "escort"]);
  game.enma = { count: 0, triggers: 0, marks: [], kit };
  assert.deepEqual(enmaCut(game, kit), { killed: 1, bosses: 0 });
  assert.equal(hidden.dead, true, "a hidden enemy is cut too");
  assert.deepEqual(hits.map(([id]) => id), ["hidden"]);
  assert.equal(scripted.dead, undefined, "scripted enemies that must not die stay");
});

test("次元斬絕: hidden enemies and enemies outside the screen and the view are cut", () => {
  const hiddenMob = enemy("hidden_mob", 0, 10); hiddenMob.hiddenUntil = 5;
  const farMob = enemy("far_mob", 5000, 10);
  const hiddenBoss = enemy("hidden_boss", 0, 50000, "mvp"); hiddenBoss.hiddenUntil = 5;
  const farBoss = enemy("far_boss", -5000, 50000, "mvp");
  const { game, kit } = battle([hiddenMob, farMob, hiddenBoss, farBoss]);
  game.onScreen = () => false;
  game.inView = () => false;
  assert.deepEqual(enmaTargets(game).mobs.map(e => e.def.id), ["hidden_mob", "far_mob"]);
  assert.deepEqual(enmaTargets(game).bosses.map(e => e.def.id), ["hidden_boss", "far_boss"]);
  game.enma = { count: 0, triggers: 0, marks: [], kit };
  assert.deepEqual(enmaCut(game, kit), { killed: 2, bosses: 2 });
  assert.equal(hiddenMob.dead, true);
  assert.equal(farMob.dead, true);
  for (const boss of [hiddenBoss, farBoss]) {
    assert.equal(boss.speedMult, .5, boss.def.id + ": slowed");
    assert.equal(boss.weak, .3, boss.def.id + ": weakened");
    assert.equal(boss.weakUntil, 5, boss.def.id + ": debuff for 5 s");
  }
});

test("次元斬絕: without kit.trueHit the damageEnemy fallback still reaches hidden enemies", () => {
  const hidden = enemy("hidden", 0, 10); hidden.hiddenUntil = 5;
  const hiddenBoss = enemy("hidden_boss", 0, 50000, "mvp"); hiddenBoss.hiddenUntil = 5;
  const game = { time: 0, state: "playing", enemies: [hidden, hiddenBoss], events: { onAnnounce() {} }, shake() {},
    // the engine's damageEnemy ignores hidden enemies
    damageEnemy(e, amount) { if (e.hiddenUntil > this.time) return; e.hp -= amount; if (e.hp <= 0) e.dead = true; } };
  game.enma = { count: 0, triggers: 0, marks: [], kit: {} };
  enmaCut(game, {});
  assert.equal(hidden.dead, true);
  assert.equal(hidden.hiddenUntil, 5, "the hidden state is put back after the hit");
  for (let i = 0; i < 12; i++) { game.time += .1; enmaTick(game, .1); }
  assert.ok(hiddenBoss.hp < 50000, "the hidden boss bleeds: " + hiddenBoss.hp);
  assert.equal(hiddenBoss.hiddenUntil, 5);
});

test("enmaRelease without an armed weapon does nothing", () => {
  assert.equal(enmaRelease({}), null);
  enmaTick({}, 1);
});

test("the bundle registers the gear, arms the basic attack and wires the hell reward", () => {
  const bundle = readFileSync(new URL("build/main-B5fPZH1M.js", front), "utf8");
  for (const needle of [
    'from "../standalone-enma.js"',
    "if(isStandaloneGame()){registerEnmaGear(Ae);ns.tick.push(enmaTick);}",
    "b&&kj(b,y);b&&armEnma(this,b,n.weapon,{coneFx:mj,",
    "makeEnma:c=>makeEnmaItem(c,{uid:hC,roll:Sh,slots:ig}),enmaName,cameraYaw:()=>ut.yaw",
  ]) assert.equal(bundle.split(needle).length, 2, needle);
  const index = readFileSync(new URL("index.html", front), "utf8");
  assert.match(index, /modulepreload" crossorigin href="\.\/standalone-enma\.js"/);
});

// ---- 斬痕: slash marks on the enemies a 次元斬 hits ----------------------------

function armedWithHit(prevHit) {
  const { game, kit } = battle();
  const weapon = basicAttack();
  if (prevHit) weapon.cfg.hit = prevHit;
  armEnma(game, weapon, { itemId: ENMA_ID }, kit);
  return { game, weapon, opts: weapon.cfg.hit(1, weapon) };
}

test("斬痕: every enemy a 次元斬 hits gets one slash mark, through the attack's afterHit", () => {
  const { game, opts } = armedWithHit();
  assert.equal(typeof opts.afterHit, "function", "the armed attack reports its hits");
  const mobs = [enemy("poring", 40, 100), enemy("poring", 60, 100), enemy("orc_warrior", 80, 100)];
  for (const m of mobs) opts.afterHit(game, m, 120, {});
  assert.equal(game.enma.hitFx.length, 3, "one mark per enemy hit");
  assert.equal(game.enma.hitFxSpawned, 3);
  assert.deepEqual(game.enma.hitFx.map(m => m.enemy), mobs);
  opts.afterHit(game, mobs[0], 120, {});
  assert.equal(game.enma.hitFx.length, 3, "a second hit on the same enemy restarts its mark instead of adding one");
  assert.equal(game.enma.hitFxSpawned, 3);
});

test("斬痕: a swing that hits nothing (or only starts its cooldown) spawns no mark", () => {
  const { game, weapon } = armedWithHit();
  weapon.startCooldown(game);
  enmaRelease(game);
  assert.equal(game.enma.hitFx?.length ?? 0, 0);
  assert.equal(game.enma.hitFxSpawned ?? 0, 0);
});

test("斬痕: the attack's own hit options and afterHit are kept", () => {
  const calls = [];
  const { game, opts } = armedWithHit(() => ({ knock: 40, afterHit: (g, e) => calls.push(e.def.id) }));
  assert.equal(opts.knock, 40);
  const m = enemy("poring", 40, 100);
  opts.afterHit(game, m, 10, {});
  assert.deepEqual(calls, ["poring"]);
  assert.equal(game.enma.hitFx.length, 1);
});

test("斬痕: at most ENMA.hitFx.cap marks at once, the oldest goes first", () => {
  const { game, opts } = armedWithHit();
  const mobs = Array.from({ length: ENMA.hitFx.cap + 8 }, (_, i) => enemy("m" + i, i, 100));
  for (const m of mobs) opts.afterHit(game, m, 10, {});
  assert.equal(game.enma.hitFx.length, ENMA.hitFx.cap);
  assert.equal(game.enma.hitFx[0].enemy, mobs[8], "the oldest marks were dropped");
  assert.equal(game.enma.hitFx.at(-1).enemy, mobs.at(-1));
});

test("斬痕: marks expire after ENMA.hitFx.ms", () => {
  const { game } = armedWithHit();
  const m = enemy("poring", 40, 100);
  const mark = spawnHitFx(game, m, 1000);
  assert.equal(mark.born, 1000);
  assert.equal(pruneHitFx(game, 1000 + ENMA.hitFx.ms - 1).length, 1);
  assert.equal(pruneHitFx(game, 1000 + ENMA.hitFx.ms).length, 0);
  assert.ok(ENMA.hitFx.ms <= 600, "short and snappy");
});

test("斬痕: the mark scales with the enemy (sprite height)", () => {
  const { game } = armedWithHit();
  const small = { ...enemy("poring", 0, 10), sprite: { height: 31 } };
  const big = { ...enemy("orc_warrior", 50, 10), sprite: { height: 96 } };
  assert.ok(spawnHitFx(game, big).size > spawnHitFx(game, small).size * 2);
});

test("斬痕: marks are not added in PvP or for another weapon", () => {
  const { game, kit } = battle();
  const weapon = basicAttack();
  armEnma(game, weapon, { itemId: 1117 }, kit);
  assert.equal(weapon.cfg.hit, undefined);
  const duel = battle().game; duel.duel = {};
  const w2 = basicAttack();
  armEnma(duel, w2, { itemId: ENMA_ID }, kit);
  assert.equal(w2.cfg.hit, undefined);
  assert.equal(spawnHitFx({}, enemy("poring", 0, 1)), null, "no armed weapon: nothing");
});

test("斬痕: the engine calls hit.afterHit for every landed hit", () => {
  const bundle = readFileSync(new URL("build/main-B5fPZH1M.js", front), "utf8");
  assert.equal(bundle.split("($=s.afterHit)==null||$.call(s,this,e,y,s)").length, 2);
});

// ---- 次元斬絕: the full-screen cut keeps repeating while the effect plays ----

// A battle whose game.schedule queues callbacks like the engine (game time).
function scheduledBattle(enemies = []) {
  const b = battle(enemies);
  const queue = [];
  b.sounds = [];
  b.game.schedule = (t, fn) => queue.push({ t, fn });
  b.kit.audio = { play: (name, vol) => b.sounds.push([name, vol]) };
  b.advance = dt => {
    b.game.time += dt;
    for (const job of queue) job.t -= dt;
    const due = queue.filter(j => j.t <= 1e-9);
    for (const job of due) queue.splice(queue.indexOf(job), 1);
    enmaTick(b.game, dt);
    for (const job of due) job.fn();
  };
  b.run = (seconds, step = 1 / 60) => { for (let t = 0; t < seconds - 1e-9; t += step) b.advance(Math.min(step, seconds - t)); };
  return b;
}
function fireZetsu(game, kit) {
  const weapon = basicAttack();
  armEnma(game, weapon, { itemId: ENMA_ID }, kit);
  for (let i = 0; i < ENMA.release; i++) weapon.startCooldown(game);
  return weapon;
}

test("次元斬絕: the cut lands after the cut-in, then repeats until the effect ends", () => {
  const { game, kit, advance, run, sounds } = scheduledBattle([enemy("poring", 0, 100)]);
  fireZetsu(game, kit);
  assert.equal(game.enma.storm ?? null, null, "no storm before the cut");
  run(ENMA.delay - .05);
  assert.equal(game.enemies[0].dead, undefined, "no cut before ENMA.delay");
  run(.1);
  assert.equal(game.enemies[0].dead, true, "the cut lands at ENMA.delay");
  assert.ok(game.enma.storm, "the storm starts with the cut");
  const cutAt = game.time;
  let waves = 0, lastKilled = 1;
  const spawned = [];
  // new enemies keep spawning while the effect plays
  let cuts = 0;
  while (game.time < cutAt + ENMA.storm.seconds - .25) {
    const e = enemy("spawn" + spawned.length, 50, 300);
    spawned.push(e); game.enemies.push(e);
    run(.2);
    if (e.dead) waves++;
    cuts = Math.max(cuts, game.enma.storm?.cuts ?? cuts);
  }
  assert.ok(spawned.length >= 5, "several waves spawned during the effect");
  assert.ok(spawned.every(e => e.dead), "every enemy spawned during the effect is cut");
  assert.ok(cuts >= 5, "the cut repeated several times: " + cuts);
  assert.ok(sounds.filter(([n]) => n === "bowling_bash").length >= 2, "repeat cuts are heard");
  assert.ok(sounds.filter(([n, v]) => n === "bowling_bash" && v === .3).length >= 1, "repeat cuts are quieter");
  // the effect ends: one last cut, then the storm is cleared
  const late = enemy("late", -50, 300); game.enemies.push(late);
  run(.2);
  assert.equal(late.dead, true, "an enemy present as the effect ends is cut");
  assert.equal(game.enma.storm, null, "the storm stops when the effect ends");
  const after = enemy("after", 0, 300); game.enemies.push(after);
  run(2);
  assert.equal(after.dead, undefined, "nothing is cut after the effect ended");
  assert.equal(game.enma.storm, null);
  assert.equal(game.enma.triggers, 1);
});

test("次元斬絕: bosses are slowed once and bleed normally through the repeated cuts", () => {
  const boss = enemy("baphomet", 200, 100000, "mvp");
  const { game, kit, run } = scheduledBattle([boss]);
  let lateBoss = null;
  fireZetsu(game, kit);
  run(ENMA.delay + .01);
  assert.equal(boss.speedMult, .5);
  lateBoss = enemy("eddga", -200, 50000, "mvp");
  game.enemies.push(lateBoss);
  run(.3);
  assert.equal(lateBoss.speedMult, .5, "a boss that arrives during the effect is marked too");
  assert.equal(boss.speedMult, .5, "repeated cuts never stack the slow");
  run(ENMA.storm.seconds);
  assert.equal(game.enma.storm, null);
  assert.equal(boss.speedMult, .5);
  assert.ok(Math.abs(game.enma.marks.find(m => m.enemy === boss).until - (ENMA.delay + ENMA.storm.seconds + ENMA.boss.seconds)) < .05,
    "the boss debuff lasts 5 s after the last cut");
  run(7);
  assert.equal(boss.speedMult, 1, "slow restored");
  assert.equal(lateBoss.speedMult, 1, "slow restored");
  assert.equal(game.enma.marks.length, 0);
  // 1% max HP per second for 5 s each: the repeats did not restart or multiply the bleed
  assert.ok(boss.hp <= 95000 && boss.hp >= 94000, "boss bleed about 5%: " + boss.hp);
  assert.ok(lateBoss.hp <= 47500 && lateBoss.hp >= 47000, "late boss bleed about 5%: " + lateBoss.hp);
});

test("次元斬絕: the storm is cleared when the battle ends", () => {
  const { game, kit, run } = scheduledBattle([]);
  fireZetsu(game, kit);
  run(ENMA.delay + .1);
  assert.ok(game.enma.storm);
  game.state = "over";
  enmaTick(game, .1);
  assert.equal(game.enma.storm, null);
  const e = enemy("x", 0, 10); game.enemies.push(e);
  game.state = "playing";
  run(1);
  assert.equal(e.dead, undefined, "no leftover cuts");
  fireZetsu(game, kit);
  run(ENMA.delay + .1);
  releaseEnma(game);
  assert.equal(game.enma.storm, null, "releaseEnma clears the storm");
});

test("次元斬絕: the item text says the kill repeats while the effect lasts", () => {
  assert.match(enmaText()[1], /2 秒內對全場連續斬擊 20 次，連續秒殺全場所有非BOSS敵人（無視隱身與視野），直到特效結束/);
  assert.doesNotMatch(enmaText()[1], /畫面|\{[cdn]\}/);
  assert.equal(ENMA.storm.seconds, 2);
  assert.equal(ENMA.storm.cuts, 20);
  assert.ok(Math.abs(ENMA.storm.interval - 2 / 19) < 1e-12);
});

test("次元斬絕: 20 full-field cuts in all, the last exactly 2 s after the first, at any frame step", () => {
  for (const step of [1 / 60, 1 / 30, .05, .1, 1 / 7, .3, .7, 2.5]) {
    // the cut deals the enemy's whole HP, so these test enemies get back up after every hit
    const mob = enemy("poring", 0, 1000);
    const far = enemy("far", 9000, 1000);
    const hidden = enemy("hidden", 0, 1000); hidden.hiddenUntil = 1e9;
    const { game, kit, hits, advance } = scheduledBattle([mob, far, hidden]);
    kit.trueHit = (g, e, amount) => { hits.push([e.def.id, amount]); };
    game.onScreen = () => false;
    fireZetsu(game, kit);
    while (game.time < ENMA.delay - 1e-9) advance(Math.min(step, ENMA.delay - game.time));
    // the scheduled cut may land on the frame that reaches ENMA.delay
    const cutAt = game.time;
    assert.ok(game.enma.storm, "step " + step + ": the storm starts with the cut");
    const count = () => hits.filter(([id]) => id === "poring").length;
    assert.equal(count(), 1, "step " + step + ": the first cut lands");
    let endedAt = null;
    for (let guard = 0; guard < 10000 && game.enma.storm; guard++) {
      advance(step);
      if (!game.enma.storm) endedAt = game.time;
    }
    assert.notEqual(endedAt, null, "step " + step + ": the storm ends");
    assert.ok(endedAt - cutAt >= ENMA.storm.seconds - 1e-9, "step " + step + ": lasts the full 2 s: " + (endedAt - cutAt));
    assert.ok(endedAt - cutAt < ENMA.storm.seconds + step + 1e-9, "step " + step + ": ends right after 2 s: " + (endedAt - cutAt));
    assert.equal(count(), 20, "step " + step + ": exactly 20 cuts");
    assert.equal(hits.filter(([id]) => id === "far").length, 20, "step " + step + ": the far enemy is cut every time");
    assert.equal(hits.filter(([id]) => id === "hidden").length, 20, "step " + step + ": the hidden enemy is cut every time");
    for (let i = 0; i < 20; i++) advance(step);
    assert.equal(count(), 20, "step " + step + ": nothing after the effect");
  }
});

test("次元斬絕: the follow-up cuts are evenly spaced and the 20th lands at 2 s", () => {
  const mob = enemy("poring", 0, 1000);
  const { game, kit, hits, advance } = scheduledBattle([mob]);
  kit.trueHit = (g, e, amount) => { hits.push([e.def.id, amount]); };
  fireZetsu(game, kit);
  while (!game.enma.storm) advance(1 / 240);
  const cutAt = game.time, at = [];
  let seen = hits.length;
  while (game.enma.storm) {
    advance(1 / 240);
    if (hits.length > seen) { for (let i = seen; i < hits.length; i++) at.push(game.time - cutAt); seen = hits.length; }
  }
  assert.equal(at.length, 19, "19 follow-up cuts after the first");
  at.forEach((t, i) => assert.ok(Math.abs(t - (i + 1) * 2 / 19) < 1 / 240 + 1e-9, "cut " + (i + 2) + " at " + t));
  assert.ok(Math.abs(at.at(-1) - 2) < 1 / 240 + 1e-9, "the 20th cut at 2 s: " + at.at(-1));
});

// ---- the looks: standalone-enma-fx.js ----------------------------------------

test("次元斬 is one cut over the half-circle in front, never round the back", () => {
  const drawn = [];
  class Graphics { clear() {} poly(p) { drawn.push(p); return this; } fill() { return this; } destroy() {} }
  const reach = 150, game = { _noahPixi: { Graphics, Container: class {} }, fxLayer: { addChild() {} }, screenPos: (x, y) => ({ x, y }), pixelScale: () => 1 };
  const fx = dimensionSlash(game, 0, 0, 0, reach);
  let far = 0;
  for (let ms = 0; ms < SLASH.cut; ms += 10) {
    drawn.length = 0; fx.update(10);
    for (const p of drawn.filter(p => p.length > 40)) for (let i = 0; i < p.length; i += 2) {   // the blade, not the petals
      assert.ok(p[i] > -1, "nothing behind the player");
      far = Math.max(far, Math.hypot(p[i], p[i + 1]));
    }
  }
  assert.ok(far >= reach && far < reach * 1.1, "it is drawn as far as it hits");
  assert.equal(crescent(0), 0);
  assert.ok(crescent(1) < 1e-9 && crescent(.66) > .99, "pointed at both ends");
  assert.ok(SLASH.ms > SLASH.cut * 3, "the petals stay after the cut");
});

test("斬痕: the rings go all the way round the enemy", () => {
  const sides = new Set(), ctx = new Proxy({ createRadialGradient: () => ({ addColorStop() {} }), lineTo(x, y) { sides.add((x > 0) + "," + (y > 0)); } }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  drawWrapMark(ctx, 0, 0, 80, .3, 1, ENMA.hitFx.slashes);
  assert.equal(sides.size, 4);
});

test("次元斬: the effect draws on the engine's layer, ends by itself and cleans up", () => {
  let destroyed = 0, polys = 0;
  class Graphics { clear() {} poly(p) { assert.ok(p.every(Number.isFinite)); polys++; return this; } circle() { return this; } fill() { return this; } destroy() { destroyed++; } }
  const game = { _noahPixi: { Graphics, Container: class {} }, fxLayer: { addChild() {} }, screenPos: (x, y, up = 0) => ({ x, y: y * .7 - up }), pixelScale: () => 1 };
  const fx = dimensionSlash(game, 0, 0, 1, 150);
  assert.ok(fx.view);
  let ms = 0;
  while (!fx.update(16)) { ms += 16; assert.ok(ms < 2000); }
  assert.ok(Math.abs(ms - SLASH.ms) < 20);
  assert.equal(destroyed, 1);
  assert.ok(polys > 100);
  assert.equal(dimensionSlash({}, 0, 0, 0, 150), null, "without the drawing classes the engine's own sweep is used");
});

test("次元斬絕: the pieces of the broken screen cover it exactly, without gaps", () => {
  const area = p => Math.abs(p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y; }, 0)) / 2;
  assert.equal(splitPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], 5, 5, 0).length, 2);
  assert.equal(splitPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], 50, 50, 0).length, 1, "a line that misses cuts nothing");
  for (const [W, H] of [[1280, 900], [390, 844], [844, 390]]) {
    const cuts = Array.from({ length: 9 }, () => ({ x: W * (.3 + .4 * Math.random()), y: H * (.3 + .4 * Math.random()), a: Math.random() * 3 }));
    const pieces = breakScreen(W, H, cuts, { cap: 55 });
    assert.ok(pieces.length >= 20 && pieces.length <= 56 * 2, String(pieces.length));
    assert.ok(Math.abs(pieces.reduce((s, p) => s + area(p), 0) - W * H) < W * H * .001);
    assert.ok(pieces.flat().every(([x, y]) => x >= -1e-6 && y >= -1e-6 && x <= W + 1e-6 && y <= H + 1e-6));
  }
  assert.equal(zetsuOverlay({ name: "x", delay: .5, seconds: 1, interval: .1 }, null, null), null, "no page: nothing");
});

test("the effects module is preloaded with the page", () => {
  assert.match(readFileSync(new URL("index.html", front), "utf8"), /modulepreload" crossorigin href="\.\/standalone-enma-fx\.js"/);
});

test("次元斬絕: the sound of the breaking screen hits at once and falls off", () => {
  const manifest = JSON.parse(readFileSync(new URL("assets/manifest.json", front), "utf8"));
  const wav = readFileSync(new URL("assets/" + manifest.sounds[ENMA.shatter.id], front));
  const rate = wav.readUInt32LE(24), pcm = new Int16Array(wav.buffer.slice(wav.byteOffset + 44, wav.byteOffset + wav.length));
  const level = (from, to) => { let s = 0; const a = Math.floor(from * rate), b = Math.floor(to * rate); for (let i = a; i < b; i++) s += pcm[i] ** 2; return Math.sqrt(s / (b - a)); };
  assert.ok(level(0, .02) > 5000, "no silence before the blow");
  assert.ok(level(0, .3) > level(.6, .9) * 2 && level(.6, .9) > level(1.4, 1.7) * 2, "one blow, one fall-off");
  assert.ok(level(pcm.length / rate - .02, pcm.length / rate) < 100, "it fades out");
});

test("次元斬絕: the screen starts its sound once, as it breaks", () => {
  const frames = [], ctx = new Proxy({}, { get: (o, k) => o[k] ?? (() => ({ addColorStop() {} })), set: () => true });
  const element = () => ({ style: {}, getContext: () => ctx, remove() {}, isConnected: true });
  const doc = { body: { append() {} }, getElementById: () => null, createElement: element, querySelectorAll: () => [] };
  const win = { innerWidth: 800, innerHeight: 600, setTimeout: f => f(), requestAnimationFrame: f => frames.push(f) };
  const heard = [];
  let now = 0;
  const start = performance.now();
  zetsuOverlay({ name: "x", delay: ENMA.delay, seconds: ENMA.storm.seconds, interval: ENMA.storm.interval, onBreak: () => heard.push(now) }, doc, win);
  while (frames.length) { now += 16; frames.shift()(start + now); }
  assert.equal(heard.length, 1);
  assert.ok(Math.abs(heard[0] - ENMA.delay * 1000) < 20, String(heard[0]));
});
