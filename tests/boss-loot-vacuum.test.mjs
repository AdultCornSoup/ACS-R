import assert from "node:assert/strict";
import { test } from "node:test";
import { vacuumBossLoot, updateBossLootVacuumVisual } from "../ro-survivors-frontend-2026-12-02/standalone-boss-loot-vacuum.js";

function pickup(kind, { dead = false, scaleX = 1, scaleY = 1, alpha = 1 } = {}) {
  const item = { kind, dead, magnet: false, vacuum: false, sprite: { alpha, scale: {
    x: scaleX, y: scaleY,
    set(x, y) { this.x = x; this.y = y; }
  } } };
  return item;
}

test("Boss vacuum targets only live ground cards and equipment", () => {
  const card = pickup("card", { scaleX: 0.8, scaleY: 0.7, alpha: 0.9 });
  const gear = pickup("loot", { scaleX: 1.2, scaleY: 1.1 });
  const deadCard = pickup("card", { dead: true });
  const gem = pickup("gem_blue");
  const chest = pickup("chest");
  const game = { pickups: [card, gear, deadCard, gem, chest] };
  assert.equal(vacuumBossLoot(game), 2);
  for (const item of [card, gear]) {
    assert.equal(item.magnet, true);
    assert.equal(item.vacuum, true);
  }
  for (const item of [deadCard, gem, chest]) {
    assert.equal(item.magnet, false);
    assert.equal(item.vacuum, false);
  }
  assert.equal(card.vacuumScaleX, 0.8);
  assert.equal(card.vacuumScaleY, 0.7);
  assert.equal(card.vacuumAlpha, 0.9);
});

test("vacuum visuals shrink and fade as eligible items approach the player", () => {
  const item = pickup("loot", { scaleX: 1.4, scaleY: 1.2, alpha: 0.8 });
  vacuumBossLoot({ pickups: [item] });
  updateBossLootVacuumVisual(item, 80);
  assert.equal(item.sprite.scale.x, 0.7);
  assert.equal(item.sprite.scale.y, 0.6);
  assert.equal(item.sprite.alpha, 0.4);
  updateBossLootVacuumVisual(item, 0);
  assert.equal(item.sprite.scale.x, 1.4 * 0.12);
  assert.equal(item.sprite.alpha, 0.8 * 0.12);
});

test("repeated activation is safe and non-loot pickups are unaffected", () => {
  const card = pickup("card");
  const magnet = pickup("magnet");
  const game = { pickups: [card, magnet] };
  assert.equal(vacuumBossLoot(game), 1);
  updateBossLootVacuumVisual(card, 80);
  assert.equal(vacuumBossLoot(game), 1);
  assert.equal(card.vacuumScaleX, 1, "repeated activation preserves the original visual scale");
  assert.equal(magnet.vacuum, false);
  updateBossLootVacuumVisual(magnet, 10);
  assert.equal(magnet.sprite.alpha, 1);
});
