import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  NOAH_JOB_ID,
  RABBIT_WALKER_JOB_ID,
  SUPERNOVA_NOAH_ID,
  NOAH_UNLOCK_COST,
  NOAH_JOB_CAP,
  NOAH_STAT_BONUS,
  NOAH_RANGED_WTYPES,
  isNoahJob,
  isNoahCharacter,
  noahStatBonus,
  noahJobCap,
  noahTier,
  noahBodyForWeapon,
  isNoahRangedWeapon,
  isNoahUnlocked,
  unlockNoahWithKafra,
  noahBanishLabel,
  noahSkillPool,
  canNoahBanishCard,
  performNoahBanish,
  registerNoahTalentTrees,
} from "../ro-survivors-frontend-2026-12-02/standalone-noah.js";
import { glastAdvancement, hasGlastAdvancement } from "../ro-survivors-frontend-2026-12-02/standalone-glast-heim-story.js";
import { advancedSkillsFor, advancedTalentIdsFor } from "../ro-survivors-frontend-2026-12-02/standalone-advanced-skills.js";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const FRONT = path.join(ROOT, "ro-survivors-frontend-2026-12-02");
const ASSETS = path.join(FRONT, "assets");

test("Noah 30,000 Kafra coin unlock: blocks insufficient coins, deducts 30,000 once, persists permanently", () => {
  const stash = { kafra: 29999, unlocks: [] };
  const getStash = () => stash;
  const saveStash = s => Object.assign(stash, s);
  const spendKafra = delta => { stash.kafra = Math.max(0, Math.round(stash.kafra + delta)); };

  assert.equal(isNoahUnlocked(stash), false);
  const fail = unlockNoahWithKafra({ getStash, saveStash, spendKafra });
  assert.equal(fail.ok, false);
  assert.equal(fail.reason, "insufficient_kafra");
  assert.equal(fail.need, NOAH_UNLOCK_COST);
  assert.equal(stash.kafra, 29999);
  assert.equal(isNoahUnlocked(stash), false);

  stash.kafra = 45000;
  const ok = unlockNoahWithKafra({ getStash, saveStash, spendKafra });
  assert.equal(ok.ok, true);
  assert.equal(ok.already, false);
  assert.equal(ok.spent, 30000);
  assert.equal(stash.kafra, 15000);
  assert.equal(isNoahUnlocked(stash), true);

  // Subsequent creation/unlock check is permanently free
  const again = unlockNoahWithKafra({ getStash, saveStash, spendKafra });
  assert.equal(again.ok, true);
  assert.equal(again.already, true);
  assert.equal(again.spent, 0);
  assert.equal(stash.kafra, 15000);
});

test("Noah job line: Job Lv 70 cap for 諾亞 & 兔行者, 100 for 超新星諾亞, +10 all base stats", () => {
  assert.equal(isNoahJob(NOAH_JOB_ID), true);
  assert.equal(isNoahJob(RABBIT_WALKER_JOB_ID), true);
  assert.equal(isNoahJob(SUPERNOVA_NOAH_ID), true);
  assert.equal(isNoahJob("swordsman"), false);

  assert.equal(noahJobCap(NOAH_JOB_ID, false), 70);
  assert.equal(noahJobCap(RABBIT_WALKER_JOB_ID, false), 70);
  assert.equal(noahJobCap(RABBIT_WALKER_JOB_ID, true), 100);
  assert.equal(noahJobCap("swordsman", false), null);
  assert.equal(NOAH_JOB_CAP, 70);

  assert.equal(noahStatBonus({ job: NOAH_JOB_ID }), 10);
  assert.equal(noahStatBonus({ job: RABBIT_WALKER_JOB_ID }), 10);
  assert.equal(noahStatBonus({ job: "swordsman" }), 0);
  assert.equal(NOAH_STAT_BONUS, 10);

  // Tier detection & Glast advancement mapping
  assert.equal(noahTier({ job: NOAH_JOB_ID }), 1);
  assert.equal(noahTier({ job: RABBIT_WALKER_JOB_ID }), 2);
  assert.equal(noahTier({ job: RABBIT_WALKER_JOB_ID, advancedJob: SUPERNOVA_NOAH_ID }), 3);

  const adv = glastAdvancement({ job: RABBIT_WALKER_JOB_ID, look: { gender: "m" } });
  assert.equal(adv?.id, SUPERNOVA_NOAH_ID);
  assert.equal(adv?.zh, "超新星諾亞");
  assert.equal(hasGlastAdvancement({ job: RABBIT_WALKER_JOB_ID, advancedJob: SUPERNOVA_NOAH_ID, look: { gender: "m" } }), true);
});

test("Noah weapon-based bunny forms: unarmed -> bare, melee -> briefcase, ranged -> basketball", () => {
  assert.equal(noahBodyForWeapon(undefined), "noah");
  assert.equal(noahBodyForWeapon(""), "noah");

  for (const melee of ["검", "양손검", "단검", "창", "양손창", "도끼", "양손도끼", "클럽", "카타르", "너클", "책", "채찍"]) {
    assert.equal(noahBodyForWeapon(melee), "noah_bag", `melee ${melee} -> briefcase`);
    assert.equal(isNoahRangedWeapon(melee), false);
  }

  for (const ranged of NOAH_RANGED_WTYPES) {
    assert.equal(noahBodyForWeapon(ranged), "noah_ball", `ranged ${ranged} -> basketball`);
    assert.equal(isNoahRangedWeapon(ranged), true);
  }
});

test("Supernova Noah unlocks ALL advanced skills from all existing advanced jobs", () => {
  const superNoah = { job: RABBIT_WALKER_JOB_ID, advancedJob: SUPERNOVA_NOAH_ID, look: { gender: "m" } };
  const skills = advancedSkillsFor(superNoah);
  const talentIds = advancedTalentIdsFor(superNoah);
  assert.ok(skills.length >= 60, `expected >= 60 advanced skills, got ${skills.length}`);
  assert.equal(talentIds.length, skills.length);
  assert.ok(talentIds.every(id => id.startsWith("noah_adv_") && id.endsWith(".mastery")));
  // Verify skills from multiple distinct advanced jobs are present
  const ids = new Set(skills.map(s => s.id));
  assert.ok(ids.has("advanced_spiral"));     // Lord Knight
  assert.ok(ids.has("advanced_gravity"));    // High Wizard
  assert.ok(ids.has("advanced_martyr"));     // Paladin
});

test("Noah omni talent tree registration covers 1st-job, 2nd-job, and weapon-gated passives", () => {
  const trees = {};
  const registerTree = (job, branches) => { trees[job] = branches; };
  const fakeSkills = {
    bash: { name: "Bash", icon: "sm_bash", type: "melee", create: () => {} },
    firebolt: { name: "Fire Bolt", icon: "mg_firebolt", type: "single", create: () => {} },
    double_strafe: { name: "Double Strafe", icon: "ac_double", type: "ranged", create: () => {} },
    bowling_bash: { name: "Bowling Bash", icon: "kn_bowlingbash", type: "melee", create: () => {} },
    storm_gust: { name: "Storm Gust", icon: "wz_stormgust", type: "aoe", create: () => {} },
    sonic_blow: { name: "Sonic Blow", icon: "as_sonicblow", type: "melee", create: () => {} },
  };
  registerNoahTalentTrees({
    registerTree,
    firstSkillsByJob: { swordsman: ["bash"], mage: ["firebolt"], archer: ["double_strafe"] },
    secondSkillsByJob: { knight: ["bowling_bash"], wizard: ["storm_gust"], assassin: ["sonic_blow"] },
    skillsRegistry: fakeSkills,
    helpers: { P: (row, col, key, spec) => ({ row, col, key, spec }) },
  });

  assert.equal(trees[NOAH_JOB_ID].length, 4);
  assert.equal(trees[RABBIT_WALKER_JOB_ID].length, 3);
  const firstLearns = trees[NOAH_JOB_ID].flatMap(b => b.talents).map(t => t.spec.learn).filter(Boolean);
  assert.deepEqual(new Set(firstLearns), new Set(["bash", "firebolt", "double_strafe"]));
  const secondLearns = trees[RABBIT_WALKER_JOB_ID].flatMap(b => b.talents).map(t => t.spec.learn).filter(Boolean);
  assert.deepEqual(new Set(secondLearns), new Set(["bowling_bash", "storm_gust", "sonic_blow"]));
  // Check weapon-gated omni passive (Six-Combo / Triple Attack) is present
  const omniKeys = trees[NOAH_JOB_ID][3].talents.map(t => t.key);
  assert.ok(omniKeys.includes("omni_triple_attack"));
});

test("Noah learned-only in-run card pool: excludes unlearned, includes learned, safe fallback at Lv 1", () => {
  const reg = {
    bash: { maxLevel: 8, create: () => {} },
    firebolt: { maxLevel: 8, create: () => {} },
    double_strafe: { maxLevel: 8, create: () => {} },
    storm_gust: { maxLevel: 8, create: () => {} },
  };
  // Lv 1 with no learned skills -> safe fallback
  const fallback = noahSkillPool([], reg);
  assert.deepEqual(fallback.map(x => x.id), ["bash", "firebolt", "double_strafe"]);

  // Learned only storm_gust -> ONLY storm_gust appears (unlearned excluded!)
  const learnedOnly = noahSkillPool(["storm_gust"], reg);
  assert.deepEqual(learnedOnly.map(x => x.id), ["storm_gust"]);
});

test("Noah-only unlimited banish 「諾亞不喜歡這個」: unlimited uses, soft-lock safe", () => {
  assert.equal(noahBanishLabel(), "諾亞不喜歡這個");

  const pool = [
    { id: "bash", isNew: true },
    { id: "firebolt", isNew: true },
    { id: "double_strafe", isNew: true },
    { id: "heal", isNew: true },
    { id: "envenom", isNew: true },
  ];
  const game = {
    banished: new Set(),
    focused: new Set(["bash"]),
    freshChoices: () => pool.filter(c => !game.banished.has(c.id)),
    upgradeChoices: () => [],
    takeChoice: list => list[0],
  };

  // Banish 4 cards in a row (unlimited uses!)
  const hand = [pool[0], pool[1], pool[2]];
  for (let i = 0; i < 4; i++) {
    const target = hand[0];
    const r = performNoahBanish(game, target, hand);
    assert.equal(r.ok, true);
    assert.ok(game.banished.has(target.id));
    if (r.replacement) hand[0] = r.replacement;
    else hand.splice(0, 1);
  }
  assert.equal(game.banished.size, 4);
  // Last remaining card with no replacements cannot be banished (soft-lock guard!)
  assert.equal(hand.length, 1);
  assert.equal(canNoahBanishCard(hand[0], hand, false), false);
  const blocked = performNoahBanish(game, hand[0], hand);
  assert.equal(blocked.ok, false);
  // Potion card cannot be banished
  assert.equal(canNoahBanishCard({ id: "potion" }, [{ id: "potion" }], true), false);
});

test("Noah sprite sheets, head icons, manifest entries, and startup pack budget <= 606,000 bytes", () => {
  const manifest = JSON.parse(readFileSync(path.join(ASSETS, "manifest.json"), "utf8"));
  for (const key of ["noah", "noah_bag", "noah_ball", "rabbit_walker"]) {
    const entry = manifest.characters.bodies[key];
    assert.ok(entry?.m?.json, `manifest missing body ${key}.m`);
    assert.ok(entry?.f?.json, `manifest missing body ${key}.f`);
    const jsonPath = path.join(ASSETS, entry.m.json);
    assert.ok(existsSync(jsonPath), `missing ${jsonPath}`);
    const meta = JSON.parse(readFileSync(jsonPath, "utf8"));
    assert.ok(existsSync(path.join(ASSETS, "parts", meta.image)), `missing ${meta.image}`);
    assert.ok(existsSync(path.join(ASSETS, "parts", meta.palette)), `missing ${meta.palette}`);
    assert.ok(meta.frames.length >= 40, `${key} should have >= 40 frames`);
    for (const act of ["idle", "walk", "attack", "sit", "dead"]) {
      assert.equal(meta.actions[act].dirs.length, 8, `${key}.${act} should have 8 dirs`);
    }
  }
  for (const iconKey of ["job_noah", "job_rabbit_walker"]) {
    assert.ok(manifest.icons[iconKey], `manifest missing icon ${iconKey}`);
    assert.ok(existsSync(path.join(ASSETS, manifest.icons[iconKey])));
  }

  // Startup pack budget check
  const startupPacks = JSON.parse(readFileSync(path.join(ASSETS, "startup-packs.json"), "utf8"));
  const totalStartupBytes = startupPacks.startup.packs.reduce(
    (sum, p) => sum + statSync(path.join(ASSETS, p.file)).size,
    0,
  );
  assert.ok(totalStartupBytes <= 606000, `startup pack ${totalStartupBytes} exceeds 606000`);
});

test("Main bundle hooks: Noah weapon equipability, weapon-type immunity, and Job 70 requirements", () => {
  const main = readFileSync(path.join(FRONT, "build/main-B5fPZH1M.js"), "utf8");
  assert.ok(main.includes('isNoahCharacter(character) && item.slot === "weapon") return true'), "Noah equips all weapons");
  assert.ok(main.includes('if(a.job==="noah"||a.job==="rabbit_walker"||a.job==="supernova_noah")return true'), "Noah ignores weapon-type restrictions for passives");
  assert.ok(main.includes('if (job === "noah" || job === "rabbit_walker") return awakenJobCap$(character, 70);'), "Wi uses Noah Job 70 cap");
  assert.ok(main.includes('character.job === "rabbit_walker" ? 70 : GLAST_STORY_JOB_MIN'), "Rabbit Walker requires Job 70 for Glast Heim advancement");
  assert.ok(main.includes('noahBanishLabel()'), "Level-up picker uses Noah banish button");
});
