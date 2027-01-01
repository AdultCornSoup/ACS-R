// The tower keeper bear in the real plaza: runs, stays in range, stops for a talk.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const repo = fileURLToPath(new URL("../", import.meta.url)), results = new URL("../test-results/tower-bear/", import.meta.url);
await mkdir(results, { recursive: true });
const shot = name => fileURLToPath(new URL(name, results));
const server = spawn("python3", ["serve_local.py", "--no-browser", "--port", "0"], { cwd: repo });
const url = await new Promise((resolve, reject) => {
  let output = ""; const timer = setTimeout(() => reject(Error("Test server did not start")), 10000);
  server.stdout.on("data", data => { output += data; const match = output.match(/http:\/\/127\.0\.0\.1:\d+\//); if (match) { clearTimeout(timer); resolve(match[0]); } });
  server.once("error", reject);
});
const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `
window.__bear={lobby:()=>ce,npc:()=>ce?.npcs.find(n=>n.id==='tower'),camera:ut,stop(){Es.ticker.stop();},start(){Es.ticker.start();},
 make(){const c={...OI('swordsman'),id:'bear-test',name:'布丁測試',slot:0,job:'swordsman',look:{gender:'m',hair:1,hairColor:0,cloth:0},record:II(),createdAt:Date.now(),level:60,jobLevel:50};io(c);window.dispatchEvent(new Event('ro-local-save-imported'));}};`;
const chrome = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const errors = [];
let browser;
try {
  browser = await chromium.launch({ ...(existsSync(chrome) ? { executablePath: chrome } : {}), headless: true, args: ["--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ locale: "zh-TW", viewport: { width: 900, height: 640 }, serviceWorkers: "block" });
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
  await page.route("**/cloud-save-config.json", route => route.fulfill({ json: {} }));
  await page.route("**/build/main-B5fPZH1M.js", route => route.fulfill({ contentType: "text/javascript", body: main + hook }));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__bear && !document.querySelector("#sp-play").disabled, null, { timeout: 120000 });
  await page.locator("#sp-play").click();
  await page.locator("#charselect:not(.hidden)").waitFor({ timeout: 15000 });
  await page.evaluate(() => window.__bear.make());
  await page.locator("#btn-play").click();
  await page.waitForFunction(() => window.__bear.npc()?.avatar && document.querySelector("#loading").classList.contains("hidden"), null, { timeout: 120000 });

  const home = { x: 2048 - 652, y: 2048 + 408 };
  await page.evaluate(({ x, y }) => { const l = window.__bear.lobby(); l.player.x = x + 200; l.player.y = y + 60; window.__bear.camera.targetZoom = .35; }, home);
  const seen = [];
  for (let i = 0; i < 24; i++) {
    await page.waitForTimeout(350);
    seen.push(await page.evaluate(() => { const n = window.__bear.npc(), s = n.view.children.find(c => c.sheet && c.visible); return { x: n.x, y: n.y, action: s.actionName, dir: s.dir }; }));
    if (i % 4 === 3) await page.screenshot({ path: shot(`run-${(i + 1) / 4}.png`) });
  }
  console.log(JSON.stringify(seen.map(s => [Math.round(s.x - home.x), Math.round(s.y - home.y), s.action, s.dir])));
  assert.ok(seen.every(s => Math.hypot(s.x - home.x, s.y - home.y) <= 150.5));
  assert.ok(seen.some(s => s.action === "walk") && new Set(seen.map(s => Math.round(s.x))).size > 3, "the bear runs");

  // Click-to-talk: walk over while the bear waits, then the tower panel opens.
  await page.evaluate(() => { const l = window.__bear.lobby(), n = window.__bear.npc(); l.moveTo(n.x, n.y); });
  await page.locator("#towerkeeper:not(.hidden)").waitFor({ timeout: 20000 });
  const before = await page.evaluate(() => { const n = window.__bear.npc(); return [n.x, n.y]; });
  await page.waitForTimeout(3000);
  assert.deepEqual(await page.evaluate(() => { const n = window.__bear.npc(); return [n.x, n.y]; }), before, "he waits while the panel is open");
  await page.screenshot({ path: shot("panel.png") });
  await page.evaluate(() => document.querySelector("#towerkeeper").classList.add("hidden"));
  await page.waitForTimeout(600);
  await page.screenshot({ path: shot("talk.png") });
  assert.deepEqual(errors, []);
  console.log("Tower bear: run, range, talk and panel passed");
} finally {
  await browser?.close();
  server.kill();
}
