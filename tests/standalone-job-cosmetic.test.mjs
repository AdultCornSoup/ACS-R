import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  JOB_BODY_SPRITES, jobCosmeticLine, jobCosmeticOptions, defaultJobCosmetic, savedJobCosmetic,
  setJobCosmetic, setJobCosmeticPreview, clearJobCosmeticPreview, resolveJobCosmetic,
  withJobCosmeticLook, withJobCosmeticAppearance, jobCosmeticBody,
} from "../ro-survivors-frontend-2026-12-02/standalone-job-cosmetic.js";

const manifest = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/assets/manifest.json", import.meta.url)));
const bodies = manifest.characters.bodies;

const hero = (job, extra = {}) => ({ id: "c1", job, look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, ...extra });
const advanced = (job, advancedJob, extra = {}) => hero(job, { advancedJob, ...extra });

test("JOB_BODY_SPRITES matches the shipped body manifest", () => {
  const shipped = Object.keys(bodies).filter(id => !id.endsWith("_peco") && !id.startsWith("noah_")).sort();
  assert.deepEqual([...JOB_BODY_SPRITES].sort(), shipped);
  assert.equal(bodies.novice, undefined);
});

test("武術宗師 line: champion -> monk -> acolyte (no novice sprite)", () => {
  const champion = advanced("monk", "champion");
  assert.deepEqual(jobCosmeticLine(champion), ["champion", "monk", "acolyte"]);
  assert.deepEqual(jobCosmeticOptions(champion), ["champion", "monk", "acolyte"]);
  assert.equal(defaultJobCosmetic(champion), "champion");
});

test("every advanced job lists its own line back to the first job", () => {
  const cases = {
    lord_knight: ["knight", ["lord_knight", "knight", "swordsman"]],
    paladin: ["crusader", ["paladin", "crusader", "swordsman"]],
    high_wizard: ["wizard", ["high_wizard", "wizard", "mage"]],
    professor: ["sage", ["professor", "sage", "mage"]],
    sniper: ["hunter", ["sniper", "hunter", "archer"]],
    clown: ["bard", ["clown", "bard", "archer"]],
    high_priest: ["priest", ["high_priest", "priest", "acolyte"]],
    assassin_cross: ["assassin", ["assassin_cross", "assassin", "thief"]],
    stalker: ["rogue", ["stalker", "rogue", "thief"]],
    whitesmith: ["blacksmith", ["whitesmith", "blacksmith", "merchant"]],
    creator: ["alchemist", ["creator", "alchemist", "merchant"]],
  };
  for (const [adv, [job, expected]] of Object.entries(cases)) {
    assert.deepEqual(jobCosmeticOptions(advanced(job, adv)), expected, adv);
  }
  const gypsy = advanced("bard", "gypsy", { look: { gender: "f" } });
  assert.deepEqual(jobCosmeticOptions(gypsy), ["gypsy", "bard", "archer"]);
});

test("second jobs list themselves and their first job; first and extended jobs only themselves", () => {
  assert.deepEqual(jobCosmeticOptions(hero("monk")), ["monk", "acolyte"]);
  assert.deepEqual(jobCosmeticOptions(hero("knight")), ["knight", "swordsman"]);
  assert.deepEqual(jobCosmeticOptions(hero("soul_linker")), ["soul_linker", "taekwon"]);
  assert.deepEqual(jobCosmeticOptions(hero("star_gladiator")), ["star_gladiator", "taekwon"]);
  // Legacy saves: first job with promotion.
  assert.deepEqual(jobCosmeticOptions(hero("acolyte", { promotion: "monk" })), ["monk", "acolyte"]);
  for (const job of ["swordsman", "mage", "acolyte", "taekwon", "ninja", "gunslinger"]) {
    assert.deepEqual(jobCosmeticOptions(hero(job)), [job]);
  }
  assert.deepEqual(jobCosmeticOptions(hero("novice")), ["swordsman"]);
});

test("Noah line: supernova -> rabbit walker -> noah", () => {
  assert.deepEqual(jobCosmeticOptions(hero("noah")), ["noah"]);
  assert.deepEqual(jobCosmeticOptions(hero("rabbit_walker")), ["rabbit_walker", "noah"]);
  const supernova = advanced("rabbit_walker", "supernova_noah");
  assert.deepEqual(jobCosmeticLine(supernova), ["supernova_noah", "rabbit_walker", "noah"]);
  // 超新星諾亞 has no separate body sprite, so its default look is 兔行者.
  assert.deepEqual(jobCosmeticOptions(supernova), ["rabbit_walker", "noah"]);
  assert.equal(defaultJobCosmetic(supernova), "rabbit_walker");
});

test("an advancedJob that does not belong to the character's job is ignored", () => {
  assert.deepEqual(jobCosmeticOptions(hero("monk", { advancedJob: "lord_knight" })), ["monk", "acolyte"]);
  assert.deepEqual(jobCosmeticOptions(hero("swordsman", { advancedJob: "champion" })), ["swordsman"]);
});

test("jobs outside the character's line cannot be applied", () => {
  const champion = advanced("monk", "champion");
  for (const bad of ["priest", "knight", "swordsman", "novice", "wizard", "", 5, {}]) {
    assert.equal(setJobCosmetic(champion, bad), false, String(bad));
    assert.equal(champion.cosmeticJob, undefined);
  }
  const monk = hero("monk");
  assert.equal(setJobCosmetic(monk, "champion"), false, "future advancement is not yet reached");
  const acolyte = hero("acolyte");
  assert.equal(setJobCosmetic(acolyte, "monk"), false);
});

test("apply and restore default only change cosmeticJob, never the real job", () => {
  const champion = advanced("monk", "champion");
  const before = JSON.stringify({ ...champion });
  assert.equal(setJobCosmetic(champion, "monk"), true);
  assert.equal(champion.cosmeticJob, "monk");
  assert.equal(setJobCosmetic(champion, "acolyte"), true);
  assert.equal(champion.cosmeticJob, "acolyte");
  assert.equal(champion.job, "monk");
  assert.equal(champion.advancedJob, "champion");
  assert.equal(setJobCosmetic(champion, "champion"), true);
  assert.equal("cosmeticJob" in champion, false);
  setJobCosmetic(champion, "acolyte");
  setJobCosmetic(champion, null);
  assert.equal(JSON.stringify(champion), before);
});

test("old saves without cosmeticJob show the current job; invalid stored values are ignored", () => {
  const champion = advanced("monk", "champion");
  assert.equal(savedJobCosmetic(champion), null);
  assert.equal(resolveJobCosmetic(champion), null);
  const look = { gender: "m", advancedOutfit: true };
  assert.equal(withJobCosmeticLook(champion, look), look);
  assert.deepEqual(withJobCosmeticAppearance(champion, { job: "monk" }), { job: "monk" });
  for (const bad of ["priest", "novice", 3, null, "champion"]) {
    assert.equal(resolveJobCosmetic({ ...champion, cosmeticJob: bad }), null, String(bad));
  }
  // A stale choice left over after a job change is ignored.
  assert.equal(resolveJobCosmetic(hero("swordsman", { cosmeticJob: "acolyte" })), null);
});

test("display resolution never mutates character.job and feeds the renderer look", () => {
  const champion = advanced("monk", "champion", { cosmeticJob: "acolyte" });
  const look = withJobCosmeticLook(champion, { gender: "m", advancedOutfit: true });
  assert.deepEqual(look, { gender: "m", advancedOutfit: true, jobCosmetic: "acolyte" });
  assert.equal(champion.job, "monk");
  assert.deepEqual(withJobCosmeticAppearance(champion, { job: "monk" }), { job: "monk", jobCosmetic: "acolyte" });
  // Preview overrides saved choice without saving.
  setJobCosmeticPreview(champion, "monk");
  assert.equal(resolveJobCosmetic(champion), "monk");
  assert.equal(champion.cosmeticJob, "acolyte");
  setJobCosmeticPreview(champion, "champion");
  assert.equal(resolveJobCosmetic(champion), null);
  clearJobCosmeticPreview();
  assert.equal(resolveJobCosmetic(champion), "acolyte");
  // Preview belongs to one character only.
  setJobCosmeticPreview(champion, "monk");
  assert.equal(resolveJobCosmetic({ ...champion, id: "other" }), "acolyte");
  clearJobCosmeticPreview();
});

test("renderer body selection keeps mounts and rejects cross-line or missing bodies", () => {
  assert.equal(jobCosmeticBody("monk", { jobCosmetic: "acolyte" }, "m", bodies), "acolyte");
  assert.equal(jobCosmeticBody("monk", { jobCosmetic: "champion" }, "f", bodies), "champion");
  assert.equal(jobCosmeticBody("knight_peco", { jobCosmetic: "knight", advancedOutfit: true }, "m", bodies), "knight_peco");
  assert.equal(jobCosmeticBody("monk", { jobCosmetic: "monk", advancedOutfit: true }, "f", bodies), "monk");
  assert.equal(jobCosmeticBody("knight_peco", { jobCosmetic: "knight" }, "m", bodies), null);
  assert.equal(jobCosmeticBody("knight_peco", { jobCosmetic: "swordsman" }, "m", bodies), "swordsman");
  assert.equal(jobCosmeticBody("knight_peco", { jobCosmetic: "lord_knight" }, "f", bodies), "lord_knight_peco");
  assert.equal(jobCosmeticBody("monk", {}, "m", bodies), null);
  assert.equal(jobCosmeticBody("monk", { jobCosmetic: "monk" }, "m", bodies), null);
  assert.equal(jobCosmeticBody("monk", { jobCosmetic: "novice" }, "m", bodies), null);
  assert.equal(jobCosmeticBody("monk", { jobCosmetic: "noah" }, "m", bodies), null);
  assert.equal(jobCosmeticBody("rabbit_walker", { jobCosmetic: "acolyte" }, "m", bodies), null);
  assert.equal(jobCosmeticBody("rabbit_walker", { jobCosmetic: "noah" }, "m", bodies), "noah");
  assert.equal(jobCosmeticBody("bard", { jobCosmetic: "gypsy" }, "m", bodies), null);
  assert.equal(jobCosmeticBody("bard", { jobCosmetic: "gypsy" }, "f", bodies), "gypsy");
});

test("bundle hooks are registered as custom patches", () => {
  const patches = JSON.parse(readFileSync(new URL("../scripts/custom-bundle-patches.json", import.meta.url)));
  const ids = [...patches.main, ...patches.soul_linker].map(p => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ["main-89", "main-90", "main-92", "main-93", "main-94", "soul_linker-22", "soul_linker-23", "soul_linker-24"]) {
    assert.ok(ids.includes(id), id);
  }
});
