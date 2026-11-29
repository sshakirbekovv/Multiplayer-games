import { DUEL_W, DUEL_H, FLOOR_Y, PLATFORMS, PROJ_KINDS, ST, ELEMENTS, MOVES, WINS_NEEDED, ULTS, ULT_MAX, WAVE_W, WAVE_H, QUAKE_DELAY, TORNADO_TOP } from '@shared/duel.js';
import { rng } from '@shared/util.js';
import { fighterSprite, makeCanvas, ELEMENT_COLORS } from './sprites.js';
import { Particles, Seen } from './particles.js';
import { play } from './sfx.js';

const ELS = ['fire', 'water', 'earth', 'air'];
// Scenery past the arena walls on each side: wide phone screens show it
// instead of black bars. The arena itself stays DUEL_W wide.
export const WING = 64;
const X0 = -WING;
const X1 = DUEL_W + WING;
const TW = DUEL_W + WING * 2;

function buildArena() {
  const c = makeCanvas(TW, DUEL_H);
  const g = c.getContext('2d');
  g.translate(WING, 0);
  const R = rng(7);
  // Dusk sky in dithered bands.
  const bands = ['#1d1840', '#271f4e', '#35265c', '#4b2d66', '#663669', '#8a426a', '#b05467', '#d46d5e', '#ee9158', '#f7b465'];
  const bandH = 13;
  for (let i = 0; i < bands.length; i++) {
    g.fillStyle = bands[i];
    g.fillRect(X0, i * bandH, TW, bandH);
    if (i > 0) {
      g.fillStyle = bands[i - 1];
      for (let x = X0; x < X1; x++) {
        if (x % 2 === 0) g.fillRect(x, i * bandH, 1, 1);
        if (x % 4 === 0) g.fillRect(x + 1, i * bandH + 2, 1, 1);
      }
    }
  }
  g.fillStyle = bands[bands.length - 1];
  g.fillRect(X0, bands.length * bandH, TW, DUEL_H);
  // Stars
  for (let i = 0; i < 84; i++) {
    const y = Math.floor(R() * 50);
    g.fillStyle = R() < 0.3 ? '#fff3c4' : '#b9a9e8';
    g.fillRect(X0 + Math.floor(R() * TW), y, 1, 1);
  }
  // Striped retro sun
  const sx = 236;
  const sy = 112;
  for (let y = -26; y <= 26; y++) {
    if (y > 4 && (y + 26) % 5 < (y > 14 ? 2 : 1)) continue;
    const w = Math.floor(Math.sqrt(26 * 26 - y * y));
    g.fillStyle = y < -10 ? '#ffe9a8' : y < 6 ? '#ffd27a' : '#ffb25e';
    g.fillRect(sx - w, sy + y, w * 2, 1);
  }
  // Mountain ridges
  const ridge = (base, amp, color, rough, seed) => {
    const r = rng(seed);
    let h = base;
    let v = 0;
    g.fillStyle = color;
    for (let x = X0; x < X1; x++) {
      v += (r() - 0.5) * rough;
      v *= 0.92;
      h += v;
      h = Math.max(base - amp, Math.min(base + amp * 0.4, h));
      g.fillRect(x, Math.round(h), 1, DUEL_H);
    }
  };
  ridge(112, 30, '#4a2f63', 2.2, 11);
  ridge(128, 22, '#36234f', 2.8, 23);
  // Distant pagodas
  const pagoda = (x, base, scale, col) => {
    g.fillStyle = col;
    for (let k = 0; k < 3; k++) {
      const w = (18 - k * 4) * scale;
      const y = base - (k + 1) * 9 * scale;
      g.fillRect(Math.round(x - w / 2), Math.round(y), Math.round(w), Math.round(2 * scale));
      g.fillRect(Math.round(x - w / 2 - 2), Math.round(y + 1), 2, 1);
      g.fillRect(Math.round(x + w / 2), Math.round(y + 1), 2, 1);
      g.fillRect(Math.round(x - (w - 6) / 2), Math.round(y + 2), Math.round(w - 6), Math.round(7 * scale));
    }
    g.fillRect(Math.round(x), Math.round(base - 3 * 9 * scale - 6), 1, 6);
  };
  pagoda(44, 140, 1, '#2a1b42');
  pagoda(286, 136, 0.8, '#2a1b42');
  pagoda(150, 128, 0.5, '#3d2858');
  pagoda(-34, 138, 0.9, '#2a1b42');
  pagoda(DUEL_W + 30, 140, 1, '#2a1b42');
  // Lanterns floating in the distance
  for (let i = 0; i < 20; i++) {
    const x = X0 + Math.floor(R() * TW);
    const y = 40 + Math.floor(R() * 60);
    g.fillStyle = '#ffb35c';
    g.fillRect(x, y, 2, 2);
    g.fillStyle = '#ffe2a0';
    g.fillRect(x, y, 1, 1);
  }
  // Courtyard floor
  g.fillStyle = '#3a2d4a';
  g.fillRect(X0, FLOOR_Y, TW, DUEL_H - FLOOR_Y);
  g.fillStyle = '#a58fb0';
  g.fillRect(X0, FLOOR_Y, TW, 1);
  g.fillStyle = '#6f5b80';
  g.fillRect(X0, FLOOR_Y + 1, TW, 2);
  for (let row = 0; row < 3; row++) {
    const y = FLOOR_Y + 3 + row * 6;
    g.fillStyle = '#56456a';
    g.fillRect(X0, y, TW, 5);
    g.fillStyle = '#2b2138';
    g.fillRect(X0, y + 5, TW, 1);
    for (let x = X0 + (row % 2) * 8; x < X1; x += 16) g.fillRect(x, y, 1, 5);
    g.fillStyle = '#665379';
    for (let x = X0 + (row % 2) * 8 + 1; x < X1; x += 16) g.fillRect(x, y, 14, 1);
  }
  // Outside the walls: same garden, dimmed so the arena stands out.
  g.fillStyle = 'rgba(12, 10, 26, 0.42)';
  g.fillRect(X0, 0, WING, DUEL_H);
  g.fillRect(DUEL_W, 0, WING, DUEL_H);
  // Side walls
  g.fillStyle = '#2b2138';
  g.fillRect(0, 0, 8, FLOOR_Y);
  g.fillRect(DUEL_W - 8, 0, 8, FLOOR_Y);
  g.fillStyle = '#4b3b5c';
  for (let y = 4; y < FLOOR_Y; y += 8) {
    g.fillRect(1, y, 6, 1);
    g.fillRect(DUEL_W - 7, y + 4, 6, 1);
  }
  g.fillStyle = '#b05467';
  g.fillRect(7, 0, 1, FLOOR_Y);
  g.fillRect(DUEL_W - 8, 0, 1, FLOOR_Y);
  // Floating stone platforms
  for (const pl of PLATFORMS) {
    const w = pl.x2 - pl.x1;
    g.fillStyle = '#4b3b5c';
    g.fillRect(pl.x1 + 2, pl.y + 5, w - 4, 2);
    g.fillStyle = '#806a92';
    g.fillRect(pl.x1, pl.y + 1, w, 4);
    g.fillStyle = '#c9b6d1';
    g.fillRect(pl.x1, pl.y, w, 1);
    g.fillStyle = '#5d4a70';
    for (let x = pl.x1 + 6; x < pl.x2; x += 12) g.fillRect(x, pl.y + 1, 1, 4);
    // Hanging lanterns
    for (const lx of [pl.x1 + 6, pl.x2 - 7]) {
      g.fillStyle = '#2b2138';
      g.fillRect(lx, pl.y + 7, 1, 3);
      g.fillStyle = '#e8603c';
      g.fillRect(lx - 1, pl.y + 10, 3, 4);
      g.fillStyle = '#ffc05a';
      g.fillRect(lx, pl.y + 11, 1, 2);
    }
  }
  return c;
}

// Compact HUD block for 3–4 fighters: two columns, two rows.
const SMALL_W = 100;
function smallSlot(i) {
  const left = i % 2 === 0;
  return { left, x: left ? 10 : DUEL_W - 10 - SMALL_W, y: 3 + (i >> 1) * 19 };
}

function frameFor(p, now) {
  switch (p.st) {
    case ST.RUN:
      return Math.floor(now / 110) % 2 ? 'run1' : 'run2';
    case ST.AIR:
    case ST.DASH:
      return 'air';
    case ST.CAST:
      return 'cast';
    case ST.HURT:
    case ST.KO:
      return 'hurt';
    case ST.SHIELD:
      return 'shield';
    default:
      return Math.floor(now / 500) % 2 ? 'idle2' : 'idle';
  }
}

export function createDuelRenderer(opts = {}) {
  const sfx = opts.silent ? () => {} : play;
  const bg = buildArena();
  const fx = new Particles(700);
  const seen = new Seen();
  const seenProj = new Seen();
  let lastPhase = null;
  let banner = null; // { text, sub, until, color, size, y }
  let flash = null; // { until, color } — screen flash when an ultimate goes off
  let shake = 0;
  const nums = []; // floating damage / heal numbers { x, y, text, color, t0 }

  function number(x, y, d, color, prefix = '', now) {
    if (!(d > 0.05)) return;
    const v = d < 1 ? d.toFixed(1) : String(Math.round(d));
    nums.push({ x: x + (Math.random() - 0.5) * 6, y, text: prefix + v, color, t0: now });
    if (nums.length > 30) nums.shift();
  }

  function onEvent(e, now) {
    const [, k, x, y, v, d] = e;
    const el = ELS[v] || 'fire';
    const C = ELEMENT_COLORS[el];
    if (k === 'hit') {
      fx.burst(x, y, 14, [C.light, C.main, '#ffffff'], 90, 0.45, 160);
      sfx('hit');
      shake = Math.max(shake, 2);
      number(x, y - 10, d, '#ffffff', '', now);
    } else if (k === 'block') {
      fx.burst(x, y, 8, ['#ffffff', C.light], 60, 0.3, 60);
      sfx('block');
      number(x, y - 10, d, '#a99fc6', '', now);
    } else if (k === 'dot') {
      number(x, y, d, el === 'fire' ? '#ff9a3c' : C.light, '', now);
      fx.burst(x, y + 6, 3, [C.main, C.light], 30, 0.3, -30);
    } else if (k === 'heal') {
      number(x, y, d, '#6be38f', '+', now);
      fx.burst(x, y + 6, 8, ['#6be38f', '#bfe6ff'], 30, 0.5, -40);
      sfx('heal');
    } else if (k === 'skin') {
      fx.burst(x, y, 14, ['#9c7a52', '#c9a56e', '#5a4128'], 70, 0.5, 220, 2);
      sfx('skin');
    } else if (k === 'ult') {
      const U = ULTS[el];
      banner = { text: `${U.name.toUpperCase()}!`, until: now + 1200, color: C.light, size: 9, y: 40 };
      flash = { until: now + 280, color: C.main };
      shake = Math.max(shake, 3);
      fx.burst(x, y, 28, [C.light, C.main, '#ffffff'], 90, 0.6, -20);
      sfx('ult', v);
    } else if (k === 'boom') {
      fx.burst(x, y, 22, ['#ffd36b', '#ff7a2f', '#b8322a', '#ffffff'], 100, 0.5, 160, 2);
      sfx('boom');
      shake = Math.max(shake, 2.5);
    } else if (k === 'splash') {
      fx.burst(x, y, 24, ['#3f9bff', '#bfe6ff', '#ffffff'], 90, 0.6, 260);
      sfx('splash');
    } else if (k === 'crack') {
      fx.burst(x, y - 1, 6, ['#9c7a4a', '#5a4128'], 30, 0.4, 200);
      sfx('quake');
      shake = Math.max(shake, 1.5);
    } else if (k === 'spikes') {
      fx.burst(x, y, 18, ['#9c7a4a', '#5a4128', '#d9c27a'], 90, 0.6, 280, 2);
      sfx('clash');
      shake = Math.max(shake, 3.5);
    } else if (k === 'caught') {
      fx.burst(x, y, 16, ['#ffffff', '#bff3ee'], 70, 0.5, -20);
      sfx('wind');
    } else if (k === 'clash') {
      fx.burst(x, y, 16, [C.light, '#ffffff', C.main], 80, 0.4, 40);
      sfx('clash');
    } else if (k === 'shatter' || k === 'break') {
      fx.burst(x, y, 18, ['#9c7a4a', '#5a4128', '#d9c27a'], 80, 0.6, 260, 2);
      sfx('clash');
    } else if (k === 'ko') {
      fx.burst(x, y, 30, ['#ffffff', '#ffe08a', '#ff7a2f'], 120, 0.9, 120);
      sfx('ko');
      shake = 5;
    } else if (k === 'cast') {
      fx.burst(x, y, 10, [C.light, C.main], 50, 0.4, -40);
      sfx('cast');
    } else if (k === 'go') {
      sfx('go');
    }
  }

  function drawProjectile(g, pr, now) {
    const [id, ki, x, y, vx] = pr;
    const kind = PROJ_KINDS[ki];
    const X = Math.round(x);
    const Y = Math.round(y);
    const dir = vx >= 0 ? 1 : -1;
    const flick = Math.floor(now / 60 + id) % 2;
    if (seenProj.fresh(id) && kind !== 'flame' && kind !== 'meteor') {
      sfx('shoot', ['fire', 'water', 'earth', 'air'].indexOf(kind === 'ice' ? 'water' : kind === 'rock' ? 'earth' : kind === 'gust' ? 'air' : kind));
    }
    if (kind === 'fire' || kind === 'flame') {
      const r = kind === 'fire' ? 3 : 2;
      g.fillStyle = '#b8322a';
      g.fillRect(X - r - 1, Y - r + 1, r * 2 + 2, r * 2 - 2);
      g.fillRect(X - r + 1, Y - r - 1, r * 2 - 2, r * 2 + 2);
      g.fillStyle = '#ff7a2f';
      g.fillRect(X - r, Y - r + 1, r * 2, r * 2 - 2);
      g.fillRect(X - r + 1, Y - r, r * 2 - 2, r * 2);
      g.fillStyle = flick ? '#ffd36b' : '#fff2b0';
      g.fillRect(X - 1, Y - 1, 2, 2);
      if (Math.random() < 0.8) fx.add(x - dir * 3, y + (Math.random() - 0.5) * 4, -dir * 20, -15 - Math.random() * 20, 0.35, Math.random() < 0.5 ? '#ff7a2f' : '#ffd36b', 1, -30);
    } else if (kind === 'water') {
      g.fillStyle = '#1f4fa0';
      g.fillRect(X - 4, Y - 2, 8, 5);
      g.fillRect(X - 3, Y - 3, 6, 7);
      g.fillStyle = '#3f9bff';
      g.fillRect(X - 3, Y - 2, 6, 5);
      g.fillStyle = '#bfe6ff';
      g.fillRect(X - 1 + dir, Y - 2, 2, 1);
      if (Math.random() < 0.6) fx.add(x - dir * 4, y + 2, -dir * 15, 10, 0.4, '#7cc4ff', 1, 200);
    } else if (kind === 'ice') {
      for (let i = -2; i <= 2; i++) {
        const h = 4 + ((i + 3 + flick) % 3) * 2;
        const bx = X + i * 3;
        const by = Y + 5;
        g.fillStyle = '#5ab3e8';
        g.fillRect(bx - 1, by - h, 3, h);
        g.fillStyle = '#e4f7ff';
        g.fillRect(bx, by - h, 1, h - 1);
      }
      if (Math.random() < 0.7) fx.add(x, y + 4, (Math.random() - 0.5) * 30, -30, 0.4, '#e4f7ff', 1, 120);
    } else if (kind === 'rock') {
      g.fillStyle = '#3e2c1c';
      g.fillRect(X - 4, Y - 3, 9, 7);
      g.fillRect(X - 3, Y - 4, 7, 9);
      g.fillStyle = '#8a6a42';
      g.fillRect(X - 3, Y - 3, 7, 6);
      g.fillStyle = '#b8935f';
      g.fillRect(X - 2 + flick, Y - 3, 3, 2);
      if (Math.random() < 0.3) fx.add(x, y + 3, 0, 20, 0.3, '#8a6a42', 1, 200);
    } else if (kind === 'meteor') {
      // A falling fireball with a long smoky tail.
      g.fillStyle = '#5a1712';
      g.fillRect(X - 5, Y - 3, 10, 7);
      g.fillRect(X - 3, Y - 5, 6, 11);
      g.fillStyle = '#b8322a';
      g.fillRect(X - 4, Y - 3, 8, 6);
      g.fillRect(X - 3, Y - 4, 6, 8);
      g.fillStyle = '#ff7a2f';
      g.fillRect(X - 3, Y - 2, 6, 5);
      g.fillStyle = flick ? '#ffd36b' : '#fff2b0';
      g.fillRect(X - 1, Y, 3, 3);
      for (let i = 0; i < 2; i++) {
        fx.add(x - dir * 2 + (Math.random() - 0.5) * 5, y - 4 - Math.random() * 4, -dir * 15, -40 - Math.random() * 30, 0.4, Math.random() < 0.5 ? '#ff7a2f' : '#ffd36b', 1, 0);
      }
      if (Math.random() < 0.5) fx.add(x, y - 6, (Math.random() - 0.5) * 10, -30, 0.7, '#4a3a4a', 2, 0);
    } else if (kind === 'gust') {
      g.fillStyle = '#5bc7c0';
      g.fillRect(X - dir * 1, Y - 6, 2, 12);
      g.fillStyle = '#ffffff';
      g.fillRect(X + dir * 1, Y - 5, 1, 10);
      g.fillRect(X - dir * 3, Y - 3, 1, 6);
      g.fillStyle = '#bff3ee';
      g.fillRect(X - dir * 5, Y - 1, 2, 2);
      if (Math.random() < 0.8) fx.add(x - dir * 4, y + (Math.random() - 0.5) * 10, -dir * 40, 0, 0.25, '#ffffff', 1, 0);
    }
  }

  function drawWall(g, w) {
    const [, x, y, h, hp] = w;
    const X = Math.round(x - 4);
    const H = Math.round(h);
    const top = Math.round(y - H);
    g.fillStyle = '#3e2c1c';
    g.fillRect(X - 1, top - 1, 10, H + 1);
    g.fillStyle = '#7a5a3a';
    g.fillRect(X, top, 8, H);
    g.fillStyle = '#9c7a52';
    g.fillRect(X, top, 2, H);
    g.fillStyle = '#c9a56e';
    g.fillRect(X, top, 8, 1);
    g.fillStyle = '#4e3824';
    g.fillRect(X + 7, top + 1, 1, H - 1);
    for (let yy = top + 6; yy < y - 1; yy += 7) g.fillRect(X + 2, yy, 5, 1);
    if (hp < 17) {
      g.fillStyle = '#2b1e12';
      g.fillRect(X + 3, top + 3, 1, 4);
      g.fillRect(X + 4, top + 7, 1, 3);
      g.fillRect(X + 5, top + 10, 1, 4);
    }
  }

  function drawWave(g, x, dir, now) {
    const X0 = Math.round(x - WAVE_W / 2);
    for (let i = 0; i < WAVE_W; i++) {
      const f = dir > 0 ? i / (WAVE_W - 1) : 1 - i / (WAVE_W - 1); // 0 = back, 1 = crest side
      const prof = f < 0.72 ? 0.3 + 0.7 * (f / 0.72) : 1 - ((f - 0.72) / 0.28) * 0.4;
      const h = Math.max(2, Math.round(WAVE_H * prof + Math.sin(now / 90 + i * 0.7) * 1.2));
      const top = FLOOR_Y - h;
      const cx = X0 + i;
      g.fillStyle = '#1f4fa0';
      g.fillRect(cx, top, 1, h);
      g.fillStyle = '#3f9bff';
      g.fillRect(cx, top, 1, Math.round(h * 0.55));
      g.fillStyle = '#7cc4ff';
      g.fillRect(cx, top, 1, 3);
      if ((i + Math.floor(now / 80)) % 3) {
        g.fillStyle = '#ffffff';
        g.fillRect(cx, top, 1, 1);
      }
    }
    // Curling white lip over the front.
    g.fillStyle = '#e4f7ff';
    const lipX = dir > 0 ? X0 + WAVE_W : X0 - 1;
    for (let k = 0; k < 5; k++) g.fillRect(lipX + dir * k, Math.round(FLOOR_Y - WAVE_H + 2 + k * 1.6), 1, 2);
    if (Math.random() < 0.9) {
      fx.add(lipX + dir * 3, FLOOR_Y - WAVE_H + Math.random() * 6, dir * (20 + Math.random() * 40), -30 - Math.random() * 30, 0.5, Math.random() < 0.5 ? '#ffffff' : '#bfe6ff', 1, 220);
    }
  }

  function drawTornado(g, x, caught, life, now) {
    g.globalAlpha = 0.85 * Math.min(1, life / 0.4);
    for (let y = TORNADO_TOP; y < FLOOR_Y; y += 2) {
      const f = (FLOOR_Y - y) / (FLOOR_Y - TORNADO_TOP); // 0 bottom, 1 top
      const w = 4 + f * 26;
      const cx = x + Math.sin(now / 160 + y * 0.06) * (2 + f * 4);
      const ph = now / 70 + y * 0.35;
      const a = (Math.sin(ph) + 1) / 2;
      const b = (Math.cos(ph) + 1) / 2;
      g.fillStyle = Math.floor(y / 2) % 3 === 0 ? '#ffffff' : caught ? '#d9f7f3' : '#bff3ee';
      g.fillRect(Math.round(cx - w / 2), y, Math.max(1, Math.round(w * (0.25 + 0.35 * a))), 1);
      g.fillStyle = '#5bc7c0';
      g.fillRect(Math.round(cx + w / 2 - w * 0.4 * b), y + 1, Math.max(1, Math.round(w * 0.4 * b)), 1);
    }
    g.globalAlpha = 1;
    if (Math.random() < 0.8) {
      const yy = TORNADO_TOP + Math.random() * (FLOOR_Y - TORNADO_TOP);
      const f = (FLOOR_Y - yy) / (FLOOR_Y - TORNADO_TOP);
      const side = Math.random() < 0.5 ? -1 : 1;
      fx.add(x + side * (4 + f * 13), yy, -side * 40, -25, 0.35, Math.random() < 0.4 ? '#9c7a4a' : '#ffffff', 1, 0);
    }
  }

  function drawQuake(g, marks, now) {
    for (const [x, y, t] of marks) {
      const X = Math.round(x);
      const Y = Math.round(y);
      if (t < QUAKE_DELAY) {
        // Warning crack, widening and glowing.
        const w = Math.round(6 + (t / QUAKE_DELAY) * 22);
        for (let i = -Math.floor(w / 2); i < Math.ceil(w / 2); i++) {
          g.fillStyle = '#1b1208';
          g.fillRect(X + i, Y - (i & 2 ? 0 : 1), 1, 1);
        }
        if (Math.floor(now / 70) % 2) {
          g.fillStyle = '#d9c27a';
          g.fillRect(X - Math.floor(w / 2), Y - 2, w, 1);
        }
      } else {
        const a = t - QUAKE_DELAY;
        const k = Math.min(1, a / 0.07) * (a > 0.25 ? Math.max(0, 1 - (a - 0.25) / 0.15) : 1);
        for (const [ox, hh] of [[-10, 12], [-5, 20], [0, 27], [5, 18], [10, 11]]) {
          const H = Math.round(hh * k);
          for (let r = 0; r < H; r++) {
            const half = Math.round(2.5 * (1 - r / H));
            g.fillStyle = r > H - 3 ? '#c9a56e' : '#7a5a3a';
            g.fillRect(X + ox - half, Y - 1 - r, half * 2 + 1, 1);
            g.fillStyle = '#9c7a52';
            g.fillRect(X + ox - half, Y - 1 - r, 1, 1);
          }
        }
      }
    }
  }

  function drawFighter(g, p, now, isSelf) {
    const frame = frameFor(p, now);
    const hurtFlash = (p.st === ST.HURT && Math.floor(now / 60) % 2 === 0);
    const spr = fighterSprite(p.el, frame, p.f, hurtFlash);
    const C = ELEMENT_COLORS[p.el];
    const X = Math.round(p.x - spr.width / 2);
    const Y = Math.round(p.y - spr.height + 1);
    // Shadow on the surface below
    g.fillStyle = 'rgba(20,12,36,0.45)';
    g.fillRect(Math.round(p.x - 5), Math.round(p.og ? p.y : Math.min(FLOOR_Y, p.y + 40)), 10, 1);
    if (p.st === ST.DASH) {
      g.globalAlpha = 0.35;
      g.drawImage(spr, X - p.f * 10, Y);
      g.globalAlpha = 0.18;
      g.drawImage(spr, X - p.f * 20, Y);
      g.globalAlpha = 1;
      fx.add(p.x - p.f * 6, p.y - 4 - Math.random() * 10, -p.f * 60, 0, 0.2, '#ffffff', 1, 0);
    }
    if (p.st === ST.KO) {
      g.save();
      g.translate(Math.round(p.x), Math.round(p.y - 3));
      g.rotate(-p.f * Math.PI / 2);
      g.drawImage(spr, -spr.width / 2, -spr.height / 2);
      g.restore();
    } else {
      g.drawImage(spr, X, Y);
    }
    if (p.st === ST.SHIELD) {
      const r = 11 + (Math.floor(now / 90) % 2);
      g.fillStyle = C.light;
      for (let a = 0; a < 28; a++) {
        const ang = (a / 28) * Math.PI * 2 + now / 400;
        if (a % 2) continue;
        g.fillRect(Math.round(p.x + Math.cos(ang) * r), Math.round(p.y - 8 + Math.sin(ang) * r), 1, 1);
      }
      g.globalAlpha = 0.18;
      g.fillStyle = C.main;
      g.fillRect(Math.round(p.x - 8), Math.round(p.y - 17), 16, 17);
      g.globalAlpha = 1;
    }
    if (p.sw > 0 && Math.random() < 0.3) fx.add(p.x + (Math.random() - 0.5) * 8, p.y - 14, 0, 20, 0.5, '#7cc4ff', 1, 60);
    if (p.bn && Math.random() < 0.6) {
      fx.add(p.x + (Math.random() - 0.5) * 9, p.y - 3 - Math.random() * 12, (Math.random() - 0.5) * 6, -18 - Math.random() * 16, 0.4, Math.random() < 0.5 ? '#ff7a2f' : '#ffd36b', 1, -20);
    }
    if (p.sk && p.st !== ST.KO) {
      // Stone skin ready: three pebbles orbit the earth bender.
      for (let k = 0; k < 3; k++) {
        const ang = now / 450 + (k * Math.PI * 2) / 3;
        const px = Math.round(p.x + Math.cos(ang) * 9);
        const py = Math.round(p.y - 8 + Math.sin(ang) * 4);
        g.fillStyle = '#3e2c1c';
        g.fillRect(px - 1, py - 1, 3, 3);
        g.fillStyle = '#9c7a52';
        g.fillRect(px - 1, py - 1, 2, 2);
        g.fillStyle = '#c9a56e';
        g.fillRect(px - 1, py - 1, 1, 1);
      }
    }
    if (isSelf) {
      g.fillStyle = '#ffe08a';
      const ay = Math.round(p.y - 22 + Math.sin(now / 180));
      g.fillRect(Math.round(p.x) - 1, ay, 3, 1);
      g.fillRect(Math.round(p.x), ay + 1, 1, 1);
    }
  }

  function bar(g, x, y, w, h, frac, fg, bgc, dir = 1) {
    g.fillStyle = '#120d24';
    g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.fillStyle = bgc;
    g.fillRect(x, y, w, h);
    const fw = Math.round(w * Math.max(0, Math.min(1, frac)));
    g.fillStyle = fg;
    if (dir === 1) g.fillRect(x, y, fw, h);
    else g.fillRect(x + w - fw, y, fw, h);
  }

  return {
    lw: DUEL_W,
    lh: DUEL_H,
    ox: 0, // where arena x = 0 sits in the (possibly wider) frame
    // `w`: how many scene pixels fit across the screen.
    fit(w) {
      this.lw = Math.max(DUEL_W, Math.min(TW, Math.ceil(w / 2) * 2));
      this.ox = (this.lw - DUEL_W) / 2;
    },
    draw(g, snap, { now, dt, selfId }) {
      fx.step(dt);
      const m = this.ox;
      if (!snap) {
        g.drawImage(bg, m - WING, 0);
        return;
      }
      if (snap.ph !== lastPhase) {
        if (snap.ph === 'intro') {
          banner = { text: `РАУНД ${snap.rd}`, until: now + 1800, color: '#ffe08a' };
          seen.clear();
        } else if (snap.ph === 'fight' && lastPhase === 'intro') banner = { text: 'БОЙ!', until: now + 800, color: '#ff9a3c' };
        else if (snap.ph === 'roundEnd') {
          const w = snap.ps.find((p) => p.id === snap.rw);
          const ko = snap.ps.some((p) => p.hp <= 0);
          banner = { text: ko ? 'НОКАУТ!' : 'ВРЕМЯ!', sub: w ? `Раунд за ${w.n}` : 'Ничья', until: now + 2600, color: '#ff5d6c' };
        } else if (snap.ph === 'matchEnd') {
          const w = snap.ps.find((p) => p.id === snap.win);
          banner = { text: 'ПОБЕДА!', sub: w ? w.n : '', until: now + 4000, color: '#6be38f' };
          sfx('win');
        }
        lastPhase = snap.ph;
      }
      for (const e of snap.ev || []) if (seen.fresh(e[0])) onEvent(e, now);

      shake = Math.max(0, shake - dt * 12);
      const sx = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
      const sy = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
      g.save();
      g.translate(m + sx, sy);
      g.drawImage(bg, -WING, 0);
      // Drifting embers
      if (Math.random() < 0.15) fx.add(Math.random() * this.lw - m, DUEL_H, (Math.random() - 0.5) * 6, -12 - Math.random() * 10, 4, Math.random() < 0.5 ? '#ffb35c' : '#ff7a6a', 1, 0);
      for (const w of snap.wl || []) drawWall(g, w);
      const ul = snap.ul || [];
      if (ul.some((u) => u[1] === 'r')) {
        // Meteor rain: the sky glows red.
        g.fillStyle = 'rgba(255, 70, 30, 0.12)';
        g.fillRect(-m, 0, this.lw, FLOOR_Y);
      }
      for (const u of ul) if (u[1] === 'q') drawQuake(g, u[2], now);
      for (const p of snap.ps) drawFighter(g, p, now, p.id === selfId);
      for (const u of ul) {
        if (u[1] === 'w') drawWave(g, u[2], u[3], now);
        else if (u[1] === 't') drawTornado(g, u[2], u[3], u[4], now);
      }
      for (const pr of snap.pr || []) drawProjectile(g, pr, now);
      fx.draw(g);
      g.restore();
      if (flash && now < flash.until) {
        g.globalAlpha = ((flash.until - now) / 280) * 0.35;
        g.fillStyle = flash.color;
        g.fillRect(0, 0, this.lw, DUEL_H);
        g.globalAlpha = 1;
      }
      g.save();
      g.translate(m, 0);

      // Bars (pixel style): two big ones in a duel, compact ones for 3–4.
      const many = snap.ps.length > 2;
      const [a, b] = snap.ps;
      const ultGlow = Math.floor(now / 150) % 2 ? '#fff3c4' : '#ffd25e';
      const pips = (p, x, y) => {
        for (let i = 0; i < WINS_NEEDED; i++) {
          g.fillStyle = '#120d24';
          g.fillRect(x(i) - 1, y, 6, 6);
          g.fillStyle = i < p.w ? '#ffe08a' : '#3a2d4a';
          g.fillRect(x(i), y + 1, 4, 4);
        }
      };
      const drawSmallBars = (p, i) => {
        const { left, x, y } = smallSlot(i);
        const C = ELEMENT_COLORS[p.el];
        const d = left ? 1 : -1;
        bar(g, x, y + 7, SMALL_W, 4, p.hp / 100, p.hp > 30 ? '#6be38f' : '#ff5d6c', '#3a2140', d);
        bar(g, left ? x : x + SMALL_W - 70, y + 13, 70, 2, p.chi / 100, C.main, '#2a2350', d);
        bar(g, left ? x : x + SMALL_W - 70, y + 17, 70, 1, (p.u || 0) / ULT_MAX, p.u >= ULT_MAX ? ultGlow : '#c9a24a', '#2a2350', d);
        pips(p, (k) => (left ? x + SMALL_W + 4 + k * 7 : x - 10 - k * 7), y + 6);
      };
      const drawBars = (p, left) => {
        if (!p) return;
        const x = left ? 10 : DUEL_W - 10 - 112;
        const C = ELEMENT_COLORS[p.el];
        bar(g, x, 14, 112, 6, p.hp / 100, p.hp > 30 ? '#6be38f' : '#ff5d6c', '#3a2140', left ? 1 : -1);
        bar(g, left ? x : x + 32, 23, 80, 3, p.chi / 100, C.main, '#2a2350', left ? 1 : -1);
        // Elemental power: the ultimate meter.
        const ready = p.u >= ULT_MAX;
        bar(g, left ? x : x + 32, 28, 80, 2, (p.u || 0) / ULT_MAX, ready ? ultGlow : '#c9a24a', '#2a2350', left ? 1 : -1);
        pips(p, (i) => (left ? x + 116 + i * 7 : x - 10 - i * 7), 14);
      };
      if (many) snap.ps.forEach(drawSmallBars);
      else {
        drawBars(a, true);
        drawBars(b, false);
      }
      g.restore();
    },
    overlay(h, snap, { now, selfId }) {
      if (!snap) return;
      if (snap.ps.length > 2) {
        // Names in the element's colour; knocked out ones greyed.
        snap.ps.forEach((p, i) => {
          const { left, x, y } = smallSlot(i);
          const color = p.st === ST.KO ? '#7d7299' : ELEMENT_COLORS[p.el].light;
          h.text(p.n, left ? x : x + SMALL_W, y, { size: 4, color, align: left ? 'left' : 'right' });
        });
        // ...and over every opponent's head, so you can tell who is who.
        for (const p of snap.ps) {
          if (p.id === selfId || p.st === ST.KO) continue;
          h.text(p.n, p.x, p.y - 27, { size: 3, color: ELEMENT_COLORS[p.el].light, align: 'center', alpha: 0.85 });
        }
      } else {
        const [a, b] = snap.ps;
        if (a) h.text(a.n, 10, 3, { size: 5, color: '#f4ead7' });
        if (b) h.text(b.n, DUEL_W - 10, 3, { size: 5, color: '#f4ead7', align: 'right' });
        if (a) h.text(ELEMENTS[a.el].name, 10, 32, { size: 4, color: ELEMENT_COLORS[a.el].light });
        if (b) h.text(ELEMENTS[b.el].name, DUEL_W - 10, 32, { size: 4, color: ELEMENT_COLORS[b.el].light, align: 'right' });
      }
      h.text(String(snap.rt ?? ''), DUEL_W / 2, 6, { size: 10, color: snap.rt <= 10 ? '#ff5d6c' : '#ffe08a', align: 'center' });
      h.text(`Раунд ${snap.rd}`, DUEL_W / 2, 20, { size: 4, color: '#a99fc6', align: 'center' });

      const me = snap.ps.find((p) => p.id === selfId);
      if (me && snap.ph === 'fight' && me.st !== ST.KO) {
        const M = MOVES[me.el];
        const ready = me.c2 <= 0 && me.chi >= M.a2.chi;
        h.text(ready ? `★ ${M.a2.name}` : `${M.a2.name}…`, DUEL_W / 2, DUEL_H - 9, {
          size: 4,
          color: ready ? ELEMENT_COLORS[me.el].light : '#7d7299',
          align: 'center',
        });
        if (me.u >= ULT_MAX) {
          h.text(`УЛЬТА: ${ULTS[me.el].name}`, DUEL_W / 2, DUEL_H - 17, {
            size: 4,
            color: Math.floor(now / 200) % 2 ? '#fff3c4' : '#ffd25e',
            align: 'center',
          });
        }
      }
      for (let i = nums.length - 1; i >= 0; i--) {
        const n = nums[i];
        const age = (now - n.t0) / 900;
        if (age >= 1 || age < 0) {
          nums.splice(i, 1);
          continue;
        }
        h.text(n.text, n.x, n.y - age * 14, { size: 4, color: n.color, align: 'center', alpha: 1 - age * age });
      }
      if (banner && now < banner.until) {
        h.text(banner.text, DUEL_W / 2, banner.y ?? 66, { size: banner.size || 14, color: banner.color, align: 'center' });
        if (banner.sub) h.text(banner.sub, DUEL_W / 2, 88, { size: 6, color: '#f4ead7', align: 'center' });
      }
    },
  };
}
