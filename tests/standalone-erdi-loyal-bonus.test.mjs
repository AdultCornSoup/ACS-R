import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  erdiLoyalPetActive, erdiSettlementExpMult, erdiDropRate, erdiPetText,
} from "../ro-survivors-frontend-2026-12-02/standalone-erdi.js";

const front = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const main = readFileSync(new URL("build/main-B5fPZH1M.js", front), "utf8");
const store = intimacy => ({ pets: { erdi: { intimacy } } });

test("二弟忠誠（親密度 MAX）且為出戰寵物時，結算經驗倍率為 2；未滿或非出戰時為 1", () => {
  assert.equal(erdiSettlementExpMult({ pet: "erdi" }, store(910)), 2);
  assert.equal(erdiSettlementExpMult({ pet: "erdi" }, store(1000)), 2);
  assert.equal(erdiSettlementExpMult({ pet: "erdi" }, store(909)), 1);
  assert.equal(erdiSettlementExpMult({ pet: "erdi" }, store(500)), 1);
  assert.equal(erdiSettlementExpMult({ pet: "poring" }, store(1000)), 1);
  assert.equal(erdiSettlementExpMult({}, store(1000)), 1);
  assert.equal(erdiSettlementExpMult({ pet: "erdi" }, { pets: {} }), 1);
  assert.equal(erdiLoyalPetActive({ pet: "erdi", pvpWeapon: { id: 1 } }, store(1000)), false, "PvP fighters get no bonus");
});

test("掉寶率：erdiGuard 2（忠誠二弟出戰）時 ×2 並上限 100%，否則不變", () => {
  const loyal = { stats: { ext: { erdiGuard: 2 } } };
  const notLoyal = { stats: { ext: { erdiGuard: 1 } } };
  const none = { stats: { ext: {} } };
  for (const chance of [0.001, 0.01, 0.05, 0.2, 0.5]) {
    assert.equal(erdiDropRate(loyal, chance), Math.min(1, chance * 2));
    assert.equal(erdiDropRate(notLoyal, chance), chance);
    assert.equal(erdiDropRate(none, chance), chance);
  }
  assert.equal(erdiDropRate(loyal, 0.7), 1, "capped at 100%");
  assert.equal(erdiDropRate(loyal, 0), 0);
  // Existing multipliers are already inside `chance`, so they still multiply.
  assert.equal(erdiDropRate(loyal, 0.03 * 1.5), 0.03 * 1.5 * 2);
});

test("結算與所有物品／卡片／寵物蛋／BOSS 掉落判定都接上二弟加成", () => {
  assert.match(main, /const erdiExp\$=typeof erdiSettlementExpMult==="function"\?erdiSettlementExpMult\(a,Ln\(\)\):1;const n=Math\.round\(e\.baseExp\*erdiExp\$\)/);
  assert.match(main, /Math\.round\(e\.jobExp\*erdiExp\$\)/);
  const D = expr => `(typeof erdiDropRate==="function"?erdiDropRate(this,${expr}):${expr})`;
  for (const snippet of [
    "o&&ge()<" + D("u") + "&&",                                          // cards
    'u(1)<(typeof erdiDropRate==="function"?erdiDropRate(this,(i?kl.boss',                                          // server mystery cards
    "ge()<" + D("un(!!e.def.boss)*c"),                                   // pet eggs
    "if (ge() < " + D("ry(id, rate, false) * multiplier * 2") + ")",      // mob items
    "if (ge() < " + D("bossChance") + ")",                               // boss items
    "u(0)>=" + D("m"),                                                  // server mystery mob items
    ">=" + D("m") + "||(this.bossDrops",                                  // server mystery boss items
    "if(roll(4)>=" + D("easy?Kl:m_") + ")return;",                        // boss jewels
  ]) assert.ok(main.includes(snippet), snippet);
  assert.ok(main.includes("erdiSettlementExpMult, erdiDropRate }"));
});

test("忠誠二弟的寵物說明列出兩條新能力（五種語言）", () => {
  const max = erdiPetText(1), below = erdiPetText(.75);
  assert.match(max, /任務結算獲得的 BASE 與 JOB 經驗值 ×2/);
  assert.match(max, /怪物與 BOSS 掉寶率 ×2/);
  assert.doesNotMatch(below, /×2/);
});
