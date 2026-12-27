import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const Engine = require(path.join(root, 'src/sim/engine.js'));
const Cfg = require(path.join(root, 'src/config.js'));
const IDS = Cfg.NPCS.map((n) => n.id);

for (let i = 0; i < 20; i++) {
  const seed = 1000 + i * 17;
  const w = Engine.createWorld(seed);
  Engine.simulateDays(w, 30);
  for (const key of Object.keys(w.affinity)) {
    const v = w.affinity[key];
    if (v < -100 || v > 100) {
      console.error('FAIL seed', seed, 'affinity', key, v);
      process.exit(1);
    }
  }
  for (const id of IDS) {
    if ((w.memories[id] || []).length > 8) {
      console.error('FAIL seed', seed, 'memory overflow', id);
      process.exit(1);
    }
  }
  const stuck = Engine.anyoneStuck(w);
  if (stuck.length) {
    console.error('FAIL seed', seed, 'stuck', stuck.join(','));
    process.exit(1);
  }
}
console.log('PASS 20 個種子各 30 天：無錯誤、數值在範圍、無人永久卡住');
