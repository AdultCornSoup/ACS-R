import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const Engine = require(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/sim/engine.js'));
const w = Engine.createWorld(8);
Engine.forceKillForTest(w, 'priest');
Engine.forceKillForTest(w, 'medium');
Engine.forceKillForTest(w, 'lili');
const req = Engine.requestChurchRevive(w, 'lili');
Engine.simulateDays(w, 2);
if (!w.shops.church.donation || !req.ok || !w.npcs.lili.alive) {
  console.error('FAIL donation revive', req, w.npcs.lili.alive, w.shops.church);
  process.exit(1);
}
console.log('PASS 白瓷與紫苑同時死亡，仍可用自助捐獻箱復活');
