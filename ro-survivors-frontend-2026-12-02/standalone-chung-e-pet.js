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

// 「靈魂顯化」: 小青's stand from RagnaPlace sprite 1631 (JT_CHUNG_E_), where a
// translucent soul behind her fades in and out over 6 frames. The pet sheet
// chung_e_pet has that stand as "idle" (default) and the same stand with the
// soul removed as "idle_body". The switch is stored with 小青 in the pet store
// (pets.chung_e.soul = false when off; absent = on), so it survives reloads and
// travels with save codes / export like 寵物幻化.
//
// The loaded sheet keeps its frame textures, so switching swaps the contents of
// the idle action's direction arrays in place: every sprite already playing it
// (battle follower, town, other players' pets, a pet transmogged into 小青)
// shows the new stand on its next frame.

export const CHUNG_E_PET_SHEET = "chung_e_pet";
export const CHUNG_E_SOUL_DEFAULT = true;

// The soul is shown unless 小青's record says soul: false.
export function chungESoulEnabled(store) {
  return store?.pets?.[CHUNG_E_ID]?.soul !== false;
}

// Stores the choice on 小青's record. Returns false (and changes nothing) if
// 小青 is not owned.
export function setChungESoul(store, enabled) {
  const entry = store?.pets?.[CHUNG_E_ID];
  if (!entry) return false;
  if (enabled) delete entry.soul;
  else entry.soul = false;
  return true;
}

const soulStands = new WeakMap();

// Makes the loaded pet sheet show the stand with (on) or without (off) the soul.
export function applyChungESoul(sheet, enabled) {
  const idle = sheet?.actions?.idle, body = sheet?.actions?.idle_body;
  if (!idle?.dirs || !body?.dirs) return false;
  if (!soulStands.has(sheet)) {
    soulStands.set(sheet, { delay: idle.delay, dirs: idle.dirs.map(dir => dir.slice()) });
  }
  const source = enabled ? soulStands.get(sheet) : body;
  idle.delay = source.delay;
  idle.dirs.forEach((dir, facing) => {
    const frames = source.dirs[facing] ?? source.dirs[0];
    dir.splice(0, dir.length, ...frames);
  });
  return true;
}

const soulText = {
  label: ["Manifestar alma", "Soul manifestation", "靈魂顯化", "Manifestar alma", "魂の顕現"],
  on: ["Activado", "On", "開", "Ativado", "オン"],
  off: ["Desactivado", "Off", "關", "Desativado", "オフ"],
  hint: [
    "Muestra u oculta el alma translúcida detrás de Chung E cuando está quieta.",
    "Show or hide the translucent soul behind Chung E while she stands.",
    "開關小青站立時身後若隱若現的靈魂。",
    "Mostra ou oculta a alma translúcida atrás de Chung E quando ela está parada.",
    "チュンイーが立っている時、背後の半透明の魂を表示／非表示にします。",
  ],
};

function esc(text) {
  return String(text).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
}

// Adds the 「靈魂顯化」 switch to the pet album detail (root) when the pet shown
// there looks like 小青: 小青 herself, or another pet transmogged into 小青.
// shownLook is the look id drawn for petId. sheet() returns the loaded pet sheet.
export function mountChungESoul({ root, petId, shownLook, readPets, writePets, sheet, translate, onChange }) {
  if (!root || shownLook !== CHUNG_E_ID) return null;
  const store = readPets();
  if (!store?.pets?.[petId] || !store.pets[CHUNG_E_ID]) return null;
  const tr = translate ?? ((es, en, zh) => zh);
  const t = key => tr(...soulText[key]);
  applyChungESoul(sheet?.(), chungESoulEnabled(store));
  const on = chungESoulEnabled(store);
  const button = root.ownerDocument?.createElement("button") ?? document.createElement("button");
  button.className = "ro-btn small chung-e-soul" + (on ? " primary" : "");
  button.dataset.chungESoul = on ? "on" : "off";
  button.setAttribute("aria-pressed", on ? "true" : "false");
  button.title = t("hint");
  button.innerHTML = esc(t("label")) + "：<b>" + esc(t(on ? "on" : "off")) + "</b>";
  button.addEventListener("click", () => {
    const next = readPets();
    const enabled = !chungESoulEnabled(next);
    if (!setChungESoul(next, enabled)) return;
    writePets(next);
    applyChungESoul(sheet?.(), enabled);
    onChange?.();
  });
  const row = root.querySelector(".btn-row");
  if (row) row.append(button);
  else (root.querySelector(".eq-info") ?? root).append(button);
  return { button };
}
