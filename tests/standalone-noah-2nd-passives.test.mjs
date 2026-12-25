import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  registerNoahSecondPassiveHooks,
  noahComboKick, noahGuardCounter, noahStarResonance,
  noahSoulPactKill, noahSoulPactMult, noahShadowPierce, noahVenomAmbush,
} from "../ro-survivors-frontend-2026-12-02/standalone-noah.js";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const GAME = path.join(ROOT, "ro-survivors-frontend-2026-12-02");
globalThis.document ??= { createElement: () => ({ relList: { supports: () => true }, getContext: () => ({}) }), addEventListener() {}, querySelectorAll: () => [] };
globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
globalThis.localStorage ??= { getItem() {}, setItem() {} };
globalThis.location ??= new URL("http://localhost/");
const bundle = await import(path.join(GAME, "build/soul_linker-JI7_ZzFw.js"));
const talents = Object.values(bundle.d);
const skills = bundle.g;
const manifest = JSON.parse(readFileSync(path.join(GAME, "assets/manifest.json"), "utf8"));

const NEW = {
  0: ["rabbit_walker.0.s0_combo_kick", "rabbit_walker.0.s0_guard_counter"],
  1: ["rabbit_walker.1.s1_star_resonance", "rabbit_walker.1.s1_soul_pact"],
  2: ["rabbit_walker.2.s2_shadow_pierce", "rabbit_walker.2.s2_venom_ambush"],
};
const byId = id => talents.find(t => t.id === id);
const DEDICATED_ICONS = {
  "rabbit_walker.0.s0_combo_kick": "noah_combo_kick",
  "rabbit_walker.0.s0_guard_counter": "noah_guard_counter",
  "rabbit_walker.1.s1_star_resonance": "noah_star_resonance",
  "rabbit_walker.1.s1_soul_pact": "noah_soul_pact",
  "rabbit_walker.2.s2_shadow_pierce": "noah_shadow_pierce",
  "rabbit_walker.2.s2_venom_ambush": "noah_venom_ambush",
};

function withRandom(value, fn) {
  const orig = Math.random;
  Math.random = () => value;
  try { return fn(); } finally { Math.random = orig; }
}

function makeGame(ext = {}, extra = {}) {
  const hits = [];
  const statuses = [];
  const game = {
    time: 0, hp: 100, basicAttack: "atk_sword",
    stats: { ext, maxHp: 1000, powerMelee: 1, powerRanged: 1, areaMult: 1 },
    skillDef: id => skills[id],
    damageEnemy: (enemy, amount, opts) => { hits.push({ enemy, amount, opts }); enemy.hp -= amount; if (enemy.hp <= 0) enemy.dead = true; },
    applyStatus: (enemy, st) => statuses.push({ enemy, st }),
    enemiesInRadius: (x, y, r) => game.enemies.filter(e => !e.dead && Math.hypot(e.x - x, e.y - y) <= r + e.radius),
    enemies: [],
    hits, statuses,
    ...extra,
  };
  return game;
}
const mob = (x = 0, y = 0) => ({ x, y, radius: 10, hp: 1e6, dead: false, marks: [], addMark(src, v, until) { this.marks.push({ src, v, until }); } });

function applyStat(id, rank) {
  const s = { powerMelee: 0, powerMagic: 0, powerRanged: 0, critChance: 0, critMult: 1.6, damageReduction: 0, dotDmg: 0, ext: {} };
  byId(id).stat(s, rank);
  return s;
}

test("諾亞二轉 3 個專精各新增 2 招 maxRank 10 被動，位置不重疊、icon 存在於 manifest", () => {
  const branches = [...new Set(talents.filter(t => t.job === "rabbit_walker").map(t => t.branch))].sort();
  assert.deepEqual(branches, [0, 1, 2]);
  for (const b of branches) {
    const nodes = talents.filter(t => t.job === "rabbit_walker" && t.branch === b);
    const cells = nodes.map(t => `${t.row},${t.col}`);
    assert.equal(new Set(cells).size, cells.length, `branch ${b}: overlapping cells`);
    const added = nodes.filter(t => !t.learn && t.maxRank === 10);
    assert.equal(added.length, 2, `branch ${b}: two rank-10 passives`);
    assert.deepEqual(added.map(t => t.id).sort(), [...NEW[b]].sort());
    for (const t of added) {
      assert.equal(typeof t.stat, "function", `${t.id} has stat`);
      assert.ok(!t.learn, `${t.id} is passive`);
      assert.ok(manifest.icons[t.icon], `${t.id} icon ${t.icon} in manifest`);
      assert.ok(existsSync(path.join(GAME, "assets", manifest.icons[t.icon])), `${t.id} icon file`);
      assert.equal(t.icon, DEDICATED_ICONS[t.id], `${t.id} uses its dedicated icon`);
      assert.equal(manifest.icons[t.icon], `icons/${t.icon}.png`, `${t.id} icon path`);
      const png = readFileSync(path.join(GAME, "assets", manifest.icons[t.icon]));
      assert.equal(png.subarray(1, 4).toString("ascii"), "PNG", `${t.id} icon is PNG`);
      assert.equal(png.readUInt32BE(16), 24, `${t.id} icon width`);
      assert.equal(png.readUInt32BE(20), 24, `${t.id} icon height`);
      for (const r of [1, 10]) {
        const text = t.desc(r);
        assert.ok(text.length > 10, `${t.id} desc`);
      }
      assert.match(t.desc(10), /滿級/);
    }
  }
});

test("各新被動 1 級與 10 級的屬性數值", () => {
  for (const r of [1, 10]) {
    let s = applyStat(NEW[0][0], r);
    assert.ok(Math.abs(s.powerMelee - 0.02 * r) < 1e-9); assert.equal(s.ext.noahComboKick, r);
    s = applyStat(NEW[0][1], r);
    assert.ok(Math.abs(s.damageReduction - 0.015 * r) < 1e-9); assert.equal(s.ext.noahGuardCounter, r);
    s = applyStat(NEW[1][0], r);
    assert.ok(Math.abs(s.powerMagic - 0.02 * r) < 1e-9); assert.equal(s.ext.noahStarResonance, r);
    s = applyStat(NEW[1][1], r);
    assert.equal(s.ext.noahSoulPact, r);
    s = applyStat(NEW[2][0], r);
    assert.ok(Math.abs(s.critChance - 0.01 * r) < 1e-9); assert.ok(Math.abs(s.critMult - (1.6 + 0.04 * r)) < 1e-9);
    s = applyStat(NEW[2][1], r);
    assert.ok(Math.abs(s.dotDmg - 0.03 * r) < 1e-9); assert.equal(s.ext.noahVenomAmbush, r);
  }
});

test("連環兔踢：每第 5 次普攻／近戰命中追加傷害，1 級 8%、10 級 80%，遠程不計數", () => {
  for (const [rank, mult] of [[1, 0.08], [10, 0.8]]) {
    const g = makeGame({ noahComboKick: rank });
    const e = mob();
    for (let i = 0; i < 4; i++) assert.equal(noahComboKick(g, e, 100, { src: "atk_sword" }), false);
    assert.equal(g.hits.length, 0);
    assert.equal(noahComboKick(g, e, 100, { src: "bowling_bash" }), true);
    assert.equal(g.hits.length, 1);
    assert.ok(Math.abs(g.hits[0].amount - 100 * mult) < 1e-9, `rank ${rank}`);
    assert.equal(g.hits[0].opts.noahPassive, true);
    // passive damage itself and splash parts never count or recurse
    assert.equal(noahComboKick(g, e, 50, { src: "atk_sword", part: "連環兔踢", noahPassive: true }), false);
    for (let i = 0; i < 6; i++) noahComboKick(g, e, 100, { src: "atk_bow" });
    assert.equal(g.hits.length, 1, "ranged basic does not count");
  }
  const g = makeGame({});
  for (let i = 0; i < 10; i++) noahComboKick(g, mob(), 100, { src: "atk_sword" });
  assert.equal(g.hits.length, 0, "not learned: no effect");
});

test("武神兔盾：被擊中時 1 級 3% / 10 級 30% 機率反擊攻擊者與周圍敵人", () => {
  for (const rank of [1, 10]) {
    const chance = 0.03 * rank;
    const a = mob(0, 0), near = mob(50, 0), far = mob(900, 0);
    const g = makeGame({ noahGuardCounter: rank });
    g.enemies = [a, near, far];
    assert.equal(withRandom(chance - 1e-6, () => noahGuardCounter(g, a)), true);
    assert.deepEqual(g.hits.map(h => h.enemy), [a, near]);
    assert.ok(Math.abs(g.hits[0].amount - 1000 * 0.05 * 1.5) < 1e-9);
    assert.equal(withRandom(chance + 1e-6, () => noahGuardCounter(g, a)), false);
    assert.equal(g.hits.length, 2);
  }
});

test("星兔共鳴：魔法命中 1 級 3% / 10 級 30% 機率，向周圍最多 3 名敵人造成 50% 傷害", () => {
  for (const rank of [1, 10]) {
    const chance = 0.03 * rank;
    const t = mob(0, 0);
    const g = makeGame({ noahStarResonance: rank });
    g.enemies = [t, mob(30, 0), mob(60, 0), mob(90, 0), mob(120, 0), mob(800, 0)];
    assert.equal(withRandom(chance - 1e-6, () => noahStarResonance(g, t, 200, { src: "storm_gust" })), 3);
    assert.equal(g.hits.length, 3);
    assert.ok(g.hits.every(h => h.amount === 100));
    assert.equal(withRandom(chance + 1e-6, () => noahStarResonance(g, t, 200, { src: "storm_gust" })), 0);
    assert.equal(withRandom(0, () => noahStarResonance(g, t, 200, { src: "bowling_bash" })), 0, "physical hits do not trigger");
    assert.equal(g.hits.length, 3);
  }
});

test("月兔靈契：擊殺疊層（上限 10、6 秒），魔法傷害每層 1 級 +1% / 10 級 +10%", () => {
  for (const [rank, per] of [[1, 0.01], [10, 0.10]]) {
    const g = makeGame({ noahSoulPact: rank });
    assert.equal(noahSoulPactMult(g, { src: "storm_gust" }), 1, "no stacks yet");
    for (let i = 0; i < 3; i++) noahSoulPactKill(g);
    assert.ok(Math.abs(noahSoulPactMult(g, { src: "storm_gust" }) - (1 + 3 * per)) < 1e-9);
    assert.equal(noahSoulPactMult(g, { src: "bowling_bash" }), 1, "only magic damage");
    for (let i = 0; i < 20; i++) noahSoulPactKill(g);
    assert.equal(g._noahSoulStacks, 10);
    assert.ok(Math.abs(noahSoulPactMult(g, { src: "meteor_storm" }) - (1 + 10 * per)) < 1e-9);
    g.time = 7;
    assert.equal(noahSoulPactMult(g, { src: "storm_gust" }), 1, "expires after 6 s");
    assert.equal(noahSoulPactKill(g), 1, "restarts from 1 stack");
  }
});

test("兔影穿心：遠程物理命中 1 級 3% / 10 級 30% 機率附加穿心弱點（受傷 +3% / +30%，4 秒）", () => {
  for (const rank of [1, 10]) {
    const chance = 0.03 * rank;
    const g = makeGame({ noahShadowPierce: rank });
    const e = mob();
    assert.equal(withRandom(chance - 1e-6, () => noahShadowPierce(g, e, 100, { src: "atk_bow" })), true);
    assert.equal(e.marks.length, 1);
    assert.ok(Math.abs(e.marks[0].v - 0.03 * rank) < 1e-9);
    assert.equal(e.marks[0].until, 4);
    assert.equal(withRandom(chance + 1e-6, () => noahShadowPierce(g, e, 100, { src: "arrow_vulcan" })), false);
    assert.equal(withRandom(0, () => noahShadowPierce(g, e, 100, { src: "atk_sword" })), false, "melee does not trigger");
    assert.equal(withRandom(0, () => noahShadowPierce(g, e, 100, { src: "atk_rod" })), false, "magic does not trigger");
    assert.equal(e.marks.length, 1);
  }
});

test("毒兔潛襲：直接命中 1 級 2.5% / 10 級 25% 機率使目標中毒（強度 0.3 / 3.0）", () => {
  for (const rank of [1, 10]) {
    const chance = 0.025 * rank;
    const g = makeGame({ noahVenomAmbush: rank });
    const e = mob();
    assert.equal(withRandom(chance - 1e-6, () => noahVenomAmbush(g, e, 100, { src: "atk_bow" })), true);
    assert.equal(g.statuses.length, 1);
    assert.ok(Math.abs(g.statuses[0].st.poison - 0.3 * rank) < 1e-9);
    assert.equal(withRandom(chance + 1e-6, () => noahVenomAmbush(g, e, 100, { src: "atk_bow" })), false);
    assert.equal(withRandom(0, () => noahVenomAmbush(g, e, 100, { src: "atk_bow", part: "Salpicadura" })), false);
    assert.equal(g.statuses.length, 1);
  }
});

test("戰鬥 hook 已註冊到 main bundle，並接到 hit / kill / damageMult / hurt", () => {
  const main = readFileSync(path.join(GAME, "build/main-B5fPZH1M.js"), "utf8");
  assert.ok(main.includes("registerNoahSecondPassiveHooks(ns);"));
  assert.ok(main.includes("noahTick, registerNoahSecondPassiveHooks } from \"../standalone-noah.js\";"));
  const hooks = { start: [], tick: [], hurt: [], damageMult: [], hit: [], kill: [], cast: [] };
  registerNoahSecondPassiveHooks(hooks);
  registerNoahSecondPassiveHooks(hooks);
  assert.equal(hooks.hit.length, 1); assert.equal(hooks.kill.length, 1);
  assert.equal(hooks.hurt.length, 1); assert.equal(hooks.damageMult.length, 1);
  // Through the hooks: combo kick fires on the 5th melee hit
  const g = makeGame({ noahComboKick: 10 });
  hooks.start.forEach(f => f(g));
  const e = mob();
  for (let i = 0; i < 5; i++) hooks.hit[0](g, e, 100, { src: "atk_sword" });
  assert.equal(g.hits.length, 1);
  assert.ok(Math.abs(g.hits[0].amount - 80) < 1e-9);
  // hurt hook returns the damage unchanged
  assert.equal(hooks.hurt[0](makeGame({}), 42, null), 42);
});
