import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ENMA, ENMA_ID, enmaGearDefinition, registerEnmaGear, makeEnmaItem, isEnmaWeapon, armEnma, enmaRelease,
  enmaCut, enmaTick, enmaTargets, releaseEnma, enmaText, enmaLore, enmaName, spawnHitFx, pruneHitFx,
} from "../ro-survivors-frontend-2026-12-02/standalone-enma.js";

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
      assert.equal(sheet.image, katana.image, "the Katana's indexed image is shared");
      assert.notEqual(sheet.palette, katana.palette, "only the palette changes");
      readFileSync(new URL("assets/parts/equip/" + sheet.palette, front));
      sheets++;
    }
  assert.equal(sheets, 18);
  assert.equal(borrowed, 56, "every other job/gender weapon table");
  const bodies = Object.keys(manifest.characters.bodies).filter(j => !manifest.equipment.weapons[j]);
  assert.deepEqual(bodies.sort(), ["noah", "noah_bag", "noah_ball", "rabbit_walker", "star_gladiator", "taekwon"], "these jobs never draw a held weapon");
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
  assert.equal(mobs[1].dead, true, "any HP: one cut kills every non-boss on screen");
  assert.equal(mobs[2].dead, undefined, "off screen: untouched");
  assert.equal(boss.dead, undefined);
  assert.equal(boss.hp, 100000, "the cut itself does not hurt bosses");
  assert.equal(boss.speedMult, .5);
  assert.equal(boss.weak, .3);
  assert.equal(boss.weakUntil, 5);
  // Bleed: 1% max HP per second for 5 s, then the slow ends.
  for (let i = 0; i < 70; i++) { game.time += .1; enmaTick(game, .1); }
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

test("hidden, dead and scripted enemies are skipped", () => {
  const hidden = enemy("hidden", 0, 10); hidden.hiddenUntil = 5;
  const dead = enemy("dead", 0, 10); dead.dead = true;
  const scripted = enemy("escort", 0, 10); scripted.hpFloor = 10;
  const { game, kit, hits } = battle([hidden, dead, scripted]);
  assert.deepEqual(enmaTargets(game).mobs.map(e => e.def.id), ["escort"]);
  game.enma = { count: 0, triggers: 0, marks: [], kit };
  assert.deepEqual(enmaCut(game, kit), { killed: 0, bosses: 0 });
  assert.equal(hits.length, 0);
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
