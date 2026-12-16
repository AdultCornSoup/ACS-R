import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  ERDI_SKILL, erdiSkillLevel, erdiSkillCooldown, erdiSkillReady, erdiSkillLeft, castErdiSkill, releaseErdiSlows,
  erdiSkillName, erdiSkillText, erdiRoarBuffInfo, erdiSkillLabel, erdiButtonSpot, setErdiSkillText,
} from "../ro-survivors-frontend-2026-12-02/standalone-erdi-skill.js";
import { ERDI_STAGE, ERDI_ROAR_BUFF, erdiGuard, erdiRoarDamage, erdiPetText } from "../ro-survivors-frontend-2026-12-02/standalone-erdi.js";

const front = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const bundle = readFileSync(new URL("build/main-B5fPZH1M.js", front), "utf8");

function enemy(x, y, boss = false) {
  return { x, y, kx: 0, ky: 0, dead: false, speedMult: 1, stunUntil: 0, def: { id: boss ? "eclipse" : "poring", boss: boss ? "mini" : undefined, radius: 10 } };
}

// A battle with just what the skill touches; applyStatus copies the real
// rules (bosses are never stunned or pushed, stunned enemies are not pushed).
function battle({ guard = 2, enemies = [], ...rest } = {}) {
  const buffs = new Map();
  const game = {
    time: 10, state: "playing", stageId: "prontera", hp: 500, player: { x: 0, y: 0, dead: false },
    stats: { ext: guard ? { erdiGuard: guard } : {} }, enemies, buffs, said: [], fx: [],
    enemiesInRadius(x, y, r) { return enemies.filter(e => Math.hypot(e.x - x, e.y - y) <= r + 40); },
    applyStatus(e, s) {
      const boss = !!e.def.boss;
      if (s.stun && !boss) e.stunUntil = Math.max(e.stunUntil, this.time + s.stun);
      if (s.knock && !boss && !(e.stunUntil > this.time)) {
        const d = Math.hypot(e.x - s.fromX, e.y - s.fromY) || 1;
        e.kx += (e.x - s.fromX) / d * s.knock * 3; e.ky += (e.y - s.fromY) / d * s.knock * 3;
      }
    },
    addBuff(id, value, seconds, skill) { buffs.set(id, { value, until: this.time + seconds, total: seconds, skill }); },
    buffValue(id) { const b = buffs.get(id); return b && b.until > this.time ? b.value : 0; },
    addFx(f) { this.fx.push(f); }, shake() {},
    petTalk: { off: false, say(lines, emote) { game.said.push([lines[0], emote]); } },
    ...rest,
  };
  return game;
}

test("the skill: radius 200, 1.5 s stun, 30% boss slow, 30% guard for 4 s, 45 s at Leal and 60 s below", () => {
  assert.equal(ERDI_SKILL.radius, 200);
  assert.equal(ERDI_SKILL.stun, 1.5);
  assert.equal(ERDI_SKILL.bossSlow, .3);
  assert.equal(ERDI_SKILL.slowTime, 1.5);
  assert.equal(ERDI_SKILL.reduction, .3);
  assert.equal(ERDI_SKILL.guardTime, 4);
  assert.equal(erdiSkillCooldown(2), 45);
  assert.equal(erdiSkillCooldown(1), 60);
  // Q / E turn the battle camera, so the skill is on R.
  assert.match(bundle, /this\.keys\.has\("q"\)\?1:0\)-\(this\.keys\.has\("e"\)/);
  assert.equal(ERDI_SKILL.key, "r");
});

test("only with the erdi pet out, and never in the trial, PvP or as a party replica", () => {
  assert.equal(erdiSkillLevel(battle()), 2);
  assert.equal(erdiSkillLevel(battle({ guard: 1 })), 1);
  assert.equal(erdiSkillLevel(battle({ guard: 0 })), 0);
  assert.equal(erdiSkillLevel(battle({ stageId: ERDI_STAGE })), 0);
  assert.equal(erdiSkillLevel(battle({ pvp: {} })), 0);
  assert.equal(erdiSkillLevel(battle({ standaloneParty: { room: { pvpRules: "duel" } } })), 0);
  assert.equal(erdiSkillLevel(battle({ coop: { replica: true } })), 0);
  assert.equal(castErdiSkill(battle({ stageId: ERDI_STAGE })), null);
});

test("a cast knocks back and stuns nearby enemies, slows bosses instead and deals no damage", () => {
  const near = [enemy(60, 0), enemy(0, -120), enemy(-150, 90)];
  const far = enemy(400, 0), boss = enemy(0, 150, true);
  const hp = [...near, far, boss].map(e => (e.hp = 1000));
  const game = battle({ enemies: [...near, far, boss] });
  const out = castErdiSkill(game, { strFx: id => ({ id }) });
  assert.deepEqual({ stunned: out.stunned, slowed: out.slowed, cooldown: out.cooldown }, { stunned: 3, slowed: 1, cooldown: 45 });
  for (const e of near) {
    assert.equal(e.stunUntil, game.time + 1.5);
    assert.ok(Math.hypot(e.kx, e.ky) > 900, "pushed away");
    assert.ok(e.kx * e.x >= 0 && e.ky * e.y >= 0, "away from the player");
  }
  assert.equal(far.stunUntil, 0);
  assert.equal(far.kx, 0);
  assert.equal(boss.stunUntil, 0);
  assert.equal(boss.kx, 0);
  assert.equal(boss.speedMult, .7);
  assert.deepEqual([...near, far, boss].map(e => e.hp), hp);
  assert.equal(game.fx[0].id, "str_dust");
  assert.deepEqual(game.said, [["總有刁民想害朕！", 5]]);
  // the boss slow ends after 1.5 s
  game.time += 1.4; releaseErdiSlows(game); assert.equal(boss.speedMult, .7);
  game.time += .2; releaseErdiSlows(game); assert.ok(Math.abs(boss.speedMult - 1) < 1e-9);
});

test("the guard takes 30% off the damage for 4 s, and the buff row shows it", () => {
  const game = battle();
  castErdiSkill(game);
  assert.deepEqual({ ...game.buffs.get(ERDI_ROAR_BUFF) }, { value: .3, until: game.time + 4, total: 4, skill: "erdi_roar" });
  assert.equal(erdiRoarDamage(game, 100), 70);
  assert.equal(erdiGuard(game, 100), 70);
  assert.equal(erdiRoarDamage(game, 1), 1);
  game.time += 4.01;
  assert.equal(erdiRoarDamage(game, 100), 100);
  assert.equal(erdiRoarDamage({ ...battle(), stageId: ERDI_STAGE, buffValue: () => .3 }, 100), 100);
  assert.equal(erdiRoarBuffInfo.text(.3), "受到的傷害 -30%");
  assert.equal(erdiSkillLabel("erdi_roar"), "總有刁民想害朕！");
  assert.equal(erdiSkillLabel("bash"), "bash");
});

test("cooldown: 45 s at Leal, 60 s below; no cast while it runs, paused or dead", () => {
  const max = battle();
  assert.ok(castErdiSkill(max));
  assert.equal(erdiSkillLeft(max), 45);
  assert.equal(castErdiSkill(max), null);
  max.time += 44.9; assert.equal(castErdiSkill(max), null);
  max.time += .1; assert.ok(erdiSkillReady(max));
  const low = battle({ guard: 1 });
  castErdiSkill(low);
  assert.equal(erdiSkillLeft(low), 60);
  assert.equal(castErdiSkill(battle({ state: "levelup" })), null);
  assert.equal(castErdiSkill(battle({ player: { x: 0, y: 0, dead: true } })), null);
});

test("the button sits right of the skill bar, or above its right end when the screen is too narrow", () => {
  // desktop 1280×900 and phone 390×844 skill bars
  assert.deepEqual(erdiButtonSpot({ left: 480, right: 800, top: 818, height: 69 }, 58, { width: 1280, height: 900 }), { left: 810, top: 824 });
  assert.deepEqual(erdiButtonSpot({ left: 84, right: 307, top: 786, height: 48 }, 52, { width: 390, height: 844 }), { left: 317, top: 784 });
  assert.deepEqual(erdiButtonSpot({ left: 40, right: 330, top: 786, height: 48 }, 52, { width: 360, height: 800 }), { left: 278, top: 724 });
});

test("text in all five languages, and the pet card names the skill", () => {
  const langs = [0, 1, 2, 3, 4].map(i => { setErdiSkillText((...a) => a[i]); return [erdiSkillName(), erdiSkillText(2), erdiRoarBuffInfo.text(.3)]; });
  setErdiSkillText((es, en, zh) => zh);
  for (const row of langs) for (const value of row) assert.ok(value && !value.includes("{"), value);
  assert.equal(new Set(langs.map(row => row[0])).size, 5);
  assert.match(erdiPetText(1), /總有刁民想害朕！.*冷卻 45 秒/);
  assert.match(erdiPetText(.5), /冷卻 60 秒/);
});

test("the bundle mounts the button with the battle HUD and lists the guard in the buff table", () => {
  assert.match(bundle, /from "\.\.\/standalone-erdi-skill\.js"/);
  assert.match(bundle, /this\.erdiSkill=mountErdiSkill\(\{game:e,text:S/);
  assert.match(bundle, /this\.erdiSkill\?\.update\(\)/);
  assert.match(bundle, /this\.erdiSkill\?\.destroy\(\)/);
  assert.match(bundle, /d7=\{erdiRoar:erdiRoarBuffInfo,/);
  const manifest = JSON.parse(readFileSync(new URL("assets/manifest.json", front), "utf8"));
  assert.equal(manifest.icons.erdi_roar, "icons/erdi_roar.png");
  assert.ok(existsSync(new URL("assets/icons/erdi_roar.png", front)));
});
