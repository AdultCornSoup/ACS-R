// A plaza NPC that runs about near the place where it stands. Local scenery
// only: nothing is sent to other players, and each screen sees its own run.
// He stands with his own sheet; the run is a second sheet with an eight-way "walk",
// fetched when he is mounted so it stays out of the opening download.

export const TOWER_BEAR = Object.freeze({
  radius: 150,        // never farther than this from home
  speed: 130,         // world units per second, matched to the run's stride
  leg: [70, 220],     // length of one dash
  dashes: [1, 3],     // dashes in a row before a rest
  rest: [0.8, 2.6],   // seconds
  greetDistance: 110, // stops and looks at a player this close
  greetAgain: 170,    // greets the same player again after they left this far
  greetSeconds: 4,
});

const TURN = Math.PI / 4;

// World direction -> sheet row as seen on screen. Rows run clockwise from south:
// S SW W NW N NE E SE. Turning the camera turns what the player sees of the bear.
export function screenDirection(dx, dy, yaw = 0) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const x = dx * cos - dy * sin, y = dx * sin + dy * cos;
  return ((Math.round(Math.atan2(-x, y) / TURN) % 8) + 8) % 8;
}

export function createRoamer({ home, free, random = Math.random, config = TOWER_BEAR }) {
  const between = ([low, high]) => low + (high - low) * random();
  const state = { x: home.x, y: home.y, facing: home.facing ?? { x: 0, y: 1 }, running: false };
  let target = null, rest = between(config.rest), dashes = 0, greeting = 0, greeted = false;

  // The whole line must be free, so the bear never cuts a corner through a wall.
  function clear(x, y) {
    const steps = Math.ceil(Math.hypot(x - state.x, y - state.y) / 12);
    for (let i = 1; i <= steps; i++) {
      if (!free(state.x + (x - state.x) * i / steps, state.y + (y - state.y) * i / steps)) return false;
    }
    return true;
  }
  function pick() {
    for (let i = 0; i < 24; i++) {
      const angle = random() * Math.PI * 2, length = between(config.leg);
      const x = state.x + Math.cos(angle) * length, y = state.y + Math.sin(angle) * length;
      if (Math.hypot(x - home.x, y - home.y) <= config.radius && clear(x, y)) return { x, y };
    }
    return null;
  }
  function stand(seconds) { target = null; state.running = false; rest = Math.max(rest, seconds); }

  // player: where the player is. hold: they are on their way to talk, or talking.
  state.update = (dt, player, hold = false) => {
    const away = player ? Math.hypot(player.x - state.x, player.y - state.y) : Infinity;
    if (away > config.greetAgain) greeted = false;
    if (!greeted && away < config.greetDistance) { greeted = true; greeting = config.greetSeconds; }
    greeting = hold ? config.greetSeconds : Math.max(0, greeting - dt);
    if (greeting > 0 && (hold || away < config.greetAgain)) {
      stand(0.3);
      if (away > 1 && away < Infinity) state.facing = { x: player.x - state.x, y: player.y - state.y };
      return state;
    }
    if (!target) {
      rest -= dt;
      if (rest > 0) return state;
      if (dashes <= 0) dashes = Math.round(between(config.dashes));
      target = pick();
      if (!target) { rest = 1; return state; }
      state.running = true;
      state.facing = { x: target.x - state.x, y: target.y - state.y };
    }
    const dx = target.x - state.x, dy = target.y - state.y, left = Math.hypot(dx, dy), step = config.speed * dt;
    if (step < left) { state.x += dx / left * step; state.y += dy / left * step; return state; }
    state.x = target.x; state.y = target.y; target = null; dashes--;
    rest = dashes > 0 ? 0 : between(config.rest);
    if (rest > 0) state.running = false;
    return state;
  };
  return state;
}

export function mountRoamingNpc({ lobby, id, runSheet, cameraYaw = () => 0, config = TOWER_BEAR, random = Math.random }) {
  const npc = lobby.npcs.find(value => value.id === id);
  const sprite = npc?.view.children.find(child => child.sheet && typeof child.play === "function");
  if (!sprite || !runSheet?.actions?.walk) return null;
  if (!runSheet.loaded) Promise.resolve(runSheet.load()).catch(() => {});
  let run = null;
  const row = [[0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1]][sprite.dir] ?? [0, 1];
  const free = (x, y) => {
    const [px, py] = lobby.inPlaza(x, y);
    return Math.hypot(px - x, py - y) < .5 && (!lobby.walk || lobby.walk.walkable(x, y));
  };
  const roamer = createRoamer({ home: { x: npc.x, y: npc.y, facing: { x: row[0], y: row[1] } }, free, random, config });
  // The lobby updates avatar NPCs through this hook instead of the sprite loop.
  npc.avatar = { update(dt) {
    const hold = lobby.talkTo === npc || lobby.near === npc && lobby.menuOpen();
    // Until the run has arrived (or if it never does) he simply stands here.
    if (!run && runSheet.loaded) {
      run = new sprite.constructor(runSheet, "walk");
      npc.view.addChild(run);
    }
    if (run) roamer.update(dt, lobby.player, hold);
    npc.x = roamer.x; npc.y = roamer.y;
    npc.view.position.set(npc.x, npc.y); npc.view.zIndex = npc.y;
    const shown = run && roamer.running ? run : sprite;
    sprite.visible = shown === sprite;
    if (run) run.visible = shown === run;
    shown.dir = screenDirection(roamer.facing.x, roamer.facing.y, cameraYaw());
    shown.update(dt * 1000);
  } };
  return roamer;
}
