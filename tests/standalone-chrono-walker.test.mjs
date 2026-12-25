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

import {
  CHRONO_KEYS, CHRONO_TREES, CHRONO_SWEEP, CHRONO_GUARD, CHRONO_FIELD, CHRONO_WHEEL, CHRONO_CHIME,
  chronoLoadout, chronoRanks, registerChronoTalents,
} from "../ro-survivors-frontend-2026-12-02/standalone-chrono-talents.js";
import {
  chronoLeaveMark, chronoFieldSlow, chronoOutgoing, tickChronoCombat, clearChronoCombat,
} from "../ro-survivors-frontend-2026-12-02/standalone-chrono-combat.js";

function full(type="검",ranks={}) {
  const s=setup(type);
  const registry={};
  class Native {
    constructor(id) { this.id=id;this.casts=0; }
    mod(){return {dmg:0};}
    power(){return 1;}
    finalCooldown(){return this.cdBase??this.cooldown();}
  }
  registerChronoSkills(registry,Native,{});
  const g=s.game;
  g.weapons=Object.values(registry).map(info=>info.create());
  g.loadout.chronoRanks=ranks;
  const buff={};g.addBuff=(key,val,time)=>buff[key]={val,time};
  return {...s,buff,weapon:id=>g.weapons.find(w=>w.id===id)};
}
test("every tree node has rank metadata, approved icon, and valid native prerequisite", () => {
  assert.equal(CHRONO_KEYS.length,37);
  assert.deepEqual(CHRONO_TREES.map(t=>t.rows.flat().length),[10,10,10,7]);
  const icons=json("manifest.json").icons;
  for(const node of CHRONO_KEYS) {
    assert.ok(readFileSync(new URL(icons[node.icon],root)).length);
    assert.ok(node.desc(1));
    for(const key of node.req)assert.ok(CHRONO_KEYS.some(n=>n.key===key&&n.branch===node.branch&&n.row<=node.row));
  }
  registerChronoTalents((job,tree)=>{
    assert.equal(job,CHRONO_JOB);
    for(let i=0;i<3;i++)assert.equal(new Set(tree[i].talents.filter(n=>n.row===4).map(n=>n.spec.path)).size,2);
  });
  const learned=Object.fromEntries(CHRONO_KEYS.filter(n=>n.skill).map(n=>[n.id,1]));
  const order=[CHRONO_MOON,CHRONO_SWEEP,CHRONO_GUARD,CHRONO_FIELD,CHRONO_WHEEL,CHRONO_CHIME];
  assert.deepEqual(chronoLoadout(order,learned,"검"),[CHRONO_PAW,...order.slice(0,3)]);
  assert.deepEqual(chronoLoadout(order,learned),[CHRONO_PAW,...order.slice(1,4)]);
  assert.deepEqual(chronoLoadout([CHRONO_MOON],{},"검"),[CHRONO_PAW]);
  assert.equal(chronoRanks({"chrono_walker_1.0.mark":200}).mark,5);
});
test("sweep reaches both sides but is one immediate hit; guard requires three nearby enemies",()=>{
  const {game,weapon,enemies,hits,buff}=full("검",{sweep_arc:4,guard_time:4});
  enemies.push(enemy(53,0),enemy(-7,45),enemy(-7,-45),enemy(-20,0),enemy(73,0));
  assert.ok(weapon(CHRONO_SWEEP).fire(game));
  assert.deepEqual(hits.map(h=>h.target),enemies.slice(0,3));
  assert.ok(hits.every(hit=>hit.effects.src===CHRONO_SWEEP&&Math.abs(hit.damage-30.6)<1e-8));
  assert.ok(weapon(CHRONO_GUARD).fire(game));
  assert.deepEqual(buff.chronoGuard,{val:.2,time:1.4});
  enemies.splice(1);
  assert.equal(weapon(CHRONO_GUARD).fire(game),false);
});
test("mark arms and persists without overwriting, its circle affects newcomers and ignores bosses",()=>{
  const {game,weapon,enemies}=full("검",{mark:5,linger:1,field_area:4,field_life:3,field_cd:3});
  const normal=enemy(0,0),boss=enemy(14,0,{def:{boss:true}});
  enemies.push(normal,boss);
  chronoLeaveMark(game,{x:0,y:0});game.time=.3;
  chronoLeaveMark(game,{x:300,y:0});
  assert.equal(weapon(CHRONO_FIELD).fire(game),false);
  game.time=.4;
  const field=weapon(CHRONO_FIELD);
  assert.ok(field.fire(game));
  assert.equal(field.finalCooldown(game),3.25);
  assert.equal(chronoFieldSlow(normal,.5),.65);
  assert.equal(chronoFieldSlow(boss,.5),1);
  const late=enemy(63,0);
  enemies.push(late);
  tickChronoCombat(game,1/60);
  assert.equal(chronoFieldSlow(late,1),.8);
  late.x=69;
  assert.equal(chronoFieldSlow(late,1),1);
  clearChronoCombat(game);
  assert.equal(chronoFieldSlow(normal,3),1);
});
test("returning blade hits each leg once and return can deal more than the outward hit",()=>{
  const {game,weapon,enemies,hits}=full("검",{reach:5,wheel_first:1,wheel_damage:5});
  const target=enemy(90,0);enemies.push(target,target);
  const wheel=weapon(CHRONO_WHEEL);
  assert.ok(wheel.fire(game));
  assert.equal(wheel.fire(game),false);
  for(let i=0;i<90;i++){game.time+=1/60;tickChronoCombat(game,1/60);}
  assert.deepEqual(hits.map(h=>Math.round(h.damage*10)/10),[18,58.5]);
  assert.ok(wheel.aim(game));
});
test("three-beat chime holds full charge; an isolated target gets one hit and team guard",()=>{
  const {game,weapon,enemies,hits,buff}=full("검",{pace:5,chime_damage:5,chime_single:1,chime_guard:1,undertone:3});
  const enemy1=enemy(104,0);
  enemies.push(enemy1);
  const chime=weapon(CHRONO_CHIME);
  for(let i=0;i<150;i++){game.time+=1/60;chime.step(1/60,game);}
  assert.equal(hits.length,0);
  enemy1.x=85;
  chime.step(1/60,game);
  assert.equal(hits.length,1);
  assert.equal(hits[0].damage,65.25);
  assert.deepEqual(buff.chronoToneGuard,{val:.1,time:1});
  assert.equal(chronoOutgoing(enemy1,game.time),.09);
  assert.equal(chronoOutgoing(enemy1,game.time+2),0);
});
