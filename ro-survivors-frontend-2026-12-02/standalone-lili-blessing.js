// 「力力的祝福」(Lili's Blessing): a reward from 力力's 神秘挑戰 (the 下樓梯 /
// hundred-floor mooncake tower). Every finished run that scores
// LILI_BLESSING_SCORE (5000) or more gives 1, with no limit on how many runs
// can earn it. At the blacksmith it protects 二弟的閻魔刀 (1199): when the blade
// is +4 or higher (from +4 on a failed refine breaks the piece), ticking
// 「使用力力的祝福」 makes that refine succeed for sure and uses up 1 blessing.
//
// The count lives on the character (character.liliBlessings), like 力力's
// stat bonus (character.liliBonus): character records keep unknown fields, so
// it survives reloads, save codes and JSON export/import. The shared account
// stash is not used because its loader only keeps a fixed set of fields.
// The blessing is not an inventory item, so it never shows up as gear.

export const LILI_BLESSING_SCORE = 5000;
export const LILI_BLESSING_FIELD = "liliBlessings";
export const ENMA_ITEM_ID = 1199;
export const LILI_BLESSING_MIN_REFINE = 4;
export const LILI_BLESSING_MAX_REFINE = 10;

const MAX_COUNT = 1e6;
const BOX_ID = "lili-blessing-smith";

export function liliBlessingName(translate = (es, en, zh) => zh) {
  return translate("Bendición de Lili", "Lili's Blessing", "力力的祝福", "Bênção de Lili", "リリの祝福");
}

export function liliBlessingDescription(translate = (es, en, zh) => zh) {
  return translate(
    "Se consigue gratis (sin límite) al terminar el desafío misterioso de Lili con 5000 puntos o más. En la herrería protege el Enma de Erdi desde +4: el refine no falla.",
    "Earned for free (unlimited) by finishing Lili's Mystery Challenge with 5000 points or more. At the blacksmith it protects Erdi's Enma from +4 on: the refine will not fail.",
    "完成力力神秘挑戰（下樓梯）積分達 5000 分可免費獲得（不限次數）。精練 +4 以上二弟的閻魔刀時可在鐵匠處使用，防止精練失敗。",
    "Ganha de graça (sem limite) ao terminar o Desafio Misterioso de Lili com 5000 pontos ou mais. Na ferraria protege o Enma do Erdi a partir de +4: o refino não falha.",
    "リリのミステリーチャレンジで5000点以上を取ると無料でもらえる（回数制限なし）。鍛冶屋で+4以上の二弟の閻魔刀を精錬するとき、精錬失敗を防ぐ。");
}

const whole = value => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_COUNT) : 0;
};

export function liliBlessingCount(character) {
  return whole(character?.[LILI_BLESSING_FIELD]);
}

export function addLiliBlessings(character, amount = 1) {
  if (!character || typeof character !== "object") return 0;
  const next = Math.min(MAX_COUNT, liliBlessingCount(character) + whole(amount));
  if (next > 0) character[LILI_BLESSING_FIELD] = next;
  return next;
}

// Uses up one blessing. Returns false (and changes nothing) when there is none.
export function spendLiliBlessing(character) {
  const have = liliBlessingCount(character);
  if (have <= 0) return false;
  if (have - 1 > 0) character[LILI_BLESSING_FIELD] = have - 1;
  else delete character[LILI_BLESSING_FIELD];
  return true;
}

// ---- 神秘挑戰 reward ------------------------------------------------------

// One run gives at most one blessing. settledRuns holds the runIds
// that already earned one, so redrawing the result screen never pays twice. A run
// that goes on from the safe floor (「從安全層繼續」) keeps its runId, so it is
// only settled once it really ends.
export function settleMysteryBlessing({ runId, score, character, settledRuns, save } = {}) {
  const points = Math.floor(Number(score)) || 0;
  const result = { awarded: false, already: false, eligible: points >= LILI_BLESSING_SCORE, score: points, count: liliBlessingCount(character) };
  if (runId == null) return result;
  if (settledRuns?.has(runId)) {
    result.already = true;
    result.awarded = settledRuns.get(runId) === true;
    return result;
  }
  // A miss is not recorded: the same run may continue and score higher later.
  if (!result.eligible || !character) return result;
  result.count = addLiliBlessings(character, 1);
  try { save?.(character); } catch { /* the in-memory count still stands */ }
  settledRuns?.set(runId, true);
  result.awarded = true;
  return result;
}

// ---- blacksmith -----------------------------------------------------------

// Only 二弟的閻魔刀 at +4 or more, below the +10 cap.
export function liliBlessingApplies(item) {
  if (!item || item.itemId !== ENMA_ITEM_ID) return false;
  const level = item.refine ?? 0;
  return Number.isInteger(level) && level >= LILI_BLESSING_MIN_REFINE && level < LILI_BLESSING_MAX_REFINE;
}

let blessingChecked = false;
let checkedUid = null;

export function liliBlessingChecked() {
  return blessingChecked;
}

export function setLiliBlessingChecked(on) {
  blessingChecked = Boolean(on);
}

// True when the next refine of this piece is protected (ticked and in stock).
export function liliBlessingActive(item, character) {
  return blessingChecked && liliBlessingApplies(item) && liliBlessingCount(character) > 0;
}

const esc = value => String(value ?? "").replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

function ensureStyle(doc) {
  if (doc.getElementById(BOX_ID + "-style")) return;
  const style = doc.createElement("style");
  style.id = BOX_ID + "-style";
  style.textContent = `
#${BOX_ID}{margin:8px 0;padding:8px 10px;border:1px solid rgba(255,143,179,.55);border-radius:8px;background:rgba(255,143,179,.10);font-size:13px;line-height:1.5}
#${BOX_ID} .lb-toggle{display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:bold}
#${BOX_ID} .lb-toggle input:disabled+span{opacity:.6;cursor:not-allowed}
#${BOX_ID} .lb-desc{opacity:.85;margin-top:3px}
#${BOX_ID} .lb-state{margin-top:4px}
#${BOX_ID} .lb-state.on{color:#3fbf6f;font-weight:bold}
#${BOX_ID} .lb-state.off{opacity:.8}
`;
  doc.head.appendChild(style);
}

// Called at the end of the blacksmith's detail redraw. item: selected piece,
// character: the blacksmith's character, pct: success chance of the next level.
export function renderLiliBlessingSmith({ item, character, pct = null, translate = (es, en, zh) => zh, refresh = null } = {}) {
  if (typeof document === "undefined") return null;
  const detail = document.getElementById("smith-detail");
  if (!detail) return null;
  let box = document.getElementById(BOX_ID);
  if (!liliBlessingApplies(item)) {
    box?.remove();
    blessingChecked = false;
    checkedUid = null;
    return null;
  }
  ensureStyle(document);
  if (checkedUid !== item.uid) {
    checkedUid = item.uid;
    blessingChecked = false;
  }
  const count = liliBlessingCount(character);
  if (count <= 0) blessingChecked = false;
  const t = translate;
  const name = liliBlessingName(t);
  const active = blessingChecked && count > 0;
  if (!box) {
    box = document.createElement("div");
    box.id = BOX_ID;
  }
  const result = detail.querySelector(".ref-result");
  if (box.parentNode !== detail || (result && box.nextSibling !== result)) {
    if (result) detail.insertBefore(box, result);
    else detail.appendChild(box);
  }
  const chance = Number.isFinite(Number(pct)) ? Number(pct) : null;
  box.innerHTML =
    `<label class="lb-toggle"><input type="checkbox" data-lb-toggle${active ? " checked" : ""}${count > 0 ? "" : " disabled"}> ` +
    `<span>${esc(t("Usar {item} (tienes {n})", "Use {item} (you have {n})", "使用{item}（持有 {n} 個）", "Usar {item} (você tem {n})", "{item}を使う（所持 {n} 個）")
      .replace("{item}", name).replace("{n}", String(count)))}</span></label>` +
    `<div class="lb-desc">${esc(liliBlessingDescription(t))}</div>` +
    (active
      ? `<div class="lb-state on" data-lb-active="1">${esc(t("Protección activa: 100% de éxito, este refine no fallará. Consume 1 {item}.",
          "Protection on: 100% success, this refine will not fail. Uses 1 {item}.",
          "防失敗生效中：成功率 100%，本次精練不會失敗。本次將消耗 1 個{item}。",
          "Proteção ativa: 100% de sucesso, este refino não falhará. Consome 1 {item}.",
          "失敗防止が有効：成功率100%、今回の精錬は失敗しません。{item}を1個消費します。").replace("{item}", name))}</div>`
      : `<div class="lb-state off">${esc(count > 0
          ? t("Sin marcar: se aplican la probabilidad y las reglas normales.", "Not ticked: the normal chance and rules apply.",
            "未勾選：維持原本精練機率與規則。", "Sem marcar: valem a chance e as regras normais.", "未チェック：通常の確率とルールが適用されます。")
          : t("No tienes {item}. Consíguela terminando el desafío misterioso de Lili con 5000 puntos o más.",
            "You have no {item}. Earn it by finishing Lili's Mystery Challenge with 5000 points or more.",
            "目前沒有{item}，可從力力的神秘挑戰（下樓梯）積分達 5000 分獲得。",
            "Você não tem {item}. Ganhe terminando o Desafio Misterioso de Lili com 5000 pontos ou mais.",
            "リリの祝福がありません。リリのミステリーチャレンジで5000点以上を取ると入手できます。").replace("{item}", name))}</div>`);
  const rate = detail.querySelector(".ref-ore .pct");
  if (rate && chance !== null) rate.textContent = (active ? 100 : chance) + "%";
  // The warning under the +1..+10 ladder also reads as protected while ticked.
  const warn = detail.querySelector(".ref-warn");
  if (warn && active) {
    warn.className = "ref-safe";
    warn.dataset.lbSafe = "1";
    warn.textContent = t("Con {item}: 100% de éxito, este refine no fallará.", "With {item}: 100% success, this refine will not fail.",
      "使用{item}：成功率 100%，本次精練不會失敗。", "Com {item}: 100% de sucesso, este refino não falhará.",
      "{item}使用：成功率100%、今回の精錬は失敗しません。").replace("{item}", name);
  }
  const next = detail.querySelector(".ref-ladder .next b");
  if (next && active) next.textContent = "100%";
  const input = box.querySelector("[data-lb-toggle]");
  input.onchange = () => {
    blessingChecked = input.checked && liliBlessingCount(character) > 0;
    refresh?.();
  };
  return box;
}

// Confirmation dialog text while the protection is on.
export function liliBlessingConfirmHtml(item, character, translate = (es, en, zh) => zh) {
  if (!liliBlessingActive(item, character)) return "";
  const name = liliBlessingName(translate);
  return `<div class="ref-safe" data-lb-confirm="1">${esc(translate(
    "Con {item}: 100% de éxito, no fallará. Consume 1 (tienes {n}).",
    "With {item}: 100% success, it will not fail. Uses 1 (you have {n}).",
    "使用{item}：成功率 100%，本次不會失敗，將消耗 1 個（持有 {n} 個）。",
    "Com {item}: 100% de sucesso, não falhará. Consome 1 (você tem {n}).",
    "{item}使用：成功率100%、失敗しません。1個消費します（所持 {n} 個）。")
    .replace("{item}", name).replace("{n}", String(liliBlessingCount(character))))}</div>`;
}

// Runs one protected refine. roll() is the blacksmith's normal refine
// (success raises item.refine by 1). Returns { success, used }.
export function refineWithLiliBlessing(item, character, roll) {
  if (!liliBlessingActive(item, character) || !spendLiliBlessing(character)) {
    return { success: Boolean(roll(item)), used: false };
  }
  item.refine = (item.refine ?? 0) + 1;
  if (liliBlessingCount(character) <= 0) blessingChecked = false;
  return { success: true, used: true };
}
