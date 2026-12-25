import test from "node:test";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import { readFileSync, readdirSync, existsSync } from "node:fs";

// 二弟的閻魔刀 (1199): 依使用者規則，有原生持武器圖的職業把刀對齊到該職業原生武器
// （單手劍 > 匕首 > 鈍器 > 魔杖）的位置；沒有對應原生近戰武器圖的職業（神槍手）空手。
const root = new URL("../", import.meta.url);
const front = new URL("ro-survivors-frontend-2026-12-02/assets/", root);
const equip = new URL("parts/equip/", front);
const manifest = JSON.parse(readFileSync(new URL("manifest.json", front), "utf8"));
const sheet = rel => JSON.parse(readFileSync(new URL(rel, front), "utf8"));
const EMPTY_HANDS = new Set(["gunslinger_m", "gunslinger_f"]);
const REF_PRIORITY = ["sword", "dagger", "mace", "rod"];

function nativeReference(table) {
  if (table["1117"]) return "1117";
  for (const kind of REF_PRIORITY) {
    for (const [k, v] of Object.entries(table)) if (k !== "1199" && v.endsWith(`_${kind}.json`)) return k;
  }
  return null;
}

test("scripts/build-enma-katana.py aligns the 閻魔刀 to each job's native weapon", () => {
  const src = readFileSync(new URL("scripts/build-enma-katana.py", root), "utf8");
  assert.match(src, /REF_PRIORITY = \["sword", "dagger", "mace", "rod"\]/);
  assert.match(src, /EMPTY_HANDS = \{\("gunslinger", "m"\), \("gunslinger", "f"\)\}/);
  assert.match(src, /held\.hold\(px, behind, kind/, "each pose finds the hand from the native weapon");
  const held = readFileSync(new URL("scripts/enma_held.py", root), "utf8");
  const at = name => Number(held.match(new RegExp(`^${name} = ([\\d.]+)`, "m"))[1]);
  assert.ok(at("FIST") > at("GUARD") * .6 && at("FIST") < at("GUARD") - 5, "the fist closes right under the guard, not at the end of the handle");
});

test("every job/gender keeps 1199 only when it has a native melee weapon sprite", () => {
  for (const [job, genders] of Object.entries(manifest.equipment.weapons)) {
    for (const [g, table] of Object.entries(genders)) {
      const key = `${job}_${g}`;
      if (EMPTY_HANDS.has(key)) {
        assert.equal(table["1199"], undefined, `${key}: empty hands`);
        for (const ext of [".json", ".png", ".pal.png"])
          assert.ok(!existsSync(new URL(`wpn_${key}_1199${ext}`, equip)), `${key} sheet removed`);
        continue;
      }
      assert.ok(table["1199"], `${key}: has 1199`);
      assert.ok(nativeReference(table), `${key}: has a native reference weapon`);
    }
  }
  for (const job of ["taekwon", "star_gladiator", "noah", "noah_bag", "noah_ball", "noah_enma", "rabbit_walker"])
    assert.equal(manifest.equipment.weapons[job], undefined, `${job}: never draws a held weapon`);
});

test("1199 sheets follow the native reference weapon's action table", () => {
  let checked = 0;
  for (const [job, genders] of Object.entries(manifest.equipment.weapons)) {
    for (const [g, table] of Object.entries(genders)) {
      const ref = nativeReference(table);
      if (!table["1199"] || ref === "1117") continue;
      const k = sheet(table["1199"]);
      const r = sheet(table[ref]);
      for (const [act, v] of Object.entries(r.actions)) {
        const kv = k.actions[act];
        assert.ok(kv, `${job}_${g}: action ${act}`);
        assert.equal(kv.dirs.length, v.dirs.length, `${job}_${g}: ${act} dirs`);
        v.dirs.forEach((lst, d) => assert.equal(kv.dirs[d].length, lst.length, `${job}_${g}: ${act} d${d} frames`));
      }
      checked++;
    }
  }
  assert.equal(checked, 54);
});

test("every 閻魔刀 weapon sheet has valid frame offsets", () => {
  const files = readdirSync(equip).filter(f => /^wpn_.*_1199\.json$/.test(f));
  assert.ok(files.length >= 60);
  for (const f of files) {
    const d = JSON.parse(readFileSync(new URL(f, equip), "utf8"));
    for (const fr of d.frames) {
      assert.equal(fr.length, 6, f);
      assert.ok(Number.isFinite(fr[4]) && Number.isFinite(fr[5]), `${f} ox/oy`);
    }
  }
});

test("the cutting edge (the outer side of the curve) never faces the holder in the ready pose", () => {
  let checked = 0;
  const bad = [];
  for (const f of readdirSync(equip).filter(f => /^wpn_.*_1199\.json$/.test(f))) {
    const d = JSON.parse(readFileSync(new URL(f, equip), "utf8"));
    const img = PNG.sync.read(readFileSync(new URL(d.image, equip)));
    for (const i of new Set(d.actions.ready.dirs.flat().map(e => e[0]).filter(i => i >= 0))) {
      const [x0, y0, w, h] = d.frames[i], px = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (img.data[((y0 + y) * img.width + x0 + x) * 4 + 3]) px.push([x, y]);
      const mx = px.reduce((s, p) => s + p[0], 0) / px.length, my = px.reduce((s, p) => s + p[1], 0) / px.length;
      let xx = 0, yy = 0, xy = 0;
      for (const [x, y] of px) { xx += (x - mx) ** 2; yy += (y - my) ** 2; xy += (x - mx) * (y - my); }
      const a = .5 * Math.atan2(2 * xy, xx - yy), c = Math.cos(a), s = Math.sin(a);
      if (Math.abs(c) < .5) continue; // upright swords bulge sideways, not down
      const pts = px.map(([x, y]) => [(x - mx) * c + (y - my) * s, (y - my) * c - (x - mx) * s]);
      const lo = Math.min(...pts.map(p => p[0])), len = Math.max(...pts.map(p => p[0])) - lo;
      const mean = (from, to) => { const q = pts.filter(p => p[0] >= lo + from * len && p[0] <= lo + to * len); return q.reduce((n, p) => n + p[1], 0) / q.length; };
      checked++;
      if (!(mean(.35, .65) > (mean(0, .12) + mean(.88, 1)) / 2)) bad.push(`${f} frame ${i}`);
    }
  }
  assert.ok(checked > 100, `checked ${checked}`);
  assert.deepEqual(bad, []);
});
