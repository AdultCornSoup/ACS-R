import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ENMA, ENMA_ID, makeEnmaItem } from "../ro-survivors-frontend-2026-12-02/standalone-enma.js";
import { createSkillJewelCatalog } from "../ro-survivors-frontend-2026-12-02/standalone-skill-jewels.js";

// Runs the Jeweler's own code from the shipped bundle, so the checks below
// exercise the real list filter, socket/unset validation and effect code.
const buildDir = new URL("../ro-survivors-frontend-2026-12-02/build/", import.meta.url);
const mainName = readdirSync(buildDir).filter(n => n.startsWith("main-") && n.endsWith(".js"));
assert.equal(mainName.length, 1);
const bundle = readFileSync(new URL(mainName[0], buildDir), "utf8");

function slice(startMarker, endMarker) {
  const a = bundle.indexOf(startMarker);
  assert.ok(a >= 0, "missing " + startMarker);
  assert.equal(bundle.indexOf(startMarker, a + 1), -1, "ambiguous " + startMarker);
  const b = bundle.indexOf(endMarker, a);
  assert.ok(b > a, "missing " + endMarker);
  return bundle.slice(a, b);
}
function balanced(startMarker) {
  const a = bundle.indexOf(startMarker);
  assert.ok(a >= 0, "missing " + startMarker);
  let depth = 0;
  for (let i = bundle.indexOf("{", a); i < bundle.length; i++) {
    if (bundle[i] === "{") depth++;
    else if (bundle[i] === "}" && --depth === 0) return bundle.slice(a, i + 1);
  }
  throw new Error("unbalanced " + startMarker);
}

const defs = slice('const bd=["g","r","y","o","b"]', "const bc={");
const applySrc = balanced("function applyEquippedJewels(");
const socketSrc = balanced("function saveLocalJewelSocket(");
// Upstream 2.8.0 rewrote j() to score each piece once and page the list (24 per page);
// the eligibility filter is now the first .filter inside j(), before .map/.sort.
const listFilter = (bundle.match(/j=\(\)=>t\.inventory\.filter\((G=>.*?)\)\.sort/)
  ?? bundle.match(/j=\(\)=>\{[\s\S]*?return t\.inventory\.filter\((G=>.*?)\)\s*\.map\(item=>/))?.[1];
const uiList = bundle.match(/Ie=v\(\)\.filter\((Me=>.*?)\)(?:,|;)/)?.[1];
const uiAdmit = bundle.match(/rt=bd\.filter\((Me=>.*?)\)\.map/)?.[1];
assert.ok(listFilter && uiList && uiAdmit, "jeweler list/UI filters found");

const skillJewels = createSkillJewelCatalog({
  firstJobs: {
    swordsman: { basic: { dmg: true, utils: ["haste", "reach"] }, bash: { dmg: true, utils: ["haste", "reach"] } },
  },
  secondJobs: [],
  talents: [],
  skills: {},
  jobLine: job => [job],
});

function harness(items, loose) {
  const character = { id: "hero", job: "swordsman" };
  let stash = { inventory: items, jewels: { ...loose } };
  const gear = {
    [ENMA_ID]: { id: ENMA_ID, slot: "weapon" },
    1101: { id: 1101, slot: "weapon" },
    2101: { id: 2101, slot: "shield" },
    2601: { id: 2601, slot: "acc" },
    2301: { id: 2301, slot: "armor" },
    2201: { id: 2201, slot: "head_top" },
    2401: { id: 2401, slot: "shoes" },
  };
  const factory = new Function(
    "skillJewels", "st", "Pt", "Ae", "Lo", "Cg", "Yo",
    defs + "\n" + applySrc + "\n" + socketSrc + "\n" +
    "return { ub, tx, na, saveLocalJewelSocket, applyEquippedJewels," +
    " list: (t) => t.inventory.filter(" + listFilter + ")," +
    " uiList: (J, A, v) => v().filter(" + uiList + ")," +
    " uiAdmit: (J, A, bd) => bd.filter(" + uiAdmit + "), bd };",
  );
  const api = factory(
    skillJewels,
    id => (id === character.id ? character : null),
    () => stash,
    gear,
    (c, item) => !item.owner || item.owner === c.id,
    () => "invalid",
    next => { stash = next; },
  );
  return { api, character, gear, stash: () => stash };
}

const enma = () => ({ ...makeEnmaItem({ id: "hero", job: "swordsman" }, { uid: () => "enma" }), uid: "enma" });
const ALL = {
  green: "g.str.4", orange: "o.crit.3", blue: "b.hp.2",
  ruby: "r.bash.1", citrine: "y.bash.haste.0",
};
const looseAll = () => Object.fromEntries(Object.values(ALL).map(k => [k, 50]));

test("二弟的閻魔刀 is lent bound (owner) and is Relic tier 4, so it has two jewel sockets", () => {
  const item = enma();
  assert.equal(item.itemId, ENMA_ID);
  assert.equal(item.owner, "hero", "the lent weapon carries its owner");
  assert.equal(item.tier, 4);
  assert.equal(ENMA.quality, 5);
  const { api } = harness([item], {});
  assert.equal(api.ub(item.tier, item.quality), 2);
});

test("the Jeweler lists 二弟的閻魔刀 even though it is bound to its owner; other bound gear stays hidden", () => {
  const items = [
    enma(),
    { uid: "rod", itemId: 1101, owner: "hero", tier: 4, quality: 5 },
    { uid: "sword", itemId: 1101, tier: 4, quality: 3 },
    { uid: "low", itemId: 1101, tier: 2, quality: 3 },
  ];
  const { api, character } = harness(items, {});
  const listed = api.list({ ...character, inventory: items }).map(i => i.uid);
  assert.deepEqual(listed, ["enma", "sword"]);
});

test("every jewel colour can be socketed into, replaced on and removed from 二弟的閻魔刀", () => {
  for (const [name, key] of Object.entries(ALL)) {
    const h = harness([enma()], looseAll());
    h.api.saveLocalJewelSocket("hero", "enma", 0, key);
    let item = h.stash().inventory[0];
    assert.deepEqual(item.jewels, [key, null], name + " socketed in hole 0");
    assert.equal(h.stash().jewels[key], 49, name + " taken from the bag");
    h.api.saveLocalJewelSocket("hero", "enma", 1, key === ALL.green ? ALL.blue : ALL.green);
    item = h.stash().inventory[0];
    assert.equal(item.jewels.filter(Boolean).length, 2, "second hole usable");
    const replacement = key === ALL.citrine ? ALL.orange : ALL.citrine;
    h.api.saveLocalJewelSocket("hero", "enma", 0, replacement);
    assert.equal(h.stash().inventory[0].jewels[0], replacement, name + " replaced");
    h.api.saveLocalJewelSocket("hero", "enma", 0, null);
    assert.equal(h.stash().inventory[0].jewels[0], null, name + " removed");
    const saved = JSON.parse(JSON.stringify(h.stash()));
    assert.equal(saved.inventory[0].jewels.length, 2, "socketed jewels survive save/load");
  }
});

test("the Jeweler UI offers all five colours for 二弟的閻魔刀", () => {
  const h = harness([enma()], looseAll());
  const A = h.stash().inventory[0];
  const loose = () => Object.entries(h.stash().jewels).map(([key, n]) => ({ key, n, j: h.api.na(key) }));
  const offered = h.api.uiList("weapon", A, loose).map(x => x.j.color).sort();
  assert.deepEqual(offered, ["b", "g", "o", "r", "y"]);
  assert.deepEqual(h.api.uiAdmit("weapon", A, h.api.bd).sort(), ["b", "g", "o", "r", "y"]);
});

test("jewel effects on 二弟的閻魔刀 apply for every colour (stat, skill damage, skill utility)", () => {
  const h = harness([enma()], {});
  const stats = [], mods = {}, desc = {};
  const run = new Function("skillJewels", "bc", "sc", "Nu",
    defs + "\n function Yn(){return \"\"} function yi(){return \"\"} const yw={haste:\"cd\"};\n" + applySrc + "\n return applyEquippedJewels;")(
    skillJewels,
    Object.fromEntries(["str", "crit", "hp"].map(k => [k, amount => ({ amount })])),
    () => ({ dmg: 0, cd: 0, area: 0, duration: 0, pierce: 0, reach: 0 }),
    "basic",
  );
  run(Object.values(ALL), 2, h.character, mods, stats, desc);
  assert.equal(stats.length, 3, "green, orange and blue give stat bonuses");
  assert.ok(stats.every(s => s.amount > 0));
  assert.ok(mods.bash.dmg > 0, "ruby adds skill damage");
  assert.ok(mods.bash.cd > 0, "citrine adds skill utility");
});

test("other equipment keeps its original jewel colour limits and bound-gear rule", () => {
  const items = [
    { uid: "sword", itemId: 1101, tier: 3, quality: 2 },
    { uid: "shield", itemId: 2101, tier: 3, quality: 2 },
    { uid: "acc", itemId: 2601, tier: 3, quality: 2 },
    { uid: "armor", itemId: 2301, tier: 3, quality: 2 },
    { uid: "head", itemId: 2201, tier: 3, quality: 2 },
    { uid: "bound", itemId: 1101, tier: 3, quality: 2, owner: "hero" },
  ];
  const h = harness(items, looseAll());
  const ok = (uid, key) => { try { h.api.saveLocalJewelSocket("hero", uid, 0, key); return true; } catch { return false; } };
  const expect = {
    sword: { green: true, ruby: true, citrine: false, orange: false, blue: false },
    shield: { green: true, ruby: true, citrine: false, orange: false, blue: false },
    acc: { green: true, ruby: false, citrine: true, orange: false, blue: false },
    armor: { green: true, ruby: false, citrine: false, orange: false, blue: true },
    head: { green: true, ruby: false, citrine: false, orange: true, blue: false },
  };
  for (const [uid, rules] of Object.entries(expect)) {
    for (const [name, allowed] of Object.entries(rules)) {
      assert.equal(ok(uid, ALL[name]), allowed, uid + " + " + name);
    }
  }
  assert.equal(ok("bound", ALL.green), false, "other bound gear still cannot take jewels");
  const loose = () => Object.entries(looseAll()).map(([key, n]) => ({ key, n, j: h.api.na(key) }));
  assert.deepEqual(h.api.uiList("weapon", items[0], loose).map(x => x.j.color).sort(), ["g", "r"]);
  assert.deepEqual(h.api.uiAdmit("acc", items[2], h.api.bd).sort(), ["g", "y"]);
});
