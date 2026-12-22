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

// State of petal i at a time, written into `out` (reused, no allocation).
// Returns false while the petal is fully faded out.
const petalState = { x: 0, y: 0, rot: 0, size: 0, alpha: 0, pale: false, flip: 1, back: false };
export function sakuraPetalState(i, seconds, out = petalState) {
  const p = PETALS[i];
  const u = (seconds * p.speed + p.phase) % 1;
  out.back = p.back;
  out.pale = p.pale;
  out.y = TOP + (BOTTOM - TOP) * u;
  out.x = p.x * p.radius + Math.sin(seconds * p.swayRate + p.phase * 6.28) * p.sway + p.drift * u;
  const fade = Math.min(1, u / .15, (1 - u) / .2);
  out.alpha = .85 * Math.max(0, fade);
  out.rot = seconds * p.spin + p.phase * 6.28;
  out.flip = .45 + .55 * Math.abs(Math.cos(seconds * 2.1 + p.phase * 9));
  out.size = p.size;
  return out.alpha > 0;
}

// Pixi (battle, plaza, south gate, other players): one small sprite per petal.
// Each petal texture is generated once; every frame only moves, rotates,
// scales and fades the petal sprites, so nothing is redrawn or re-uploaded
// and the petals keep drifting even while the character stands idle.
export const PETAL_TEXTURE = Object.freeze({ w: 16, h: 10, rx: 7, ry: 4 });
let petalTextures = null;
function makePetalTexture(Texture, color) {
  const canvas = document.createElement("canvas");
  canvas.width = PETAL_TEXTURE.w; canvas.height = PETAL_TEXTURE.h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(PETAL_TEXTURE.w / 2, PETAL_TEXTURE.h / 2, PETAL_TEXTURE.rx, PETAL_TEXTURE.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  return Texture.from(canvas);
}

export function syncSakuraSprite(sprite, _Graphics, Sprite, Texture) {
  const on = sprite.sheets?.formless === true;
  if (!on) {
    if (sprite.sakura) for (const petal of sprite.sakura.petals) petal.visible = false;
    return;
  }
  if (!Sprite || !Texture || typeof document === "undefined") return;
  if (!sprite.sakura) {
    petalTextures ??= { pink: makePetalTexture(Texture, "#ffb3d1"), pale: makePetalTexture(Texture, "#fff0f6") };
    const petals = [];
    for (let i = 0; i < SAKURA.count; i++) {
      const petal = new Sprite(petalTextures.pink);
      petal.anchor.set(.5);
      petal.label = PETALS[i].back ? "enma-sakura-back" : "enma-sakura-front";
      petal.visible = false;
      // Back-layer petals sit behind the body; front-layer petals on top.
      if (PETALS[i].back) sprite.addChildAt(petal, 0);
      else sprite.addChild(petal);
      petals.push(petal);
    }
    sprite.sakura = { petals, textures: petalTextures };
  }
  const { petals, textures } = sprite.sakura;
  const seconds = performance.now() / 1000;
  for (let i = 0; i < petals.length; i++) {
    const petal = petals[i];
    if (!sakuraPetalState(i, seconds)) { petal.visible = false; continue; }
    const st = petalState;
    const texture = st.pale ? textures.pale : textures.pink;
    if (petal.texture !== texture) petal.texture = texture;
    petal.visible = true;
    petal.position.set(st.x, st.y);
    petal.rotation = st.rot;
    petal.alpha = st.alpha;
    petal.scale.set(st.size * st.flip / PETAL_TEXTURE.rx, st.size * .58 / PETAL_TEXTURE.ry);
  }
}
