import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const equip = new URL("ro-survivors-frontend-2026-12-02/assets/parts/equip/", root);
const adjust = JSON.parse(readFileSync(new URL("scripts/enma-katana-frame-adjust.json", root), "utf8"));
const sheet = name => JSON.parse(readFileSync(new URL(`${name}.json`, equip), "utf8"));

test("the reviewed 閻魔刀 frame placement is applied to every adjusted sheet", () => {
  assert.ok(Object.keys(adjust).length >= 50, "adjustment table covers the borrowed-katana jobs");
  for (const [name, frames] of Object.entries(adjust)) {
    const d = sheet(name);
    for (const [i, [ox, oy]] of Object.entries(frames)) {
      assert.deepEqual(d.frames[Number(i)].slice(4, 6), [ox, oy], `${name} frame ${i}`);
    }
  }
});

test("scripts/build-enma-katana.py reapplies the reviewed placement", () => {
  const src = readFileSync(new URL("scripts/build-enma-katana.py", root), "utf8");
  assert.match(src, /enma-katana-frame-adjust\.json/);
  assert.match(src, /katana_shapes\(manifest\)\n\s+apply_frame_adjust\(\)/);
});

// Frames drawn by the ready (idle) pose while facing away (directions 2..5).
const backReadyFrames = d => {
  const s = new Set();
  for (const dir of [2, 3, 4, 5]) for (const e of d.actions.ready.dirs[dir]) if (e[0] >= 0) s.add(e[0]);
  return [...s];
};

test("female assassin facing away: the 閻魔刀 is moved off the head to the side", () => {
  for (const name of ["wpn_assassin_f_1199", "wpn_assassin_cross_f_1199"]) {
    const d = sheet(name);
    const frames = backReadyFrames(d);
    assert.ok(frames.length > 0, `${name} has back ready frames`);
    for (const i of frames) assert.ok(adjust[name] && adjust[name][i], `${name} back ready frame ${i} is adjusted`);
  }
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
