/** First-job playable slice. This module owns the prototype's rule and FX
 * definitions; the adapters in the shipped bundles only join the registries. */
import { CHRONO_JOB, CHRONO_PAW, CHRONO_MOON, CHRONO_SWEEP, isChronoSword } from "./standalone-chrono-talents.js";
import { chronoCombatFx, chronoFieldSlow, chronoLeaveMark, chronoPawBonus, chronoRank, chronoRun, registerChronoOthers } from "./standalone-chrono-combat.js";
export { CHRONO_JOB, CHRONO_PAW, CHRONO_MOON, isChronoSword };
export const CHRONO_SWORD_BODY = "chrono_walker_1_sword";
export const chronoBody = type => isChronoSword(type) ? CHRONO_SWORD_BODY : CHRONO_JOB;

// The first FX mock-up measured a standing body at 44 units, excluding tail
// and equipment. Both gameplay and the visible telegraph use the same radius.
const bodyWidth = 44;
const baseMelee = 36; // standard reference hit, scaled by native skill power
export const PAW = Object.freeze({ radius: 60, halfAngle: Math.PI / 4, cooldown: .9, windup: .2, damage: 1 });
export const SWEEP = Object.freeze({ radius:68, halfAngle:Math.PI/2, cooldown:4, windup:0, damage:.85 });
export const MOON = Object.freeze({ radius: 5 * bodyWidth, halfAngle: 2 * Math.PI / 3, cooldown: 6, windup: .2, delay: .4, slow: .35, damage: 1.35 });

export function inChronoSector(origin, angle, radius, halfAngle, target) {
  const dx = target.x - origin.x, dy = target.y - origin.y;
  if (dx * dx + dy * dy > radius * radius + 1e-6) return false;
  if (!dx && !dy) return true;
  return dx * Math.cos(angle) + dy * Math.sin(angle) >= Math.hypot(dx, dy) * Math.cos(halfAngle) - 1e-8;
}

export function chronoSlowFactor(enemy, time) {
  const moon = !enemy.def?.boss && !enemy.elite && enemy.chronoMoonSlowUntil > time ? 1 - MOON.slow : 1;
  return Math.min(moon,chronoFieldSlow(enemy,time));
}

function sectorTargets(game, point, angle, spec) {
  return [...new Set(game.enemiesInRadius(point.x, point.y, spec.radius))]
    .filter(enemy => !enemy.dead && !enemy.removed && !(enemy.hiddenUntil > game.time) &&
      inChronoSector(point, angle, spec.radius, spec.halfAngle, enemy) &&
      (!game.walk || game.walk.lineClear(point.x, point.y, enemy.x, enemy.y)));
}

export function registerChronoSkills(registry, Weapon, adapters) {
  const {Graphics}=adapters,fx=chronoCombatFx(adapters);
  registerChronoOthers(registry,Weapon,fx);
  for (const [id, name, desc, spec] of [
    [CHRONO_PAW, "踏步出爪", "向前方最近的一名敵人出爪，造成一次 100% 近戰物理傷害。", PAW],
    [CHRONO_SWEEP, "橫掃爪", "前方 180°、68 px 橫掃一次，造成 85% 近戰物理傷害。", SWEEP],
    [CHRONO_MOON, "月半月半斬", "持劍時，第一道半月緩速範圍內普通敵人，0.4 秒後在原地對 240° 扇區內敵人造成一次 135% 近戰物理傷害。", MOON],
  ]) {
    const lunar = spec === MOON, sweep = spec === SWEEP;
    const type = lunar || sweep ? "aoe" : "single";
    const tags = ["physical", "melee", lunar || sweep ? "area" : "single", "neutral"];
    const geometry = game=>sweep?{...spec,halfAngle:spec.halfAngle+chronoRank(game,"sweep_arc")*Math.PI/72}:spec;
    class ChronoAttack extends Weapon {
      constructor() {
        super(id);
        this.type = type;
        this.tags = tags;
        this.noRepeat = true;
        this.cfg = { dmg: () => baseMelee * spec.damage };
      }
      cooldown() { return spec.cooldown; }
      // Generic extra-target buffs cannot alter the designed hit count.
      usesTargetCharge() { return false; }
      targetInfo() { return lunar || sweep ? "area" : { n: 1, grows: false }; }
      fireBoosted() {} // not an eligible auxiliary/echo cast
      aim(game) {
        if (!chronoRun(game) || game.player.dead ||
            (lunar && !isChronoSword(game.loadout.weapon?.wtype))) return null;
        const origin = { x: game.player.x, y: game.player.y };
        const angle = Math.atan2(game.player.facingY ?? 1, game.player.facingX ?? 0);
        return sectorTargets(game, origin, angle, geometry(game)).length ? { kind: "self", r: spec.radius } : null;
      }
      fire(game) {
        if (!this.aim(game)) return false;
        const facing = Math.atan2(game.player.facingY ?? 1, game.player.facingX ?? 0);
        const existing = game.player.chronoPose;
        if (existing && game.player.castLock > 0) return false;
        const action = lunar ? "chrono_moon_cast" : "attack";
        const area = geometry(game);
        const sheets = game.player.sprite.sheets;
        const restore = !lunar && sheets?.chronoPawBody ? sheets : undefined;
        if (restore) game.player.sprite.setSheets({ ...sheets, body: sheets.chronoPawBody });
        game.player.sprite.play(action, false, true);
        game.player.sprite.speed = 1;
        game.player.castLock = lunar ? 1000 : sweep ? 350 : 500;
        game.player.chronoPose = { x: Math.cos(facing), y: Math.sin(facing), restore };
        this.cdExtra = spec.windup; // interval measured from the first visible slash
        const damage = this.cfg.dmg() * this.power(game) * (1 + this.mod(game).dmg);
        const hit = (point, enemy, bonus=0) => game.damageEnemy(enemy, damage*(1+bonus), {
          src: id, power: this.power(game), fromX: point.x, fromY: point.y,
        });
        const active = () => !game.player.dead && game.state !== "over" && game.state !== "cutscene";
        const onFirst = () => {
          if (!active()) return;
          const point = { x: game.player.x, y: game.player.y };
          if (sweep) {
            for (const enemy of sectorTargets(game, point, facing, area)) hit(point,enemy);
            paint(game,Graphics,point,facing,area,"sweep");
            return;
          }
          if (!lunar) {
            chronoLeaveMark(game,point,fx);
            const [enemy] = sectorTargets(game, point, facing, spec)
              .sort((a, b) => Math.hypot(a.x - point.x, a.y - point.y) - Math.hypot(b.x - point.x, b.y - point.y));
            if (enemy) {
              const previous=enemy.hp;
              hit(point, enemy,chronoPawBonus(game,enemy,false));
              if (enemy.hp<previous || enemy.dead) chronoPawBonus(game,enemy,true);
              fx.claw(game,enemy);
              paint(game, Graphics, { x: enemy.x, y: enemy.y }, facing, PAW, "claw");
            }
            return;
          }
          for (const enemy of sectorTargets(game, point, facing, spec)) {
            if (!enemy.def?.boss && !enemy.elite) enemy.chronoMoonSlowUntil = Math.max(enemy.chronoMoonSlowUntil ?? 0, game.time + spec.delay);
          }
          paint(game, Graphics, point, facing, spec, "mark");
          game.schedule(spec.delay, () => {
            if (!active()) return;
            for (const enemy of sectorTargets(game, point, facing, spec)) hit(point, enemy);
            paint(game, Graphics, point, facing, spec, "burst");
          });
        };
        if(spec.windup)game.schedule(spec.windup,onFirst);else onFirst();
        return true;
      }
    }
    registry[id] = { id, name, icon: id, type, tags, desc: () => desc, kind: "weapon", maxLevel: 8,
      ...(lunar ? { weapons: ["검", "양손검"] } : {}), create: () => new ChronoAttack() };
  }
}

function paint(game, Graphics, point, angle, spec, phase) {
  if (!Graphics || !game.fxRoom()) return;
  const view = new Graphics();
  view.position.set(point.x, point.y);
  const duration = phase === "mark" ? MOON.delay * 1000 : phase === "claw" ? 150 : phase === "sweep" ? 270 : 440;
  let elapsed = 0;
  const trace = (radius, start, end, color, alpha, width = 1, edges = false) => {
    const count = 38;
    if (edges) view.moveTo(0, 0);
    for (let i = 0; i <= count; i++) {
      const a = start + (end - start) * i / count;
      const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
      if (!edges && i === 0) view.moveTo(x, y); else view.lineTo(x, y);
    }
    if (edges) view.closePath().fill({ color, alpha: alpha * .17 });
    view.stroke({ color, alpha, width });
  };
  const draw = () => {
    view.clear();
    const t = elapsed / duration, a = Math.max(0, 1 - t);
    const left = angle - spec.halfAngle, right = angle + spec.halfAngle;
    if (phase === "mark") {
      trace(spec.radius, left, right, 0x69a8e6, .58 - t * .13, 2, true);
      if (t < .5) trace(spec.radius * (.67 + t * .66), left, right, 0xa4dbff, a * .62, 4);
    } else if (phase === "burst") {
      trace(spec.radius, left + t * .55, right, 0x4d9ff6, .75 * a, 14 * a + 1);
      trace(spec.radius - 2, left + t * .55, right, 0xd3f4ff, a, 4 * a + 1);
      trace(spec.radius * .79, left, right - t * .55, 0x8fcfff, .92 * a, 11 * a + 1);
      trace(spec.radius * .79, left, right - t * .55, 0xffffff, a, 2 * a + 1);
      for (let i = 0; i < 12; i++) {
        const theta = left + (right - left) * (i + .4) / 12;
        const r = spec.radius * (.48 + .09 * (i % 5) + .11 * t);
        const x = Math.cos(theta) * r, y = Math.sin(theta) * r;
        view.rect(x, y, i % 3 === 0 ? 4 : 2, i % 3 === 0 ? 4 : 2).fill({ color: 0xceeeff, alpha: a * .8 });
      }
    } else if(phase==="sweep"){
      const lead=Math.min(right,left+(right-left)*(.27+t*2.7));
      for(let i=0;i<3;i++){
        trace(spec.radius-i*13,left+(.13*t+i*.11),Math.max(left+.13*t+i*.11,lead-i*.15),i?0xd88d6d:0xffdcb8,a*(1-.12*i),i?2:4);
      }
    } else {
      for (let i = -1; i <= 1; i++) {
        const x = Math.cos(angle + Math.PI / 2) * i * 5, y = Math.sin(angle + Math.PI / 2) * i * 5;
        view.moveTo(x - 4, y - 5).lineTo(x + 6, y + 2).stroke({ color: 0xffdf91, alpha: a, width: 2 });
      }
    }
  };
  draw();
  game.addFx({ view, update(ms) { elapsed += ms; if (elapsed >= duration) return true; draw(); return false; } });
}
