import { createMooncakeDialogs, mooncakeMenuLabels } from "./standalone-mooncake-stage.js";
// 力力: a husky on the fountain plaza who plays 猜拳 (rock-paper-scissors)
// and hosts the 神秘挑戰 (Mystery Challenge) single-player minigame.
// He stands where players arrive, just north of the arrival point between the
// two southern flower beds. Winning 猜拳 adds +10 to one random base stat.
//
// The bonus is kept apart from the allocated stats in character.liliBonus.
// The save loader resets stats that cost more than the level's stat points,
// so the bonus must never be written into character.stats. It is added where
// the game turns a character into combat stats, so it shows as a green "+N"
// bonus in the character panel, applies in battle, and survives a stat reset,
// presets, save codes and JSON export/import. PvP builds keep their own fair
// stats and do not use it.
//
// Each character can win at most LILI_WEEKLY_WINS times per calendar week
// (Monday 00:00 local time). Wins are counted in character.liliWins
// { week: "YYYY-MM-DD" of that Monday, count }; losses and draws are free.

export const LILI_NPC = Object.freeze({ id: "lili", sheet: "npc_lili", x: 0, y: 275, dir: 0 });
export const LILI_STATS = Object.freeze(["str", "agi", "vit", "int", "dex", "luk"]);
export const LILI_REWARD = 10;
export const LILI_WEEKLY_WINS = 10;
export const LILI_HANDS = Object.freeze(["scissors", "rock", "paper"]);
const BEATS = Object.freeze({ scissors: "paper", rock: "scissors", paper: "rock" });
const MAX_BONUS = 1e6;

export function rpsResult(player, npc) {
  if (!BEATS[player] || !BEATS[npc]) throw new Error("Unknown hand");
  if (player === npc) return "draw";
  return BEATS[player] === npc ? "win" : "lose";
}

export function liliStatBonus(character, stat) {
  const value = Math.floor(Number(character?.liliBonus?.[stat]));
  return Number.isFinite(value) && value > 0 ? Math.min(value, MAX_BONUS) : 0;
}

// The local Monday that starts the week of date, as "YYYY-MM-DD".
export function liliWeek(date = new Date()) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getDay() + 6) % 7);
  const pad = value => String(value).padStart(2, "0");
  return monday.getFullYear() + "-" + pad(monday.getMonth() + 1) + "-" + pad(monday.getDate());
}

export function liliWinsThisWeek(character, now = new Date()) {
  const wins = character?.liliWins;
  if (!wins || wins.week !== liliWeek(now)) return 0;
  const count = Math.floor(Number(wins.count));
  return Number.isFinite(count) && count > 0 ? count : 0;
}

export function liliCapped(character, now = new Date()) {
  return liliWinsThisWeek(character, now) >= LILI_WEEKLY_WINS;
}

const pick = (list, random) => list[Math.min(list.length - 1, Math.max(0, Math.floor(random() * list.length)))];

// Adds the reward to a random stat of character (mutated) and returns its id.
export function grantLiliBonus(character, random = Math.random) {
  const stat = pick(LILI_STATS, random);
  const bonus = {};
  for (const id of LILI_STATS) {
    const value = liliStatBonus(character, id);
    if (value) bonus[id] = value;
  }
  bonus[stat] = Math.min(MAX_BONUS, (bonus[stat] ?? 0) + LILI_REWARD);
  character.liliBonus = bonus;
  return stat;
}

// One round. The character is re-read first: a character that already won
// LILI_WEEKLY_WINS times this week gets "capped" and plays nothing, even if the
// dialog was opened before the last win. A win is rewarded, counted and saved.
export function playLili({ hand, getCharacter, saveCharacter, random = Math.random, now = () => new Date() }) {
  const date = now();
  const character = getCharacter();
  if (liliCapped(character, date)) return { hand, npc: null, result: "capped", stat: null, total: 0, wins: liliWinsThisWeek(character, date) };
  const npc = pick(LILI_HANDS, random);
  const result = rpsResult(hand, npc);
  let stat = null, total = 0, wins = liliWinsThisWeek(character, date);
  if (result === "win" && character) {
    stat = grantLiliBonus(character, random);
    total = liliStatBonus(character, stat);
    wins += 1;
    character.liliWins = { week: liliWeek(date), count: wins };
    saveCharacter(character);
  }
  return { hand, npc, result, stat, total, wins };
}

// translate(es, en, zh-TW, pt-BR, ja) is the game's S() helper.
export function mountLili({ lobby, showDialog, getCharacter, saveCharacter, translate = (es, en, zh) => zh,
  audio = null, openMysteryChallenge = null,
  random = () => Math.random(), now = () => new Date(), position = LILI_NPC, mooncake = globalThis.__liliMooncakeBridge ?? null }) {
  const t = translate;
  const name = t("Lili", "Lili", "力力", "Lili", "リリ");
  const hands = {
    scissors: { icon: "✌️", label: t("Tijera", "Scissors", "剪刀", "Tesoura", "チョキ") },
    rock: { icon: "✊", label: t("Piedra", "Rock", "石頭", "Pedra", "グー") },
    paper: { icon: "✋", label: t("Papel", "Paper", "布", "Papel", "パー") },
  };
  const handText = id => hands[id].icon + " " + hands[id].label;
  const leave = () => ({ label: t("Salir", "Leave", "離開", "Sair", "やめる") });
  const rpsLabel = () => t("Piedra, papel o tijera", "Rock-Paper-Scissors", "猜拳", "Pedra, Papel e Tesoura", "じゃんけん");
  const mysteryLabel = () => t("Desafío misterioso", "Mystery Challenge", "神秘挑戰", "Desafio Misterioso", "ミステリーチャレンジ");
  let destroyed = false;
  const mooncakeDialogs = mooncake ? createMooncakeDialogs({ ...mooncake, showDialog, getCharacter, saveCharacter,
    stop: () => stop(), back: () => open() }) : null;
  const stop = () => {
    lobby.keys?.clear?.();
    lobby.movePath = null;
    lobby.talkTo = null;
    lobby.closeMenu?.();
  };
  const capText = () => t("Vuelve la semana que viene. Me voy a debatir con mi hermano segundo. ¡Chu~!",
    "Come back next week. I'm off to debate with my second brother. Smooch~",
    "下禮拜再回來吧 我要準備去找二弟論道了 啾咪~", "Volte semana que vem. Vou debater com meu segundo irmão. Chu~",
    "また来週おいで。次兄と論道しに行くんだ。チュッ～");
  function showCapped() {
    showDialog(name, '<div class="lili-rps lili-rps-capped" data-lili-result="capped"><p>' + capText() + "</p></div>", [
      { label: mysteryLabel(), run: launchMystery },
      leave(),
    ]);
  }
  function launchMystery() {
    if (destroyed) return;
    stop();
    const character = getCharacter?.();
    const opts = {
      lobby,
      audio,
      translate: t,
      characterName: character?.name ?? "",
      // 力力的祝福 rewards are saved on the playing character.
      getCharacter,
      saveCharacter,
    };
    if (typeof openMysteryChallenge === "function") return openMysteryChallenge(opts);
    return import("./standalone-mystery-challenge.js").then(mod => mod.openMysteryChallenge(opts));
  }
  function openRps() {
    if (destroyed) return;
    stop();
    if (liliCapped(getCharacter(), now())) return showCapped();
    const left = LILI_WEEKLY_WINS - liliWinsThisWeek(getCharacter(), now());
    showDialog(name, '<div class="lili-rps lili-rps-duel">' +
      '<p class="lili-duel"><b>' + t("¡¡Duelo!!", "Duel!!", "決鬥!!", "Duelo!!", "決闘!!") + "</b></p>" +
      "<p>" + t("Si me ganas, sumo +10 a uno de tus atributos al azar.", "Beat me and one random stat of yours gets +10.",
        "猜贏的話，隨機一項素質 +10！", "Se me vencer, um atributo aleatório ganha +10.", "勝ったら、ランダムなステータスが +10！") + "</p>" +
      "<p>" + t("Victorias que quedan esta semana: {n}", "Wins left this week: {n}", "本週還能贏 {n} 次",
        "Vitórias restantes nesta semana: {n}", "今週あと {n} 回勝てる").replace("{n}", String(left)) + "</p>" +
      "<p>" + t("Elige tu mano:", "Pick your hand:", "請出拳：", "Escolha sua mão:", "手を選んでね：") + "</p></div>",
      [...LILI_HANDS.map(id => ({ label: handText(id), primary: id === "rock", run: () => play(id) })), leave()]);
  }
  function open() {
    if (destroyed) return;
    stop();
    showDialog(name, '<div class="lili-rps lili-menu">' +
      "<p><b>" + t("¡Hola! ¿A qué jugamos hoy?", "Hey! What should we play today?", "嗨！今天想跟我玩什麼？",
        "Oi! O que vamos jogar hoje?", "やあ！今日は何して遊ぶ？") + "</b></p>" +
      "<p>" + t("Podemos jugar piedra, papel o tijera, o probar el desafío misterioso.",
        "We can play rock-paper-scissors, or try out the Mystery Challenge.",
        "可以跟我猜拳贏素質加成，也可以試試看「神秘挑戰」喔！",
        "Podemos jogar pedra, papel e tesoura ou tentar o Desafio Misterioso.",
        "じゃんけんでステータス強化もできるし、「ミステリーチャレンジ」にも挑戦できるよ！") + "</p></div>",
      [
        { label: "✊ " + rpsLabel(), primary: true, run: openRps },
        { label: mysteryLabel(), run: launchMystery },
        ...(mooncakeDialogs ? [
          { label: mooncakeMenuLabels(getCharacter?.()).stage, run: mooncakeDialogs.openStage },
          { label: mooncakeMenuLabels(getCharacter?.()).gifts, run: () => mooncakeDialogs.openGifts() },
        ] : []),
        leave(),
      ]);
  }
  function play(hand) {
    if (destroyed) return;
    const round = playLili({ hand, getCharacter, saveCharacter, random, now });
    if (round.result === "capped") return showCapped();
    const line = "<p>" + t("Tú", "You", "你", "Você", "あなた") + "：<b>" + handText(round.hand) + "</b>　" +
      name + "：<b>" + handText(round.npc) + "</b></p>";
    let text;
    if (round.result === "win" && round.stat) {
      const stat = round.stat.toUpperCase();
      text = "<p><b>" + t("¡Ganaste! ¡Y yo! ¡¡¡Perdí!!!", "You won! And I! Lost!!!", "你贏了!而我!輸了!!!",
        "Você venceu! E eu! Perdi!!!", "君の勝ち！そして僕は！負けた！！！") + "</b></p><p>" + stat + " +" + LILI_REWARD +
        "</p><p>" + t("Bonus de Lili en {stat}: +{total}", "Lili's {stat} bonus: +{total}", "力力給的 {stat} 加成累計：+{total}",
          "Bônus de Lili em {stat}: +{total}", "リリの{stat}ボーナス合計：+{total}").replace("{stat}", stat).replace("{total}", String(round.total)) + "</p>" +
        "<p>" + t("Victorias esta semana: {n} / {max}", "Wins this week: {n} / {max}", "本週已贏 {n} / {max} 次",
          "Vitórias nesta semana: {n} / {max}", "今週の勝利：{n} / {max}").replace("{n}", String(round.wins)).replace("{max}", String(LILI_WEEKLY_WINS)) + "</p>";
    } else if (round.result === "win") {
      text = "<p>" + t("¡Ganaste! Pero no encontré tu personaje.", "You win! But your character could not be found.",
        "你贏了！但找不到角色存檔，這次沒有加成。", "Você venceu! Mas o personagem não foi encontrado.", "勝ったけど、キャラクターが見つかりませんでした。") + "</p>";
    } else if (round.result === "draw") {
      text = "<p><b>" + t("¡Empate!", "It's a draw!", "平手！", "Empate!", "あいこ！") + "</b> " +
        t("Otra vez.", "Again!", "再來一次吧。", "De novo!", "もう一回！") + "</p>";
    } else {
      text = "<p><b>" + t("¡Qué malo eres, eh!", "You're so lame, huh!", "你很遜A", "Você é muito ruim, hein!", "弱っちいなぁ") + "</b></p>";
    }
    showDialog(name, '<div class="lili-rps lili-rps-' + round.result + '" data-lili-result="' + round.result + '">' + line + text + "</div>", [
      { label: t("Otra vez", "Play again", "再猜一次", "De novo", "もう一回"), primary: true, run: openRps },
      leave(),
    ]);
  }
  lobby.addNpc(position.id, position.sheet, name, t("Jugar con Lili", "Play with Lili", "跟力力玩", "Jogar com Lili", "リリと遊ぶ"),
    position.x, position.y, position.dir, open);
  const npc = lobby.npcs?.find(value => value.id === position.id) ?? null;
  return { npc, open, openRps, launchMystery, play, destroy() { destroyed = true; } };
}
