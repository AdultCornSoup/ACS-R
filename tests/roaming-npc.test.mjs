import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { TOWER_BEAR, createRoamer, mountRoamingNpc, screenDirection } from "../ro-survivors-frontend-2026-12-02/standalone-roaming-npc.js";

const assets = new URL("../ro-survivors-frontend-2026-12-02/assets/", import.meta.url);
const json = async name => JSON.parse(await readFile(new URL(name, assets), "utf8"));
const HOME = { x: -652, y: 408 };
const seeded = seed => () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32;

test("directions follow the sheet rows and turn with the camera", () => {
  const around = [[0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1]];
  assert.deepEqual(around.map(([x, y]) => screenDirection(x, y)), [0, 1, 2, 3, 4, 5, 6, 7]);
  // Camera half way round: a bear running south is seen from behind.
  assert.equal(screenDirection(0, 1, Math.PI), 4);
  assert.equal(screenDirection(0, 1, Math.PI / 2), 2);
});

test("the tower keeper roams inside its range, on free ground only", async () => {
  const map = await json("maps/prontera_plaza/map.json"), walk = await readFile(new URL("maps/prontera_plaza/walk.bin", assets));
  const { w } = map.collision, cell = map.width * 64 / w, middle = map.width * 32;
  const free = (x, y) => walk[Math.floor((middle + y) / cell) * w + Math.floor((middle + x) / cell)] === 1;
  for (const seed of [1, 2, 3]) {
    const bear = createRoamer({ home: HOME, free, random: seeded(seed) });
    let ran = 0, stood = 0, far = 0;
    for (let i = 0; i < 60 * 120; i++) {
      const { x, y } = bear;
      bear.update(1 / 60, null);
      assert.ok(Math.hypot(bear.x - HOME.x, bear.y - HOME.y) <= TOWER_BEAR.radius + 1e-6);
      assert.ok(free(bear.x, bear.y), `${bear.x}, ${bear.y}`);
      assert.ok(Math.hypot(bear.x - x, bear.y - y) <= TOWER_BEAR.speed / 60 + 1e-6);
      bear.running ? ran++ : stood++;
      far = Math.max(far, Math.hypot(bear.x - HOME.x, bear.y - HOME.y));
    }
    assert.ok(ran > 60 * 30 && stood > 60 * 10 && far > 80, `${ran} ${stood} ${far}`);
  }
});

test("the bear stands still for a talk, greets a player once, then runs on", () => {
  const bear = createRoamer({ home: HOME, free: () => true, random: seeded(5) });
  const player = { x: HOME.x + 400, y: HOME.y };
  for (let i = 0; i < 600; i++) bear.update(1 / 60, player, true);
  assert.deepEqual([bear.x, bear.y, bear.running], [HOME.x, HOME.y, false]);
  assert.equal(screenDirection(bear.facing.x, bear.facing.y), 6);

  player.x = HOME.x + 90;
  const moved = seconds => { let any = false; for (let i = 0; i < seconds * 60; i++) any = bear.update(1 / 60, player).running || any; return any; };
  assert.equal(moved(TOWER_BEAR.greetSeconds - .5), false);
  assert.equal(moved(8), true);
});

test("the sheets have a full eight-way run and the lobby drives it", async () => {
  const sheet = await json("sprites/npc_tower.json"), run = await json("sprites/tower_bear_run.json");
  assert.deepEqual(run.actions.walk.dirs.map(d => d.length), Array(8).fill(8));
  assert.deepEqual(sheet.actions.idle.dirs.map(d => d.length), Array(8).fill(2));
  class Sprite { constructor(of) { this.sheet = of; } dir = 7; visible = true; play() {} update() {} }
  const sprite = new Sprite(sheet), runSheet = { ...run, loaded: false, load() { this.asked = true; } };
  const npc = { id: "tower", x: HOME.x, y: HOME.y, view: { children: [{}, sprite], addChild(child) { this.children.push(child); }, position: { set(x, y) { this.x = x; this.y = y; } } } };
  const lobby = { npcs: [npc], player: { x: 0, y: 0 }, inPlaza: (x, y) => [x, y], menuOpen: () => false };
  mountRoamingNpc({ lobby, id: "tower", runSheet, random: seeded(9) });
  for (let i = 0; i < 600; i++) npc.avatar.update(1 / 60, 0, 0);
  assert.deepEqual([runSheet.asked, npc.x, npc.y, sprite.visible], [true, HOME.x, HOME.y, true], "waits for the run sheet");
  runSheet.loaded = true;
  const shown = new Set();
  for (let i = 0; i < 600; i++) {
    npc.avatar.update(1 / 60, 0, 0);
    const visible = npc.view.children.filter(child => child.visible);
    assert.equal(visible.length, 1);
    shown.add(visible[0].sheet);
  }
  assert.equal(shown.size, 2);
  assert.deepEqual([npc.view.position.x, npc.view.position.y, npc.view.zIndex], [npc.x, npc.y, npc.y]);
  assert.equal(mountRoamingNpc({ lobby: { ...lobby, npcs: [] }, id: "tower" }), null);
});
