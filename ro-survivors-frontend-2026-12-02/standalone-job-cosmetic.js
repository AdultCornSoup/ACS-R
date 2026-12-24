// 「職業」外觀欄位 (job cosmetic slot) in 角色 › 外觀.
// Lets a character show the body sprite of any job it has already been through
// on its own job line (e.g. 武術宗師 → 武道家 → 服事). Only the drawn body
// changes: character.job / promotion / advancedJob, skills, talents, stats and
// equipment rules are never touched. The choice is saved on the character as
// character.cosmeticJob (absent = current job appearance, old saves unchanged).
import { glastAdvancement, hasGlastAdvancement } from "./standalone-glast-heim-story.js";

export const JOB_COSMETIC_SLOT = "job";
export const JOB_COSMETIC_FIELD = "cosmeticJob";

// Second job -> first job (game job definitions: sc[].base).
const SECOND_JOB_BASE = Object.freeze({
  knight: "swordsman", crusader: "swordsman", wizard: "mage", sage: "mage",
  hunter: "archer", bard: "archer", priest: "acolyte", monk: "acolyte",
  assassin: "thief", rogue: "thief", blacksmith: "merchant", alchemist: "merchant",
  star_gladiator: "taekwon", soul_linker: "taekwon", rabbit_walker: "noah",
});

// Jobs whose body sprite exists in assets/manifest.json characters.bodies.
// 初心者 (novice) has no body sprite in this game (novices are drawn as 劍士), so it is not offered.
export const JOB_BODY_SPRITES = Object.freeze(new Set([
  "swordsman", "mage", "archer", "acolyte", "thief", "merchant", "taekwon", "ninja", "gunslinger",
  "knight", "crusader", "wizard", "sage", "hunter", "bard", "priest", "monk", "assassin", "rogue",
  "blacksmith", "alchemist", "star_gladiator", "soul_linker",
  "lord_knight", "paladin", "high_wizard", "professor", "sniper", "clown", "gypsy", "high_priest",
  "champion", "assassin_cross", "stalker", "whitesmith", "creator",
  "noah", "rabbit_walker",
]));

const NOAH_LINE = new Set(["noah", "rabbit_walker", "supernova_noah"]);
const PECO_JOBS = new Set(["knight", "crusader", "lord_knight", "paladin"]);

const JOB_NAMES = Object.freeze({
  novice: ["Novice", "初心者", "Aprendiz", "ノービス"],
  swordsman: ["Swordman", "劍士", "Espadachim", "ソードマン"],
  mage: ["Mage", "魔法師", "Mago", "マジシャン"],
  archer: ["Archer", "弓箭手", "Arqueiro", "アーチャー"],
  acolyte: ["Acolyte", "服事", "Noviço", "アコライト"],
  thief: ["Thief", "盜賊", "Gatuno", "シーフ"],
  merchant: ["Merchant", "商人", "Mercador", "マーチャント"],
  taekwon: ["Taekwon", "跆拳", "Taekwon", "テコンキッド"],
  ninja: ["Ninja", "忍者", "Ninja", "忍者"],
  gunslinger: ["Gunslinger", "槍手", "Justiceiro", "ガンスリンガー"],
  knight: ["Knight", "騎士", "Cavaleiro", "ナイト"],
  crusader: ["Crusader", "十字軍", "Templário", "クルセイダー"],
  wizard: ["Wizard", "巫師", "Bruxo", "ウィザード"],
  sage: ["Sage", "賢者", "Sábio", "セージ"],
  hunter: ["Hunter", "獵人", "Caçador", "ハンター"],
  bard: ["Bard", "詩人", "Bardo", "バード"],
  dancer: ["Dancer", "舞孃", "Odalisca", "ダンサー"],
  priest: ["Priest", "祭司", "Sacerdote", "プリースト"],
  monk: ["Monk", "武道家", "Monge", "モンク"],
  assassin: ["Assassin", "刺客", "Algoz", "アサシン"],
  rogue: ["Rogue", "流氓", "Arruaceiro", "ローグ"],
  blacksmith: ["Blacksmith", "鐵匠", "Ferreiro", "ブラックスミス"],
  alchemist: ["Alchemist", "鍊金術士", "Alquimista", "アルケミスト"],
  star_gladiator: ["Star Gladiator", "拳聖", "Mestre Taekwon", "拳聖"],
  soul_linker: ["Soul Linker", "靈媒", "Espiritualista", "ソウルリンカー"],
  lord_knight: ["Lord Knight", "騎士領主", "Lorde", "ロードナイト"],
  paladin: ["Paladin", "聖殿十字軍", "Paladino", "パラディン"],
  high_wizard: ["High Wizard", "超魔導師", "Arquimago", "ハイウィザード"],
  professor: ["Professor", "智者", "Professor", "プロフェッサー"],
  sniper: ["Sniper", "神射手", "Atirador de Elite", "スナイパー"],
  clown: ["Clown", "搞笑藝人", "Menestrel", "クラウン"],
  gypsy: ["Gypsy", "冷豔舞姬", "Cigana", "ジプシー"],
  high_priest: ["High Priest", "神官", "Sumo Sacerdote", "ハイプリースト"],
  champion: ["Champion", "武術宗師", "Mestre", "チャンピオン"],
  assassin_cross: ["Assassin Cross", "十字刺客", "Algoz", "アサシンクロス"],
  stalker: ["Stalker", "神行太保", "Desordeiro", "ストーカー"],
  whitesmith: ["Whitesmith", "神工匠", "Mestre-Ferreiro", "ホワイトスミス"],
  creator: ["Creator", "創造者", "Criador", "クリエイター"],
  noah: ["Noah", "諾亞", "Noah", "ノア"],
  rabbit_walker: ["Rabbit Walker", "兔行者", "Rabbit Walker", "ラビットウォーカー"],
  supernova_noah: ["Supernova Noah", "超新星諾亞", "Supernova Noah", "スーパーノヴァ・ノア"],
});

function langIndex() {
  const lang = typeof document !== "undefined" ? document.documentElement?.lang : "";
  if (!lang || lang.startsWith("zh")) return 1;
  if (lang === "pt-BR" || lang === "pt") return 2;
  if (lang === "ja") return 3;
  return 0;
}

export function jobCosmeticName(id, gender) {
  let key = id;
  if (id === "bard" && gender === "f") key = "dancer";
  const names = JOB_NAMES[key];
  return names ? names[langIndex()] : String(id ?? "");
}

// The job whose sprite the game draws by default (promotion ?? job), without _peco.
function currentSpriteJob(character) {
  const job = character?.promotion ?? character?.job;
  return job === "novice" ? "swordsman" : job;
}

function advancedId(character) {
  if (!character || !hasGlastAdvancement(character)) return null;
  return glastAdvancement(character)?.id ?? null;
}

// Jobs the character has gone through, newest first: [advanced?, current, ..., first job].
export function jobCosmeticLine(character) {
  if (!character || typeof character !== "object") return [];
  const line = [];
  const advanced = advancedId(character);
  if (advanced) line.push(advanced);
  let job = currentSpriteJob(character);
  const seen = new Set(line);
  while (typeof job === "string" && job && !seen.has(job)) {
    seen.add(job);
    line.push(job);
    job = SECOND_JOB_BASE[job];
  }
  return line;
}

// Options offered in the 「職業」 slot: the line, keeping only jobs with a body sprite.
export function jobCosmeticOptions(character) {
  return jobCosmeticLine(character).filter(id => JOB_BODY_SPRITES.has(id));
}

export function defaultJobCosmetic(character) {
  const line = jobCosmeticLine(character);
  return line.find(id => JOB_BODY_SPRITES.has(id)) ?? line[0] ?? null;
}

// The saved choice if it is still valid for this character, otherwise null.
export function savedJobCosmetic(character) {
  const saved = character?.[JOB_COSMETIC_FIELD];
  if (typeof saved !== "string") return null;
  const options = jobCosmeticOptions(character);
  if (!options.includes(saved) || saved === defaultJobCosmetic(character)) return null;
  return saved;
}

export function setJobCosmetic(character, job) {
  if (!character || typeof character !== "object") return false;
  if (job == null || job === defaultJobCosmetic(character)) {
    delete character[JOB_COSMETIC_FIELD];
    return true;
  }
  if (!jobCosmeticOptions(character).includes(job)) return false;
  character[JOB_COSMETIC_FIELD] = job;
  return true;
}

// Live try-on in the cosmetics tab (not saved until 「套用」).
let preview = null; // { id, job }

export function setJobCosmeticPreview(character, job) {
  if (!character || job == null) { preview = null; return; }
  preview = { id: character.id, job };
}

export function clearJobCosmeticPreview() { preview = null; }

export function jobCosmeticPreview(character) {
  return preview && character && preview.id === character.id ? preview.job : undefined;
}

// Body job to draw instead of the default one, or null for the default appearance.
export function resolveJobCosmetic(character) {
  if (!character) return null;
  const shown = jobCosmeticPreview(character);
  const choice = shown !== undefined ? shown : character[JOB_COSMETIC_FIELD];
  if (typeof choice !== "string") return null;
  const options = jobCosmeticOptions(character);
  if (!options.includes(choice) || choice === defaultJobCosmetic(character)) return null;
  return choice;
}

// Adds look.jobCosmetic for rendering. Returns the same object when nothing changes.
export function withJobCosmeticLook(character, look) {
  if (!look || typeof look !== "object") return look;
  const choice = resolveJobCosmetic(character);
  if (!choice) {
    if (look.jobCosmetic === undefined) return look;
    const { jobCosmetic, ...rest } = look;
    return rest;
  }
  return look.jobCosmetic === choice ? look : { ...look, jobCosmetic: choice };
}

// Network appearance: carry the visual choice without touching job / promotion.
export function withJobCosmeticAppearance(character, appearance) {
  if (!appearance || typeof appearance !== "object") return appearance;
  const choice = savedJobCosmetic(character);
  return choice ? { ...appearance, jobCosmetic: choice } : appearance;
}

// Sprite loader hook: returns the body job to draw for a cosmetic choice, or null.
export function jobCosmeticBody(job, look, gender, bodies) {
  const wanted = look?.jobCosmetic;
  if (typeof wanted !== "string" || !bodies) return null;
  const base = String(job ?? "").replace(/_peco$/, "");
  // The 2nd job of an advanced character: its sprite job is the 2nd job, but the
  // default body is the advanced outfit, so still switch to the 2nd-job body.
  if (wanted === base && look?.advancedOutfit !== true) return null;
  if (NOAH_LINE.has(base) !== NOAH_LINE.has(wanted)) return null;
  const peco = String(job ?? "").endsWith("_peco") && PECO_JOBS.has(wanted);
  const candidates = peco ? [wanted + "_peco", wanted] : [wanted];
  for (const candidate of candidates) if (bodies[candidate]?.[gender]?.json) return candidate;
  return null;
}

export function isNoahLineJob(job) {
  return NOAH_LINE.has(String(job ?? "").replace(/_peco$/, ""));
}

// ---------------------------------------------------------------------------
// Cosmetics tab UI
// ---------------------------------------------------------------------------
const SLOT_LABEL = () => ["Job", "職業", "Classe", "職業"][langIndex()];
const TEXT = {
  apply: ["Apply", "套用", "Aplicar", "適用"],
  applied: ["Worn", "已套用", "Em uso", "装備中"],
  current: ["Current job", "目前職業", "Classe atual", "現在の職業"],
  note: [
    "Job appearances only change how your character looks. Your job, skills, talents and equipment stay the same.",
    "職業外觀只改變角色的外觀，職業、技能、天賦與裝備都維持不變。",
    "A aparência de classe só muda o visual: classe, habilidades, talentos e equipamentos continuam iguais.",
    "職業の見た目だけが変わります。職業・スキル・才能・装備はそのままです。",
  ],
  tier: [
    ["Current", "Advanced", "2nd job", "1st job"],
    ["目前", "進階二轉", "二轉", "一轉"],
    ["Atual", "Avançada", "2ª classe", "1ª classe"],
    ["現在", "上位", "二次職", "一次職"],
  ],
};
const t5 = key => TEXT[key][langIndex()];

function esc(text) {
  return String(text).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
}

function tierLabel(character, id, index) {
  const tiers = TEXT.tier[langIndex()];
  if (index === 0) return tiers[0];
  if (advancedId(character) === id) return tiers[1];
  if (SECOND_JOB_BASE[id]) return tiers[2];
  return tiers[3];
}

// state per panel: selected option in the job slot
const uiState = new WeakMap();

export function renderJobCosmeticSlot(ctx) {
  const character = ctx.read?.() ?? ctx.character;
  const { slot, filters, slots, selectSlot, grid, detail, preview: refreshPreview, save, refreshTown } = ctx;
  if (!filters || !grid || !detail || !character) return false;
  const options = jobCosmeticOptions(character);
  const doc = filters.ownerDocument;
  // The 「職業」 chip sits after the existing slot chips.
  filters.querySelector("[data-s=job]")?.remove();
  if (options.length > 1) {
    const chip = doc.createElement("button");
    chip.className = "inv-chip" + (slot === JOB_COSMETIC_SLOT ? " active" : "");
    chip.dataset.s = JOB_COSMETIC_SLOT;
    chip.innerHTML = esc(SLOT_LABEL()) + " <small>" + options.length + "</small>";
    chip.onclick = () => selectSlot(JOB_COSMETIC_SLOT);
    filters.append(chip);
  }
  if (slot !== JOB_COSMETIC_SLOT) {
    if (preview && preview.id === character.id) { preview = null; refreshPreview?.(); }
    return false;
  }
  if (options.length <= 1) { selectSlot(slots?.[0] ?? "head_top"); return true; }

  const fallback = defaultJobCosmetic(character);
  const worn = savedJobCosmetic(character) ?? fallback;
  const state = uiState.get(grid) ?? {};
  if (state.characterId !== character.id || !options.includes(state.selected)) state.selected = worn;
  state.characterId = character.id;
  uiState.set(grid, state);
  const selected = state.selected;
  setJobCosmeticPreview(character, selected);

  const gender = character.look?.gender;
  grid.innerHTML = options.map((id, index) => {
    const classes = "item-cell cos-cell cos-job-cell" + (selected === id ? " sel" : "") + (worn === id ? " equipped" : "");
    const label = jobCosmeticName(id, gender);
    return '<div class="' + classes + '" data-cos="job:' + esc(id) + '" data-job-cosmetic="' + esc(id) + '" title="' + esc(label) + '">'
      + '<canvas class="cos-job-thumb" width="48" height="56"></canvas>'
      + '<small class="cos-job-label" style="display:block;font-size:10px;line-height:1.1;text-align:center;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(label) + "</small></div>";
  }).join("");
  grid.querySelectorAll("[data-job-cosmetic]").forEach(cell => {
    cell.onclick = () => { state.selected = cell.dataset.jobCosmetic; renderJobCosmeticSlot(ctx); };
  });
  paintThumbnails(ctx, options, gender);

  const index = options.indexOf(selected);
  const applied = selected === worn;
  const name = jobCosmeticName(selected, gender);
  const tier = tierLabel(character, selected, index);
  detail.closest(".cos-detail")?.querySelector("#cp-cos-shield-eye")?.remove();
  detail.innerHTML = '<div class="eq-name"><b>' + esc(name) + '</b> <small class="muted">' + esc(tier) + "</small></div>"
    + (selected === fallback ? '<div class="muted">' + esc(t5("current")) + "</div>" : "")
    + '<div class="btn-row"><button class="ro-btn small' + (applied ? "" : " primary") + '" data-cos-use' + (applied ? " disabled" : "") + ">"
    + esc(applied ? t5("applied") : t5("apply")) + "</button></div>"
    + '<div class="muted">' + esc(t5("note")) + "</div>";
  detail.querySelector("[data-cos-use]")?.addEventListener("click", () => {
    if (!setJobCosmetic(character, selected)) return;
    save?.();
    refreshTown?.();
    renderJobCosmeticSlot(ctx);
  });
  refreshPreview?.();
  return true;
}

async function paintThumbnails(ctx, options, gender) {
  const { character, grid, compose, draw, gearOf, lookOf, spriteJobOf } = ctx;
  if (typeof compose !== "function" || typeof draw !== "function") return;
  const look = { ...(lookOf?.(character) ?? character.look) };
  delete look.jobCosmetic;
  const gear = gearOf?.(character) ?? {};
  const spriteJob = spriteJobOf?.(character) ?? currentSpriteJob(character);
  for (const id of options) {
    const canvas = grid.querySelector('[data-job-cosmetic="' + id + '"] canvas');
    if (!canvas) continue;
    try {
      const bodyLook = id === defaultJobCosmetic(character) ? look : { ...look, jobCosmetic: id };
      const parts = await compose(spriteJob, bodyLook, gear);
      if (!canvas.isConnected) continue;
      const c = canvas.getContext("2d");
      c.imageSmoothingEnabled = false;
      c.clearRect(0, 0, canvas.width, canvas.height);
      draw(c, parts, "idle", 0, 0, canvas.width / 2, canvas.height - 4, 1);
    } catch { /* thumbnail is decorative */ }
  }
}

