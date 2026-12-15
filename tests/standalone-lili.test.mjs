import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LILI_NPC, LILI_STATS, LILI_REWARD, rpsResult, liliStatBonus, grantLiliBonus, playLili, mountLili }
  from '../ro-survivors-frontend-2026-12-02/standalone-lili.js';

const game = new URL('../ro-survivors-frontend-2026-12-02/', import.meta.url);

test('rock, paper, scissors rules', () => {
  assert.equal(rpsResult('rock', 'scissors'), 'win');
  assert.equal(rpsResult('scissors', 'paper'), 'win');
  assert.equal(rpsResult('paper', 'rock'), 'win');
  assert.equal(rpsResult('rock', 'paper'), 'lose');
  assert.equal(rpsResult('paper', 'paper'), 'draw');
  assert.throws(() => rpsResult('lizard', 'rock'));
});

test('a win adds +10 to one random stat outside the allocated stats', () => {
  const character = { stats: { str: 50, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }, liliBonus: { agi: 10, bogus: 5, luk: -3 } };
  assert.equal(grantLiliBonus(character, () => 0), 'str');
  assert.equal(grantLiliBonus(character, () => 0.99), 'luk');
  assert.equal(grantLiliBonus(character, () => 1 / 6 + 0.01), 'agi');
  assert.deepEqual(character.liliBonus, { str: 10, agi: 20, luk: 10 });
  assert.equal(character.stats.str, 50);
  for (const stat of LILI_STATS) assert.equal(liliStatBonus({}, stat), 0);
  assert.equal(liliStatBonus({ liliBonus: { str: 'x' } }, 'str'), 0);
});

test('only a win saves the character', () => {
  const saved = [];
  const character = { id: 'a', stats: {} };
  const io = { getCharacter: () => character, saveCharacter: value => saved.push(structuredClone(value)) };
  // random() -> 0 makes Lili throw scissors.
  assert.equal(playLili({ hand: 'paper', random: () => 0, ...io }).result, 'lose');
  assert.equal(playLili({ hand: 'scissors', random: () => 0, ...io }).result, 'draw');
  assert.equal(saved.length, 0);
  const round = playLili({ hand: 'rock', random: () => 0, ...io });
  assert.deepEqual(round, { hand: 'rock', npc: 'scissors', result: 'win', stat: 'str', total: LILI_REWARD });
  assert.deepEqual(saved, [{ id: 'a', stats: {}, liliBonus: { str: 10 } }]);
});

test('Lili stands on the plaza and opens the game in Traditional Chinese', () => {
  const npcs = [], dialogs = [];
  const lobby = { npcs, keys: new Set(), closeMenu() {},
    addNpc: (id, sheet, name, action, x, y, dir, talk) => npcs.push({ id, sheet, name, action, x, y, dir, talk }) };
  const character = { id: 'a', stats: {} };
  mountLili({ lobby, showDialog: (title, html, options) => dialogs.push({ title, html, options }),
    getCharacter: () => character, saveCharacter() {}, random: () => 0 });
  assert.equal(npcs.length, 1);
  assert.deepEqual({ ...npcs[0], talk: undefined }, { id: 'lili', sheet: 'npc_lili', name: '力力', action: '跟力力猜拳',
    x: LILI_NPC.x, y: LILI_NPC.y, dir: 0, talk: undefined });
  npcs[0].talk();
  assert.equal(dialogs[0].title, '力力');
  assert.deepEqual(dialogs[0].options.map(option => option.label), ['✌️ 剪刀', '✊ 石頭', '✋ 布', '離開']);
  dialogs[0].options[1].run();
  assert.match(dialogs[1].html, /你贏了！/);
  assert.match(dialogs[1].html, /STR \+10/);
  assert.deepEqual(character.liliBonus, { str: 10 });
});

test('the sheet is registered and every idle direction has frames', async () => {
  const manifest = JSON.parse(await readFile(new URL('assets/manifest.json', game)));
  assert.equal(manifest.sprites.npc_lili, 'sprites/npc_lili.json');
  const sheet = JSON.parse(await readFile(new URL('assets/sprites/npc_lili.json', game)));
  assert.equal(sheet.actions.idle.dirs.length, 8);
  for (const dir of sheet.actions.idle.dirs) for (const frame of dir) assert.ok(sheet.frames[frame]);
});

test('the plaza mounts Lili and battle stats include the bonus', async () => {
  const main = await readFile(new URL('build/main-B5fPZH1M.js', game), 'utf8');
  assert.match(main, /import \{ mountLili, liliStatBonus \} from "\.\.\/standalone-lili\.js";/);
  assert.match(main, /v\[x\]\+=a\.stats\[x\]-1\+liliStatBonus\(a,x\)/);
  assert.match(main, /mountLili\(\{lobby:ce,showDialog:qe,getCharacter:\(\)=>st\(a\),saveCharacter:io,translate:S\}\)/);
});
