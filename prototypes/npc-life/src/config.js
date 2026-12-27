(function (root) {
  'use strict';

  var CONFIG = {
    seedDefault: 20261227,
    dayMs: 240000,
    periodMs: 60000,
    periods: ['早晨', '下午', '晚上', '深夜'],
    mapScale: 5,
    mapSize: 512,
    worldSize: 2560,
    playerSpeed: 78,
    npcSpeed: 52,
    interactRadius: 28,
    memoryMax: 8,
    affinityMin: -100,
    affinityMax: 100,
    rumorMaxDistortion: 3,
    keeperRumorBonus: 0.38,
    baseRumorChance: 0.42,
    distortChance: 0.72,
    explainBase: 0.28,
    stealWitnessRadius: 46,
    expeditionInviteMin: -10,
    expeditionSeconds: 90,
    expeditionKillQuota: 10,
    downedSeconds: 20,
    reviveStandSeconds: 2,
    seanceSeconds: 25,
    seanceNodes: 8,
    maxCracks: 3,
    churchCrystals: 18,
    churchWaitDays: 1,
    seanceMaterials: 4,
    donationCrystals: 28,
    breadPrice: 6,
    breadPriceClosed: 11,
    giftCost: 8,
    startGold: 40,
    startCrystals: 24,
    startMaterials: 6,
    chaosChance: 0.72,
    savePrefix: 'candy-npc-proto.',
    tints: {
      morning: { color: 'rgba(245, 180, 200, 0.18)', lights: 8 },
      afternoon: { color: 'rgba(180, 160, 230, 0.10)', lights: 4 },
      evening: { color: 'rgba(70, 80, 170, 0.28)', lights: 6 },
      night: { color: 'rgba(30, 40, 110, 0.46)', lights: 3 }
    },
    ui: {
      ink: '#5b3a63',
      muted: '#755a80',
      cream: '#fffbf8',
      blush: '#fdf1f4',
      edge: '#a77bbd',
      violet: '#8259bd',
      rose: '#a54d68',
      gold: '#f2c879'
    }
  };

  var LOCATIONS = {
    h1: { id: 'h1', name: 'H1 麵包店', x: 198, y: 174, house: 'H1' },
    h2: { id: 'h2', name: 'H2 兔二弟家', x: 318, y: 176, house: 'H2' },
    h3: { id: 'h3', name: 'H3 教堂', x: 346, y: 214, house: 'H3' },
    h4: { id: 'h4', name: 'H4 玩家的家', x: 348, y: 338, house: 'H4' },
    h5: { id: 'h5', name: 'H5 酒館', x: 318, y: 356, house: 'H5' },
    h6: { id: 'h6', name: 'H6 苦可家', x: 200, y: 356, house: 'H6' },
    h7: { id: 'h7', name: 'H7 招魂小屋', x: 108, y: 228, house: 'H7' },
    h8: { id: 'h8', name: 'H8 力力家', x: 108, y: 300, house: 'H8' },
    fountain: { id: 'fountain', name: '噴泉旁', x: 256, y: 292 },
    plaza: { id: 'plaza', name: '廣場', x: 256, y: 318 },
    plaza_s: { id: 'plaza_s', name: '廣場南側', x: 278, y: 348 },
    north_gate: { id: 'north_gate', name: '北門', x: 256, y: 128 },
    south_gate: { id: 'south_gate', name: '南門', x: 256, y: 418 },
    bakery: { id: 'bakery', name: '麵包店', x: 198, y: 174 },
    church: { id: 'church', name: '教堂', x: 346, y: 214 },
    tavern: { id: 'tavern', name: '酒館', x: 318, y: 356 },
    seance: { id: 'seance', name: '招魂小屋', x: 108, y: 228 },
    stall: { id: 'stall', name: '廣場攤位', x: 278, y: 348 },
    bridge: { id: 'bridge', name: '西橋', x: 150, y: 256 }
  };

  var NPCS = [
    {
      id: 'lili', name: '力力', role: '決鬥居民', personality: 'hotblood',
      sprite: 'lili', home: 'h8', work: 'plaza',
      palette: null, shop: null
    },
    {
      id: 'erdi', name: '兔二弟', role: '自稱朕的兔子', personality: 'proud',
      sprite: 'erdi', home: 'h2', work: 'fountain',
      palette: null, shop: null
    },
    {
      id: 'baker', name: '小麥', role: '麵包師', personality: 'gentle',
      sprite: 'villager', home: 'h1', work: 'bakery',
      palette: 'wheat', shop: 'bakery'
    },
    {
      id: 'sister', name: '糖霜', role: '麵包店幫手', personality: 'sensitive',
      sprite: 'villager', home: 'h1', work: 'bakery',
      palette: 'frost', shop: null
    },
    {
      id: 'rival', name: '苦可', role: '甜點師', personality: 'proudRival',
      sprite: 'villager', home: 'h6', work: 'stall',
      palette: 'cocoa', shop: 'stall'
    },
    {
      id: 'priest', name: '白瓷', role: '教堂神父', personality: 'calm',
      sprite: 'villager', home: 'h3', work: 'church',
      palette: 'porcelain', shop: 'church'
    },
    {
      id: 'medium', name: '紫苑', role: '招魂師', personality: 'quirky',
      sprite: 'villager', home: 'h7', work: 'seance',
      palette: 'violet', shop: 'seance'
    },
    {
      id: 'keeper', name: '蜂蜜', role: '酒館老闆', personality: 'gossip',
      sprite: 'villager', home: 'h5', work: 'tavern',
      palette: 'honey', shop: 'tavern'
    }
  ];

  var PALETTES = {
    wheat: { h: 32, s: 0.42, name: '麥金' },
    frost: { h: 168, s: 0.28, name: '糖霜青' },
    cocoa: { h: 18, s: 0.38, name: '可可棕' },
    porcelain: { h: 210, s: 0.12, name: '白瓷' },
    violet: { h: 278, s: 0.40, name: '紫苑' },
    honey: { h: 42, s: 0.55, name: '蜂蜜金' }
  };

  var SCHEDULES = {
    lili: [
      { loc: 'plaza', act: '找人決鬥' },
      { loc: 'fountain', act: '找兔二弟論道' },
      { loc: 'tavern', act: '去酒館' },
      { loc: 'h8', act: '回家睡覺' }
    ],
    erdi: [
      { loc: 'fountain', act: '躺在噴泉旁' },
      { loc: 'fountain', act: '巡視廣場' },
      { loc: 'plaza', act: '接受朝拜' },
      { loc: 'h2', act: '回宮睡覺' }
    ],
    baker: [
      { loc: 'bakery', act: '烤麵包' },
      { loc: 'bakery', act: '顧店' },
      { loc: 'tavern', act: '收工喝酒' },
      { loc: 'h1', act: '回家睡覺' }
    ],
    sister: [
      { loc: 'bakery', act: '幫忙顧店' },
      { loc: 'plaza', act: '出門散步' },
      { loc: 'bakery', act: '收拾店面' },
      { loc: 'h1', act: '回家睡覺' }
    ],
    rival: [
      { loc: 'stall', act: '擺攤' },
      { loc: 'plaza_s', act: '盯著麵包店' },
      { loc: 'tavern', act: '去酒館抱怨' },
      { loc: 'h6', act: '回家睡覺' }
    ],
    priest: [
      { loc: 'church', act: '主持晨禱' },
      { loc: 'church', act: '打掃教堂' },
      { loc: 'church', act: '晚禱' },
      { loc: 'h3', act: '休息' }
    ],
    medium: [
      { loc: 'seance', act: '整理水晶' },
      { loc: 'bridge', act: '河邊散步' },
      { loc: 'seance', act: '夜談亡魂' },
      { loc: 'h7', act: '休息' }
    ],
    keeper: [
      { loc: 'tavern', act: '準備開店' },
      { loc: 'tavern', act: '招呼客人' },
      { loc: 'tavern', act: '聽八卦' },
      { loc: 'h5', act: '打烊睡覺' }
    ]
  };

  var START_AFFINITY = {
    'lili>erdi': 62, 'erdi>lili': 48,
    'baker>sister': 88, 'sister>baker': 90,
    'baker>rival': -55, 'rival>baker': -70,
    'sister>lili': 74, 'lili>sister': 22,
    'rival>keeper': 58, 'keeper>rival': 46,
    'priest>medium': -40, 'medium>priest': -36,
    'keeper>lili': 30, 'keeper>erdi': 18, 'keeper>baker': 34,
    'keeper>sister': 28, 'keeper>priest': 20, 'keeper>medium': 16,
    'sister>rival': -20, 'rival>sister': -12,
    'baker>keeper': 26, 'priest>baker': 18, 'medium>keeper': 24
  };

  var TAGS = [
    { a: 'baker', b: 'sister', tag: '家人' },
    { a: 'sister', b: 'baker', tag: '家人' },
    { a: 'lili', b: 'erdi', tag: '朋友' },
    { a: 'erdi', b: 'lili', tag: '朋友' },
    { a: 'rival', b: 'keeper', tag: '朋友' },
    { a: 'keeper', b: 'rival', tag: '朋友' },
    { a: 'sister', b: 'lili', tag: '暗戀' },
    { a: 'baker', b: 'rival', tag: '死對頭' },
    { a: 'rival', b: 'baker', tag: '死對頭' },
    { a: 'priest', b: 'medium', tag: '死對頭' },
    { a: 'medium', b: 'priest', tag: '死對頭' }
  ];

  var START_PLAYER_AFFINITY = {
    lili: 12, erdi: 4, baker: 18, sister: 16,
    rival: 2, priest: 14, medium: 8, keeper: 20
  };

  var DIALOGUE = {
    hotblood: {
      chat: [
        '決鬥!! 啊不是，先聊天也行！今天廣場風很適合熱身！',
        '你來得正好！我正想找人比劃，先說說話也可以啦！',
        '啾咪~ 我等等要去找二弟論道，你要不要一起？',
        '晚上比較涼，適合再戰一輪！你看起來精神不錯！'
      ],
      gossip: [
        '八卦？我比較在意誰比較能打！不過蜂蜜那邊什麼都聽得到。',
        '我聽說廣場最近很熱鬧，細節你去問酒館啦！',
        '論道的時候二弟偶爾會漏嘴，但我比較想決鬥！'
      ],
      refuse: [
        '現在不想理你！先把事情說清楚再來決鬥！',
        '哼，我對你的印象還沒恢復，今天不聊！'
      ],
      gift: ['這是給我的？那我收下！下次決鬥讓你一招！', '禮物！熱血沸騰！謝啦！'],
      inviteYes: ['遠征？打月餅怪？我去！他們超派！！', '好！一起去森林活動筋骨！'],
      inviteNo: ['我現在不想跟你去。先把關係搞好再說！', '拒絕！你最近的風評讓我提不起勁。'],
      night: ['這麼晚還在晃？小心我把你當成來踢館的！', '深夜的廣場很安靜，適合偷偷練踢。']
    },
    proud: {
      chat: [
        '朕今日心情尚可。庶民，有何事要稟報？',
        '總有刁民想害朕。你看起來暫時還算安分。',
        '朕躺著就能治理廣場。你站那麼直，不累嗎？',
        '夜深了。朕准你在附近待一會兒，別吵。'
      ],
      gossip: [
        '朕什麼都知道，只是懶得說。你自己去酒館打聽。',
        '傳聞這種東西，朕只聽一半。另一半通常是加油添醋。',
        '力力若來論道，朕會順便聽聽她又輸給誰。'
      ],
      refuse: [
        '朕今日不想見你。退下。',
        '你身上的傳聞太吵。朕要清靜。'
      ],
      gift: ['嗯，還算識相。朕收下了。', '禮物還行。朕記住你的名字了，BRO。'],
      inviteYes: ['朕勉強同行。月餅怪也敢靠近朕的王國？', '可以。但戰利品要先呈給朕看。'],
      inviteNo: ['朕不出門。你自己去。', '朕不跟風評可疑的人走。'],
      night: ['深夜還來吵朕？膽子不小。', '朕正要回宮。有事明天再奏。']
    },
    gentle: {
      chat: [
        '歡迎。剛出爐的麵包還熱著，要不要聞聞看？',
        '今天麵團發得很好。你也慢慢來就好。',
        '妹妹在店裡幫忙，有什麼需要跟我們說。',
        '晚上收工後我會去酒館坐一下，白天還是以店為主。'
      ],
      gossip: [
        '我比較少聽閒話。客人們倒是常在門口聊天。',
        '若是跟店有關的事，我會放在心上。其他的……我不太確定。',
        '苦可又在對面看過來了。唉，希望大家都能好好做生意。'
      ],
      refuse: [
        '抱歉，我現在沒辦法好好招呼你。',
        '店裡的事讓我心裡不踏實。請先讓我靜一靜。'
      ],
      gift: ['謝謝你。這份心意我收下了。', '你真客氣。改天請你吃剛烤好的麵包。'],
      inviteYes: ['遠征嗎？我可以去。店就先拜託糖霜。', '好，我會小心，也會幫大家帶點材料回來。'],
      inviteNo: ['店不能沒人。而且我現在不太放心跟你走。', '抱歉，今天去不了。'],
      night: ['這麼晚了，明天再來買麵包吧。', '夜裡的烤箱已經熄了。早點休息。']
    },
    sensitive: {
      chat: [
        '啊，你、你好。今天要買麵包嗎？',
        '哥哥說慢慢來就好……可是我還是會緊張。',
        '廣場上好多人。我比較習慣待在店裡。',
        '晚上收拾的時候，我會想起白天大家說的話。'
      ],
      gossip: [
        '我、我不太會傳話。聽來的事情我會放在心裡很久。',
        '如果是不好的傳聞，我會睡不著……',
        '蜂蜜姊姊知道好多事。我只敢聽，不太敢問。'
      ],
      refuse: [
        '對不起……我現在不想說話。',
        '那些傳聞讓我好害怕。請讓我一個人待著。'
      ],
      gift: ['給、給我的嗎？謝謝……我會好好珍惜。', '好溫柔。我會記得的。'],
      inviteYes: ['我可以去……但請不要走太遠。', '如果哥哥也在，我會比較安心。'],
      inviteNo: ['我不敢去森林。而且我現在不想離開店。', '對不起，我沒辦法答應。'],
      night: ['這麼晚還在外面，我會擔心。', '夜裡好安靜。你也早點回家吧。']
    },
    proudRival: {
      chat: [
        '哼，又來了。我的點心可不比對面那家差。',
        '看什麼看。我只是剛好在這裡擺攤。',
        '總有一天大家會知道誰才是真正的甜點師。',
        '晚上比較適合想新配方。你別來攪局。'
      ],
      gossip: [
        '八卦？我只在乎誰搶了我的客人。',
        '蜂蜜知道的比我多。但我才不會承認自己愛聽。',
        '對面要是出了什麼事，我……我才沒有在等。'
      ],
      refuse: [
        '少來。我現在不想跟你說話。',
        '你的事我聽夠了。走開。'
      ],
      gift: ['……算你識相。我收下，但不代表我會誇你。', '禮物？哼，還行。'],
      inviteYes: ['遠征？可以。讓你看看我也能派上用場。', '去就去。別拖我後腿。'],
      inviteNo: ['我才不跟你去。省省吧。', '拒絕。我對你沒那麼多信任。'],
      night: ['這麼晚還來？攤子早收了。', '夜裡別在我門口晃。']
    },
    calm: {
      chat: [
        '願你今日平安。教堂的門一直開著。',
        '有心事可以進來坐坐。不必急著說完。',
        '復活是慎重的事。水晶與時間都不可少。',
        '夜禱之後，我會在這裡守到更晚。'
      ],
      gossip: [
        '傳聞容易傷人。若你聽見了，先分辨再轉述。',
        '我較少去酒館。但哀悼的人常來這裡，話也會傳進來。',
        '招魂的事，我仍不放心。生命不是可以隨便喊回來的。'
      ],
      refuse: [
        '此刻我不方便與你長談。',
        '你近來的作為，讓我必須保持距離。'
      ],
      gift: ['謝謝。這份心意我會放在祭壇旁。', '願這份善意也回到你身上。'],
      inviteYes: ['若有人需要守護，我可以同行。', '好。我會帶著祈禱出發。'],
      inviteNo: ['教堂不能空著。而且我還不能信任這趟同行。', '請另找同伴。'],
      night: ['夜深了。若要過夜禱，請輕聲。', '這麼晚還醒著，記得讓心也休息。']
    },
    quirky: {
      chat: [
        '噓。糖心會記得路。你今天的影子有點歪。',
        '水晶說你口袋裡有故事。要不要讓我聽聽？',
        '白瓷又不贊成我。可是裂開的心也會唱歌。',
        '夜裡比較容易聽見另一邊的回答。'
      ],
      gossip: [
        '傳聞像糖絲，越拉越長。我喜歡看它變成什麼形狀。',
        '有人把沒救到說成故意丟下。心會因此發燙。',
        '河邊的風也會傳話。只是比較小聲。'
      ],
      refuse: [
        '今天的水晶不讓我跟你說話。',
        '你身上的雜音太多。先回去。'
      ],
      gift: ['這顆糖……不對，這份禮物有溫度。收下。', '謝謝。我會把它放在陣眼旁邊。'],
      inviteYes: ['森林裡有掉落的心。我可以去。', '好。節奏對了，路就會開。'],
      inviteNo: ['陣還沒畫完。而且我不想跟你走。', '今天的卦象是拒絕。'],
      night: ['深夜最適合聽裂痕說話。', '你也睡不著嗎？那就小聲一點。']
    },
    gossip: {
      chat: [
        '來啦來啦！先坐，今天的蜂蜜茶剛好。',
        '酒館什麼人都有，什麼話也都會飄進來。',
        '你最近忙什麼？跟我說說，我保證……大概不會馬上講出去。',
        '晚上最熱鬧。杯子一碰，故事就出來了。'
      ],
      gossip: [
        '你問對人了。我耳朵可尖了。',
        '這件事啊……我跟你說，但你別說是我說的。',
        '廣場上誰跟誰走在一起，我大概都有印象。'
      ],
      refuse: [
        '今天不想跟你聊。杯子先收起來。',
        '你的傳聞我聽太多了。先讓我消化一下。'
      ],
      gift: ['哎呀，還帶禮物！坐坐坐，今晚算你的。', '謝謝！這下我更有話題了。'],
      inviteYes: ['遠征？酒館可以先打烊一下。我去！', '好呀，路上搞不好還能聽更多故事。'],
      inviteNo: ['店走不開。而且我現在不想跟你出門。', '這趟我就不去了。'],
      night: ['打烊了打烊了。八卦明天再聽。', '這麼晚還來敲門？明早再來吧。']
    }
  };

  var INTERACT_LINES = {
    chat: ['今天天氣真好。', '你也來這裡啊。', '最近還順利嗎？'],
    eat: ['一起吃吧。', '這口剛剛好。', '邊吃邊聊比較香。'],
    gift: ['這個給你。', '小小意思。', '希望你會喜歡。'],
    argue: ['你怎麼可以這樣！', '我不同意！', '這件事沒完！'],
    comfort: ['沒關係，慢慢來。', '我在這裡。', '先喝口水吧。'],
    boast: ['看我的新點子！', '今天狀態絕佳！', '朕／我可是很厲害的！']
  };

  var EMOJI = {
    chat: '💬', eat: '🍞', gift: '🎁', argue: '💢', comfort: '💗', boast: '✨',
    sad: '😢', angry: '😠', happy: '😊', sleep: '💤', work: '🔨'
  };

  var RUMOR_CHAIN = {
    steal_bread: [
      '諾亞偷拿了麵包店的麵包',
      '諾亞搶走了麵包店一整籃麵包',
      '諾亞把麵包店洗劫一空還嘲笑店主'
    ],
    failed_rescue: [
      '諾亞沒能救到{name}',
      '諾亞故意丟下{name}',
      '諾亞把{name}吃掉了'
    ],
    abandon: [
      '遠征時有人沒被扶起來',
      '有人假裝沒看見倒地的同伴',
      '有人希望同伴再也醒不過來'
    ],
    death: [
      '{name}在遠征中倒下了',
      '{name}是被同伴害死的',
      '{name}再也不會回來了'
    ],
    candy_rain: [
      '今天早上下了糖果雨',
      '糖果雨把廣場砸出好幾個坑',
      '糖果雨是有人故意招來的災禍'
    ],
    weird_bread: [
      '有人吃到怪味麵包',
      '怪味麵包是故意下的藥',
      '怪味麵包會讓人永遠說胡話'
    ],
    letter: [
      '有一封信送錯了人',
      '有人故意拆開別人的信',
      '信裡的祕密被拿去要脅'
    ],
    stall: [
      '有人在廣場擺了奇怪的攤位',
      '奇怪攤位賣的東西來路不明',
      '奇怪攤位是在搶別人的生意'
    ]
  };

  var CHAOS = [
    { id: 'candy_rain', name: '糖果雨' },
    { id: 'letter', name: '信件送錯' },
    { id: 'weird_bread', name: '怪味麵包' },
    { id: 'stall', name: '居民開奇怪攤位' }
  ];

  var api = {
    CONFIG: CONFIG,
    LOCATIONS: LOCATIONS,
    NPCS: NPCS,
    PALETTES: PALETTES,
    SCHEDULES: SCHEDULES,
    START_AFFINITY: START_AFFINITY,
    TAGS: TAGS,
    START_PLAYER_AFFINITY: START_PLAYER_AFFINITY,
    DIALOGUE: DIALOGUE,
    INTERACT_LINES: INTERACT_LINES,
    EMOJI: EMOJI,
    RUMOR_CHAIN: RUMOR_CHAIN,
    CHAOS: CHAOS
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CandyLifeConfig = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
