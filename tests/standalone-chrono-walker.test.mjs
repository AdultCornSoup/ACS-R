import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  CHRONO_JOB, CHRONO_MOON, CHRONO_PAW, CHRONO_SWORD_BODY, MOON,
  chronoBody, chronoSlowFactor, inChronoSector, registerChronoSkills,
} from "../ro-survivors-frontend-2026-12-02/standalone-chrono-walker.js";
const root = new URL("../ro-survivors-frontend-2026-12-02/assets/", import.meta.url);
const json = file => JSON.parse(readFileSync(new URL(file, root)));
const enemy = (x, y, extras = {}) => ({ x, y, def: {}, ...extras });
function setup(type = "검") {
  const registry = {};
  class Weapon {
    constructor(id) { this.id = id; }
    power() { return 2; }
    mod() { return { dmg: 0 }; }
  }
  registerChronoSkills(registry, Weapon, {});
  const hits = [], queue = [], enemies = [];
  const game = {
    state: "playing", classDef: { id: CHRONO_JOB }, time: 0, loadout: { weapon: { wtype: type } },
    player: { x: 0, y: 0, facingX: 1, facingY: 0, sprite: {
      play(action) { this.action = action; },
    } },
    fxRoom: () => false,
    enemiesInRadius: () => enemies,
    damageEnemy(target, damage, effects) { hits.push({target, damage, effects, time: this.time}); },
    schedule(delay, callback) { queue.push({ at: this.time + delay, callback }); },
  };
  function advance(to) {
    while (queue.some(e => e.at <= to + 1e-9)) {
      queue.sort((a, b) => a.at - b.at);
      const { at, callback } = queue.shift();
      game.time = at;
      callback();
    }
    game.time = to;
  }
  return { game, hits, enemies, advance, paw: registry[CHRONO_PAW].create(), moon: registry[CHRONO_MOON].create() };
}
test("the registered sword sheet uses the trial frames and inserts only a 100 ms hold", () => {
  const { characters, icons } = json("manifest.json");
  assert.equal(chronoBody("단검"), CHRONO_JOB);
  assert.equal(chronoBody("검"), CHRONO_SWORD_BODY);
  assert.equal(chronoBody("양손검"), CHRONO_SWORD_BODY);
  for (const id of [CHRONO_PAW, CHRONO_MOON]) assert.ok(readFileSync(new URL(icons[id], root)).length > 0);
  const sword = json(characters.bodies[CHRONO_SWORD_BODY].m.json);
  assert.equal(characters.bodies[CHRONO_SWORD_BODY].f.json, characters.bodies[CHRONO_SWORD_BODY].m.json);
  const motion = sword.actions.chrono_moon_cast;
  assert.equal(motion.delay, 100);
  motion.dirs.forEach((frames, i) => {
    assert.equal(frames.length, 10);
    assert.deepEqual(frames.slice(0, 5), sword.actions.attack2.dirs[i].slice(0, 5));
    assert.deepEqual(frames[5], frames[4]);
    assert.deepEqual(frames[6], sword.actions.attack2.dirs[i][5]);
    assert.equal((6 - 2) * motion.delay, MOON.delay * 1000);
  });
});
test("the 240-degree sector includes its edges and leaves the rear 120 degrees open", () => {
  const { halfAngle, radius } = MOON;
  const inside = (angle, distance = radius) =>
    inChronoSector({x: 0,y: 0}, 0, radius, halfAngle,
      {x: Math.cos(angle) * distance, y: Math.sin(angle) * distance});
  assert.ok(inside(halfAngle) && inside(-halfAngle) && inside(Math.PI / 2));
  assert.ok(!inside(halfAngle + .001) && !inside(Math.PI));
  assert.ok(!inside(0, radius + 1));
});
test("the first crescent only slows normal enemies; the second tests the original sector once", () => {
  const { game, hits, enemies, advance, moon } = setup();
  const boss = enemy(130, 10, { def: { boss: true } });
  const inside = enemy(90, 20);
  const later = enemy(-100, 0);
  const leave = enemy(50, 30);
  const wall = enemy(100, 100);
  const far = enemy(221, 0);
  const elite = enemy(100, -70, { elite: true });
  game.walk = { lineClear: (...[, , , y]) => y !== 100 };
  enemies.push(boss, inside, later, leave, wall, far, elite, inside);
  assert.ok(moon.fire(game));
  assert.equal(game.player.sprite.action, "chrono_moon_cast");
  advance(.2);
  assert.equal(hits.length, 0);
  assert.equal(chronoSlowFactor(inside, .3), .65);
  assert.equal(chronoSlowFactor(boss, .3), 1);
  assert.equal(chronoSlowFactor(elite, .3), 1);
  assert.equal(chronoSlowFactor(wall, .3), 1);
  game.player.x = -130;
  game.player.facingX = -1;
  later.x = 190;
  leave.x = 300;
  advance(.59);
  assert.equal(hits.length, 0);
  advance(.600001);
  assert.deepEqual(hits.map(h => h.target), [boss, inside, later, elite]);
  assert.ok(hits.every(h => Math.abs(h.damage - 97.2) < 1e-8 && h.effects.fromX === 0));
  assert.equal(chronoSlowFactor(inside, .61), 1);
});
test("the paw hits only the closest enemy; actual sword category gates the moon", () => {
  const { game, hits, enemies, advance, moon, paw } = setup("단검");
  enemies.push(enemy(30, 5), enemy(20, 1), enemy(-10, 0), enemy(61, 0));
  assert.equal(moon.fire(game), false);
  assert.equal(hits.length, 0);
  assert.ok(paw.fire(game));
  advance(.2);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].target, enemies[1]);
  assert.equal(hits[0].damage, 72);
  assert.equal(hits[0].effects.src, CHRONO_PAW);
});
test("a defeated caster cannot resolve the second crescent", () => {
  const { game, hits, enemies, advance, moon } = setup("양손검");
  enemies.push(enemy(30, 0));
  assert.ok(moon.fire(game));
  advance(.3);
  game.player.dead = true;
  advance(.65);
  assert.equal(hits.length, 0);
});
