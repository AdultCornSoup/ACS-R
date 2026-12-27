import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const Engine = require(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/sim/engine.js'));
const a = Engine.createWorld(12345);
const b = Engine.createWorld(12345);
Engine.simulateDays(a, 30);
Engine.simulateDays(b, 30);
if (Engine.snapshot(a) !== Engine.snapshot(b)) {
  console.error('FAIL 同一種子 30 天結果不同');
  process.exit(1);
}
console.log('PASS 同一種子模擬 30 天兩次，結果完全相同');
