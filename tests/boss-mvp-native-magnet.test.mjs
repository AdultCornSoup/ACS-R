import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const bundle = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");

test("Boss, MVP, and miniboss defeats invoke native vacuum after loot has spawned", () => {
  const killStart = bundle.indexOf("killEnemy(e,t=!1)");
  const endlessStart = bundle.indexOf("endlessDeath(e)");
  assert.notEqual(killStart, -1, "normal kill handler exists");
  assert.notEqual(endlessStart, -1, "endless kill handler exists");

  const normalEnd = bundle.indexOf("mysteryDrop(e,t,s,n)", killStart);
  const normalKill = bundle.slice(killStart, normalEnd);
  assert.match(normalKill, /this\\.dropEnemyGear\\(e,m,i,rolls\\)/);
  assert.match(normalKill, /this\\.dropJewel\\(e,roll,null\\)/);
  assert.match(normalKill, /e\\.def\\.boss==="boss"\\|\\|e\\.def\\.boss==="mvp"\\|\\|e\\.def\\.boss==="mini"\\)\\&\\&this\\.vacuum\\(\\)/);
  assert.ok(normalKill.indexOf("this.dropEnemyGear(e,m,i,rolls)") < normalKill.indexOf("this.vacuum()"), "vacuum runs after gear drops");
  assert.ok(normalKill.indexOf("this.dropGem(e.x+") < normalKill.indexOf("this.vacuum()"), "vacuum runs after boss gems");

  const endlessEnd = bundle.indexOf("endlessMob(e,t,s", endlessStart);
  const endlessKill = bundle.slice(endlessStart, endlessEnd);
  assert.match(endlessKill, /e\\.def\\.boss==="boss"\\|\\|e\\.def\\.boss==="mvp"\\|\\|e\\.def\\.boss==="mini"\\)\\&\\&this\\.vacuum\\(\\)/);
  assert.ok(endlessKill.indexOf("this.vacuum()") < endlessKill.indexOf("this.endless.onKill(e)"), "endless vacuum runs after boss processing");

  assert.match(normalKill, /e\\.def\\.boss==="mini"/, "miniboss trigger is included");
});

test("Boss, MVP, and miniboss use the game's existing magnet vacuum and pickup collection path", () => {
  const vacuumStart = bundle.indexOf("vacuum(e=!0)");
  const pickupStart = bundle.indexOf("updatePickups(e)", vacuumStart);
  assert.notEqual(vacuumStart, -1, "native vacuum method exists");
  assert.notEqual(pickupStart, -1, "native pickup update method exists");
  const nativeVacuum = bundle.slice(vacuumStart, pickupStart);
  assert.match(nativeVacuum, /s\\.magnet=!0,s\\.vacuum=!0/);
  assert.match(nativeVacuum, /s\\.kind==="meat"\\|\\|s\\.kind==="magnet"/);
  assert.match(bundle.slice(pickupStart, pickupStart + 2600), /this\\.collect\\(i\\)/);
});
