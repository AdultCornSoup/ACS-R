import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { ENMA_ID, enmaGearDefinition, enmaText } from "../ro-survivors-frontend-2026-12-02/standalone-enma.js";

const front = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const main = readFileSync(new URL("build/main-B5fPZH1M.js", front), "utf8");
const soul = readFileSync(new URL("build/soul_linker-JI7_ZzFw.js", front), "utf8");

// The one weapon-requirement check of the talents (AE in the main bundle).
const qStart = soul.indexOf("function qQ(");
const qQ = vm.runInNewContext(soul.slice(qStart, soul.indexOf("}", qStart) + 1) + ";qQ");

// enmaAnyWeapon$(character): the equipped weapon is 二弟的閻魔刀 (not a PvP weapon).
const hStart = main.indexOf("function enmaAnyWeapon$(");
assert.ok(hStart > 0, "the bundle has the 閻魔刀 check");
const helperSrc = main.slice(hStart, main.indexOf("function yg(a){", hStart));
const weapons = { u1: { itemId: ENMA_ID }, u2: { itemId: 1601 }, u3: { itemId: 1117 } };
const zo = c => Object.entries(c.equipped).map(([slot, uid]) => ({ slot, inst: weapons[uid], def: { wtype: weapons[uid].itemId === 1601 ? "롯드" : "양손검" } }));
const enmaAnyWeapon = vm.runInNewContext(helperSrc + ";enmaAnyWeapon$", { zo });
const character = uid => ({ equipped: { weapon: uid } });

// Weapon-gated talents, by job: [talent, required weapon types, a non-matching type].
const gated = [
  ["acolyte", "acolyte.?.triple_attack 六合拳", ["클럽", "너클", "책"], "롯드"],
  ["acolyte", "acolyte mace_mastery 權杖使用熟練度", ["클럽", "너클", "책"], "양손검"],
  ["swordsman", "swordsman sword_mastery", ["검"], "양손검"],
  ["swordsman", "swordsman two_hand", ["양손검", "양손창"], "검"],
  ["thief", "thief raid / dagger gearStat", ["단검", "카타르"], "양손검"],
  ["merchant", "merchant axe_mastery", ["양손도끼"], "양손검"],
  ["knight", "knight.1.spear_mastery", ["창", "양손창"], "양손검"],
  ["sage", "sage Advanced Book", ["책"], "양손검"],
  ["hunter", "hunter longbow", ["활"], "양손검"],
  ["bard", "bard Musical Lesson", ["악기", "채찍"], "양손검"],
  ["monk", "monk 鐵拳", ["너클"], "양손검"],
  ["assassin", "assassin Katar Mastery", ["카타르"], "양손검"],
];

test("二弟的閻魔刀 is detected as the equipped weapon, never for PvP weapons", () => {
  assert.equal(enmaAnyWeapon(character("u1")), true);
  assert.equal(enmaAnyWeapon(character("u2")), false);
  assert.equal(enmaAnyWeapon({ ...character("u1"), pvpWeapon: { wtype: "양손검" } }), false);
  assert.equal(enmaAnyWeapon({ equipped: {} }), false);
});

for (const [job, name, required, other] of gated) {
  test(`${job}: ${name} is active with 二弟的閻魔刀 and not with a non-matching weapon`, () => {
    const talent = { weapons: required };
    const enma = enmaAnyWeapon(character("u1"));
    assert.equal(qQ(talent, "양손검", false, enma), true, "閻魔刀 satisfies the weapon requirement");
    assert.equal(qQ(talent, other, false, enmaAnyWeapon(character("u2"))), false, "a non-matching normal weapon does not");
    if (!required.includes("양손검"))
      assert.equal(qQ(talent, "양손검", false, false), false, "a plain two-handed sword does not");
    assert.equal(qQ({}, other, false, false), true, "talents without a weapon requirement are unchanged");
  });
}

test("the shield requirement still applies with 二弟的閻魔刀", () => {
  assert.equal(qQ({ needsShield: true }, "양손검", false, true), false);
  assert.equal(qQ({ needsShield: true }, "양손검", true, true), true);
});

test("every talent weapon check in the bundle passes the 閻魔刀 flag", () => {
  for (const needle of [
    "!!AE(k,c,u,enmaAnyWeapon$(a))",
    "(p=k.gearStat)!=null&&(enmaAnyWeapon$(a)||p.weapons.includes(c??\"\"))",
    "!AE(M,T1(a),NA(a),enmaAnyWeapon$(a))",
    "r=enmaAnyWeapon$(a)||e.weapons.includes(i??\"\")",
    "we[s].weapons&&this.loadout.weapon?.itemId!==1199&&!we[s].weapons.includes(",
    "!skill.weapons||loadout.weapon?.itemId===1199||skill.weapons.includes(",
    "!Y.weapons||N.weapon?.itemId===1199||Y.weapons.includes(",
  ]) assert.equal(main.split(needle).length, 2, needle);
  // every weapon-gated talent goes through AE or gearStat (no other weapons check)
  assert.equal((main.match(/weapons\.includes/g) ?? []).length, 5);
});

test("the item text says it satisfies every class's weapon requirement", () => {
  assert.match(enmaText()[2], /所有武器類型/);
  assert.match(enmaText()[2], /被動天賦/);
  assert.equal(enmaGearDefinition().bonuses.length, 3);
});
