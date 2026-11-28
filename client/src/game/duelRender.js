import { DUEL_W, DUEL_H, FLOOR_Y, PLATFORMS, PROJ_KINDS, ST, ELEMENTS, MOVES, WINS_NEEDED } from '@shared/duel.js';
import { rng } from '@shared/util.js';
import { fighterSprite, makeCanvas, ELEMENT_COLORS } from './sprites.js';
import { Particles, Seen } from './particles.js';
import { play } from './sfx.js';

const ELS = ['fire', 'water', 'earth', 'air'];

function buildArena() {
  const c = makeCanvas(DUEL_W, DUEL_H);
  const g = c.getContext('2d');
  const R = rng(7);
  // Dusk sky in dithered bands.
  const bands = ['#1d1840', '#271f4e', '#35265c', '#4b2d66', '#663669', '#8a426a', '#b05467', '#d46d5e', '#ee9158', '#f7b465'];
  const bandH = 13;
  for (let i = 0; i < bands.length; i++) {
    g.fillStyle = bands[i];
    g.fillRect(0, i * bandH, DUEL_W, bandH);
    if (i > 0) {
      g.fillStyle = bands[i - 1];
      for (let x = 0; x < DUEL_W; x++) {
        if (x % 2 === 0) g.fillRect(x, i * bandH, 1, 1);
        if (x % 4 === 0) g.fillRect(x + 1, i * bandH + 2, 1, 1);
      }
    }
  }
  g.fillStyle = bands[bands.length - 1];
  g.fillRect(0, bands.length * bandH, DUEL_W, DUEL_H);
  // Stars
  for (let i = 0; i < 60; i++) {
    const y = Math.floor(R() * 50);
    g.fillStyle = R() < 0.3 ? '#fff3c4' : '#b9a9e8';
    g.fillRect(Math.floor(R() * DUEL_W), y, 1, 1);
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
    for (let x = 0; x < DUEL_W; x++) {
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
  // Lanterns floating in the distance
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(R() * DUEL_W);
    const y = 40 + Math.floor(R() * 60);
    g.fillStyle = '#ffb35c';
    g.fillRect(x, y, 2, 2);
    g.fillStyle = '#ffe2a0';
    g.fillRect(x, y, 1, 1);
  }
  // Courtyard floor
  g.fillStyle = '#3a2d4a';
  g.fillRect(0, FLOOR_Y, DUEL_W, DUEL_H - FLOOR_Y);
  g.fillStyle = '#a58fb0';
  g.fillRect(0, FLOOR_Y, DUEL_W, 1);
  g.fillStyle = '#6f5b80';
  g.fillRect(0, FLOOR_Y + 1, DUEL_W, 2);
  for (let row = 0; row < 3; row++) {
    const y = FLOOR_Y + 3 + row * 6;
    g.fillStyle = '#56456a';
    g.fillRect(0, y, DUEL_W, 5);
    g.fillStyle = '#2b2138';
    g.fillRect(0, y + 5, DUEL_W, 1);
    for (let x = (row % 2) * 8; x < DUEL_W; x += 16) g.fillRect(x, y, 1, 5);
    g.fillStyle = '#665379';
    for (let x = (row % 2) * 8 + 1; x < DUEL_W; x += 16) g.fillRect(x, y, 14, 1);
  }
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
  let banner = null; // { text, sub, until, color }
  let shake = 0;

  function onEvent(e) {
    const [, k, x, y, v] = e;
    const el = ELS[v] || 'fire';
    const C = ELEMENT_COLORS[el];
    if (k === 'hit') {
      fx.burst(x, y, 14, [C.light, C.main, '#ffffff'], 90, 0.45, 160);
      sfx('hit');
      shake = Math.max(shake, 2);
    } else if (k === 'block') {
      fx.burst(x, y, 8, ['#ffffff', C.light], 60, 0.3, 60);
      sfx('block');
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
    if (seenProj.fresh(id) && kind !== 'flame') {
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
    draw(g, snap, { now, dt, selfId }) {
      fx.step(dt);
      if (!snap) {
        g.drawImage(bg, 0, 0);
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
      for (const e of snap.ev || []) if (seen.fresh(e[0])) onEvent(e);

      shake = Math.max(0, shake - dt * 12);
      const sx = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
      const sy = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
      g.save();
      g.translate(sx, sy);
      g.drawImage(bg, 0, 0);
      // Drifting embers
      if (Math.random() < 0.15) fx.add(Math.random() * DUEL_W, DUEL_H, (Math.random() - 0.5) * 6, -12 - Math.random() * 10, 4, Math.random() < 0.5 ? '#ffb35c' : '#ff7a6a', 1, 0);
      for (const w of snap.wl || []) drawWall(g, w);
      for (const p of snap.ps) drawFighter(g, p, now, p.id === selfId);
      for (const pr of snap.pr || []) drawProjectile(g, pr, now);
      fx.draw(g);
      g.restore();

      // Bars (pixel style)
      const [a, b] = snap.ps;
      const drawBars = (p, left) => {
        if (!p) return;
        const x = left ? 10 : DUEL_W - 10 - 112;
        const C = ELEMENT_COLORS[p.el];
        bar(g, x, 14, 112, 6, p.hp / 100, p.hp > 30 ? '#6be38f' : '#ff5d6c', '#3a2140', left ? 1 : -1);
        bar(g, left ? x : x + 32, 23, 80, 3, p.chi / 100, C.main, '#2a2350', left ? 1 : -1);
        for (let i = 0; i < WINS_NEEDED; i++) {
          const px = left ? x + 116 + i * 7 : x - 10 - i * 7;
          g.fillStyle = '#120d24';
          g.fillRect(px - 1, 14, 6, 6);
          g.fillStyle = i < p.w ? '#ffe08a' : '#3a2d4a';
          g.fillRect(px, 15, 4, 4);
        }
      };
      drawBars(a, true);
      drawBars(b, false);
    },
    overlay(h, snap, { now, selfId }) {
      if (!snap) return;
      const [a, b] = snap.ps;
      if (a) h.text(a.n, 10, 3, { size: 5, color: '#f4ead7' });
      if (b) h.text(b.n, DUEL_W - 10, 3, { size: 5, color: '#f4ead7', align: 'right' });
      if (a) h.text(ELEMENTS[a.el].name, 10, 29, { size: 4, color: ELEMENT_COLORS[a.el].light });
      if (b) h.text(ELEMENTS[b.el].name, DUEL_W - 10, 29, { size: 4, color: ELEMENT_COLORS[b.el].light, align: 'right' });
      h.text(String(snap.rt ?? ''), DUEL_W / 2, 6, { size: 10, color: snap.rt <= 10 ? '#ff5d6c' : '#ffe08a', align: 'center' });
      h.text(`Раунд ${snap.rd}`, DUEL_W / 2, 20, { size: 4, color: '#a99fc6', align: 'center' });

      const me = snap.ps.find((p) => p.id === selfId);
      if (me && snap.ph === 'fight') {
        const M = MOVES[me.el];
        const ready = me.c2 <= 0 && me.chi >= M.a2.chi;
        h.text(ready ? `★ ${M.a2.name}` : `${M.a2.name}…`, DUEL_W / 2, DUEL_H - 9, {
          size: 4,
          color: ready ? ELEMENT_COLORS[me.el].light : '#7d7299',
          align: 'center',
        });
      }
      if (banner && now < banner.until) {
        h.text(banner.text, DUEL_W / 2, 66, { size: 14, color: banner.color, align: 'center' });
        if (banner.sub) h.text(banner.sub, DUEL_W / 2, 88, { size: 6, color: '#f4ead7', align: 'center' });
      }
    },
  };
}
