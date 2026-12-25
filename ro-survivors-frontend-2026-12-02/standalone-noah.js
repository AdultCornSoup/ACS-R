// Playable class 「諾亞」 (Noah):
//   - 1st job: 諾亞 (noah), Job Lv cap 70
//   - 2nd job: 兔行者 (rabbit_walker), Job Lv cap 70, pink ground aura ring
//   - Advanced job: 超新星諾亞 (supernova_noah), glow + starry constellation ring
//   - Account-permanent unlock for 30,000 Kafra coins (currency from selling items)
//   - Upper-tier bonus: +10 to all base stats (STR/AGI/VIT/INT/DEX/LUK)
//   - Equips ALL weapons; ignores weapon-type restrictions for all learned passives/skills
//   - Weapon-based bunny forms: unarmed -> bare, melee -> briefcase, 二弟的閻魔刀 -> the sword, ranged -> pink lace winged-heart basketball (+ rotating pink basketball projectile)
//   - Omni cross-class skill trees (1st -> all 1st-job skills, 2nd -> all 2nd-job skills, Adv -> all advanced skills)
//   - Learned-only in-run level-up card pool + Noah-only unlimited Banish 「諾亞不喜歡這個」

export const NOAH_JOB_ID = "noah";
export const RABBIT_WALKER_JOB_ID = "rabbit_walker";
export const SUPERNOVA_NOAH_ID = "supernova_noah";
export const NOAH_UNLOCK_COST = 30000;
export const NOAH_UNLOCK_KEY = "noah";
export const NOAH_JOB_CAP = 70;
export const NOAH_STAT_BONUS = 10;

export const NOAH_RANGED_WTYPES = Object.freeze(new Set([
  "활", "권총", "라이플", "샷건", "수리검", "롯드", "악기",
]));

export const NOAH_ENMA_ID = 1199;
export const NOAH_FALLBACK_SKILLS = Object.freeze(["bash", "firebolt", "double_strafe"]);

export function isNoahJob(job) {
  return job === NOAH_JOB_ID || job === RABBIT_WALKER_JOB_ID || job === SUPERNOVA_NOAH_ID;
}

export function isNoahCharacter(character) {
  return isNoahJob(character?.job) || isNoahJob(character?.promotion);
}

export function noahStatBonus(character) {
  return isNoahCharacter(character) ? NOAH_STAT_BONUS : 0;
}

export function noahJobCap(job, hasAdvanced = false) {
  if (hasAdvanced && isNoahJob(job)) return 100;
  if (job === NOAH_JOB_ID || job === RABBIT_WALKER_JOB_ID) return NOAH_JOB_CAP;
  return null;
}

export function noahTier(character) {
  if (!character) return 0;
  if (character.advancedJob === SUPERNOVA_NOAH_ID) return 3;
  if (character.job === RABBIT_WALKER_JOB_ID || character.promotion === RABBIT_WALKER_JOB_ID) return 2;
  if (character.job === NOAH_JOB_ID) return 1;
  return 0;
}

export function noahAuraSettings(character) {
  const tier = noahTier(character);
  const cfg = character?.noahAura;
  return {
    rabbitWalker: tier >= 2 && cfg?.rabbitWalker !== false,
    supernova: tier >= 3 && cfg?.supernova !== false,
  };
}

export function setNoahAuraSetting(character, key, enabled) {
  if (!character || typeof character !== "object") return null;
  if (key !== "rabbitWalker" && key !== "supernova") return null;
  const prev = character.noahAura && typeof character.noahAura === "object" ? character.noahAura : {};
  character.noahAura = { ...prev, [key]: Boolean(enabled) };
  return noahAuraSettings(character);
}

export function hasVisibleNoahAura(character) {
  const s = noahAuraSettings(character);
  return s.rabbitWalker || s.supernova;
}

function resolveNoahAuraFlags(tierOrChar, options = null) {
  if (tierOrChar && typeof tierOrChar === "object") {
    return noahAuraSettings(tierOrChar);
  }
  const tier = Number(tierOrChar) || 0;
  return {
    rabbitWalker: tier >= 2 && options?.rabbitWalker !== false,
    supernova: tier >= 3 && options?.supernova !== false,
  };
}

export function noahBodyForWeapon(wtype, weapon) {
  if (!wtype) return "noah";
  if (weapon === NOAH_ENMA_ID) return "noah_enma"; // 二弟的閻魔刀: the sword itself in his paw
  return NOAH_RANGED_WTYPES.has(wtype) ? "noah_ball" : "noah_bag";
}

export function isNoahRangedWeapon(wtype) {
  return !!wtype && NOAH_RANGED_WTYPES.has(wtype);
}

// Account-permanent 30,000 Kafra coin unlock
export function isNoahUnlocked(stash) {
  return Boolean(Array.isArray(stash?.unlocks) && stash.unlocks.includes(NOAH_UNLOCK_KEY));
}

export function unlockNoahWithKafra({ getStash, saveStash, spendKafra }) {
  const stash = getStash();
  if (!stash) return { ok: false, reason: "no_stash" };
  if (isNoahUnlocked(stash)) {
    return { ok: true, already: true, spent: 0, remaining: stash.kafra ?? 0 };
  }
  const have = Math.max(0, Math.round(Number(stash.kafra ?? 0)));
  if (have < NOAH_UNLOCK_COST) {
    return { ok: false, reason: "insufficient_kafra", need: NOAH_UNLOCK_COST, have };
  }
  if (typeof spendKafra === "function") {
    spendKafra(-NOAH_UNLOCK_COST);
  }
  const updated = getStash();
  const nextUnlocks = Array.isArray(updated.unlocks) ? [...updated.unlocks] : [];
  if (!nextUnlocks.includes(NOAH_UNLOCK_KEY)) nextUnlocks.push(NOAH_UNLOCK_KEY);
  updated.unlocks = nextUnlocks;
  if (typeof spendKafra !== "function") {
    updated.kafra = Math.max(0, Math.round((updated.kafra ?? 0) - NOAH_UNLOCK_COST));
  }
  saveStash(updated);
  return { ok: true, already: false, spent: NOAH_UNLOCK_COST, remaining: updated.kafra ?? 0 };
}

// Localization helper matching the game's 5-language convention (es, en, zh, pt, ja)
export function noahLangText(es, en, zh, pt = en, ja = en) {
  const lang = typeof document !== "undefined" ? (document.documentElement?.lang || "zh") : "zh";
  const l = lang.toLowerCase();
  if (l.startsWith("zh")) return zh;
  if (l.startsWith("es")) return es;
  if (l.startsWith("pt")) return pt;
  if (l.startsWith("ja")) return ja;
  return en;
}

export function noahBanishLabel() {
  return noahLangText(
    "A Noah no le gusta esto",
    "Noah doesn't like this",
    "諾亞不喜歡這個",
    "Noah não gosta disso",
    "ノアはこれが嫌い",
  );
}

export function noahBanishTitle() {
  return noahLangText(
    "Destierra esta habilidad durante la partida (usos ilimitados, exclusivo de Noah).",
    "Banish this skill for the rest of the run (unlimited uses, Noah exclusive).",
    "將此技能移出本局抽卡池（無次數限制，諾亞專屬）。",
    "Bane esta habilidade pelo resto da partida (usos ilimitados, exclusivo de Noah).",
    "このスキルを今回のプレイから除外します（回数無制限・ノア専用）。",
  );
}

// Filter Noah's in-run skill pool so only learned/invested skills appear
// (with a safe fallback when a brand-new Lv 1 Noah hasn't learned any skills yet).
export function noahSkillPool(learned, skillsRegistry) {
  const valid = [...new Set((learned ?? []).filter(id => skillsRegistry?.[id]?.create))];
  const list = valid.length ? valid : NOAH_FALLBACK_SKILLS.filter(id => skillsRegistry?.[id]?.create);
  return list.map(id => ({ id, max: skillsRegistry[id].maxLevel }));
}

// Noah-only unlimited banish helper (soft-lock safe)
export function canNoahBanishCard(card, hand, hasReplacement = true) {
  if (!card || card.id === "potion") return false;
  if (!Array.isArray(hand)) return true;
  const nonPotion = hand.filter(c => c && c.id !== "potion");
  if (nonPotion.length <= 1 && !hasReplacement) return false;
  return true;
}

export function performNoahBanish(game, card, hand) {
  if (!game || !card || card.id === "potion") return { ok: false, replacement: null };
  const others = [...game.freshChoices(), ...game.upgradeChoices()]
    .filter(n => n.id !== card.id && !hand.some(o => o.id === n.id));
  if (!canNoahBanishCard(card, hand, others.length > 0)) {
    return { ok: false, replacement: null };
  }
  game.banished.add(card.id);
  game.focused.delete(card.id);
  const replacement = others.length ? game.takeChoice(others) : null;
  return { ok: true, replacement };
}

// Build Noah's 1st-job omni talent tree (4 branches covering ALL 1st-job skills + omni passives)
// and Rabbit Walker's 2nd-job omni talent tree (3 branches covering ALL 2nd-job skills).
const FIRST_BRANCH_JOBS = [
  ["swordsman", "merchant", "taekwon"],
  ["mage", "acolyte"],
  ["archer", "thief", "ninja", "gunslinger"],
];

const SECOND_BRANCH_JOBS = [
  ["knight", "crusader", "monk", "blacksmith", "star_gladiator"],
  ["wizard", "sage", "priest", "alchemist", "soul_linker"],
  ["hunter", "bard", "assassin", "rogue"],
];

// 哈亞酷 / 摸頭哈亞酷 (Noah 1st-job omni passives)
export const HAYAKU_MAX_RANK = 10;
export const HAYAKU_HASTE_PER_RANK = 1.0;
export const HEADPAT_HAYAKU_MAX_RANK = 10;
export const HEADPAT_HAYAKU_CUT_PER_RANK = 0.05;

export function headpatHayakuCooldownMult(rank) {
  const r = Math.max(0, Math.min(HEADPAT_HAYAKU_MAX_RANK, Math.floor(Number(rank) || 0)));
  return Math.round((1 - HEADPAT_HAYAKU_CUT_PER_RANK * r) * 1000) / 1000;
}

// Applied by the shared skill cooldown formula (soul_linker finalCooldown),
// which covers every skill and the basic attack of every battle mode.
export function noahHeadpatCooldown(stats, cooldown) {
  const mult = stats?.ext?.noahHeadpatCdMult;
  return typeof mult === "number" && mult > 0 && mult < 1 ? cooldown * mult : cooldown;
}

// ---------------------------------------------------------------------------
// 兔行者 (2nd job) specialization passives: two maxRank-10 passives per branch.
// Stat parts live on the talent `stat`; triggered parts store their rank on
// stats.ext and run from the battle hooks (registerNoahSecondPassiveHooks).
export const NOAH_2ND_PASSIVE_MAX_RANK = 10;
export const NOAH_COMBO_EVERY = 5;            // 連環兔踢: every 5th melee / basic hit
export const NOAH_COMBO_BONUS_PER_RANK = 0.08;
export const NOAH_COMBO_MELEE_DMG_PER_RANK = 0.02;
export const NOAH_GUARD_REDUCTION_PER_RANK = 0.015;
export const NOAH_GUARD_COUNTER_CHANCE_PER_RANK = 0.03;
export const NOAH_GUARD_COUNTER_MULT = 1.5;
export const NOAH_GUARD_COUNTER_RADIUS = 130;
export const NOAH_RESONANCE_CHANCE_PER_RANK = 0.03;
export const NOAH_RESONANCE_SPLASH = 0.5;
export const NOAH_RESONANCE_TARGETS = 3;
export const NOAH_RESONANCE_RADIUS = 150;
export const NOAH_SOUL_MAX_STACKS = 10;
export const NOAH_SOUL_PER_STACK_PER_RANK = 0.01;
export const NOAH_SOUL_SECONDS = 6;
export const NOAH_SHADOW_CHANCE_PER_RANK = 0.03;
export const NOAH_SHADOW_MARK_PER_RANK = 0.03;
export const NOAH_SHADOW_MARK_SECONDS = 4;
export const NOAH_VENOM_CHANCE_PER_RANK = 0.025;
export const NOAH_VENOM_POISON_PER_RANK = 0.3;

const clampPassiveRank = rank => Math.max(0, Math.min(NOAH_2ND_PASSIVE_MAX_RANK, Math.floor(Number(rank) || 0)));
const passivePct = v => String(Math.round(v * 1000) / 10);

function hitTags(game, opts) {
  const src = opts?.src;
  if (!src || typeof game?.skillDef !== "function") return [];
  try { return game.skillDef(src)?.tags ?? []; } catch { return []; }
}

// Direct hits only: skip splash / echo parts and damage dealt by these passives.
function isDirectHit(opts, damage) {
  return damage > 0 && !opts?.part && !opts?.noahPassive;
}

function isMeleeOrBasic(game, opts) {
  return opts?.src === game.basicAttack || hitTags(game, opts).includes("melee");
}

function dealPassiveDamage(game, enemy, amount, src, label) {
  if (!enemy || enemy.dead || !(amount > 0)) return;
  game.damageEnemy(enemy, amount, { src, part: label, final: true, noahPassive: true, fromX: enemy.x, fromY: enemy.y });
}

// 連環兔踢 (兔行武神)
export function noahComboKick(game, enemy, damage, opts) {
  const rank = clampPassiveRank(game?.stats?.ext?.noahComboKick);
  if (!rank || !isDirectHit(opts, damage) || !isMeleeOrBasic(game, opts)) return false;
  const hits = (game._noahComboHits ?? 0) + 1;
  if (hits < NOAH_COMBO_EVERY) { game._noahComboHits = hits; return false; }
  game._noahComboHits = 0;
  dealPassiveDamage(game, enemy, damage * NOAH_COMBO_BONUS_PER_RANK * rank, opts?.src, "連環兔踢");
  return true;
}

// 武神兔盾 counter (兔行武神): called from the hurt hooks after damage is taken.
export function noahGuardCounter(game, attacker) {
  const rank = clampPassiveRank(game?.stats?.ext?.noahGuardCounter);
  if (!rank || !attacker || attacker.dead || game.hp <= 0) return false;
  if (Math.random() >= NOAH_GUARD_COUNTER_CHANCE_PER_RANK * rank) return false;
  const power = Math.max(game.stats.powerMelee ?? 1, 1);
  const amount = Math.max(1, (game.stats.maxHp ?? 0) * 0.05 * NOAH_GUARD_COUNTER_MULT * power);
  const radius = NOAH_GUARD_COUNTER_RADIUS * (game.stats.areaMult ?? 1);
  const targets = new Set([attacker]);
  for (const e of game.enemiesInRadius?.(attacker.x, attacker.y, radius) ?? []) targets.add(e);
  for (const e of targets) dealPassiveDamage(game, e, amount, undefined, "武神兔盾");
  return true;
}

// 星兔共鳴 (兔行大賢)
export function noahStarResonance(game, enemy, damage, opts) {
  const rank = clampPassiveRank(game?.stats?.ext?.noahStarResonance);
  if (!rank || !isDirectHit(opts, damage) || !hitTags(game, opts).includes("magic")) return 0;
  if (Math.random() >= NOAH_RESONANCE_CHANCE_PER_RANK * rank) return 0;
  const radius = NOAH_RESONANCE_RADIUS * (game.stats.areaMult ?? 1);
  const near = (game.enemiesInRadius?.(enemy.x, enemy.y, radius) ?? [])
    .filter(e => e !== enemy && !e.dead)
    .sort((a, b) => ((a.x - enemy.x) ** 2 + (a.y - enemy.y) ** 2) - ((b.x - enemy.x) ** 2 + (b.y - enemy.y) ** 2))
    .slice(0, NOAH_RESONANCE_TARGETS);
  for (const e of near) dealPassiveDamage(game, e, damage * NOAH_RESONANCE_SPLASH, opts?.src, "星兔共鳴");
  return near.length;
}

// 月兔靈契 (兔行大賢)
export function noahSoulPactKill(game) {
  const rank = clampPassiveRank(game?.stats?.ext?.noahSoulPact);
  if (!rank) return 0;
  const alive = game._noahSoulUntil > game.time ? (game._noahSoulStacks ?? 0) : 0;
  game._noahSoulStacks = Math.min(NOAH_SOUL_MAX_STACKS, alive + 1);
  game._noahSoulUntil = game.time + NOAH_SOUL_SECONDS;
  return game._noahSoulStacks;
}

export function noahSoulPactMult(game, opts) {
  const rank = clampPassiveRank(game?.stats?.ext?.noahSoulPact);
  if (!rank || !(game._noahSoulUntil > game.time) || !hitTags(game, opts).includes("magic")) return 1;
  return 1 + (game._noahSoulStacks ?? 0) * NOAH_SOUL_PER_STACK_PER_RANK * rank;
}

// 兔影穿心 (兔行影射手)
export function noahShadowPierce(game, enemy, damage, opts) {
  const rank = clampPassiveRank(game?.stats?.ext?.noahShadowPierce);
  if (!rank || !isDirectHit(opts, damage) || enemy?.dead) return false;
  const tags = hitTags(game, opts);
  const ranged = tags.includes("projectile") || tags.includes("ranged") || tags.includes("ranged_strike");
  if (!ranged || !tags.includes("physical")) return false;
  if (Math.random() >= NOAH_SHADOW_CHANCE_PER_RANK * rank) return false;
  enemy.addMark?.("noah_shadow_pierce", NOAH_SHADOW_MARK_PER_RANK * rank, game.time + NOAH_SHADOW_MARK_SECONDS, game.time);
  return true;
}

// 毒兔潛襲 (兔行影射手)
export function noahVenomAmbush(game, enemy, damage, opts) {
  const rank = clampPassiveRank(game?.stats?.ext?.noahVenomAmbush);
  if (!rank || !isDirectHit(opts, damage) || enemy?.dead) return false;
  if (Math.random() >= NOAH_VENOM_CHANCE_PER_RANK * rank) return false;
  game.applyStatus?.(enemy, { src: opts?.src, poison: NOAH_VENOM_POISON_PER_RANK * rank, power: game.stats.powerRanged ?? game.stats.powerMelee, tags: { poison: "毒兔潛襲" } });
  return true;
}

let noahSecondHooksRegistered = false;
export function registerNoahSecondPassiveHooks(hooks) {
  if (!hooks || noahSecondHooksRegistered) return;
  noahSecondHooksRegistered = true;
  hooks.hit.push((game, enemy, damage, opts) => {
    if (!game?.stats?.ext) return;
    noahComboKick(game, enemy, damage, opts);
    noahStarResonance(game, enemy, damage, opts);
    noahShadowPierce(game, enemy, damage, opts);
    noahVenomAmbush(game, enemy, damage, opts);
  });
  hooks.kill.push(game => { if (game?.stats?.ext?.noahSoulPact) noahSoulPactKill(game); });
  hooks.damageMult.push((game, enemy, opts) => (game?.stats?.ext?.noahSoulPact ? noahSoulPactMult(game, opts) : 1));
  hooks.hurt.push((game, damage, attacker) => {
    if (damage > 0 && game?.stats?.ext?.noahGuardCounter) noahGuardCounter(game, attacker);
    return damage;
  });
  hooks.start.push(game => { if (game) { game._noahComboHits = 0; game._noahSoulStacks = 0; game._noahSoulUntil = -1; } });
}

function noahSecondPassives(P, branch) {
  const R = NOAH_2ND_PASSIVE_MAX_RANK;
  if (branch === 0) {
    return [
      P(7, 2, "s0_combo_kick", {
        name: "連環兔踢", icon: "noah_combo_kick", maxRank: R,
        stat: (s, r) => { s.powerMelee += NOAH_COMBO_MELEE_DMG_PER_RANK * r; (s.ext ??= {}).noahComboKick = r; },
        desc: r => `近戰威力 +${passivePct(NOAH_COMBO_MELEE_DMG_PER_RANK * r)}%。普攻或近戰技能每命中 ${NOAH_COMBO_EVERY} 次，第 ${NOAH_COMBO_EVERY} 擊追加該次傷害 ${passivePct(NOAH_COMBO_BONUS_PER_RANK * r)}% 的「連環兔踢」（每級 +${passivePct(NOAH_COMBO_BONUS_PER_RANK)}%，滿級 ${R} 級 +${passivePct(NOAH_COMBO_BONUS_PER_RANK * R)}%）。`,
      }),
      P(7, 3, "s0_guard_counter", {
        name: "武神兔盾", icon: "noah_guard_counter", maxRank: R,
        stat: (s, r) => { s.damageReduction += NOAH_GUARD_REDUCTION_PER_RANK * r; (s.ext ??= {}).noahGuardCounter = r; },
        desc: r => `受到的傷害 -${passivePct(NOAH_GUARD_REDUCTION_PER_RANK * r)}%。被敵人擊中時有 ${passivePct(NOAH_GUARD_COUNTER_CHANCE_PER_RANK * r)}% 機率以武神兔盾反擊，對攻擊者及其周圍敵人造成最大 HP 5% × ${Math.round(NOAH_GUARD_COUNTER_MULT * 100)}% × 近戰威力的傷害（反擊機率每級 +${passivePct(NOAH_GUARD_COUNTER_CHANCE_PER_RANK)}%，滿級 ${R} 級 ${passivePct(NOAH_GUARD_COUNTER_CHANCE_PER_RANK * R)}%；減傷滿級 ${passivePct(NOAH_GUARD_REDUCTION_PER_RANK * R)}%）。`,
      }),
    ];
  }
  if (branch === 1) {
    return [
      P(7, 2, "s1_star_resonance", {
        name: "星兔共鳴", icon: "noah_star_resonance", maxRank: R,
        stat: (s, r) => { s.powerMagic += 0.02 * r; (s.ext ??= {}).noahStarResonance = r; },
        desc: r => `魔法威力 +${2 * r}%。魔法傷害命中時有 ${passivePct(NOAH_RESONANCE_CHANCE_PER_RANK * r)}% 機率引發星兔共鳴，對目標周圍最多 ${NOAH_RESONANCE_TARGETS} 名敵人造成該次傷害 ${passivePct(NOAH_RESONANCE_SPLASH)}% 的共鳴傷害（觸發機率每級 +${passivePct(NOAH_RESONANCE_CHANCE_PER_RANK)}%，滿級 ${R} 級 ${passivePct(NOAH_RESONANCE_CHANCE_PER_RANK * R)}%）。`,
      }),
      P(7, 3, "s1_soul_pact", {
        name: "月兔靈契", icon: "noah_soul_pact", maxRank: R,
        stat: (s, r) => { (s.ext ??= {}).noahSoulPact = r; },
        desc: r => `每擊殺一名敵人獲得 1 層「靈契」（最多 ${NOAH_SOUL_MAX_STACKS} 層，${NOAH_SOUL_SECONDS} 秒內未擊殺則清空）。每層靈契使魔法傷害 +${passivePct(NOAH_SOUL_PER_STACK_PER_RANK * r)}%（每級 +${passivePct(NOAH_SOUL_PER_STACK_PER_RANK)}%），滿級 ${R} 級每層 +${passivePct(NOAH_SOUL_PER_STACK_PER_RANK * R)}%、滿 ${NOAH_SOUL_MAX_STACKS} 層共 +${passivePct(NOAH_SOUL_PER_STACK_PER_RANK * R * NOAH_SOUL_MAX_STACKS)}%。`,
      }),
    ];
  }
  return [
    P(6, 0, "s2_shadow_pierce", {
      name: "兔影穿心", icon: "noah_shadow_pierce", maxRank: R,
      stat: (s, r) => { s.critChance += 0.01 * r; s.critMult += 0.04 * r; (s.ext ??= {}).noahShadowPierce = r; },
      desc: r => `暴擊率 +${r}%、暴擊傷害倍率 +${(0.04 * r).toFixed(2)}（滿級 ${R} 級暴擊率 +${R}%、暴擊傷害倍率 +${(0.04 * R).toFixed(2)}）。遠程物理攻擊命中時有 ${passivePct(NOAH_SHADOW_CHANCE_PER_RANK * r)}% 機率留下「穿心」弱點 ${NOAH_SHADOW_MARK_SECONDS} 秒，使其受到的所有傷害 +${passivePct(NOAH_SHADOW_MARK_PER_RANK * r)}%（滿級 ${R} 級機率 ${passivePct(NOAH_SHADOW_CHANCE_PER_RANK * R)}%、受傷 +${passivePct(NOAH_SHADOW_MARK_PER_RANK * R)}%）。`,
    }),
    P(6, 1, "s2_venom_ambush", {
      name: "毒兔潛襲", icon: "noah_venom_ambush", maxRank: R,
      stat: (s, r) => { s.dotDmg = (s.dotDmg ?? 0) + 0.03 * r; (s.ext ??= {}).noahVenomAmbush = r; },
      desc: r => `持續傷害（中毒、流血、燃燒）+${3 * r}%。任何直接命中有 ${passivePct(NOAH_VENOM_CHANCE_PER_RANK * r)}% 機率使目標中毒約 3 秒，毒素強度 ${(NOAH_VENOM_POISON_PER_RANK * r).toFixed(1)}（觸發機率每級 +${passivePct(NOAH_VENOM_CHANCE_PER_RANK)}%，滿級 ${R} 級 ${passivePct(NOAH_VENOM_CHANCE_PER_RANK * R)}%、毒素強度 ${(NOAH_VENOM_POISON_PER_RANK * R).toFixed(1)}）。`,
    }),
  ];
}

export function registerNoahTalentTrees({ registerTree, firstSkillsByJob, secondSkillsByJob, skillsRegistry, helpers }) {
  const { P, se, la, cs } = helpers;

  const makeSkillNode = (skillId, row, col, keyPrefix) => {
    const def = skillsRegistry[skillId];
    if (!def) return null;
    const isBuff = def.type === "buff" || def.type === "control";
    const modPer = isBuff ? { cd: 0.05, duration: 0.08 } : { dmg: 0.08, cd: 0.03 };
    return P(row, col, `${keyPrefix}_${skillId}`, {
      name: def.name,
      icon: def.icon,
      maxRank: 3,
      learn: skillId,
      mod: { skill: skillId, per: modPer },
      desc: rank => isBuff
        ? `解鎖並強化「${def.name}」：冷卻加速 +${rank * 5}%、持續時間 +${rank * 8}%。`
        : `解鎖並強化「${def.name}」：傷害 +${rank * 8}%、冷卻加速 +${rank * 3}%。`,
    });
  };

  // 1st job: 諾亞 (4 omni branches: Vanguard, Arcane, Marksman & Shadow, Omni Passives)
  const firstBranches = [
    {
      name: "近戰武技",
      icon: "sm_bash",
      desc: "習得劍士、商人、跆拳全一轉近戰與衝鋒技能，跨職自由混搭。",
      jobs: FIRST_BRANCH_JOBS[0],
    },
    {
      name: "元素聖光",
      icon: "mg_firebolt",
      desc: "習得法師、服事全一轉元素魔法與聖光輔助技能。",
      jobs: FIRST_BRANCH_JOBS[1],
    },
    {
      name: "遠程奇襲",
      icon: "ac_double",
      desc: "習得弓箭手、盜賊、忍者、槍手全一轉遠程與暗襲技能。",
      jobs: FIRST_BRANCH_JOBS[2],
    },
  ].map((meta, bi) => {
    const skillIds = [...new Set(meta.jobs.flatMap(j => firstSkillsByJob[j] ?? []))].filter(id => skillsRegistry[id]?.create);
    const talents = [];
    skillIds.forEach((sid, idx) => {
      const node = makeSkillNode(sid, Math.floor(idx / 4), idx % 4, `f${bi}`);
      if (node) talents.push(node);
    });
    return { name: meta.name, icon: meta.icon, desc: meta.desc, talents };
  });

  // Branch 3: Omni Passives (cross-class weapon-gated passives & universal boosts)
  const omniPassives = [
    P(0, 0, "omni_might", {
      name: "兔兔全能之力", icon: "sm_sword", maxRank: 5,
      stat: (s, r) => { s.powerMelee += 0.05 * r; s.powerRanged += 0.05 * r; s.powerMagic += 0.05 * r; },
      desc: r => `物理近戰、遠程與魔法威力全部 +${r * 5}%。`,
    }),
    P(0, 1, "omni_haste", {
      name: "星光迅捷", icon: "kn_twohandquicken", maxRank: 5,
      stat: (s, r) => { s.attackSpeed += 0.06 * r; s.moveSpeed += 0.03 * r; },
      desc: r => `攻擊速度 +${r * 6}%、移動速度 +${r * 3}%。`,
    }),
    P(0, 2, "omni_crit", {
      name: "精準直覺", icon: "ac_owl", maxRank: 5,
      stat: (s, r) => { s.critChance += 0.03 * r; s.critDamage += 0.08 * r; },
      desc: r => `暴擊率 +${r * 3}%、暴擊傷害 +${r * 8}%。`,
    }),
    P(0, 3, "omni_vitality", {
      name: "超新星體質", icon: "sm_recovery", maxRank: 5,
      stat: (s, r) => { s.maxHpPct += 0.06 * r; s.armor += 1 * r; },
      desc: r => `最大 HP +${r * 6}%、防禦 +${r}。`,
    }),
    P(1, 0, "omni_triple_attack", {
      name: "六合拳（全武器）", icon: "mo_tripleattack", maxRank: 5,
      weapons: ["클럽", "너클", "책"],
      stat: (s, r) => { s.tripleChance = (s.tripleChance ?? 0) + 0.015 * r; },
      desc: r => `普攻時有 +${(r * 1.5).toFixed(1)}% 機率觸發六合拳連擊（諾亞無視武器限制）。`,
    }),
    P(1, 1, "omni_blade_mastery", {
      name: "劍刃修練（全武器）", icon: "as_katar", maxRank: 5,
      weapons: ["검", "양손검", "단검", "카타르"],
      stat: (s, r) => { s.powerMelee += 0.04 * r; s.critChance += 0.02 * r; },
      desc: r => `近戰威力 +${r * 4}%、暴擊率 +${r * 2}%（諾亞無視武器限制）。`,
    }),
    P(1, 2, "omni_arcane_book", {
      name: "魔導書修練（全武器）", icon: "sa_advancedbook", maxRank: 5,
      weapons: ["책", "롯드"],
      stat: (s, r) => { s.powerMagic += 0.05 * r; s.cooldownReduction = (s.cooldownReduction ?? 0) + 0.03 * r; },
      desc: r => `魔法威力 +${r * 5}%、技能冷卻縮短 +${r * 3}%（諾亞無視武器限制）。`,
    }),
    P(1, 3, "omni_bow_gun", {
      name: "遠程專精（全武器）", icon: "ht_beastbane", maxRank: 5,
      weapons: ["활", "권총", "라이플", "샷건"],
      stat: (s, r) => { s.powerRanged += 0.05 * r; s.attackSpeed += 0.03 * r; },
      desc: r => `遠程威力 +${r * 5}%、攻擊速度 +${r * 3}%（諾亞無視武器限制）。`,
    }),
    P(2, 0, "omni_axe_hammer", {
      name: "重武修練（全武器）", icon: "bs_weaponresearch", maxRank: 5,
      weapons: ["도끼", "양손도끼", "창", "양손창"],
      stat: (s, r) => { s.powerMelee += 0.05 * r; s.armor += 1 * r; },
      desc: r => `物理威力 +${r * 5}%、防禦 +${r}（諾亞無視武器限制）。`,
    }),
    P(2, 1, "omni_area", {
      name: "次元擴張", icon: "wz_quagmire", maxRank: 5,
      stat: (s, r) => { s.area = (s.area ?? 0) + 0.05 * r; },
      desc: r => `所有技能範圍 +${r * 5}%。`,
    }),
    // 哈亞酷: +100 冷卻縮減 (Haste points) per rank; 10/10 = +1000.
    // Haste is stored as a fraction in the game (100 points = 1.0), and
    // cooldown = base / (1 + haste), the same unit as potions/blessings/AGI.
    P(2, 2, "omni_hayaku", {
      name: "哈亞酷", icon: "al_incagi", maxRank: HAYAKU_MAX_RANK,
      stat: (s, r) => { s.haste += HAYAKU_HASTE_PER_RANK * r; },
      desc: r => `冷卻縮減 +${Math.round(r * HAYAKU_HASTE_PER_RANK * 100)}（每級 +100，滿級 ${HAYAKU_MAX_RANK} 級共 +${Math.round(HAYAKU_MAX_RANK * HAYAKU_HASTE_PER_RANK * 100)}）。`,
    }),
    // 摸頭哈亞酷: requires 哈亞酷 10/10 (req must be maxed). Each rank shortens
    // every skill and basic-attack cooldown by another 5% via an independent
    // multiplier stored on stats.ext; 10/10 = x0.5.
    P(2, 3, "omni_headpat_hayaku", {
      name: "摸頭哈亞酷", icon: "pr_suffragium", maxRank: HEADPAT_HAYAKU_MAX_RANK,
      stat: (s, r) => { (s.ext ??= {}).noahHeadpatCdMult = headpatHayakuCooldownMult(r); },
      desc: r => `進入戰鬥後，所有技能與普攻的冷卻再 ×${headpatHayakuCooldownMult(r).toFixed(2)}（每級額外縮短 5%，滿級 ${HEADPAT_HAYAKU_MAX_RANK} 級無條件減半 ×0.50，不受冷卻縮減影響）。需先將「哈亞酷」點滿 ${HAYAKU_MAX_RANK}/${HAYAKU_MAX_RANK}。`,
    }, "omni_hayaku"),
  ];
  firstBranches.push({
    name: "全能被動",
    icon: "mo_tripleattack",
    desc: "跨職業全能被動與武器修練，諾亞裝備任何武器都能完美觸發。",
    talents: omniPassives,
  });

  registerTree(NOAH_JOB_ID, firstBranches);

  // 2nd job: 兔行者 (3 omni branches covering ALL 2nd-job skills)
  const secondBranches = [
    {
      name: "兔行武神",
      icon: "kn_bowlingbash",
      desc: "習得騎士、十字軍、武僧、鐵匠、拳聖全二轉技能。",
      jobs: SECOND_BRANCH_JOBS[0],
    },
    {
      name: "兔行大賢",
      icon: "wz_stormgust",
      desc: "習得巫師、賢者、祭司、鍊金術師、靈媒全二轉技能。",
      jobs: SECOND_BRANCH_JOBS[1],
    },
    {
      name: "兔行影射手",
      icon: "as_sonicblow",
      desc: "習得獵人、詩人／舞孃、刺客、流氓全二轉技能。",
      jobs: SECOND_BRANCH_JOBS[2],
    },
  ].map((meta, bi) => {
    const skillIds = [...new Set(meta.jobs.flatMap(j => secondSkillsByJob[j] ?? []))].filter(id => skillsRegistry[id]?.create);
    const talents = [];
    skillIds.forEach((sid, idx) => {
      const node = makeSkillNode(sid, Math.floor(idx / 4), idx % 4, `s${bi}`);
      if (node) talents.push(node);
    });
    return { name: meta.name, icon: meta.icon, desc: meta.desc, talents };
  });

  secondBranches.forEach((branch, bi) => branch.talents.push(...noahSecondPassives(P, bi)));

  registerTree(RABBIT_WALKER_JOB_ID, secondBranches);
}

// ---------------------------------------------------------------------------
// 兔行者 (tier 2) aura, based on the user's reference art:
//   pink scalloped lace ring with small hearts + a golden ornate ring with gold
//   4-point stars on the ground (slowly rotating), pink/gold light ribbons
//   swirling up around the lower body, and floating golden hearts + sparkles.
// The geometry is shared by the PixiJS (battle/town) and Canvas (preview) drawers
// through a tiny adapter so both look the same.
// ---------------------------------------------------------------------------
const RW_PINK = 0xff99cc, RW_PINK_LIGHT = 0xffc2e2, RW_PINK_PALE = 0xffe0f0;
const RW_GOLD = 0xffd266, RW_GOLD_LIGHT = 0xffe699, RW_GOLD_PALE = 0xfff3c4;

function rwHeartPoints(cx, cy, size, rot = 0) {
  const pts = [];
  const c = Math.cos(rot), sn = Math.sin(rot);
  for (let i = 0; i < 22; i++) {
    const t = (i / 22) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    const px = (x / 17) * size, py = ((y + 2) / 17) * size;
    pts.push(cx + px * c - py * sn, cy + px * sn + py * c);
  }
  return pts;
}

function rwStarPoints(cx, cy, r, rot = 0) {
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.38;
    pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  return pts;
}

function rwScallopPoints(cx, cy, rx, ry, rot, lobes = 18, amp = 0.07) {
  const pts = [];
  const n = lobes * 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + amp * Math.cos(lobes * (a - rot));
    pts.push(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k);
  }
  return pts;
}

function rwEllipsePoints(cx, cy, rx, ry, a0 = 0, a1 = Math.PI * 2, n = 48) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
  }
  return pts;
}

// Tapered ribbon: a spiral arc around the body whose width shrinks toward the tip.
function rwRibbonPolygon(cx, baseY, rx, ry, height, a0, turns, width, steps = 26) {
  const left = [], right = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = a0 + u * turns * Math.PI * 2;
    const x = cx + Math.cos(a) * rx * (1 - 0.12 * u);
    const y = baseY - u * height + Math.sin(a) * ry * 0.9;
    const da = 0.01;
    const tx = -Math.sin(a + da) * rx, ty = -height / (turns * Math.PI * 2) + Math.cos(a + da) * ry * 0.9;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len, ny = tx / len;
    const w = width * Math.sin(Math.PI * Math.min(1, 0.15 + u * 0.85)) * (1 - u * 0.75) + 0.3;
    left.push(x + nx * w, y + ny * w);
    right.unshift(y - ny * w);
    right.unshift(x - nx * w);
  }
  return left.concat(right);
}

export function drawRabbitWalkerAura(d, cx, feetY, t, scale = 1) {
  const S = scale;
  const gy = feetY + 2 * S;
  const spin = t * 0.55;
  const pulse = 0.94 + 0.06 * Math.sin(t * 3.0);

  // Soft warm pink/gold ground glow
  d.ellipse(cx, gy, 60 * S * pulse, 24 * S * pulse, RW_PINK, 0.34);
  d.ellipse(cx, gy, 46 * S * pulse, 18 * S * pulse, RW_GOLD_LIGHT, 0.34);
  d.ellipse(cx, gy, 30 * S, 11 * S, 0xfff6dc, 0.18);

  // Outer pink scalloped lace ring
  d.poly(rwScallopPoints(cx, gy, 56 * S, 21 * S, spin, 20, 0.06), null, 0, [0xff7fbe, 1, 2.6 * S]);
  d.poly(rwEllipsePoints(cx, gy, 50 * S, 18.5 * S), null, 0, [RW_PINK, 0.75, 1.2 * S]);
  // Small pink hearts + lace petals spaced around the outer rim
  for (let i = 0; i < 10; i++) {
    const a = spin + (i * Math.PI * 2) / 10;
    const x = cx + Math.cos(a) * 56 * S, y = gy + Math.sin(a) * 21 * S;
    const depth = 0.7 + 0.3 * (Math.sin(a) * 0.5 + 0.5);
    if (i % 2 === 0) d.poly(rwHeartPoints(x, y, 4.2 * S * depth), RW_PINK_PALE, 0.95);
    else d.ellipse(x, y, 2.6 * S * depth, 1.8 * S * depth, RW_PINK_LIGHT, 0.9);
  }

  // Middle golden ornate ring with glowing gold 4-point stars
  d.poly(rwEllipsePoints(cx, gy, 40 * S, 14.5 * S), null, 0, [0xffc94d, 1, 2.4 * S]);
  d.poly(rwEllipsePoints(cx, gy, 34 * S, 12 * S), null, 0, [RW_GOLD, 0.7, 1.1 * S]);
  for (let i = 0; i < 8; i++) {
    const a = -spin * 1.3 + (i * Math.PI * 2) / 8 + Math.PI / 8;
    const x = cx + Math.cos(a) * 37 * S, y = gy + Math.sin(a) * 13.2 * S;
    const tw = 0.65 + 0.35 * Math.sin(t * 5 + i * 1.7);
    d.poly(rwStarPoints(x, y, (2.2 + 1.4 * tw) * S, t * 0.8), RW_GOLD_PALE, 0.55 + 0.45 * tw);
  }
  for (let i = 0; i < 16; i++) {
    const a = spin * 0.7 + (i * Math.PI * 2) / 16;
    d.ellipse(cx + Math.cos(a) * 45 * S, gy + Math.sin(a) * 16.5 * S, 0.9 * S, 0.7 * S, 0xffffff, 0.7);
  }

  // Swirling pink and pale-gold light ribbons rising around the lower body
  const baseY = gy - 1 * S;
  const ribbons = [
    { color: RW_PINK_LIGHT, phase: t * 1.4, turns: 0.85 },
    { color: RW_GOLD_LIGHT, phase: t * 1.4 + Math.PI, turns: 0.8 },
    { color: RW_PINK, phase: t * 1.4 + Math.PI * 0.5, turns: 0.7 },
  ];
  for (const rb of ribbons) {
    const poly = rwRibbonPolygon(cx, baseY, 40 * S, 13 * S, 40 * S, rb.phase, rb.turns, 3.2 * S);
    d.poly(poly, rb.color, 0.85);
  }

  // Floating golden hearts and twinkling sparkles on the left and right
  const sides = [-1, 1];
  for (let k = 0; k < sides.length; k++) {
    const side = sides[k];
    for (let j = 0; j < 2; j++) {
      const bob = Math.sin(t * 2.2 + k * 1.3 + j * 2.1) * 3 * S;
      const drift = ((t * 9 + j * 22 + k * 11) % 44) * S;
      const fade = 1 - drift / (48 * S);
      const x = cx + side * (46 + j * 7) * S + Math.sin(t * 1.7 + j + k) * 2 * S;
      const y = feetY - (16 + j * 20) * S - drift + bob;
      const hs = (j === 0 ? 4.6 : 3.6) * S;
      d.poly(rwHeartPoints(x, y, hs * 1.35, side * 0.15), RW_GOLD, 0.35 * fade);
      d.poly(rwHeartPoints(x, y, hs, side * 0.15), RW_GOLD_LIGHT, 0.95 * fade);
    }
    for (let j = 0; j < 3; j++) {
      const tw = 0.5 + 0.5 * Math.sin(t * 6 + j * 2.3 + k * 0.9);
      const x = cx + side * (38 + ((j * 9 + k * 4) % 22)) * S;
      const y = feetY - (8 + j * 15) * S + Math.sin(t * 1.9 + j * 1.1 + k) * 2.5 * S;
      d.poly(rwStarPoints(x, y, (1.6 + 2.2 * tw) * S, t * 0.6), j % 2 ? 0xffffff : RW_GOLD_PALE, 0.35 + 0.65 * tw);
    }
  }
}

function rwPixiAdapter(g) {
  return {
    ellipse(x, y, rx, ry, color, alpha) { g.ellipse(x, y, rx, ry).fill({ color, alpha }); },
    poly(points, color, alpha, stroke) {
      if (color != null && alpha > 0) g.poly(points).fill({ color, alpha });
      if (stroke) g.poly(points).stroke({ width: stroke[2], color: stroke[0], alpha: stroke[1] });
    },
  };
}

function rwCanvasAdapter(ctx) {
  const path = (points) => {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
  };
  const rgba = (color, alpha) => "rgba(" + ((color >> 16) & 255) + ", " + ((color >> 8) & 255) + ", " + (color & 255) + ", " + alpha + ")";
  return {
    ellipse(x, y, rx, ry, color, alpha) {
      ctx.fillStyle = rgba(color, alpha);
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    },
    poly(points, color, alpha, stroke) {
      if (color != null && alpha > 0) { path(points); ctx.fillStyle = rgba(color, alpha); ctx.fill(); }
      if (stroke) { path(points); ctx.strokeStyle = rgba(stroke[0], stroke[1]); ctx.lineWidth = stroke[2]; ctx.stroke(); }
    },
  };
}

// 2D Canvas aura overlay for Character Creation / Select / Info previews
export function drawNoahCanvasAura(ctx, cx, cy, tierOrChar, timeSec, scale = 1, options = null) {
  if (!ctx) return;
  const { rabbitWalker: showRW, supernova: showSN } = resolveNoahAuraFlags(tierOrChar, options);
  if (!showRW && !showSN) return;
  ctx.save();
  if (scale !== 1) { ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.translate(-cx, -cy); }
  if (showRW) {
    // 2nd job 兔行者 (and 超新星諾亞 when enabled): pink-and-gold heart-lace magic circle + swirling ribbons + floating hearts
    drawRabbitWalkerAura(rwCanvasAdapter(ctx), cx, cy, timeSec, 1.45);
  }
  if (showSN) {
    // Advanced job 超新星諾亞: breathing nebula glow + counter-rotating starry constellation halos + orbiting stars & rising starlight motes
    const pulse = 0.88 + 0.12 * Math.sin(timeSec * 3.4);
    const shimmer = 0.85 + 0.15 * Math.sin(timeSec * 5.2 + 0.7);
    const hx = cx, hy = cy - 58 + Math.sin(timeSec * 2.1) * 2.5, R = 66;
    const bodyGrad = ctx.createRadialGradient(hx, hy, 8, hx, hy, 82 * pulse);
    bodyGrad.addColorStop(0, "rgba(255, 248, 220, " + (0.44 * shimmer).toFixed(3) + ")");
    bodyGrad.addColorStop(0.5, "rgba(255, 150, 225, " + (0.30 * shimmer).toFixed(3) + ")");
    bodyGrad.addColorStop(1, "rgba(130, 180, 255, 0)");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(hx, hy, 82 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Outer golden halo ring with subtle breathing radius
    const R1 = R * (0.97 + 0.03 * Math.sin(timeSec * 2.6));
    ctx.strokeStyle = "rgba(255, 226, 140, " + (0.85 + 0.15 * shimmer).toFixed(3) + ")";
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(hx, hy, R1, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating luminous arc highlights along outer halo
    ctx.save();
    ctx.strokeStyle = "rgba(255, 252, 230, 0.9)";
    ctx.lineWidth = 3.8;
    for (let k = 0; k < 3; k++) {
      const a0 = timeSec * 1.15 + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(hx, hy, R1, a0, a0 + 0.55);
      ctx.stroke();
    }
    ctx.restore();

    // Counter-rotating dashed celestial inner ring
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(-timeSec * 0.75);
    ctx.strokeStyle = "rgba(180, 225, 255, 0.72)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, R - 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Orbiting twinkling 4-point stars + trailing stardust
    for (let i = 0; i < 6; i++) {
      const a = timeSec * 1.65 + (i * Math.PI * 2) / 6;
      const sx = hx + Math.cos(a) * R1;
      const sy = hy + Math.sin(a) * R1;
      const r = 5.0 + 2.2 * Math.sin(timeSec * 5.2 + i * 1.1);
      // Soft trailing motes behind each orbiting star
      for (let tr = 1; tr <= 2; tr++) {
        const ta = a - tr * 0.14;
        const tx = hx + Math.cos(ta) * R1;
        const ty = hy + Math.sin(ta) * R1;
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,246,204," + (0.55 - tr * 0.18) + ")" : "rgba(184,228,255," + (0.55 - tr * 0.18) + ")";
        ctx.beginPath();
        ctx.arc(tx, ty, 2.4 - tr * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = i % 2 === 0 ? "#fff6cc" : "#b8e4ff";
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r * 0.35, sy - r * 0.35);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx + r * 0.35, sy + r * 0.35);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r * 0.35, sy + r * 0.35);
      ctx.lineTo(sx - r, sy);
      ctx.lineTo(sx - r * 0.35, sy - r * 0.35);
      ctx.closePath();
      ctx.fill();
    }

    // Rising starlight motes drifting upward around Noah
    for (let m = 0; m < 6; m++) {
      const cycle = ((timeSec * 0.45 + m * 0.167) % 1);
      const fade = Math.sin(cycle * Math.PI);
      const mx = hx + Math.sin(timeSec * 1.5 + m * 2.1) * (42 + (m % 3) * 10);
      const my = (cy - 10) - cycle * 96;
      const mr = 1.6 + 1.4 * fade;
      ctx.fillStyle = m % 2 === 0 ? "rgba(255,244,196," + (0.75 * fade).toFixed(3) + ")" : "rgba(190,230,255," + (0.75 * fade).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// PixiJS tier aura attached to player/town view container.
// The battle/town world is drawn by the 3D billboard renderer, which only draws
// sprites (and ellipse decals), not plain Graphics. So the aura is painted with the
// same 2D drawing code as the previews onto a canvas, uploaded as a texture and
// shown as a sprite behind Noah.
const NOAH_AURA_CANVAS = { w: 300, h: 300, ax: 150, ay: 200 };
// Preview canvases draw Noah at 2.2x with the canvas aura sized for that; in the
// world Noah is drawn at 1x.
const NOAH_AURA_WORLD_SCALE = 1 / 1.9;
const NOAH_AURA_REDRAW_INTERVAL = 1 / 24;

export function createNoahPixiAura(PIXI, tierOrChar, options = null) {
  if (!PIXI) return null;
  const flags = resolveNoahAuraFlags(tierOrChar, options);
  if (!flags.rabbitWalker && !flags.supernova) return null;
  const root = new PIXI.Container();
  root.label = "noah-aura";
  let t = 0;
  let accum = NOAH_AURA_REDRAW_INTERVAL;

  if (PIXI.Sprite && PIXI.Texture && typeof document !== "undefined") {
    const { w, h, ax, ay } = NOAH_AURA_CANVAS;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    const texture = PIXI.Texture.from(canvas);
    const sprite = new PIXI.Sprite(texture);
    sprite.anchor.set(ax / w, ay / h);
    sprite.label = "noah-aura-sprite";
    root.addChild(sprite);
    function syncThreeTexture(world3d) {
      if (!world3d || !texture.source) return;
      const batch = world3d.batches?.get(texture.source) ?? world3d.softBatches?.get(texture.source);
      const threeTex = batch?.mesh?.material?.uniforms?.map?.value;
      if (threeTex) threeTex.needsUpdate = true;
    }
    function update(dt, world3d) {
      const step = dt || 0;
      t += step;
      accum += step;
      if (step > 0 && accum < NOAH_AURA_REDRAW_INTERVAL) return;
      accum = 0;
      ctx.clearRect(0, 0, w, h);
      drawNoahCanvasAura(ctx, ax, ay, flags.supernova ? 3 : 2, t, NOAH_AURA_WORLD_SCALE, flags);
      if (texture.source) texture.source.update();
      else texture.update?.();
      syncThreeTexture(world3d);
    }
    function destroy() {
      root.parent?.removeChild?.(root);
      root.destroy?.({ children: true });
      texture.destroy?.(true);
    }
    update(0);
    return { view: root, update, destroy, flags };
  }

  // Fallback (no Sprite/Texture available): plain Graphics, as before.
  const ring = new PIXI.Graphics();
  root.addChild(ring);
  const stars = [];
  if (flags.supernova) {
    for (let i = 0; i < 7; i++) {
      const g = new PIXI.Graphics();
      root.addChild(g);
      stars.push(g);
    }
  }
  function update(dt) {
    t += dt || 0.016;
    ring.clear();
    if (flags.rabbitWalker) {
      drawRabbitWalkerAura(rwPixiAdapter(ring), 0, 0, t, 1);
    }
    if (flags.supernova) {
      const p = 0.92 + 0.08 * Math.sin(t * 4.2);
      ring.circle(0, -34, 44 * p).fill({ color: 0xffe4b5, alpha: 0.16 });
      ring.circle(0, -34, 30 * p).fill({ color: 0xffa6de, alpha: 0.2 });
      ring.ellipse(0, 2, 34 * p, 13 * p).stroke({ width: 1.8, color: 0xffdf99, alpha: 0.72 });
      const cy = -38, R = 40;
      ring.circle(0, cy, R).stroke({ width: 2.2, color: 0xfff0b8, alpha: 0.9 });
      ring.circle(0, cy, R - 6).stroke({ width: 1.4, color: 0xaad8ff, alpha: 0.68 });
      for (let i = 0; i < stars.length; i++) {
        const a = t * 1.8 + (i * Math.PI * 2) / stars.length;
        const sx = Math.cos(a) * R;
        const sy = cy + Math.sin(a) * R;
        const sz = 3.5 + 1.6 * Math.sin(t * 5.5 + i * 1.3);
        const col = i % 2 === 0 ? 0xfff7cc : 0xbce6ff;
        const g = stars[i];
        g.clear();
        g.position.set(sx, sy);
        g.poly([0, -sz, sz * 0.35, -sz * 0.35, sz, 0, sz * 0.35, sz * 0.35, 0, sz, -sz * 0.35, sz * 0.35, -sz, 0, -sz * 0.35, -sz * 0.35]).fill({ color: col, alpha: 0.95 });
      }
    }
  }
  function destroy() {
    root.parent?.removeChild?.(root);
    root.destroy?.({ children: true });
  }
  update(0);
  return { view: root, update, destroy, flags };
}

export function syncNoahTownAura(lobby, PIXI, character) {
  if (!lobby) return null;
  if (lobby._noahTownAura) {
    lobby._noahTownAura.destroy?.();
    lobby._noahTownAura = null;
  }
  if (!PIXI || !lobby.player?.view || !hasVisibleNoahAura(character)) return null;
  const aura = createNoahPixiAura(PIXI, character);
  if (aura) {
    lobby.player.view.addChildAt(aura.view, 0);
    lobby._noahTownAura = aura;
  }
  return aura;
}

export function noahSlotDraw(draw, character) {
  if (!hasVisibleNoahAura(character)) return draw;
  return (ctx, parts, action, dir, frame, x, y, scale = 1) => {
    drawNoahCanvasAura(ctx, x, y, character, frame * 0.11, 0.52 * scale);
    return draw(ctx, parts, action, dir, frame, x, y, scale);
  };
}

function escNoahHtml(text) {
  return String(text).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
}

function noahAuraButtonSpec(key) {
  if (key === "rabbitWalker") {
    return {
      label: noahLangText("Aura Caminaconejo", "Rabbit Walker Aura", "兔行者光圈", "Aura Coelhandante", "ラビットウォーカー光輪"),
      hint: noahLangText(
        "Muestra u oculta el aura rosa de encaje de Caminaconejo.",
        "Show or hide the Rabbit Walker pink heart-lace aura.",
        "開關諾亞二轉「兔行者」的粉色蕾絲愛心光圈。",
        "Mostra ou oculta a aura rosa de renda de Coelhandante.",
        "ノア2次職「ラビットウォーカー」のピンク光輪を表示／非表示にします。",
      ),
    };
  }
  return {
    label: noahLangText("Aura Supernova", "Supernova Aura", "超新星光圈", "Aura Supernova", "超新星光輪"),
    hint: noahLangText(
      "Muestra u oculta el halo estelar de Noah Supernova.",
      "Show or hide the Supernova Noah starry halo aura.",
      "開關諾亞進階「超新星諾亞」的背後星環與光芒。",
      "Mostra ou oculta o halo estelar de Noah Supernova.",
      "ノア上位職「スーパーノヴァ・ノア」の星環オーラを表示／非表示にします。",
    ),
  };
}

// Mounts Noah's 2nd-job (兔行者光圈) and Advanced-job (超新星光圈) aura switches
// inside the Character Panel (Equipment preview & Cosmetics preview).
export function mountNoahAuraToggles({ read, equipRoot, cosRoot, save, onChange }) {
  const roots = [equipRoot, cosRoot].filter(Boolean);
  for (const r of roots) {
    r.querySelectorAll?.(".noah-aura-toggles")?.forEach?.(el => el.remove());
  }
  const character = typeof read === "function" ? read() : read;
  const tier = noahTier(character);
  if (tier < 2 || !roots.length) return null;

  const keys = tier >= 3 ? ["rabbitWalker", "supernova"] : ["rabbitWalker"];
  const onLabel = noahLangText("Sí", "On", "開", "Sim", "オン");
  const offLabel = noahLangText("No", "Off", "關", "Não", "オフ");
  const bars = [];

  const renderBar = (root) => {
    const doc = root.ownerDocument ?? document;
    const bar = doc.createElement("div");
    bar.className = "noah-aura-toggles";
    const isEquipCenter = root === equipRoot;
    bar.style.cssText = isEquipCenter
      ? "position:absolute;top:6px;left:6px;right:6px;z-index:2;display:flex;flex-wrap:wrap;justify-content:center;gap:4px;"
      : "display:flex;flex-wrap:wrap;justify-content:center;gap:4px;margin:4px 0 6px;";
    const current = typeof read === "function" ? read() : character;
    const settings = noahAuraSettings(current);

    for (const key of keys) {
      const enabled = settings[key];
      const spec = noahAuraButtonSpec(key);
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "ro-btn small noah-aura-btn" + (enabled ? " primary" : "");
      btn.dataset.noahAura = key;
      btn.dataset.state = enabled ? "on" : "off";
      btn.setAttribute("aria-pressed", enabled ? "true" : "false");
      btn.title = spec.hint;
      btn.innerHTML = escNoahHtml(spec.label) + "：<b>" + escNoahHtml(enabled ? onLabel : offLabel) + "</b>";
      btn.addEventListener("click", () => {
        const latest = typeof read === "function" ? read() : character;
        const now = noahAuraSettings(latest);
        setNoahAuraSetting(latest, key, !now[key]);
        save?.();
        mountNoahAuraToggles({ read, equipRoot, cosRoot, save, onChange });
        onChange?.(latest);
      });
      bar.append(btn);
    }

    const canvas = root.querySelector?.("canvas");
    if (canvas && canvas.parentElement === root) {
      canvas.insertAdjacentElement("afterend", bar);
    } else {
      root.append(bar);
    }
    bars.push(bar);
  };

  for (const r of roots) renderBar(r);
  return { bars, keys };
}

// Noah's thrown basketball: 8 rotation frames of the pink lace winged-heart basketball
// (assets/noah_basketball.png, built by scripts/build-noah-sprites.py).
export const NOAH_BASKETBALL_FRAMES = 8;
export const NOAH_BASKETBALL_SRC = new URL("./assets/noah_basketball.png", import.meta.url).href;
const noahBallFrames = { textures: null, loading: false, failed: false };

function loadNoahBasketballFrames(PIXI) {
  if (noahBallFrames.textures || noahBallFrames.loading || noahBallFrames.failed) return;
  if (!PIXI?.Sprite || !PIXI?.Texture || typeof Image === "undefined") return;
  noahBallFrames.loading = true;
  const img = new Image();
  img.onload = () => {
    try {
      const count = NOAH_BASKETBALL_FRAMES;
      const fw = Math.floor(img.naturalWidth / count), fh = img.naturalHeight;
      const frames = [];
      for (let i = 0; i < count; i++) {
        const cv = document.createElement("canvas");
        cv.width = fw; cv.height = fh;
        cv.getContext("2d").drawImage(img, i * fw, 0, fw, fh, 0, 0, fw, fh);
        const tex = PIXI.Texture.from(cv);
        if (tex?.source) tex.source.scaleMode = "nearest";
        frames.push(tex);
      }
      noahBallFrames.textures = frames;
    } catch {
      noahBallFrames.failed = true;
    }
    noahBallFrames.loading = false;
  };
  img.onerror = () => { noahBallFrames.loading = false; noahBallFrames.failed = true; };
  img.src = NOAH_BASKETBALL_SRC;
}

// Fallback while the sprite strip is still loading: a small pink basketball drawn with Graphics.
export function createBasketballGraphic(PIXI, radius = 9) {
  const g = new PIXI.Graphics();
  g.circle(0, 0, radius).fill({ color: 0xf59ac0 }).stroke({ width: 1.5, color: 0x8a3a5e });
  g.circle(-radius * 0.32, -radius * 0.32, radius * 0.25).fill({ color: 0xffd6ea, alpha: 0.85 });
  g.moveTo(-radius + 1, 0).lineTo(radius - 1, 0).stroke({ width: 1.1, color: 0x8a3a5e });
  g.moveTo(0, -radius + 1).lineTo(0, radius - 1).stroke({ width: 1.1, color: 0x8a3a5e });
  g.arc(-radius * 0.58, 0, radius * 0.62, -1.1, 1.1).stroke({ width: 1.0, color: 0x8a3a5e });
  g.arc(radius * 0.58, 0, radius * 0.62, Math.PI - 1.1, Math.PI + 1.1).stroke({ width: 1.0, color: 0x8a3a5e });
  return g;
}

function createNoahBasketballProjectile(PIXI) {
  loadNoahBasketballFrames(PIXI);
  const root = new PIXI.Container();
  root.label = "noah-basketball";
  const fallback = createBasketballGraphic(PIXI, 9);
  root.addChild(fallback);
  root._noahBall = { sprite: null, fallback, t: Math.random() * 0.8 };
  return root;
}

function updateNoahBasketballProjectile(PIXI, root, dt) {
  const st = root._noahBall;
  if (!st) return;
  st.t += dt || 0.016;
  const frames = noahBallFrames.textures;
  if (frames && !st.sprite && PIXI?.Sprite) {
    const sp = new PIXI.Sprite(frames[0]);
    sp.anchor.set(0.5);
    root.addChild(sp);
    st.sprite = sp;
    if (st.fallback) { root.removeChild(st.fallback); st.fallback.destroy?.(); st.fallback = null; }
  }
  if (st.sprite) {
    // The 8 frames are the ball's own rotation, so cycle them instead of spinning the sprite.
    st.sprite.texture = frames[Math.floor(st.t * 12) % frames.length];
  } else {
    root.rotation += (dt || 0.016) * 10;
  }
}

// Hook into battle startup: attach Noah's tier aura and basketball projectile for ranged weapons
export function armNoah(game, basicWeapon, weaponDef, { PIXI, character } = {}) {
  const job = character?.job ?? game?.classDef?.id;
  if (!isNoahJob(job)) return;

  // 1. Attach tier aura on player sprite (Tier 2 pink ring, Tier 3 glow + starry ring), respecting character toggles
  const target = character ?? { job, advancedJob: game?.loadout?.advancedCatalog?.length ? SUPERNOVA_NOAH_ID : undefined };
  if (hasVisibleNoahAura(target) && PIXI && game?.player?.view) {
    const aura = createNoahPixiAura(PIXI, target);
    if (aura) {
      game.player.view.addChildAt(aura.view, 0);
      game._noahAura = aura;
    }
  }

  // 2. If ranged weapon equipped (and not Enma 1199), turn basic attack projectiles into spinning basketballs!
  if (weaponDef && weaponDef.itemId !== 1199 && isNoahRangedWeapon(weaponDef.wtype) && PIXI && game) {
    game._noahBasketball = true;
    loadNoahBasketballFrames(PIXI);
  }
}

export function noahTick(game, dt) {
  if (!game) return;
  if (game._noahAura) {
    game._noahAura.update(dt, game.world3d);
  }
  if (game._noahBasketball && Array.isArray(game.projectiles)) {
    for (const p of game.projectiles) {
      if (p._noahBall || p.fromEnemy) continue;
      if (p.skillId && p.skillId !== game.basicAttack && p.skillId !== game.weaponBasic) continue;
      if (!p.view) continue;
      p._noahBall = true;
      // Replace basic projectile graphic with spinning basketball
      const PIXI = game._noahPixi;
      if (PIXI) {
        p.view.removeChildren();
        const ball = createNoahBasketballProjectile(PIXI);
        p.view.addChild(ball);
        p._noahBallSprite = ball;
      }
    }
    for (const p of game.projectiles) {
      if (p._noahBallSprite) updateNoahBasketballProjectile(game._noahPixi, p._noahBallSprite, dt);
    }
  }
}
