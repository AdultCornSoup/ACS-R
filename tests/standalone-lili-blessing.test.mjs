import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  LILI_BLESSING_SCORE,
  liliBlessingName,
  liliBlessingDescription,
  liliBlessingCount,
  addLiliBlessings,
  spendLiliBlessing,
  settleMysteryBlessing,
  liliBlessingApplies,
  setLiliBlessingChecked,
  liliBlessingChecked,
  liliBlessingActive,
  refineWithLiliBlessing,
} from "../ro-survivors-frontend-2026-12-02/standalone-lili-blessing.js";

const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const read = rel => readFileSync(new URL(rel, root), "utf8");
const buildDir = new URL("build/", root);
const mainName = readdirSync(buildDir).filter(n => n.startsWith("main-") && n.endsWith(".js"));
assert.equal(mainName.length, 1);
const bundle = readFileSync(new URL(mainName[0], buildDir), "utf8");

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

// The blacksmith's own local refine step, lifted from the shipped bundle.
const stepSrc = balanced("function refineStep(expected)");
const smithConsts = bundle.match(/zs=10,I5=\[[^\]]*\];/)[0];
const helpers = ["function R5(", "function pb(", "function ic(", "function j_(", "function au(", "function D_("]
  .map(balanced).join("\n");

// Builds a blacksmith whose selected piece is refined by calling the real refineStep.
function smith({ itemId = 1199, refine = 4, owner = "hero", blessings = 0, ore = 50 } = {}) {
  const character = { id: "hero", inventory: [], cards: {}, ...(blessings ? { liliBlessings: blessings } : {}) };
  const item = { uid: "u1", itemId, cards: [null, null], refine, ...(owner ? { owner } : {}) };
  character.inventory.push(item);
  let stash = { inventory: character.inventory, cards: {}, materials: { 1: ore, 2: ore, 3: ore, 4: ore } };
  const saves = [];
  const gear = {
    1199: { id: 1199, slot: "weapon" },
    1101: { id: 1101, slot: "weapon" },
    2301: { id: 2301, slot: "armor" },
  };
  const factory = new Function(
    "env",
    "const { xo, cloudPlayBlocked, en, Pt, Lo, nu, Jm, Qr, J5, saveCharacterWithStash, st, ea, H, S, d, refineWithLiliBlessing, Ae, Ut } = env;\n" +
    smithConsts + "\n" + helpers + "\n" +
    "let i = true, Bl = false, batch = null, s = 'u1', a = 'hero', t = env.character, slotKey = 'acct', n = '', o = false;\n" +
    "const saveKey = x => x, Ir = 'acct';\nconst r = uid => t.inventory.find(item => item.uid === uid);\n" +
    "const clearBatch = () => { batch = null; }, stopBatch = () => { batch = null; }, reloadSmith = () => {},\n" +
    "  refreshSmith = () => {}, refreshLocalPiece = () => {}, renderDetail = () => {}, refineOnline = () => {};\n" +
    "const outcome = (success) => { env.outcomes.push(success); };\n" +
    stepSrc + "\nreturn { step: item => refineStep(item), character: () => t, Lo };",
  );
  const outcomes = [];
  const api = factory({
    character, outcomes, Ae: gear, Ut: { phracon: 1, emveretarcon: 2, oridecon: 3, elunium: 4 },
    xo: () => ({ classList: { contains: () => false } }),
    cloudPlayBlocked: false,
    en: () => false,
    Pt: () => stash,
    Lo: (c, it) => !it.owner || it.owner === c.id,
    nu: () => new Map(),
    Jm: { get: () => 0 }, Qr: () => 0,
    J5: (c, uid) => { stash.inventory = stash.inventory.filter(x => x.uid !== uid); c.inventory = stash.inventory; },
    saveCharacterWithStash: (c, s) => { stash = s; saves.push(JSON.parse(JSON.stringify(c))); },
    st: () => character,
    ea: () => "item",
    H: { ui() {} },
    S: (es, en, zh) => zh, d: x => x,
    refineWithLiliBlessing,
  });
  return {
    character, item, outcomes, saves, api,
    refine() { api.step(stash.inventory.find(x => x.uid === "u1")); },
    alive: () => stash.inventory.some(x => x.uid === "u1"),
  };
}

// Always-failing random for the normal refine roll.
function withRandom(value, fn) {
  const original = Math.random;
  Math.random = () => value;
  try { return fn(); } finally { Math.random = original; }
}

test("力力的祝福 has its name and the requested description", () => {
  assert.equal(LILI_BLESSING_SCORE, 5000);
  assert.equal(liliBlessingName(), "力力的祝福");
  assert.equal(liliBlessingName((es, en) => en), "Lili's Blessing");
  assert.match(liliBlessingDescription(), /完成力力神秘挑戰（下樓梯）積分達 5000 分可免費獲得（不限次數）/);
  assert.match(liliBlessingDescription(), /精練 \+4 以上二弟的閻魔刀時可在鐵匠處使用，防止精練失敗/);
});

test("mystery challenge: under 5000 gives nothing, 5000 or more gives one, unlimited across runs, once per run", () => {
  const character = { id: "hero" };
  const runs = new Map();
  let saves = 0;
  const settle = (runId, score) => settleMysteryBlessing({ runId, score, character, settledRuns: runs, save: () => { saves++; } });

  assert.equal(settle("r1", 4999).awarded, false);
  assert.equal(liliBlessingCount(character), 0);

  const first = settle("r2", 5000);
  assert.equal(first.awarded, true);
  assert.equal(liliBlessingCount(character), 1);
  // Redrawing the same result screen (submit score, filters...) never pays twice.
  for (let k = 0; k < 5; k++) assert.equal(settle("r2", 5000).awarded, true);
  assert.equal(liliBlessingCount(character), 1);

  // A run that missed can continue from the safe floor and qualify later, still once.
  assert.equal(settle("r3", 3200).awarded, false);
  assert.equal(settle("r3", 7400).awarded, true);
  assert.equal(settle("r3", 9000).awarded, true);
  assert.equal(liliBlessingCount(character), 2);

  // Unlimited: every new qualifying run adds one more.
  for (let k = 0; k < 20; k++) settle("many-" + k, 5000 + k * 100);
  assert.equal(liliBlessingCount(character), 22);
  assert.equal(saves, 22);
});

test("blessing count is stored on the character and survives a save round trip", () => {
  const character = { id: "hero", name: "二弟", liliBonus: { str: 10 } };
  addLiliBlessings(character, 3);
  assert.equal(spendLiliBlessing(character), true);
  // Characters are saved as JSON without inventory/cards (sd) and reloaded by spreading.
  const { inventory, cards, ...record } = { ...character, inventory: [], cards: {} };
  const loaded = { ...JSON.parse(JSON.stringify(record)) };
  assert.equal(liliBlessingCount(loaded), 2);
  assert.deepEqual(loaded.liliBonus, { str: 10 });
  spendLiliBlessing(loaded);
  spendLiliBlessing(loaded);
  assert.equal(liliBlessingCount(loaded), 0);
  assert.equal("liliBlessings" in loaded, false);
  assert.equal(spendLiliBlessing(loaded), false);
  assert.equal(liliBlessingCount({ liliBlessings: -4 }), 0);
  assert.equal(liliBlessingCount({ liliBlessings: "x" }), 0);
});

test("only 二弟的閻魔刀 (1199) at +4 or more (below +10) can use 力力的祝福", () => {
  for (const refine of [0, 1, 2, 3]) assert.equal(liliBlessingApplies({ itemId: 1199, refine }), false, "+" + refine);
  assert.equal(liliBlessingApplies({ itemId: 1199 }), false);
  for (const refine of [4, 5, 6, 7, 8, 9]) assert.equal(liliBlessingApplies({ itemId: 1199, refine }), true, "+" + refine);
  assert.equal(liliBlessingApplies({ itemId: 1199, refine: 10 }), false);
  for (const itemId of [1101, 2301, 1117]) assert.equal(liliBlessingApplies({ itemId, refine: 6 }), false);
  assert.equal(liliBlessingApplies(null), false);
});

test("blacksmith: the bound 閻魔刀 (owner) is refinable and +0..+3 keep the normal rules", () => {
  const s = smith({ refine: 3, blessings: 5 });
  assert.equal(s.api.Lo(s.character, s.item), true, "owner-bound Enma is listed for its owner");
  setLiliBlessingChecked(true);
  assert.equal(liliBlessingActive(s.item, s.character), false);
  withRandom(0.999, () => s.refine());
  // +3 -> +4 is safe anyway, nothing consumed.
  assert.equal(s.item.refine, 4);
  assert.equal(liliBlessingCount(s.character), 5);
  setLiliBlessingChecked(false);
});

test("blacksmith: 閻魔刀 +4 or more with 力力的祝福 ticked never fails and spends one", () => {
  for (const refine of [4, 5, 7, 9]) {
    const s = smith({ refine, blessings: 2 });
    setLiliBlessingChecked(true);
    withRandom(0.999999, () => s.refine());
    assert.equal(s.alive(), true, "+" + refine + " survives");
    assert.equal(s.item.refine, refine + 1);
    assert.deepEqual(s.outcomes, [true]);
    assert.equal(liliBlessingCount(s.character), 1);
    assert.equal(liliBlessingCount(s.saves.at(-1)), 1, "spent blessing is saved with the character");
  }
  // The last blessing unticks the option.
  const last = smith({ refine: 4, blessings: 1 });
  setLiliBlessingChecked(true);
  withRandom(0.999999, () => last.refine());
  assert.equal(last.item.refine, 5);
  assert.equal(liliBlessingCount(last.character), 0);
  assert.equal(liliBlessingChecked(), false);
});

test("blacksmith: unticked or empty stock keeps the normal failure (piece breaks) and spends nothing", () => {
  const unticked = smith({ refine: 5, blessings: 3 });
  setLiliBlessingChecked(false);
  withRandom(0.999999, () => unticked.refine());
  assert.equal(unticked.alive(), false, "normal failure breaks the piece");
  assert.deepEqual(unticked.outcomes, [false]);
  assert.equal(liliBlessingCount(unticked.character), 3);

  const empty = smith({ refine: 5, blessings: 0 });
  setLiliBlessingChecked(true);
  withRandom(0.999999, () => empty.refine());
  assert.equal(empty.alive(), false);
  assert.equal(liliBlessingCount(empty.character), 0);
  setLiliBlessingChecked(false);

  // Normal success without ticking does not spend a blessing either.
  const ok = smith({ refine: 5, blessings: 3 });
  withRandom(0, () => ok.refine());
  assert.equal(ok.item.refine, 6);
  assert.equal(liliBlessingCount(ok.character), 3);
});

test("blacksmith: other equipment cannot use 力力的祝福", () => {
  for (const itemId of [1101, 2301]) {
    const s = smith({ itemId, refine: 6, owner: null, blessings: 4 });
    setLiliBlessingChecked(true);
    withRandom(0.999999, () => s.refine());
    assert.equal(s.alive(), false, itemId + " follows normal rules");
    assert.equal(liliBlessingCount(s.character), 4);
  }
  setLiliBlessingChecked(false);
});

test("wiring: mystery challenge, 力力 and the blacksmith are connected", () => {
  const challenge = read("standalone-mystery-challenge.js");
  assert.match(challenge, /settleBlessing\(\);/);
  assert.match(challenge, /getCharacter = null, saveCharacter = null/);
  assert.match(read("standalone-lili.js"), /getCharacter,\n\s*saveCharacter,/);
  assert.match(bundle, /const success = refineWithLiliBlessing\(item, t, D_\)\.success;/);
  assert.match(bundle, /renderLiliBlessing\(\);/);
  assert.match(bundle, /prompt \+= liliBlessingConfirmHtml\(item, t, S\);/);
});
