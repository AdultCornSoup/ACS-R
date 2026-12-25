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
  assert.ok(/function readOutfit\(outfit, ownedIds\) \{[^]*?if \(en\[1199\]\) owned\.add\(1199\);/.test(soul), "worn look & presets survive reload via readOutfit");
  assert.ok(/function jX\(id\) \{[^]*?readOutfit\(/.test(soul), "jX uses readOutfit");
  assert.ok(/function HX\(id, preset\) \{[^]*?readOutfit\(/.test(soul), "HX uses readOutfit");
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

// 每個有武器圖層的職業，1199 都必須是道具大圖那把刀（同一組配色、自己的圖），
// 而不是把該職業原本的武器（釘錘、魔杖、短劍、手槍…）改色。
const equip = p => new URL(`assets/parts/equip/${p}`, front);

test("每個職業的二弟的閻魔刀都是道具大圖那把刀", () => {
  const colors = readFileSync(equip("wpn_swordsman_m_1199.pal.png"));
  let checked = 0;
  const bad = [];
  for (const [job, gs] of Object.entries(manifest.equipment.weapons)) for (const [g, t] of Object.entries(gs)) {
    if (!t["1199"]) continue;
    const name = t["1199"].replace(/^parts\/equip\//, "").replace(/\.json$/, "");
    const d = JSON.parse(readFileSync(equip(`${name}.json`), "utf8"));
    checked++;
    if (d.image !== `${name}.png` || !existsSync(equip(d.image))) bad.push(`${job}_${g}: no image of its own`);
    if (!readFileSync(equip(d.palette)).equals(colors)) bad.push(`${job}_${g}: other colours`);
    const steps = Object.values(d.actions).flatMap(a => a.dirs.flat()).map(e => e[0]);
    if (!steps.some(i => i >= 0) || steps.some(i => i >= d.frames.length)) bad.push(`${job}_${g}: broken frames`);
  }
  assert.ok(checked >= 70, `checked ${checked}`);
  assert.deepEqual(bad, []);
});
