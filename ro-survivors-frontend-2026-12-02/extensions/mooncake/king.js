// 月餅大王的四招 + 召喚。helpers 由主程式傳入 (技能包裝、預警圈、傷害、特效、召喚…)。
// 每招都用圖集裡自己的動作：attack 月牙掌 / roll_* 圓月滾滾 / slam 滿月印 / spit 流沙蛋黃砲。
import { bossAttackRate } from "../../standalone-boss-fury.js";

export const KING_ID = "mooncake_king";

export function mooncakeSkills({ K, warn, hurt, impact, spriteFx, summon, lane, Box, sound }) {
  const gone = boss => boss.dead || boss.removed;
  const face = (boss, x, y) => boss.face(x - boss.x || .01, y - boss.y);

  // 播放圖集裡的自訂動作 ms 毫秒。引擎 450ms 後會切回走路，所以每一格都重新確認。
  function act(game, boss, name, ms, { loop = false, rateAt, step } = {}) {
    const sprite = boss.sprite, phase = boss.tierFury;
    const token = boss.mooncakeAct = {};       // 新動作會讓舊動作自動停手
    let t = 0;
    const begin = () => { boss.setState("attack"); sprite.play(name, loop, true); if (!loop) sprite.speed = sprite.duration / ms; else sprite.speed = 1; };
    begin();
    const total = sprite.duration;
    game.addFx({ view: new Box(), update(dt) {
      if (gone(boss) || phase !== boss.tierFury || boss.mooncakeAct !== token) return true;
      t += dt;
      if (t >= ms) { step?.(1); boss.stateTime = 1e4; return true; }   // 播完立刻回到走路
      if (boss.state !== "attack" || sprite.actionName !== name) begin();
      boss.stateTime = 0;
      if (!loop) { sprite.speed = 0; sprite.time = total * (rateAt ? rateAt(t / ms) : t / ms); }
      step?.(t / ms);
      return false;
    } });
  }
  const move = (game, boss, x, y) => { [boss.x, boss.y] = game.walk ? game.walk.resolve(boss.x, boss.y, x, y) : [x, y]; };

  // 蛋黃從嘴巴飛出去的拋物線
  function lob(game, boss, x, y, ms) {
    const ball = spriteFx("fx_mooncake_ball", boss.x, boss.y, { add: false, scale: 1.5, ms, loops: 6 });
    if (!ball) return;
    const x0 = boss.x, y0 = boss.y, spin = ball.update.bind(ball);
    let t = 0;
    ball.view.position.set(0, 0);
    ball.upright = true;
    ball.anchor = { x: x0, y: y0 };
    ball.lift = 50;
    ball.update = dt => {
      t += dt;
      const k = Math.min(1, t / ms);
      ball.anchor = { x: x0 + (x - x0) * k, y: y0 + (y - y0) * k };
      ball.lift = 50 + 40 * k + 150 * Math.sin(Math.PI * k * .85);
      return spin(dt);
    };
    game.addFx(ball);
  }

  // 1. 月牙掌：前方扇形。第 5 格 (4/9) 正好打在預警結束那一刻。
  const palm = (reach, half, ms, mult) => (game, boss, { aim }) => {
    const { x, y } = boss, p = aim(), ang = Math.atan2(p.y - y, p.x - x), rate = bossAttackRate(boss), swing = 640 / rate;
    face(boss, p.x, p.y);
    warn(game, boss, { kind: "cone", x, y, ang, r: reach, half }, ms, () => hurt(game, boss, mult),
      () => impact(game, "gold", x + Math.cos(ang) * reach * .6, y + Math.sin(ang) * reach * .6, reach * .3));
    game.schedule(Math.max(0, ms / rate - swing * 4 / 9) / 1000, () => gone(boss) || act(game, boss, "attack", swing));
    return (ms + 640) / 1000;
  };

  // 2. 圓月滾滾：收手收腳變成滾輪，連續衝撞 n 次，每次重新瞄準。
  const roll = (times, reach, width, ms, mult) => (game, boss, { aim }) => {
    const rate = bossAttackRate(boss), phase = boss.tierFury, lead = ms / rate, dash = 430 / rate, one = lead + dash + 60;
    const run = i => {
      if (gone(boss) || phase !== boss.tierFury) return;
      const { x, y } = boss, p = aim(), ang = Math.atan2(p.y - y, p.x - x), len = lane(game, x, y, ang, reach);
      face(boss, p.x, p.y);
      act(game, boss, i ? "roll_loop" : "roll_start", lead, { loop: !!i });
      let hit = false, puffs = 0;
      warn(game, boss, { kind: "line", x, y, ang, len, w: width }, ms, () => { if (!hit) { hit = true; hurt(game, boss, mult); } }, () => {
        sound("bigfoot_step1", .4, 3);
        act(game, boss, "roll_loop", dash, { loop: true, step: k => {
          move(game, boss, x + Math.cos(ang) * len * k, y + Math.sin(ang) * len * k);
          if (k * 3 > puffs) { puffs++; impact(game, "flour", boss.x, boss.y, width * .4, true); }
        } });
      });
    };
    for (let i = 0; i < times; i++) game.schedule(one * i / 1000, () => run(i));
    game.schedule(one * times / 1000, () => gone(boss) || act(game, boss, "roll_end", 480 / rate));
    return one * rate * times / 1000 + .6;
  };

  // 3. 滿月印：跳到目標頭上，臉朝下蓋章，地上留下一個「菜」字。第 7 格 (6/12) 落地。
  const slam = (r, ms, mult) => (game, boss, { aim }) => {
    const rate = bossAttackRate(boss), lead = ms / rate, rest = 620 / rate, total = lead + rest, cut = lead / total, p = aim();
    const [tx, ty] = game.walk ? game.walk.nearestWalkable(p.x, p.y) : [p.x, p.y], { x, y } = boss;
    const ly = ty - 18;                       // 落在目標身後一點，角色不會疊在同一點閃爍
    face(boss, tx, ty);
    act(game, boss, "slam", total, {
      rateAt: k => k < cut ? .5 * Math.pow(k / cut, .8) : .5 + .5 * (k - cut) / (1 - cut),
      step: k => { const q = Math.min(1, Math.max(0, (k / cut - .30) / .62)); boss.x = x + (tx - x) * q; boss.y = y + (ly - y) * q; },
    });
    warn(game, boss, { kind: "circle", x: tx, y: ty, r }, ms, () => hurt(game, boss, mult), () => {
      const print = spriteFx("fx_mooncake_stamp", tx, ty, { add: false, scale: r / 96 });
      if (print) game.addFx(print, true);
      impact(game, "dust", tx, ty, r);
    });
    return total * rate / 1000 + .2;
  };

  // 4. 流沙蛋黃砲：噴出 n 顆蛋黃，落在目標附近爆漿。
  const spit = (count, r, spread, ms, mult) => (game, boss, { aim, rnd }) => {
    const rate = bossAttackRate(boss), p0 = aim(), breath = 860 / rate, shot = breath * 4 / 9;
    face(boss, p0.x, p0.y);
    act(game, boss, "spit", breath);
    for (let i = 0; i < count; i++) game.schedule((shot + i * 90 / rate) / 1000, () => {
      if (gone(boss)) return;
      const p = aim(), a = rnd() * Math.PI * 2, d = i ? spread * Math.sqrt(rnd()) : 0, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      lob(game, boss, x, y, ms / rate - 150);
      // 圖集前兩格是蛋黃從天上掉下來，第三格落地：提早開始，讓落地和傷害同時發生
      game.schedule(Math.max(0, ms / rate - 150) / 1000, () => {
        const s = spriteFx("fx_mooncake_yolk", x, y, { add: false, scale: r / 38, speed: 1.35 });
        if (s) { s.upright = true; game.addFx(s); }
      });
      warn(game, boss, { kind: "circle", x, y, r }, ms, () => hurt(game, boss, mult), () => sound("poring_die", .4, 3));
    });
    return (860 + count * 90) / 1000 + .3;
  };

  return [
    K("月牙掌", 4.5, 230, palm(220, .85, 900, 1.7)),
    K("圓月滾滾", 9, 520, roll(3, 430, 84, 820, 1.8)),
    K("滿月印", 11, 640, slam(140, 1350, 2.4)),
    K("流沙蛋黃砲", 8, 640, spit(6, 58, 170, 1150, 1.5)),
    K("分你一塊", 18, 700, summon("mooncake", 4)),
  ];
}
