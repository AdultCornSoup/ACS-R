// 小青 (Chung E) as a pet. It is registered with the other pets in the main
// bundle: the pet id is the monster id, so the egg drops from 小青 like the
// other monster pets do (0.1% a kill, see Ft()/dropPickup).
//
// Abilities: exactly the queen ant's (蟻后 / "maya": armor +3, max HP +8%,
// +8 HP/s) plus crit chance +20% and crit damage +10%. Like every pet bonus
// they scale with the intimacy tier (x0.5 / x0.75 / x1 at 忠誠).

export const CHUNG_E_ID = "chung_e";
export const CHUNG_E_EGG = 9151;
export const CHUNG_E_CRIT_CHANCE = 0.2;
export const CHUNG_E_CRIT_DAMAGE = 0.1;

// 小青 only walks the Lantern Festival (燈籠節) stage. Seasonal stages hand out no
// pet eggs, so the drop code lets the festival's own residents through, the
// way it does for the Evil Snake Lord's egg.
export const isChungEPet = pet => pet?.id === CHUNG_E_ID;

// The standing girl is 62-70 px tall in the monster sheet; at the usual pet scale
// of 0.9 she is about 60 px, like Dokebi, well under the player (88).
export const CHUNG_E_PET = Object.freeze({
  scale: 0.9,
  extraGap: 0,
  hint(text) {
    return text(
      "Derrota a Chung E en el Festival de los Faroles: un 0,1 % de probabilidad base de que caiga su huevo.",
      "Defeat Chung E in the Lantern Festival for a 0.1% base chance to drop its pet egg.",
      "在龍之城燈籠祭擊敗小青，有 0.1% 基礎機率掉落寵物蛋。",
      "Derrote Chung E no Festival das Lanternas para ter 0,1% de chance base de obter seu ovo.",
      "灯籠祭でチュンイーを倒すと、基本確率0.1%でペットの卵をドロップします。"
    );
  },
  lines(text) {
    return {
      start: [text("¡Vamos, yo te sigo!", "Let's go, I'm right behind you!", "走吧，小青跟著你！", "Vamos, estou logo atrás!", "行こう、ついていくよ！")],
      hurt: [text("¡Cuidado, déjame ayudarte!", "Careful, let me help!", "小心，讓小青來幫你！", "Cuidado, deixe-me ajudar!", "気をつけて、手伝うよ！")],
      streak: [text("¡Qué bien peleas!", "You fight so well!", "你好厲害喔！", "Você luta muito bem!", "すごい、強いね！")],
      death: [text("Descansemos un poco…", "Let's rest a little…", "先休息一下吧…", "Vamos descansar um pouco…", "ちょっと休もう…")],
    };
  },
});

// Crit chance / crit damage bonuses in the shape the pet table uses:
// apply(stats, mult) and text(mult). `translate` is the game's d().
export function chungEBonuses(translate) {
  const pct = value => Math.round(value * 1000) / 10;
  return [
    Object.freeze({
      apply: (stats, mult) => { stats.critChance = (stats.critChance ?? 0) + CHUNG_E_CRIT_CHANCE * mult; },
      text: mult => translate("+{0}% de crítico", { 0: pct(CHUNG_E_CRIT_CHANCE * mult) }),
    }),
    Object.freeze({
      apply: (stats, mult) => { stats.critMult = (stats.critMult ?? 0) + CHUNG_E_CRIT_DAMAGE * mult; },
      text: mult => translate("+{0}% de daño crítico", { 0: pct(CHUNG_E_CRIT_DAMAGE * mult) }),
    }),
  ];
}
