// Race tracks: closed Catmull-Rom splines sampled into dense centerline points.
const DEFS = {
  sunset: {
    name: 'Закатное кольцо',
    width: 58,
    boosts: [0.08, 0.47, 0.74],
    pts: [
      [320, 105], [560, 100], [760, 120], [880, 210], [900, 320], [820, 400], [660, 410],
      [560, 340], [440, 320], [360, 400], [420, 520], [640, 560], [860, 580], [880, 660],
      [700, 705], [420, 690], [200, 640], [110, 500], [100, 300], [150, 160],
    ],
  },
  serpent: {
    name: 'Змеиный перевал',
    width: 54,
    boosts: [0.06, 0.4, 0.66],
    pts: [
      [300, 135], [520, 120], [750, 140], [1000, 160], [1100, 280], [1000, 380], [760, 360],
      [560, 330], [380, 380], [360, 500], [560, 560], [800, 540], [1020, 560], [1120, 680],
      [980, 780], [700, 760], [420, 780], [180, 720], [90, 560], [110, 330], [160, 170],
    ],
  },
};

export const TRACK_IDS = Object.keys(DEFS);
export const TRACK_NAMES = Object.fromEntries(TRACK_IDS.map((k) => [k, DEFS[k].name]));

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

const cache = new Map();

export function getTrack(id) {
  const key = DEFS[id] ? id : TRACK_IDS[0];
  if (cache.has(key)) return cache.get(key);
  const def = DEFS[key];
  const P = def.pts;
  const n = P.length;
  // Dense sampling first, then uniform resampling by arc length.
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n];
    const p1 = P[i];
    const p2 = P[(i + 1) % n];
    const p3 = P[(i + 2) % n];
    for (let k = 0; k < 40; k++) raw.push(catmull(p0, p1, p2, p3, k / 40));
  }
  const rawCum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    rawCum.push(rawCum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = rawCum[raw.length];
  const SPACING = 6;
  const count = Math.round(total / SPACING);
  const step = total / count;
  const pts = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const d = i * step;
    while (rawCum[j + 1] < d) j++;
    const a = raw[j];
    const b = raw[(j + 1) % raw.length];
    const f = (d - rawCum[j]) / (rawCum[j + 1] - rawCum[j] || 1);
    pts.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, d });
  }
  for (let i = 0; i < count; i++) {
    const a = pts[(i - 1 + count) % count];
    const b = pts[(i + 1) % count];
    pts[i].a = Math.atan2(b.y - a.y, b.x - a.x);
  }
  let maxX = 0;
  let maxY = 0;
  for (const p of pts) {
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const boosts = def.boosts.map((f) => {
    const p = pts[Math.floor(f * count) % count];
    return { x: p.x, y: p.y, a: p.a };
  });
  // Item boxes: three rows of three across the road.
  const boxes = [];
  for (const f of def.boxes || [0.2, 0.52, 0.83]) {
    const p = pts[Math.floor(f * count) % count];
    const nx = -Math.sin(p.a);
    const ny = Math.cos(p.a);
    for (const lane of [-17, 0, 17]) boxes.push({ x: p.x + nx * lane, y: p.y + ny * lane });
  }
  const track = {
    id: key,
    name: def.name,
    width: def.width,
    pts,
    len: total,
    step,
    boosts,
    boxes,
    w: Math.ceil(maxX + 110),
    h: Math.ceil(maxY + 110),
  };
  cache.set(key, track);
  return track;
}

// Index of the nearest centerline point, searching around a hint.
export function nearestIndex(track, x, y, hint = -1, window = 18) {
  const pts = track.pts;
  const n = pts.length;
  let best = -1;
  let bestD = Infinity;
  if (hint < 0) {
    for (let i = 0; i < n; i++) {
      const d = (pts[i].x - x) ** 2 + (pts[i].y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }
  for (let k = -window; k <= window; k++) {
    const i = (hint + k + n) % n;
    const d = (pts[i].x - x) ** 2 + (pts[i].y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // Lost track of the car (respawn, huge push): full search.
  if (bestD > 140 * 140) return nearestIndex(track, x, y, -1);
  return best;
}

export function trackFrame(track, i) {
  const p = track.pts[i];
  return { x: p.x, y: p.y, a: p.a, tx: Math.cos(p.a), ty: Math.sin(p.a), nx: -Math.sin(p.a), ny: Math.cos(p.a) };
}

export function pointAtDistance(track, d) {
  const n = track.pts.length;
  let dd = d % track.len;
  if (dd < 0) dd += track.len;
  const i = Math.floor(dd / track.step) % n;
  return { i, ...trackFrame(track, i) };
}
