import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  CHUNG_E_ID, applyChungESoul, chungESoulEnabled, mountChungESoul, setChungESoul,
} from "../ro-survivors-frontend-2026-12-02/standalone-chung-e-pet.js";

const front = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const bundle = readFileSync(new URL("build/main-B5fPZH1M.js", front), "utf8");
const readSheet = name => JSON.parse(readFileSync(new URL("assets/sprites/" + name, front), "utf8"));

// Minimal stand-in of the loaded sheet: frames are texture objects, as the game builds them.
function loadedSheet() {
  const sheet = readSheet("chung_e_pet.json");
  const textures = sheet.frames.map((_, i) => ({ frame: i }));
  const actions = {};
  for (const [name, action] of Object.entries(sheet.actions)) {
    actions[name] = { delay: Math.max(30, action.delay), dirs: action.dirs.map(d => d.map(i => textures[i])) };
  }
  return { actions, textures };
}
const ids = dirs => dirs.map(d => d.map(f => f.frame));

test("the pet stand is the monster's own stand (RagnaPlace 1631 Stand), 8 directions x 6 frames", () => {
  const monster = readSheet("chung_e.json");
  const pet = readSheet("chung_e_pet.json");
  assert.equal(pet.image, "chung_e.png");
  assert.deepEqual(pet.actions.idle.dirs, monster.actions.idle.dirs);
  assert.equal(pet.actions.idle.delay, monster.actions.idle.delay);
  assert.equal(pet.actions.idle.dirs.length, 8);
  for (const dir of pet.actions.idle.dirs) assert.equal(dir.length, 6);
  assert.deepEqual(pet.actions.walk.dirs, monster.actions.walk.dirs);
  assert.deepEqual(Object.keys(pet.actions), ["idle", "idle_body", "walk"]);
});

test("idle_body is the same stand with the soul removed, same rectangles, anchors and mirror flags", () => {
  const pet = readSheet("chung_e_pet.json");
  const soul = pet.actions.idle.dirs, body = pet.actions.idle_body.dirs;
  assert.equal(body.length, 8);
  body.forEach((dir, facing) => {
    assert.equal(dir.length, 6);
    dir.forEach((b, k) => {
      const s = pet.frames[soul[facing][k]], f = pet.frames[b];
      assert.ok(b >= 192, "body frames are appended after the monster frames");
      assert.deepEqual(f.slice(2), s.slice(2), "same size, anchor and flip");
    });
  });
  const script = [
    "import json, sys",
    "from PIL import Image",
    "d = json.load(open(sys.argv[1]))",
    "im = Image.open(sys.argv[2]).convert('RGBA')",
    "def crop(f):",
    "    x, y, w, h = f[:4]",
    "    return im.crop((x, y, x + w, y + h))",
    "bad = 0; semi = 0; opaque = 0",
    "for sd, bd in zip(d['actions']['idle']['dirs'], d['actions']['idle_body']['dirs']):",
    "    for s, b in zip(sd, bd):",
    "        S = crop(d['frames'][s]); B = crop(d['frames'][b])",
    "        for p, q in zip(S.get_flattened_data(), B.get_flattened_data()):",
    "            if p[3] == 255:",
    "                opaque += 1",
    "                if q != p: bad += 1",
    "            else:",
    "                if 0 < p[3] < 255: semi += 1",
    "                if q[3] != 0: bad += 1",
    "print(json.dumps({'bad': bad, 'semi': semi, 'opaque': opaque, 'mode': Image.open(sys.argv[2]).mode}))",
  ].join("\n");
  const out = JSON.parse(execFileSync("python3", ["-c", script,
    new URL("assets/sprites/chung_e_pet.json", front).pathname,
    new URL("assets/sprites/chung_e.png", front).pathname], { encoding: "utf8" }));
  assert.equal(out.mode, "RGBA", "true alpha channel, no palette");
  assert.equal(out.bad, 0, "body keeps every opaque pixel and drops the translucent soul");
  assert.ok(out.semi > 10000 && out.opaque > 10000);
});

test("靈魂顯化 defaults to on, is stored on 小青's pet record and survives a reload", () => {
  assert.equal(chungESoulEnabled({ pets: {} }), true);
  assert.equal(chungESoulEnabled(undefined), true);
  const store = { pets: { chung_e: { intimacy: 10, at: 1 }, poring: { intimacy: 1, at: 1 } } };
  assert.equal(chungESoulEnabled(store), true);
  assert.equal(setChungESoul(store, false), true);
  assert.equal(store.pets.chung_e.soul, false);
  assert.equal(store.pets.chung_e.intimacy, 10, "other pet data untouched");
  const reloaded = JSON.parse(JSON.stringify(store));
  assert.equal(chungESoulEnabled(reloaded), false);
  assert.equal(setChungESoul(reloaded, true), true);
  assert.equal("soul" in reloaded.pets.chung_e, false);
  assert.equal(chungESoulEnabled(reloaded), true);
  assert.equal(setChungESoul({ pets: {} }, false), false, "not owned: nothing stored");
});

test("switching swaps the stand in place so sprites already playing idle update", () => {
  const sheet = loadedSheet();
  const pet = readSheet("chung_e_pet.json");
  const idleDirs = sheet.actions.idle.dirs;          // what a playing sprite holds
  const firstDirArrays = idleDirs.slice();
  assert.equal(applyChungESoul(sheet, true), true);
  assert.deepEqual(ids(idleDirs), pet.actions.idle.dirs);
  assert.equal(applyChungESoul(sheet, false), true);
  assert.deepEqual(ids(idleDirs), pet.actions.idle_body.dirs);
  assert.ok(firstDirArrays.every((d, i) => d === idleDirs[i]), "direction arrays are reused, not replaced");
  assert.equal(applyChungESoul(sheet, true), true);
  assert.deepEqual(ids(idleDirs), pet.actions.idle.dirs);
  assert.equal(sheet.actions.idle.delay, pet.actions.idle.delay);
  assert.deepEqual(ids(sheet.actions.walk.dirs), pet.actions.walk.dirs, "walk untouched");
  assert.equal(applyChungESoul(undefined, true), false);
  assert.equal(applyChungESoul({ actions: { idle: sheet.actions.idle } }, false), false);
});

// Tiny DOM for the album switch.
function fakeElement(tag = "div") {
  const el = {
    tag, children: [], dataset: {}, attrs: {}, listeners: {}, className: "", innerHTML: "",
    append(...c) { this.children.push(...c); },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(k, f) { this.listeners[k] = f; },
    click() { this.listeners.click?.(); },
  };
  return el;
}

test("the album switch 靈魂顯化 toggles, saves and applies immediately", () => {
  const row = fakeElement();
  const root = { ownerDocument: { createElement: tag => fakeElement(tag) }, querySelector: sel => (sel === ".btn-row" ? row : null) };
  let store = { pets: { chung_e: { intimacy: 5, at: 1 }, poring: { intimacy: 5, at: 1, look: "chung_e" } } };
  const sheet = loadedSheet();
  const pet = readSheet("chung_e_pet.json");
  let changes = 0;
  const opts = petId => ({
    root, petId, shownLook: CHUNG_E_ID, readPets: () => store, writePets: s => { store = JSON.parse(JSON.stringify(s)); },
    sheet: () => sheet, translate: (es, en, zh) => zh, onChange: () => { changes++; },
  });
  const mounted = mountChungESoul(opts("chung_e"));
  assert.ok(mounted);
  assert.equal(row.children.length, 1);
  assert.match(mounted.button.innerHTML, /靈魂顯化.*開/);
  assert.equal(mounted.button.attrs["aria-pressed"], "true");
  mounted.button.click();
  assert.equal(changes, 1);
  assert.equal(store.pets.chung_e.soul, false);
  assert.deepEqual(ids(sheet.actions.idle.dirs), pet.actions.idle_body.dirs);
  // re-render after change shows 關
  row.children.length = 0;
  const again = mountChungESoul(opts("poring"));   // 波利 transmogged into 小青
  assert.ok(again, "shown on a pet transmogged into 小青");
  assert.match(again.button.innerHTML, /靈魂顯化.*關/);
  again.button.click();
  assert.equal("soul" in store.pets.chung_e, false);
  assert.deepEqual(ids(sheet.actions.idle.dirs), pet.actions.idle.dirs);
  // not shown for other looks, or when 小青 is not owned
  assert.equal(mountChungESoul({ ...opts("poring"), shownLook: "poring" }), null);
  store = { pets: { poring: { intimacy: 1, at: 1 } } };
  assert.equal(mountChungESoul(opts("poring")), null);
});

test("the bundle applies the saved choice when a pet that looks like 小青 is created and mounts the switch in the album", () => {
  assert.ok(bundle.includes('import { applyChungESoul, chungESoulEnabled, mountChungESoul } from "../standalone-chung-e-pet.js";'));
  assert.ok(bundle.includes('fg(e)==="chung_e"&&applyChungESoul(re.sheetInfo("chung_e_pet"),chungESoulEnabled(Ln())),this.sprite=new cs(re.sheet(Wo(e)),"idle")'));
  assert.ok(bundle.includes('mountChungESoul({root:Z,petId:ae.id,shownLook:pe?oo(ae.id,I):ae.id,readPets:Ln,writePets:ww,sheet:()=>re.sheetInfo("chung_e_pet")'));
});
