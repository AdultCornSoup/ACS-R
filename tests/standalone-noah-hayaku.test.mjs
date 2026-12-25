import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  NOAH_JOB_ID,
  registerNoahTalentTrees,
  HAYAKU_MAX_RANK,
  HEADPAT_HAYAKU_MAX_RANK,
  headpatHayakuCooldownMult,
  noahHeadpatCooldown,
} from "../ro-survivors-frontend-2026-12-02/standalone-noah.js";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const BUILD = path.join(ROOT, "ro-survivors-frontend-2026-12-02/build");

function buildTrees() {
  const trees = {};
  registerNoahTalentTrees({
    registerTree: (job, branches) => { trees[job] = branches; },
    firstSkillsByJob: { swordsman: ["bash"], mage: ["firebolt"], archer: ["double_strafe"] },
    secondSkillsByJob: { knight: ["bowling_bash"], wizard: ["storm_gust"], assassin: ["sonic_blow"] },
    skillsRegistry: {
      bash: { name: "Bash", icon: "sm_bash", type: "melee", create: () => {} },
      firebolt: { name: "Fire Bolt", icon: "mg_firebolt", type: "single", create: () => {} },
      double_strafe: { name: "Double Strafe", icon: "ac_double", type: "ranged", create: () => {} },
      bowling_bash: { name: "Bowling Bash", icon: "kn_bowlingbash", type: "melee", create: () => {} },
      storm_gust: { name: "Storm Gust", icon: "wz_stormgust", type: "aoe", create: () => {} },
      sonic_blow: { name: "Sonic Blow", icon: "as_sonicblow", type: "melee", create: () => {} },
    },
    // Same shape as the game's helper: P(row, col, key, spec, req, req2)
    helpers: { P: (row, col, key, spec, req, req2) => ({ row, col, key, spec, req, req2 }) },
  });
  return trees;
}

const HAYAKU = "noah.3.omni_hayaku";
const HEADPAT = "noah.3.omni_headpat_hayaku";

// Mirrors soul_linker K1(): every req/req2 must be at its maxRank.
function reqsMet(nodeId, nodes, ranks) {
  const n = nodes[nodeId];
  return [n.req, n.req2].filter(Boolean).every(r => (ranks[r] ?? 0) >= (nodes[r]?.maxRank ?? 0));
}

function registeredNodes(trees) {
  const nodes = {};
  trees[NOAH_JOB_ID].forEach((b, bi) => {
    for (const t of b.talents) {
      const id = `${NOAH_JOB_ID}.${bi}.${t.key}`;
      nodes[id] = {
        ...t.spec, id, branch: bi, row: t.row, col: t.col,
        req: t.req && `${NOAH_JOB_ID}.${bi}.${t.req}`,
        req2: t.req2 && `${NOAH_JOB_ID}.${bi}.${t.req2}`,
      };
    }
  });
  return nodes;
}

test("諾亞一轉全能被動新增「哈亞酷」「摸頭哈亞酷」：位置不重疊、摸頭哈亞酷前置為哈亞酷", () => {
  const trees = buildTrees();
  const omni = trees[NOAH_JOB_ID][3];
  assert.equal(omni.name, "全能被動");
  const hayaku = omni.talents.find(t => t.key === "omni_hayaku");
  const headpat = omni.talents.find(t => t.key === "omni_headpat_hayaku");
  assert.ok(hayaku && headpat);
  assert.equal(hayaku.spec.name, "哈亞酷");
  assert.equal(headpat.spec.name, "摸頭哈亞酷");
  assert.equal(hayaku.spec.maxRank, 10);
  assert.equal(headpat.spec.maxRank, 10);
  assert.equal(headpat.req, "omni_hayaku");
  const cells = omni.talents.map(t => `${t.row},${t.col}`);
  assert.equal(new Set(cells).size, cells.length, "no overlapping talent cells");
  assert.ok(Math.abs(hayaku.row - headpat.row) + Math.abs(hayaku.col - headpat.col) === 1, "adjacent for a clear arrow");
  // Existing omni passives are untouched
  for (const key of ["omni_might", "omni_haste", "omni_area", "omni_triple_attack"]) {
    assert.ok(omni.talents.some(t => t.key === key), key);
  }
});

test("哈亞酷 1–10 級：每級 +100 冷卻縮減，滿級 +1000", () => {
  const nodes = registeredNodes(buildTrees());
  const hayaku = nodes[HAYAKU];
  assert.equal(HAYAKU_MAX_RANK, 10);
  for (let r = 1; r <= 10; r++) {
    const s = { haste: 0, ext: {} };
    hayaku.stat(s, r);
    assert.ok(Math.abs(s.haste - 1.0 * r) < 1e-9, `rank ${r}: haste ${s.haste}`);
    assert.ok(Math.abs(s.haste * 100 - 100 * r) < 1e-9, `rank ${r}: points`);
    assert.match(hayaku.desc(r), new RegExp(`冷卻縮減 \\+${100 * r}（`));
  }
  const s = { haste: 0.2, ext: {} };
  hayaku.stat(s, 10);
  assert.ok(Math.abs(s.haste - 10.2) < 1e-9, "stacks with existing haste");
  assert.match(hayaku.desc(10), /\+1000/);
  assert.match(hayaku.desc(10), /每級 \+100/);
  // 1000 haste points: base / (1 + 10.0) = base / 11; with 摸頭哈亞酷 10/10 again x0.5
  assert.ok(Math.abs(1 / (1 + 10.0) - 1 / 11) < 1e-12);
  assert.ok(Math.abs(noahHeadpatCooldown({ ext: { noahHeadpatCdMult: 0.5 } }, 11 / (1 + 10.0)) - 0.5) < 1e-12);
});

test("摸頭哈亞酷前置：哈亞酷 0–9 級不可點，10/10 才能點", () => {
  const nodes = registeredNodes(buildTrees());
  assert.equal(nodes[HEADPAT].req, HAYAKU);
  assert.equal(nodes[HAYAKU].maxRank, 10);
  for (let r = 0; r <= 9; r++) {
    assert.equal(reqsMet(HEADPAT, nodes, { [HAYAKU]: r }), false, `hayaku ${r}/10 locked`);
  }
  assert.equal(reqsMet(HEADPAT, nodes, { [HAYAKU]: 10 }), true, "hayaku 10/10 unlocks");
});

test("摸頭哈亞酷：每級額外縮短 5%，10/10 時所有技能與普攻冷卻 ×0.5", () => {
  const nodes = registeredNodes(buildTrees());
  const headpat = nodes[HEADPAT];
  assert.equal(HEADPAT_HAYAKU_MAX_RANK, 10);
  for (let r = 1; r <= 10; r++) {
    const stats = { haste: 0, ext: {} };
    headpat.stat(stats, r);
    assert.ok(Math.abs(stats.ext.noahHeadpatCdMult - (1 - 0.05 * r)) < 1e-9, `rank ${r}`);
    assert.equal(headpatHayakuCooldownMult(r), stats.ext.noahHeadpatCdMult);
    assert.ok(Math.abs(noahHeadpatCooldown(stats, 8) - 8 * (1 - 0.05 * r)) < 1e-9);
  }
  const maxed = { haste: 0, ext: {} };
  headpat.stat(maxed, 10);
  assert.equal(maxed.ext.noahHeadpatCdMult, 0.5);
  assert.equal(noahHeadpatCooldown(maxed, 8), 4);
  assert.match(headpat.desc(10), /0\.50/);
  // Not learned / other characters: unchanged
  assert.equal(noahHeadpatCooldown({ ext: {} }, 8), 8);
  assert.equal(noahHeadpatCooldown({}, 8), 8);
  assert.equal(noahHeadpatCooldown(undefined, 8), 8);
});

test("摸頭哈亞酷 10/10 無條件減半：高冷卻縮減（含超過一般 250 點）仍再 ×0.5，且套用在共用冷卻公式", () => {
  const sf = h => 1 / (1 + Math.max(0, h));
  const maxed = { ext: { noahHeadpatCdMult: 0.5, basicAttackSpeed: 0 } };
  for (const haste of [0, 0.5, 1, 2.5, 5]) {
    const skill = 10 * sf(haste);
    const basic = (10 * sf(haste)) / (1 + maxed.ext.basicAttackSpeed);
    assert.ok(Math.abs(noahHeadpatCooldown(maxed, skill) - skill * 0.5) < 1e-12);
    assert.ok(Math.abs(noahHeadpatCooldown(maxed, basic) - basic * 0.5) < 1e-12);
  }
  const soul = readFileSync(path.join(BUILD, "soul_linker-JI7_ZzFw.js"), "utf8");
  assert.ok(soul.includes("return noahHeadpatCooldown(e.stats, noahCd);"), "shared finalCooldown hooked");
  assert.ok(soul.includes("noahHeadpatCooldown } from \"../standalone-noah.js\";"), "hook imported");
  const patches = JSON.parse(readFileSync(path.join(ROOT, "scripts/custom-bundle-patches.json"), "utf8"));
  assert.ok(patches.soul_linker.some(p => p.id === "soul_linker-21"), "patch registered");
});
