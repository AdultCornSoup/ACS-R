// Start the existing pickup pipeline for only ground cards and equipment.
// Capturing the original visual values lets the normal magnet movement shrink
// and fade each item without replacing its collection or inventory logic.
export function vacuumBossLoot(game) {
  if (!Array.isArray(game?.pickups)) return 0;
  let count = 0;
  for (const pickup of game.pickups) {
    if (pickup.dead || (pickup.kind !== "loot" && pickup.kind !== "card")) continue;
    if (pickup.vacuumScaleX === undefined) {
      pickup.vacuumScaleX = pickup.sprite?.scale?.x ?? 1;
      pickup.vacuumScaleY = pickup.sprite?.scale?.y ?? pickup.vacuumScaleX;
      pickup.vacuumAlpha = pickup.sprite?.alpha ?? 1;
    }
    pickup.magnet = true;
    pickup.vacuum = true;
    count++;
  }
  return count;
}

// Called while the existing magnet update moves an item toward the player.
export function updateBossLootVacuumVisual(pickup, remainingDistance) {
  if (!pickup?.vacuum || (pickup.kind !== "loot" && pickup.kind !== "card") || !pickup.sprite?.scale?.set) return;
  const progress = Math.max(0.12, Math.min(1, Math.max(0, remainingDistance) / 160));
  pickup.sprite.scale.set(pickup.vacuumScaleX * progress, pickup.vacuumScaleY * progress);
  pickup.sprite.alpha = pickup.vacuumAlpha * progress;
}
