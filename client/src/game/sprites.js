// Pixel art defined as strings, rendered once into small canvases.
import { CAR_COLORS } from '@shared/race.js';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const OUTLINE = '#1b1430';

// Render rows of palette keys into a canvas with an automatic 1px outline.
function paint(rows, pal, { outline = OUTLINE, pad = 1 } = {}) {
  const h = rows.length;
  const w = rows[0].length;
  const c = makeCanvas(w + pad * 2, h + pad * 2);
  const g = c.getContext('2d');
  const solid = (x, y) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] !== '.';
  if (outline) {
    g.fillStyle = outline;
    for (let y = -1; y <= h; y++) {
      for (let x = -1; x <= w; x++) {
        if (solid(x, y)) continue;
        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) g.fillRect(x + pad, y + pad, 1, 1);
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = rows[y][x];
      if (k === '.') continue;
      g.fillStyle = pal[k] || '#ff00ff';
      g.fillRect(x + pad, y + pad, 1, 1);
    }
  }
  return c;
}

function flip(src) {
  const c = makeCanvas(src.width, src.height);
  const g = c.getContext('2d');
  g.translate(src.width, 0);
  g.scale(-1, 1);
  g.drawImage(src, 0, 0);
  return c;
}

// ---------------- Elemental fighters (12 x 16, facing right) ----------------
const BASE = [
  '............',
  '...hhhh.....',
  '..hhhhhh....',
  '..hhssss....',
  '..hssses....',
  '...sssss....',
  '....ttt.....',
  '...ppppp....',
  '..ppppppp...',
  '..sppppps...',
  '...ttttt....',
  '...ppppp....',
  '...qqqqq....',
  '...qq.qq....',
  '...qq.qq....',
  '...bb.bb....',
];

const FRAME_PATCH = {
  idle: {},
  idle2: { 9: '...ppppp....', 10: '..stttts....' },
  run1: { 9: '...pppppps..', 13: '..qq..qq....', 14: '.qq....qq...', 15: '.bb.....bb..' },
  run2: { 9: '..sppppp....', 13: '....qqq.....', 14: '....qqq.....', 15: '....bbb.....' },
  air: { 7: '..sppppps...', 9: '...ppppp....', 13: '...qqqqq....', 14: '....bbbb....', 15: '............' },
  cast: { 8: '..pppppppss.', 9: '..sppppp....', 13: '..qq..qq....', 14: '..qq...qq...', 15: '..bb...bb...' },
  shield: { 8: '..pppppppp..', 9: '...pppppss..' },
  hurt: { hurt: true, 13: '..qq.qq.....', 14: '..qq.qq.....', 15: '..bb.bb.....' },
};

const ELEMENT_LOOK = {
  fire: {
    pal: { h: '#2a1718', s: '#e8b28a', e: '#1b1430', t: '#f2b134', p: '#b8322a', q: '#4d1f22', b: '#2b1b17' },
    patch: [[0, 4, 'h'], [0, 5, 'h']],
  },
  water: {
    pal: { h: '#17183a', s: '#9a6443', e: '#0e0e22', t: '#c4ecff', p: '#2f6fd1', q: '#1f3a6e', b: '#3a2a20' },
    patch: [[3, 1, 'h'], [4, 1, 'h'], [5, 2, 'h'], [6, 2, 'h']],
  },
  earth: {
    pal: { h: '#2b1d0e', s: '#c58c5c', e: '#1b1430', t: '#d9c27a', p: '#4f8a3a', q: '#6b4a2a', b: '#3a2a1a' },
    patch: [[3, 3, 't'], [3, 4, 't'], [3, 5, 't'], [3, 6, 't'], [3, 7, 't'], [3, 1, 't'], [4, 1, 't']],
  },
  air: {
    pal: { h: '#e9eef2', s: '#f0c9a0', e: '#1b1430', t: '#5bc7c0', p: '#e9eef2', q: '#3f8f8f', b: '#3a3340' },
    patch: [[0, 4, 'h'], [0, 5, 'h'], [0, 6, 'h'], [3, 2, 'h'], [4, 2, 'h'], [5, 2, 'h']],
  },
};

export const ELEMENT_COLORS = {
  fire: { main: '#ff7a2f', light: '#ffd36b', dark: '#b8322a' },
  water: { main: '#3f9bff', light: '#bfe6ff', dark: '#1f4fa0' },
  earth: { main: '#9c7a4a', light: '#d9c27a', dark: '#5a4128' },
  air: { main: '#bff3ee', light: '#ffffff', dark: '#5bc7c0' },
};

function buildFrame(el, frame) {
  const look = ELEMENT_LOOK[el];
  const rows = BASE.map((r) => r.split(''));
  for (const [y, x, k] of look.patch) rows[y][x] = k;
  const patch = FRAME_PATCH[frame] || {};
  for (const key of Object.keys(patch)) {
    if (key === 'hurt') continue;
    rows[+key] = patch[key].split('');
  }
  if (patch.hurt) {
    // Head snaps back one pixel.
    for (let y = 0; y <= 6; y++) rows[y] = [...rows[y].slice(1), '.'];
  }
  return paint(rows.map((r) => r.join('')), look.pal);
}

function whiteOf(src) {
  const c = makeCanvas(src.width, src.height);
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

const fighterCache = new Map();
export function fighterSprite(el, frame, face, white = false) {
  const key = `${el}|${frame}|${face}|${white ? 1 : 0}`;
  let c = fighterCache.get(key);
  if (!c) {
    let base = fighterCache.get(`${el}|${frame}|1|0`);
    if (!base) {
      base = buildFrame(el, frame);
      fighterCache.set(`${el}|${frame}|1|0`, base);
    }
    c = face === 1 ? base : flip(base);
    if (white) c = whiteOf(c);
    fighterCache.set(key, c);
  }
  return c;
}

// ---------------- Cars (14 x 8, facing +x) ----------------
const CAR = [
  '..kk......kk..',
  '.cccccccccccc.',
  'rccwwcccccwwch',
  'cccwwlllllwwcc',
  'cccwwlllllwwcc',
  'rccwwcccccwwch',
  '.cccccccccccc.',
  '..kk......kk..',
];

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const f = (v) => Math.max(0, Math.min(255, Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt))));
  r = f(r);
  g = f(g);
  b = f(b);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
export { shade };

const carCache = new Map();
export function carSprite(colorIdx) {
  if (carCache.has(colorIdx)) return carCache.get(colorIdx);
  const col = CAR_COLORS[colorIdx] || CAR_COLORS[0];
  const pal = { c: col, l: shade(col, 0.35), w: '#2b3c5a', k: '#121212', h: '#fff6b0', r: '#ff3b3b' };
  const c = paint(CAR, pal, { outline: '#0d0b14' });
  carCache.set(colorIdx, c);
  return c;
}
