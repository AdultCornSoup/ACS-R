// 寵物幻化 (pet transmog): show the active pet with the look of another pet
// the account already owns. It is purely cosmetic: bonuses, intimacy, the
// accessory bonus and the pet's lines stay those of the real pet.
//
// The chosen look is stored with the pet in the pet store
// ("ro-survivors.pets.v1": { pets: { poring: { intimacy, at, acc, look: "erdi" } } }),
// so it travels with save codes and JSON export/import. A look is only used
// while its pet is registered and owned; otherwise (for example after an
// import without that pet) the real look is drawn and the stored value is
// left alone, so it comes back if the pet is owned again.
//
// The main bundle's look helper (oo) calls petTransmogLook, so every place
// that draws the pet (battle follower, plaza, south gate, other players in
// town, preset and album previews) uses the same look. The follower takes
// scale and spacing from the look's own pet, so 二弟 stays half a player tall.

let translate = (es, en, zh) => zh;
const t = (...args) => translate(...args);

const owned = (store, id) => !!store?.pets?.[id];

// The look a pet should show, or null for its own.
export function petTransmogTarget(petId, store, pets) {
  const target = store?.pets?.[petId]?.look;
  if (typeof target !== "string" || !target || target === petId) return null;
  if (!pets?.[target] || !owned(store, target) || !owned(store, petId)) return null;
  return target;
}

// realLook is the pet's own look id ("poring" or "poring_acc"). Returns the
// look id to draw. An accessory look is kept only if the target pet has an
// accessory sheet too; otherwise the target's plain sheet is used.
export function petTransmogLook(petId, realLook, store, { pets, accSheets } = {}) {
  const target = petTransmogTarget(petId, store, pets);
  if (!target) return realLook;
  const withAcc = typeof realLook === "string" && realLook.endsWith("_acc");
  return withAcc && accSheets?.has?.(target) ? target + "_acc" : target;
}

// Pets petId may look like: every other owned, registered pet, in album order.
export function transmogChoices(petId, store, petList) {
  return petList.map(pet => pet.id).filter(id => id !== petId && owned(store, id));
}

// Sets (or with null / petId, clears) the look of petId in store. Returns
// false and changes nothing for a pet that is not owned or a look that is not
// an owned pet.
export function setPetTransmog(store, petId, target, pets) {
  const entry = store?.pets?.[petId];
  if (!entry) return false;
  if (target == null || target === petId) {
    delete entry.look;
    return true;
  }
  if (!pets?.[target] || !owned(store, target)) return false;
  entry.look = target;
  return true;
}

function esc(text) {
  return String(text).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
}

// Adds the 幻化 button and picker to the album's pet detail (root). Only for
// owned pets. readPets/writePets are the pet store; portrait(id) returns an
// image URL for a pet id's look; name(id) its name; onChange() refreshes.
export function mountPetTransmog({ root, petId, readPets, writePets, pets, petList, portrait, name, translate: tr, onChange }) {
  if (tr) translate = tr;
  const store = readPets();
  if (!root || !owned(store, petId)) return null;
  const row = root.querySelector(".btn-row") ?? root.querySelector(".eq-info");
  if (!row) return null;
  const current = petTransmogTarget(petId, store, pets);
  const info = root.querySelector(".eq-info");
  if (current && info) {
    const line = document.createElement("div");
    line.className = "muted pet-transmog-current";
    line.innerHTML = t("Apariencia", "Look", "外觀", "Aparência", "見た目") + "：<b>" + esc(name(current)) + "</b>（" +
      t("transformado", "transmogged", "幻化中", "transformado", "変化中") + "）";
    row.before(line);
  }
  const button = document.createElement("button");
  button.className = "ro-btn small";
  button.dataset.petTransmog = "";
  button.textContent = t("Transformar", "Transmog", "幻化", "Transformar", "幻化");
  row.append(button);
  let box = null;
  const save = target => {
    const next = readPets();
    if (!setPetTransmog(next, petId, target, pets)) return;
    writePets(next);
    onChange?.();
  };
  button.addEventListener("click", () => {
    if (box) { box.remove(); box = null; return; }
    const latest = readPets();
    const chosen = petTransmogTarget(petId, latest, pets);
    const choices = transmogChoices(petId, latest, petList);
    box = document.createElement("div");
    box.className = "pet-transmog";
    box.style.cssText = "margin-top:8px;padding:8px;border:1px solid var(--ro-slot-border);border-radius:10px;background:var(--ro-slot)";
    const cells = choices.map(id => {
      const src = portrait(id);
      return '<div class="item-cell pet-cell' + (chosen === id ? " sel equipped" : "") + '" data-transmog="' + esc(id) +
        '" title="' + esc(name(id)) + '" style="cursor:pointer">' +
        (src ? '<img class="pet-pic" src="' + esc(src) + '" alt="">' : esc(name(id))) + "</div>";
    }).join("");
    box.innerHTML = '<div class="box-title">' + t("Elige una apariencia", "Pick a look", "選擇幻化外觀", "Escolha uma aparência", "見た目を選ぶ") + "</div>" +
      '<div class="muted">' + t("Solo cambia cómo se ve: el bonus sigue siendo el de {pet}.", "Only the look changes: the bonus stays {pet}'s.",
        "只改變外觀，加成與親密度仍是{pet}的。", "Só muda a aparência: o bônus continua sendo de {pet}.", "見た目だけ変わり、ボーナスは{pet}のまま。").replace("{pet}", esc(name(petId))) + "</div>" +
      (cells ? '<div class="pet-transmog-grid" style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">' + cells + "</div>"
        : '<div class="empty-note">' + t("Aún no tienes otros pets.", "You have no other pets yet.", "還沒有其他已解鎖的寵物。", "Você ainda não tem outros pets.", "他のペットがまだいない。") + "</div>") +
      '<div class="btn-row"><button class="ro-btn small" data-transmog-reset' + (chosen ? "" : " disabled") + ">" +
      t("Recuperar su apariencia", "Restore original look", "恢復原本外觀", "Restaurar aparência original", "元の見た目に戻す") + "</button></div>";
    for (const cell of box.querySelectorAll("[data-transmog]")) cell.addEventListener("click", () => save(cell.dataset.transmog));
    box.querySelector("[data-transmog-reset]").addEventListener("click", () => save(null));
    (info ?? root).append(box);
  });
  return { button };
}
