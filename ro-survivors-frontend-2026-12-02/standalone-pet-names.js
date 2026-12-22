// Pet names in Traditional Chinese, as the Taiwan RO (仙境傳說 TW) client names
// them. The pet panel used the monsters' English names; the game's general
// translator covers most of them but a few differ from Taiwan's pet names
// (Petite, Evil Snake Lord), so the pets get their own table.
//
// Sources: GNJOY TW pet lists (ro.gnjoy.com.tw Notice 216625 / 216627) first,
// then the TWRO database (rodb.poplab.tw) for the ones the lists do not carry
// (小野豬, 妖君, 吸血蝙蝠, 樹精 ...).
export const PET_NAMES_ZH = Object.freeze({
  poring: "波利",
  lunatic: "瘋兔",
  drops: "土波利",
  picky: "小雞",
  savage_babe: "小野豬",
  baby_desert_wolf: "沙漠幼狼",
  rocker: "搖滾蝗蟲",
  familiar: "吸血蝙蝠",
  mastering: "波利之王",
  whisper: "白幽靈",
  spore: "魔菇",
  poison_spore: "毒魔菇",
  poporing: "波波利",
  smokie: "狸貓",
  dokebi: "土人",
  nine_tail: "九尾狐",
  willow: "樹精",
  angeling: "天使波利",
  munak: "殭屍",
  bon_gun: "妖道",
  sohee: "鬼女",
  hyegun: "妖君",
  cat_o_nine_tail: "狂暴月夜貓",
  moonlight: "月夜貓",
  petite: "綠色畢帝特地龍",
  goblin_leader: "哥布靈首領",
  dark_snake_lord: "墨蛇君",
  chung_e: "小青",
  maya: "蟻后",
  erdi: "兔二弟",
  alice: "愛麗絲女僕",
  aliza: "阿麗莎",
  garm: "卡崙寶寶",
  zealotus: "艾斯恩魔女",
});

// raw: the name the game stores (English for monsters); translate: the game's
// translator. Other languages keep going through the translator.
export function petDisplayName(id, raw, translate, lang) {
  if (lang === "zh-TW" && PET_NAMES_ZH[id]) return PET_NAMES_ZH[id];
  return translate(raw ?? id);
}
