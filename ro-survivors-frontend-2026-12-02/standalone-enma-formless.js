// 「無形」: a cosmetic look for 「二弟的閻魔刀」 (1199) in the character's
// 外觀 (wardrobe) weapon tab. Stored per character like every other look, as
// worn[characterId].weapon = ENMA_FORMLESS (-1; 0 is the headgear "hide" value,
// which the weapon slot never used before). While it is worn and the shown
// weapon is the Enma, the character is drawn unarmed:
//   - no weapon sprite (other classes),
//   - 諾亞 / 兔行者 / 超新星諾亞 use the bare-handed body (body_noah),
//   - soft sakura petals drift around the character.
// It only changes the look: the equipped Enma, 次元斬 and 次元斬絕 are untouched.

export const ENMA_FORMLESS = -1;
export const ENMA_WEAPON_ID = 1199;

export const enmaFormlessName = translate => translate(
  "Sin forma", "Formless", "無形", "Sem forma", "無形");
export const enmaFormlessDesc = translate => translate(
  "Oculta el Enma de Erdi: el personaje se ve con las manos vacías y solo flotan pétalos de sakura a su alrededor.",
  "Hides Erdi's Enma: the character appears empty-handed, with only sakura petals drifting around.",
  "隱藏二弟的閻魔刀：人物呈現空手狀態，周身只有櫻花花瓣飄落。",
  "Oculta o Enma do Erdi: o personagem aparece de mãos vazias, com apenas pétalas de sakura flutuando ao redor.",
  "二弟の閻魔刀を隠す：キャラクターは素手の姿になり、周りには桜の花びらだけが舞う。");

// Petals: fixed pool, positions are pure functions of time (no allocation per frame).
export const SAKURA = Object.freeze({ count: 18, back: 8 });
const PETALS = Array.from({ length: SAKURA.count }, (_, i) => {
  const h = n => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };
  return Object.freeze({
    back: i < SAKURA.back,
    phase: h(1),
    x: (h(2) - .5) * 2,          // -1..1 across the body
    radius: 24 + h(3) * 12,      // sideways spread
    speed: .16 + h(4) * .12,     // falls per second (cycle)
    sway: 3 + h(5) * 4,
    swayRate: 1.2 + h(6) * 1.4,
    spin: (h(7) - .5) * 5,
    size: 3 + h(8) * 1.8,
    pale: h(9) < .35,            // some pale, almost white petals
    drift: (h(10) - .5) * 10,
  });
});

const TOP = -84, BOTTOM = 6;

// Calls draw(x, y, rot, size, alpha, pale, flip) for each petal of one layer
// ("back" or "front"). Coordinates are sprite units around the feet (0, 0).
export function eachSakuraPetal(layer, seconds, draw) {
  const back = layer === "back";
  for (const p of PETALS) {
    if (p.back !== back) continue;
    const u = (seconds * p.speed + p.phase) % 1;
    const y = TOP + (BOTTOM - TOP) * u;
    const x = p.x * p.radius + Math.sin(seconds * p.swayRate + p.phase * 6.28) * p.sway + p.drift * u;
    const fade = Math.min(1, u / .15, (1 - u) / .2);
    const alpha = .85 * Math.max(0, fade);
    if (alpha <= 0) continue;
    const rot = seconds * p.spin + p.phase * 6.28;
    const flip = .45 + .55 * Math.abs(Math.cos(seconds * 2.1 + p.phase * 9));
    draw(x, y, rot, p.size, alpha, p.pale, flip);
  }
}

// 2D canvas (character previews, wardrobe preview, portraits).
export function drawSakuraCanvas(ctx, layer, footX, footY, scale = 1, seconds = performance.now() / 1000) {
  ctx.save();
  eachSakuraPetal(layer, seconds, (x, y, rot, size, alpha, pale, flip) => {
    ctx.save();
    ctx.translate(footX + x * scale, footY + y * scale);
    ctx.rotate(rot);
    ctx.scale(flip, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pale ? "#fff0f6" : "#ffb3d1";
    ctx.beginPath();
    ctx.ellipse(0, 0, size * scale, size * .58 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  ctx.restore();
}

// Pixi Graphics (battle, plaza, south gate, other players).
export function drawSakuraGraphics(graphics, layer, seconds = performance.now() / 1000) {
  graphics.clear();
  eachSakuraPetal(layer, seconds, (x, y, rot, size, alpha, pale, flip) => {
    const rx = size * flip, ry = size * .58, c = Math.cos(rot), s = Math.sin(rot), pts = [];
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, px = Math.cos(a) * rx, py = Math.sin(a) * ry;
      pts.push(x + px * c - py * s, y + px * s + py * c);
    }
    graphics.poly(pts).fill({ color: pale ? 0xfff0f6 : 0xffb3d1, alpha });
  });
}

// Keeps the petal layers of a Pixi character sprite in sync with its sheets.
// The plaza / battle Pixi scene does not paint Graphics children of the
// character sprite, so the petals are drawn on a small canvas and shown as a
// Sprite, the same way the Noah aura is drawn.
export const SAKURA_CANVAS = Object.freeze({ w: 112, h: 112, ax: 56, ay: 96 });
export function syncSakuraSprite(sprite, _Graphics, Sprite, Texture) {
  const on = sprite.sheets?.formless === true;
  if (!on) {
    if (sprite.sakura) sprite.sakura.view.visible = false;
    return;
  }
  if (!Sprite || !Texture || typeof document === "undefined") return;
  if (!sprite.sakura) {
    const canvas = document.createElement("canvas");
    canvas.width = SAKURA_CANVAS.w; canvas.height = SAKURA_CANVAS.h;
    const texture = Texture.from(canvas);
    const view = new Sprite(texture);
    view.label = "enma-sakura";
    view.anchor.set(SAKURA_CANVAS.ax / SAKURA_CANVAS.w, SAKURA_CANVAS.ay / SAKURA_CANVAS.h);
    sprite.addChild(view);
    sprite.sakura = { view, canvas, ctx: canvas.getContext("2d"), texture };
  }
  const s = sprite.sakura;
  s.view.visible = true;
  const seconds = performance.now() / 1000;
  s.ctx.clearRect(0, 0, s.canvas.width, s.canvas.height);
  drawSakuraCanvas(s.ctx, "back", SAKURA_CANVAS.ax, SAKURA_CANVAS.ay, 1, seconds);
  drawSakuraCanvas(s.ctx, "front", SAKURA_CANVAS.ax, SAKURA_CANVAS.ay, 1, seconds);
  if (s.texture.source) s.texture.source.update();
  else s.texture.update?.();
}
