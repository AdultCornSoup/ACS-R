(function (root) {
  'use strict';

  var Cfg = root.CandyLifeConfig;
  var MapMod = root.CandyLifeMap;
  var Engine = root.CandyLifeEngine;
  var CONFIG = Cfg.CONFIG;
  var ASSETS = root.NPC_LIFE_ASSETS || {};

  var canvas, ctx, world;
  var keys = {};
  var images = {};
  var palettes = {};
  var sheets = {};
  var cam = { x: 0, y: 0 };
  var ui = {
    panel: null, talkNpc: null, toast: '', toastT: 0,
    invitePick: [], seancePulse: 0, bgmOn: false, audio: null
  };
  var lastTs = 0;
  var touch = { active: false, dx: 0, dy: 0, id: null };

  function $(id) { return document.getElementById(id); }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }

  function recolorSheet(img, palImg, hueShift) {
    var c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    var g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    var data = g.getImageData(0, 0, c.width, c.height);
    var pc = document.createElement('canvas');
    pc.width = palImg.width; pc.height = palImg.height;
    var pg = pc.getContext('2d');
    pg.drawImage(palImg, 0, 0);
    var pal = pg.getImageData(0, 0, pc.width, 1).data;
    var out = data.data;
    for (var i = 0; i < out.length; i += 4) {
      var a = out[i + 3];
      if (a < 8) continue;
      var idx = out[i];
      var pr = pal[idx * 4], pgv = pal[idx * 4 + 1], pb = pal[idx * 4 + 2], pa = pal[idx * 4 + 3];
      if (hueShift) {
        var hsl = rgbToHsl(pr, pgv, pb);
        var isCream = hsl.l > 0.82 && hsl.s < 0.28;
        var isDark = hsl.l < 0.22;
        var isPink = hsl.s > 0.18 && (hsl.h < 0.08 || hsl.h > 0.90 || (hsl.h > 0.88));
        if (!isCream && !isDark && (isPink || hsl.s > 0.15)) {
          hsl.h = hueShift.h;
          hsl.s = Math.min(1, hsl.s * 0.55 + hueShift.s * 0.7);
          var rgb = hslToRgb(hsl.h, hsl.s, hsl.l);
          pr = rgb[0]; pgv = rgb[1]; pb = rgb[2];
        }
      }
      out[i] = pr; out[i + 1] = pgv; out[i + 2] = pb; out[i + 3] = Math.min(a, pa || 255);
    }
    g.putImageData(data, 0, 0);
    return c;
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return { h: h, s: s, l: l };
  }
  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }
  function hslToRgb(h, s, l) {
    var r, g, b;
    if (s === 0) r = g = b = l;
    else {
      var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      var p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  function asset(name, fallback) {
    return ASSETS[name] || fallback;
  }

  async function loadAll() {
    var base = '../../';
    images.map = await loadImage(asset('map', base + 'ro-survivors-frontend-2026-12-02/assets/maps/prontera_plaza/minimap.png'));
    images.grove = await loadImage(asset('grove', base + 'assets-src/mooncake/mooncake_scene.webp'));
    var noahImg = await loadImage(asset('noah', base + 'ro-survivors-frontend-2026-12-02/assets/parts/body_noah_bag_m.png'));
    var noahPal = await loadImage(asset('noahPal', base + 'ro-survivors-frontend-2026-12-02/assets/parts/body_noah_bag_m.pal.png'));
    var bodyImg = await loadImage(asset('body', base + 'ro-survivors-frontend-2026-12-02/assets/parts/body_noah_m.png'));
    var bodyPal = await loadImage(asset('bodyPal', base + 'ro-survivors-frontend-2026-12-02/assets/parts/body_noah_m.pal.png'));
    images.lili = await loadImage(asset('lili', base + 'ro-survivors-frontend-2026-12-02/assets/sprites/npc_lili.png'));
    images.erdiWalk = await loadImage(asset('erdiWalk', base + 'ro-survivors-frontend-2026-12-02/assets/sprites/erdi_pet.png'));
    images.erdiLie = await loadImage(asset('erdiLie', base + 'ro-survivors-frontend-2026-12-02/assets/sprites/npc_erdi.png'));
    images.mooncake = await loadImage(asset('mooncake', base + 'ro-survivors-frontend-2026-12-02/assets/sprites/mooncake.png'));
    sheets.noah = { img: recolorSheet(noahImg, noahPal), json: await loadJson(asset('noahJson', base + 'ro-survivors-frontend-2026-12-02/assets/parts/body_noah_bag_m.json')) };
    sheets.bodyBase = { img: bodyImg, pal: bodyPal, json: await loadJson(asset('bodyJson', base + 'ro-survivors-frontend-2026-12-02/assets/parts/body_noah_m.json')) };
    sheets.lili = { img: images.lili, json: await loadJson(asset('liliJson', base + 'ro-survivors-frontend-2026-12-02/assets/sprites/npc_lili.json')) };
    sheets.erdiWalk = { img: images.erdiWalk, json: await loadJson(asset('erdiWalkJson', base + 'ro-survivors-frontend-2026-12-02/assets/sprites/erdi_pet.json')) };
    sheets.erdiLie = { img: images.erdiLie, json: await loadJson(asset('erdiLieJson', base + 'ro-survivors-frontend-2026-12-02/assets/sprites/npc_erdi.json')) };
    sheets.mooncake = { img: images.mooncake, json: await loadJson(asset('mooncakeJson', base + 'ro-survivors-frontend-2026-12-02/assets/sprites/mooncake.json')) };
    Cfg.NPCS.forEach(function (n) {
      if (n.palette) {
        var p = Cfg.PALETTES[n.palette];
        sheets[n.id] = { img: recolorSheet(bodyImg, bodyPal, { h: p.h / 360, s: p.s }), json: sheets.bodyBase.json, parts: true };
      }
    });
    sheets.player = sheets.noah;
    sheets.player.parts = true;
  }

  async function loadJson(src) {
    if (typeof src === 'object') return src;
    if (String(src).indexOf('data:') === 0) {
      var raw = atob(String(src).split(',')[1]);
      return JSON.parse(raw);
    }
    var res = await fetch(src);
    return res.json();
  }

  function frameOf(sheet, action, dir, t) {
    var act = sheet.json.actions[action] || sheet.json.actions.idle || sheet.json.actions.walk;
    if (!act) return sheet.json.frames[0];
    var dirs = act.dirs[dir] || act.dirs[0];
    var delay = act.delay || 100;
    var idx = Math.floor(t / delay) % dirs.length;
    var cell = dirs[idx];
    var fi = Array.isArray(cell) ? cell[0] : cell;
    return sheet.json.frames[fi];
  }

  function drawSprite(sheet, x, y, action, dir, t, scale) {
    if (!sheet) return;
    var fr = frameOf(sheet, action, dir, t);
    var sx = fr[0], sy = fr[1], sw = fr[2], sh = fr[3], ax = fr[4], ay = fr[5];
    scale = scale || 1.6;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet.img, sx, sy, sw, sh, x - ax * scale, y - ay * scale, sw * scale, sh * scale);
  }

  function worldToScreen(x, y) {
    return { x: x * CONFIG.mapScale - cam.x, y: y * CONFIG.mapScale - cam.y };
  }

  function resize() {
    var wrap = $('stage');
    canvas.width = wrap.clientWidth;
    canvas.height = wrap.clientHeight;
  }

  function drawTown(t) {
    var scale = CONFIG.mapScale;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(images.map, 0, 0, 512, 512, -cam.x, -cam.y, 512 * scale, 512 * scale);

    var tint = CONFIG.tints[['morning', 'afternoon', 'evening', 'night'][world.period]];
    ctx.fillStyle = tint.color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    var lights = [
      [256, 140], [220, 250], [292, 250], [256, 400], [180, 200], [340, 200], [150, 256], [330, 340]
    ];
    var nLights = world.period >= 2 ? tint.lights : 0;
    if (world.period === 3) nLights = 3;
    for (var i = 0; i < nLights; i++) {
      var lp = worldToScreen(lights[i][0], lights[i][1]);
      var grd = ctx.createRadialGradient(lp.x, lp.y, 4, lp.x, lp.y, 46);
      grd.addColorStop(0, 'rgba(255, 220, 140, 0.45)');
      grd.addColorStop(1, 'rgba(255, 220, 140, 0)');
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(lp.x, lp.y, 46, 0, Math.PI * 2); ctx.fill();
    }

    Object.keys(Cfg.LOCATIONS).forEach(function (k) {
      var loc = Cfg.LOCATIONS[k];
      if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'south_gate', 'north_gate'].indexOf(k) < 0) return;
      var p = worldToScreen(loc.x, loc.y - 18);
      ctx.fillStyle = 'rgba(91,58,99,0.75)';
      ctx.font = '12px sans-serif';
      ctx.fillText(loc.name, p.x - 24, p.y);
    });

    if (!world.shops.bakery.open) {
      var bp = worldToScreen(198, 160);
      ctx.fillStyle = '#fff8f3';
      ctx.fillRect(bp.x - 40, bp.y - 10, 90, 18);
      ctx.fillStyle = '#a54d68';
      ctx.fillText('暫停營業', bp.x - 28, bp.y + 3);
    }

    var actors = [{ kind: 'player', x: world.player.x, y: world.player.y, dir: world.player.dir, moving: world.player.moving }];
    Cfg.NPCS.forEach(function (def) {
      var n = world.npcs[def.id];
      if (!n.alive) return;
      actors.push({ kind: def.id, x: n.x, y: n.y, dir: n.dir, moving: n.moving, lying: n.lying, npc: n });
    });
    actors.sort(function (a, b) { return a.y - b.y; });
    actors.forEach(function (a) {
      var p = worldToScreen(a.x, a.y);
      if (a.kind === 'player') {
        drawSprite(sheets.player, p.x, p.y, a.moving ? 'walk' : 'idle', a.dir, t, 1.7);
        label(p, '諾亞');
      } else if (a.kind === 'lili') {
        drawSprite(sheets.lili, p.x, p.y, 'idle', a.dir, t, 1.15);
        label(p, '力力');
      } else if (a.kind === 'erdi') {
        if (a.lying && !a.moving) drawSprite(sheets.erdiLie, p.x, p.y, 'idle', 0, t, 1.05);
        else drawSprite(sheets.erdiWalk, p.x, p.y, a.moving ? 'walk' : 'idle', a.dir, t, 1.5);
        label(p, '兔二弟');
      } else {
        drawSprite(sheets[a.kind], p.x, p.y, a.moving ? 'walk' : 'idle', a.dir, t, 1.55);
        label(p, a.npc.name);
      }
    });

    world.bubbles.forEach(function (b) {
      var n = world.npcs[b.id];
      if (!n) return;
      var p = worldToScreen(n.x, n.y - 28);
      ctx.fillStyle = 'rgba(255,251,248,0.92)';
      ctx.strokeStyle = '#a77bbd';
      roundRect(p.x - 54, p.y - 28, 108, 32, 8);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5b3a63';
      ctx.font = '12px sans-serif';
      ctx.fillText((b.emoji || '') + ' ' + (b.text || ''), p.x - 48, p.y - 8);
    });
  }

  function label(p, text) {
    ctx.fillStyle = 'rgba(255,251,248,0.8)';
    ctx.fillRect(p.x - 22, p.y + 4, 44, 14);
    ctx.fillStyle = '#5b3a63';
    ctx.font = '11px sans-serif';
    ctx.fillText(text, p.x - 18, p.y + 15);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawExpedition(t) {
    var exp = world.expedition;
    ctx.drawImage(images.grove, 0, 0, 1254, 1254, 0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(40,30,70,0.18)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    (exp.enemies || []).forEach(function (e) {
      if (!e.alive) return;
      drawSprite(sheets.mooncake, e.x, e.y, 'walk', 0, t, 1.3);
    });
    (exp.hearts || []).forEach(function (h) {
      if (h.taken) return;
      ctx.fillStyle = '#e2649a';
      ctx.beginPath(); ctx.arc(h.x, h.y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText('糖心', h.x - 12, h.y - 12);
    });
    exp.units.forEach(function (u) {
      if (!u.alive) return;
      var sheet = u.id === 'player' ? sheets.player : (u.id === 'lili' ? sheets.lili : (u.id === 'erdi' ? sheets.erdiWalk : sheets[u.id]));
      var act = u.downed ? 'idle' : 'walk';
      drawSprite(sheet, u.x, u.y, act, 0, t, u.id === 'lili' ? 1.1 : 1.5);
      ctx.fillStyle = '#fff';
      ctx.fillText(Engine.npcName(u.id) + (u.downed ? '（倒地）' : ''), u.x - 20, u.y + 16);
      ctx.fillStyle = '#e86694';
      ctx.fillRect(u.x - 16, u.y - 40, 32 * (u.hp / u.maxHp), 4);
    });
    ctx.fillStyle = '#fffbf8';
    ctx.font = '16px sans-serif';
    ctx.fillText('月糖森林  ' + Math.ceil(CONFIG.expeditionSeconds - exp.t) + ' 秒  擊倒 ' + exp.kills + '/' + CONFIG.expeditionKillQuota, 16, 28);
  }

  function drawSeance() {
    ctx.fillStyle = 'rgba(40, 20, 60, 0.72)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    var s = world.seance;
    if (!s) return;
    ctx.fillStyle = '#fffbf8';
    ctx.font = '18px sans-serif';
    ctx.fillText('招魂儀式　剩餘 ' + Math.ceil(CONFIG.seanceSeconds - s.t) + ' 秒', 20, 36);
    for (var i = 0; i < 8; i++) {
      var ang = (Math.PI * 2 * i) / 8 - Math.PI / 2;
      var x = canvas.width / 2 + Math.cos(ang) * 110;
      var y = canvas.height / 2 + Math.sin(ang) * 110;
      var active = i === (s.node % 8);
      ctx.beginPath();
      ctx.arc(x, y, active ? 18 : 12, 0, Math.PI * 2);
      ctx.fillStyle = active ? '#f2c879' : '#cfb0f2';
      ctx.fill();
    }
  }

  function updateHud() {
    $('hud-day').textContent = '第' + world.day + '天　' + CONFIG.periods[world.period];
    $('hud-res').textContent = '金幣 ' + world.player.gold + '　水晶 ' + world.player.crystals + '　素材 ' + world.player.materials + '　麵包 ' + world.player.bread;
    $('btn-pause').textContent = world.paused ? '繼續' : '暫停';
    $('btn-speed').textContent = world.speed === 3 ? '3倍' : '1倍';
  }

  function toast(text) {
    ui.toast = text; ui.toastT = 3.5;
    $('toast').textContent = text;
    $('toast').style.display = 'block';
  }

  function openPanel(name) {
    ui.panel = name;
    ['panel-talk', 'panel-news', 'panel-char', 'panel-obs', 'panel-sys', 'panel-exp'].forEach(function (id) {
      $(id).style.display = 'none';
    });
    if (name) $(name).style.display = 'block';
  }

  function refreshTalk() {
    var n = world.npcs[ui.talkNpc];
    if (!n) return;
    $('talk-name').textContent = n.name + '　' + Cfg.NPCS.filter(function (d) { return d.id === n.id; })[0].role;
    $('talk-text').textContent = '想做什麼？';
  }

  function doTalk(action) {
    if (!ui.talkNpc) return;
    if (action === 'invite') {
      if (ui.invitePick.indexOf(ui.talkNpc) < 0) ui.invitePick.push(ui.talkNpc);
      var r = Engine.talk(world, ui.talkNpc, 'invite');
      $('talk-text').textContent = r.text;
      toast(r.ok ? '已邀請 ' + world.npcs[ui.talkNpc].name : r.text);
      return;
    }
    var res = Engine.talk(world, ui.talkNpc, action);
    $('talk-text').textContent = res.text;
  }

  function renderNews() {
    var paper = world.todayPaper || ['【糖果日報】今天還沒出刊。昨天的事會在早晨整理。'];
    $('news-body').innerHTML = paper.map(function (l) { return '<p>' + l + '</p>'; }).join('');
  }

  function renderChars() {
    var html = '';
    Cfg.NPCS.forEach(function (def) {
      var n = world.npcs[def.id];
      var k = world.player.known[def.id];
      html += '<div class="card"><b>' + def.name + '</b>　' + (n.alive ? '在鎮上' : '已故');
      if (!k.met) html += '<div>尚未認識</div></div>';
      else {
        html += '<div>心情：' + (k.mood ? n.mood : '？') + '</div>';
        html += '<div>對你：' + (k.attitude ? Engine.attitudeWord(Engine.getAff(world, def.id, 'player')) : '？') + '</div>';
        var friends = [];
        Cfg.NPCS.forEach(function (o) {
          if (o.id === def.id) return;
          if (Engine.getAff(world, def.id, o.id) >= 40) friends.push(o.name);
        });
        html += '<div>要好：' + (friends.join('、') || '尚不清楚') + '</div>';
        html += '<div>已知：' + ((k.facts || []).slice(-3).join('；') || '無') + '</div></div>';
      }
    });
    $('char-body').innerHTML = html;
  }

  function renderObs() {
    var html = '<p>種子 ' + world.seed + '　RNG ' + world.rngState + '</p>';
    html += '<h3>好感（單向）</h3><div class="obs-grid">';
    Cfg.NPCS.forEach(function (a) {
      html += '<div>' + a.name + '→玩家 ' + Engine.getAff(world, a.id, 'player') + '</div>';
      Cfg.NPCS.forEach(function (b) {
        if (a.id === b.id) return;
        html += '<div>' + a.name + '→' + b.name + ' ' + Engine.getAff(world, a.id, b.id) + '</div>';
      });
    });
    html += '</div><h3>記憶與傳聞</h3>';
    Cfg.NPCS.forEach(function (def) {
      html += '<div class="card"><b>' + def.name + '</b> ' + (world.npcs[def.id].alive ? '' : '（已故）');
      (world.memories[def.id] || []).forEach(function (m) {
        html += '<div>D' + m.day + ' [' + m.source + '] 變形' + m.distortion + ' 信' + Math.round(m.credibility * 100) + '%　' + m.text + '</div>';
      });
      html += '</div>';
    });
    html += '<h3>為什麼</h3>';
    world.why.slice(-20).reverse().forEach(function (w, i) {
      html += '<details><summary>' + Engine.npcName(w.actor) + '：' + w.action + '</summary><ul>';
      (w.reasons || []).forEach(function (r) { html += '<li>' + r.type + '：' + r.detail + '</li>'; });
      html += '</ul></details>';
    });
    html += '<h3>日誌</h3>';
    world.log.slice(-30).forEach(function (e) {
      html += '<div>D' + e.day + ' ' + CONFIG.periods[e.period] + '　' + e.text + '</div>';
    });
    $('obs-body').innerHTML = html;
  }

  function saveGame() {
    localStorage.setItem(CONFIG.savePrefix + 'save', JSON.stringify(Engine.serialize(world)));
    toast('已存檔。');
  }
  function loadGame() {
    var raw = localStorage.getItem(CONFIG.savePrefix + 'save');
    if (!raw) { toast('沒有存檔。'); return; }
    world = Engine.deserialize(JSON.parse(raw));
    toast('已讀檔。');
  }
  function restartGame() {
    world = Engine.createWorld(CONFIG.seedDefault);
    ui.invitePick = [];
    toast('重新開始。');
  }

  function tryInteract() {
    if (world.expedition || world.seance) return;
    var home = MapMod.locationPoint('h4');
    if (MapMod.dist(world.player, home) < 30) {
      var s = Engine.sleepUntilMorning(world);
      toast(s.text);
      return;
    }
    var bakery = MapMod.locationPoint('bakery');
    var stall = MapMod.locationPoint('stall');
    if (MapMod.dist(world.player, bakery) < 30 || MapMod.dist(world.player, stall) < 30) {
      openPanel('panel-talk');
      ui.talkNpc = world.shops.bakery.open ? 'baker' : (world.shops.stall.owner || 'rival');
      $('talk-name').textContent = '店舖';
      $('talk-text').textContent = world.shops.bakery.open ? '麵包店開著。可以買或偷。' : (world.shops.bakery.notice || '店關了，攤位還在。');
      return;
    }
    var church = MapMod.locationPoint('church');
    var seance = MapMod.locationPoint('seance');
    var dead = Cfg.NPCS.map(function (d) { return d.id; }).filter(function (id) { return !world.npcs[id].alive; });
    if (MapMod.dist(world.player, church) < 32 && dead.length) {
      var id = dead[0];
      var r = Engine.requestChurchRevive(world, id);
      toast(r.text);
      return;
    }
    if (MapMod.dist(world.player, seance) < 32 && dead.length) {
      var r2 = Engine.startSeance(world, dead[0]);
      toast(r2.text);
      return;
    }
    var n = Engine.nearestNpc(world, 34);
    if (n) {
      ui.talkNpc = n.id;
      openPanel('panel-talk');
      refreshTalk();
      return;
    }
    var gate = MapMod.locationPoint('south_gate');
    if (MapMod.dist(world.player, gate) < 30) {
      openPanel('panel-exp');
      $('exp-text').textContent = '從南門出發。已邀請：' + (ui.invitePick.map(function (id) { return world.npcs[id].name; }).join('、') || '無');
    }
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    var t = ts;

    if (world.seance) {
      world.seance.t += dt;
      ui.seancePulse += dt;
      if (world.seance.t >= CONFIG.seanceSeconds) {
        var fin = Engine.finishSeance(world);
        toast(fin.text);
      }
    } else if (world.expedition) {
      Engine.tickExpedition(world, dt);
    } else {
      var dx = 0, dy = 0;
      if (keys.ArrowLeft || keys.a || keys.A) dx -= 1;
      if (keys.ArrowRight || keys.d || keys.D) dx += 1;
      if (keys.ArrowUp || keys.w || keys.W) dy -= 1;
      if (keys.ArrowDown || keys.s || keys.S) dy += 1;
      if (touch.active) { dx += touch.dx; dy += touch.dy; }
      Engine.movePlayer(world, dx, dy, dt);
      Engine.tickTown(world, dt);
    }

    cam.x = world.player.x * CONFIG.mapScale - canvas.width / 2;
    cam.y = world.player.y * CONFIG.mapScale - canvas.height / 2;
    cam.x = Math.max(0, Math.min(CONFIG.worldSize - canvas.width, cam.x));
    cam.y = Math.max(0, Math.min(CONFIG.worldSize - canvas.height, cam.y));

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (world.expedition) drawExpedition(t);
    else drawTown(t);
    if (world.seance) drawSeance();

    if (ui.toastT > 0) {
      ui.toastT -= dt;
      if (ui.toastT <= 0) $('toast').style.display = 'none';
    }
    updateHud();
    requestAnimationFrame(loop);
  }

  function bind() {
    window.addEventListener('keydown', function (e) {
      keys[e.key] = true;
      if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') tryInteract();
      if (e.key === 'Escape') openPanel(null);
    });
    window.addEventListener('keyup', function (e) { keys[e.key] = false; });
    canvas.addEventListener('click', function (ev) {
      if (world.seance) {
        var rect = canvas.getBoundingClientRect();
        var x = ev.clientX - rect.left, y = ev.clientY - rect.top;
        var hit = false;
        for (var i = 0; i < 8; i++) {
          var ang = (Math.PI * 2 * i) / 8 - Math.PI / 2;
          var nx = canvas.width / 2 + Math.cos(ang) * 110;
          var ny = canvas.height / 2 + Math.sin(ang) * 110;
          if ((x - nx) * (x - nx) + (y - ny) * (y - ny) < 22 * 22) {
            Engine.seanceHit(world, i === (world.seance.node % 8));
            hit = true;
            if (!world.seance) toast('儀式結束。');
            break;
          }
        }
        if (!hit) Engine.seanceHit(world, false);
        return;
      }
      tryInteract();
    });
    $('btn-pause').onclick = function () { world.paused = !world.paused; };
    $('btn-speed').onclick = function () { world.speed = world.speed === 3 ? 1 : 3; };
    $('btn-skip').onclick = function () { Engine.advancePeriod(world); toast('跳到' + CONFIG.periods[world.period]); };
    $('btn-bgm').onclick = function () {
      ui.bgmOn = !ui.bgmOn;
      if (!ui.audio) {
        ui.audio = new Audio(asset('bgm', '../../ro-survivors-frontend-2026-12-02/assets/bgm/candy_plaza.mp3'));
        ui.audio.loop = true;
      }
      if (ui.bgmOn) ui.audio.play(); else ui.audio.pause();
      $('btn-bgm').textContent = ui.bgmOn ? '音樂：開' : '音樂：關';
    };
    $('btn-news').onclick = function () { renderNews(); openPanel('panel-news'); };
    $('btn-char').onclick = function () { renderChars(); openPanel('panel-char'); };
    $('btn-obs').onclick = function () { renderObs(); openPanel('panel-obs'); };
    $('btn-sys').onclick = function () { openPanel('panel-sys'); };
    $('btn-save').onclick = saveGame;
    $('btn-load').onclick = loadGame;
    $('btn-restart').onclick = restartGame;
    $('btn-close').onclick = function () { openPanel(null); };
    document.querySelectorAll('[data-talk]').forEach(function (btn) {
      btn.onclick = function () { doTalk(btn.getAttribute('data-talk')); };
    });
    $('btn-buy').onclick = function () { toast(Engine.buyBread(world).text); };
    $('btn-steal').onclick = function () { toast(Engine.stealBread(world).text); };
    $('btn-goexp').onclick = function () {
      var r = Engine.startExpedition(world, ui.invitePick.slice(0, 2));
      toast(r.text);
      if (r.ok) { ui.invitePick = []; openPanel(null); }
    };
    $('btn-retreat').onclick = function () { Engine.retreatExpedition(world); toast('撤退回鎮。'); };
    $('btn-interact').onclick = tryInteract;

    var stick = $('stick');
    function stickPos(ev) {
      var t = ev.touches ? ev.touches[0] : ev;
      var r = stick.getBoundingClientRect();
      var x = (t.clientX - r.left) / r.width * 2 - 1;
      var y = (t.clientY - r.top) / r.height * 2 - 1;
      var l = Math.sqrt(x * x + y * y) || 1;
      touch.dx = x / Math.max(1, l); touch.dy = y / Math.max(1, l);
      touch.active = true;
    }
    stick.addEventListener('pointerdown', function (e) { stick.setPointerCapture(e.pointerId); stickPos(e); });
    stick.addEventListener('pointermove', function (e) { if (touch.active) stickPos(e); });
    stick.addEventListener('pointerup', function () { touch.active = false; touch.dx = 0; touch.dy = 0; });
    window.addEventListener('resize', resize);
  }

  async function boot() {
    canvas = $('game');
    ctx = canvas.getContext('2d');
    resize();
    await loadAll();
    world = Engine.createWorld(CONFIG.seedDefault);
    bind();
    requestAnimationFrame(loop);
    root.NPCLife = {
      getWorld: function () { return world; },
      engine: Engine,
      steal: function () { return Engine.stealBread(world); },
      skipPeriod: function () { Engine.advancePeriod(world); },
      skipDays: function (n) { Engine.simulateDays(world, n); },
      talk: function (id, act) { return Engine.talk(world, id, act); },
      invite: function (ids) { ui.invitePick = ids.slice(); },
      startExp: function (ids) { return Engine.startExpedition(world, ids); },
      retreat: function () { Engine.retreatExpedition(world); },
      kill: function (id) { Engine.forceKillForTest(world, id); },
      down: function (id) {
        if (!world.expedition) return false;
        var u = world.expedition.units.filter(function (x) { return x.id === id; })[0];
        if (!u) return false;
        u.hp = 0; u.downed = true; u.downedT = 0;
        return true;
      },
      seance: function (id, hits) {
        var r = Engine.startSeance(world, id);
        if (!r.ok) return r;
        for (var i = 0; i < 8; i++) Engine.seanceHit(world, i < hits);
        return { ok: true };
      },
      church: function (id) { return Engine.requestChurchRevive(world, id); },
      openObs: function () { renderObs(); openPanel('panel-obs'); },
      setSeed: function (s) { world = Engine.createWorld(s); },
      save: saveGame,
      load: loadGame
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
