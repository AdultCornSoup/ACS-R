import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ERDI_NPC, ERDI_STAGE, ERDI_EGG, ERDI_TRIAL, ERDI_GUARD, ERDI_PET, ERDI_BONUSES, ERDI_SCRIPT, ERDI_MONSTER, ERDI_SKILLS,
  ERDI_HELL, ERDI_BACK, applyErdiPet, erdiPetText, erdiPetAllowed, erdiGuard, erdiBlocksHurt, erdiTrialHit, erdiHitHp, grantErdiClear,
  hasErdiTitle, mountErdi, erdiTick, erdiHellUnlocked, grantErdiHell, erdiBackVisible, erdiHellTaunt,
} from "../ro-survivors-frontend-2026-12-02/standalone-erdi.js";

const front = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const stats = () => ({ str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1, maxHpPct: 0, revives: 0, ext: {} });

test("兔二弟 stands just east of the fountain", () => {
  assert.deepEqual({ ...ERDI_NPC }, { id: "erdi", sheet: "npc_erdi", x: 280, y: 45, dir: 0 });
});

test("below Leal the pet gives one revive and the 2-per-2-minutes guard", () => {
  for (const mult of [.5, .75]) {
    const s = stats();
    applyErdiPet(s, mult);
    assert.equal(s.revives, 1);
    assert.equal(s.ext.erdiGuard, 1);
    assert.equal(s.str, 1);
    assert.equal(s.maxHpPct, 0);
    assert.match(erdiPetText(mult), /每 2 分鐘最多 2 次/);
  }
});

test("at Leal (MAX) the pet gives +20 all stats, +20% HP, two revives and the 60 s guard", () => {
  const s = stats();
  ERDI_BONUSES[0].apply(s, 1);
  for (const id of ["str", "agi", "vit", "int", "dex", "luk"]) assert.equal(s[id], 21);
  assert.equal(s.maxHpPct, .2);
  assert.equal(s.revives, 2);
  assert.equal(s.ext.erdiGuard, 2);
  const text = ERDI_BONUSES[0].text(1);
  for (const part of ["每 60 秒 1 次", "全屬性 +20", "最大 HP +20%", "滿血復活 2 次"]) assert.ok(text.includes(part), part);
});

test("the pet is left out of PvP fighters and only concerns erdi", () => {
  assert.equal(erdiPetAllowed({}, "erdi"), true);
  assert.equal(erdiPetAllowed({ pvpPets: { pets: {} } }, "erdi"), false);
  assert.equal(erdiPetAllowed({ pvpWeapon: { id: 1 } }, "erdi"), false);
  assert.equal(erdiPetAllowed({ pvpPets: { pets: {} } }, "poring"), true);
});

test("the pet egg can never drop and the pet is not secret, so it shows in the album", () => {
  assert.equal(ERDI_PET.canDrop({}, {}), false);
  assert.equal(ERDI_PET.secret, undefined);
  assert.equal(ERDI_EGG, 9152);
  assert.match(ERDI_PET.hint((es, en, zh) => zh), /兔二弟的試煉/);
  const manifest = JSON.parse(readFileSync(new URL("assets/manifest.json", front)));
  assert.equal(manifest.items[String(ERDI_EGG)].icon, "items/9152.png");
  for (const sheet of ["npc_erdi", "erdi", "erdi_pet"]) assert.equal(manifest.sprites[sheet], "sprites/" + sheet + ".json");
});

test("the pet sheet is half a player tall", () => {
  const sheet = JSON.parse(readFileSync(new URL("assets/sprites/erdi_pet.json", front)));
  const tallest = Math.max(...sheet.frames.map(frame => frame[3]));
  assert.ok(tallest <= 44, "pet frames are about 42 px (players are ~84-90 px)");
  assert.equal(sheet.actions.idle.dirs.length, 8);
  assert.equal(sheet.actions.walk.dirs.length, 8);
  assert.equal(ERDI_PET.scale, 1);
});

function guardGame(level, hp = 50) {
  const buffs = [];
  return {
    stats: { ext: { erdiGuard: level } }, hp, time: 0, stageId: "prontera",
    player: { x: 0, y: 0 }, addBuff: (...args) => buffs.push(args), buffs,
    addNumber(value) { if (typeof value !== "number") throw new Error("damage numbers only draw digits"); },
  };
}

test("lethal guard below Leal: twice per rolling 2 minutes, 1 HP and 2 s invincible", () => {
  const game = guardGame(1);
  assert.equal(erdiGuard(game, 10), 10, "non-lethal damage is untouched");
  assert.equal(erdiGuard(game, 80), 49);
  assert.deepEqual(game.buffs[0], ["immune", 1, ERDI_GUARD.invincible]);
  game.time = 30;
  assert.equal(erdiGuard(game, 80), 49);
  game.time = 60;
  assert.equal(erdiGuard(game, 80), 80, "third within 2 minutes is not stopped");
  game.time = 121;
  assert.equal(erdiGuard(game, 80), 49, "the first charge came back after 120 s");
});

test("lethal guard at Leal: once per 60 seconds", () => {
  const game = guardGame(2);
  assert.equal(erdiGuard(game, 99), 49);
  game.time = 59;
  assert.equal(erdiGuard(game, 99), 99);
  game.time = 60.5;
  assert.equal(erdiGuard(game, 99), 49);
});

test("no guard in the trial, in PvP or without the pet", () => {
  assert.equal(erdiGuard({ ...guardGame(2), stageId: ERDI_STAGE }, 99), 99);
  assert.equal(erdiGuard({ ...guardGame(2), pvp: {} }, 99), 99);
  assert.equal(erdiGuard(guardGame(0), 99), 99);
});

test("the pet trial now fails at 6 hits (was 10)", () => {
  assert.equal(ERDI_TRIAL.maxHits, 6);
  const state = { time: 0, hits: 0, safeUntil: 0, done: null };
  for (let i = 1; i <= 5; i++) { assert.equal(erdiTrialHit(state).fail, false); state.time += 1; }
  assert.equal(erdiTrialHit(state).fail, true, "the 6th hit fails");
});

test("trial: every engine hit is ignored; the fail is counted in hits", () => {
  assert.equal(erdiBlocksHurt({ stageId: ERDI_STAGE }), true);
  assert.equal(erdiBlocksHurt({ stageId: "prontera" }), false);
  const state = { time: 0, hits: 0, safeUntil: 0, done: null };
  for (let i = 1; i < ERDI_TRIAL.maxHits; i++) {
    const hit = erdiTrialHit(state);
    assert.equal(hit.hits, i);
    assert.equal(hit.fail, false);
    assert.equal(erdiTrialHit(state), null, "short invulnerability after a hit");
    state.time += 1;
  }
  assert.equal(erdiTrialHit(state).fail, true);
  assert.equal(state.done, "fail");
  assert.equal(erdiTrialHit(state), null);
});

test("a trial hit takes 10% max HP and never kills, whatever the HP", () => {
  assert.equal(erdiHitHp(100, 100), 90);
  assert.equal(erdiHitHp(5, 100), 1);
  assert.equal(erdiHitHp(1, 100000), 1);
});

test("trial stage: no waves, 二弟 is invincible and has no contact damage", () => {
  assert.equal(ERDI_SCRIPT.waves[0].maxAlive, 0);
  assert.equal(ERDI_SCRIPT.charExp, 0);
  assert.equal(ERDI_MONSTER.damage, 0);
  assert.equal(ERDI_MONSTER.exp, 0);
  assert.equal(ERDI_SKILLS.length, 5);
});

test("rewards: title every clear, egg and pet only on a character's first clear", () => {
  const character = {}, pets = { pets: { poring: { intimacy: 300, at: 1 } } };
  assert.deepEqual(grantErdiClear(character, pets, 1000), { first: true, hatched: true });
  assert.ok(hasErdiTitle(character));
  assert.deepEqual(pets.pets.erdi, { intimacy: 250, at: 1000 });
  assert.deepEqual(pets.pets.poring, { intimacy: 300, at: 1 });
  pets.pets.erdi.intimacy = 900;
  assert.deepEqual(grantErdiClear(character, pets, 2000), { first: false, hatched: false });
  assert.equal(pets.pets.erdi.intimacy, 900, "a second clear never resets intimacy");
  assert.deepEqual(character.erdiBro, { at: 1000, last: 2000, clears: 2 });
  // Another character whose account already has the pet: the egg flag is set, no reset.
  const other = {};
  assert.deepEqual(grantErdiClear(other, pets, 3000), { first: true, hatched: false });
  assert.equal(pets.pets.erdi.intimacy, 900);
});

test("the plaza dialog offers 取消 / 地獄試煉 / 確定; 取消 closes, 確定 launches the trial", () => {
  const npcs = [];
  const dialogs = [];
  let launched = 0;
  const lobby = { npcs, addNpc: (id, sheet, name, action, x, y, dir, onTalk) => npcs.push({ id, sheet, name, action, x, y, dir, onTalk }) };
  const character = { id: "c1" };
  let dropped = 0;
  const handle = mountErdi({ lobby, showDialog: (title, html, buttons) => dialogs.push({ title, html, buttons }),
    getCharacter: () => character, saveCharacter() {}, launch: () => { launched++; },
    pendingRun: () => ({ stage: ERDI_STAGE }), dropRun: () => { dropped++; } });
  assert.equal(dropped, 1, "an interrupted trial save is dropped, never resumed");
  assert.equal(npcs[0].name, "兔二弟");
  assert.equal(npcs[0].sheet, "npc_erdi");
  npcs[0].onTalk();
  const d = dialogs[0];
  assert.match(d.html, /總有刁民想害朕! 如果你能通過我的考驗二弟我就承認你是個BRO!/);
  assert.deepEqual(d.buttons.map(b => b.label), ["取消", "🔒 地獄試煉", "確定"]);
  assert.match(d.html, /被技能擊中 6 次即失敗/);
  assert.match(d.html, /data-erdi-hell="locked"/);
  assert.equal(d.buttons[0].run, undefined);
  d.buttons[2].run();
  assert.equal(launched, 1);
  assert.equal(erdiPetAllowed({}, "erdi"), false, "pet effects are off while the trial runs");
  character.erdiBro = { at: 1, last: 1, clears: 1 };
  handle.open();
  assert.match(dialogs[1].html, /二弟認可的BRO/);
  // Back on the plaza the pet works again.
  mountErdi({ lobby: { npcs: [], addNpc() {} }, showDialog() {}, getCharacter: () => character, saveCharacter() {} });
  assert.equal(erdiPetAllowed({}, "erdi"), true);
});

test("hell trial: locked until the pet trial is cleared, then launches in hell mode", () => {
  const npcs = [], dialogs = [];
  let launched = 0;
  const lobby = { npcs, addNpc: (id, sheet, name, action, x, y, dir, onTalk) => npcs.push({ id, sheet, name, action, x, y, dir, onTalk }) };
  const character = { id: "c2" };
  const handle = mountErdi({ lobby, showDialog: (title, html, buttons) => dialogs.push({ title, html, buttons }),
    getCharacter: () => character, saveCharacter() {}, launch: () => { launched++; } });
  assert.equal(erdiHellUnlocked(character), false);
  handle.open();
  dialogs.at(-1).buttons[1].run();                      // 🔒 地獄試煉
  assert.match(dialogs.at(-1).html, /data-erdi-hell="locked"/);
  assert.match(dialogs.at(-1).html, /先通過朕的普通試煉/);
  assert.deepEqual(dialogs.at(-1).buttons.map(b => b.label), ["返回"]);
  handle.begin(true);
  assert.equal(launched, 0, "begin(true) refuses while locked");
  character.erdiBro = { at: 1, last: 1, clears: 1 };
  assert.equal(erdiHellUnlocked(character), true);
  handle.open();
  assert.equal(dialogs.at(-1).buttons[1].label, "🔥 地獄試煉");
  assert.match(dialogs.at(-1).html, /data-erdi-hell="open"/);
  dialogs.at(-1).buttons[1].run();
  const ask = dialogs.at(-1);
  assert.match(ask.html, /只要被朕碰到一下就出局/);
  assert.deepEqual(ask.buttons.map(b => b.label), ["取消", "🔥 挑戰"]);
  ask.buttons[1].run();
  assert.equal(launched, 1);
  mountErdi({ lobby: { npcs: [], addNpc() {} }, showDialog() {}, getCharacter: () => character, saveCharacter() {} });
});

test("hell rewards: the clear is logged every time, the weapon is lent once per character", () => {
  const character = { id: "c3", inventory: [{ uid: "x", itemId: 1101 }] };
  let made = 0;
  const make = c => ({ uid: "enma" + (++made), itemId: 1199, owner: c.id });
  const first = grantErdiHell(character, make, 1000);
  assert.equal(first.weapon, true);
  assert.equal(character.inventory.length, 2);
  assert.deepEqual(character.inventory[1], { uid: "enma1", itemId: 1199, owner: "c3" });
  assert.equal(character.erdiEnma, 1000);
  const again = grantErdiHell(character, make, 2000);
  assert.equal(again.weapon, false);
  assert.equal(character.inventory.length, 2, "no second weapon");
  assert.deepEqual(character.erdiHell, { at: 1000, last: 2000, clears: 2 });
  assert.equal(made, 1);
});

test("the back view shows only when the camera looks at him from behind", () => {
  assert.equal(erdiBackVisible(0), false);
  assert.equal(erdiBackVisible(Math.PI / 2), false, "a side view keeps the front art");
  assert.equal(erdiBackVisible(Math.PI), true);
  assert.equal(erdiBackVisible(-Math.PI * .9), true);
  assert.equal(erdiBackVisible(3 * Math.PI), true, "full turns wrap");
  const at = deg => deg * Math.PI / 180;
  assert.equal(erdiBackVisible(at(90), false), false);
  assert.equal(erdiBackVisible(at(90), true), true, "hysteresis: stays on the back between 80° and 100°");
  assert.equal(erdiBackVisible(at(75), true), false);
  const sheet = JSON.parse(readFileSync(new URL("assets/sprites/npc_erdi.json", front)));
  assert.deepEqual(sheet.actions[ERDI_BACK.action].dirs, Array.from({ length: 8 }, () => [1]));
  assert.deepEqual(sheet.actions.idle.dirs, Array.from({ length: 8 }, () => [0]), "the engine's actions keep the front frame");
  const [front0, back] = sheet.frames;
  assert.ok(Math.abs(front0[2] - back[2]) <= 2 && Math.abs(front0[3] - back[3]) <= 2, "same size as the lying sprite");
  assert.ok(Math.abs(front0[4] - back[4]) <= 1 && Math.abs(front0[5] - back[5]) <= 1, "same anchor on the flower bed");
});

// A tiny DOM for the trial HUD (one element with a few spans).
function fakeDocument() {
  const elements = new Map();
  const node = () => {
    const parts = new Map();
    const el = { style: {}, dataset: {}, textContent: "", innerHTML: "",
      querySelector: sel => parts.get(sel) ?? (parts.set(sel, node()), parts.get(sel)),
      remove: () => { if (el.id) elements.delete(el.id); } };
    return el;
  };
  return { createElement: () => node(), getElementById: id => elements.get(id) ?? null,
    body: { append: el => elements.set(el.id, el) } };
}

// A small battle double for the trial: enough of the engine for erdiTick.
function trialGame() {
  globalThis.document ??= fakeDocument();
  const announces = [], scheduled = [];
  const boss = { x: 0, y: -190, maxHp: 1e9, hp: 1e9, setState() {}, reskin() {}, view: { position: { set() {} } } };
  const game = {
    stageId: ERDI_STAGE, state: "playing", time: 0, hp: 1000, stats: { maxHp: 1000 }, player: { x: 0, y: 0 },
    events: { onAnnounce: text => announces.push(text) }, bossBrains: new Set(),
    spawnBoss: (id, x, y) => Object.assign(boss, { x, y }),
    schedule: (delay, fn) => scheduled.push({ at: game.time + delay, fn }),
    groundWarning() {}, addFx() {}, addNumber() {}, shake() {},
  };
  return { game, boss, announces };
}

test("hell trial: the first touch fails at once and 二弟 taunts", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const dialogs = [];
  const character = { id: "c4", erdiBro: { at: 1, last: 1, clears: 1 } };
  let ended = 0;
  const handle = mountErdi({ lobby: { npcs: [], addNpc() {} }, showDialog: (title, html, buttons) => dialogs.push({ title, html, buttons }),
    getCharacter: () => character, saveCharacter() {}, launch() {}, endBattle: () => { ended++; } });
  handle.begin(true);
  const { game, boss, announces } = trialGame();
  erdiTick(game, 1 / 60);
  assert.equal(game.erdi.hell, true);
  assert.equal(game.erdi.maxHits, ERDI_HELL.maxHits);
  assert.match(announces[0], /地獄試煉/);
  game.player.x = boss.x + 10; game.player.y = boss.y;  // walk into him
  erdiTick(game, 1 / 60);
  assert.equal(game.erdi.done, "fail");
  assert.equal(game.erdi.hits, 1);
  assert.ok(announces.some(text => text.includes(erdiHellTaunt())));
  t.mock.timers.tick(ERDI_TRIAL.exitDelay + 10);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ended, 1);
  assert.match(dialogs.at(-1).html, /data-erdi-result="hell-fail"/);
  assert.match(dialogs.at(-1).html, /連朕的一根兔毛都躲不掉/);
  assert.equal(character.erdiEnma, undefined);
});

test("hell trial: lasting untouched lends the weapon once, with 二弟's line", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const dialogs = [];
  const character = { id: "c5", erdiBro: { at: 1, last: 1, clears: 1 }, inventory: [] };
  let saved = 0;
  const handle = mountErdi({ lobby: { npcs: [], addNpc() {} }, showDialog: (title, html, buttons) => dialogs.push({ title, html, buttons }),
    getCharacter: () => character, saveCharacter() { saved++; }, launch() {}, endBattle() {},
    makeEnma: c => ({ uid: "e1", itemId: 1199, owner: c.id }), enmaName: () => "二弟的閻魔刀" });
  handle.begin(true);
  const { game, announces } = trialGame();
  game.player.x = 5000; // far away: nothing he casts (scheduled, never run here) reaches
  for (let i = 0; i < ERDI_HELL.seconds * 10 + 5; i++) { game.time += .1; erdiTick(game, .1); }
  assert.equal(game.erdi.done, "clear");
  assert.equal(saved, 1);
  assert.deepEqual(character.inventory, [{ uid: "e1", itemId: 1199, owner: "c5" }]);
  assert.ok(announces.some(text => text.includes("不愧是BRO看來你需要更多的POWER就把這把神器借你用用吧")));
  t.mock.timers.tick(ERDI_TRIAL.exitDelay + 10);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(dialogs.at(-1).html, /data-erdi-result="hell-clear"/);
  assert.match(dialogs.at(-1).html, /不愧是BRO看來你需要更多的POWER就把這把神器借你用用吧/);
  assert.match(dialogs.at(-1).html, /二弟的閻魔刀/);
  assert.equal(character.erdiBro.clears, 1, "the pet trial's rewards are untouched");
});

test("erdiTick does nothing outside the trial stage", () => {
  const game = { stageId: "prontera" };
  erdiTick(game, 1 / 60);
  assert.equal(game.erdi, undefined);
});

test("the bundle wires the hooks in place", () => {
  const bundle = readFileSync(new URL("build/main-B5fPZH1M.js", front), "utf8");
  for (const needle of [
    'from "../standalone-erdi.js"',
    'Ft("erdi",ERDI_EGG,void 0,ERDI_BONUSES,void 0,ERDI_PET)',
    "if(erdiBlocksHurt(this))return;",
    "l = erdiGuard(this,l);\n    this.hp -= l;",
    "this.stageId===ERDI_STAGE&&erdiTick(this,e,",
    "if(m&&erdiPetAllowed(a,m))for(const v of F5(",
    "mountErdi({lobby:ce,",
  ]) assert.equal(bundle.split(needle).length, 2, needle);
});
