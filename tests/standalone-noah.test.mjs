import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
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
  noahAuraSettings,
  setNoahAuraSetting,
  hasVisibleNoahAura,
  createNoahPixiAura,
  drawNoahCanvasAura,
  NOAH_AURA_SHEET,
  NOAH_AURA_FRAMES,
  syncNoahTownAura,
  mountNoahAuraToggles,
  noahTick,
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

test("Noah sprite sheets, head icons, manifest entries, and startup pack budget <= 860,000 bytes", () => {
  const manifest = JSON.parse(readFileSync(path.join(ASSETS, "manifest.json"), "utf8"));
  for (const key of ["noah", "noah_bag", "noah_ball", "noah_enma", "rabbit_walker"]) {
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
  assert.ok(totalStartupBytes <= 860000, `startup pack ${totalStartupBytes} exceeds 860000`);
});

test("Main bundle hooks: Noah weapon equipability, weapon-type immunity, and Job 70 requirements", () => {
  const main = readFileSync(path.join(FRONT, "build/main-B5fPZH1M.js"), "utf8");
  assert.ok(main.includes('isNoahCharacter(character) && item.slot === "weapon") return true'), "Noah equips all weapons");
  assert.ok(main.includes('if(a.job==="noah"||a.job==="rabbit_walker"||a.job==="supernova_noah")return true'), "Noah ignores weapon-type restrictions for passives");
  assert.ok(main.includes('if (job === "noah" || job === "rabbit_walker") return awakenJobCap$(character, 70);'), "Wi uses Noah Job 70 cap");
  assert.ok(main.includes('character.job === "rabbit_walker" ? 70 : GLAST_STORY_JOB_MIN'), "Rabbit Walker requires Job 70 for Glast Heim advancement");
  assert.ok(main.includes('noahBanishLabel()'), "Level-up picker uses Noah banish button");
});

test("Noah aura settings: defaults on for old saves, independent toggles for 2nd job & Advanced job", () => {
  // Non-Noah & 1st job Noah have no aura
  assert.deepEqual(noahAuraSettings({ job: "swordsman" }), { rabbitWalker: false, supernova: false });
  assert.deepEqual(noahAuraSettings({ job: NOAH_JOB_ID }), { rabbitWalker: false, supernova: false });
  assert.equal(hasVisibleNoahAura({ job: NOAH_JOB_ID }), false);

  // Old save without noahAura field defaults ON
  const rw = { job: RABBIT_WALKER_JOB_ID };
  assert.deepEqual(noahAuraSettings(rw), { rabbitWalker: true, supernova: false });
  assert.equal(hasVisibleNoahAura(rw), true);

  setNoahAuraSetting(rw, "rabbitWalker", false);
  assert.equal(rw.noahAura.rabbitWalker, false);
  assert.deepEqual(noahAuraSettings(rw), { rabbitWalker: false, supernova: false });
  assert.equal(hasVisibleNoahAura(rw), false);

  // Supernova Noah has both auras ON by default and toggles independently
  const sn = { job: RABBIT_WALKER_JOB_ID, advancedJob: SUPERNOVA_NOAH_ID };
  assert.deepEqual(noahAuraSettings(sn), { rabbitWalker: true, supernova: true });
  assert.equal(hasVisibleNoahAura(sn), true);

  setNoahAuraSetting(sn, "rabbitWalker", false);
  assert.deepEqual(noahAuraSettings(sn), { rabbitWalker: false, supernova: true });
  assert.equal(hasVisibleNoahAura(sn), true);

  setNoahAuraSetting(sn, "supernova", false);
  assert.deepEqual(noahAuraSettings(sn), { rabbitWalker: false, supernova: false });
  assert.equal(hasVisibleNoahAura(sn), false);

  setNoahAuraSetting(sn, "rabbitWalker", true);
  assert.deepEqual(noahAuraSettings(sn), { rabbitWalker: true, supernova: false });
  assert.equal(hasVisibleNoahAura(sn), true);
});

test("Noah Pixi/Town aura respects toggles, attaches at index 0, and cleans up on disable", () => {
  class FakeContainer {
    constructor() { this.children = []; this.parent = null; }
    addChild(c) { c.parent = this; this.children.push(c); return c; }
    addChildAt(c, idx) { c.parent = this; this.children.splice(idx, 0, c); return c; }
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; }
    destroy() { this.destroyed = true; }
  }
  class FakeGraphics extends FakeContainer {
    clear() { return this; }
    ellipse() { return this; }
    circle() { return this; }
    poly() { return this; }
    fill() { return this; }
    stroke() { return this; }
    position = { set() {} };
  }
  const fakePixi = { Container: FakeContainer, Graphics: FakeGraphics };

  // Disabled character -> returns null
  const offRw = { job: RABBIT_WALKER_JOB_ID, noahAura: { rabbitWalker: false } };
  assert.equal(createNoahPixiAura(fakePixi, offRw), null);

  // Enabled 2nd job -> attaches at child index 0 and animates via noahTick
  const rw = { job: RABBIT_WALKER_JOB_ID };
  const playerView = new FakeContainer();
  playerView.addChild(new FakeContainer()); // body sprite
  const lobby = { player: { view: playerView }, world3d: null };

  const attached = syncNoahTownAura(lobby, fakePixi, rw);
  assert.ok(attached);
  assert.equal(lobby._noahTownAura, attached);
  assert.equal(playerView.children[0], attached.view);
  assert.deepEqual(attached.flags, { rabbitWalker: true, supernova: false });

  // noahTick updates battle aura with world3d
  let tickedWith = null;
  noahTick({ _noahAura: { update(dt, w3d) { tickedWith = { dt, w3d }; } }, world3d: "W3D" }, 0.05);
  assert.deepEqual(tickedWith, { dt: 0.05, w3d: "W3D" });

  // Turning off removes & destroys town aura
  setNoahAuraSetting(rw, "rabbitWalker", false);
  const removed = syncNoahTownAura(lobby, fakePixi, rw);
  assert.equal(removed, null);
  assert.equal(lobby._noahTownAura, null);
  assert.equal(playerView.children.length, 1);
});

test("Noah aura sheet holds every strip and sprite the game cuts out of it", () => {
  const size = name => {
    const png = readFileSync(path.join(ASSETS, name));
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
  };
  const [width, height] = size("noah_aura.png");
  for (const [name, [x, y, w, h]] of Object.entries(NOAH_AURA_SHEET)) {
    const strip = /^(flat|ribbon|ring|veil)/.test(name);
    assert.ok(x + w * (strip ? 8 : 1) <= width, `${name} is wider than the sheet`);
    assert.ok(y + h * (strip ? NOAH_AURA_FRAMES / 8 : 1) <= height, `${name} is taller than the sheet`);
  }
  const floor = size("noah_aura_floor.png");
  assert.equal(floor[0], floor[1], "the ground circle turns, so it must be square");
});

test("Noah aura lies on the ground, follows him, and is taken away again", () => {
  const saved = { Image: globalThis.Image, document: globalThis.document };
  const calls = [];
  const ctx = new Proxy({}, { get: (o, k) => o[k] ?? ((...a) => { calls.push([k, ...a]); }), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.Image = class { naturalWidth = 112; naturalHeight = 112; set src(_) { this.onload(); } };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    class Container {
      children = [];
      addChild(c) { c.parent?.removeChild(c); c.parent = this; this.children.push(c); }
      removeChild(c) { this.children = this.children.filter(x => x !== c); c.parent = null; }
      destroy() {}
    }
    class Sprite extends Container { anchor = { set() {} }; }
    const Texture = { from: () => ({ source: { update() {} }, destroy() {} }) };
    const world = laid => ({ addGroundSprite(texture, additive) {
      assert.equal(additive, false, "additive light washes out on the pale plaza");
      const sprite = { mat: { map: {} }, dispose() { this.gone = true; } };
      laid.push(sprite);
      return sprite;
    } });
    const laid = [], next = [];
    const aura = createNoahPixiAura({ Container, Sprite, Texture }, { job: RABBIT_WALKER_JOB_ID });
    const view = Object.assign(new Container(), { x: 40, y: 70, visible: true, alpha: 1 });
    const body = new Container();
    view.addChild(aura.view);
    view.addChild(body);
    const first = world(laid);
    aura.update(0.1, first);
    aura.update(0.1, first);
    assert.equal(laid.length, 1);
    assert.deepEqual([laid[0].x, laid[0].y, laid[0].size, laid[0].visible], [40, 70, 112, true]);
    // One layer under the body and one over it, also after something else joins the view.
    assert.deepEqual(view.children.map(c => c.label ?? "body"), ["noah-aura", "body", "noah-aura-front"]);
    view.addChild(new Container());
    aura.update(0.1, first);
    assert.equal(view.children.at(-1).label, "noah-aura-front");
    view.visible = false;
    aura.update(0.1, first);
    assert.equal(laid[0].visible, false);
    aura.update(0.1, world(next));          // a new map brings a new world
    assert.equal(laid[0].gone, true);
    assert.equal(next.length, 1);
    aura.destroy();
    assert.equal(next[0].gone, true);
    assert.equal(view.children.some(c => /aura/.test(c.label)), false);
    // Panels have no ground, so the circle is part of the picture, in whole or half steps.
    calls.length = 0;
    drawNoahCanvasAura(ctx, 10.4, 20.6, { job: RABBIT_WALKER_JOB_ID }, 0, .76);
    assert.deepEqual(calls.find(c => c[0] === "translate"), ["translate", 10, 21]);
    assert.deepEqual(calls.find(c => c[0] === "scale"), ["scale", 1.5, 1.5]);
    assert.ok(calls.some(c => c[0] === "drawImage" && c[4] === NOAH_AURA_SHEET.flat[2]));
    // The halo is on his back: behind him while he faces us, in front once he turns away.
    const sn = { job: RABBIT_WALKER_JOB_ID, advancedJob: SUPERNOVA_NOAH_ID };
    const drew = (name, side, dir) => {
      calls.length = 0;
      drawNoahCanvasAura(ctx, 0, 0, sn, 0, 1, { side, dir });
      const [, y, w, h] = NOAH_AURA_SHEET[name];
      return calls.some(c => c[0] === "drawImage" && c[3] === y && c[4] === w && c[5] === h);
    };
    for (const [dir, ring, side] of [[0, "ring0", "back"], [1, "ring45", "back"], [2, "ring90", "back"], [3, "ring45", "front"],
      [4, "ring0", "front"], [5, "ring45", "front"], [6, "ring90", "back"], [7, "ring45", "back"]]) {
      assert.equal(drew(ring, side, dir), true, `facing ${dir}: ${ring} belongs in the ${side}`);
      assert.equal(drew(ring, side === "back" ? "front" : "back", dir), false);
    }
    // The ribbons wrap round him whichever way he faces.
    assert.equal(drew("ribbon_far", "back", 4) && drew("ribbon_near", "front", 4), true);
  } finally {
    Object.assign(globalThis, saved);
  }
});

test("mountNoahAuraToggles mounts 1 button for 2nd job, 2 for Advanced, saves & triggers onChange", () => {
  function makeEl(tag, doc) {
    const el = {
      tagName: tag.toUpperCase(),
      className: "",
      dataset: {},
      style: { cssText: "" },
      children: [],
      parentElement: null,
      ownerDocument: doc,
      listeners: {},
      attrs: {},
      innerHTML: "",
      title: "",
      setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener(ev, fn) { (this.listeners[ev] ??= []).push(fn); },
      click() { for (const fn of this.listeners.click ?? []) fn(); },
      append(...nodes) { for (const n of nodes) { n.parentElement = this; this.children.push(n); } },
      remove() {
        if (!this.parentElement) return;
        const i = this.parentElement.children.indexOf(this);
        if (i >= 0) this.parentElement.children.splice(i, 1);
        this.parentElement = null;
      },
      querySelectorAll(sel) {
        const cls = sel.startsWith(".") ? sel.slice(1) : null;
        return this.children.filter(c => cls && c.className.split(" ").includes(cls));
      },
      querySelector() { return null; },
    };
    return el;
  }
  const fakeDoc = { createElement(tag) { return makeEl(tag, fakeDoc); } };

  // 1st job Noah -> no toggles
  const eq1 = makeEl("div", fakeDoc);
  assert.equal(mountNoahAuraToggles({ read: () => ({ job: NOAH_JOB_ID }), equipRoot: eq1 }), null);
  assert.equal(eq1.children.length, 0);

  // 2nd job Rabbit Walker -> 1 toggle, saves & invokes onChange
  const rw = { job: RABBIT_WALKER_JOB_ID };
  const eq2 = makeEl("div", fakeDoc);
  const cos2 = makeEl("div", fakeDoc);
  let saves = 0, changes = 0;
  const m2 = mountNoahAuraToggles({
    read: () => rw,
    equipRoot: eq2,
    cosRoot: cos2,
    save: () => { saves++; },
    onChange: () => { changes++; },
  });
  assert.deepEqual(m2.keys, ["rabbitWalker"]);
  assert.equal(m2.bars[0].children.length, 1);
  assert.equal(m2.bars[0].children[0].dataset.state, "on");

  m2.bars[0].children[0].click();
  assert.equal(saves, 1);
  assert.equal(changes, 1);
  assert.equal(rw.noahAura.rabbitWalker, false);
  assert.equal(eq2.children[0].children[0].dataset.state, "off");
  assert.equal(cos2.children[0].children[0].dataset.state, "off");

  // Advanced Supernova Noah -> 2 independent toggles
  const sn = { job: RABBIT_WALKER_JOB_ID, advancedJob: SUPERNOVA_NOAH_ID };
  const eq3 = makeEl("div", fakeDoc);
  const m3 = mountNoahAuraToggles({ read: () => sn, equipRoot: eq3, save: () => { saves++; }, onChange: () => { changes++; } });
  assert.deepEqual(m3.keys, ["rabbitWalker", "supernova"]);
  assert.equal(m3.bars[0].children.length, 2);
  m3.bars[0].children[1].click(); // toggle supernova off
  assert.equal(sn.noahAura.supernova, false);
  assert.deepEqual(noahAuraSettings(sn), { rabbitWalker: true, supernova: false });
});

test("Main bundle hooks: Noah aura rendering in town/previews and character panel toggles", () => {
  const main = readFileSync(path.join(FRONT, "build/main-B5fPZH1M.js"), "utf8");
  assert.ok(main.includes("syncNoahTownAura(ce,{Container:be,Graphics:no,Sprite:ja,Texture:Mn},st(pc))"), "Prontera town syncs Noah aura with st(pc)");
  assert.ok(main.includes("this._noahTownAura?.update(e,this.world3d)"), "Town tick updates Noah aura with world3d");
  assert.ok(main.includes("drawNoahCanvasAura(de,pe.width/2,pe.height*.76,t"), "Character panel preview draws Noah aura");
  assert.ok(main.includes("mountNoahAuraToggles("), "Character panel mounts Noah aura toggles");
  assert.ok(main.includes("noahSlotDraw(Ui,C)"), "Character select draws Noah aura");
});

test("諾亞持閻魔刀：動作、格數與空手相同，只是手上多了刀", () => {
  const read = name => JSON.parse(readFileSync(path.join(ASSETS, "parts", `${name}.json`), "utf8"));
  const bare = read("body_noah_m"), sword = read("body_noah_enma_m");
  assert.deepEqual(sword.actions, bare.actions);
  assert.equal(sword.frames.length, bare.frames.length);
  // every frame reaches beyond the bare body: the sword is really there
  const short = sword.frames.flatMap((f, i) => f[2] > bare.frames[i][2] || f[3] > bare.frames[i][3] ? [] : [i]);
  assert.deepEqual(short, []);
});

test("諾亞持閻魔刀：各方向的刀柄都收在身後，不橫過肚子", () => {
  const load = name => {
    const meta = JSON.parse(readFileSync(path.join(ASSETS, "parts", `${name}.json`), "utf8"));
    const [sheet, pal] = [meta.image, meta.palette].map(f => PNG.sync.read(readFileSync(path.join(ASSETS, "parts", f))));
    return (frame, x, y) => {
      const [fx, fy, w, h, ox, oy] = meta.frames[frame];
      const [px, py] = [x + ox, y + oy];
      if (px < 0 || py < 0 || px >= w || py >= h) return null;
      const at = ((fy + py) * sheet.width + fx + px) * 4;
      return sheet.data[at + 3] ? [...pal.data.subarray(sheet.data[at] * 4, sheet.data[at] * 4 + 3)] : null;
    };
  };
  const bare = load("body_noah_m"), sword = load("body_noah_enma_m");
  const { actions } = JSON.parse(readFileSync(path.join(ASSETS, "parts/body_noah_m.json"), "utf8"));
  for (const act of ["idle", "walk", "sit"]) for (let dir = 0; dir < 8; dir++) for (const [frame] of actions[act].dirs[dir]) {
    let painted = 0;
    for (let y = -8; y <= 4; y++) for (let x = -9; x <= 9; x++) {   // his belly and back, below the paws
      const was = bare(frame, x, y);
      const now = sword(frame, x, y);
      if (was && (!now || was.some((c, i) => Math.abs(c - now[i]) > 12))) painted++;
    }
    assert.equal(painted, 0, `${act} dir ${dir} frame ${frame}: the handle is drawn over the body`);
  }
});

test("諾亞持閻魔刀：正面走路的手臂、手和刀就是使用者畫的那 8 格", () => {
  const art = PNG.sync.read(readFileSync(path.join(ASSETS, "../../assets-src/noah-enma/front_walk.png")));
  const meta = JSON.parse(readFileSync(path.join(ASSETS, "parts/body_noah_enma_m.json"), "utf8"));
  const [sheet, pal] = [meta.image, meta.palette].map(f => PNG.sync.read(readFileSync(path.join(ASSETS, "parts", f))));
  assert.deepEqual(meta.actions.walk.dirs[0].map(s => s[0]), [8, 9, 10, 11, 12, 13, 14, 15]);
  for (let i = 0; i < 8; i++) {
    const [fx, fy, w, h, ox, oy] = meta.frames[8 + i];
    for (let y = -22; y <= 6; y++) for (let x = -58; x <= -15; x++) {   // drawn 2 pixels lower, for the earlier body
      const a = ((Math.floor(i / 4) * 88 + y + 82) * art.width + (i % 4) * 88 + x + 58) * 4;
      const [px, py] = [x + ox, y - 2 + oy];
      const b = px >= 0 && py >= 0 && px < w && py < h ? ((fy + py) * sheet.width + fx + px) * 4 : -1;
      const drawn = b >= 0 && sheet.data[b + 3] > 0;
      assert.equal(drawn, art.data[a + 3] > 0, `frame ${i + 1} at ${x},${y}`);
      if (drawn) for (let c = 0; c < 3; c++)
        assert.ok(Math.abs(pal.data[sheet.data[b] * 4 + c] - art.data[a + c]) <= 40, `frame ${i + 1} colour at ${x},${y}`);
    }
  }
});

test("諾亞的身體圖不用水平翻轉標記：人物零件的載入程式不認得，會畫反", () => {
  for (const name of ["body_noah_m", "body_noah_bag_m", "body_noah_ball_m", "body_noah_enma_m"]) {
    const { frames } = JSON.parse(readFileSync(path.join(ASSETS, "parts", `${name}.json`), "utf8"));
    assert.deepEqual(frames.flatMap((f, i) => f.length === 6 ? [] : [i]), [], name);
  }
});

test("諾亞的公事包：站立和走路都提在手下面，不拖地、不蓋到頭", () => {
  const load = name => {
    const meta = JSON.parse(readFileSync(path.join(ASSETS, "parts", `${name}.json`), "utf8"));
    const [sheet, pal] = [meta.image, meta.palette].map(f => PNG.sync.read(readFileSync(path.join(ASSETS, "parts", f))));
    return { meta, at(frame, x, y) {
      const [fx, fy, w, h, ox, oy] = meta.frames[frame];
      const [px, py] = [x + ox, y + oy];
      if (px < 0 || py < 0 || px >= w || py >= h) return null;
      const i = ((fy + py) * sheet.width + fx + px) * 4;
      return sheet.data[i + 3] ? [...pal.data.subarray(sheet.data[i] * 4, sheet.data[i] * 4 + 3)] : null;
    } };
  };
  const bare = load("body_noah_m"), bag = load("body_noah_bag_m");
  for (let dir = 0; dir < 8; dir++) {
    const walk = bag.meta.actions.walk.dirs[dir].map(s => s[0]);
    assert.deepEqual([...walk].sort((a, b) => a - b), bare.meta.actions.walk.dirs[dir].map(s => s[0]), `dir ${dir}: every step once`);
    for (const frame of [dir, ...walk]) {
      let top = 99, bottom = -99;
      for (let y = -84; y <= 12; y++) for (let x = -40; x <= 40; x++) {
        const was = bare.at(frame, x, y), now = bag.at(frame, x, y);
        if (y > -20 && now && (!was || was.some((c, i) => Math.abs(c - now[i]) > 40))) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
      }
      assert.ok(top >= -18 && top <= -9, `frame ${frame}: the case starts at the hand (${top})`);
      assert.ok(bottom <= 4, `frame ${frame}: the case stays off the ground (${bottom})`);
    }
  }
});

test("諾亞的公事包：站立八格就是使用者畫的圖", () => {
  const art = PNG.sync.read(readFileSync(path.join(ASSETS, "../../assets-src/noah-bag/standing.png")));
  const meta = JSON.parse(readFileSync(path.join(ASSETS, "parts/body_noah_bag_m.json"), "utf8"));
  const sheet = PNG.sync.read(readFileSync(path.join(ASSETS, "parts", meta.image)));
  for (let i = 0; i < 8; i++) {
    assert.equal(meta.actions.idle.dirs[i][0][0], i);
    const [fx, fy, w, h, ox, oy] = meta.frames[i];
    for (let y = 0; y < 92; y++) for (let x = 0; x < 72; x++) {
      const [px, py] = [x - 36 + ox, y - 82 + oy];
      const drawn = px >= 0 && py >= 0 && px < w && py < h && sheet.data[((fy + py) * sheet.width + fx + px) * 4 + 3] > 0;
      assert.equal(drawn, art.data[((Math.floor(i / 4) * 92 + y) * art.width + (i % 4) * 72 + x) * 4 + 3] > 0, `view ${i} at ${x},${y}`);
    }
  }
});
