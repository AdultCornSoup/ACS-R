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
      "\nwindow.openChronoCreator = () => { Gt.hide(); aG(0,c=>{if(c){io(c);window.chronoCreated=c.id}}); };"+
      "\nwindow.openChronoTalents = () => LG(window.chronoCreated,{onBack(){}});"+
      "\nwindow.seedChronoTalents = () => { const c=st(window.chronoCreated); c.jobLevel=50;c.talents={...c.talents,[CHRONO_JOB+'.3.paw_might']:5,[CHRONO_JOB+'.3.sweep']:1,[CHRONO_JOB+'.3.light']:5,[CHRONO_JOB+'.3.guard']:1,[CHRONO_JOB+'.0.mark']:5,[CHRONO_JOB+'.0.field']:1,[CHRONO_JOB+'.1.reach']:5,[CHRONO_JOB+'.1.wheel']:1,[CHRONO_JOB+'.2.pace']:5,[CHRONO_JOB+'.2.chime']:1};io(c); };",
  }));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  try {
    await page.waitForFunction(() => window.chronoTest && !document.querySelector("#sp-play").disabled, null, { timeout: 25000 });
    await page.evaluate(() => window.openChronoCreator());
    await page.locator("#cc-jobs button").filter({ hasText: "力力・時序行者" }).click();
    await page.locator("#cc-name").fill("力力試跑");
    await page.locator("#cc-ok").click();
    await page.waitForFunction(() => window.chronoCreated, null, { timeout: 8000 });
    await page.evaluate(() => window.openChronoTalents());
    await page.locator('#charpanel .tab-btn[data-tab="talents"]').click();
    const bottomTab=page.locator('#cp-trees [data-b="3"]'); if(await bottomTab.isVisible())await bottomTab.click();
    await page.locator('#cp-trees [data-t="chrono_walker_1.3.moon"]').click();
    await page.evaluate(() => window.seedChronoTalents());
    await page.evaluate(() => window.openChronoTalents());
    await page.locator('#charpanel .tab-btn[data-tab="talents"]').click();
    for (const id of ["chrono_moon","chrono_sweep","chrono_guard"]) await page.locator(`[data-chrono-skill="${id}"]`).click();
    assert.ok(await page.locator('[data-chrono-skill="chrono_field"]').isDisabled(), "Fourth optional skill cannot fit");
    console.log(await page.evaluate(() => Promise.race([window.chronoTest(), new Promise((_, reject) => setTimeout(() => reject(Error("Expedition smoke test timed out")), 80000))])));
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
  const face = sheets => {
    const canvas = document.createElement("canvas");
    jC(canvas, sheets);
    const pixels = canvas.getContext("2d").getImageData(0, 0, 96, 96).data;
    const extents = {left:96, top:96, right:-1, bottom:-1};
    for (let y=0;y<96;y++) for (let x=0;x<96;x++) {
      if (!pixels[(y*96+x)*4+3]) continue;
      extents.left=Math.min(extents.left,x); extents.top=Math.min(extents.top,y);
      extents.right=Math.max(extents.right,x); extents.bottom=Math.max(extents.bottom,y);
    }
    return { image: canvas.toDataURL(), ...extents };
  };
  const portrait = face(bare);
  check(portrait.image === face(one).image && portrait.image === face(two).image,
    "Bare, sword and two-handed sword use the same HUD face");
  check(portrait.top >= 8 && portrait.top <= 11 && portrait.bottom >= 72 &&
    portrait.bottom <= 79 && Math.abs((portrait.left + portrait.right)/2 - 47.5) <= 1,
    `Portrait keeps both ears in frame and centers the face: ${JSON.stringify({...portrait,image:undefined})}`);

  const equipped = st(window.chronoCreated);
  check(equipped?.job === CHRONO_JOB, "Created and reloaded the selected character");
  const sword = equipped.inventory.find(item => item.uid === equipped.equipped.weapon);
  check(sword?.itemId === 1101 && Ao(equipped,Ae[1163]) && !Ao(equipped,Ae[1201]), "Sword equip eligibility");
  const beforeStats = JSON.stringify(equipped.stats);
  const start = hero=>yg(hero).starts.map(item=>item.skill).join();
  check(start(equipped)===[CHRONO_PAW,CHRONO_MOON,"chrono_sweep","chrono_guard"].join(),
    "The actual four-slot selection persisted");
  check(e5(CHRONO_JOB).length===37,"37 native talent nodes plus starting paw");
  const blade = key=>It[CHRONO_JOB+".0."+key];
  const twenty={ [blade("mark").id]:5,[blade("tip").id]:3,[blade("field").id]:1,
    [blade("field_area").id]:4,[blade("edge").id]:5,[blade("heavy").id]:5,
    [blade("field_cd").id]:3,[blade("field_life").id]:3 };
  check(ob(blade("hunt"),CHRONO_JOB,50,twenty),"Can choose first branch capstone");
  twenty[blade("hunt").id]=1;
  check(!ob(blade("linger"),CHRONO_JOB,50,twenty),"Opposite capstone blocked");
  check(!Bk(blade("mark"),twenty),"Cannot refund a required talent");
  const inflated=Object.fromEntries(e5(CHRONO_JOB).map(n=>[n.id,n.maxRank]));
  const sanitized=PE(Object.entries(inflated),CHRONO_JOB,80);
  check(Object.values(sanitized).reduce((a,b)=>a+b,0)===50,"50-point cap even with excess Job levels");
  hI(equipped,"weapon");
  check(start(equipped)===[CHRONO_PAW,"chrono_sweep","chrono_guard"].join(), "Unequipped lunar skill is absent");
  check(X5(equipped,sword.uid) && JSON.stringify(equipped.stats) === beforeStats,
    "Re-equipping uses the existing item");
  io(equipped);
  console.log("chrono: creation, equipment and loadout verified");
  ve("charpanel");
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
  const sweep=game.weapons.find(w=>w.id==="chrono_sweep");
  const guard=game.weapons.find(w=>w.id==="chrono_guard");
  advance(23);
  mob(28);mob(40);mob(44);sweep.timer=guard.timer=0;
  advance(4);
  check(sweep.casts===1 && guard.casts===1 && game.buffValue("chronoGuard")===.2,`Sweep and guard work in expedition: ${sweep.casts}/${guard.casts}/${game.buffValue("chronoGuard")}`);
  const firstRun={skills:[...game.slots], moon:moon.casts, paw:paw.casts, sweep:sweep.casts, guard:guard.casts};
  game.state="over";
  Pc(true);
  check(document.querySelector("#go-title").textContent.length,"Actual settlement screen");
  cl();ve("gameover");
  const next=st(equipped.id);
  check(next.equipped.weapon===equipped.equipped.weapon && next.talents[CHRONO_JOB+".0.field"]===1,"Gear and points survive settlement");
  next.chronoSlots=["chrono_field","chrono_wheel","chrono_chime"];
  io(next);
  await Zi(st(next.id),undefined,{...An,pace:1},"prontera");
  await W.world3d.whenReady();
  const second=W;
  check(second!==game && second.slots.join()===[CHRONO_PAW,"chrono_field","chrono_wheel","chrono_chime"].join(),"New expedition has only new loadout");
  second.spawn=()=>{};second.updateEnemies=()=>{};second.state="playing";
  const source=second.player;
  const p={x:source.x,y:source.y};
  const nextAim=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)])
    .find(([x,y])=>!second.walk||second.walk.lineClear(p.x,p.y,p.x+60*x,p.y+60*y));
  check(nextAim,"No open lane to test all branches");
  [source.facingX,source.facingY]=nextAim;
  const gauge=second.spawnEnemy("poring",80,false,{x:p.x+nextAim[0]*18,y:p.y+nextAim[1]*18});
  const field=second.weapons.find(w=>w.id==="chrono_field");
  const wheel=second.weapons.find(w=>w.id==="chrono_wheel");
  const chime=second.weapons.find(w=>w.id==="chrono_chime");
  function nextFrames(n){for(let i=0;i<n;i++)second.advance(1/60);}
  nextFrames(106);
  check(field.casts>=1 && chronoSlowFactor(gauge,second.time)<1,"Armed mark activates a native field and slows an enemy");
  check(wheel.casts>=1 && gauge.hp<gauge.maxHp,"Returning projectile damages actual enemies");
  nextFrames(67);
  check(chime.casts>=1,"Three-beat chime releases in the second run");
  second.renderWorld();Es.render();
  return {job:def.id,firstRun,secondRun:{slots:second.slots,field:field.casts,wheel:wheel.casts,chime:chime.casts},settlement:true};

}
