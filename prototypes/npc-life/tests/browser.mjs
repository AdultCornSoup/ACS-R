import { chromium } from '/tmp/npc-life-pw/node_modules/playwright/index.mjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const Engine = require(path.join(root, 'src/sim/engine.js'));
const html = path.join(root, 'dist/npc-life.html');
const shotDir = path.join(root, 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });

const fileUrl = 'file://' + html;

function stealHolders(world) {
  const rows = [];
  Object.keys(world.memories).forEach((id) => {
    (world.memories[id] || []).forEach((m) => {
      if (m.event === 'steal_bread') rows.push({ id, distortion: m.distortion, source: m.source, text: m.text });
    });
  });
  return rows;
}

async function shot(page, name) {
  const p = path.join(shotDir, name);
  await page.screenshot({ path: p, fullPage: true });
  return p;
}

const browser = await chromium.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: true,
  args: ['--allow-file-access-from-files']
});

const results = {};

// A
{
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(fileUrl);
  await page.waitForFunction(() => window.NPCLife && window.NPCLife.getWorld);
  await page.evaluate(() => {
    const w = window.NPCLife.getWorld();
    w.player.x = 198; w.player.y = 180;
    w.npcs.baker.x = 198; w.npcs.baker.y = 174; w.npcs.baker.loc = 'bakery';
    w.npcs.sister.x = 200; w.npcs.sister.y = 176; w.npcs.sister.loc = 'bakery';
  });
  await shot(page, 'A1-before-steal.png');
  const steal = await page.evaluate(() => window.NPCLife.steal());
  await page.evaluate(() => window.NPCLife.skipDays(3));
  await page.evaluate(() => {
    window.NPCLife.openObs();
    const body = document.getElementById('obs-body');
    const hit = Array.from(body.querySelectorAll('div')).find((el) => /偷|搶走|洗劫/.test(el.textContent || ''));
    if (hit) hit.scrollIntoView();
  });
  await shot(page, 'A2-observer-rumors.png');
  const holders = await page.evaluate(() => {
    const w = window.NPCLife.getWorld();
    const rows = [];
    Object.keys(w.memories).forEach((id) => {
      (w.memories[id] || []).forEach((m) => {
        if (m.event === 'steal_bread') rows.push({ id, name: w.npcs[id].name, distortion: m.distortion, source: m.source, text: m.text });
      });
    });
    return rows;
  });
  const explain = await page.evaluate(() => window.NPCLife.talk('keeper', 'explain'));
  await shot(page, 'A3-explain.png');
  results.A = { steal, holders, explain, errors, distorted: holders.some((h) => h.distortion > 0), spread: holders.length };
  await page.close();
}

// B
{
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(fileUrl);
  await page.waitForFunction(() => window.NPCLife && window.NPCLife.getWorld);
  await page.evaluate(() => window.NPCLife.startExp(['baker']));
  await page.waitForTimeout(400);
  await shot(page, 'B1-expedition.png');
  await page.evaluate(() => window.NPCLife.down('baker'));
  await page.evaluate(() => {
    const w = window.NPCLife.getWorld();
    // leave baker downed; keep player away
    if (w.expedition) {
      const baker = w.expedition.units.find((u) => u.id === 'baker');
      const player = w.expedition.units.find((u) => u.id === 'player');
      if (baker && player) { player.x = baker.x + 200; player.y = baker.y; }
    }
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const w = window.NPCLife.getWorld();
    if (w.expedition) {
      const baker = w.expedition.units.find((u) => u.id === 'baker');
      if (baker) baker.downedT = 21;
    }
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const w = window.NPCLife.getWorld();
    if (w.expedition && w.expedition.hearts && w.expedition.hearts[0]) {
      const h = w.expedition.hearts[0];
      const player = w.expedition.units.find((u) => u.id === 'player');
      player.x = h.x; player.y = h.y;
    }
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => { if (window.NPCLife.getWorld().expedition) window.NPCLife.retreat(); });
  const afterDeath = await page.evaluate(() => {
    const w = window.NPCLife.getWorld();
    return { bakerAlive: w.npcs.baker.alive, bakery: w.shops.bakery, usurper: w.usurper, sisterMood: w.npcs.sister.mood };
  });
  await shot(page, 'B2-after-death.png');
  await page.evaluate(() => window.NPCLife.skipDays(2));
  const seance = await page.evaluate(() => window.NPCLife.seance('baker', 8));
  const afterRevive = await page.evaluate(() => {
    const w = window.NPCLife.getWorld();
    return { bakerAlive: w.npcs.baker.alive, bakeryOpen: w.shops.bakery.open, owner: w.shops.bakery.owner };
  });
  await page.evaluate(() => window.NPCLife.openObs());
  await shot(page, 'B3-after-seance.png');
  results.B = { afterDeath, seance, afterRevive, errors };
  await page.close();
}

// C
{
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(fileUrl);
  await page.waitForFunction(() => window.NPCLife && window.NPCLife.getWorld);
  await page.evaluate(() => window.NPCLife.startExp(['baker', 'rival']));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.NPCLife.down('baker'));
  await page.waitForTimeout(2500);
  const obs = await page.evaluate(() => {
    const w = window.NPCLife.getWorld();
    const exp = w.expedition;
    return {
      units: exp ? exp.units.map((u) => ({ id: u.id, downed: u.downed, alive: u.alive, x: u.x, y: u.y })) : null,
      why: w.why.filter((x) => /扶|倒地|假裝/.test(x.action)).slice(-8),
      log: exp ? exp.log : []
    };
  });
  await shot(page, 'C1-rivals-rescue.png');
  await page.evaluate(() => { if (window.NPCLife.getWorld().expedition) window.NPCLife.retreat(); });
  results.C = { obs, errors };
  await page.close();
}

// D zero intervention 7 days from real sim logs
{
  const seed = 20261227;
  const w = Engine.createWorld(seed);
  Engine.simulateDays(w, 7);
  const stories = [];
  const interesting = w.log.filter((e) => /偷|傳聞|吵|哀悼|葬禮|接手|糖果雨|信件|怪味|攤位|遠征|去世|復活|澄清|滑倒/.test(e.text));
  // pick three distinct emergent beats with day numbers
  const picks = [];
  for (const e of interesting) {
    if (picks.length >= 3) break;
    if (!picks.some((p) => p.text === e.text)) picks.push(e);
  }
  while (picks.length < 3 && w.log[picks.length]) picks.push(w.log[picks.length + 3] || w.log[picks.length]);
  results.D = {
    seed,
    days: 7,
    stories: picks.slice(0, 3).map((e) => ({ day: e.day, period: e.period, text: e.text })),
    logSample: w.log.slice(0, 12).map((e) => 'D' + e.day + ' ' + e.text)
  };
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  await page.goto(fileUrl);
  await page.waitForFunction(() => window.NPCLife && window.NPCLife.getWorld);
  await page.evaluate((seed) => { window.NPCLife.setSeed(seed); window.NPCLife.skipDays(7); window.NPCLife.openObs(); }, seed);
  await shot(page, 'D1-seven-days-observer.png');
  await page.close();
}

// mobile 390
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(fileUrl);
  await page.waitForFunction(() => window.NPCLife && window.NPCLife.getWorld);
  await shot(page, 'M1-mobile-390.png');
  const box = await page.locator('#stick').boundingBox();
  const interact = await page.locator('#btn-interact').boundingBox();
  results.mobile = { errors, stick: box, interact, width: 390 };
  await page.close();
}

await browser.close();
fs.writeFileSync(path.join(shotDir, 'browser-results.json'), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
