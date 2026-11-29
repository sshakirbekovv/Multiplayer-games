// Hero arena: a castle courtyard at night, weapons, arrows, fireballs,
// lightning and the class ultimates. Rounds, fighters and the HUD come from
// the shared fighting-game renderer.
import { DUEL_W, DUEL_H, FLOOR_Y, PLATFORMS, ST } from '@shared/duel.js';
import { HERO_PROJ_KINDS, HERO_MOVES, HERO_ULTS, CLASS_IDS, CLASSES, STORM_DELAY, PIERCE_AIM } from '@shared/heroes.js';
import { rng } from '@shared/util.js';
import { makeCanvas, CLASS_COLORS } from './sprites.js';
import { createFightRenderer, WING, TW } from './fightRender.js';

const X0 = -WING;
const X1 = DUEL_W + WING;
const CLASS_NAMES = Object.fromEntries(Object.entries(CLASSES).map(([k, v]) => [k, v.name]));
const TORCHES = [
  [4, 96],
  [DUEL_W - 4, 96],
  [131, 100],
  [189, 100],
];

function buildCastle() {
  const c = makeCanvas(TW, DUEL_H);
  const g = c.getContext('2d');
  g.translate(WING, 0);
  const R = rng(31);
  // Night sky in dithered bands.
  const bands = ['#090b20', '#0d1029', '#121633', '#171c3e', '#1d2249', '#252753', '#2e2d5c', '#3a3466', '#463b6c'];
  const bandH = 14;
  for (let i = 0; i < bands.length; i++) {
    g.fillStyle = bands[i];
    g.fillRect(X0, i * bandH, TW, bandH);
    if (i > 0) {
      g.fillStyle = bands[i - 1];
      for (let x = X0; x < X1; x += 2) g.fillRect(x, i * bandH, 1, 1);
    }
  }
  g.fillStyle = bands[bands.length - 1];
  g.fillRect(X0, bands.length * bandH, TW, DUEL_H);
  for (let i = 0; i < 110; i++) {
    g.fillStyle = R() < 0.25 ? '#fff6d0' : '#9fa8e8';
    g.fillRect(X0 + Math.floor(R() * TW), Math.floor(R() * 84), 1, 1);
  }
  // Moon with a soft halo and a few craters.
  const mx = 226;
  const my = 54;
  for (const [r, a] of [[24, 0.05], [19, 0.08], [16, 0.12]]) {
    g.fillStyle = `rgba(201, 211, 255, ${a})`;
    for (let y = -r; y <= r; y++) {
      const w = Math.floor(Math.sqrt(r * r - y * y));
      g.fillRect(mx - w, my + y, w * 2, 1);
    }
  }
  for (let y = -12; y <= 12; y++) {
    const w = Math.floor(Math.sqrt(144 - y * y));
    g.fillStyle = y < -4 ? '#fbf6df' : '#f1ecd2';
    g.fillRect(mx - w, my + y, w * 2, 1);
  }
  g.fillStyle = '#d8d1b0';
  for (const [x, y, w] of [[-5, -4, 3], [3, 2, 4], [-2, 6, 2], [5, -6, 2]]) g.fillRect(mx + x, my + y, w, 2);
  // Far hills.
  const ridge = (base, amp, color, seed) => {
    const r = rng(seed);
    let h = base;
    let v = 0;
    g.fillStyle = color;
    for (let x = X0; x < X1; x++) {
      v += (r() - 0.5) * 2;
      v *= 0.9;
      h = Math.max(base - amp, Math.min(base + amp * 0.4, h + v));
      g.fillRect(x, Math.round(h), 1, DUEL_H);
    }
  };
  ridge(112, 20, '#1b1a3a', 5);
  // Towers with pointed roofs and lit windows.
  const tower = (x, top, w) => {
    g.fillStyle = '#2c2b44';
    g.fillRect(x - w / 2, top, w, FLOOR_Y - top);
    g.fillStyle = '#24233a';
    g.fillRect(x + w / 2 - 3, top, 3, FLOOR_Y - top);
    g.fillStyle = '#5a1f2e';
    for (let k = 0; k < 18; k++) {
      const hw = Math.round(((w + 4) / 2) * (k / 18));
      g.fillRect(x - hw, top - 18 + k, hw * 2 + 1, 1);
    }
    g.fillStyle = '#7a2a3d';
    g.fillRect(x, top - 22, 1, 4);
    g.fillStyle = '#ffcf6b';
    g.fillRect(x - 2, top + 8, 2, 4);
    g.fillRect(x + 3, top + 20, 2, 4);
    g.fillStyle = '#ffeaa8';
    g.fillRect(x - 2, top + 8, 1, 1);
  };
  tower(-30, 62, 20);
  tower(66, 74, 22);
  tower(254, 74, 22);
  tower(DUEL_W + 32, 64, 20);
  // Curtain wall with battlements.
  g.fillStyle = '#34334c';
  g.fillRect(X0, 108, TW, FLOOR_Y - 108);
  for (let x = X0; x < X1; x += 12) g.fillRect(x, 102, 7, 6);
  g.fillStyle = '#2a293e';
  for (let row = 0; row < 7; row++) {
    const y = 110 + row * 7;
    g.fillRect(X0, y, TW, 1);
    for (let x = X0 + (row % 2) * 6; x < X1; x += 12) g.fillRect(x, y, 1, 7);
  }
  // The keep with a big arched gate.
  g.fillStyle = '#3d3b57';
  g.fillRect(135, 84, 50, FLOOR_Y - 84);
  for (let x = 135; x < 185; x += 10) g.fillRect(x, 79, 6, 5);
  g.fillStyle = '#16142a';
  for (let y = 0; y < 30; y++) {
    const w = y < 8 ? Math.round(Math.sqrt(64 - (8 - y) * (8 - y)) * 1.6) : 13;
    g.fillRect(160 - w, FLOOR_Y - 30 + y, w * 2, 1);
  }
  g.fillStyle = '#ffcf6b';
  g.fillRect(146, 92, 3, 5);
  g.fillRect(171, 92, 3, 5);
  // Banners on the wall.
  for (const bx of [100, 220]) {
    g.fillStyle = '#9e2235';
    g.fillRect(bx - 4, 110, 9, 18);
    g.fillRect(bx - 4, 128, 4, 3);
    g.fillRect(bx + 1, 128, 4, 3);
    g.fillStyle = '#ffd36b';
    g.fillRect(bx - 1, 115, 3, 3);
    g.fillRect(bx, 119, 1, 4);
    g.fillStyle = '#5a1420';
    g.fillRect(bx + 4, 110, 1, 18);
  }
  // Cobblestone courtyard.
  g.fillStyle = '#4a4458';
  g.fillRect(X0, FLOOR_Y, TW, DUEL_H - FLOOR_Y);
  g.fillStyle = '#8f87a3';
  g.fillRect(X0, FLOOR_Y, TW, 1);
  for (let row = 0; row < 4; row++) {
    const y = FLOOR_Y + 2 + row * 5;
    g.fillStyle = '#2f2a3c';
    g.fillRect(X0, y + 4, TW, 1);
    for (let x = X0 + (row % 2) * 5; x < X1; x += 10) {
      g.fillRect(x, y, 1, 4);
      g.fillStyle = '#5a536b';
      g.fillRect(x + 1, y, 8, 1);
      g.fillStyle = '#2f2a3c';
    }
  }
  // Stone pillars at the arena edges.
  for (const px of [0, DUEL_W - 8]) {
    g.fillStyle = '#3a3650';
    g.fillRect(px, 0, 8, FLOOR_Y);
    g.fillStyle = '#6a6488';
    g.fillRect(px + (px ? 0 : 7), 0, 1, FLOOR_Y);
    g.fillStyle = '#2a2740';
    for (let y = 6; y < FLOOR_Y; y += 9) g.fillRect(px + 1, y, 6, 1);
  }
  // Torch brackets.
  g.fillStyle = '#1e1b2e';
  for (const [x, y] of TORCHES) g.fillRect(x - 1, y, 3, 6);
  // Wooden platforms on iron brackets.
  for (const pl of PLATFORMS) {
    const w = pl.x2 - pl.x1;
    g.fillStyle = '#5f4329';
    g.fillRect(pl.x1, pl.y + 4, w, 2);
    g.fillStyle = '#9a7046';
    g.fillRect(pl.x1, pl.y + 1, w, 3);
    g.fillStyle = '#d1a46c';
    g.fillRect(pl.x1, pl.y, w, 1);
    g.fillStyle = '#6b4a2c';
    for (let x = pl.x1 + 9; x < pl.x2; x += 10) g.fillRect(x, pl.y + 1, 1, 3);
    g.fillStyle = '#3a3650';
    for (const bx of [pl.x1 + 4, pl.x2 - 6]) {
      g.fillRect(bx, pl.y + 6, 2, 4);
      g.fillRect(bx + 1, pl.y + 10, 1, 2);
    }
  }
  // Outside the pillars: same castle, dimmed so the arena stands out.
  g.fillStyle = 'rgba(8, 8, 20, 0.45)';
  g.fillRect(X0, 0, WING, DUEL_H);
  g.fillRect(DUEL_W, 0, WING, DUEL_H);
  return c;
}

// Jagged line between two points (lightning), freshly random every frame.
function zigzag(g, x1, y1, x2, y2, color, width = 1, jag = 4) {
  const n = Math.max(3, Math.round(Math.hypot(x2 - x1, y2 - y1) / 6));
  let px = x1;
  let py = y1;
  g.fillStyle = color;
  for (let i = 1; i <= n; i++) {
    const f = i / n;
    const nx = i === n ? x2 : x1 + (x2 - x1) * f + (Math.random() - 0.5) * jag;
    const ny = i === n ? y2 : y1 + (y2 - y1) * f + (Math.random() - 0.5) * jag;
    const steps = Math.max(1, Math.round(Math.hypot(nx - px, ny - py)));
    for (let k = 0; k <= steps; k++) {
      g.fillRect(Math.round(px + ((nx - px) * k) / steps), Math.round(py + ((ny - py) * k) / steps), width, width);
    }
    px = nx;
    py = ny;
  }
}

export function createHeroesRenderer(opts = {}) {
  return createFightRenderer((ctx) => {
    const { fx, sfx } = ctx;
    const swings = []; // { x, y, face, kind, t0 }
    const zaps = []; // { x, y, x2, y2, t0 }
    const strikes = []; // { x, y, t0 }
    const rings = []; // { x, y, t0, color }

    const cls = (v) => CLASS_IDS[v] || 'warrior';

    function drawTorch(g, x, y, now) {
      const f = Math.floor(now / 90 + x) % 3;
      g.fillStyle = '#b8322a';
      g.fillRect(x - 2, y - 4, 5, 4);
      g.fillStyle = '#ff7a2f';
      g.fillRect(x - 1, y - 6 - (f === 1 ? 1 : 0), 3, 5);
      g.fillStyle = '#ffd36b';
      g.fillRect(x, y - 5 - f, 1, 3);
      if (Math.random() < 0.12) fx.add(x + (Math.random() - 0.5) * 3, y - 7, (Math.random() - 0.5) * 8, -20 - Math.random() * 15, 0.6, Math.random() < 0.5 ? '#ffb35c' : '#ff7a2f', 1, -10);
      g.globalAlpha = 0.08 + f * 0.02;
      g.fillStyle = '#ffb35c';
      g.fillRect(x - 9, y - 14, 19, 18);
      g.globalAlpha = 1;
    }

    function drawProjectile(g, pr, now) {
      const [id, ki, x, y, vx, vy] = pr;
      const kind = HERO_PROJ_KINDS[ki];
      const X = Math.round(x);
      const Y = Math.round(y);
      const dir = vx >= 0 ? 1 : -1;
      const flick = Math.floor(now / 60 + id) % 2;
      if (ctx.seenProj.fresh(id)) sfx(kind === 'arrow' ? 'arrow' : 'shoot', 0);
      if (kind === 'arrow') {
        const a = Math.atan2(vy, vx);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        for (let i = 0; i <= 9; i++) {
          g.fillStyle = i < 2 ? '#eef0f8' : i > 7 ? (i % 2 ? '#f2f2f2' : '#d8343f') : '#c9a56e';
          g.fillRect(Math.round(x + 4 * ca - ca * i), Math.round(y + 4 * sa - sa * i), 1, 1);
        }
        g.fillStyle = '#8a6a42';
        g.fillRect(Math.round(x - ca * 8), Math.round(y - sa * 8) + 1, 1, 1);
        if (Math.random() < 0.3) fx.add(x - ca * 6, y - sa * 6, -vx * 0.05, 0, 0.18, '#ffffff', 1, 0);
        return;
      }
      const big = kind === 'bigbolt';
      const r = big ? 5 : 3;
      g.fillStyle = big ? '#6a2cc0' : '#b8322a';
      g.fillRect(X - r - 1, Y - r + 1, r * 2 + 2, r * 2 - 2);
      g.fillRect(X - r + 1, Y - r - 1, r * 2 - 2, r * 2 + 2);
      g.fillStyle = '#ff7a2f';
      g.fillRect(X - r, Y - r + 1, r * 2, r * 2 - 2);
      g.fillRect(X - r + 1, Y - r, r * 2 - 2, r * 2);
      g.fillStyle = flick ? '#ffd36b' : '#fff2b0';
      g.fillRect(X - (big ? 2 : 1), Y - (big ? 2 : 1), big ? 4 : 2, big ? 4 : 2);
      const trail = big ? 3 : 1;
      for (let i = 0; i < trail; i++) {
        fx.add(x - dir * r, y + (Math.random() - 0.5) * r * 1.6, -dir * 25, -12 - Math.random() * 20, 0.35, Math.random() < 0.5 ? '#ff7a2f' : big ? '#b48cff' : '#ffd36b', 1, -30);
      }
    }

    function drawSwings(g, now) {
      for (let i = swings.length - 1; i >= 0; i--) {
        const s = swings[i];
        const age = (now - s.t0) / (s.kind === 'slash' ? 160 : 110);
        if (age >= 1 || age < 0) {
          swings.splice(i, 1);
          continue;
        }
        g.globalAlpha = 1 - age;
        if (s.kind === 'slash') {
          // Wide crescent in front of the warrior.
          const cx = s.x - s.face * 8;
          for (let a = -1.25; a <= 1.25; a += 0.07) {
            const sweep = a < -1.25 + 2.5 * (0.3 + age * 1.4);
            if (!sweep) continue;
            for (const [r, col] of [[14, '#ffffff'], [13, '#ffe0a8'], [12, '#ff9a3c']]) {
              g.fillStyle = col;
              g.fillRect(Math.round(cx + Math.cos(a) * r * s.face), Math.round(s.y + Math.sin(a) * r), 1, 1);
            }
          }
        } else {
          // Two quick crossed cuts.
          g.fillStyle = '#ffd9df';
          for (let k = -5; k <= 5; k++) {
            g.fillRect(Math.round(s.x + k * 0.9 * s.face), Math.round(s.y + k * 0.7), 1, 1);
            g.fillRect(Math.round(s.x + k * 0.9 * s.face), Math.round(s.y - k * 0.7), 1, 1);
          }
        }
        g.globalAlpha = 1;
      }
    }

    function drawWeapon(g, p, now) {
      if (p.st === ST.KO) return;
      const f = p.f;
      const casting = p.st === ST.CAST;
      const hx = f === 1 ? p.x + 2 : p.x - 3; // front hand
      const bx = f === 1 ? p.x - 4 : p.x + 3; // back hand
      const hy = Math.round(p.y - 7);
      const px = (x, y, c) => {
        g.fillStyle = c;
        g.fillRect(Math.round(x), Math.round(y), 1, 1);
      };
      if (p.el === 'warrior') {
        // Shield on the back arm.
        g.fillStyle = '#c0303a';
        g.fillRect(Math.round(bx) - 1, hy - 3, 3, 5);
        px(bx, hy - 1, '#ffd36b');
        if (casting) {
          for (let i = 1; i <= 9; i++) px(hx + f * i, hy - 1, i > 7 ? '#ffffff' : '#dfe6f0');
          px(hx, hy - 2, '#ffd36b');
          px(hx, hy, '#ffd36b');
        } else {
          for (let i = 1; i <= 9; i++) px(hx + f, hy - i, i > 7 ? '#ffffff' : '#dfe6f0');
          px(hx, hy - 1, '#ffd36b');
          px(hx + f * 2, hy - 1, '#ffd36b');
          px(hx + f, hy + 1, '#8a6a42');
        }
      } else if (p.el === 'mage') {
        const tilt = casting ? 3 : 0;
        for (let i = -6; i <= 9; i++) px(hx + f * (1 + (tilt * Math.max(0, i)) / 9), hy - i, '#6b4a2c');
        const ox = hx + f * (1 + tilt);
        const oy = hy - 11;
        const pulse = Math.floor(now / 120) % 2;
        g.fillStyle = p.nx ? '#ff7a2f' : '#b48cff';
        g.fillRect(Math.round(ox) - 1, oy - 1, 3, 3);
        px(ox, oy, pulse ? '#ffffff' : '#ffd36b');
        if (p.nx && Math.random() < 0.4) fx.add(ox, oy, (Math.random() - 0.5) * 10, -10, 0.4, '#ffb35c', 1, -20);
      } else if (p.el === 'archer') {
        const bowX = hx + f * 2;
        for (let i = -5; i <= 5; i++) px(bowX + f * (Math.abs(i) < 4 ? 1 : 0), hy + i - 1, '#8a5a2c');
        const pull = casting ? -2 : 0;
        for (let i = -4; i <= 4; i++) px(bowX + f * (pull * (1 - Math.abs(i) / 4)), hy + i - 1, '#e8e8e8');
        if (casting) for (let i = 0; i < 6; i++) px(bowX + f * (pull + i), hy - 1, i > 4 ? '#eef0f8' : '#c9a56e');
      } else if (p.el === 'assassin') {
        for (let i = 1; i <= 3; i++) px(hx + f * i, hy - i + 1, i === 3 ? '#ffffff' : '#c9ced8');
        for (let i = 1; i <= 3; i++) px(bx - f * (i - 1), hy + i, i === 3 ? '#ffffff' : '#c9ced8');
        if (p.cr > 0 && Math.random() < 0.5) fx.add(hx + f * 3, hy - 2, (Math.random() - 0.5) * 12, -12, 0.3, '#ff4d5e', 1, 0);
      }
    }

    return {
      colors: CLASS_COLORS,
      names: CLASS_NAMES,
      skyTop: '#090b20',
      wingShade: 'rgba(8, 8, 20, 0.45)',
      buildArena: buildCastle,
      colorOf: (v) => CLASS_COLORS[cls(v)],
      ultName: (v) => HERO_ULTS[cls(v)].name,
      ultOf: (el) => HERO_ULTS[el].name,
      superHint(me) {
        const M = HERO_MOVES[me.el];
        return { name: M.a2.name, ready: me.c2 <= 0 && me.chi >= M.a2.chi };
      },
      fighterAlpha(p, isSelf) {
        if (!p.iv || p.st === ST.KO) return 1;
        return isSelf ? 0.4 : 0.07;
      },
      ambient(fx2, frame) {
        // Fireflies drifting over the courtyard.
        if (Math.random() < 0.05) fx2.add(Math.random() * frame.lw - frame.m, 120 + Math.random() * 30, (Math.random() - 0.5) * 8, -4, 2.5, '#d6f57a', 1, 0);
      },
      onEvent(e, now) {
        const [, k, x, y, v, d, x2, y2] = e;
        const C = CLASS_COLORS[cls(v)];
        if (k === 'slash' || k === 'stab') {
          swings.push({ x, y, face: d >= 0 ? 1 : -1, kind: k, t0: now });
          sfx(k);
        } else if (k === 'crit') {
          fx.burst(x, y, 18, ['#ffffff', '#ffe08a', C.main], 100, 0.45, 160);
          sfx('crit');
          ctx.shake(2.5);
          ctx.number(x, y - 10, d, '#ffe08a', '', now, 5);
          ctx.text(x, y - 18, 'КРИТ!', '#ff5d6c', now, 3.5);
        } else if (k === 'dodge') {
          fx.burst(x, y, 8, ['#4a4466', '#8a7cff'], 40, 0.4, -20);
          ctx.text(x, y - 6, 'Уворот', '#c9c2e8', now, 3.5);
          sfx('dodge');
        } else if (k === 'zap') {
          zaps.push({ x, y, x2, y2, t0: now });
          fx.burst(x2, y2, 10, ['#ffffff', '#b9a3ff'], 60, 0.3, 0);
          sfx('zap');
        } else if (k === 'bolt') {
          strikes.push({ x, y, t0: now });
          fx.burst(x, y - 2, 16, ['#ffffff', '#b9a3ff', '#ffe08a'], 90, 0.4, 120);
          sfx('zap');
          ctx.shake(3);
        } else if (k === 'pierce') {
          sfx('boom');
          ctx.shake(3);
          ctx.flash('#ffe08a', now, 160);
        } else if (k === 'roar') {
          rings.push({ x, y, t0: now, color: '#ff9a3c' });
          fx.burst(x, y, 24, ['#ff5d3c', '#ff9a3c', '#ffe0a8'], 110, 0.5, 60);
          sfx('roar');
          ctx.shake(4);
        } else if (k === 'blink') {
          fx.burst(x, y, 14, ['#24203a', '#4a4466', '#8a7cff'], 50, 0.45, -30, 2);
          sfx('blink');
        } else if (k === 'charge') {
          fx.burst(x - d * 6, y + 7, 8, ['#8f87a3', '#5a536b'], 40, 0.4, 60);
          sfx('slash');
        } else if (k === 'bash') {
          fx.burst(x, y - 6, 10, ['#ffe08a', '#ffffff'], 50, 0.6, -10);
          ctx.text(x, y - 14, 'Оглушён', '#ffe08a', now, 3.5);
          sfx('block');
        } else if (k === 'boom') {
          fx.burst(x, y, 24, ['#ffd36b', '#ff7a2f', '#b48cff', '#ffffff'], 110, 0.5, 120, 2);
          sfx('boom');
          ctx.shake(2.5);
        } else if (k === 'shoot') {
          if (v !== 2) sfx('cast');
        } else return false;
        return true;
      },
      drawBack(g, snap, now) {
        for (const [x, y] of TORCHES) drawTorch(g, x, y, now);
        for (const u of snap.ul || []) {
          if (u[1] === 's') {
            // Storm: a cloud gathers over each mark, the mark blinks faster and faster.
            for (const [x, y, t] of u[2]) {
              if (t >= STORM_DELAY) continue;
              const k = t / STORM_DELAY;
              g.fillStyle = 'rgba(30, 26, 60, 0.85)';
              g.fillRect(Math.round(x - 10), 40, 21, 5);
              g.fillRect(Math.round(x - 7), 37, 15, 3);
              g.fillStyle = '#6a5fa8';
              g.fillRect(Math.round(x - 7), 37, 15, 1);
              if (Math.floor(now / (140 - k * 100)) % 2) {
                const r = Math.round(8 - k * 4);
                g.fillStyle = '#ffe08a';
                for (let a = 0; a < 16; a += 2) g.fillRect(Math.round(x + Math.cos((a / 16) * Math.PI * 2) * r), Math.round(y - 1 + Math.sin((a / 16) * Math.PI * 2) * 2), 1, 1);
                g.fillRect(Math.round(x), Math.round(y) - 6, 1, 3);
              }
            }
          } else if (u[1] === 'p' && !u[6]) {
            // The archer's aim: a red line across the arena that gets brighter.
            const [, , x, y, dir, t] = u;
            const k = Math.min(1, t / PIERCE_AIM);
            g.globalAlpha = 0.25 + 0.6 * k;
            g.fillStyle = '#ff5d6c';
            const end = dir > 0 ? DUEL_W + WING : -WING;
            for (let xx = x + dir * 6; dir > 0 ? xx < end : xx > end; xx += dir * 3) g.fillRect(Math.round(xx), Math.round(y), 2, 1);
            g.globalAlpha = 1;
            if (Math.random() < 0.6) fx.add(x + dir * 6, y, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, 0.25, '#ffe08a', 1, 0);
          }
        }
      },
      drawFront(g, snap, now) {
        drawSwings(g, now);
        for (const u of snap.ul || []) {
          if (u[1] === 'p' && u[6]) {
            // Fired: a beam of light through everyone on the line.
            const [, , x, y, dir, t] = u;
            const k = Math.max(0, 1 - (t - PIERCE_AIM) / 0.3);
            const end = dir > 0 ? DUEL_W + WING : -WING;
            const left = Math.min(x, end);
            const w = Math.abs(end - x);
            g.globalAlpha = k;
            g.fillStyle = '#ffe08a';
            g.fillRect(Math.round(left), Math.round(y) - 3, Math.round(w), 6);
            g.fillStyle = '#ffffff';
            g.fillRect(Math.round(left), Math.round(y) - 1, Math.round(w), 2);
            g.globalAlpha = 1;
          }
        }
        for (let i = zaps.length - 1; i >= 0; i--) {
          const z = zaps[i];
          if (now - z.t0 > 180) {
            zaps.splice(i, 1);
            continue;
          }
          zigzag(g, z.x, z.y, z.x2, z.y2, '#b9a3ff', 2, 6);
          zigzag(g, z.x, z.y, z.x2, z.y2, '#ffffff', 1, 4);
        }
        for (let i = strikes.length - 1; i >= 0; i--) {
          const s = strikes[i];
          if (now - s.t0 > 220) {
            strikes.splice(i, 1);
            continue;
          }
          zigzag(g, s.x, 40, s.x, s.y, '#b9a3ff', 3, 8);
          zigzag(g, s.x, 40, s.x, s.y, '#ffffff', 1, 5);
        }
        for (let i = rings.length - 1; i >= 0; i--) {
          const r = rings[i];
          const age = (now - r.t0) / 350;
          if (age >= 1) {
            rings.splice(i, 1);
            continue;
          }
          const rad = 6 + age * 56;
          g.globalAlpha = 1 - age;
          g.fillStyle = r.color;
          for (let a = 0; a < 40; a++) {
            const ang = (a / 40) * Math.PI * 2;
            g.fillRect(Math.round(r.x + Math.cos(ang) * rad), Math.round(r.y + Math.sin(ang) * rad * 0.45), 2, 1);
          }
          g.globalAlpha = 1;
        }
      },
      drawProjectile,
      fighterBehind(g, p, now) {
        if (!p.rg || p.st === ST.KO) return;
        // Berserk rage: a flickering red glow.
        const a = g.globalAlpha;
        g.globalAlpha = a * (0.25 + (Math.floor(now / 80) % 2) * 0.12);
        g.fillStyle = '#ff3c28';
        g.fillRect(Math.round(p.x - 7), Math.round(p.y - 19), 14, 19);
        g.globalAlpha = a;
        if (Math.random() < 0.5) fx.add(p.x + (Math.random() - 0.5) * 10, p.y - Math.random() * 14, 0, -25, 0.4, Math.random() < 0.5 ? '#ff5d3c' : '#ffb35c', 1, -20);
      },
      fighterExtras: drawWeapon,
    };
  }, opts);
}
