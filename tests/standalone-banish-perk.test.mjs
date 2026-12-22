import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const build = new URL("../ro-survivors-frontend-2026-12-02/build/", import.meta.url);
const main = readFileSync(new URL("main-B5fPZH1M.js", build), "utf8");

// Original Banish costs for ranks 1-4; ranks 5-10 continue the +2 step of the last two ranks.
const ORIGINAL_COSTS = [3, 4, 6, 8];
const EXPECTED_COSTS = [3, 4, 6, 8, 10, 12, 14, 16, 18, 20];

function slice(start, end) {
  assert.equal(main.split(start).length - 1, 1, "unique start: " + start);
  const from = main.indexOf(start), to = main.indexOf(end, from);
  assert.ok(to > from, "following boundary: " + end);
  return main.slice(from, to);
}
const plain = value => JSON.parse(JSON.stringify(value));

// The shipped perk catalog and purchase/loadout functions, run verbatim against a stub account.
function chronicler(points, account = { perks: {}, perksOff: [] }) {
  const context = { iC: () => points, wa: () => account, ad() {} };
  vm.createContext(context);
  vm.runInContext([
    slice("const Bi=[", "function Yu("),
    slice("function Yu(", "const bg="),
  ].join("\n").replace("const Bi=", "var Bi="), context);
  return { ...context, account };
}
const banish = ({ Bi }) => plain(Bi.find(perk => perk.id === "banish"));

test("Banish (Chronicler) has 10 ranks and keeps the original costs for ranks 1-4", () => {
  const perk = banish(chronicler(0));
  assert.equal(perk.cost.length, 10, "max level is 10");
  assert.deepEqual(perk.cost.slice(0, 4), ORIGINAL_COSTS, "ranks 1-4 cost the same as before");
  assert.deepEqual(perk.cost, EXPECTED_COSTS);
  for (let i = 2; i < perk.cost.length; i++) {
    assert.equal(perk.cost[i] - perk.cost[i - 1], 2, "rank " + (i + 1) + " follows the +2 step");
  }
});

test("other Chronicler perks are unchanged", () => {
  const { Bi } = chronicler(0);
  const costs = Object.fromEntries(plain(Bi).map(perk => [perk.id, perk.cost]));
  assert.deepEqual(costs, {
    reroll: [3, 4, 5, 6, 7, 8, 9],
    reroll_card: [2, 3, 3, 4, 4, 5, 5, 6, 6, 7],
    banish: EXPECTED_COSTS,
    banish_up: [4, 7],
    focus: [4, 7, 10],
    revive: [20],
  });
});

test("Banish can be bought up to rank 10, paying each rank's listed cost, and stops at 10", () => {
  const total = EXPECTED_COSTS.reduce((a, b) => a + b, 0);
  const game = chronicler(total);
  let spent = 0;
  for (let rank = 1; rank <= 10; rank++) {
    assert.equal(game.PI("banish"), true, "buy rank " + rank);
    spent += EXPECTED_COSTS[rank - 1];
    assert.equal(game.Yu(game.account, "banish"), rank);
    assert.equal(game._I().banish, rank, "run starts with " + rank + " banish uses");
    assert.equal(game.kb(game.account), total - spent, "rank " + rank + " costs " + EXPECTED_COSTS[rank - 1]);
  }
  assert.equal(game.PI("banish"), false, "cannot go past rank 10");
  assert.equal(game.Yu(game.account, "banish"), 10);
});

test("each Banish rank needs exactly its listed points", () => {
  for (let rank = 1; rank <= 10; rank++) {
    const before = EXPECTED_COSTS.slice(0, rank - 1).reduce((a, b) => a + b, 0);
    const account = { perks: { banish: rank - 1 }, perksOff: [] };
    const poor = chronicler(before + EXPECTED_COSTS[rank - 1] - 1, structuredClone(account));
    assert.equal(poor.PI("banish"), false, "rank " + rank + " refused without enough points");
    const rich = chronicler(before + EXPECTED_COSTS[rank - 1], structuredClone(account));
    assert.equal(rich.PI("banish"), true, "rank " + rank + " bought with exactly its cost");
    assert.equal(rich.kb(rich.account), 0);
  }
});

test("existing saves keep their Banish rank, and saved ranks above 10 are clamped to 10", () => {
  for (let rank = 0; rank <= 4; rank++) {
    const game = chronicler(0, { perks: { banish: rank }, perksOff: [] });
    assert.equal(game.Yu(game.account, "banish"), rank);
    const spent = ORIGINAL_COSTS.slice(0, rank).reduce((a, b) => a + b, 0);
    assert.equal(game.jI(game.account), spent, "points already spent on ranks 1-4 are unchanged");
  }
  const over = chronicler(0, { perks: { banish: 15 }, perksOff: [] });
  assert.equal(over.Yu(over.account, "banish"), 10);
  assert.equal(over._I().banish, 10);
});

test("a disabled Banish grants no uses even at rank 10", () => {
  const game = chronicler(0, { perks: { banish: 10 }, perksOff: ["banish"] });
  assert.equal(game._I().banish, 0);
});

test("the Chronicler UI and wiki derive Banish's max level and costs from its cost list", () => {
  assert.ok(main.includes("const p=Yu(g,f.id),b=f.cost.length"));
  assert.ok(main.includes("max:p.cost.length"));
  assert.ok(main.includes("每局最多 ${s.cost.length} 次。"));
  assert.ok(main.includes('s.cost.join(" / ")'));
});
