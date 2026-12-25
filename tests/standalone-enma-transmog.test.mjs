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

// 每個有武器圖層的職業，1199 都必須是劍士那把櫻粉武士刀的造型，而不是把該職業
// 原本的武器（釘錘、魔杖、短劍、手槍…）改色。
import { PNG } from "pngjs";
const equip = p => new URL(`assets/parts/equip/${p}`, front);
const png = p => PNG.sync.read(readFileSync(equip(p)));
function tiles(name) {
  const d = JSON.parse(readFileSync(equip(`${name}.json`), "utf8"));
  const img = png(d.image), pal = png(d.palette);
  return d.frames.map(([x0, y0, w, h]) => {
    const px = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = ((y0 + y) * img.width + x0 + x) * 4;
      const idx = img.data[i + 3] ? img.data[i] : 0;
      const c = idx ? [pal.data[idx * 4], pal.data[idx * 4 + 1], pal.data[idx * 4 + 2], pal.data[idx * 4 + 3]] : [0, 0, 0, 0];
      px.push(c[3] ? c.join(",") : "");
    }
    return `${w}x${h}|` + px.join(";");
  });
}

test("每個職業的二弟的閻魔刀都是劍士那把武士刀的造型", () => {
  const swordsman = Object.fromEntries(["m", "f"].map(g => [g, new Set(tiles(`wpn_swordsman_${g}_1199`))]));
  const jobs = Object.entries(manifest.equipment.weapons).filter(([, gs]) => Object.values(gs).some(t => t["1199"]));
  let checked = 0;
  const bad = [];
  for (const [job, gs] of jobs) for (const [g, t] of Object.entries(gs)) {
    if (!t["1199"]) continue;
    const name = t["1199"].replace(/^parts\/equip\//, "").replace(/\.json$/, "");
    if (t["1117"]) {
      // 本來就有武士刀（1117）圖的職業：動作與格數沿用 1117，刀身改用道具大圖那把刀，不再共用 1117 的圖。
      const k = JSON.parse(readFileSync(equip(`${name}.json`), "utf8"));
      const src = JSON.parse(readFileSync(new URL("assets/" + t["1117"], front), "utf8"));
      checked++;
      if (k.image !== `${name}.png` || k.frames.length !== src.frames.length || JSON.stringify(k.actions) !== JSON.stringify(src.actions)) bad.push(`${job}_${g}: not the item-art katana sheet`);
      continue;
    }
    const other = g === "m" ? "f" : "m";
    const fr = tiles(name).filter(f => !f.split("|")[1].split(";").every(p => !p));
    const miss = fr.filter(f => !swordsman[g].has(f) && !swordsman[other].has(f)).length;
    checked++;
    if (miss) bad.push(`${job}_${g}: ${miss}/${fr.length} frames not from swordsman katana`);
  }
  assert.ok(checked >= 70, `checked ${checked}`);
  assert.deepEqual(bad, []);
});
