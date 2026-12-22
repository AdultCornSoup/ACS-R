import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ENMA_FORMLESS, ENMA_WEAPON_ID, SAKURA, enmaFormlessName, enmaFormlessDesc, eachSakuraPetal,
} from "../ro-survivors-frontend-2026-12-02/standalone-enma-formless.js";
import { noahBodyForWeapon } from "../ro-survivors-frontend-2026-12-02/standalone-noah.js";
import { ENMA_ID, armEnma, enmaRelease } from "../ro-survivors-frontend-2026-12-02/standalone-enma.js";
import { validateLook } from "../ro-survivors-frontend-2026-12-02/standalone-town-protocol.js";
import { validatePartyProfile } from "../ro-survivors-frontend-2026-12-02/standalone-party-protocol.js";

const front = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const read = p => readFileSync(new URL(p, front), "utf8");
const soul = read("build/soul_linker-JI7_ZzFw.js");
const main = read("build/main-B5fPZH1M.js");

const langs = [0, 1, 2, 3, 4].map(i => (...args) => args[i]);

test("「無形」是二弟的閻魔刀的外觀選項，五語系名稱齊全，繁中為「無形」", () => {
  assert.equal(ENMA_FORMLESS, -1, "0 is the headgear hide value");
  assert.equal(ENMA_WEAPON_ID, ENMA_ID);
  assert.deepEqual(langs.map(enmaFormlessName), ["Sin forma", "Formless", "無形", "Sem forma", "無形"]);
  for (const tr of langs) assert.ok(enmaFormlessDesc(tr).length > 10);
  assert.match(enmaFormlessDesc(langs[2]), /空手/);
  assert.match(enmaFormlessDesc(langs[2]), /櫻花/);
  // wardrobe weapon tab: the cell is added when the equipped weapon is the Enma
  assert.ok(main.includes('const enmaShown = he === "weapon" && Qs(t, {}).weapon === 1199;'));
  assert.ok(main.includes('cellMarkup(String(ENMA_FORMLESS),'));
  assert.ok(main.includes("previewFormless ? enmaFormlessName(S)"));
  assert.ok(read("index.html").includes('href="./standalone-enma-formless.js"'));
});

test("「無形」依角色存在外觀存檔，重新整理與預設組合都會保留", () => {
  assert.ok(soul.includes('else if (slot === "weapon" && item === ENMA_FORMLESS) result.weapon = ENMA_FORMLESS;'));
  assert.ok(/function jX\(id\) \{[^]*?readOutfit\(/.test(soul));
  assert.ok(/function HX\(id, preset\) \{[^]*?readOutfit\(/.test(soul));
});

test("套用「無形」：只有裝備二弟的閻魔刀時生效，武器圖層拿掉、諾亞改用空手身體", () => {
  assert.ok(main.includes("if (cosmetics.weapon === ENMA_FORMLESS && gear.weapon === 1199 && !gear.offhand) {"));
  assert.ok(main.includes("delete gear.weapon;\n    gear.formless = true;"));
  // other classes: no weapon sheet is loaded
  assert.ok(soul.includes("const weapon = formlessLook ? undefined : equip.weapon;"));
  // 諾亞: bare body when there is no shown weapon
  assert.ok(soul.includes("const wtype = !formless && equip.weapon ? af(equip.weapon) : undefined;"));
  assert.equal(noahBodyForWeapon(undefined), "noah", "bare-handed Noah body");
  assert.equal(noahBodyForWeapon("양손검"), "noah_bag", "Enma is a melee weapon: briefcase body");
  assert.ok(soul.includes("...(formless ? { formless: true } : {})"));
  assert.ok(soul.includes("...(formlessLook ? { formless: true } : {})"));
});

test("櫻花花瓣：前後兩層、柔和粉白、淡入淡出，並畫在 2D 預覽與 Pixi 角色上", () => {
  assert.ok(SAKURA.count >= 12 && SAKURA.back > 0 && SAKURA.back < SAKURA.count);
  const seen = { back: 0, front: 0 };
  let pale = 0, pink = 0;
  for (let time = 0; time < 6; time += .25) for (const layer of ["back", "front"]) {
    eachSakuraPetal(layer, time, (x, y, rot, size, alpha, isPale) => {
      seen[layer]++;
      assert.ok(alpha > 0 && alpha <= .85);
      assert.ok(Math.abs(x) < 60 && y > -90 && y < 12, `petal near the body ${x},${y}`);
      if (isPale) pale++; else pink++;
    });
  }
  assert.ok(seen.back > 0 && seen.front > 0 && pale > 0 && pink > 0);
  assert.ok(soul.includes('if(e.formless)drawSakuraCanvas(t,"back",n,r,i);'));
  assert.ok(soul.includes('if(e.formless)drawSakuraCanvas(t,"front",n,r,i);'));
  assert.ok(soul.includes("syncSakuraSprite(this,Qe,Pt,Ra)"));
});

test("廣場上的其他玩家也看得到「無形」：外觀同步保留 formless 旗標", () => {
  assert.ok(main.includes("...equip.formless?{formless:!0}:{},"));
  const jobs = new Set(["noah", "swordsman"]);
  const look = validateLook({ job: "noah", gender: "m", formless: true, equip: {} }, jobs, null);
  assert.equal(look.formless, true);
  assert.equal(validateLook({ job: "noah", gender: "m", equip: {} }, jobs, null).formless, undefined);
  const party = validatePartyProfile({ name: "測試", look: { job: "swordsman", gender: "m", formless: true, equip: {} } });
  assert.equal(party.look.formless, true);
  assert.ok(soul.includes("equip.formless === true || look.formless === true"));
});

test("「無形」只改外觀：閻魔刀的次元斬仍照常武裝", () => {
  const weapon = { cfg: { range: () => 100 }, startCooldown() {} };
  const game = {};
  const state = armEnma(game, weapon, { itemId: 1199, wtype: "양손검" });
  assert.ok(state, "Enma armed");
  assert.equal(weapon.enma, true);
  assert.ok(weapon.cfg.cone, "normal attack is still 次元斬");
  enmaRelease(game);
});
