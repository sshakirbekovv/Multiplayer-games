// "Пиксельные гонки" — arcade racing for up to 8 cars, with item boxes
// (homing rocket, oil slick, shield, turbo).
import { BTN } from './input.js';
import { approach, clamp, r1, r2, wrapAngle } from './util.js';
import { getTrack, nearestIndex, pointAtDistance } from './tracks.js';

export const RACE_VIEW_W = 384;
export const RACE_VIEW_H = 216;
export const CAR_COLORS = ['#e84b4b', '#3f8cff', '#ffc53d', '#3ccf78', '#b46cff', '#ff8a3d', '#38d6d6', '#f2f2f2'];
export const CAR_COLOR_NAMES = ['Красная', 'Синяя', 'Жёлтая', 'Зелёная', 'Фиолетовая', 'Оранжевая', 'Бирюзовая', 'Белая'];
export const CAR_R = 6.5;
export const MAX_RACERS = 8;

const CAR = {
  maxV: 158,
  grassV: 96,
  boostV: 235,
  accel: 190,
  boostAccel: 330,
  brake: 320,
  revV: 55,
  turn: 3.1,
  gripRoad: 14, // high grip: the car goes where it points, little sliding
  gripGrass: 5,
  assist: 1.3, // rad/s: without steering the nose eases toward the road direction
};

// Items from the boxes. Index order matters: snapshots send the index.
export const ITEM_KINDS = ['', 'rocket', 'oil', 'shield', 'turbo'];
export const ITEM_NAMES = { rocket: 'Ракета', oil: 'Масло', shield: 'Щит', turbo: 'Турбо' };
const BOX_RESPAWN = 4;
export const ROCKET_SPEED = 330;
const ROCKET_TURN = 3.4;
const ROCKET_LIFE = 4;
const OIL_R = 10;
const OIL_LIFE = 14;
const SPIN_TIME = { rocket: 1.2, oil: 0.9 };
const SHIELD_TIME = 7;

// Physics for one car. Shared with client prediction.
export function stepCar(c, held, dt, track) {
  c.spin = Math.max(0, (c.spin || 0) - dt);
  c.shield = Math.max(0, (c.shield || 0) - dt);
  if (c.spin > 0) held = 0; // spun out: no control for a moment
  c.ti = nearestIndex(track, c.x, c.y, c.ti ?? -1);
  const tp = track.pts[c.ti];
  const off = (c.x - tp.x) * -Math.sin(tp.a) + (c.y - tp.y) * Math.cos(tp.a);
  const onRoad = Math.abs(off) <= track.width / 2 + 1;
  c.onRoad = onRoad;

  // Nitro
  const wantNitro = !!(held & BTN.A1);
  c.nitroOn = wantNitro && c.nitro > 4;
  if (c.nitroOn) c.nitro = Math.max(0, c.nitro - 42 * dt);
  else c.nitro = Math.min(100, c.nitro + 6 * dt);

  // Boost pads
  c.boost = Math.max(0, (c.boost || 0) - dt);
  for (const b of track.boosts) {
    if ((c.x - b.x) ** 2 + (c.y - b.y) ** 2 < 15 * 15) {
      if (c.boost < 0.2) c.boostHit = (c.boostHit || 0) + 1;
      c.boost = 1.1;
    }
  }
  const boosting = c.boost > 0 || c.nitroOn;

  // Steering uses the old forward speed.
  const fx0 = Math.cos(c.a);
  const fy0 = Math.sin(c.a);
  const fwd0 = c.vx * fx0 + c.vy * fy0;
  const steer = (held & BTN.RIGHT ? 1 : 0) - (held & BTN.LEFT ? 1 : 0);
  const sf = clamp(fwd0 / 70, -1, 1);
  c.a += steer * CAR.turn * sf * dt * (onRoad ? 1 : 0.85);
  if (!steer && c.spin <= 0 && fwd0 > 20) {
    // Steering assist: ease the nose along the road, and back toward the
    // middle once the car gets near the edge. Steering always overrides it.
    const edge = track.width * 0.3;
    const pull = Math.abs(off) > edge ? clamp((-(off - Math.sign(off) * edge)) / 30, -0.45, 0.45) : 0;
    const d = wrapAngle(tp.a + pull - c.a);
    if (Math.abs(d) < 0.9) c.a += clamp(d, -CAR.assist * dt, CAR.assist * dt);
  }
  if (c.a > Math.PI) c.a -= Math.PI * 2;
  if (c.a < -Math.PI) c.a += Math.PI * 2;

  const fx = Math.cos(c.a);
  const fy = Math.sin(c.a);
  let fwd = c.vx * fx + c.vy * fy;
  let lat = -c.vx * fy + c.vy * fx;

  const maxV = boosting ? CAR.boostV : onRoad ? CAR.maxV : CAR.grassV;
  const thr = held & BTN.UP || boosting ? (held & BTN.UP ? 1 : 0.6) : 0;
  const brk = held & BTN.DOWN;
  // Gas only accelerates up to the limit (above it, after a boost, the car eases back down).
  if (thr && fwd < maxV) fwd = Math.min(maxV, fwd + (boosting ? CAR.boostAccel : CAR.accel) * thr * dt);
  if (brk) {
    if (fwd > 0) fwd -= CAR.brake * dt;
    else fwd -= CAR.accel * 0.55 * dt;
  }
  if (!thr && !brk) fwd = approach(fwd, 0, (c.spin > 0 ? 260 : 55) * dt);
  if (fwd > maxV) fwd = approach(fwd, maxV, (onRoad ? 160 : 330) * dt);
  if (fwd < -CAR.revV) fwd = -CAR.revV;
  lat *= Math.exp(-(onRoad ? CAR.gripRoad : CAR.gripGrass) * dt);
  c.drift = Math.abs(lat) > 22 ? 1 : 0;

  c.vx = fx * fwd - fy * lat;
  c.vy = fy * fwd + fx * lat;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  c.v = fwd;

  // Fence around the world.
  if (c.x < 12 || c.x > track.w - 12) {
    c.x = clamp(c.x, 12, track.w - 12);
    c.vx *= -0.3;
  }
  if (c.y < 12 || c.y > track.h - 12) {
    c.y = clamp(c.y, 12, track.h - 12);
    c.vy *= -0.3;
  }
}

function addEvent(s, k, x, y, e = 0) {
  s.events.push({ id: s.nextId++, k, x, y, e, t: s.t });
}

export function createRace(participants, settings = {}) {
  const track = getTrack(settings.track);
  const laps = clamp(settings.laps | 0 || 3, 1, 9);
  const cars = participants.slice(0, MAX_RACERS).map((p, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const g = pointAtDistance(track, track.len - 22 - row * 22);
    const lateral = col === 0 ? -13 : 13;
    const x = g.x + g.nx * lateral;
    const y = g.y + g.ny * lateral;
    return {
      id: p.id,
      name: p.name,
      bot: !!p.isBot,
      color: clamp(p.choice | 0, 0, CAR_COLORS.length - 1),
      x,
      y,
      a: g.a,
      vx: 0,
      vy: 0,
      v: 0,
      ti: g.i,
      s: track.len - 22 - row * 22,
      lastS: track.len - 22 - row * 22,
      lap: 0,
      half: true,
      boost: 0,
      nitro: 50,
      nitroOn: false,
      fin: null,
      place: i + 1,
      onRoad: true,
      drift: 0,
      boostHit: 0,
      item: '',
      spin: 0,
      shield: 0,
    };
  });
  return {
    game: 'race',
    t: 0,
    phase: 'count',
    timer: 3.5,
    raceT: 0,
    laps,
    trackId: track.id,
    cars,
    boxes: track.boxes.map(() => 0), // respawn timer per box, 0 = ready
    rockets: [],
    oils: [],
    events: [],
    nextId: 1,
    finished: 0,
    firstFinish: null,
    done: false,
  };
}

function updateProgress(s, c, track) {
  const tp = track.pts[c.ti];
  let along = tp.d + (c.x - tp.x) * Math.cos(tp.a) + (c.y - tp.y) * Math.sin(tp.a);
  if (along < 0) along += track.len;
  if (along >= track.len) along -= track.len;
  const ds = along - c.lastS;
  if (ds < -track.len / 2) {
    // Crossed the finish line forwards.
    if (c.half) {
      c.lap += 1;
      c.half = false;
      if (c.lap > 1 && c.lap <= s.laps) addEvent(s, 'lap', c.x, c.y, c.lap);
    }
  } else if (ds > track.len / 2) {
    // Crossed backwards.
    c.lap -= 1;
    c.half = true;
  }
  if (along > track.len * 0.4 && along < track.len * 0.6) c.half = true;
  c.s = along;
  c.lastS = along;
}

function progressOf(c, track) {
  return c.lap * track.len + c.s;
}

// Leaders get defensive items, cars at the back the strong ones.
function rollItem(s, c) {
  const n = s.cars.length;
  const back = n > 1 ? (c.place - 1) / (n - 1) : 0.5;
  const w = { rocket: 1 + 3 * back, oil: 2 - back, shield: 1.5 - back * 0.5, turbo: 0.6 + 2 * back };
  let r = Math.random() * (w.rocket + w.oil + w.shield + w.turbo);
  for (const k of ['rocket', 'oil', 'shield', 'turbo']) {
    r -= w[k];
    if (r <= 0) return k;
  }
  return 'turbo';
}

// The car a rocket goes after: the closest one ahead on the track.
function rocketTarget(s, c, track) {
  const me = progressOf(c, track);
  let best = null;
  let bestD = Infinity;
  for (const o of s.cars) {
    if (o === c || o.fin != null) continue;
    let d = progressOf(o, track) - me;
    if (d <= 0 || d > 700) continue;
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best ? best.id : null;
}

function hitCar(s, c, kind) {
  if (c.fin != null) return;
  if (c.shield > 0) {
    c.shield = 0;
    addEvent(s, 'shieldhit', c.x, c.y);
    return;
  }
  c.spin = SPIN_TIME[kind] || 1;
  c.vx *= 0.35;
  c.vy *= 0.35;
  addEvent(s, kind === 'oil' ? 'slip' : 'boom', c.x, c.y);
}

function useItem(s, c, track) {
  const fx = Math.cos(c.a);
  const fy = Math.sin(c.a);
  const k = c.item;
  c.item = '';
  if (k === 'rocket') {
    s.rockets.push({ id: s.nextId++, owner: c.id, x: c.x + fx * 12, y: c.y + fy * 12, a: c.a, life: ROCKET_LIFE, ti: c.ti, target: rocketTarget(s, c, track) });
    addEvent(s, 'launch', c.x, c.y);
  } else if (k === 'oil') {
    s.oils.push({ id: s.nextId++, owner: c.id, x: c.x - fx * 15, y: c.y - fy * 15, life: OIL_LIFE, arm: 0.8 });
    if (s.oils.length > 12) s.oils.shift();
    addEvent(s, 'drop', c.x - fx * 15, c.y - fy * 15);
  } else if (k === 'shield') {
    c.shield = SHIELD_TIME;
    addEvent(s, 'shield', c.x, c.y);
  } else if (k === 'turbo') {
    c.boost = 1.6;
    c.nitro = Math.min(100, c.nitro + 30);
    addEvent(s, 'boost', c.x, c.y);
  }
}

function stepItems(s, inputs, dt, track, racing) {
  // Boxes: drive through one to get an item (if your slot is empty).
  for (let i = 0; i < track.boxes.length; i++) {
    if (s.boxes[i] > 0) {
      s.boxes[i] = Math.max(0, s.boxes[i] - dt);
      continue;
    }
    const b = track.boxes[i];
    for (const c of s.cars) {
      if ((c.x - b.x) ** 2 + (c.y - b.y) ** 2 > 11 * 11) continue;
      s.boxes[i] = BOX_RESPAWN;
      addEvent(s, 'box', b.x, b.y);
      if (!c.item && c.fin == null) c.item = rollItem(s, c);
      break;
    }
  }
  if (racing) {
    for (const c of s.cars) {
      const inp = inputs[c.id];
      if (c.item && c.fin == null && c.spin <= 0 && inp && inp.pressed & BTN.A2) useItem(s, c, track);
    }
  }
  // Rockets home in on their target, or follow the road when they have none.
  const n = track.pts.length;
  for (const r of s.rockets) {
    r.life -= dt;
    const t = r.target && s.cars.find((c) => c.id === r.target && c.fin == null);
    r.ti = nearestIndex(track, r.x, r.y, r.ti ?? -1);
    let want;
    if (t) want = Math.atan2(t.y - r.y, t.x - r.x);
    else {
      const p = track.pts[(r.ti + 6) % n];
      want = Math.atan2(p.y - r.y, p.x - r.x);
    }
    r.a += clamp(wrapAngle(want - r.a), -ROCKET_TURN * dt, ROCKET_TURN * dt);
    r.x += Math.cos(r.a) * ROCKET_SPEED * dt;
    r.y += Math.sin(r.a) * ROCKET_SPEED * dt;
    if (r.x < 0 || r.y < 0 || r.x > track.w || r.y > track.h) r.life = 0;
    for (const c of s.cars) {
      if (c.id === r.owner || r.life <= 0) continue;
      if ((c.x - r.x) ** 2 + (c.y - r.y) ** 2 < 9 * 9) {
        r.life = 0;
        hitCar(s, c, 'rocket');
      }
    }
    if (r.life <= 0 && r.life > -1) {
      r.life = -1;
      addEvent(s, 'pop', r.x, r.y);
    }
  }
  s.rockets = s.rockets.filter((r) => r.life > 0);
  // Oil slicks spin out whoever drives over them (the owner too, after a moment).
  for (const o of s.oils) {
    o.life -= dt;
    o.arm -= dt;
    for (const c of s.cars) {
      if (o.life <= 0 || (c.id === o.owner && o.arm > 0)) continue;
      if ((c.x - o.x) ** 2 + (c.y - o.y) ** 2 < OIL_R * OIL_R) {
        o.life = 0;
        hitCar(s, c, 'oil');
      }
    }
  }
  s.oils = s.oils.filter((o) => o.life > 0);
}

export function stepRace(s, inputs, dt) {
  const track = getTrack(s.trackId);
  s.t += dt;
  s.events = s.events.filter((e) => s.t - e.t < 0.7);
  const racing = s.phase === 'race';
  if (racing) s.raceT += dt;

  for (const c of s.cars) {
    let held = 0;
    if (racing && c.fin == null) held = (inputs[c.id] && inputs[c.id].held) || 0;
    else if (c.fin != null) held = 0;
    const before = c.boostHit;
    stepCar(c, held, dt, track);
    if (c.boostHit !== before) addEvent(s, 'boost', c.x, c.y);
    if (s.phase === 'count') {
      // Hold position on the grid.
      c.vx = 0;
      c.vy = 0;
      c.v = 0;
    }
    updateProgress(s, c, track);
    if (racing && c.fin == null && c.lap > s.laps) {
      c.item = '';
      c.fin = s.raceT;
      s.finished += 1;
      c.place = s.finished;
      if (s.firstFinish == null) s.firstFinish = s.raceT;
      addEvent(s, 'finish', c.x, c.y, c.place);
    }
  }

  stepItems(s, inputs, dt, track, racing);

  // Car vs car.
  const cs = s.cars;
  for (let i = 0; i < cs.length; i++) {
    for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i];
      const b = cs[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = CAR_R * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const imp = -rel * 0.65;
        a.vx -= nx * imp;
        a.vy -= ny * imp;
        b.vx += nx * imp;
        b.vy += ny * imp;
        if (imp > 40) addEvent(s, 'bump', (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
    }
  }

  // Standings.
  const order = [...cs].sort((a, b) => {
    if (a.fin != null && b.fin != null) return a.place - b.place;
    if (a.fin != null) return -1;
    if (b.fin != null) return 1;
    return progressOf(b, track) - progressOf(a, track);
  });
  order.forEach((c, i) => {
    if (c.fin == null) c.place = i + 1;
  });

  if (s.phase === 'count') {
    const before = Math.ceil(s.timer);
    s.timer -= dt;
    if (Math.ceil(s.timer) !== before && s.timer > 0) addEvent(s, 'beep', 0, 0, Math.ceil(s.timer));
    if (s.timer <= 0) {
      s.phase = 'race';
      addEvent(s, 'go', 0, 0);
    }
  } else if (s.phase === 'race') {
    const humans = cs.filter((c) => !c.bot);
    const humansDone = humans.length === 0 || humans.every((c) => c.fin != null);
    const allDone = cs.every((c) => c.fin != null);
    const timeout = s.firstFinish != null && s.raceT - s.firstFinish > 30;
    if (allDone || timeout || (humansDone && s.raceT - (s.lastHumanDone ?? s.raceT) > 3) || s.raceT > 600) {
      s.phase = 'done';
      s.timer = 3.5;
    }
    if (humansDone && s.lastHumanDone == null) s.lastHumanDone = s.raceT;
  } else if (s.phase === 'done') {
    s.timer -= dt;
    if (s.timer <= 0) s.done = true;
  }
}

export function raceRemoveCar(s, id) {
  s.cars = s.cars.filter((c) => c.id !== id);
}

export function raceResults(s) {
  const order = [...s.cars].sort((a, b) => a.place - b.place);
  return {
    game: 'race',
    track: s.trackId,
    laps: s.laps,
    rows: order.map((c, i) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      bot: c.bot,
      place: i + 1,
      time: c.fin != null ? r2(c.fin) : null,
    })),
  };
}

export function raceSnapshot(s, acks) {
  return {
    g: 'race',
    t: Math.round(s.t * 1000),
    ph: s.phase,
    tm: r1(s.timer),
    rt: r1(s.raceT),
    tk: s.trackId,
    lp: s.laps,
    cs: s.cars.map((c) => ({
      id: c.id,
      n: c.name,
      c: c.color,
      b: c.bot ? 1 : 0,
      x: r1(c.x),
      y: r1(c.y),
      a: r2(c.a),
      vx: r1(c.vx),
      vy: r1(c.vy),
      ti: c.ti,
      l: c.lap,
      p: c.place,
      f: c.fin,
      bo: r2(c.boost),
      ni: Math.round(c.nitro),
      no: c.nitroOn ? 1 : 0,
      dr: c.drift,
      it: ITEM_KINDS.indexOf(c.item || ''),
      sp: r2(c.spin),
      sh: c.shield > 0 ? 1 : 0,
      q: (acks && acks[c.id]) || 0,
    })),
    bx: s.boxes.map((t) => (t > 0 ? 0 : 1)),
    rk: s.rockets.map((r) => [r.id, r1(r.x), r1(r.y), r2(r.a)]),
    oil: s.oils.map((o) => [o.id, r1(o.x), r1(o.y)]),
    ev: s.events.map((e) => [e.id, e.k, r1(e.x), r1(e.y), e.e]),
  };
}

export function carFromSnap(sc) {
  return {
    id: sc.id,
    x: sc.x,
    y: sc.y,
    a: sc.a,
    vx: sc.vx,
    vy: sc.vy,
    ti: sc.ti,
    boost: sc.bo,
    nitro: sc.ni,
    nitroOn: !!sc.no,
    boostHit: 0,
    spin: sc.sp || 0,
    shield: sc.sh ? 1 : 0,
  };
}
