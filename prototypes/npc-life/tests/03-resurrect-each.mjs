import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const Engine = require(path.join(root, 'src/sim/engine.js'));
const Cfg = require(path.join(root, 'src/config.js'));
const IDS = Cfg.NPCS.map((n) => n.id);
const impacts = [];

for (const id of IDS) {
  const w = Engine.createWorld(77);
  Engine.forceKillForTest(w, id);
  impacts.push(JSON.stringify({ shops: w.shops, mourning: w.mourning, usurper: w.usurper }));
  if (w.npcs.priest.alive) {
    const req = Engine.requestChurchRevive(w, id);
    if (!req.ok) {
      console.error('FAIL church', id, req.text);
      process.exit(1);
    }
    Engine.simulateDays(w, 2);
  } else {
    const r = Engine.startSeance(w, id);
    if (!r.ok) {
      console.error('FAIL seance', id, r.text);
      process.exit(1);
    }
    for (let i = 0; i < 8; i++) Engine.seanceHit(w, true);
  }
  if (!w.npcs[id].alive) {
    console.error('FAIL not revived', id);
    process.exit(1);
  }
}
if (new Set(impacts).size !== IDS.length) {
  console.error('FAIL impacts not unique', new Set(impacts).size);
  process.exit(1);
}
console.log('PASS 8 位 NPC 各死一次都能復活，影響不完全相同');
