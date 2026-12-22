import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LILI_NPC, LILI_STATS, LILI_REWARD, LILI_WEEKLY_WINS, rpsResult, liliStatBonus, grantLiliBonus, playLili, mountLili,
  liliWeek, liliWinsThisWeek, liliCapped }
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

test('weeks start on Monday 00:00 local time', () => {
  assert.equal(liliWeek(new Date(2026, 11, 14, 0, 0)), '2026-12-14');   // Monday
  assert.equal(liliWeek(new Date(2026, 11, 16, 4, 0)), '2026-12-14');   // Wednesday
  assert.equal(liliWeek(new Date(2026, 11, 20, 23, 59)), '2026-12-14'); // Sunday night
  assert.equal(liliWeek(new Date(2026, 11, 21, 0, 0)), '2026-12-21');   // next Monday
  assert.equal(liliWeek(new Date(2027, 0, 2)), '2026-12-28');           // across the year
});

test('only a win saves the character and counts toward the weekly cap', () => {
  const saved = [];
  const now = () => new Date(2026, 11, 16, 12);
  const character = { id: 'a', stats: {} };
  const io = { getCharacter: () => character, saveCharacter: value => saved.push(structuredClone(value)), now };
  // random() -> 0 makes Lili throw scissors.
  assert.equal(playLili({ hand: 'paper', random: () => 0, ...io }).result, 'lose');
  assert.equal(playLili({ hand: 'scissors', random: () => 0, ...io }).result, 'draw');
  assert.equal(saved.length, 0);
  const round = playLili({ hand: 'rock', random: () => 0, ...io });
  assert.deepEqual(round, { hand: 'rock', npc: 'scissors', result: 'win', stat: 'str', total: LILI_REWARD, wins: 1 });
  assert.deepEqual(saved, [{ id: 'a', stats: {}, liliBonus: { str: 10 }, liliWins: { week: '2026-12-14', count: 1 } }]);
  for (let i = 2; i <= LILI_WEEKLY_WINS; i++) assert.equal(playLili({ hand: 'rock', random: () => 0, ...io }).wins, i);
  assert.equal(liliCapped(character, now()), true);
  assert.equal(character.liliBonus.str, 10 * LILI_WEEKLY_WINS);
  const capped = playLili({ hand: 'rock', random: () => 0, ...io });
  assert.equal(capped.result, 'capped');
  assert.equal(character.liliBonus.str, 10 * LILI_WEEKLY_WINS);
  assert.equal(saved.length, LILI_WEEKLY_WINS);
  // Losses never count; next Monday the cap resets.
  const monday = () => new Date(2026, 11, 21, 0, 0, 1);
  assert.equal(liliWinsThisWeek(character, monday()), 0);
  assert.deepEqual(playLili({ hand: 'rock', random: () => 0, ...io, now: monday }).wins, 1);
  assert.deepEqual(character.liliWins, { week: '2026-12-21', count: 1 });
});

test('Lili offers 猜拳 and 神秘挑戰, plays RPS in Traditional Chinese and stops RPS at the cap', () => {
  const npcs = [], dialogs = [], launched = [];
  const lobby = { npcs, keys: new Set(), closeMenu() {},
    addNpc: (id, sheet, name, action, x, y, dir, talk) => npcs.push({ id, sheet, name, action, x, y, dir, talk }) };
  const character = { id: 'a', name: '諾亞', stats: {} };
  let draw = 0;
  const now = () => new Date(2026, 11, 16, 12);
  mountLili({ lobby, showDialog: (title, html, options) => dialogs.push({ title, html, options }),
    getCharacter: () => character, saveCharacter() {}, openMysteryChallenge: opts => launched.push(opts),
    random: () => draw, now });
  assert.equal(npcs.length, 1);
  assert.deepEqual({ ...npcs[0], talk: undefined }, { id: 'lili', sheet: 'npc_lili', name: '力力', action: '跟力力玩',
    x: LILI_NPC.x, y: LILI_NPC.y, dir: 0, talk: undefined });
  npcs[0].talk();
  assert.equal(dialogs[0].title, '力力');
  assert.deepEqual(dialogs[0].options.map(option => option.label), ['✊ 猜拳', '神秘挑戰', '離開']);
  // Mystery Challenge option launches the minigame with character name.
  dialogs[0].options[1].run();
  assert.equal(launched.length, 1);
  assert.equal(launched[0].characterName, '諾亞');
  // 猜拳 option opens the RPS duel dialog.
  dialogs[0].options[0].run();
  const rpsDialog = dialogs.at(-1);
  assert.match(rpsDialog.html, /決鬥!!/);
  assert.deepEqual(rpsDialog.options.map(option => option.label), ['✌️ 剪刀', '✊ 石頭', '✋ 布', '離開']);
  rpsDialog.options[2].run(); // 布 against scissors
  assert.match(dialogs.at(-1).html, /你很遜A/);
  rpsDialog.options[0].run(); // 剪刀 against scissors
  assert.match(dialogs.at(-1).html, /平手！/);
  rpsDialog.options[1].run(); // 石頭 against scissors
  assert.match(dialogs.at(-1).html, /你贏了!而我!輸了!!!/);
  assert.match(dialogs.at(-1).html, /STR \+10/);
  assert.deepEqual(character.liliBonus, { str: 10 });
  // The 10th win is allowed from an already open dialog; the 11th is not.
  character.liliWins = { week: '2026-12-14', count: 9 };
  rpsDialog.options[1].run();
  assert.match(dialogs.at(-1).html, /你贏了!而我!輸了!!!/);
  rpsDialog.options[1].run();
  assert.match(dialogs.at(-1).html, /下禮拜再回來吧 我要準備去找二弟論道了 啾咪~/);
  assert.equal(character.liliBonus.str, 20);
  // Even when RPS is capped, Mystery Challenge remains accessible.
  npcs[0].talk();
  dialogs.at(-1).options[0].run();
  assert.match(dialogs.at(-1).html, /下禮拜再回來吧 我要準備去找二弟論道了 啾咪~/);
  assert.deepEqual(dialogs.at(-1).options.map(option => option.label), ['神秘挑戰', '離開']);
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
  assert.match(main, /mountLili\(\{lobby:ce,showDialog:qe,getCharacter:\(\)=>st\(a\),saveCharacter:io,translate:S,audio:H\}\)/);
});
