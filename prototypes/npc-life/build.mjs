import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(root, '../..');
const fe = path.join(repo, 'ro-survivors-frontend-2026-12-02');

function b64(file, mime) {
  const buf = fs.readFileSync(file);
  return 'data:' + mime + ';base64,' + buf.toString('base64');
}
function jsonData(file) {
  const raw = fs.readFileSync(file, 'utf8');
  return 'data:application/json;base64,' + Buffer.from(raw, 'utf8').toString('base64');
}

const assets = {
  map: b64(path.join(fe, 'assets/maps/prontera_plaza/minimap.png'), 'image/png'),
  grove: b64(path.join(repo, 'assets-src/mooncake/mooncake_scene.webp'), 'image/webp'),
  noah: b64(path.join(fe, 'assets/parts/body_noah_bag_m.png'), 'image/png'),
  noahPal: b64(path.join(fe, 'assets/parts/body_noah_bag_m.pal.png'), 'image/png'),
  noahJson: jsonData(path.join(fe, 'assets/parts/body_noah_bag_m.json')),
  body: b64(path.join(fe, 'assets/parts/body_noah_m.png'), 'image/png'),
  bodyPal: b64(path.join(fe, 'assets/parts/body_noah_m.pal.png'), 'image/png'),
  bodyJson: jsonData(path.join(fe, 'assets/parts/body_noah_m.json')),
  lili: b64(path.join(fe, 'assets/sprites/npc_lili.png'), 'image/png'),
  liliJson: jsonData(path.join(fe, 'assets/sprites/npc_lili.json')),
  erdiWalk: b64(path.join(fe, 'assets/sprites/erdi_pet.png'), 'image/png'),
  erdiWalkJson: jsonData(path.join(fe, 'assets/sprites/erdi_pet.json')),
  erdiLie: b64(path.join(fe, 'assets/sprites/npc_erdi.png'), 'image/png'),
  erdiLieJson: jsonData(path.join(fe, 'assets/sprites/npc_erdi.json')),
  mooncake: b64(path.join(fe, 'assets/sprites/mooncake.png'), 'image/png'),
  mooncakeJson: jsonData(path.join(fe, 'assets/sprites/mooncake.json')),
  bgm: b64(path.join(fe, 'assets/bgm/candy_plaza.mp3'), 'audio/mpeg')
};

const jsFiles = [
  'src/config.js',
  'src/sim/rng.js',
  'src/sim/map.js',
  'src/sim/engine.js',
  'src/ui/game.js'
];
const js = jsFiles.map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<script src="[^"]+"><\/script>\s*/g, '');
html = html.replace('</body>', '<script>window.NPC_LIFE_ASSETS = ' + JSON.stringify(assets) + ';</script>\n<script>\n' + js + '\n</script>\n<script>document.querySelectorAll(".close-any").forEach(function(b){b.onclick=function(){document.querySelectorAll(".panel").forEach(function(p){p.style.display="none";});};});</script>\n</body>');

const outDir = path.join(root, 'dist');
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, 'npc-life.html');
fs.writeFileSync(out, html);
console.log('wrote', out, 'bytes', fs.statSync(out).size);
