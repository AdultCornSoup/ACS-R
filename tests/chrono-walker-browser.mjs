import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const root = new URL("../", import.meta.url);
const main = await readFile(new URL("ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", root), "utf8");
const server = spawn("python3", ["serve_local.py", "--no-browser", "--port", "0"], { cwd: fileURLToPath(root) });
let browser;
try {
  const url = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error("Local server did not start")), 10000);
    server.stdout.on("data", data => {
      const match = String(data).match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (match) { clearTimeout(timeout); resolve(match[0]); }
    });
    server.once("error", reject);
  });
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
  });
  const context = await browser.newContext({ locale: "zh-TW", serviceWorkers: "block",
    viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = new Set(), failures = new Set();
  page.on("pageerror", error => errors.add(error.message));
  page.on("console", message => { if (message.text().startsWith("chrono:")) console.log(message.text()); });
  page.on("response", res => { if (res.status() >= 400) failures.add(res.url().replace(url,"/")); });
  // Deliberately silent local smoke test; do not request external audio or services.
  await page.route("**/*", route => {
    const request = route.request();
    if (/\/(?:bgm|sounds)\/|\.(?:wav|ogg|mp3|m4a|opus)(?:\?|$)/i.test(request.url())) return route.fulfill({ status: 204 });
    if (!request.url().startsWith(url)) return route.abort();
    return route.continue();
  });
  await page.route("**/build/main-B5fPZH1M.js", route => route.fulfill({
    contentType: "text/javascript", body: main + "\nwindow.chronoTest = " + smoke.toString() +
      "\nwindow.openChronoCreator = () => { Gt.hide(); aG(0,c=>{if(c){io(c);window.chronoCreated=c.id}}); };",
  }));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  try {
    await page.waitForFunction(() => window.chronoTest && !document.querySelector("#sp-play").disabled, null, { timeout: 25000 });
    await page.evaluate(() => window.openChronoCreator());
    await page.locator("#cc-jobs button").filter({ hasText: "力力・時序行者" }).click();
    await page.locator("#cc-name").fill("力力試跑");
    await page.locator("#cc-ok").click();
    await page.waitForFunction(() => window.chronoCreated, null, { timeout: 8000 });
    console.log(await page.evaluate(() => Promise.race([window.chronoTest(), new Promise((_, reject) => setTimeout(() => reject(Error("Expedition smoke test timed out")), 45000))])));
  } catch (error) {
    console.error("Browser errors:", [...errors], "HTTP failures:", [...failures].slice(0, 45));
    console.error((await page.locator("body").innerText()).slice(-1800));
    throw error;
  }
  assert.deepEqual([...errors], []);
} finally {
  server.kill();
  await browser?.close();
}

async function smoke() {
  const check = (value, reason) => { if (!value) throw new Error(reason); };
  const def = Wt.find(job => job.id === CHRONO_JOB);
  check(def?.start === CHRONO_PAW, "Creation job registry");
  check(re.icons.get(CHRONO_PAW) && re.icons.get(CHRONO_MOON), "Skill icon registration");
  const bare = await Ta(CHRONO_JOB, { gender: "f", hair: 1, hairColor: 0, cloth: 0 }, {});
  const one = await Ta(CHRONO_JOB, { gender: "f", hair: 1, hairColor: 0, cloth: 0 }, {weapon: 1101});
  const two = await Ta(CHRONO_JOB, { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, {weapon: 1163});
  check(bare.body && one.chronoPawBody === bare.body && two.body === one.body && !one.weapon,
    "A sword uses the embedded Lili atlas, with no duplicate weapon layer");
  check(one.body.actions.chrono_moon_cast.dirs[0].length === 10, "Synchronized sword action resolution");
  const equipped = st(window.chronoCreated);
  check(equipped?.job === CHRONO_JOB, "Created and reloaded the selected character");
  const sword = equipped.inventory.find(item => item.uid === equipped.equipped.weapon);
  check(sword?.itemId === 1101 && Ao(equipped,Ae[1163]) && !Ao(equipped,Ae[1201]), "Sword equip eligibility");
  const beforeStats = JSON.stringify(equipped.stats);
  check(yg(equipped).starts.map(item => item.skill).join() === [CHRONO_PAW,CHRONO_MOON].join(),
    "Both prototype skills equipped automatically for the slice");
  hI(equipped,"weapon");
  check(yg(equipped).starts.map(item => item.skill).join() === CHRONO_PAW,
    "Unequipped lunar skill is absent");
  check(X5(equipped,sword.uid) && JSON.stringify(equipped.stats) === beforeStats,
    "Re-equipping uses the existing item");
  io(equipped);
  console.log("chrono: creation, equipment and loadout verified");
  Es.ticker.stop();
  await Zi(st(equipped.id), undefined, {...An,pace:1}, "prontera");
  console.log("chrono: expedition constructed");
  await W.world3d.whenReady();
  check(W.slots.includes(CHRONO_PAW) && W.slots.includes(CHRONO_MOON), "Actual expedition skill slots");
  const game = W, player = game.player;
  // Stationary real engine enemies make the geometry deterministic while the
  // scene, weapon updates, native hit handling, clock and FX run unchanged.
  game.spawn = () => {};
  game.updateEnemies = () => {};
  const aim = Array.from({length: 8}, (_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)])
    .find(([dx,dy])=>[70,-70].every(r=>!game.walk || game.walk.lineClear(player.x, player.y, player.x+dx*r, player.y+dy*r)));
  check(aim, "Open ground for both target positions");
  const [dx,dy]=aim;
  const mob = r => game.spawnEnemy("poring", 12, false, {x:player.x+dx*r, y:player.y+dy*r});
  const front=mob(58), rear=mob(-58);
  check(front && rear, "Spawned two actual expedition targets");
  const moon = game.weapons.find(w=>w.id===CHRONO_MOON);
  const paw = game.weapons.find(w=>w.id===CHRONO_PAW);
  game.state="playing";
  for (const skill of game.weapons) skill.timer=30;
  moon.timer=0;
  [player.facingX,player.facingY]=aim;
  const advance = frames => { for(let i=0;i<frames;i++) game.advance(1/60); };
  const health=front.hp, back=rear.hp;
  advance(21);
  check(front.hp === health && chronoSlowFactor(front,game.time) === .65, "First crescent slows with no damage");
  advance(25);
  check(front.hp < health && rear.hp === back && moon.casts === 1 && moon.timer > 0, "Second crescent hits front once and leaves rear untouched");
  advance(27);
  const afterMoon = front.hp;
  paw.timer=0;
  advance(18);
  check(front.hp < afterMoon && rear.hp === back && paw.casts === 1, "Actual native paw hit and no rear damage");
  W.renderWorld();
  Es.render();
  return { job: def.id, sword: sword.itemId, skills: W.slots, moonHits: moon.casts, pawHits: paw.casts, rearUnaffected: rear.hp===back };
}
