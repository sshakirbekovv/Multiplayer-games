import { RACE_VIEW_W, RACE_VIEW_H, CAR_COLORS } from '@shared/race.js';
import { getTrack, nearestIndex } from '@shared/tracks.js';
import { rng, wrapAngle } from '@shared/util.js';
import { carSprite, makeCanvas } from './sprites.js';
import { Particles, Seen } from './particles.js';
import { play } from './sfx.js';

const VH = RACE_VIEW_H;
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
  const count = Math.floor((W * H) / 7000);
  for (let i = 0; i < count; i++) {
    const x = 10 + R() * (W - 20);
    const y = 10 + R() * (H - 20);
    if (!farFromTrack(x, y, 18)) continue;
    if (R() < 0.6) tree(x, y, 4 + Math.floor(R() * 4));
    else tree(x, y, 2 + Math.floor(R() * 2));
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
  return c;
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
    art.set(id, { track: t, img: buildTrackArt(t), mini: buildMinimap(t), skid: makeCanvas(t.w, t.h) });
  }
  return art.get(id);
}

export function fmtTime(t) {
  if (t == null) return '—';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export function createRaceRenderer(opts = {}) {
  const sfx = opts.silent ? () => {} : play;
  // Phones: the menu button sits in the top-left corner, the joystick in the
  // bottom-left one, and nitro shows on its button.
  const touch = !!opts.touch;
  const HX = touch ? 30 : 6;
  let VW = RACE_VIEW_W;
  const fx = new Particles(500);
  const seen = new Seen();
  let cam = null;
  let lastCount = null;
  let lastPhase = null;
  let banner = null;
  let myLap = null;
  let myFin = null;
  let skidFor = null;
  let lastSelfPos = null;

  return {
    lw: VW,
    lh: VH,
    // `w`: how many scene pixels fit across the screen.
    fit(w) {
      VW = Math.max(RACE_VIEW_W, Math.min(VW_MAX, Math.ceil(w / 2) * 2));
      this.lw = VW;
    },
    draw(g, snap, { now, dt, selfId }) {
      fx.step(dt);
      if (!snap) {
        g.fillStyle = '#3f8f3d';
        g.fillRect(0, 0, VW, VH);
        return;
      }
      const A = trackArt(snap.tk);
      const track = A.track;
      if (skidFor !== snap.tk || (lastPhase !== 'count' && snap.ph === 'count')) {
        A.skid.getContext('2d').clearRect(0, 0, track.w, track.h);
        skidFor = snap.tk;
        myLap = null;
        myFin = null;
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
      }

      // Camera with a little look-ahead.
      const tx = focus.x + (focus.vx || 0) * 0.35;
      const ty = focus.y + (focus.vy || 0) * 0.35;
      if (!cam || Math.hypot(cam.x - tx, cam.y - ty) > 300) cam = { x: tx, y: ty };
      const k = 1 - Math.exp(-6 * dt);
      cam.x += (tx - cam.x) * k;
      cam.y += (ty - cam.y) * k;
      const cx = Math.round(Math.max(0, Math.min(track.w - VW, cam.x - VW / 2)));
      const cy = Math.round(Math.max(0, Math.min(track.h - VH, cam.y - VH / 2)));
      this.cam = { x: cx, y: cy };

      g.drawImage(A.img, cx, cy, VW, VH, 0, 0, VW, VH);
      g.drawImage(A.skid, cx, cy, VW, VH, 0, 0, VW, VH);

      // Boost pads
      for (const b of track.boosts) {
        const X = b.x - cx;
        const Y = b.y - cy;
        if (X < -20 || Y < -20 || X > VW + 20 || Y > VH + 20) continue;
        g.save();
        g.translate(Math.round(X), Math.round(Y));
        g.rotate(b.a);
        g.fillStyle = '#5a4a12';
        g.fillRect(-10, -7, 20, 14);
        g.fillStyle = '#ffc53d';
        g.fillRect(-9, -6, 18, 12);
        const ph = Math.floor(now / 120) % 3;
        for (let i = 0; i < 3; i++) {
          g.fillStyle = i === ph ? '#fff3b0' : '#e0761f';
          const x0 = -7 + i * 5;
          for (let r = 0; r < 5; r++) {
            g.fillRect(x0 + r, -5 + r, 2, 1);
            g.fillRect(x0 + r, 4 - r, 2, 1);
          }
        }
        g.restore();
      }

      for (const e of snap.ev || []) {
        if (!seen.fresh(e[0])) continue;
        const near = Math.hypot(e[2] - focus.x, e[3] - focus.y) < 140;
        if (e[1] === 'boost' && near) {
          sfx('boost');
          fx.burst(e[2], e[3], 10, ['#ffc53d', '#fff3b0'], 50, 0.4, 0);
        } else if (e[1] === 'bump' && near) {
          sfx('bump');
          fx.burst(e[2], e[3], 8, ['#f2f2f2', '#9c9cae'], 50, 0.3, 0);
        }
      }

      const skg = A.skid.getContext('2d');
      for (const c of snap.cs) {
        const ca = Math.cos(c.a);
        const sa = Math.sin(c.a);
        const tp = track.pts[c.ti] || track.pts[0];
        const off = (c.x - tp.x) * -Math.sin(tp.a) + (c.y - tp.y) * Math.cos(tp.a);
        const onRoad = Math.abs(off) <= track.width / 2 + 1;
        const speed = Math.hypot(c.vx, c.vy);
        if (c.dr && speed > 40) {
          skg.fillStyle = 'rgba(25,25,30,0.35)';
          for (const side of [-3, 3]) skg.fillRect(Math.round(c.x - ca * 5 - sa * side), Math.round(c.y - sa * 5 + ca * side), 1, 1);
        }
        if (!onRoad && speed > 30 && Math.random() < 0.5) fx.add(c.x - ca * 6, c.y - sa * 6, -c.vx * 0.2 + (Math.random() - 0.5) * 20, -c.vy * 0.2 + (Math.random() - 0.5) * 20, 0.5, Math.random() < 0.5 ? '#8a6a42' : '#5f8f3a', 1, 0, 2);
        if ((c.bo > 0 || c.no) && speed > 20) {
          for (let i = 0; i < 2; i++) fx.add(c.x - ca * 8, c.y - sa * 8, -ca * 60 + (Math.random() - 0.5) * 20, -sa * 60 + (Math.random() - 0.5) * 20, 0.25, Math.random() < 0.5 ? '#ffc53d' : c.no ? '#47d1e6' : '#ff7a2f', 1, 0, 3);
        }
      }
      fx.draw(g, cx, cy);

      for (const c of snap.cs) {
        const X = c.x - cx;
        const Y = c.y - cy;
        if (X < -20 || Y < -20 || X > VW + 20 || Y > VH + 20) continue;
        const spr = carSprite(c.c);
        g.save();
        g.translate(Math.round(X), Math.round(Y));
        g.rotate(c.a);
        g.globalAlpha = 0.4;
        g.fillStyle = '#0d1a10';
        g.fillRect(-7 + 1, -4 + 2, 14, 8);
        g.globalAlpha = 1;
        g.drawImage(spr, -spr.width / 2, -spr.height / 2);
        g.restore();
        if (c.id === selfId) {
          g.fillStyle = '#ffe08a';
          const ay = Math.round(Y - 13 + Math.sin(now / 160));
          g.fillRect(Math.round(X) - 1, ay, 3, 1);
          g.fillRect(Math.round(X), ay + 1, 1, 1);
        }
      }
      if (me) lastSelfPos = { x: me.x, y: me.y };

      // Minimap
      const mm = A.mini;
      const mx = VW - mm.c.width - 4;
      const my = 4;
      g.drawImage(mm.c, mx, my);
      for (const c of snap.cs) {
        g.fillStyle = c.id === selfId && Math.floor(now / 250) % 2 ? '#ffffff' : CAR_COLORS[c.c];
        g.fillRect(Math.round(mx + 2 + c.x * mm.s) - 1, Math.round(my + 2 + c.y * mm.s) - 1, 3, 3);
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
      const cam = this.cam || { x: 0, y: 0 };
      for (const c of snap.cs) {
        if (c.id === selfId) continue;
        const X = c.x - cam.x;
        const Y = c.y - cam.y;
        if (X < 0 || Y < 0 || X > VW || Y > VH) continue;
        h.text(c.n, X, Y - 14, { size: 3.5, color: '#f4ead7', align: 'center', alpha: 0.85 });
      }
      if (me) {
        h.text(`${me.p}/${snap.cs.length}`, HX, 5, { size: 10, color: '#ffe08a' });
        h.text('ПОЗИЦИЯ', HX, 18, { size: 3.5, color: '#a99fc6' });
        h.text(`КРУГ ${Math.max(1, Math.min(me.l, snap.lp))}/${snap.lp}`, HX, 25, { size: 5, color: '#47d1e6' });
        h.text(fmtTime(me.f != null ? me.f : snap.rt), HX, 34, { size: 4, color: '#f4ead7' });
        const kmh = Math.round(Math.hypot(me.vx, me.vy) * 1.15);
        if (touch) h.text(`${kmh} км/ч`, HX, 42, { size: 4, color: '#f4ead7' });
        else {
          h.text(`${kmh} км/ч`, 6, VH - 21, { size: 5, color: '#f4ead7' });
          h.text('НИТРО', 70, VH - 11, { size: 3.5, color: '#47d1e6' });
        }
        // Wrong way warning
        const track = getTrack(snap.tk);
        const tp = track.pts[me.ti] || track.pts[0];
        const moving = Math.hypot(me.vx, me.vy) > 25;
        if (snap.ph === 'race' && me.f == null && moving && Math.abs(wrapAngle(Math.atan2(me.vy, me.vx) - tp.a)) > 2.2 && Math.floor(now / 300) % 2) {
          h.text('НЕ ТУДА!', VW / 2, 150, { size: 10, color: '#ff5d6c', align: 'center' });
        }
      } else {
        h.text('Вы зритель', HX, 5, { size: 5, color: '#a99fc6' });
      }
      if (banner && now < banner.until) {
        h.text(banner.text, VW / 2, 70, { size: banner.size || 14, color: banner.color, align: 'center' });
        if (banner.sub) h.text(banner.sub, VW / 2, 98, { size: 6, color: '#f4ead7', align: 'center' });
      }
    },
  };
}
