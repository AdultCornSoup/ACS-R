(function (root) {
  'use strict';

  var Cfg = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('../config.js') : root.CandyLifeConfig;
  var RngMod = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./rng.js') : root.CandyLifeRng;
  var MapMod = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./map.js') : root.CandyLifeMap;

  var CONFIG = Cfg.CONFIG;
  var NPCS = Cfg.NPCS;
  var SCHEDULES = Cfg.SCHEDULES;
  var DIALOGUE = Cfg.DIALOGUE;

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function npcDef(id) {
    for (var i = 0; i < NPCS.length; i++) if (NPCS[i].id === id) return NPCS[i];
    return null;
  }
  function npcName(id) {
    if (id === 'player') return '諾亞';
    var d = npcDef(id);
    return d ? d.name : id;
  }

  function createWorld(seed) {
    seed = seed == null ? CONFIG.seedDefault : seed;
    var rng = RngMod.createRng(seed);
    var world = {
      seed: seed,
      rngState: rng.getState(),
      day: 1,
      period: 0,
      periodElapsed: 0,
      paused: false,
      speed: 1,
      townPaused: false,
      player: {
        x: 256, y: 330, dir: 0, moving: false,
        gold: CONFIG.startGold, crystals: CONFIG.startCrystals,
        materials: CONFIG.startMaterials, bread: 0,
        hp: 40, maxHp: 40, downed: false,
        known: {}, giftsGiven: 0
      },
      npcs: {},
      affinity: {},
      tags: {},
      memories: {},
      why: [],
      bubbles: [],
      log: [],
      newspaper: [],
      yesterday: [],
      shops: {
        bakery: { open: true, price: CONFIG.breadPrice, owner: 'baker', notice: '' },
        stall: { open: true, price: 7, owner: 'rival', notice: '', weird: false },
        tavern: { open: true, owner: 'keeper', notice: '' },
        church: { open: true, owner: 'priest', notice: '', donation: false },
        seance: { open: true, owner: 'medium', notice: '' }
      },
      sugarHearts: {},
      forestHearts: [],
      expedition: null,
      chaos: null,
      garbledUntil: {},
      mourning: {},
      funeralDone: {},
      usurper: null,
      pendingChurch: {},
      observer: false,
      stuck: {},
      lastArrive: {},
      interactCooldown: 0
    };

    NPCS.forEach(function (def) {
      var home = MapMod.locationPoint(def.home);
      world.npcs[def.id] = {
        id: def.id, name: def.name, personality: def.personality,
        x: home.x, y: home.y, dir: 0, moving: false,
        loc: def.home, dest: def.home, path: [], pathI: 0,
        mood: 60, alive: true, hp: 30, maxHp: 30,
        downed: false, downedT: 0, reviveT: 0,
        lying: def.id === 'erdi',
        activity: '剛起床',
        quirks: [], cracks: 0,
        refuseTalk: false, expeditionRefuse: false,
        discount: 0, lastWhy: null
      };
      world.memories[def.id] = [];
      world.player.known[def.id] = { met: false, mood: false, attitude: false, facts: [] };
    });

    NPCS.forEach(function (a) {
      world.affinity[a.id + '>player'] = Cfg.START_PLAYER_AFFINITY[a.id] || 0;
      NPCS.forEach(function (b) {
        if (a.id === b.id) return;
        var key = a.id + '>' + b.id;
        world.affinity[key] = Cfg.START_AFFINITY[key] != null ? Cfg.START_AFFINITY[key] : 8;
      });
    });
    Cfg.TAGS.forEach(function (t) {
      world.tags[t.a + '|' + t.b] = t.tag;
    });

    applySchedules(world, rng);
    world.rngState = rng.getState();
    logEvent(world, '第1天早晨，糖果王國的廣場醒了。');
    return world;
  }

  function rngOf(world) {
    var rng = RngMod.createRng(world.seed);
    rng.setState(world.rngState);
    return rng;
  }
  function saveRng(world, rng) { world.rngState = rng.getState(); }

  function logEvent(world, text, extra) {
    var entry = { day: world.day, period: world.period, text: text };
    if (extra) entry.extra = extra;
    world.log.push(entry);
    world.yesterday.push(entry);
    if (world.log.length > 400) world.log.shift();
  }

  function addWhy(world, actor, action, reasons) {
    var rec = { day: world.day, period: world.period, actor: actor, action: action, reasons: reasons || [] };
    world.why.push(rec);
    if (world.why.length > 200) world.why.shift();
    if (world.npcs[actor]) world.npcs[actor].lastWhy = rec;
    return rec;
  }

  function getAff(world, a, b) {
    var v = world.affinity[a + '>' + b];
    return v == null ? 0 : v;
  }
  function addAff(world, a, b, delta) {
    var key = a + '>' + b;
    world.affinity[key] = clamp((world.affinity[key] || 0) + delta, CONFIG.affinityMin, CONFIG.affinityMax);
  }
  function hasTag(world, a, b, tag) {
    return world.tags[a + '|' + b] === tag;
  }

  function addMemory(world, npcId, mem) {
    if (!world.npcs[npcId] || !world.npcs[npcId].alive) return;
    var list = world.memories[npcId];
    mem.id = mem.id || ('m' + world.day + '_' + npcId + '_' + list.length + '_' + (mem.event || 'x'));
    mem.day = mem.day == null ? world.day : mem.day;
    mem.importance = mem.importance == null ? 40 : mem.importance;
    mem.credibility = mem.credibility == null ? 0.8 : mem.credibility;
    mem.distortion = mem.distortion == null ? 0 : mem.distortion;
    mem.source = mem.source || '親眼看到';
    list.push(mem);
    list.sort(function (a, b) {
      if (a.importance !== b.importance) return a.importance - b.importance;
      return a.day - b.day;
    });
    while (list.length > CONFIG.memoryMax) list.shift();
    list.sort(function (a, b) { return b.day - a.day || b.importance - a.importance; });
    applyMemoryBehavior(world, npcId);
  }

  function memoriesAbout(world, npcId, event, subject) {
    return (world.memories[npcId] || []).filter(function (m) {
      if (event && m.event !== event) return false;
      if (subject && m.subject !== subject) return false;
      return true;
    });
  }

  function applyMemoryBehavior(world, npcId) {
    var npc = world.npcs[npcId];
    if (!npc || !npc.alive) return;
    var theft = memoriesAbout(world, npcId, 'steal_bread', 'player').filter(function (m) { return m.credibility >= 0.45; });
    var fail = memoriesAbout(world, npcId, 'failed_rescue', 'player').filter(function (m) { return m.credibility >= 0.45; });
    var gift = memoriesAbout(world, npcId, 'gift', 'player');
    npc.refuseTalk = theft.some(function (m) { return m.distortion >= 1; }) && getAff(world, npcId, 'player') < 10;
    npc.expeditionRefuse = (theft.length && getAff(world, npcId, 'player') < 20) || (fail.length && getAff(world, npcId, 'player') < 25);
    npc.discount = 0;
    if (gift.length && getAff(world, npcId, 'player') >= 30) npc.discount = 1;
    if (theft.length && npcId === 'baker') npc.discount = -2;
    if (npc.refuseTalk) {
      addWhy(world, npcId, '拒絕交談', [
        { type: '記憶', detail: theft[0] ? theft[0].text : '對玩家的負面記憶' },
        { type: '好感', detail: '對玩家好感 ' + getAff(world, npcId, 'player') }
      ]);
    }
  }

  function rumorText(event, distortion, subject) {
    var chain = Cfg.RUMOR_CHAIN[event];
    if (!chain) return event;
    var i = clamp(distortion, 0, chain.length - 1);
    return chain[i].replace('{name}', npcName(subject));
  }

  function scheduleFor(world, npcId) {
    var npc = world.npcs[npcId];
    var def = npcDef(npcId);
    if (!npc.alive) return { loc: def.home, act: '不在了' };
    if (world.mourning[npcId] && world.mourning[npcId] > 0) {
      return { loc: 'church', act: '到教堂哀悼' };
    }
    if (world.garbledUntil[npcId] === world.day) {
      return { loc: def.work, act: '說話顛三倒四' };
    }
    if (world.shops.bakery.open === false && (npcId === 'sister' || npcId === 'baker')) {
      if (npcId === 'sister') return { loc: 'church', act: '停工哀悼' };
    }
    if (world.usurper === npcId && world.period < 3) {
      return { loc: 'bakery', act: '接手店面' };
    }
    if (npc.avoid && world.period < 3) {
      var other = world.npcs[npc.avoid];
      if (other && other.alive && other.dest === npc.dest) {
        return { loc: def.home, act: '避開對方' };
      }
    }
    var row = SCHEDULES[npcId][world.period];
    return { loc: row.loc, act: row.act };
  }

  function applySchedules(world, rng) {
    NPCS.forEach(function (def) {
      var npc = world.npcs[def.id];
      if (!npc.alive) {
        npc.activity = '已故';
        npc.path = [];
        return;
      }
      var sch = scheduleFor(world, def.id);
      npc.dest = sch.loc;
      npc.activity = sch.act;
      npc.lying = def.id === 'erdi' && (sch.loc === 'fountain' || sch.loc === 'h2') && world.period !== 1;
      setPath(world, npc, sch.loc);
      world.stuck[def.id] = 0;
    });
  }

  function setPath(world, npc, locId) {
    npc.path = MapMod.pathToLocation(npc.x, npc.y, locId);
    npc.pathI = 0;
    if (npc.path.length && MapMod.dist(npc, npc.path[0]) < 4) npc.pathI = 1;
  }

  function dirFrom(dx, dy) {
    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return 0;
    var ang = Math.atan2(dx, dy);
    var oct = Math.round(ang / (Math.PI / 4));
    var map = { 0: 0, 1: 7, 2: 6, 3: 5, 4: 4, '-1': 1, '-2': 2, '-3': 3, '-4': 4 };
    return map[oct] == null ? 0 : map[oct];
  }

  function moveAlong(npc, speed, dt) {
    if (!npc.path || npc.pathI >= npc.path.length) {
      npc.moving = false;
      var pt = MapMod.locationPoint(npc.dest);
      if (MapMod.dist(npc, pt) > 3) {
        npc.x = pt.x; npc.y = pt.y;
      }
      npc.loc = npc.dest;
      return true;
    }
    var target = npc.path[npc.pathI];
    var dx = target.x - npc.x, dy = target.y - npc.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    var step = speed * dt;
    npc.moving = true;
    npc.dir = dirFrom(dx, dy);
    if (d <= step) {
      npc.x = target.x; npc.y = target.y;
      npc.pathI += 1;
      if (npc.pathI >= npc.path.length) {
        npc.moving = false;
        npc.loc = npc.dest;
        return true;
      }
    } else {
      npc.x += dx / d * step;
      npc.y += dy / d * step;
    }
    return false;
  }

  function samePlace(a, b) {
    if (!a.alive || !b.alive) return false;
    if (a.loc !== b.loc) return false;
    return MapMod.dist(a, b) < 36;
  }

  function pickInteraction(world, rng, a, b) {
    var aff = getAff(world, a.id, b.id);
    var tag = world.tags[a.id + '|' + b.id];
    var reasons = [];
    reasons.push({ type: '好感', detail: a.name + '→' + b.name + ' = ' + aff });
    if (tag) reasons.push({ type: '標籤', detail: tag });
    reasons.push({ type: '個性', detail: a.personality });
    var recent = (world.memories[a.id] || [])[0];
    if (recent) reasons.push({ type: '記憶', detail: recent.text });

    if (tag === '死對頭' || aff <= -35) {
      return { type: 'argue', reasons: reasons };
    }
    if ((world.mourning[a.id] || 0) > 0 || a.mood < 35) {
      return { type: 'comfort', reasons: reasons };
    }
    if (tag === '家人' || tag === '朋友' || aff >= 50) {
      if (rng.chance(0.35)) return { type: 'eat', reasons: reasons };
      if (rng.chance(0.25)) return { type: 'gift', reasons: reasons };
      return { type: 'chat', reasons: reasons };
    }
    if (a.personality === 'proud' || a.personality === 'proudRival' || a.personality === 'hotblood') {
      if (rng.chance(0.4)) return { type: 'boast', reasons: reasons };
    }
    if (tag === '暗戀') return { type: rng.chance(0.5) ? 'gift' : 'chat', reasons: reasons };
    return { type: 'chat', reasons: reasons };
  }

  function shareRumor(world, rng, speaker, listener) {
    if (!speaker.alive || !listener.alive) return null;
    if (speaker.loc !== listener.loc) return null;
    var mems = (world.memories[speaker.id] || []).filter(function (m) {
      return m.importance >= 35;
    });
    if (!mems.length) return null;
    var chance = CONFIG.baseRumorChance;
    if (speaker.id === 'keeper') chance += CONFIG.keeperRumorBonus;
    if (speaker.personality === 'gossip') chance += 0.1;
    if (!rng.chance(chance)) return null;
    var src = rng.pick(mems);
    var already = (world.memories[listener.id] || []).some(function (m) {
      return m.event === src.event && m.subject === src.subject && m.day === src.day;
    });
    if (already) return null;
    var dist = src.distortion || 0;
    if (rng.chance(CONFIG.distortChance) && dist < CONFIG.rumorMaxDistortion - 1) dist += 1;
    var cred = 0.55;
    var toward = getAff(world, listener.id, src.subject);
    if (toward >= 40) cred -= 0.25;
    if (toward <= -20) cred += 0.25;
    if (hasTag(world, listener.id, src.subject, '朋友') || hasTag(world, listener.id, src.subject, '家人')) cred -= 0.2;
    if (hasTag(world, listener.id, src.subject, '死對頭')) cred += 0.2;
    cred = clamp(cred, 0.1, 0.95);
    var text = rumorText(src.event, dist, src.subject === 'player' ? src.victim : src.subject);
    if (src.event === 'failed_rescue') text = rumorText('failed_rescue', dist, src.victim);
    var mem = {
      event: src.event,
      subject: src.subject,
      victim: src.victim,
      day: src.day,
      importance: Math.max(30, src.importance - 5),
      source: '聽' + speaker.name + '說',
      sourceId: speaker.id,
      credibility: cred,
      distortion: dist,
      text: text
    };
    addMemory(world, listener.id, mem);
    addWhy(world, listener.id, '聽信傳聞', [
      { type: '來源', detail: speaker.name },
      { type: '好感', detail: '對當事人好感 ' + toward },
      { type: '可信度', detail: String(Math.round(cred * 100)) + '%' },
      { type: '變形', detail: '第' + dist + '級：' + text }
    ]);
    logEvent(world, listener.name + '聽' + speaker.name + '說：「' + text + '」', { rumor: true, distortion: dist });
    if (toward >= 40 && src.subject === 'player' && rng.chance(0.55)) {
      addAff(world, listener.id, speaker.id, -4);
      logEvent(world, listener.name + '替諾亞澄清，不太相信這則傳聞。');
    } else if (src.subject === 'player') {
      addAff(world, listener.id, 'player', dist >= 2 ? -8 : -4);
    }
    return mem;
  }

  function runInteractions(world, rng) {
    var ids = NPCS.map(function (d) { return d.id; }).filter(function (id) { return world.npcs[id].alive; });
    ids.sort();
    for (var i = 0; i < ids.length; i++) {
      for (var j = i + 1; j < ids.length; j++) {
        var a = world.npcs[ids[i]], b = world.npcs[ids[j]];
        if (!samePlace(a, b)) continue;
        if (world.period === 3) continue;
        var choice = pickInteraction(world, rng, a, b);
        var line = rng.pick(Cfg.INTERACT_LINES[choice.type]);
        if (a.personality === 'proud' && choice.type === 'boast') line = '朕今日氣色極佳。';
        world.bubbles.push({ id: a.id, emoji: Cfg.EMOJI[choice.type], text: line, t: 3.2 });
        addWhy(world, a.id, '互動：' + choice.type, choice.reasons);
        if (choice.type === 'chat' || choice.type === 'eat' || choice.type === 'comfort') {
          addAff(world, a.id, b.id, 2);
          addAff(world, b.id, a.id, 1);
        } else if (choice.type === 'gift') {
          addAff(world, a.id, b.id, 3);
          addAff(world, b.id, a.id, 4);
        } else if (choice.type === 'argue') {
          addAff(world, a.id, b.id, -5);
          addAff(world, b.id, a.id, -4);
          a.avoid = b.id; b.avoid = a.id;
          a.mood = clamp(a.mood - 8, 0, 100);
          b.mood = clamp(b.mood - 6, 0, 100);
        } else if (choice.type === 'boast') {
          addAff(world, b.id, a.id, a.personality === 'proud' ? -1 : 1);
        }
        logEvent(world, a.name + '與' + b.name + '在' + (Cfg.LOCATIONS[a.loc] ? Cfg.LOCATIONS[a.loc].name : a.loc) + '「' + choice.type + '」。');
        shareRumor(world, rng, a, b);
        shareRumor(world, rng, b, a);
      }
    }
  }

  function morningEvents(world, rng) {
    world.newspaper = world.yesterday.slice();
    world.yesterday = [];
    world.chaos = null;
    NPCS.forEach(function (def) {
      var id = def.id;
      if (world.mourning[id] > 0) world.mourning[id] -= 1;
      if (world.garbledUntil[id] && world.garbledUntil[id] < world.day) delete world.garbledUntil[id];
      if (world.npcs[id].alive) world.npcs[id].mood = clamp(world.npcs[id].mood + 4, 0, 100);
    });
    Object.keys(world.pendingChurch).forEach(function (id) {
      world.pendingChurch[id] -= 1;
      if (world.pendingChurch[id] <= 0) {
        finishChurchRevive(world, id);
        delete world.pendingChurch[id];
      }
    });
    if (rng.chance(CONFIG.chaosChance)) triggerChaos(world, rng);
    var paper = ['【糖果日報】第' + world.day + '天'];
    world.newspaper.slice(-8).forEach(function (e) { paper.push('・' + e.text); });
    if (world.chaos) paper.push('・今日奇聞：' + world.chaos.name);
    world.todayPaper = paper;
    logEvent(world, '糖果日報已張貼，不標示傳聞真假。');
  }

  function triggerChaos(world, rng) {
    var ev = rng.pick(Cfg.CHAOS);
    world.chaos = { id: ev.id, name: ev.name, day: world.day };
    var living = NPCS.map(function (d) { return d.id; }).filter(function (id) { return world.npcs[id].alive; });
    if (!living.length) return;
    if (ev.id === 'candy_rain') {
      living.forEach(function (id) { world.npcs[id].mood = clamp(world.npcs[id].mood + 12, 0, 100); });
      var slip = rng.pick(living);
      world.npcs[slip].mood = clamp(world.npcs[slip].mood - 10, 0, 100);
      addMemory(world, slip, {
        event: 'candy_rain', subject: slip, importance: 36, source: '親眼看到',
        credibility: 1, distortion: 0, text: npcName(slip) + '在糖果雨裡滑倒了'
      });
      logEvent(world, '早晨下起糖果雨，大家心情變好，但' + npcName(slip) + '滑倒了。');
    } else if (ev.id === 'letter') {
      var a = rng.pick(living);
      var b = rng.pick(living.filter(function (x) { return x !== a; })) || a;
      addMemory(world, b, {
        event: 'letter', subject: a, importance: 50, source: '親眼看到',
        credibility: 0.9, distortion: 0, text: npcName(b) + '誤收了寫給' + npcName(a) + '的信，知道了一件私事'
      });
      addAff(world, b, a, rng.chance(0.5) ? 6 : -8);
      logEvent(world, '信件送錯：' + npcName(b) + '讀到了寫給' + npcName(a) + '的信。');
    } else if (ev.id === 'weird_bread') {
      var eaters = rng.shuffle(living).slice(0, Math.min(3, living.length));
      eaters.forEach(function (id) {
        world.garbledUntil[id] = world.day;
        world.npcs[id].mood = clamp(world.npcs[id].mood - 6, 0, 100);
        addMemory(world, id, {
          event: 'weird_bread', subject: id, importance: 34, source: '親眼看到',
          credibility: 1, distortion: 0, text: npcName(id) + '吃了怪味麵包，整天說話顛三倒四'
        });
      });
      logEvent(world, '怪味麵包出爐，' + eaters.map(npcName).join('、') + '說話變得顛三倒四。');
    } else if (ev.id === 'stall') {
      var owner = rng.pick(living);
      world.shops.stall.weird = true;
      world.shops.stall.owner = owner;
      world.shops.stall.open = true;
      world.npcs[owner].mood = clamp(world.npcs[owner].mood + 8, 0, 100);
      addMemory(world, owner, {
        event: 'stall', subject: owner, importance: 32, source: '親眼看到',
        credibility: 1, distortion: 0, text: npcName(owner) + '自己在廣場擺了奇怪攤位'
      });
      logEvent(world, npcName(owner) + '在廣場擺了奇怪的攤位，路過的人都在議論。');
    }
  }

  function advancePeriod(world, opts) {
    opts = opts || {};
    var rng = rngOf(world);
    if (!opts.skipInteract) runInteractions(world, rng);
    world.period += 1;
    world.periodElapsed = 0;
    world.bubbles = [];
    if (world.period >= 4) {
      world.period = 0;
      world.day += 1;
      morningEvents(world, rng);
    }
    applySchedules(world, rng);
    saveRng(world, rng);
    return world;
  }

  function tickTown(world, dt) {
    if (world.paused || world.townPaused || world.expedition) return;
    var speed = world.speed || 1;
    var simDt = dt * speed;
    world.periodElapsed += simDt * 1000;
    world.bubbles.forEach(function (b) { b.t -= dt; });
    world.bubbles = world.bubbles.filter(function (b) { return b.t > 0; });
    world.interactCooldown -= dt;

    NPCS.forEach(function (def) {
      var npc = world.npcs[def.id];
      if (!npc.alive) return;
      var arrived = moveAlong(npc, CONFIG.npcSpeed, simDt);
      if (!arrived) {
        world.stuck[def.id] = (world.stuck[def.id] || 0) + simDt;
        if (world.stuck[def.id] > 18) {
          var pt = MapMod.locationPoint(npc.dest);
          npc.x = pt.x; npc.y = pt.y; npc.loc = npc.dest; npc.path = []; npc.moving = false;
          world.stuck[def.id] = 0;
        }
      } else {
        world.stuck[def.id] = 0;
        world.lastArrive[def.id] = world.day * 4 + world.period;
      }
    });

    if (world.interactCooldown <= 0) {
      var rng = rngOf(world);
      runInteractions(world, rng);
      saveRng(world, rng);
      world.interactCooldown = 8 / speed;
    }

    if (world.periodElapsed >= CONFIG.periodMs) {
      advancePeriod(world, { skipInteract: true });
    }
  }

  function movePlayer(world, dx, dy, dt) {
    if (world.expedition) return;
    var len = Math.sqrt(dx * dx + dy * dy);
    world.player.moving = len > 0.01;
    if (!world.player.moving) return;
    dx /= len; dy /= len;
    world.player.dir = dirFrom(dx, dy);
    var nx = world.player.x + dx * CONFIG.playerSpeed * dt;
    var ny = world.player.y + dy * CONFIG.playerSpeed * dt;
    var c = MapMod.clampWalk(world.player.x, world.player.y, nx, ny);
    world.player.x = c.x; world.player.y = c.y;
  }

  function nearestNpc(world, maxD) {
    var best = null, bestD = maxD || CONFIG.interactRadius;
    NPCS.forEach(function (def) {
      var n = world.npcs[def.id];
      if (!n.alive) return;
      var d = MapMod.dist(world.player, n);
      if (d < bestD) { bestD = d; best = n; }
    });
    return best;
  }

  function pickLine(world, npc, kind) {
    var pack = DIALOGUE[npc.personality];
    var arr = pack[kind] || pack.chat;
    if (world.period === 3 && pack.night && kind === 'chat') arr = pack.night;
    var rng = rngOf(world);
    var line = rng.pick(arr);
    saveRng(world, rng);
    if (world.garbledUntil[npc.id] === world.day) {
      line = line.split('').sort(function () { return rng.next() - 0.5; }).join('');
      saveRng(world, rng);
    }
    if (npc.quirks.indexOf('半夜唱歌') >= 0 && world.period === 3) line = '♪ ' + line;
    if (npc.quirks.indexOf('口吻改變') >= 0) line = '（語氣怪怪的）' + line;
    return line;
  }

  function attitudeWord(aff) {
    if (aff >= 50) return '親近';
    if (aff >= 20) return '友善';
    if (aff >= 0) return '普通';
    if (aff >= -30) return '冷淡';
    return '敵視';
  }

  function talk(world, npcId, action, extra) {
    var npc = world.npcs[npcId];
    if (!npc || !npc.alive) return { ok: false, text: '這裡沒有人。' };
    world.player.known[npcId].met = true;
    world.player.known[npcId].mood = true;
    world.player.known[npcId].attitude = true;
    applyMemoryBehavior(world, npcId);
    var aff = getAff(world, npcId, 'player');
    var reasons = [
      { type: '時段', detail: CONFIG.periods[world.period] },
      { type: '心情', detail: String(npc.mood) },
      { type: '好感', detail: String(aff) },
      { type: '態度', detail: attitudeWord(aff) }
    ];
    var mem = (world.memories[npcId] || [])[0];
    if (mem) reasons.push({ type: '記憶', detail: mem.text });

    if (action === 'chat') {
      if (npc.refuseTalk) {
        addWhy(world, npcId, '拒絕閒聊', reasons);
        return { ok: false, text: pickLine(world, npc, 'refuse') };
      }
      var text = pickLine(world, npc, 'chat');
      if (aff < -10) text = pickLine(world, npc, 'refuse');
      addAff(world, npcId, 'player', 1);
      addWhy(world, npcId, '閒聊', reasons);
      return { ok: true, text: npc.name + '：' + text };
    }
    if (action === 'gossip') {
      var known = (world.memories[npcId] || []).filter(function (m) { return m.importance >= 30; });
      addWhy(world, npcId, '打聽八卦', reasons);
      if (!known.length) return { ok: true, text: npc.name + '：' + pickLine(world, npc, 'gossip') };
      var m = known[0];
      world.player.known[npcId].facts.push(m.text);
      return { ok: true, text: npc.name + '：' + pickLine(world, npc, 'gossip') + ' 「' + m.text + '」（來源：' + m.source + '）' };
    }
    if (action === 'gift') {
      if (world.player.gold < CONFIG.giftCost) return { ok: false, text: '金幣不夠買禮物。' };
      world.player.gold -= CONFIG.giftCost;
      addAff(world, npcId, 'player', 8);
      npc.mood = clamp(npc.mood + 8, 0, 100);
      addMemory(world, npcId, {
        event: 'gift', subject: 'player', importance: 42, source: '親眼看到',
        credibility: 1, distortion: 0, text: '諾亞送了禮物給' + npc.name
      });
      addWhy(world, npcId, '收禮', reasons);
      return { ok: true, text: npc.name + '：' + pickLine(world, npc, 'gift') };
    }
    if (action === 'explain') {
      var rumor = (world.memories[npcId] || []).filter(function (x) {
        return x.subject === 'player' && x.distortion >= 0 && x.source !== '親眼看到';
      })[0];
      var chance = CONFIG.explainBase + aff / 200 + (rumor ? (1 - rumor.credibility) * 0.2 : 0.1);
      var rng = rngOf(world);
      var success = rng.chance(clamp(chance, 0.08, 0.9));
      saveRng(world, rng);
      if (!rumor) return { ok: true, text: npc.name + '：你要解釋什麼？我沒聽說什麼怪事。' };
      if (success) {
        rumor.credibility = clamp(rumor.credibility - 0.35, 0.05, 1);
        addAff(world, npcId, 'player', 4);
        addWhy(world, npcId, '接受解釋', reasons.concat([{ type: '成功率', detail: String(Math.round(chance * 100)) + '%' }]));
        return { ok: true, text: npc.name + '：……好吧，我再想想。也許事情沒那麼糟。' };
      }
      rumor.credibility = clamp(rumor.credibility + 0.15, 0, 1);
      addAff(world, npcId, 'player', -6);
      addWhy(world, npcId, '解釋失敗', reasons.concat([{ type: '成功率', detail: String(Math.round(chance * 100)) + '%' }]));
      return { ok: false, text: npc.name + '：越描越黑。我現在更懷疑了。' };
    }
    if (action === 'invite') {
      applyMemoryBehavior(world, npcId);
      if (npc.expeditionRefuse || aff < CONFIG.expeditionInviteMin) {
        addWhy(world, npcId, '拒絕遠征', reasons.concat([{ type: '記憶', detail: npc.expeditionRefuse ? '負面記憶讓他卻步' : '好感不足' }]));
        return { ok: false, text: npc.name + '：' + pickLine(world, npc, 'inviteNo') };
      }
      addWhy(world, npcId, '答應遠征', reasons);
      return { ok: true, text: npc.name + '：' + pickLine(world, npc, 'inviteYes'), invite: true };
    }
    return { ok: false, text: '……' };
  }

  function buyBread(world) {
    var shop = world.shops.bakery.open ? world.shops.bakery : world.shops.stall;
    if (!shop.open) return { ok: false, text: '店門關著。' + (shop.notice || '') };
    var price = shop.price;
    var baker = world.npcs.baker;
    if (world.shops.bakery.open && baker.discount) price = Math.max(2, price - baker.discount);
    if (world.player.gold < price) return { ok: false, text: '金幣不夠。' };
    world.player.gold -= price;
    world.player.bread += 1;
    return { ok: true, text: '買到麵包，花費 ' + price + ' 金幣。' };
  }

  function stealBread(world) {
    var loc = world.shops.bakery.open ? 'bakery' : 'stall';
    var pt = MapMod.locationPoint(loc);
    if (MapMod.dist(world.player, pt) > 40) {
      world.player.x = pt.x; world.player.y = pt.y + 8;
    }
    world.player.bread += 1;
    var witnesses = [];
    NPCS.forEach(function (def) {
      var n = world.npcs[def.id];
      if (!n.alive) return;
      if (MapMod.dist(n, pt) <= CONFIG.stealWitnessRadius || n.loc === loc || n.dest === loc) {
        witnesses.push(n);
      }
    });
    if (!witnesses.length) {
      logEvent(world, '諾亞偷拿了麵包，但沒有人看見。');
      return { ok: true, text: '你偷拿了麵包。附近沒人看見。', witnesses: [] };
    }
    witnesses.forEach(function (n) {
      addMemory(world, n.id, {
        event: 'steal_bread', subject: 'player', importance: 70, source: '親眼看到',
        credibility: 1, distortion: 0, text: rumorText('steal_bread', 0)
      });
      addAff(world, n.id, 'player', -12);
      n.mood = clamp(n.mood - 10, 0, 100);
      world.player.known[n.id].facts.push('你偷麵包時被' + n.name + '看見');
      addWhy(world, n.id, '目擊偷竊', [
        { type: '記憶', detail: '親眼看到諾亞偷麵包' },
        { type: '地點', detail: loc }
      ]);
    });
    logEvent(world, '諾亞偷拿麵包，被' + witnesses.map(function (w) { return w.name; }).join('、') + '看見。');
    return { ok: true, text: '你偷拿了麵包，被' + witnesses.map(function (w) { return w.name; }).join('、') + '看見了！', witnesses: witnesses.map(function (w) { return w.id; }) };
  }

  function sleepHome(world) {
    var home = MapMod.locationPoint('h4');
    if (MapMod.dist(world.player, home) > 36) return { ok: false, text: '要回到 H4 自己的家才能睡覺。' };
    while (!(world.period === 0 && world.periodElapsed === 0) || world._slept) {
      if (world.period === 3) {
        advancePeriod(world);
        break;
      }
      advancePeriod(world);
    }
    world.player.x = home.x; world.player.y = home.y;
    return { ok: true, text: '你睡到了隔天早晨。' };
  }

  function sleepUntilMorning(world) {
    var guard = 0;
    while (world.period !== 0 && guard++ < 6) advancePeriod(world);
    if (guard === 1 && world.period === 0) {
      while (world.period !== 0 || guard < 5) {
        advancePeriod(world);
        guard++;
        if (world.period === 0) break;
      }
    }
    var home = MapMod.locationPoint('h4');
    world.player.x = home.x; world.player.y = home.y + 6;
    return { ok: true, text: '一覺醒來，已是第' + world.day + '天早晨。' };
  }

  function startExpedition(world, companionIds) {
    companionIds = (companionIds || []).slice(0, 2);
    var party = [];
    for (var i = 0; i < companionIds.length; i++) {
      var id = companionIds[i];
      var npc = world.npcs[id];
      if (!npc || !npc.alive) return { ok: false, text: npcName(id) + '無法同行。' };
      var inv = talk(world, id, 'invite');
      if (!inv.ok) return inv;
      party.push(id);
    }
    world.townPaused = true;
    world.expedition = {
      t: 0,
      companions: party,
      kills: 0,
      loot: { crystals: 0, materials: 0, gold: 0 },
      heartsPicked: [],
      units: [],
      enemies: [],
      log: [],
      over: false,
      result: null
    };
    var units = [{ id: 'player', x: 200, y: 420, hp: world.player.hp, maxHp: 40, downed: false, downedT: 0, reviveT: 0, alive: true }];
    party.forEach(function (id, idx) {
      units.push({ id: id, x: 160 + idx * 80, y: 450, hp: 22, maxHp: 22, downed: false, downedT: 0, reviveT: 0, alive: true });
    });
    world.expedition.units = units;
    world.forestHearts.forEach(function (h, i) {
      world.expedition.hearts = world.expedition.hearts || [];
      world.expedition.hearts.push({ npcId: h.npcId, x: 300 + i * 40, y: 260, cracks: h.cracks || 0 });
    });
    logEvent(world, '諾亞從南門出發遠征' + (party.length ? '，同行：' + party.map(npcName).join('、') : '。'));
    return { ok: true, text: '進入月糖森林。' };
  }

  function spawnEnemy(world, rng) {
    var exp = world.expedition;
    exp.enemies.push({
      id: 'm' + exp.enemies.length + '_' + Math.floor(exp.t * 10),
      x: rng.float(80, 700), y: rng.float(60, 220),
      hp: 10, maxHp: 10, alive: true, dir: 0
    });
  }

  function tickExpedition(world, dt) {
    var exp = world.expedition;
    if (!exp || exp.over) return;
    var rng = rngOf(world);
    exp.t += dt;
    if (exp.enemies.filter(function (e) { return e.alive; }).length < 4 && rng.chance(0.04)) spawnEnemy(world, rng);
    if (exp.t < 0.2 && !exp.enemies.length) {
      for (var s = 0; s < 4; s++) spawnEnemy(world, rng);
    }

    exp.units.forEach(function (u) {
      if (!u.alive) return;
      if (u.downed) {
        u.downedT += dt;
        var helper = null;
        exp.units.forEach(function (h) {
          if (!h.alive || h.downed || h.id === u.id) return;
          if (h.id !== 'player') {
            var relFriend = hasTag(world, h.id, u.id, '朋友') || hasTag(world, h.id, u.id, '家人') || getAff(world, h.id, u.id) >= 40;
            var relRival = hasTag(world, h.id, u.id, '死對頭') || getAff(world, h.id, u.id) <= -30;
            if (relRival) {
              addWhy(world, h.id, '假裝沒看到倒地同伴', [
                { type: '關係', detail: '與' + npcName(u.id) + '是死對頭或好感很低' },
                { type: '數值', detail: '好感 ' + getAff(world, h.id, u.id) }
              ]);
              return;
            }
            if (!relFriend && getAff(world, h.id, u.id) < 15) return;
          }
          var d = MapMod.dist(h, u);
          if (!helper || d < MapMod.dist(helper, u)) helper = h;
        });
        if (helper) {
          var dx = u.x - helper.x, dy = u.y - helper.y;
          var d = Math.sqrt(dx * dx + dy * dy) || 1;
          if (d > 16) {
            helper.x += dx / d * 50 * dt;
            helper.y += dy / d * 50 * dt;
          } else {
            helper.reviveT = (helper.reviveT || 0) + dt;
            if (helper.reviveT >= CONFIG.reviveStandSeconds) {
              u.downed = false; u.hp = 10; u.downedT = 0; helper.reviveT = 0;
              exp.log.push(npcName(helper.id) + '扶起了' + npcName(u.id));
              if (helper.id !== 'player' && u.id !== 'player') {
                addMemory(world, helper.id, { event: 'rescued', subject: u.id, importance: 60, source: '親眼看到', credibility: 1, distortion: 0, text: npcName(helper.id) + '救起了' + npcName(u.id) });
                addMemory(world, u.id, { event: 'rescued', subject: helper.id, importance: 64, source: '親眼看到', credibility: 1, distortion: 0, text: npcName(u.id) + '被' + npcName(helper.id) + '救起' });
                addAff(world, u.id, helper.id, 10);
              }
            }
          }
        } else if (u.id !== 'player') {
          exp.units.forEach(function (h) {
            if (h.id === 'player' || !h.alive || h.downed) return;
            if (hasTag(world, h.id, u.id, '死對頭') || getAff(world, h.id, u.id) <= -30) {
              addMemory(world, h.id, { event: 'abandon', subject: u.id, importance: 66, source: '親眼看到', credibility: 1, distortion: 0, text: npcName(h.id) + '沒有去扶' + npcName(u.id) });
              addMemory(world, u.id, { event: 'abandon', subject: h.id, importance: 70, source: '親眼看到', credibility: 1, distortion: 0, text: npcName(u.id) + '倒下時' + npcName(h.id) + '假裝沒看到' });
            }
          });
        }
        if (u.downedT >= CONFIG.downedSeconds) {
          u.alive = false; u.downed = false;
          if (u.id === 'player') {
            exp.over = true; exp.result = 'player_down';
          } else {
            killNpc(world, u.id, 'expedition', 'player');
            world.sugarHearts[u.id] = { npcId: u.id, cracks: world.npcs[u.id].cracks || 0, where: 'forest' };
            world.forestHearts.push({ npcId: u.id, cracks: world.npcs[u.id].cracks || 0 });
            exp.hearts = exp.hearts || [];
            exp.hearts.push({ npcId: u.id, x: u.x, y: u.y, cracks: world.npcs[u.id].cracks || 0 });
            exp.log.push(npcName(u.id) + '沒能被救起，留下一顆糖心。');
          }
        }
        return;
      }
      var target = null, best = 1e9;
      exp.enemies.forEach(function (e) {
        if (!e.alive) return;
        var d = MapMod.dist(u, e);
        if (d < best) { best = d; target = e; }
      });
      if (target) {
        var ddx = target.x - u.x, ddy = target.y - u.y;
        var dd = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
        if (dd > 28) { u.x += ddx / dd * 46 * dt; u.y += ddy / dd * 46 * dt; }
        else {
          target.hp -= (u.id === 'player' ? 9 : 7) * dt;
          if (target.hp <= 0) {
            target.alive = false;
            exp.kills += 1;
            exp.loot.materials += 1;
            if (rng.chance(0.4)) exp.loot.crystals += 1;
            exp.loot.gold += 2;
          }
        }
      }
    });

    exp.enemies.forEach(function (e) {
      if (!e.alive) return;
      var prey = null, best = 1e9;
      exp.units.forEach(function (u) {
        if (!u.alive || u.downed) return;
        var d = MapMod.dist(e, u);
        if (d < best) { best = d; prey = u; }
      });
      if (!prey) return;
      var dx = prey.x - e.x, dy = prey.y - e.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d > 22) { e.x += dx / d * 28 * dt; e.y += dy / d * 28 * dt; }
      else {
        prey.hp -= 11 * dt;
        if (prey.hp <= 0) { prey.hp = 0; prey.downed = true; prey.downedT = 0; }
      }
    });

    if (exp.hearts) {
      var playerU = exp.units[0];
      exp.hearts.forEach(function (h) {
        if (h.taken) return;
        if (MapMod.dist(playerU, h) < 24) {
          h.taken = true;
          world.sugarHearts[h.npcId] = { npcId: h.npcId, cracks: h.cracks, where: 'player' };
          world.forestHearts = world.forestHearts.filter(function (x) { return x.npcId !== h.npcId; });
          exp.heartsPicked.push(h.npcId);
          exp.log.push('撿回了' + npcName(h.npcId) + '的糖心。');
        }
      });
    }

    saveRng(world, rng);
    if (exp.t >= CONFIG.expeditionSeconds || exp.kills >= CONFIG.expeditionKillQuota) {
      finishExpedition(world, 'clear');
    }
  }

  function retreatExpedition(world) {
    if (!world.expedition) return;
    finishExpedition(world, 'retreat');
  }

  function finishExpedition(world, result) {
    var exp = world.expedition;
    if (!exp || exp.over && exp.result && result !== 'player_down') {
      /* continue cleanup */
    }
    exp.over = true;
    exp.result = result;
    if (result === 'player_down') {
      world.player.crystals = Math.max(0, world.player.crystals - Math.ceil(exp.loot.crystals / 2));
      world.player.materials = Math.max(0, world.player.materials - Math.ceil(exp.loot.materials / 2));
      world.player.gold = Math.max(0, world.player.gold - Math.ceil(exp.loot.gold / 2));
      var church = MapMod.locationPoint('church');
      world.player.x = church.x; world.player.y = church.y + 10;
      world.player.hp = world.player.maxHp;
      logEvent(world, '諾亞在遠征中倒下，在教堂醒來，損失一部分戰利品。');
    } else {
      world.player.crystals += exp.loot.crystals;
      world.player.materials += exp.loot.materials;
      world.player.gold += exp.loot.gold;
      exp.companions.forEach(function (id) {
        var u = exp.units.filter(function (x) { return x.id === id; })[0];
        if (u && u.alive && world.npcs[id].alive) {
          addAff(world, id, 'player', 4);
        }
      });
      Object.keys(world.sugarHearts).forEach(function (id) {
        if (world.sugarHearts[id].where === 'forest') {
          var picked = exp.heartsPicked.indexOf(id) >= 0;
          if (!picked) logEvent(world, npcName(id) + '的糖心仍留在森林。');
        }
      });
      var gate = MapMod.locationPoint('south_gate');
      world.player.x = gate.x; world.player.y = gate.y;
      logEvent(world, '遠征結束（' + (result === 'retreat' ? '撤退' : '完成') + '），打倒 ' + exp.kills + ' 隻月餅怪。');
    }
    world.expedition = null;
    world.townPaused = false;
    advancePeriod(world);
  }

  function killNpc(world, id, cause, killer) {
    var npc = world.npcs[id];
    if (!npc || !npc.alive) return;
    npc.alive = false;
    npc.activity = '已故';
    npc.hp = 0;
    var def = npcDef(id);
    logEvent(world, npc.name + '去世了。');
    addMemoryAllAlive(world, {
      event: 'death', subject: id, victim: id, importance: 80, source: '親眼看到',
      credibility: 1, distortion: 0, text: rumorText('death', 0, id)
    });
    if (cause === 'expedition') {
      NPCS.forEach(function (d) {
        if (!world.npcs[d.id].alive) return;
        addMemory(world, d.id, {
          event: 'failed_rescue', subject: 'player', victim: id, importance: 72,
          source: '聽聞', credibility: 0.7, distortion: 0,
          text: rumorText('failed_rescue', 0, id)
        });
      });
    }
    applyDeathWorld(world, id);
  }

  function addMemoryAllAlive(world, mem) {
    NPCS.forEach(function (d) {
      if (world.npcs[d.id].alive) addMemory(world, d.id, clone(mem));
    });
  }

  function applyDeathWorld(world, id) {
    var def = npcDef(id);
    if (def.shop && world.shops[def.shop]) {
      world.shops[def.shop].open = false;
      world.shops[def.shop].notice = def.name + '不在了，本店暫停營業。';
      if (def.shop === 'bakery') world.shops.bakery.price = CONFIG.breadPriceClosed;
    }
    if (id === 'priest') {
      world.shops.church.notice = '白瓷不在，教堂暫時無法主持復活。';
      world.shops.church.open = world.npcs.medium.alive ? false : false;
    }
    if (id === 'medium') {
      world.shops.seance.open = false;
      world.shops.seance.notice = '紫苑不在，招魂小屋關閉。';
    }
    if (!world.npcs.priest.alive && !world.npcs.medium.alive) {
      world.shops.church.donation = true;
      world.shops.church.open = true;
      world.shops.church.notice = '神父與招魂師皆不在。請使用自助捐獻箱。';
    }
    NPCS.forEach(function (d) {
      if (d.id === id || !world.npcs[d.id].alive) return;
      if (hasTag(world, d.id, id, '家人') || hasTag(world, d.id, id, '朋友') || getAff(world, d.id, id) >= 40) {
        world.mourning[d.id] = 3;
        world.npcs[d.id].mood = clamp(world.npcs[d.id].mood - 25, 0, 100);
      }
      if (hasTag(world, d.id, id, '死對頭')) {
        world.npcs[d.id].mood = clamp(world.npcs[d.id].mood + 6, 0, 100);
        if (def.shop === 'bakery' && d.shop === 'stall') {
          world.usurper = d.id;
          world.shops.bakery.open = true;
          world.shops.bakery.owner = d.id;
          world.shops.bakery.notice = d.name + '暫時接手了店面。';
          world.shops.bakery.price = CONFIG.breadPrice + 2;
          logEvent(world, d.name + '趁勢接手了' + def.name + '的店面。');
        } else if (!world.shops.stall.open || world.shops.stall.owner === id) {
          world.shops.stall.open = true;
          world.shops.stall.owner = d.id;
          logEvent(world, d.name + '在廣場開了自己的攤位。');
        }
      }
    });
    if (!world.funeralDone[id]) {
      world.funeralDone[id] = world.day;
      logEvent(world, '親友為' + npcName(id) + '舉行了小型葬禮。');
    }
  }

  function canResurrect(world, id) {
    var heart = world.sugarHearts[id];
    if (!heart) return { ok: false, text: '沒有糖心，無法復活。' };
    if (heart.where === 'forest') return { ok: false, text: '糖心還在森林裡，下次遠征要先撿回來。' };
    if (heart.where !== 'player') return { ok: false, text: '糖心不在身上。' };
    return { ok: true, heart: heart };
  }

  function resurrectNpc(world, id, method, outcome) {
    var npc = world.npcs[id];
    if (!npc || npc.alive) return { ok: false, text: '對方並未死去。' };
    var check = canResurrect(world, id);
    if (!check.ok) return check;
    var heart = check.heart;
    outcome = outcome || 'success';
    if (outcome === 'fail') {
      heart.cracks = Math.min(CONFIG.maxCracks, (heart.cracks || 0) + 1);
      npc.cracks = heart.cracks;
      logEvent(world, '招魂失敗，' + npc.name + '的糖心多了一道裂痕。');
      return { ok: false, text: '儀式失敗，糖心多了一道裂痕。糖心仍在。', cracks: heart.cracks };
    }
    npc.alive = true;
    npc.hp = npc.maxHp;
    npc.mood = outcome === 'great' ? 80 : 55;
    var home = MapMod.locationPoint(npcDef(id).home);
    npc.x = home.x; npc.y = home.y; npc.loc = npcDef(id).home;
    if (outcome === 'great') npc.quirks.push('小小的勇氣');
    if (outcome === 'disaster') {
      var quirks = ['半夜唱歌', '口吻改變', '突然親近原本討厭的人'];
      var rng = rngOf(world);
      var q = rng.pick(quirks);
      saveRng(world, rng);
      npc.quirks.push(q);
      if (q === '突然親近原本討厭的人') {
        NPCS.forEach(function (d) {
          if (hasTag(world, id, d.id, '死對頭')) addAff(world, id, d.id, 50);
        });
      }
    }
    delete world.sugarHearts[id];
    restoreWorldAfterRevive(world, id, method);
    logEvent(world, npc.name + '復活了（' + method + '，' + outcome + '）。');
    return { ok: true, text: npc.name + '醒過來了。他記得發生過的事。' };
  }

  function restoreWorldAfterRevive(world, id, method) {
    var def = npcDef(id);
    if (def.shop && world.shops[def.shop]) {
      world.shops[def.shop].open = true;
      world.shops[def.shop].owner = id;
      world.shops[def.shop].notice = '';
      if (def.shop === 'bakery') world.shops.bakery.price = CONFIG.breadPrice;
    }
    if (id === 'priest') {
      world.shops.church.open = true;
      world.shops.church.donation = !world.npcs.medium.alive ? world.shops.church.donation : false;
      if (world.npcs.priest.alive) world.shops.church.donation = false;
      world.shops.church.notice = '';
    }
    if (id === 'medium') {
      world.shops.seance.open = true;
      world.shops.seance.notice = '';
      if (world.npcs.priest.alive) world.shops.church.donation = false;
    }
    if (world.usurper && def.shop === 'bakery') {
      var rival = world.usurper;
      addAff(world, id, rival, -18);
      addAff(world, rival, id, -12);
      addMemory(world, id, {
        event: 'usurp', subject: rival, importance: 68, source: '親眼看到',
        credibility: 1, distortion: 0, text: npcName(rival) + '在自己死後佔了店面'
      });
      logEvent(world, npcName(id) + '復活後與佔了位子的' + npcName(rival) + '起了衝突。');
      world.usurper = null;
      world.shops.stall.owner = 'rival';
    }
    NPCS.forEach(function (d) {
      if (!world.npcs[d.id].alive) return;
      if (world.mourning[d.id]) world.mourning[d.id] = 0;
    });
    var saviorMem = (world.memories[id] || []).filter(function (m) { return m.event === 'rescued'; })[0];
    var failMem = (world.memories[id] || []).filter(function (m) { return m.event === 'failed_rescue' || m.event === 'abandon'; })[0];
    if (saviorMem) addAff(world, id, saviorMem.subject, 12);
    if (failMem) addAff(world, id, 'player', -10);
    addAff(world, id, 'player', method === 'seance' || method === 'church' || method === 'donation' ? 6 : 0);
  }

  function requestChurchRevive(world, id) {
    var priestAlive = world.npcs.priest.alive;
    var donation = !priestAlive && !world.npcs.medium.alive;
    if (!priestAlive && !donation) return { ok: false, text: '白瓷不在，無法主持教堂復活。' };
    var check = canResurrect(world, id);
    if (!check.ok) return check;
    var cost = CONFIG.churchCrystals + (check.heart.cracks || 0) * 4 + (donation ? 10 : 0);
    if (donation) cost = CONFIG.donationCrystals + (check.heart.cracks || 0) * 4;
    if (world.player.crystals < cost) return { ok: false, text: '水晶不足，需要 ' + cost + '。' };
    world.player.crystals -= cost;
    world.pendingChurch[id] = CONFIG.churchWaitDays;
    logEvent(world, (donation ? '自助捐獻箱' : '白瓷') + '收下水晶，將在一天後為' + npcName(id) + '復活。');
    return { ok: true, text: '儀式已開始，請等待一天。花費水晶 ' + cost + '。' };
  }

  function finishChurchRevive(world, id) {
    resurrectNpc(world, id, world.shops.church.donation ? 'donation' : 'church', 'success');
  }

  function startSeance(world, id) {
    if (!world.npcs.medium.alive) return { ok: false, text: '紫苑不在，無法招魂。' };
    var check = canResurrect(world, id);
    if (!check.ok) return check;
    var cost = CONFIG.seanceMaterials + (check.heart.cracks || 0);
    if (world.player.materials < cost) return { ok: false, text: '素材不足，需要 ' + cost + '。' };
    world.player.materials -= cost;
    world.seance = { npcId: id, t: 0, hits: 0, misses: 0, node: 0, done: false };
    return { ok: true, text: '招魂儀式開始。跟著節奏點亮光點。', cost: cost };
  }

  function seanceHit(world, good) {
    if (!world.seance || world.seance.done) return;
    if (good) world.seance.hits += 1;
    else world.seance.misses += 1;
    world.seance.node += 1;
    if (world.seance.node >= CONFIG.seanceNodes) return finishSeance(world);
  }

  function finishSeance(world) {
    var s = world.seance;
    if (!s) return { ok: false, text: '沒有進行中的儀式。' };
    s.done = true;
    var hits = s.hits;
    var outcome = 'fail';
    if (hits >= 8) outcome = 'great';
    else if (hits >= 6) outcome = 'success';
    else if (hits >= 3) outcome = 'fail';
    else outcome = 'disaster';
    var id = s.npcId;
    world.seance = null;
    if (outcome === 'fail') return resurrectNpc(world, id, 'seance', 'fail');
    return resurrectNpc(world, id, 'seance', outcome);
  }

  function forceKillForTest(world, id) {
    var heartWhere = 'player';
    killNpc(world, id, 'expedition', 'player');
    world.sugarHearts[id] = { npcId: id, cracks: 0, where: heartWhere };
  }

  function serialize(world) {
    var copy = clone(world);
    copy.bubbles = [];
    return copy;
  }

  function deserialize(data) {
    var world = clone(data);
    world.bubbles = world.bubbles || [];
    world.why = world.why || [];
    world.log = world.log || [];
    return world;
  }

  function snapshot(world) {
    return JSON.stringify({
      seed: world.seed,
      rngState: world.rngState,
      day: world.day,
      period: world.period,
      affinity: world.affinity,
      memories: world.memories,
      shops: world.shops,
      alive: NPCS.map(function (d) { return [d.id, world.npcs[d.id].alive, world.npcs[d.id].mood]; }),
      hearts: world.sugarHearts,
      usurper: world.usurper,
      logLen: world.log.length
    });
  }

  function simulateDays(world, days, onPeriod) {
    var target = world.day + days;
    var guard = 0;
    while (world.day < target && guard++ < days * 8) {
      NPCS.forEach(function (def) {
        var npc = world.npcs[def.id];
        if (!npc.alive) return;
        var pt = MapMod.locationPoint(npc.dest);
        npc.x = pt.x; npc.y = pt.y; npc.loc = npc.dest; npc.path = [];
      });
      if (onPeriod) onPeriod(world);
      advancePeriod(world);
    }
    NPCS.forEach(function (def) {
      var npc = world.npcs[def.id];
      if (!npc.alive) return;
      var pt = MapMod.locationPoint(npc.dest);
      npc.x = pt.x; npc.y = pt.y; npc.loc = npc.dest; npc.path = [];
    });
    return world;
  }

  function anyoneStuck(world) {
    var stuck = [];
    NPCS.forEach(function (def) {
      var npc = world.npcs[def.id];
      if (!npc.alive) return;
      var pt = MapMod.locationPoint(npc.dest);
      if (MapMod.dist(npc, pt) > 20) stuck.push(def.id);
    });
    return stuck;
  }

  var api = {
    createWorld: createWorld,
    tickTown: tickTown,
    movePlayer: movePlayer,
    advancePeriod: advancePeriod,
    nearestNpc: nearestNpc,
    talk: talk,
    buyBread: buyBread,
    stealBread: stealBread,
    sleepUntilMorning: sleepUntilMorning,
    startExpedition: startExpedition,
    tickExpedition: tickExpedition,
    retreatExpedition: retreatExpedition,
    killNpc: killNpc,
    forceKillForTest: forceKillForTest,
    requestChurchRevive: requestChurchRevive,
    startSeance: startSeance,
    seanceHit: seanceHit,
    finishSeance: finishSeance,
    resurrectNpc: resurrectNpc,
    serialize: serialize,
    deserialize: deserialize,
    snapshot: snapshot,
    simulateDays: simulateDays,
    anyoneStuck: anyoneStuck,
    getAff: getAff,
    addMemory: addMemory,
    applySchedules: applySchedules,
    npcName: npcName,
    attitudeWord: attitudeWord
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CandyLifeEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
