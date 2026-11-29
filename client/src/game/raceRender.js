// Race seen from behind the car (third person, no 3D library): the track art
// is the ground in perspective, everything else is a sprite.
import { RACE_VIEW_W, RACE_VIEW_H, CAR_COLORS, ITEM_KINDS, ITEM_NAMES } from '@shared/race.js';
import { getTrack, nearestIndex } from '@shared/tracks.js';
import { rng, wrapAngle, lerpAngle } from '@shared/util.js';
import { makeCanvas, paint, shade } from './sprites.js';
import { Seen } from './particles.js';
import { play } from './sfx.js';

const VW_MAX = 560; // widest view for wide phone screens

function strokeMask(track, width) {
  const m = makeCanvas(track.w, track.h);
  const g = m.getContext('2d');
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = '#fff';
  g.beginPath();
  track.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.closePath();
  g.stroke();
  return g.getImageData(0, 0, track.w, track.h).data;
}

function buildTrackArt(track) {
  const W = track.w;
  const H = track.h;
  const R = rng(track.id.length * 977 + 3);
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');

  const road = strokeMask(track, track.width);
  const curb = strokeMask(track, track.width + 8);
  const edge = strokeMask(track, track.width + 12);

  // Curb stripe colors: quads alternating every two samples.
  const sc = makeCanvas(W, H);
  const sg = sc.getContext('2d');
  const n = track.pts.length;
  const half = track.width / 2 + 7;
  for (let i = 0; i < n; i++) {
    const a = track.pts[i];
    const b = track.pts[(i + 1) % n];
    const na = { x: -Math.sin(a.a), y: Math.cos(a.a) };
    const nb = { x: -Math.sin(b.a), y: Math.cos(b.a) };
    sg.fillStyle = Math.floor(i / 2) % 2 ? '#d83a3a' : '#f2f2f2';
    sg.beginPath();
    sg.moveTo(a.x + na.x * half, a.y + na.y * half);
    sg.lineTo(b.x + nb.x * half, b.y + nb.y * half);
    sg.lineTo(b.x - nb.x * half, b.y - nb.y * half);
    sg.lineTo(a.x - na.x * half, a.y - na.y * half);
    sg.closePath();
    sg.fill();
  }
  const stripe = sg.getImageData(0, 0, W, H).data;

  const img = g.createImageData(W, H);
  const d = img.data;
  const set = (i, hex, jitter = 0) => {
    const j = jitter ? Math.floor((R() - 0.5) * jitter) : 0;
    d[i] = Math.max(0, Math.min(255, ((hex >> 16) & 255) + j));
    d[i + 1] = Math.max(0, Math.min(255, ((hex >> 8) & 255) + j));
    d[i + 2] = Math.max(0, Math.min(255, (hex & 255) + j));
    d[i + 3] = 255;
  };
  for (let y = 0; y < H; y++) {
    const mow = Math.floor(y / 18) % 2 === 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (road[i + 3] >= 128) set(i, 0x4a4a57, 10);
      else if (curb[i + 3] >= 128) set(i, stripe[i + 1] > 170 ? 0xf2f2f2 : 0xd83a3a);
      else if (edge[i + 3] >= 128) set(i, 0x2f6b34);
      else {
        const r = R();
        set(i, r < 0.04 ? 0x357d37 : r > 0.97 ? 0x52a24a : mow ? 0x3f8f3d : 0x449842);
      }
    }
  }
  g.putImageData(img, 0, 0);

  // Center dashes
  g.fillStyle = '#cfcfd8';
  for (let i = 0; i < n; i++) if (i % 6 < 2) g.fillRect(Math.round(track.pts[i].x) - 1, Math.round(track.pts[i].y) - 1, 2, 2);

  // Start / finish line (checkered)
  const s0 = track.pts[0];
  const tx = Math.cos(s0.a);
  const ty = Math.sin(s0.a);
  const nx = -ty;
  const ny = tx;
  for (let k = -track.width / 2; k < track.width / 2; k += 1) {
    for (let along = 0; along < 6; along += 1) {
      const dark = (Math.floor((k + 100) / 3) + Math.floor(along / 3)) % 2;
      g.fillStyle = dark ? '#151515' : '#f5f5f5';
      g.fillRect(Math.round(s0.x + nx * k + tx * (along - 3)), Math.round(s0.y + ny * k + ty * (along - 3)), 2, 2);
    }
  }
  // Grid boxes
  g.fillStyle = '#e8e8ef';
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2);
    const lat = i % 2 ? 13 : -13;
    const back = 22 + row * 22 - 6;
    const bx = s0.x - tx * back + nx * lat;
    const by = s0.y - ty * back + ny * lat;
    for (let k = -5; k <= 5; k++) g.fillRect(Math.round(bx + nx * k), Math.round(by + ny * k), 1, 1);
  }

  const farFromTrack = (x, y, margin) => {
    const i = nearestIndex(track, x, y, -1);
    const p = track.pts[i];
    return Math.hypot(p.x - x, p.y - y) > track.width / 2 + margin;
  };

  // Grandstand by the start straight, outside the track.
  {
    const off = -(track.width / 2 + 26);
    const cx = s0.x + nx * off + tx * 40;
    const cy = s0.y + ny * off + ty * 40;
    const w = 70;
    const h = 16;
    if (cx - w / 2 > 4 && cy - h / 2 > 4) {
      g.fillStyle = '#2b2138';
      g.fillRect(Math.round(cx - w / 2 - 1), Math.round(cy - h / 2 - 1), w + 2, h + 2);
      g.fillStyle = '#6f5b80';
      g.fillRect(Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
      const crowd = ['#e84b4b', '#ffc53d', '#3f8cff', '#f2f2f2', '#3ccf78', '#ff8a3d'];
      for (let yy = 0; yy < h - 4; yy += 3) {
        for (let xx = 1; xx < w - 1; xx += 2) {
          if (R() < 0.8) {
            g.fillStyle = crowd[Math.floor(R() * crowd.length)];
            g.fillRect(Math.round(cx - w / 2 + xx), Math.round(cy - h / 2 + 2 + yy), 1, 2);
          }
        }
      }
      g.fillStyle = '#b05467';
      g.fillRect(Math.round(cx - w / 2), Math.round(cy - h / 2), w, 2);
    }
  }

  // Trees, bushes, flowers
  const tree = (x, y, r) => {
    g.fillStyle = 'rgba(16,40,20,0.55)';
    g.beginPath();
    g.arc(x + 2, y + 3, r, 0, Math.PI * 2);
    g.fill();
    for (let yy = -r; yy <= r; yy++) {
      for (let xx = -r; xx <= r; xx++) {
        const dd = xx * xx + yy * yy;
        if (dd > r * r) continue;
        const edgeP = dd > (r - 1.2) * (r - 1.2);
        const hl = xx + yy < -r * 0.6;
        g.fillStyle = edgeP ? '#1f4a26' : hl ? '#5fb24f' : (xx * 7 + yy * 13) % 5 === 0 ? '#2b6a2e' : '#367d35';
        g.fillRect(Math.round(x + xx), Math.round(y + yy), 1, 1);
      }
    }
  };
  // Big trees stand up as sprites in the 3D view (only their shadow is on
  // the ground); bushes stay flat.
  const trees = [];
  const count = Math.floor((W * H) / 7000);
  for (let i = 0; i < count; i++) {
    const x = 10 + R() * (W - 20);
    const y = 10 + R() * (H - 20);
    if (!farFromTrack(x, y, 18)) continue;
    if (R() < 0.6) {
      const r = 4 + Math.floor(R() * 4);
      trees.push({ x, y, k: 1.2 + r * 0.22 });
      g.fillStyle = 'rgba(16,40,20,0.45)';
      g.beginPath();
      g.ellipse(x, y, r + 2, (r + 2) * 0.6, 0, 0, Math.PI * 2);
      g.fill();
    } else tree(x, y, 2 + Math.floor(R() * 2));
  }
  // Boost pads, painted on the road.
  for (const b of track.boosts) {
    g.save();
    g.translate(Math.round(b.x), Math.round(b.y));
    g.rotate(b.a);
    g.fillStyle = '#5a4a12';
    g.fillRect(-11, -8, 22, 16);
    g.fillStyle = '#ffc53d';
    g.fillRect(-10, -7, 20, 14);
    g.fillStyle = '#e0761f';
    for (let i = 0; i < 3; i++) {
      const x0 = -8 + i * 6;
      for (let r = 0; r < 6; r++) {
        g.fillRect(x0 + r, -6 + r, 2, 1);
        g.fillRect(x0 + r, 5 - r, 2, 1);
      }
    }
    g.restore();
  }
  for (let i = 0; i < count * 3; i++) {
    const x = Math.floor(R() * W);
    const y = Math.floor(R() * H);
    if (!farFromTrack(x, y, 8)) continue;
    g.fillStyle = R() < 0.5 ? '#ffe36b' : '#f5f5f5';
    g.fillRect(x, y, 1, 1);
  }
  // Tyre barriers outside the sharpest corners
  for (let i = 0; i < n; i += 3) {
    const a = track.pts[i];
    const b = track.pts[(i + 8) % n];
    const turn = wrapAngle(b.a - a.a);
    if (Math.abs(turn) < 0.55) continue;
    const side = turn > 0 ? -1 : 1;
    const off = side * (track.width / 2 + 14);
    const x = a.x - Math.sin(a.a) * off;
    const y = a.y + Math.cos(a.a) * off;
    if (!farFromTrack(x, y, 10)) continue;
    g.fillStyle = '#151515';
    g.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5);
    g.fillStyle = i % 2 ? '#f2f2f2' : '#d83a3a';
    g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
    g.fillStyle = '#2a2a2a';
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  return { canvas: c, trees };
}

function buildMinimap(track) {
  const s = Math.min(84 / track.w, 60 / track.h);
  const w = Math.ceil(track.w * s) + 4;
  const h = Math.ceil(track.h * s) + 4;
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(18,13,36,0.75)';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#cfcfd8';
  for (const p of track.pts) g.fillRect(Math.round(2 + p.x * s), Math.round(2 + p.y * s), 1, 1);
  const s0 = track.pts[0];
  g.fillStyle = '#ffe08a';
  g.fillRect(Math.round(2 + s0.x * s) - 1, Math.round(2 + s0.y * s) - 1, 3, 3);
  return { c, s };
}

const art = new Map();
function trackArt(id) {
  if (!art.has(id)) {
    const t = getTrack(id);
    const { canvas, trees } = buildTrackArt(t);
    const tex = new Uint32Array(canvas.getContext('2d').getImageData(0, 0, t.w, t.h).data.buffer);
    art.set(id, { track: t, tex, trees, mini: buildMinimap(t) });
  }
  return art.get(id);
}

export function fmtTime(t) {
  if (t == null) return '—';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

// ---------------- third-person view ----------------
// The floor is the top-down track art seen in perspective (every screen row
// below the horizon is one line across the ground, sampled pixel by pixel);
// cars, trees, boxes and rockets are sprites scaled by distance.
const HORIZON = 64;
const CAM_H = 26; // camera height, world units
const FOCAL = 190; // px
const CAM_BACK = 46; // camera distance behind the car
const FAR = 1150;
const FOG_FROM = 380;
const SKY_TOP = '#4aa3ff';
const SKY_LOW = '#cfe9ff';
const FOG = 0xffffe9cf; // ABGR of #cfe9ff
const GRASS_A = 0xff3d8f3f;
const GRASS_B = 0xff429844;
const SQUASH = 0.5; // how flat the ground looks from the camera

function mix32(c, f, k) {
  const r = (c & 255) + (((f & 255) - (c & 255)) * k) | 0;
  const g = ((c >> 8) & 255) + ((((f >> 8) & 255) - ((c >> 8) & 255)) * k) | 0;
  const b = ((c >> 16) & 255) + ((((f >> 16) & 255) - ((c >> 16) & 255)) * k) | 0;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

// Wide panorama behind the horizon: mountains, hills, clouds. Wraps around.
const PANO_W = 1024;
let pano = null;
function panorama() {
  if (pano) return pano;
  const c = makeCanvas(PANO_W, HORIZON);
  const g = c.getContext('2d');
  const R = rng(4242);
  const ridge = (base, amp, col, seed, rough) => {
    const r = rng(seed);
    let h = base;
    let v = 0;
    g.fillStyle = col;
    for (let x = 0; x < PANO_W; x++) {
      v = (v + (r() - 0.5) * rough) * 0.94;
      h = Math.max(base - amp, Math.min(base + amp * 0.3, h + v));
      // Blend the ends so the strip wraps without a seam.
      const e = Math.min(x, PANO_W - x) / 40;
      const hh = e < 1 ? base + (h - base) * e : h;
      g.fillRect(x, Math.round(hh), 1, HORIZON);
    }
  };
  for (let i = 0; i < 14; i++) {
    const cx = R() * PANO_W;
    const cy = 8 + R() * 22;
    const w = 18 + R() * 30;
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let k = 0; k < 5; k++) {
      const ox = (R() - 0.5) * w;
      const r = 3 + R() * 5;
      g.fillRect(Math.round(cx + ox - r), Math.round(cy - r / 2), Math.round(r * 2), Math.round(r));
    }
  }
  ridge(38, 20, '#8fb3d6', 3, 2.4);
  ridge(50, 12, '#6f97bd', 9, 2);
  ridge(58, 6, '#4f9a4a', 17, 1.4);
  g.fillStyle = '#3f8f3d';
  g.fillRect(0, HORIZON - 2, PANO_W, 2);
  pano = c;
  return c;
}

// Car built from horizontal slices (wheels, body, windows, roof), each
// rotated and stacked a pixel higher: looks solid from every angle.
const STACK_W = 24;
const STACK_H = 22;
const ANGLES = 32;
function carSlices(color) {
  const col = CAR_COLORS[color] || CAR_COLORS[0];
  const dark = shade(col, -0.45);
  const mid = shade(col, -0.2);
  const lite = shade(col, 0.35);
  const L = (rows, pal) => paint(rows, pal, { outline: null, pad: 0 });
  const wheels = L(['.kk......kk...', 'dddddddddddddd', 'dddddddddddddd', 'dddddddddddddd', 'dddddddddddddd', 'dddddddddddddd', 'dddddddddddddd', '.kk......kk...'], { k: '#141414', d: dark });
  const body = (c) => L(['..............', '.cccccccccccc.', 'rcccccccccccch', 'cccccccccccccc', 'cccccccccccccc', 'rcccccccccccch', '.cccccccccccc.', '..............'], { c, r: '#ff3b3b', h: '#fff6b0' });
  const top = L(['..............', '.cccccccccccc.', '.ccwwllllwwcc.', '.ccwwllllwwcc.', '.ccwwllllwwcc.', '.ccwwllllwwcc.', '.cccccccccccc.', '..............'], { c: col, w: '#22324e', l: mid });
  const roof = L(['..............', '..............', '.....llll.....', '....wllllw....', '....wllllw....', '.....llll.....', '..............', '..............'], { l: lite, w: '#22324e' });
  return [wheels, wheels, body(mid), body(col), top, roof];
}
const stackCache = new Map();
function carStack(color, angle) {
  let k = Math.round((angle / (Math.PI * 2)) * ANGLES) % ANGLES;
  if (k < 0) k += ANGLES;
  const key = color * ANGLES + k;
  let c = stackCache.get(key);
  if (c) return c;
  c = makeCanvas(STACK_W, STACK_H);
  const g = c.getContext('2d');
  const slices = carSlices(color);
  const th = (k / ANGLES) * Math.PI * 2 - Math.PI / 2; // 0 = facing away from the camera
  slices.forEach((sl, i) => {
    g.save();
    g.translate(STACK_W / 2, STACK_H - 6 - i);
    g.scale(1, SQUASH);
    g.rotate(th);
    g.drawImage(sl, -7, -4);
    g.restore();
  });
  stackCache.set(key, c);
  return c;
}

const TREE = paint(
  ['....gg....', '...gGgg...', '..gGggga..', '..gggggg..', '.gGggggga.', '.gggggggg.', 'gGggggggga', 'gggggggggg', '.gggggggg.', '..gggaga..', '....tt....', '....tt....', '....tt....'],
  { g: '#2f7d33', G: '#5fb24f', a: '#1f5a26', t: '#6b4a2a' },
);
const BOX = paint(['yyyyyyyy', 'yoooooOy', 'yoo..ooy', 'yooo.ooy', 'yoo.oooy', 'yooooooy', 'yoo.oooy', 'yyyyyyyy'], { y: '#ffe08a', o: '#ff9a3c', O: '#fff3b0', '.': '#ffffff' });
const ITEM_ICONS = {
  rocket: paint(['....rr..', '...rrrw.', '..rrrrw.', '.rrrrr..', '.frrr...', 'ff.r....', 'f.......'], { r: '#e84b4b', w: '#f2f2f2', f: '#ffc53d' }),
  oil: paint(['...k....', '..kkk...', '..kkk...', '.kkkkk..', '.kkwkk..', '.kkkkk..', '..kkk...'], { k: '#1b1b24', w: '#6a6a80' }),
  shield: paint(['.bbbbbb.', '.bwwbbb.', '.bwbbbb.', '.bbbbbb.', '..bbbb..', '...bb...'], { b: '#47a8ff', w: '#dff3ff' }),
  turbo: paint(['....yy..', '...yy...', '..yyyyy.', '....yy..', '...yy...', '..yy....'], { y: '#ffc53d' }),
};
export { ITEM_ICONS };

export function createRaceRenderer(opts = {}) {
  const sfx = opts.silent ? () => {} : play;
  // Phones: the menu button sits in the top-left corner; nitro and the item
  // show on their buttons.
  const touch = !!opts.touch;
  const HX = touch ? 30 : 6;
  let VW = RACE_VIEW_W;
  const VH = RACE_VIEW_H;
  const seen = new Seen();
  const parts = []; // world particles { x, y, h, vx, vy, vh, life, max, color, size }
  let cam = null; // { x, y, a }
  let floor = null;
  let floor32 = null;
  let lastCount = null;
  let lastPhase = null;
  let banner = null;
  let myLap = null;
  let myFin = null;
  let labels = [];
  let lastItem = 0;

  const addPart = (x, y, h, vx, vy, vh, life, color, size = 1) => {
    parts.push({ x, y, h, vx, vy, vh, life, max: life, color, size });
    if (parts.length > 400) parts.shift();
  };
  const burst = (x, y, n, colors, speed, life, up = 30) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      addPart(x, y, 2 + Math.random() * 4, Math.cos(a) * v, Math.sin(a) * v, up * (0.5 + Math.random()), life * (0.6 + Math.random() * 0.4), colors[i % colors.length], 1.5);
    }
  };

  function drawFloor(g, tex, track) {
    const rows = VH - HORIZON;
    if (!floor || floor.width !== VW) {
      floor = g.createImageData(VW, rows);
      floor32 = new Uint32Array(floor.data.buffer);
    }
    const fx = Math.cos(cam.a);
    const fy = Math.sin(cam.a);
    const rx = -fy;
    const ry = fx;
    const TWd = track.w;
    const THd = track.h;
    const half = VW / 2;
    for (let sy = 0; sy < rows; sy++) {
      const z = (CAM_H * FOCAL) / (sy + 1.5);
      const fogK = z > FOG_FROM ? Math.min(1, (z - FOG_FROM) / (FAR - FOG_FROM)) : 0;
      const k = z / FOCAL;
      let wx = cam.x + fx * z - rx * half * k;
      let wy = cam.y + fy * z - ry * half * k;
      const sx = rx * k;
      const syy = ry * k;
      let o = sy * VW;
      for (let x = 0; x < VW; x++) {
        const ix = Math.floor(wx);
        const iy = Math.floor(wy);
        // Past the map edge: the same mowed-grass stripes as around the track.
        let col = ix >= 0 && iy >= 0 && ix < TWd && iy < THd ? tex[iy * TWd + ix] : Math.floor(iy / 18) & 1 ? GRASS_B : GRASS_A;
        if (fogK > 0) col = mix32(col, FOG, fogK);
        floor32[o++] = col;
        wx += sx;
        wy += syy;
      }
    }
    g.putImageData(floor, 0, HORIZON);
  }

  function project(wx, wy) {
    const dx = wx - cam.x;
    const dy = wy - cam.y;
    const fx = Math.cos(cam.a);
    const fy = Math.sin(cam.a);
    const z = dx * fx + dy * fy;
    if (z < 8 || z > FAR) return null;
    const lx = dx * -fy + dy * fx;
    const s = FOCAL / z;
    const x = VW / 2 + lx * s;
    if (x < -60 || x > VW + 60) return null;
    return { x, y: HORIZON + CAM_H * s, s, z };
  }

  function drawSky(g, now) {
    const sky = g.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, SKY_TOP);
    sky.addColorStop(1, SKY_LOW);
    g.fillStyle = sky;
    g.fillRect(0, 0, VW, HORIZON);
    const p = panorama();
    // The panorama turns with the camera: one full turn = one strip.
    let off = ((cam.a / (Math.PI * 2)) * PANO_W) % PANO_W;
    if (off < 0) off += PANO_W;
    for (let x = -off; x < VW; x += PANO_W) g.drawImage(p, Math.round(x), 0);
    void now;
  }

  return {
    lw: VW,
    lh: VH,
    // `w`: how many scene pixels fit across the screen.
    fit(w) {
      VW = Math.max(RACE_VIEW_W, Math.min(VW_MAX, Math.ceil(w / 2) * 2));
      this.lw = VW;
    },
    draw(g, snap, { now, dt, selfId }) {
      if (!snap) {
        g.fillStyle = SKY_LOW;
        g.fillRect(0, 0, VW, VH);
        g.fillStyle = '#3f8f3d';
        g.fillRect(0, HORIZON, VW, VH - HORIZON);
        return;
      }
      const A = trackArt(snap.tk);
      const track = A.track;
      if (lastPhase !== 'count' && snap.ph === 'count') {
        myLap = null;
        myFin = null;
        cam = null;
      }
      const me = snap.cs.find((c) => c.id === selfId);
      const focus = me || [...snap.cs].sort((a, b) => a.p - b.p)[0];

      // Countdown & phase banners
      if (snap.ph === 'count') {
        const n = Math.ceil(snap.tm);
        if (n !== lastCount && n <= 3 && n > 0) {
          sfx('beep');
          banner = { text: String(n), until: now + 900, color: '#ffe08a', size: 24 };
        }
        lastCount = n;
      }
      if (snap.ph === 'race' && lastPhase === 'count') {
        sfx('go');
        banner = { text: 'СТАРТ!', until: now + 900, color: '#6be38f', size: 16 };
      }
      if (snap.ph === 'done' && lastPhase !== 'done') banner = { text: 'ЗАЕЗД ОКОНЧЕН', until: now + 3500, color: '#ffe08a', size: 10 };
      lastPhase = snap.ph;
      if (me) {
        if (myLap != null && me.l > myLap && me.l <= snap.lp && me.l > 1) {
          sfx('lap');
          banner = me.l === snap.lp ? { text: 'ПОСЛЕДНИЙ КРУГ!', until: now + 1600, color: '#ff9a3c', size: 10 } : { text: `КРУГ ${me.l}/${snap.lp}`, until: now + 1200, color: '#47d1e6', size: 10 };
        }
        myLap = me.l;
        if (me.f != null && myFin == null) {
          sfx('win');
          banner = { text: 'ФИНИШ!', sub: `${me.p} место · ${fmtTime(me.f)}`, until: now + 4000, color: '#6be38f', size: 16 };
        }
        myFin = me.f;
        if (me.it && me.it !== lastItem) sfx('lap');
        lastItem = me.it || 0;
      }

      // Chase camera: behind the car, turning with it a little late.
      if (!cam) cam = { a: focus.a };
      cam.a = lerpAngle(cam.a, focus.a, 1 - Math.exp(-6 * dt));
      cam.x = focus.x - Math.cos(cam.a) * CAM_BACK;
      cam.y = focus.y - Math.sin(cam.a) * CAM_BACK;

      for (const e of snap.ev || []) {
        if (!seen.fresh(e[0])) continue;
        const [, k, x, y] = e;
        const near = Math.hypot(x - focus.x, y - focus.y) < 220;
        if (k === 'boost' && near) {
          sfx('boost');
          burst(x, y, 12, ['#ffc53d', '#fff3b0'], 50, 0.5);
        } else if (k === 'bump' && near) {
          sfx('bump');
          burst(x, y, 8, ['#f2f2f2', '#9c9cae'], 40, 0.35);
        } else if (k === 'box') {
          if (near) sfx('cast');
          burst(x, y, 10, ['#ffe08a', '#ff9a3c', '#ffffff'], 40, 0.5, 50);
        } else if (k === 'launch' && near) {
          sfx('shoot');
        } else if (k === 'boom' || k === 'pop') {
          if (near) sfx('boom');
          burst(x, y, k === 'boom' ? 26 : 14, ['#ffd36b', '#ff7a2f', '#b8322a', '#5a5a66'], 70, 0.7, 60);
        } else if (k === 'slip' && near) {
          sfx('splash');
          burst(x, y, 10, ['#1b1b24', '#4a4a60'], 40, 0.5, 30);
        } else if (k === 'shield' || k === 'shieldhit') {
          if (near) sfx(k === 'shield' ? 'heal' : 'block');
          burst(x, y, 12, ['#47a8ff', '#dff3ff'], 45, 0.5, 40);
        } else if (k === 'drop' && near) sfx('bump');
      }

      // World particles: cars' exhaust, dust, boost flames.
      for (const c of snap.cs) {
        const ca = Math.cos(c.a);
        const sa = Math.sin(c.a);
        const speed = Math.hypot(c.vx, c.vy);
        if ((c.bo > 0 || c.no) && speed > 20) addPart(c.x - ca * 8, c.y - sa * 8, 2, -ca * 40, -sa * 40, 6, 0.25, Math.random() < 0.5 ? '#ffc53d' : c.no ? '#47d1e6' : '#ff7a2f', 1.4);
        if (c.dr && speed > 50 && Math.random() < 0.5) addPart(c.x - ca * 6, c.y - sa * 6, 1, 0, 0, 8, 0.4, '#cfcfd8', 1.2);
      }
      for (const r of snap.rk || []) addPart(r[1] - Math.cos(r[3]) * 4, r[2] - Math.sin(r[3]) * 4, 3, 0, 0, 10, 0.5, Math.random() < 0.4 ? '#ffc53d' : '#b9b9c6', 1.5);
      for (const p of parts) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.h = Math.max(0, p.h + p.vh * dt);
        p.vh -= 60 * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
      }
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);

      drawSky(g, now);
      drawFloor(g, A.tex, track);

      // Ground decals: oil slicks.
      for (const [, x, y] of snap.oil || []) {
        const p = project(x, y);
        if (!p) continue;
        const w = 11 * p.s;
        g.fillStyle = 'rgba(16, 16, 24, 0.85)';
        g.beginPath();
        g.ellipse(p.x, p.y, w, w * 0.28, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(120, 110, 200, 0.45)';
        g.fillRect(Math.round(p.x - w * 0.3), Math.round(p.y - w * 0.08), Math.max(1, Math.round(w * 0.4)), 1);
      }

      // Everything standing up, far to near.
      const items = [];
      for (const t of A.trees) {
        const p = project(t.x, t.y);
        // Trees right next to the camera would fill the screen: fade them out.
        if (!p || p.z < 40) continue;
        const alpha = Math.min(1, (p.z - 40) / 50);
        items.push({
          z: p.z,
          draw: () => {
            g.globalAlpha = alpha;
            g.drawImage(TREE, Math.round(p.x - 5 * p.s * t.k), Math.round(p.y - 13 * p.s * t.k), Math.max(1, Math.round(10 * p.s * t.k)), Math.max(1, Math.round(13 * p.s * t.k)));
            g.globalAlpha = 1;
          },
        });
      }
      track.boxes.forEach((b, i) => {
        if (snap.bx && !snap.bx[i]) return;
        const p = project(b.x, b.y);
        if (!p) return;
        items.push({
          z: p.z,
          draw: () => {
            const spin = Math.abs(Math.cos(now / 300 + i));
            const w = 8 * p.s * (0.35 + 0.65 * spin);
            const bob = (4 + Math.sin(now / 250 + i) * 1.5) * p.s;
            g.fillStyle = 'rgba(0,0,0,0.25)';
            g.fillRect(Math.round(p.x - 4 * p.s), Math.round(p.y - 1), Math.round(8 * p.s), Math.max(1, Math.round(p.s)));
            g.drawImage(BOX, Math.round(p.x - w / 2), Math.round(p.y - bob - 8 * p.s), Math.max(1, Math.round(w)), Math.max(1, Math.round(8 * p.s)));
          },
        });
      });
      for (const r of snap.rk || []) {
        const p = project(r[1], r[2]);
        if (!p) continue;
        items.push({
          z: p.z,
          draw: () => {
            const s = p.s;
            const y = p.y - 4 * s;
            g.fillStyle = '#e84b4b';
            g.fillRect(Math.round(p.x - 2.5 * s), Math.round(y - 1.5 * s), Math.max(2, Math.round(5 * s)), Math.max(2, Math.round(3 * s)));
            g.fillStyle = '#f2f2f2';
            g.fillRect(Math.round(p.x - 1 * s), Math.round(y - 1.5 * s), Math.max(1, Math.round(2 * s)), Math.max(1, Math.round(1 * s)));
            g.fillStyle = Math.floor(now / 50) % 2 ? '#ffc53d' : '#ff7a2f';
            g.fillRect(Math.round(p.x - 1.5 * s), Math.round(y + 1.5 * s), Math.max(1, Math.round(3 * s)), Math.max(1, Math.round(2 * s)));
          },
        });
      }
      labels = [];
      for (const c of snap.cs) {
        const p = project(c.x, c.y);
        if (!p) continue;
        if (c.id !== focus.id) labels.push({ x: p.x, y: p.y - 18 * p.s, n: c.n, z: p.z });
        items.push({
          z: p.z - 0.01,
          draw: () => {
            const spinA = c.sp > 0 ? now / 40 : 0;
            const spr = carStack(c.c, c.a - cam.a + spinA);
            const s = p.s;
            g.fillStyle = 'rgba(10, 20, 12, 0.35)';
            g.beginPath();
            g.ellipse(p.x, p.y, 5.5 * s, 2 * s, 0, 0, Math.PI * 2);
            g.fill();
            g.drawImage(spr, Math.round(p.x - (STACK_W / 2) * s), Math.round(p.y - (STACK_H - 6) * s), Math.round(STACK_W * s), Math.round(STACK_H * s));
            if (c.sh) {
              g.globalAlpha = 0.35 + 0.15 * Math.sin(now / 90);
              g.strokeStyle = '#8fd0ff';
              g.lineWidth = Math.max(1, s * 0.8);
              g.beginPath();
              g.ellipse(p.x, p.y - 5 * s, 11 * s, 8 * s, 0, 0, Math.PI * 2);
              g.stroke();
              g.globalAlpha = 1;
            }
          },
        });
      }
      for (const pt of parts) {
        const p = project(pt.x, pt.y);
        if (!p) continue;
        items.push({
          z: p.z + 0.02,
          draw: () => {
            const sz = Math.max(1, Math.round(pt.size * p.s * 0.6));
            g.globalAlpha = Math.min(1, (pt.life / pt.max) * 1.5);
            g.fillStyle = pt.color;
            g.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - pt.h * p.s - sz / 2), sz, sz);
            g.globalAlpha = 1;
          },
        });
      }
      items.sort((a, b) => b.z - a.z);
      for (const it of items) it.draw();

      // Speed lines while boosting.
      if (focus && (focus.bo > 0 || focus.no)) {
        g.fillStyle = 'rgba(255,255,255,0.55)';
        for (let i = 0; i < 10; i++) {
          const side = i % 2 ? 1 : -1;
          const x = VW / 2 + side * (VW * 0.25 + Math.random() * VW * 0.25);
          const y = HORIZON + 20 + Math.random() * (VH - HORIZON - 30);
          g.fillRect(Math.round(x), Math.round(y), Math.round(side * (6 + Math.random() * 10)), 1);
        }
      }

      // Minimap
      const mm = A.mini;
      const mx = VW - mm.c.width - 4;
      const my = 4;
      g.drawImage(mm.c, mx, my);
      for (const [, x, y] of snap.rk || []) {
        g.fillStyle = '#ff3b3b';
        g.fillRect(Math.round(mx + 2 + x * mm.s), Math.round(my + 2 + y * mm.s), 1, 1);
      }
      for (const c of snap.cs) {
        g.fillStyle = c.id === selfId && Math.floor(now / 250) % 2 ? '#ffffff' : CAR_COLORS[c.c];
        g.fillRect(Math.round(mx + 2 + c.x * mm.s) - 1, Math.round(my + 2 + c.y * mm.s) - 1, 3, 3);
      }

      // Item slot (top centre).
      if (me) {
        const bx = Math.round(VW / 2 - 11);
        g.fillStyle = 'rgba(18,13,36,0.75)';
        g.fillRect(bx, 4, 22, 20);
        g.fillStyle = me.it ? '#ffe08a' : '#43386f';
        g.fillRect(bx, 4, 22, 1);
        g.fillRect(bx, 23, 22, 1);
        g.fillRect(bx, 4, 1, 20);
        g.fillRect(bx + 21, 4, 1, 20);
        const icon = ITEM_ICONS[ITEM_KINDS[me.it]];
        if (icon) g.drawImage(icon, bx + 11 - Math.round(icon.width / 2), 14 - Math.round(icon.height / 2));
      }
      // Nitro bar
      if (me && !touch) {
        g.fillStyle = '#120d24';
        g.fillRect(5, VH - 11, 62, 6);
        g.fillStyle = '#2a2350';
        g.fillRect(6, VH - 10, 60, 4);
        g.fillStyle = me.no ? '#ffffff' : '#47d1e6';
        g.fillRect(6, VH - 10, Math.round(60 * (me.ni / 100)), 4);
      }
    },
    overlay(h, snap, { now, selfId }) {
      if (!snap) return;
      const me = snap.cs.find((c) => c.id === selfId);
      for (const l of labels) {
        if (l.z > 240) continue;
        h.text(l.n, l.x, l.y, { size: 3.5, color: '#f4ead7', align: 'center', alpha: 0.85 });
      }
      if (me) {
        h.text(`${me.p}/${snap.cs.length}`, HX, 5, { size: 10, color: '#ffe08a' });
        h.text('ПОЗИЦИЯ', HX, 18, { size: 3.5, color: '#f4ead7' });
        h.text(`КРУГ ${Math.max(1, Math.min(me.l, snap.lp))}/${snap.lp}`, HX, 25, { size: 5, color: '#47d1e6' });
        h.text(fmtTime(me.f != null ? me.f : snap.rt), HX, 34, { size: 4, color: '#f4ead7' });
        const kmh = Math.round(Math.hypot(me.vx, me.vy) * 1.15);
        if (touch) h.text(`${kmh} км/ч`, HX, 42, { size: 4, color: '#f4ead7' });
        else {
          h.text(`${kmh} км/ч`, 6, VH - 21, { size: 5, color: '#f4ead7' });
          h.text('НИТРО', 70, VH - 11, { size: 3.5, color: '#47d1e6' });
        }
        if (me.it) h.text(ITEM_NAMES[ITEM_KINDS[me.it]] || '', VW / 2, 26, { size: 3.5, color: '#ffe08a', align: 'center' });
        if (me.sp > 0) h.text('ЗАНОС!', VW / 2, 92, { size: 8, color: '#ff5d6c', align: 'center' });
        // Wrong way warning
        const track = getTrack(snap.tk);
        const tp = track.pts[me.ti] || track.pts[0];
        const moving = Math.hypot(me.vx, me.vy) > 25;
        if (snap.ph === 'race' && me.f == null && moving && Math.abs(wrapAngle(Math.atan2(me.vy, me.vx) - tp.a)) > 2.2 && Math.floor(now / 300) % 2) {
          h.text('НЕ ТУДА!', VW / 2, 110, { size: 10, color: '#ff5d6c', align: 'center' });
        }
      } else {
        h.text('Вы зритель', HX, 5, { size: 5, color: '#f4ead7' });
      }
      if (banner && now < banner.until) {
        h.text(banner.text, VW / 2, 70, { size: banner.size || 14, color: banner.color, align: 'center' });
        if (banner.sub) h.text(banner.sub, VW / 2, 98, { size: 6, color: '#f4ead7', align: 'center' });
      }
    },
  };
}
