// Elemental duel: arena, projectiles and ultimates. Rounds, fighters and the
// HUD come from the shared fighting-game renderer.
import { DUEL_W, DUEL_H, FLOOR_Y, PLATFORMS, PROJ_KINDS, ST, ELEMENTS, MOVES, ULTS, WAVE_W, WAVE_H, QUAKE_DELAY, TORNADO_TOP } from '@shared/duel.js';
import { rng } from '@shared/util.js';
import { makeCanvas, ELEMENT_COLORS } from './sprites.js';
import { createFightRenderer, WING, TW } from './fightRender.js';

const ELS = ['fire', 'water', 'earth', 'air'];
const X0 = -WING;
const X1 = DUEL_W + WING;
const ELEMENT_NAMES = Object.fromEntries(Object.entries(ELEMENTS).map(([k, v]) => [k, v.name]));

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


export function createDuelRenderer(opts = {}) {
  return createFightRenderer((ctx) => {
    const { fx, sfx, seenProj } = ctx;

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

    return {
      colors: ELEMENT_COLORS,
      names: ELEMENT_NAMES,
      skyTop: '#1d1840',
      wingShade: 'rgba(12, 10, 26, 0.42)',
      buildArena,
      colorOf: (v) => ELEMENT_COLORS[ELS[v] || 'fire'],
      ultName: (v) => ULTS[ELS[v] || 'fire'].name,
      ultOf: (el) => ULTS[el].name,
      superHint(me) {
        const M = MOVES[me.el];
        return { name: M.a2.name, ready: me.c2 <= 0 && me.chi >= M.a2.chi };
      },
      ambient(fx2, frame) {
        // Drifting embers
        if (Math.random() < 0.15) fx2.add(Math.random() * frame.lw - frame.m, DUEL_H, (Math.random() - 0.5) * 6, -12 - Math.random() * 10, 4, Math.random() < 0.5 ? '#ffb35c' : '#ff7a6a', 1, 0);
      },
      onEvent(e, now) {
        const [, k, x, y, v, d] = e;
        const el = ELS[v] || 'fire';
        const C = ELEMENT_COLORS[el];
        if (k === 'dot') {
          ctx.number(x, y, d, el === 'fire' ? '#ff9a3c' : C.light, '', now);
          fx.burst(x, y + 6, 3, [C.main, C.light], 30, 0.3, -30);
        } else if (k === 'skin') {
          fx.burst(x, y, 14, ['#9c7a52', '#c9a56e', '#5a4128'], 70, 0.5, 220, 2);
          sfx('skin');
        } else if (k === 'boom') {
          fx.burst(x, y, 22, ['#ffd36b', '#ff7a2f', '#b8322a', '#ffffff'], 100, 0.5, 160, 2);
          sfx('boom');
          ctx.shake(2.5);
        } else if (k === 'splash') {
          fx.burst(x, y, 24, ['#3f9bff', '#bfe6ff', '#ffffff'], 90, 0.6, 260);
          sfx('splash');
        } else if (k === 'crack') {
          fx.burst(x, y - 1, 6, ['#9c7a4a', '#5a4128'], 30, 0.4, 200);
          sfx('quake');
          ctx.shake(1.5);
        } else if (k === 'spikes') {
          fx.burst(x, y, 18, ['#9c7a4a', '#5a4128', '#d9c27a'], 90, 0.6, 280, 2);
          sfx('clash');
          ctx.shake(3.5);
        } else if (k === 'caught') {
          fx.burst(x, y, 16, ['#ffffff', '#bff3ee'], 70, 0.5, -20);
          sfx('wind');
        } else if (k === 'shatter' || k === 'break') {
          fx.burst(x, y, 18, ['#9c7a4a', '#5a4128', '#d9c27a'], 80, 0.6, 260, 2);
          sfx('clash');
        } else return false;
        return true;
      },
      drawBack(g, snap, now, _ctx, frame) {
        for (const w of snap.wl || []) drawWall(g, w);
        const ul = snap.ul || [];
        if (ul.some((u) => u[1] === 'r')) {
          // Meteor rain: the sky glows red.
          g.fillStyle = 'rgba(255, 70, 30, 0.12)';
          g.fillRect(-frame.m, 0, frame.lw, FLOOR_Y);
        }
        for (const u of ul) if (u[1] === 'q') drawQuake(g, u[2], now);
      },
      drawFront(g, snap, now) {
        for (const u of snap.ul || []) {
          if (u[1] === 'w') drawWave(g, u[2], u[3], now);
          else if (u[1] === 't') drawTornado(g, u[2], u[3], u[4], now);
        }
      },
      drawProjectile,
      fighterExtras(g, p, now) {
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
      },
    };
  }, opts);
}
