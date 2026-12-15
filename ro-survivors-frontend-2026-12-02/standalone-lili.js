// 力力: a husky on the fountain plaza who plays 猜拳 (rock-paper-scissors).
// He stands where players arrive, just north of the arrival point between the
// two southern flower beds. Winning adds +10 to one random base stat.
//
// The bonus is kept apart from the allocated stats in character.liliBonus.
// The save loader resets stats that cost more than the level's stat points,
// so the bonus must never be written into character.stats. It is added where
// the game turns a character into combat stats, so it shows as a green "+N"
// bonus in the character panel, applies in battle, and survives a stat reset,
// presets, save codes and JSON export/import. PvP builds keep their own fair
// stats and do not use it.

export const LILI_NPC = Object.freeze({ id: "lili", sheet: "npc_lili", x: 0, y: 275, dir: 0 });
export const LILI_STATS = Object.freeze(["str", "agi", "vit", "int", "dex", "luk"]);
export const LILI_REWARD = 10;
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

// One round. On a win the character is re-read, rewarded and saved.
export function playLili({ hand, getCharacter, saveCharacter, random = Math.random }) {
  const npc = pick(LILI_HANDS, random);
  const result = rpsResult(hand, npc);
  let stat = null, total = 0;
  if (result === "win") {
    const character = getCharacter();
    if (character) {
      stat = grantLiliBonus(character, random);
      total = liliStatBonus(character, stat);
      saveCharacter(character);
    }
  }
  return { hand, npc, result, stat, total };
}

// translate(es, en, zh-TW, pt-BR, ja) is the game's S() helper.
export function mountLili({ lobby, showDialog, getCharacter, saveCharacter, translate = (es, en, zh) => zh,
  random = () => Math.random(), position = LILI_NPC }) {
  const t = translate;
  const name = t("Lili", "Lili", "力力", "Lili", "リリ");
  const hands = {
    scissors: { icon: "✌️", label: t("Tijera", "Scissors", "剪刀", "Tesoura", "チョキ") },
    rock: { icon: "✊", label: t("Piedra", "Rock", "石頭", "Pedra", "グー") },
    paper: { icon: "✋", label: t("Papel", "Paper", "布", "Papel", "パー") },
  };
  const handText = id => hands[id].icon + " " + hands[id].label;
  const leave = () => ({ label: t("Salir", "Leave", "離開", "Sair", "やめる") });
  let destroyed = false;
  const stop = () => {
    lobby.keys?.clear?.();
    lobby.movePath = null;
    lobby.talkTo = null;
    lobby.closeMenu?.();
  };
  function open() {
    if (destroyed) return;
    stop();
    showDialog(name, '<div class="lili-rps">' +
      "<p>" + t("¡Guau! ¿Jugamos a piedra, papel o tijera?", "Woof! Want to play rock, paper, scissors?",
        "汪！要不要跟力力猜拳？", "Au! Vamos jogar pedra, papel e tesoura?", "ワン！じゃんけんしよう？") + "</p>" +
      "<p>" + t("Si me ganas, sumo +10 a uno de tus atributos al azar.", "Beat me and one random stat of yours gets +10.",
        "猜贏的話，隨機一項素質 +10！", "Se me vencer, um atributo aleatório ganha +10.", "勝ったら、ランダムなステータスが +10！") + "</p>" +
      "<p>" + t("Elige tu mano:", "Pick your hand:", "請出拳：", "Escolha sua mão:", "手を選んでね：") + "</p></div>",
      [...LILI_HANDS.map(id => ({ label: handText(id), primary: id === "rock", run: () => play(id) })), leave()]);
  }
  function play(hand) {
    if (destroyed) return;
    const round = playLili({ hand, getCharacter, saveCharacter, random });
    const line = "<p>" + t("Tú", "You", "你", "Você", "あなた") + "：<b>" + handText(round.hand) + "</b>　" +
      name + "：<b>" + handText(round.npc) + "</b></p>";
    let text;
    if (round.result === "win" && round.stat) {
      const stat = round.stat.toUpperCase();
      text = "<p><b>" + t("¡Ganaste!", "You win!", "你贏了！", "Você venceu!", "あなたの勝ち！") + "</b> " + stat + " +" + LILI_REWARD +
        "</p><p>" + t("Bonus de Lili en {stat}: +{total}", "Lili's {stat} bonus: +{total}", "力力給的 {stat} 加成累計：+{total}",
          "Bônus de Lili em {stat}: +{total}", "リリの{stat}ボーナス合計：+{total}").replace("{stat}", stat).replace("{total}", String(round.total)) + "</p>";
    } else if (round.result === "win") {
      text = "<p>" + t("¡Ganaste! Pero no encontré tu personaje.", "You win! But your character could not be found.",
        "你贏了！但找不到角色存檔，這次沒有加成。", "Você venceu! Mas o personagem não foi encontrado.", "勝ったけど、キャラクターが見つかりませんでした。") + "</p>";
    } else if (round.result === "draw") {
      text = "<p><b>" + t("¡Empate!", "It's a draw!", "平手！", "Empate!", "あいこ！") + "</b> " +
        t("Otra vez.", "Again!", "再來一次吧。", "De novo!", "もう一回！") + "</p>";
    } else {
      text = "<p><b>" + t("¡Gané yo!", "I win!", "力力贏了！", "Eu ganhei!", "リリの勝ち！") + "</b> " +
        t("¿La revancha?", "Rematch?", "要再挑戰嗎？", "Revanche?", "もう一回やる？") + "</p>";
    }
    showDialog(name, '<div class="lili-rps lili-rps-' + round.result + '" data-lili-result="' + round.result + '">' + line + text + "</div>", [
      { label: t("Otra vez", "Play again", "再猜一次", "De novo", "もう一回"), primary: true, run: open },
      leave(),
    ]);
  }
  lobby.addNpc(position.id, position.sheet, name, t("Jugar con Lili", "Play with Lili", "跟力力猜拳", "Jogar com Lili", "リリとじゃんけん"),
    position.x, position.y, position.dir, open);
  const npc = lobby.npcs?.find(value => value.id === position.id) ?? null;
  return { npc, open, play, destroy() { destroyed = true; } };
}
