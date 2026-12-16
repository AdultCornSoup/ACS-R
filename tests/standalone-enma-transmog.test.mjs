import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const front = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const read = p => readFileSync(new URL(p, front), "utf8");
const soul = read("build/soul_linker-JI7_ZzFw.js");
const main = read("build/main-B5fPZH1M.js");
const manifest = JSON.parse(read("assets/manifest.json"));

test("二弟的閻魔刀登記為武器外觀，且人人都能自由選用", () => {
  assert.ok(soul.includes('en[1199]??={id:1199,slot:"weapon",wtype:"양손검"};'));
  assert.ok(soul.includes("en[1199]&&t.add(1199);return t"), "listed as owned");
  assert.ok(/function jX\(t\)\{[^]*?en\[1199\]&&o\.add\(1199\)/.test(soul), "worn look survives reload");
  assert.ok(/function HX\(t,e\)\{[^]*?en\[1199\]&&o\.add\(1199\)/.test(soul), "presets keep the look");
  assert.equal(manifest.items["1199"].name, "二弟的閻魔刀");
  assert.ok(existsSync(new URL("assets/items/1199.png", front)), "icon");
});

test("閻魔刀外觀不受裝備武器種類限制，並使用各職業自己的 1199 櫻粉刀身", () => {
  assert.ok(main.includes('i===1199?!e.weapon||(Ae[e.weapon]==null?void 0:Ae[e.weapon].slot)==="weapon"'));
  assert.ok(main.includes("if(I!==1199&&(Z==null?void 0:Z.wtype)!==P.wtype)"));
  const weapons = manifest.equipment.weapons;
  for (const job of ["swordsman", "archer", "mage", "acolyte", "merchant", "thief"]) {
    for (const g of ["m", "f"]) {
      assert.equal(weapons[job][g]["1199"], `parts/equip/wpn_${job}_${g}_1199.json`, `${job} ${g}`);
      assert.ok(existsSync(new URL(`assets/parts/equip/wpn_${job}_${g}_1199.json`, front)));
    }
  }
  assert.ok(weapons.swordsman.m["1199"].endsWith("wpn_swordsman_m_1199.json"));
  assert.equal(weapons.taekwon, undefined);
  assert.equal(weapons.star_gladiator, undefined);
});
