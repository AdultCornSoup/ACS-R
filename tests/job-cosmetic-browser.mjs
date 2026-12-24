import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = new URL("../", import.meta.url);
const results = new URL("test-results/job-cosmetic/", root);
await mkdir(results, { recursive: true });
const main = await readFile(new URL("ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", root), "utf8");
const server = spawn("python3", ["serve_local.py", "--no-browser", "--port", "0"], { cwd: fileURLToPath(root) });
let browser;
try {
  const url = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error("Local server timeout")), 15000);
    server.stdout.on("data", chunk => {
      const address = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (address) { clearTimeout(timeout); resolve(address[0]); }
    });
    server.once("error", reject);
  });
  browser = await chromium.launch({ headless: true, args: ["--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ locale: "zh-TW", serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", error => errors.push("pageerror: " + error.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push("console: " + msg.text()); });
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => localStorage.setItem("ro-survivors:settings", JSON.stringify({ lang: "zh-TW", muted: true })));
  await page.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
  const fixture = [
    'import {progressStorage as fixtureProgress} from "../save-storage.js";',
    'window.jobCosmeticTest = {',
    '  make() {',
    '    const knuckle = { uid: "knuckle", itemId: 1801, tier: 4, quality: 3, refine: 0, cards: [null], affixes: [] };',
    '    io({ ...OI("monk"), starterGiven: true, id: "champ", name: "champ", slot: 0, job: "monk", advancedJob: "champion", level: 99, jobLevel: 60,',
    '      look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, record: II(), createdAt: Date.now(), equipped: { weapon: "knuckle" } }); Yo({ ...Pt(), inventory: [...Pt().inventory.filter(i => i.uid !== "knuckle"), knuckle] });',
    '  },',
    '  panel: () => { A3("champ"); },',
    '  saved: () => { const c = st("champ"); return { job: c.job, advancedJob: c.advancedJob, cosmeticJob: c.cosmeticJob ?? null, promotion: c.promotion ?? null }; },',
    '  flush: () => fixtureProgress.flush(),',
    '  town: () => ce,',
    '  leave: () => { Gt.hide(); Ws(); },',
    '  async enma() {',
    '    const hero = st("champ");',
    '    const gear = { ...Qs(hero), weapon: 1199 };',
    '    const out = {};',
    '    for (const id of ["champion", "monk", "acolyte"]) {',
    '      const look = { ...characterSpriteLook({ ...hero, cosmeticJob: id === "champion" ? undefined : id }) };',
    '      delete look.jobCosmetic; if (id !== "champion") look.jobCosmetic = id;',
    '      const p = await Ta(Cn(hero), look, gear);',
    '      const f = await Ta(Cn(hero), { ...look, formless: true }, { ...gear, formless: true });',
    '      out[id] = { weapon: !!p.weapon, formless: f.formless === true, body: p.body };',
    '    }',
    '    out.distinct = out.champion.body !== out.monk.body && out.monk.body !== out.acolyte.body;',
    '    delete out.champion.body; delete out.monk.body; delete out.acolyte.body;',
    '    return out;',
    '  },',
    '  game: () => W,',
    '  setCosmetic: job => { const c = st("champ"); if (job) c.cosmeticJob = job; else delete c.cosmeticJob; io(c); },',
    '  async scene(kind) {',
    '    const hero = st("champ");',
    '    const gear = Qs(hero);',
    '    const sheets = kind === "town" ? ce?.player?.sprite?.sheets : W?.player?.sprite?.sheets;',
    '    const ref = {};',
    '    for (const id of ["champion", "monk", "acolyte"]) ref[id] = (await Ta(id, { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, gear)).body;',
    '    return { body: sheets?.body ?? null, weapon: !!sheets?.weapon, matches: Object.fromEntries(Object.entries(ref).map(([id, b]) => [id, b === sheets?.body])), job: hero.job, advancedJob: hero.advancedJob, cosmeticJob: hero.cosmeticJob ?? null, skills: Object.keys(hero.talents ?? {}).length };',
    '  },',
    '  async battle() { Gt.hide(); Ws(); await Zi(st("champ"), undefined, { ...An }, "prontera"); await W.world3d.whenReady(); },',
    '  async bodies() {',
    '    const hero = st("champ");',
    '    const gear = Qs(hero);',
    '    const shown = await Ta(Cn(hero), characterSpriteLook(hero), gear);',
    '    const ref = {};',
    '    for (const id of ["champion", "monk", "acolyte"]) ref[id] = await Ta(id, { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, gear);',
    '    return {',
    '      matches: Object.fromEntries(Object.entries(ref).map(([id, p]) => [id, p.body === shown.body])),',
    '      weapon: !!shown.weapon, gearWeapon: gear.weapon ?? null,',
    '      job: hero.job, advancedJob: hero.advancedJob, cosmeticJob: hero.cosmeticJob ?? null, appearance: Yf(hero),',
    '    };',
    '  },',
    '};',
  ].join("\n");
  await page.route("**/build/main-B5fPZH1M.js", route => route.fulfill({ contentType: "text/javascript", body: main + "\n" + fixture }));
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator("#sp-play:enabled").waitFor({ timeout: 90000 });
  await page.evaluate(() => window.jobCosmeticTest.make());
  const bodies = () => page.evaluate(() => window.jobCosmeticTest.bodies());
  const saved = () => page.evaluate(() => window.jobCosmeticTest.saved());
  const shot = name => page.screenshot({ path: fileURLToPath(new URL(name, results)) });

  await page.locator("#sp-play").click();
  await page.locator("#charselect:not(.hidden)").waitFor();
  await page.evaluate(() => window.jobCosmeticTest.panel());
  await page.locator("#charpanel:not(.hidden)").waitFor();
  await page.locator('#charpanel [data-tab="cos"]').click();
  const chip = page.locator('#cp-cos-filters .inv-chip[data-s="job"]');
  await chip.waitFor();
  console.log("chip:", await chip.textContent(), "| filters:", await page.locator("#cp-cos-filters").textContent());
  await chip.click();
  const cells = page.locator("#cp-cos [data-job-cosmetic]");
  await cells.first().waitFor();
  const options = await cells.evaluateAll(els => els.map(e => e.dataset.jobCosmetic));
  console.log("options:", options, await cells.allTextContents());
  assert.deepEqual(options, ["champion", "monk", "acolyte"]);
  await page.waitForTimeout(800);
  await shot("01-job-slot.png");

  let b = await bodies();
  console.log("default:", JSON.stringify(b));
  assert.equal(b.matches.champion, true);

  await page.locator('#cp-cos [data-job-cosmetic="monk"]').click();
  await page.waitForTimeout(500);
  b = await bodies();
  console.log("preview monk:", JSON.stringify(b.matches), b.cosmeticJob);
  assert.equal(b.matches.monk, true, "preview shows monk body");
  assert.equal(b.cosmeticJob, null, "preview does not save");
  await shot("02-preview-monk.png");
  await page.locator("#cp-cos-detail [data-cos-use]").click();
  await page.waitForTimeout(300);
  assert.deepEqual(await saved(), { job: "monk", advancedJob: "champion", cosmeticJob: "monk", promotion: null });

  await page.locator('#cp-cos [data-job-cosmetic="acolyte"]').click();
  await page.waitForTimeout(300);
  await page.locator("#cp-cos-detail [data-cos-use]").click();
  await page.waitForTimeout(300);
  await page.waitForTimeout(500);
  b = await bodies();
  console.log("applied acolyte:", JSON.stringify(b));
  assert.equal(b.matches.acolyte, true);
  assert.equal(b.weapon, true, "knuckle still drawn on acolyte body");
  assert.equal(b.job, "monk");
  assert.equal(b.advancedJob, "champion");
  assert.equal(b.appearance.jobCosmetic, "acolyte");
  assert.equal(b.appearance.job, "monk");
  await shot("03-applied-acolyte.png");

  await page.locator('#charpanel [data-tab="equip"]').click();
  await page.waitForTimeout(500);
  b = await bodies();
  assert.equal(b.matches.acolyte, true);
  await shot("04-equip-tab.png");

  await page.evaluate(() => window.jobCosmeticTest.flush());
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#sp-play:enabled").waitFor({ timeout: 90000 });
  assert.equal((await saved()).cosmeticJob, "acolyte");
  b = await bodies();
  assert.equal(b.matches.acolyte, true, "after reload");

  await page.locator("#sp-play").click();
  await page.locator("#charselect:not(.hidden)").waitFor();
  await page.waitForTimeout(1500);
  await shot("05-charselect.png");


  // Town (south gate / Prontera) and battle show the saved 服事 body; the real job stays 武術宗師.
  const scene = kind => page.evaluate(k => window.jobCosmeticTest.scene(k), kind);
  await page.locator("#cp-back").click().catch(() => {});
  await page.locator("#btn-play").click();
  await page.waitForFunction(() => window.jobCosmeticTest.town()?.player?.sprite?.sheets?.body, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  let sc = await scene("town");
  console.log("town acolyte:", JSON.stringify({ ...sc, body: !!sc.body }));
  assert.equal(sc.matches.acolyte, true, "town shows acolyte body");
  assert.equal(sc.weapon, true, "town weapon drawn");
  assert.equal(sc.job, "monk");
  assert.equal(sc.advancedJob, "champion");
  await shot("07-town-acolyte.png");

  await page.evaluate(() => window.jobCosmeticTest.battle());
  await page.waitForFunction(() => window.jobCosmeticTest.game()?.player?.sprite?.sheets?.body, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  sc = await scene("battle");
  console.log("battle acolyte:", JSON.stringify({ ...sc, body: !!sc.body }));
  assert.equal(sc.matches.acolyte, true, "battle shows acolyte body");
  assert.equal(sc.weapon, true, "battle weapon drawn");
  assert.equal(sc.job, "monk");
  assert.equal(sc.advancedJob, "champion");
  await shot("08-battle-acolyte.png");

  // Switch to 武道家 and re-enter battle.
  await page.evaluate(() => window.jobCosmeticTest.setCosmetic("monk"));
  await page.evaluate(() => window.jobCosmeticTest.battle());
  await page.waitForTimeout(1500);
  sc = await scene("battle");
  console.log("battle monk:", JSON.stringify({ ...sc, body: !!sc.body }));
  assert.equal(sc.matches.monk, true, "battle shows monk body");
  await page.evaluate(() => window.jobCosmeticTest.setCosmetic("acolyte"));

  await page.evaluate(() => window.jobCosmeticTest.leave());
  await page.evaluate(() => window.jobCosmeticTest.panel());
  await page.locator('#charpanel [data-tab="cos"]').click();
  await page.locator('#cp-cos-filters .inv-chip[data-s="job"]').click();
  await page.locator('#cp-cos [data-job-cosmetic="champion"]').click();
  await page.locator("#cp-cos-detail [data-cos-use]").click();
  await page.waitForTimeout(400);
  assert.equal((await saved()).cosmeticJob, null);
  b = await bodies();
  assert.equal(b.matches.champion, true, "default restored");
  await shot("06-restored.png");

  console.log("enma:", JSON.stringify(await page.evaluate(() => window.jobCosmeticTest.enma())));
  console.log("errors:", errors);
  assert.deepEqual(errors.filter(e => !/net::ERR_FAILED|Failed to load resource|fonts\.googleapis/.test(e)), []);
  console.log("job cosmetic browser test passed");
} finally {
  await browser?.close();
  server.kill();
}
