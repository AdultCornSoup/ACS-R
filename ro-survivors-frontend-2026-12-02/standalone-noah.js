// Playable class 「諾亞」 (Noah):
//   - 1st job: 諾亞 (noah), Job Lv cap 70
//   - 2nd job: 兔行者 (rabbit_walker), Job Lv cap 70, pink ground aura ring
//   - Advanced job: 超新星諾亞 (supernova_noah), glow + starry constellation ring
//   - Account-permanent unlock for 30,000 Kafra coins (currency from selling items)
//   - Upper-tier bonus: +10 to all base stats (STR/AGI/VIT/INT/DEX/LUK)
//   - Equips ALL weapons; ignores weapon-type restrictions for all learned passives/skills
//   - Weapon-based bunny forms: unarmed -> bare, melee -> briefcase, ranged -> basketball (+ basketball projectile)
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

export function noahBodyForWeapon(wtype) {
  if (!wtype) return "noah";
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

  registerTree(RABBIT_WALKER_JOB_ID, secondBranches);
}

// 2D Canvas aura overlay for Character Creation / Select / Info previews
export function drawNoahCanvasAura(ctx, cx, cy, tier, timeSec) {
  if (!ctx || tier < 2) return;
  ctx.save();
  if (tier === 2) {
    // 2nd job 兔行者: subtle small pink ground aura ring under feet
    const pulse = 0.85 + 0.15 * Math.sin(timeSec * 3.2);
    const rx = 44 * pulse, ry = 15 * pulse;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx * 1.25);
    grad.addColorStop(0, "rgba(255, 165, 215, 0.32)");
    grad.addColorStop(0.65, "rgba(255, 120, 195, 0.45)");
    grad.addColorStop(1, "rgba(255, 120, 195, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.25, ry * 1.25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 190, 228, 0.85)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tier >= 3) {
    // Advanced job 超新星諾亞: radiant glow + rotating starry constellation ring
    const pulse = 0.9 + 0.1 * Math.sin(timeSec * 4.0);
    // Radiant aura behind body
    const bodyGrad = ctx.createRadialGradient(cx, cy - 58, 10, cx, cy - 58, 78 * pulse);
    bodyGrad.addColorStop(0, "rgba(255, 245, 210, 0.42)");
    bodyGrad.addColorStop(0.5, "rgba(255, 150, 225, 0.28)");
    bodyGrad.addColorStop(1, "rgba(130, 180, 255, 0)");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(cx, cy - 58, 78 * pulse, 0, Math.PI * 2);
    ctx.fill();
    // Tilted starry orbit ring
    ctx.save();
    ctx.translate(cx, cy - 52);
    ctx.rotate(-0.22);
    ctx.strokeStyle = "rgba(255, 236, 175, 0.82)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 60, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(180, 225, 255, 0.6)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 50, 15, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Orbiting 4-point stars
    for (let i = 0; i < 6; i++) {
      const a = timeSec * 1.6 + (i * Math.PI * 2) / 6;
      const sx = Math.cos(a) * 60;
      const sy = Math.sin(a) * 20;
      const r = 5.2 + 2.0 * Math.sin(timeSec * 5 + i);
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
    ctx.restore();
  }
  ctx.restore();
}

// PixiJS tier aura attached to player/town view container
export function createNoahPixiAura(PIXI, tier) {
  if (!PIXI || tier < 2) return null;
  const root = new PIXI.Container();
  root.label = "noah-aura";
  const ring = new PIXI.Graphics();
  root.addChild(ring);
  const stars = [];
  if (tier >= 3) {
    for (let i = 0; i < 7; i++) {
      const g = new PIXI.Graphics();
      root.addChild(g);
      stars.push(g);
    }
  }
  let t = 0;
  function update(dt) {
    t += dt || 0.016;
    ring.clear();
    if (tier === 2) {
      const p = 0.88 + 0.12 * Math.sin(t * 3.4);
      ring.ellipse(0, 2, 34 * p, 13 * p).fill({ color: 0xff8ec8, alpha: 0.28 });
      ring.ellipse(0, 2, 28 * p, 11 * p).stroke({ width: 2.2, color: 0xffbce2, alpha: 0.9 });
      ring.ellipse(0, 2, 16 * p, 6 * p).stroke({ width: 1.2, color: 0xffffff, alpha: 0.45 });
    } else {
      const p = 0.92 + 0.08 * Math.sin(t * 4.2);
      // Radiant body glow
      ring.circle(0, -34, 44 * p).fill({ color: 0xffe4b5, alpha: 0.16 });
      ring.circle(0, -34, 30 * p).fill({ color: 0xffa6de, alpha: 0.2 });
      // Ground light circle
      ring.ellipse(0, 2, 34 * p, 13 * p).stroke({ width: 1.8, color: 0xffdf99, alpha: 0.72 });
      // Starry constellation orbit ring around Noah
      ring.ellipse(0, -34, 48, 16).stroke({ width: 2.2, color: 0xfff0b8, alpha: 0.9 });
      ring.ellipse(0, -34, 40, 12).stroke({ width: 1.4, color: 0xaad8ff, alpha: 0.68 });
      for (let i = 0; i < stars.length; i++) {
        const a = t * 1.8 + (i * Math.PI * 2) / stars.length;
        const sx = Math.cos(a) * 48;
        const sy = -34 + Math.sin(a) * 16;
        const sz = 3.5 + 1.6 * Math.sin(t * 5.5 + i * 1.3);
        const col = i % 2 === 0 ? 0xfff7cc : 0xbce6ff;
        const g = stars[i];
        g.clear();
        g.position.set(sx, sy);
        g.poly([0, -sz, sz * 0.35, -sz * 0.35, sz, 0, sz * 0.35, sz * 0.35, 0, sz, -sz * 0.35, sz * 0.35, -sz, 0, -sz * 0.35, -sz * 0.35]).fill({ color: col, alpha: 0.95 });
      }
    }
  }
  update(0);
  return { view: root, update };
}

// Create a PixiJS spinning basketball graphic for Noah's ranged basic attack projectile
export function createBasketballGraphic(PIXI, radius = 9) {
  const g = new PIXI.Graphics();
  g.circle(0, 0, radius).fill({ color: 0xee6c1e }).stroke({ width: 1.5, color: 0x4a1c08 });
  // Highlight
  g.circle(-radius * 0.32, -radius * 0.32, radius * 0.25).fill({ color: 0xffc88a, alpha: 0.85 });
  // Black basketball seams
  g.moveTo(-radius + 1, 0).lineTo(radius - 1, 0).stroke({ width: 1.2, color: 0x3b1506 });
  g.moveTo(0, -radius + 1).lineTo(0, radius - 1).stroke({ width: 1.2, color: 0x3b1506 });
  g.arc(-radius * 0.58, 0, radius * 0.62, -1.1, 1.1).stroke({ width: 1.1, color: 0x3b1506 });
  g.arc(radius * 0.58, 0, radius * 0.62, Math.PI - 1.1, Math.PI + 1.1).stroke({ width: 1.1, color: 0x3b1506 });
  return g;
}

// Hook into battle startup: attach Noah's tier aura and basketball projectile for ranged weapons
export function armNoah(game, basicWeapon, weaponDef, { PIXI, character } = {}) {
  const job = character?.job ?? game?.classDef?.id;
  if (!isNoahJob(job)) return;

  // 1. Attach tier aura on player sprite (Tier 2 pink ring, Tier 3 glow + starry ring)
  const tier = noahTier(character ?? { job, advancedJob: game?.loadout?.advancedCatalog?.length ? SUPERNOVA_NOAH_ID : undefined });
  if (tier >= 2 && PIXI && game?.player?.view) {
    const aura = createNoahPixiAura(PIXI, tier);
    if (aura) {
      game.player.view.addChildAt(aura.view, 0);
      game._noahAura = aura;
    }
  }

  // 2. If ranged weapon equipped (and not Enma 1199), turn basic attack projectiles into spinning basketballs!
  if (weaponDef && weaponDef.itemId !== 1199 && isNoahRangedWeapon(weaponDef.wtype) && PIXI && game) {
    game._noahBasketball = true;
  }
}

export function noahTick(game, dt) {
  if (!game) return;
  if (game._noahAura) {
    game._noahAura.update(dt);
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
        const ball = createBasketballGraphic(PIXI, 10);
        p.view.addChild(ball);
        p._noahBallSprite = ball;
      }
    }
    for (const p of game.projectiles) {
      if (p._noahBallSprite) p._noahBallSprite.rotation += (dt || 0.016) * 10;
    }
  }
}
