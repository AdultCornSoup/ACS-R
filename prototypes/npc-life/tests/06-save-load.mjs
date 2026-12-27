import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const Engine = require(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/sim/engine.js'));
const a = Engine.createWorld(2026);
Engine.simulateDays(a, 7);
const loaded = Engine.deserialize(Engine.serialize(a));
Engine.simulateDays(a, 8);
Engine.simulateDays(loaded, 8);
if (Engine.snapshot(a) !== Engine.snapshot(loaded)) {
  console.error('FAIL save/load diverged');
  process.exit(1);
}
console.log('PASS 存檔後讀檔，接下來的發展和沒讀檔時相同');
