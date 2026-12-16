import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  CHUNG_E_CRIT_CHANCE, CHUNG_E_CRIT_DAMAGE, CHUNG_E_EGG, CHUNG_E_ID, CHUNG_E_PET, chungEBonuses, isChungEPet,
} from "../ro-survivors-frontend-2026-12-02/standalone-chung-e-pet.js";
import { PET_NAMES_ZH, petDisplayName } from "../ro-survivors-frontend-2026-12-02/standalone-pet-names.js";

const front = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const bundle = readFileSync(new URL("build/main-B5fPZH1M.js", front), "utf8");
const manifest = JSON.parse(readFileSync(new URL("assets/manifest.json", front), "utf8"));
const translate = (key, values = {}) => key.replace(/\{(\w+)\}/g, (_, name) => values[name]);

test("小青 has exactly the queen ant's bonuses (reused, not copied) plus crit +20% and crit damage +10%", () => {
  const registration = bundle.match(/Ft\(CHUNG_E_ID,CHUNG_E_EGG,void 0,\[\.\.\.mayaBonuses,\.\.\.chungEBonuses\(d\)\],void 0,CHUNG_E_PET\)/);
  assert.ok(registration, "registered right after Maya with her bonus list");
  assert.ok(bundle.includes('const mayaBonuses=Fo.find(a=>a.id==="maya").bonuses'));
  const [crit, critDamage] = chungEBonuses(translate);
  for (const mult of [1, .75, .5]) {
    const stats = {};
    crit.apply(stats, mult); critDamage.apply(stats, mult);
    assert.ok(Math.abs(stats.critChance - .2 * mult) < 1e-12);
    assert.ok(Math.abs(stats.critMult - .1 * mult) < 1e-12);
  }
  assert.equal(CHUNG_E_CRIT_CHANCE, .2);
  assert.equal(CHUNG_E_CRIT_DAMAGE, .1);
  assert.equal(crit.text(1), "+20% de crítico");
  assert.equal(critDamage.text(1), "+10% de daño crítico");
  assert.equal(critDamage.text(.5), "+5% de daño crítico");
  const stats = { critChance: .05, critMult: 1.6 };
  crit.apply(stats, 1); critDamage.apply(stats, 1);
  assert.ok(Math.abs(stats.critChance - .25) < 1e-12 && Math.abs(stats.critMult - 1.7) < 1e-12, "adds to what the character has");
});

test("the pet id is the monster id, the egg is its own item and the pet stands between the small pets and the player", () => {
  assert.equal(CHUNG_E_ID, "chung_e");
  const monsters = readFileSync(new URL("build/soul_linker-JI7_ZzFw.js", front), "utf8");
  assert.ok(monsters.includes('Q({id:"chung_e",name:"Chung E"'), "same id as the monster so the egg drops from it");
  assert.equal(CHUNG_E_EGG, 9151);
  assert.ok(!bundle.includes("Ft(\"x\",9151"));
  assert.equal(isChungEPet({ id: "chung_e" }), true);
  assert.equal(isChungEPet({ id: "maya" }), false);
  assert.equal(isChungEPet(undefined), false);
  const sheet = JSON.parse(readFileSync(new URL("assets/sprites/chung_e_pet.json", front), "utf8"));
  const tallest = Math.max(...sheet.actions.idle.dirs.flat().concat(sheet.actions.walk.dirs.flat()).map(i => sheet.frames[i][3]));
  const shown = tallest * CHUNG_E_PET.scale;
  assert.ok(shown > 45 && shown < 80, "about " + shown + " px against a player of about 88");
});

test("the sheet and egg are wired into the asset manifest, four directions each for standing and walking", () => {
  assert.equal(manifest.sprites.chung_e_pet, "sprites/chung_e_pet.json");
  assert.equal(manifest.items[CHUNG_E_EGG].name, "小青寵物蛋");
  assert.equal(manifest.items[CHUNG_E_EGG].icon, "items/9151.png");
  assert.ok(existsSync(new URL("assets/items/9151.png", front)));
  const monster = JSON.parse(readFileSync(new URL("assets/sprites/chung_e.json", front), "utf8"));
  const sheet = JSON.parse(readFileSync(new URL("assets/sprites/chung_e_pet.json", front), "utf8"));
  assert.equal(sheet.image, monster.image);
  assert.deepEqual(Object.keys(sheet.actions), ["idle", "walk"]);
  assert.deepEqual(sheet.actions.walk.dirs, monster.actions.walk.dirs);
  // The monster's own idle is a translucent 137 px apparition: a pet stands on a walk frame.
  assert.notDeepEqual(sheet.actions.idle.dirs, monster.actions.idle.dirs);
  for (const name of ["idle", "walk"]) {
    const dirs = sheet.actions[name].dirs;
    assert.equal(dirs.length, 8);
    assert.equal(new Set(dirs.map(d => d.join())).size, 4, "four distinct facings");
    for (const index of dirs.flat()) assert.ok(sheet.frames[index], "frame " + index);
  }
  sheet.actions.idle.dirs.forEach((dir, facing) => assert.equal(dir[0], sheet.actions.walk.dirs[facing][0], "stands on the walk pose"));
  assert.deepEqual(sheet.actions.walk.sounds, {});
});

test("every registered pet has a Taiwan name and none stays English in zh-TW", () => {
  const registered = [...bundle.matchAll(/Ft\("([a-z_]+)",/g)].map(m => m[1]);
  assert.ok(registered.length >= 28, "found the registry: " + registered.length);
  for (const id of [...registered, CHUNG_E_ID]) {
    assert.ok(PET_NAMES_ZH[id], id + " has a name");
    assert.doesNotMatch(PET_NAMES_ZH[id], /[A-Za-z]/, id);
  }
  assert.deepEqual(Object.entries({ poring: "波利", lunatic: "瘋兔", drops: "土波利", petite: "綠色畢帝特地龍", dark_snake_lord: "墨蛇君", chung_e: "小青", munak: "殭屍", smokie: "狸貓", whisper: "白幽靈", rocker: "搖滾蝗蟲" }).filter(([id, name]) => PET_NAMES_ZH[id] !== name), []);
});

test("other languages and unknown pets still go through the game's translator", () => {
  const translator = text => "tr:" + text;
  assert.equal(petDisplayName("poring", "Poring", translator, "zh-TW"), "波利");
  assert.equal(petDisplayName("poring", "Poring", translator, "en"), "tr:Poring");
  assert.equal(petDisplayName("poring", "Poring", translator, "ja"), "tr:Poring");
  assert.equal(petDisplayName("mystery", "Mystery", translator, "zh-TW"), "tr:Mystery");
  assert.equal(petDisplayName("mystery", undefined, translator, "es"), "tr:mystery");
  assert.ok(bundle.includes("petDisplayName(a,((e=Xe[a])==null?void 0:e.name)??a,d,Be.lang)"), "Aa uses it");
  assert.ok(bundle.includes("在龍之城燈籠祭擊敗墨蛇君，有 1% 基礎機率掉落寵物蛋。"));
});

test("the pet panel text is available in all five languages", () => {
  const text = (...parts) => { assert.equal(parts.length, 5); assert.ok(parts.every(Boolean)); return parts[2]; };
  assert.match(CHUNG_E_PET.hint(text), /小青/);
  const lines = CHUNG_E_PET.lines(text);
  for (const key of ["start", "hurt", "streak", "death"]) assert.equal(lines[key].length, 1);
});
