import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import {
  buildLevel,
  validateLevel,
  createGame,
  stepGame,
  continueFromDown,
  teleportFloor,
  emptyPad,
  themeOf,
  CHAPTER_NAME,
} from '../ro-survivors-frontend-2026-12-02/standalone-mystery-challenge-sim.js';
import {
  LEADERBOARD_KEY,
  LEADERBOARD_LIMIT,
  MAX_NAME_LENGTH,
  DEFAULT_PLAYER_NAME,
  sanitizePlayerName,
  escapeHtml,
  loadLeaderboard,
  saveLeaderboard,
  submitScore,
  qualifiesForLeaderboard,
  loadMeta,
  saveMeta,
} from '../ro-survivors-frontend-2026-12-02/standalone-mystery-challenge-board.js';
import { mountLili } from '../ro-survivors-frontend-2026-12-02/standalone-lili.js';
import { startupModules } from '../scripts/build-startup-packs.mjs';

const gameDir = new URL('../ro-survivors-frontend-2026-12-02/', import.meta.url);

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: key => { map.delete(key); },
    clear: () => { map.clear(); },
  };
}

test('mystery challenge level builds 100 valid floors with boss and checkpoints', () => {
  const level = buildLevel();
  assert.equal(level.platforms.length, 100);
  assert.deepEqual(validateLevel(level), []);
  assert.equal(level.platforms[0].kind, 'start');
  assert.equal(level.platforms[99].kind, 'goal');
  assert.equal(level.platforms[9].kind, 'checkpoint');
  const boss = level.enemies.find(e => e.kind === 'boss');
  assert.ok(boss);
  assert.equal(boss.floor, 100);
  assert.equal(boss.hp, 3);
  assert.equal(CHAPTER_NAME[themeOf(1)], '糖霜玄關');
  assert.equal(CHAPTER_NAME[themeOf(100)], '月光大門');
});

test('single-player simulation handles movement, jumping, dropping, pickups, stomping and winning', () => {
  const g = createGame('erdi');
  assert.equal(g.players.length, 1);
  assert.equal(g.players[0].id, 'erdi');
  assert.equal(g.mode, 'play');

  const startX = g.players[0].x;
  for (let i = 0; i < 15; i++) stepGame(g, { ...emptyPad(), right: true }, 1 / 60);
  assert.ok(g.players[0].x > startX + 20, 'player should move right');

  // Jump upwards
  const startY = g.players[0].y;
  stepGame(g, { ...emptyPad(), jump: true }, 1 / 60);
  assert.ok(g.players[0].vy < -400, 'player should jump');
  assert.ok(g.players[0].y < startY);

  // Teleport to floor 2 and collect star pickup
  teleportFloor(g, 2);
  const star = g.level.pickups.find(p => p.floor === 2 && p.kind === 'star');
  assert.ok(star);
  g.players[0].x = star.x;
  g.players[0].y = star.y + 20;
  stepGame(g, emptyPad(), 1 / 60);
  assert.equal(g.picked.has(star.id), true);
  assert.equal(g.score, 50);

  // Teleport to floor 100, stomp boss 3 times, then enter Moon Gate to win
  teleportFloor(g, 100);
  const boss = g.enemies.find(e => e.kind === 'boss');
  assert.ok(boss);
  for (let hit = 0; hit < 3; hit++) {
    boss.state = 'walk';
    g.players[0].x = boss.x;
    g.players[0].y = boss.y - boss.h - 2;
    g.players[0].vy = 200;
    g.players[0].grounded = false;
    stepGame(g, emptyPad(), 1 / 60);
  }
  assert.equal(boss.state, 'dead');
  assert.equal(g.stomps, 3);
  const scoreBeforeDoor = g.score;
  assert.ok(scoreBeforeDoor >= 50 + 150 + 150 + 500);

  // Enter Moon Gate
  g.players[0].x = g.level.door.x + g.level.door.w / 2;
  g.players[0].y = g.level.door.y + g.level.door.h;
  stepGame(g, emptyPad(), 1 / 60);
  assert.equal(g.mode, 'win');
  assert.ok(g.score >= scoreBeforeDoor + 1000, 'win should award clear bonus');
});

test('losing all hearts transitions to down mode and continueFromDown revives at checkpoint', () => {
  const g = createGame('lili');
  teleportFloor(g, 15);
  assert.equal(g.players[0].checkpoint, 10);
  g.players[0].hearts = 1;
  g.players[0].invuln = 0;
  // Drop player below camera pit threshold to lose final heart
  g.players[0].grounded = false;
  g.players[0].y = g.camY + 950;
  stepGame(g, emptyPad(), 1 / 60);
  assert.equal(g.mode, 'down');

  continueFromDown(g);
  assert.equal(g.mode, 'play');
  assert.equal(g.players[0].hearts, 3);
  assert.equal(g.players[0].floor, 10);
});

test('leaderboard sanitizes names, escapes XSS, sorts descending and keeps strictly top 10', () => {
  const storage = createMemoryStorage();
  assert.equal(sanitizePlayerName('   '), DEFAULT_PLAYER_NAME);
  assert.equal(sanitizePlayerName('<script>alert(1)</script>'), 'scriptalert(1)/script'.slice(0, MAX_NAME_LENGTH));
  assert.equal([...sanitizePlayerName('一二三四五六七八九十一二三四五六七八九十')].length, MAX_NAME_LENGTH);
  assert.equal(escapeHtml('<img src="x" onerror=\'1\'>&'), '&lt;img src=&quot;x&quot; onerror=&#39;1&#39;&gt;&amp;');

  // Insert 12 scores; only top 10 should remain
  const scores = [120, 850, 300, 1500, 50, 990, 410, 2200, 650, 720, 1100, 180];
  scores.forEach((score, i) => {
    submitScore({ name: `玩家${i + 1}`, score, floor: 10 + i, stomps: i, hero: i % 2 ? 'lili' : 'erdi', createdAt: 1000 + i }, storage);
  });

  const board = loadLeaderboard(storage);
  assert.equal(board.length, LEADERBOARD_LIMIT);
  assert.deepEqual(board.map(e => e.score), [2200, 1500, 1100, 990, 850, 720, 650, 410, 300, 180]);

  // Submitting a score below 10th place does not enter the board
  const lowRes = submitScore({ name: '低分測試', score: 90, floor: 5, createdAt: 2000 }, storage);
  assert.equal(lowRes.madeBoard, false);
  assert.equal(lowRes.rank, null);
  assert.equal(lowRes.entries.length, 10);

  // Submitting a score that beats 10th place enters at the right rank and evicts the old 10th
  const highRes = submitScore({ name: '  冠軍力力  ', score: 3000, floor: 100, cleared: true, createdAt: 2001 }, storage);
  assert.equal(highRes.madeBoard, true);
  assert.equal(highRes.rank, 1);
  assert.equal(highRes.entry.name, '冠軍力力');
  assert.equal(highRes.entries.length, 10);
  assert.equal(highRes.entries[0].score, 3000);
  assert.equal(highRes.entries[9].score, 300);

  // Persistence round-trip & malformed JSON resilience
  assert.equal(loadLeaderboard(storage)[0].name, '冠軍力力');
  storage.setItem(LEADERBOARD_KEY, '{not valid json');
  assert.deepEqual(loadLeaderboard(storage), []);

  // Qualifies helper & meta storage
  const saved = saveLeaderboard([{ name: 'A', score: 500, floor: 20, createdAt: 1 }], storage);
  assert.equal(qualifiesForLeaderboard(10, saved), true);
  saveMeta({ best: 3000, muted: true, lastName: '力力迷' }, storage);
  assert.deepEqual(loadMeta(storage), { best: 3000, muted: true, lastName: '力力迷' });
});

test('Lili NPC exposes Mystery Challenge in all 5 languages', () => {
  const langs = [
    [0, 'Desafío misterioso'],
    [1, 'Mystery Challenge'],
    [2, '神秘挑戰'],
    [3, 'Desafio Misterioso'],
    [4, 'ミステリーチャレンジ'],
  ];
  for (const [idx, expected] of langs) {
    const dialogs = [];
    const lobby = { npcs: [], keys: new Set(), addNpc: (...args) => lobby.npcs.push({ id: args[0], talk: args[7] }) };
    mountLili({
      lobby,
      showDialog: (title, html, options) => dialogs.push({ title, html, options }),
      getCharacter: () => ({ id: 'a', stats: {} }),
      saveCharacter() {},
      translate: (...forms) => forms[idx],
    });
    lobby.npcs[0].talk();
    assert.ok(dialogs[0].options.some(o => o.label === expected), `expected "${expected}" for lang ${idx}`);
  }
});

test('mystery challenge is lazy-loaded and excluded from startup packs', async () => {
  const liliSrc = await readFile(new URL('standalone-lili.js', gameDir), 'utf8');
  assert.doesNotMatch(liliSrc, /^import.*standalone-mystery-challenge/m);
  assert.match(liliSrc, /import\(["']\.\/standalone-mystery-challenge\.js["']\)/);

  const html = await readFile(new URL('index.html', gameDir), 'utf8');
  const eager = await startupModules(gameDir.pathname, html);
  assert.equal(eager.some(m => m.includes('mystery-challenge')), false);

  // Verify WebP sprites and BGM exist in the lazy minigames directory
  await access(new URL('minigames/mystery-challenge/sprites/erdi/front-0.webp', gameDir));
  await access(new URL('minigames/mystery-challenge/sprites/lili/front-0.webp', gameDir));
  await access(new URL('minigames/mystery-challenge/sprites/mooncake/walk-1.webp', gameDir));
  await access(new URL('minigames/mystery-challenge/audio/bgm-loop.mp3', gameDir));
});

test('背景音樂在 MP3 的留白內循環，剛好 8 秒', async () => {
  const src = await readFile(new URL('standalone-mystery-challenge.js', gameDir), 'utf8');
  const [, file, start, length] = src.match(/const BGM = \{ file: "([^"]+)", start: ([\d.]+), length: ([\d.]+) \}/);
  assert.equal(Number(length), 8, '16 拍、120 BPM');
  assert.match(src, /node\.loopStart = BGM\.start;\s*node\.loopEnd = BGM\.start \+ BGM\.length;/);
  const mp3 = await readFile(new URL(`minigames/mystery-challenge/${file}`, gameDir));
  const seconds = mp3.length * 8 / 320000; // 320 kbps 固定位元率
  assert.ok(seconds >= Number(start) + Number(length) + 0.2, `檔案只有 ${seconds} 秒，循環終點後要有留白`);
});
