// 力力的特殊關卡「消滅月餅怪大作戰」與「力力的禮物」開箱。
//
// 入口在力力的選單：力力先說「我不喜歡吃月餅，因為他們超派！！幫我解決他們！！！」，
// 再詢問是否協助。JOB 40 以上才能進場；每個角色第一次免費，之後每次 100,000 卡普拉幣。
// 關卡 10 分鐘，小怪（月餅怪、流沙月餅怪）強度比照活體實驗研究所 B1，數量與上限為其 2 倍；
// 1:00～9:00 每滿一分鐘固定觸發一次月餅怪物潮，另有 10% 機率亂入一隻中毒特殊月餅；第 10 分鐘月餅大王登場，打倒即通關。
//
// 存檔欄位（角色）：mooncakeFreeVersion（用掉免費入場時寫入的免費次數版本；本次更新版本 2，
// 舊存檔只有 mooncakeFreeUsed 或版本較舊者會重新獲得 1 次免費）、liliGifts（力力的禮物持有數，0 時不寫入）。

import { BIOLAB_STAGE } from "./standalone-biolab.js";

export const MOONCAKE_STAGE = "mooncake_battle";
export const MOONCAKE_MAP = "mooncake_grove";
export const MOONCAKE_NAME = "消滅月餅怪大作戰";
export const MOONCAKE_JOB_LEVEL = 40;
export const MOONCAKE_ENTRY_COST = 100000;
export const MOONCAKE_FREE_FIELD = "mooncakeFreeUsed";   // 舊版（v1）旗標，僅保留相容，不再判定
export const MOONCAKE_FREE_VERSION_FIELD = "mooncakeFreeVersion";
export const MOONCAKE_FREE_VERSION = 2;                    // 本次更新後免費次數重置
export const LILI_GIFT_FIELD = "liliGifts";
export const LILI_GIFT_NAME = "力力的禮物";

export const MOONCAKE_ID = "mooncake";
export const MOONCAKE_YOLK_ID = "mooncake_yolk";
export const MOONCAKE_POISON_ID = "mooncake_poison";
export const MOONCAKE_KING_ID = "mooncake_king";
export const MOONCAKE_MINIONS = Object.freeze([MOONCAKE_ID, MOONCAKE_YOLK_ID]);

export const MOONCAKE_RUN_LENGTH = 600;
export const POISON_CHECK_TIMES = Object.freeze([60, 120, 180, 240, 300, 360, 420, 480, 540]);
export const HORDE_TIMES = POISON_CHECK_TIMES;   // 1:00～9:00 每滿一分鐘固定一次怪物潮
export const KING_CARD_CHANCE = 0.03;
export const POISON_CHANCE = 0.1;
export const POISON_TINT = 0x9a6fd0;          // 中毒綠紫
export const POISON_AURA = 0x7cff4a;          // 辨識用綠色光環
// 月餅關卡掉落的裝備與「力力的禮物」開出的裝備固定為遊戲目前的最高 Tier，
// 之後遊戲加入更高 Tier（Tier 表新增條目或新關卡帶更高 tier）時會自動跟著提升，不寫死數字。
const tierNumbers = list => [...(list ?? [])].map(e => Number(e && typeof e === "object" ? e.tier : e))
  .filter(t => Number.isInteger(t) && t > 0);

// tierTable：遊戲的裝備 Tier 表（soul_linker 的 Wb，每項 { tier, mult, ... }）；
// stages：關卡選單定義（main 的 We，每項 { tier, levels }）。
// 取兩者中的最高 Tier；兩者都沒有時為 1。
export function resolveMaxEquipmentTier(tierTable, stages) {
  const table = tierNumbers(tierTable);
  const stage = tierNumbers(stages);
  const all = [...table, ...stage];
  return all.length ? Math.max(...all) : 1;
}

// 與最高 Tier 對應的裝備等級：所有 tier 等於最高 Tier 的關卡中，等級區間上限的最大值
// （例如目前 Tier 4 的最高關卡為 76–80 → 80）。沒有這類關卡時改取所有關卡的最高等級，再沒有則為 1。
export function resolveMaxItemLevel(stages, tier = resolveMaxEquipmentTier(null, stages)) {
  const top = stage => {
    const nums = String(stage?.levels ?? "").match(/\d+/g);
    return nums ? Number(nums[nums.length - 1]) : 0;
  };
  const list = [...(stages ?? [])].filter(s => s && typeof s === "object");
  const same = list.filter(s => Number(s.tier) === tier).map(top);
  const pool = same.some(n => n > 0) ? same : list.map(top);
  const best = Math.max(0, ...pool);
  return best > 0 ? best : 1;
}

export const QUALITY_NAMES = Object.freeze(["普通", "精良", "稀有", "史詩", "傳說", "聖物"]);
export const QUALITY_COLORS = Object.freeze(["#cfcfcf", "#6fcf6f", "#5aa9ff", "#b46bff", "#ff9f2e", "#ff4fd8"]);
export const GIFT_CARD_CHANCE = 0.01;
export const GIFT_QUALITY_WEIGHTS = Object.freeze([12, 12, 12, 26, 26, 12]);

// 一般月餅的裝備掉落率沿用原 MOD 給月餅怪的 creamy 掉落表（rate 10 與 2），算法與一般關卡相同。
export const NORMAL_DROP_RATES = Object.freeze([10, 2]);

const MAX_GIFTS = 1e6;
const whole = value => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_GIFTS) : 0;
};

// ---- monsters ---------------------------------------------------------------

export const MOONCAKE_MONSTERS = Object.freeze([
  { id: MOONCAKE_ID, sprite: "mooncake", name: "月餅怪", level: 64, hp: 4370, speed: 100, damage: 42, exp: 21, radius: 18 },
  { id: MOONCAKE_YOLK_ID, sprite: "mooncake_yolk", name: "流沙月餅怪", level: 65, hp: 2690, speed: 90, damage: 35, exp: 19, radius: 18,
    ranged: { range: 340, cd: 3.2, warn: 1.2, windup: .1, radius: 44, fx: "fx_mooncake_yolk" } },
  { id: MOONCAKE_POISON_ID, sprite: "mooncake", name: "中毒特殊月餅", level: 67, hp: 12000, speed: 105, damage: 45, exp: 60, radius: 20,
    scale: 1.3, aura: POISON_AURA },
  { id: MOONCAKE_KING_ID, sprite: "mooncake", name: "月餅大王", level: 68, hp: 3000000, speed: 92, damage: 125, exp: 2500,
    radius: 34, boss: "mvp", scale: 1.9 },
]);

const biolabWaves = BIOLAB_STAGE.waves;
export const MOONCAKE_SCRIPT = Object.freeze({
  map: MOONCAKE_MAP, bgm: "biolab_b1", runLength: MOONCAKE_RUN_LENGTH, mvpTime: 600,
  charExp: 0.1, jobExp: 10, jobCap: Infinity, mobExp: BIOLAB_STAGE.mobExp,
  start: [48, 48],
  waves: biolabWaves.map((wave, i) => ({
    from: wave.from,
    to: i === biolabWaves.length - 1 ? MOONCAKE_RUN_LENGTH : Math.min(wave.to, MOONCAKE_RUN_LENGTH),
    pool: [...MOONCAKE_MINIONS],
    perSecond: wave.perSecond * 2,
    maxAlive: wave.maxAlive * 2,
  })).filter(wave => wave.from < MOONCAKE_RUN_LENGTH),
  bosses: [{ t: MOONCAKE_RUN_LENGTH, id: MOONCAKE_KING_ID }],
  mobCurve: { ...BIOLAB_STAGE.mobCurve },
  ramp: { ...BIOLAB_STAGE.ramp, early: { ...BIOLAB_STAGE.ramp.early } },
  climb: BIOLAB_STAGE.climb, hpClimb: BIOLAB_STAGE.hpClimb, mobHp: BIOLAB_STAGE.mobHp,
  mobAtk: BIOLAB_STAGE.mobAtk, mobDmg: BIOLAB_STAGE.mobDmg, gemExp: BIOLAB_STAGE.gemExp,
  sheets: ["mooncake", "mooncake_yolk", "fx_mooncake_ball", "fx_mooncake_yolk", "fx_mooncake_stamp"],
  mooncakeStage: true,
});

export function registerMooncakeStage(monsters, stages) {
  for (const def of MOONCAKE_MONSTERS) monsters[def.id] = { ...def };
  stages[MOONCAKE_STAGE] = MOONCAKE_SCRIPT;
}

// ---- entry ------------------------------------------------------------------

// Free while this character has not used the free entry of the current free-entry version.
export const mooncakeFreeAvailable = character => !!character &&
  !(Number(character[MOONCAKE_FREE_VERSION_FIELD]) >= MOONCAKE_FREE_VERSION);
export const mooncakeJobLevel = character => Math.floor(Number(character?.jobLevel ?? 1)) || 1;

// Checks and charges one entry. Returns { ok, reason, free, cost, kafra }.
export function chargeMooncakeEntry({ character, getKafra, spendKafra, saveCharacter }) {
  if (!character) return { ok: false, reason: "no_character" };
  if (mooncakeJobLevel(character) < MOONCAKE_JOB_LEVEL) return { ok: false, reason: "job" };
  if (mooncakeFreeAvailable(character)) {
    character[MOONCAKE_FREE_VERSION_FIELD] = MOONCAKE_FREE_VERSION;
    character[MOONCAKE_FREE_FIELD] = true;
    try { saveCharacter?.(character); } catch { /* keep going */ }
    return { ok: true, free: true, cost: 0, kafra: Math.max(0, Math.round(Number(getKafra?.() ?? 0))) };
  }
  const have = Math.max(0, Math.round(Number(getKafra?.() ?? 0)));
  if (have < MOONCAKE_ENTRY_COST) return { ok: false, reason: "kafra", need: MOONCAKE_ENTRY_COST, have };
  spendKafra?.(-MOONCAKE_ENTRY_COST);
  return { ok: true, free: false, cost: MOONCAKE_ENTRY_COST, kafra: have - MOONCAKE_ENTRY_COST };
}

// ---- gifts ------------------------------------------------------------------

export function liliGiftCount(character) {
  return whole(character?.[LILI_GIFT_FIELD]);
}

export function addLiliGifts(character, amount = 1) {
  if (!character || typeof character !== "object") return 0;
  const next = Math.min(MAX_GIFTS, liliGiftCount(character) + whole(amount));
  if (next > 0) character[LILI_GIFT_FIELD] = next;
  return next;
}

function spendLiliGift(character) {
  const have = liliGiftCount(character);
  if (have <= 0) return false;
  if (have - 1 > 0) character[LILI_GIFT_FIELD] = have - 1;
  else delete character[LILI_GIFT_FIELD];
  return true;
}

export function pickWeightedQuality(weights, random = Math.random) {
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = random() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll < 0) return i;
  }
  return weights.length - 1;
}

const pickOne = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

// Opens up to count gifts. catalog: { cards: number[], gear: number[], makeGear(id, quality) }.
export function openLiliGifts({ character, count = 1, catalog, saveCharacter, random = Math.random }) {
  const results = [];
  if (!character) return results;
  const limit = count === Infinity ? liliGiftCount(character) : Math.max(0, Math.floor(count));
  for (let i = 0; i < limit; i++) {
    if (!spendLiliGift(character)) break;
    if (catalog.cards.length && random() < GIFT_CARD_CHANCE) {
      const id = pickOne(catalog.cards, random);
      character.cards ??= {};
      character.cards[id] = (character.cards[id] ?? 0) + 1;
      results.push({ kind: "card", id });
    } else {
      const quality = pickWeightedQuality(GIFT_QUALITY_WEIGHTS, random);
      const id = pickOne(catalog.gear, random);
      const item = catalog.makeGear(id, quality);
      character.inventory ??= [];
      character.inventory.push(item);
      results.push({ kind: "gear", id, quality, item });
    }
  }
  if (results.length) {
    try { saveCharacter?.(character); } catch { /* in-memory result stands */ }
  }
  return results;
}

// Every registered card: manifest cards plus runtime card definitions.
export function collectCardPool(manifestCards, cardDefs) {
  const ids = new Set();
  for (const key of Object.keys(manifestCards ?? {})) ids.add(Number(key));
  for (const key of Object.keys(cardDefs ?? {})) ids.add(Number(key));
  ids.delete(94147); // 擂台獎品卡只是 4147 的別名顯示
  return [...ids].filter(id => Number.isFinite(id) && id > 0).sort((a, b) => a - b);
}

// Every equipment definition with a slot.
export function collectGearPool(gearDefs) {
  return Object.values(gearDefs ?? {}).filter(def => def && def.slot && Number.isFinite(Number(def.id))).map(def => Number(def.id));
}

// ---- battle -----------------------------------------------------------------

export const isMooncakeStage = game => game?.stageId === MOONCAKE_STAGE;

function mobGearChance(rate) {
  const s = Math.min(1, Math.max(0, (Math.log(rate) - Math.log(2)) / (Math.log(2000) - Math.log(2))));
  return (15e-5 + 15e-5 * s) * 3;
}

// 一般月餅：普通～傳說（0～4），沿用一般關卡的品質擲骰，只重擲聖物。
function rollUpToLegendary(game) {
  for (let i = 0; i < 50; i++) {
    const q = game.rollGearQuality(0);
    if (q <= 4) return q;
  }
  return 4;
}

function dropGear(game, enemy, gearPool, quality, random) {
  if (!gearPool.length) return null;
  const id = pickOne(gearPool, random);
  game.dropPickup("loot", enemy.x + (random() - .5) * 70, enemy.y + 10 + random() * 20, 0, id, quality, enemy.def.id);
  return { id, quality };
}

// Colour the special mooncake: poison green-purple body plus its green aura.
export function paintPoisonMooncake(enemy) {
  if (!enemy || enemy.def?.id !== MOONCAKE_POISON_ID || !enemy.sprite) return;
  enemy.sprite.tint = POISON_TINT;
  enemy.mooncakePoison = true;
}

// mooncake_yolk is registered on the mooncake atlas (one JSON in the startup pack);
// its attack is the spit animation, as in the separate yolk JSON of the MOD.
export function alignYolkAttack(sheets) {
  const yolk = sheets?.get?.("mooncake_yolk");
  const base = sheets?.get?.("mooncake");
  if (!yolk?.actions?.spit || yolk === base || yolk.mooncakeYolkAligned) return false;
  yolk.actions = { ...yolk.actions, attack: yolk.actions.spit };
  yolk.mooncakeYolkAligned = true;
  return true;
}

// 月餅怪物潮：比照主程式 horde()，月餅怪與流沙月餅怪從玩家四周一圈湧出。
// 數量同一般怪物潮 min(120, 36 + 時間/8)，但加上場上存活數不超過當前波次上限的 1.5 倍，避免爆量。
export function spawnMooncakeHorde(game, random = Math.random) {
  const waveTime = game.waveTime ?? game.time ?? 0;
  const waves = MOONCAKE_SCRIPT.waves;
  const wave = waves.find(w => waveTime >= w.from && waveTime < w.to) ?? waves[waves.length - 1];
  const alive = (game.enemies ?? []).reduce((n, e) => n + (e && !e.dead ? 1 : 0), 0);
  const want = Math.round(Math.min(120, 36 + (game.time ?? 0) / 8));
  const count = Math.max(0, Math.min(want, Math.floor(wave.maxAlive * 1.5) - alive));
  const hpScale = (1 + waveTime / (MOONCAKE_SCRIPT.hpGrowth ?? 240)) * (game.mobHp ?? 1);
  const anchor = game.player ?? { x: 0, y: 0 };
  const reach = (game.logicReach?.() ?? 900) + 90;
  const bounds = game.bounds;
  let spawned = 0;
  for (let i = 0; i < count; i++) {
    const angle = i / count * Math.PI * 2 + (random() - .5) * .04;
    let spot;
    for (const extra of [0, 90, 180]) {
      const dist = reach + extra + random() * 40;
      const x = anchor.x + Math.cos(angle) * dist, y = anchor.y + Math.sin(angle) * dist;
      if (bounds && (x <= bounds.x0 || x >= bounds.x1 || y <= bounds.y0 || y >= bounds.y1)) continue;
      if (game.walk && !(game.walk.walkable(x, y) && game.walk.reachable(x, y))) continue;
      spot = { x, y };
      break;
    }
    const id = MOONCAKE_MINIONS[Math.floor(random() * MOONCAKE_MINIONS.length)];
    const enemy = game.spawnEnemy(id, hpScale, false, spot);
    if (enemy) { enemy.speedMult = 0.5; enemy.mooncakeHorde = true; spawned++; }
  }
  return spawned;
}

export function mooncakeTick(game, dt, { random = Math.random, sheets = null } = {}) {
  if (!isMooncakeStage(game)) return;
  if (sheets) alignYolkAttack(sheets);
  // 本關改用每分鐘一次的月餅怪物潮，關掉主程式每 2 分鐘的一般怪物潮（tick 在生成判定之前執行）。
  if ("nextHordeAt" in game) game.nextHordeAt = Infinity;
  const state = game.mooncakeState ??= { nextCheck: 0, spawned: 0 };
  state.nextHorde ??= 0;
  state.hordes ??= 0;
  while (state.nextHorde < HORDE_TIMES.length && game.time >= HORDE_TIMES[state.nextHorde]) {
    state.nextHorde++;
    if (game.bossArena || game.state === "over") continue;
    const spawned = spawnMooncakeHorde(game, random);
    state.hordes++;
    state.hordeSpawned = (state.hordeSpawned ?? 0) + spawned;
    game.events?.onAnnounce?.("🌊 月餅怪物潮來襲！大量月餅怪從四周湧出！");
  }
  while (state.nextCheck < POISON_CHECK_TIMES.length && game.time >= POISON_CHECK_TIMES[state.nextCheck]) {
    state.nextCheck++;
    if (random() >= POISON_CHANCE) continue;
    const enemy = game.spawnEnemy(MOONCAKE_POISON_ID, game.mobHp ?? 1, false);
    if (!enemy) continue;
    paintPoisonMooncake(enemy);
    state.spawned++;
    game.events?.onAnnounce?.("☠ 中毒特殊月餅亂入了！打倒牠必定掉落傳說或聖物裝備！");
  }
  // Keep the tint after hit flashes reset it.
  for (const enemy of game.enemies ?? []) {
    if (enemy.def?.id === MOONCAKE_POISON_ID && !enemy.dead && enemy.sprite && !(enemy.flash > 0)) enemy.sprite.tint = POISON_TINT;
  }
}

// 卡片池與卡片名稱：與「力力的禮物」相同，由力力橋接的 catalog 提供（全遊戲已登錄卡片）。
function cardCatalog(cardPool, cardName) {
  const bridge = globalThis.__liliMooncakeBridge?.catalog;
  return { pool: cardPool ?? bridge?.cards ?? [], name: cardName ?? bridge?.cardName ?? null };
}

export function mooncakeKill(game, enemy, { gearPool = [], character = null, saveCharacter = null, random = Math.random, dropMultiplier = 1, cardPool = null, cardName = null } = {}) {
  if (!isMooncakeStage(game) || !enemy?.def) return null;
  const id = enemy.def.id;
  if (MOONCAKE_MINIONS.includes(id)) {
    const drops = [];
    for (const rate of NORMAL_DROP_RATES) {
      if (random() < mobGearChance(rate) * dropMultiplier * 2) {
        const drop = dropGear(game, enemy, gearPool, rollUpToLegendary(game), random);
        if (drop) drops.push(drop);
      }
    }
    return { kind: "normal", drops };
  }
  if (id === MOONCAKE_POISON_ID) {
    const quality = random() < 0.9 ? 4 : 5;   // 90% 傳說、10% 聖物
    return { kind: "poison", drops: [dropGear(game, enemy, gearPool, quality, random)].filter(Boolean) };
  }
  if (id === MOONCAKE_KING_ID) {
    const quality = random() < 0.3 ? 4 : 5;   // 30% 傳說、70% 聖物
    const drop = dropGear(game, enemy, gearPool, quality, random);
    // 3% 掉 1 張隨機卡片：和一般怪物掉卡一樣掉在地上成為卡片掉落物；
    // 打倒 MVP 時主程式會接著 vacuum() 把地上的戰利品吸過來，卡片收取後進入本局卡片，結算時寫入卡冊。
    let card = null;
    if (!game.mooncakeKingCard && random() < KING_CARD_CHANCE) {
      const { pool, name } = cardCatalog(cardPool, cardName);
      if (pool.length) {
        game.mooncakeKingCard = true;
        card = pickOne(pool, random);
        game.dropPickup?.("card", enemy.x - 14, enemy.y + 4, 0, card, 0, id);
        const label = name?.(card);
        game.events?.onAnnounce?.("🃏 月餅大王掉落了卡片" + (label ? "：" + label : "") + "！");
      }
    }
    let gifts = liliGiftCount(character);
    if (character && !game.mooncakeKingGift) {
      game.mooncakeKingGift = true;
      gifts = addLiliGifts(character, 1);
      try { saveCharacter?.(character); } catch { /* saved at settlement */ }
      game.events?.onAnnounce?.("🎁 月餅大王掉落了「力力的禮物」！");
    }
    return { kind: "king", drops: drop ? [drop] : [], gifts, card };
  }
  return null;
}

// Settlement: a win means the king was defeated. 力力 gives one more gift, once per run.
export function settleMooncakeClear({ game, win, character, saveCharacter }) {
  if (!game || !isMooncakeStage(game) || !win || !character) return { awarded: false, count: liliGiftCount(character) };
  if (game.mooncakeClearGift) return { awarded: false, already: true, count: liliGiftCount(character) };
  game.mooncakeClearGift = true;
  const count = addLiliGifts(character, 1);
  try { saveCharacter?.(character); } catch { /* settlement saves later */ }
  return { awarded: true, count };
}

// ---- 力力 dialogs -------------------------------------------------------------

const esc = text => String(text ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = n => Math.round(Number(n) || 0).toLocaleString("en-US");

export function mooncakeMenuLabels(character) {
  return {
    stage: "🥮 " + MOONCAKE_NAME,
    gifts: `🎁 ${LILI_GIFT_NAME}（持有 ${liliGiftCount(character)} 個）`,
  };
}

// Wires the two menu entries. deps: lobby control stop(), launch(), getKafra(), spendKafra(), catalog.
export function createMooncakeDialogs({ showDialog, getCharacter, saveCharacter, launch, stop, getKafra, spendKafra, catalog, back }) {
  const lili = "力力";
  const leave = () => ({ label: "離開" });
  const backToMenu = () => (typeof back === "function" ? { label: "返回", run: back } : leave());

  function openStage() {
    stop?.();
    const character = getCharacter?.();
    const free = mooncakeFreeAvailable(character);
    const kafra = Math.max(0, Math.round(Number(getKafra?.() ?? 0)));
    const fee = free ? "本角色本次免費（每個角色第一次免費）" : `需花費 ${fmt(MOONCAKE_ENTRY_COST)} 卡普拉幣（目前持有 ${fmt(kafra)}）`;
    showDialog(lili,
      '<div class="lili-mooncake" data-mooncake-step="ask">' +
      "<p><b>我不喜歡吃月餅，因為他們超派！！幫我解決他們！！！</b></p>" +
      `<p>是否協助力力進入${MOONCAKE_NAME}</p>` +
      "<p>入場條件：</p><ul>" +
      `<li>JOB 等級 ${MOONCAKE_JOB_LEVEL} 以上（目前 JOB ${mooncakeJobLevel(character)}）</li>` +
      `<li>${fee}</li>` +
      "<li>關卡 10 分鐘，最後月餅大王登場，打倒牠就通關！</li></ul></div>",
      [{ label: "協助", primary: true, run: assist }, backToMenu()]);
  }

  function assist() {
    const character = getCharacter?.();
    const result = chargeMooncakeEntry({ character, getKafra, spendKafra, saveCharacter });
    if (!result.ok && result.reason === "job") {
      showDialog(lili, '<div class="lili-mooncake" data-mooncake-step="job"><p><b>你看起來還不夠專業</b></p></div>', [backToMenu(), leave()]);
      return result;
    }
    if (!result.ok) {
      showDialog(lili, '<div class="lili-mooncake" data-mooncake-step="kafra"><p><b>卡普拉幣不足！</b></p>' +
        `<p>進入${MOONCAKE_NAME}需要 ${fmt(MOONCAKE_ENTRY_COST)} 卡普拉幣，目前持有 ${fmt(result.have ?? 0)}。</p></div>`, [backToMenu(), leave()]);
      return result;
    }
    stop?.();
    launch?.();
    return result;
  }

  function resultHtml(result) {
    if (result.kind === "card") {
      const name = catalog.cardName?.(result.id) ?? `#${result.id}`;
      return `<li data-gift-result="card" style="color:#ffd24a"><b>🃏 卡片：${esc(name)}</b></li>`;
    }
    const name = catalog.gearName?.(result.id) ?? `#${result.id}`;
    const color = QUALITY_COLORS[result.quality] ?? "#fff";
    return `<li data-gift-result="gear" data-quality="${result.quality}" style="color:${color}"><b>[${QUALITY_NAMES[result.quality]}] ${esc(name)}</b></li>`;
  }

  function openGifts(previous = null) {
    stop?.();
    const character = getCharacter?.();
    const have = liliGiftCount(character);
    const buttons = [];
    if (have > 0) {
      buttons.push({ label: "開 1 個", primary: true, run: () => openSome(1) });
      if (have > 1) buttons.push({ label: `全部打開（${have} 個）`, run: () => openSome(Infinity) });
    }
    buttons.push(backToMenu());
    const summary = previous?.length
      ? `<p>打開了 ${previous.length} 個「${LILI_GIFT_NAME}」：</p><ul class="lili-gift-results">${previous.map(resultHtml).join("")}</ul>`
      : `<p>「${LILI_GIFT_NAME}」有 1% 機率開出全遊戲任一張卡片（含 BOSS、MVP、特殊副本與世界王卡片），其餘開出一件普通～聖物裝備。</p>`;
    showDialog(lili,
      `<div class="lili-gift" data-gift-count="${have}"><p><b>🎁 ${LILI_GIFT_NAME}（持有 ${have} 個）</b></p>${summary}` +
      (have > 0 ? "" : "<p>目前沒有可以打開的禮物。打倒月餅大王並通關就能拿到！</p>") + "</div>",
      buttons);
  }

  function openSome(count) {
    const character = getCharacter?.();
    const results = openLiliGifts({ character, count, catalog, saveCharacter });
    openGifts(results);
    return results;
  }

  return { openStage, assist, openGifts, openSome };
}

// Bundle hooks call through globalThis so extracted bundle snippets evaluated by
// tests (which have no imports) keep working.
if (typeof globalThis !== "undefined") globalThis.__registerMooncakeStage = registerMooncakeStage;
  globalThis.__settleMooncakeClear = settleMooncakeClear;
