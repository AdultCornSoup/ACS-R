import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const Engine = require(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/sim/engine.js'));

const dead = Engine.createWorld(19);
Engine.forceKillForTest(dead, 'medium');
const before = (dead.memories.medium || []).length;
dead.player.x = 198; dead.player.y = 174;
Engine.stealBread(dead);
Engine.simulateDays(dead, 3);
if ((dead.memories.medium || []).length !== before) {
  console.error('FAIL rumor reached dead NPC');
  process.exit(1);
}

const away = Engine.createWorld(6);
Engine.startExpedition(away, ['priest']);
away.npcs.priest.loc = 'expedition';
away.npcs.priest.x = -999;
away.npcs.priest.y = -999;
away.player.x = 198; away.player.y = 174;
Engine.stealBread(away);
const seen = (away.memories.priest || []).filter((m) => m.event === 'steal_bread').length;
if (seen !== 0) {
  console.error('FAIL absent NPC witnessed theft');
  process.exit(1);
}
console.log('PASS 傳聞不會傳給已死亡或不在場的人');
