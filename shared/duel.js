// "Повелители стихий" — elemental duel for 2–4 benders (every one for
// themselves). Pure simulation, no DOM.
import { BTN } from './input.js';
import { approach, clamp, r1, r2 } from './util.js';

export const DUEL_W = 320;
export const DUEL_H = 180;
export const FLOOR_Y = 160;
export const ARENA_L = 8;
export const ARENA_R = DUEL_W - 8;
// Three levels above the floor, each one a jump higher than the last.
export const PLATFORMS = [
  { x1: 22, x2: 104, y: 126 },
  { x1: 216, x2: 298, y: 126 },
  { x1: 116, x2: 204, y: 92 },
  { x1: 30, x2: 100, y: 58 },
  { x1: 220, x2: 290, y: 58 },
];
export const PW = 10; // player hitbox width
export const PH = 16; // player hitbox height
export const GRAV = 820;
export const MAX_FALL = 420;
export const ROUND_TIME = 75;
export const WINS_NEEDED = 2;
export const MAX_DUEL = 4; // fighters in one match; more players in the room watch

export const ELEMENT_IDS = ['fire', 'water', 'earth', 'air'];
export const ELEMENTS = {
  fire: { name: 'Огонь', speed: 104, jump: 300, airJumps: 0, armor: 1, regen: 19 },
  water: { name: 'Вода', speed: 98, jump: 296, airJumps: 0, armor: 1, regen: 25 },
  earth: { name: 'Земля', speed: 88, jump: 288, airJumps: 0, armor: 0.8, regen: 18 },
  air: { name: 'Воздух', speed: 114, jump: 304, airJumps: 1, armor: 1.08, regen: 20, glide: true },
};

// Projectile kinds. Index order matters: snapshots send the index.
export const PROJ_KINDS = ['fire', 'flame', 'water', 'ice', 'rock', 'gust', 'meteor'];
export const PROJ = {
  fire: { el: 'fire', w: 7, h: 7, speed: 240, life: 1.4, dmg: 8, kb: 150, lift: 60 },
  flame: { el: 'fire', w: 6, h: 6, speed: 170, life: 0.34, dmg: 4, kb: 100, lift: 40 },
  water: { el: 'water', w: 8, h: 7, speed: 195, life: 1.5, dmg: 7, kb: 120, lift: 50, slow: 1.3 },
  ice: { el: 'water', w: 12, h: 10, speed: 150, life: 1.25, dmg: 13, kb: 110, lift: 270, ground: true },
  rock: { el: 'earth', w: 9, h: 9, speed: 175, life: 2.0, dmg: 12, kb: 220, lift: 90, grav: 520, vy0: -150 },
  gust: { el: 'air', w: 9, h: 12, speed: 280, life: 0.8, dmg: 5, kb: 340, lift: 110 },
  meteor: { el: 'fire', w: 9, h: 9, speed: 0, life: 2.2, dmg: 7, kb: 120, lift: 180, meteor: true },
};

export const MOVES = {
  fire: {
    a1: { proj: 'fire', cd: 0.32, chi: 12, name: 'Огненный шар' },
    a2: { kind: 'burst', cd: 1.2, chi: 30, name: 'Вспышка пламени' },
  },
  water: {
    a1: { proj: 'water', cd: 0.4, chi: 13, name: 'Водяная сфера (замедляет)' },
    a2: { kind: 'icewave', cd: 1.4, chi: 32, name: 'Ледяная волна (подбрасывает)' },
  },
  earth: {
    a1: { proj: 'rock', cd: 0.6, chi: 17, name: 'Валун' },
    a2: { kind: 'wall', cd: 2.2, chi: 30, name: 'Каменная стена' },
  },
  air: {
    a1: { proj: 'gust', cd: 0.3, chi: 11, name: 'Порыв ветра (отбрасывает)' },
    a2: { kind: 'dash', cd: 1.0, chi: 24, name: 'Воздушный рывок' },
  },
};

// Unique passive of every bender.
export const PASSIVES = {
  fire: { name: 'Поджог', desc: 'огненные удары поджигают: 2 урона в секунду, 3 с' },
  water: { name: 'Живая вода', desc: 'водные удары лечат тебя на 40% урона' },
  earth: { name: 'Каменная кожа', desc: 'раз в 7 с следующий удар: вдвое меньше урона и без отброса' },
  air: { name: 'Лёгкость', desc: 'двойной прыжок, удерживай прыжок — планирование' },
};

// Elemental ultimates, charged by the "сила стихии" meter (dealing and taking damage).
export const ULT_MAX = 100;
export const ULT_DEAL = 1.2; // meter per point of damage dealt (ultimates themselves don't charge it)
export const ULT_TAKE = 0.7; // ...and taken
export const ULTS = {
  fire: { kind: 'rain', name: 'Метеоритный дождь', desc: 'на соперника падают 7 метеоров, пробивают платформы над ним' },
  water: { kind: 'wave', name: 'Цунами', desc: 'волна сносит всех на полу: прыгай или лезь на платформу' },
  earth: { kind: 'quake', name: 'Землетрясение', desc: 'трижды бьют шипы из-под ног соперника, трещина предупреждает' },
  air: { kind: 'tornado', name: 'Торнадо', desc: 'смерч затягивает, кружит и отшвыривает соперника' },
};
const BURN_TIME = 3;
const BURN_DPS = 2;
const LIFESTEAL = 0.4;
const SKIN_CD = 7;
export const WAVE_W = 26;
export const WAVE_H = 34;
const WAVE_SPEED = 165;
export const QUAKE_DELAY = 0.42; // crack warning before the spikes come out
export const TORNADO_TOP = 40;
const RAIN_PATTERN = [-6, 18, -22, 4, 26, -14, 10];

// Who wins when two projectiles collide.
const BEATS = { water: 'fire', fire: 'air', air: 'earth', earth: 'water' };

// Animation/state codes sent in snapshots.
export const ST = { IDLE: 0, RUN: 1, AIR: 2, CAST: 3, HURT: 4, SHIELD: 5, DASH: 6, KO: 7 };

const WALL_W = 8;
const WALL_H = 26;

// Start positions on the floor, by number of fighters.
const SPAWN_X = { 2: [64, 256], 3: [56, 264, 160], 4: [40, 280, 120, 200] };

export function spawnX(slot, n) {
  const xs = SPAWN_X[Math.max(2, Math.min(MAX_DUEL, n))];
  return xs[slot] ?? xs[0];
}

function spawnState(slot, n = 2) {
  const x = spawnX(slot, n);
  return {
    x,
    y: FLOOR_Y,
    vx: 0,
    vy: 0,
    face: x < DUEL_W / 2 ? 1 : -1,
    onGround: true,
    groundPlat: -1,
    jumpsLeft: 0,
    drop: 0,
    hp: 100,
    chi: 100,
    cdA1: 0,
    cdA2: 0,
    stun: 0,
    dash: 0,
    dashHit: false,
    inv: 0,
    slow: 0,
    shield: false,
    cast: 0,
    hurt: 0,
    ko: false,
    burn: 0,
    burnAcc: 0,
    burnBy: null,
    skinCd: 0,
  };
}

export function createDuel(participants) {
  const s = {
    game: 'duel',
    t: 0,
    phase: 'intro', // intro -> fight -> roundEnd -> (intro | matchEnd)
    timer: 2.2,
    round: 1,
    roundTime: ROUND_TIME,
    players: participants.slice(0, MAX_DUEL).map((p, i, all) => ({
      id: p.id,
      name: p.name,
      el: ELEMENTS[p.choice] ? p.choice : ELEMENT_IDS[i % 4],
      slot: i,
      wins: 0,
      ult: 0, // kept between rounds: a lost round leaves you with a charged ultimate
      ...spawnState(i, all.length),
    })),
    projs: [],
    walls: [],
    ults: [],
    events: [],
    nextId: 1,
    seed: (0x9e3779b9 ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0,
    roundWinner: null,
    winner: null,
    done: false,
  };
  return s;
}

export function surfaceBelow(x, y) {
  let best = FLOOR_Y;
  for (const pl of PLATFORMS) {
    if (x > pl.x1 && x < pl.x2 && pl.y >= y - 0.5 && pl.y < best) best = pl.y;
  }
  return best;
}

export function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
  // (x,y) = center
  return Math.abs(ax - bx) * 2 < aw + bw && Math.abs(ay - by) * 2 < ah + bh;
}

// Movement only. Shared with client-side prediction, so it must not touch
// anything other than the player object itself. Stats come from `p.stats`
// (other fighting games) or the bender's element; `p.speedMul` scales speed.
export function stepMovement(p, held, pressed, dt, walls, faceX) {
  const E = p.stats || ELEMENTS[p.el];
  p.stun = Math.max(0, p.stun - dt);
  p.slow = Math.max(0, p.slow - dt);
  p.drop = Math.max(0, p.drop - dt);

  if (p.ko) {
    held = 0;
    pressed = 0;
  }

  if (p.dash > 0) {
    p.dash = Math.max(0, p.dash - dt);
    p.vy = 0;
    p.x += p.vx * dt;
    if (p.dash === 0) p.vx *= 0.3;
    p.x = clamp(p.x, ARENA_L + PW / 2, ARENA_R - PW / 2);
    collideWalls(p, walls, p.x - p.vx * dt);
    return;
  }

  const ctl = p.stun <= 0 && !p.ko;
  p.shield = ctl && !!(held & BTN.A3) && p.chi > 1;
  const speed = E.speed * (p.speedMul || 1) * (p.slow > 0 ? 0.6 : 1) * (p.shield ? 0.4 : 1);
  let dir = 0;
  if (ctl) {
    if (held & BTN.LEFT) dir -= 1;
    if (held & BTN.RIGHT) dir += 1;
  }
  if (ctl) {
    if (dir !== 0) p.face = dir;
    else if (faceX != null && p.cast <= 0 && Math.abs(faceX - p.x) > 2) p.face = faceX > p.x ? 1 : -1;
  }

  const accel = p.onGround ? 1500 : 760;
  if (ctl) p.vx = approach(p.vx, dir * speed, accel * dt);
  else p.vx = approach(p.vx, 0, (p.onGround ? 520 : 160) * dt);

  if (ctl && pressed & BTN.UP && !p.shield) {
    if (p.onGround) {
      p.vy = -E.jump;
      p.onGround = false;
      p.jumpsLeft = E.airJumps;
    } else if (p.jumpsLeft > 0) {
      p.vy = -E.jump * 0.88;
      p.jumpsLeft -= 1;
    }
  }
  if (ctl && p.onGround && pressed & BTN.DOWN && p.groundPlat >= 0) {
    p.drop = 0.22;
    p.onGround = false;
    p.y += 1;
  }

  const gliding = E.glide && ctl && held & BTN.UP && p.vy > 0;
  const g = gliding ? GRAV * 0.3 : GRAV;
  p.vy = Math.min(p.vy + g * dt, gliding ? 70 : MAX_FALL);

  const prevX = p.x;
  const prevY = p.y;
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  if (p.x < ARENA_L + PW / 2) {
    p.x = ARENA_L + PW / 2;
    p.vx = 0;
  } else if (p.x > ARENA_R - PW / 2) {
    p.x = ARENA_R - PW / 2;
    p.vx = 0;
  }
  if (p.y - PH < 0) {
    p.y = PH;
    if (p.vy < 0) p.vy = 0;
  }

  collideWalls(p, walls, prevX);

  p.onGround = false;
  p.groundPlat = -1;
  if (p.y >= FLOOR_Y) {
    p.y = FLOOR_Y;
    p.vy = 0;
    p.onGround = true;
  } else if (p.vy >= 0 && p.drop <= 0) {
    for (let i = 0; i < PLATFORMS.length; i++) {
      const pl = PLATFORMS[i];
      if (prevY <= pl.y + 0.01 && p.y >= pl.y && p.x + PW / 2 > pl.x1 && p.x - PW / 2 < pl.x2) {
        p.y = pl.y;
        p.vy = 0;
        p.onGround = true;
        p.groundPlat = i;
        break;
      }
    }
  }
  // Standing on top of an earth wall.
  if (!p.onGround && p.vy >= 0 && walls) {
    for (const w of walls) {
      const top = w.y - w.h;
      if (prevY <= top + 0.01 && p.y >= top && Math.abs(p.x - w.x) * 2 < PW + WALL_W) {
        p.y = top;
        p.vy = 0;
        p.onGround = true;
        p.groundPlat = 100;
        break;
      }
    }
  }
  if (p.onGround) p.jumpsLeft = E.airJumps;
}

function collideWalls(p, walls, prevX) {
  if (!walls) return;
  for (const w of walls) {
    const top = w.y - w.h;
    if (p.y <= top + 0.5 || p.y - PH >= w.y) continue;
    if (Math.abs(p.x - w.x) * 2 < PW + WALL_W) {
      const side = prevX < w.x ? -1 : prevX > w.x ? 1 : p.face === 1 ? -1 : 1;
      p.x = w.x + side * (WALL_W / 2 + PW / 2 + 0.01);
      if (Math.sign(p.vx) === -side) p.vx = 0;
    }
  }
}

// d = damage / heal amount for floating numbers.
export function addEvent(s, k, x, y, e = 0, d = 0) {
  s.events.push({ id: s.nextId++, k, x, y, e, d, t: s.t });
}

export function rand(s) {
  let x = s.seed >>> 0 || 1;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  s.seed = x >>> 0;
  return (s.seed % 100000) / 100000;
}

// Closest opponent still in the round. Works on sim players and on snapshot
// players alike (those carry `st` instead of `ko`).
export function nearestFoe(list, me) {
  let best = null;
  let bestD = Infinity;
  for (const q of list) {
    if (q.id === me.id || q.hp <= 0 || q.ko || q.st === ST.KO) continue;
    const d = Math.hypot(q.x - me.x, (q.y - me.y) * 1.5);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

export function alive(p) {
  return !!p && !p.ko && p.hp > 0;
}

// The ultimate's current target: the one picked when it was cast while they
// are still standing, otherwise whoever is closest to its owner now.
function ultTarget(s, u, owner) {
  const t = s.players.find((p) => p.id === u.target);
  if (alive(t)) return t;
  const n = nearestFoe(s.players, owner);
  u.target = n ? n.id : null;
  return n;
}

export function gainUlt(p, amount) {
  if (p) p.ult = Math.min(ULT_MAX, p.ult + amount);
}

// Damage without knockback or stun (burn, tornado spin).
function dealDamage(s, t, amount, by, element, fromUlt = false) {
  if (t.ko || t.hp <= 0) return;
  let d = amount;
  if (t.shield) {
    d *= 0.25;
    t.chi = Math.max(0, t.chi - amount);
  }
  t.hp = Math.max(0, t.hp - d);
  if (!fromUlt) gainUlt(by, d * ULT_DEAL);
  gainUlt(t, d * ULT_TAKE);
  addEvent(s, 'dot', t.x, t.y - 14, ELEMENT_IDS.indexOf(element), d);
}

function spawnProj(s, p, kind, angle = 0) {
  const d = PROJ[kind];
  const dir = p.face;
  const pr = {
    id: s.nextId++,
    k: kind,
    owner: p.id,
    x: p.x + dir * 9,
    y: p.y - 9,
    vx: Math.cos(angle) * d.speed * dir,
    vy: Math.sin(angle) * d.speed + (d.vy0 || 0),
    life: d.life,
  };
  if (d.ground) {
    pr.y = p.y - d.h / 2;
    pr.vy = p.onGround ? 0 : 60;
  }
  s.projs.push(pr);
  return pr;
}

function doSpecial(s, p) {
  const kind = MOVES[p.el].a2.kind;
  if (kind === 'burst') {
    for (let i = 0; i < 6; i++) spawnProj(s, p, 'flame', -0.5 + (i / 5) * 1.0);
  } else if (kind === 'icewave') {
    spawnProj(s, p, 'ice');
  } else if (kind === 'wall') {
    s.walls = s.walls.filter((w) => w.owner !== p.id);
    const x = clamp(p.x + p.face * 16, ARENA_L + 6, ARENA_R - 6);
    const y = p.onGround ? p.y : surfaceBelow(x, p.y);
    s.walls.push({ id: s.nextId++, owner: p.id, x, y, h: 0, hp: 34, life: 4.5, hitDone: false });
  } else if (kind === 'dash') {
    p.dash = 0.18;
    p.vx = p.face * 440;
    p.vy = 0;
    p.inv = 0.24;
    p.dashHit = false;
  }
  addEvent(s, 'cast', p.x, p.y - 8, ELEMENT_IDS.indexOf(p.el));
}

// extra.by = attacking player (meter, burn, lifesteal); extra.slow = slow seconds;
// extra.ult = the hit comes from an ultimate (does not recharge the attacker's meter).
function hitPlayer(s, t, dmg, kbx, lift, element, extra = {}) {
  if (t.inv > 0 || t.ko) return false;
  const E = ELEMENTS[t.el];
  const by = extra.by || null;
  let d = dmg * E.armor;
  let kx = kbx;
  let ky = lift;
  if (t.shield) {
    d *= 0.25;
    kx *= 0.2;
    ky = 0;
    t.chi = Math.max(0, t.chi - dmg * 1.4);
  } else if (t.el === 'earth' && t.skinCd <= 0) {
    // Stone skin soaks the hit: half damage, no knockback, no stun.
    d *= 0.5;
    kx = 0;
    ky = 0;
    t.skinCd = SKIN_CD;
    addEvent(s, 'skin', t.x, t.y - 8, 2);
  } else {
    t.stun = Math.max(t.stun, 0.18 + Math.min(0.25, Math.abs(kbx) / 1200));
    t.hurt = 0.22;
    if (extra.slow) t.slow = extra.slow;
  }
  t.hp = Math.max(0, t.hp - d);
  t.vx = kx;
  if (ky > 0) {
    t.vy = Math.min(t.vy, -ky);
    t.onGround = false;
  }
  t.inv = 0.06;
  addEvent(s, t.shield ? 'block' : 'hit', t.x, t.y - 8, ELEMENT_IDS.indexOf(element), d);
  if (!extra.ult) gainUlt(by, d * ULT_DEAL);
  gainUlt(t, d * ULT_TAKE);
  if (by && !t.shield) {
    if (by.el === 'fire' && element === 'fire') {
      t.burn = BURN_TIME;
      t.burnBy = by.id;
    }
    if (by.el === 'water' && element === 'water' && by.hp > 0) {
      const heal = Math.min(100 - by.hp, d * LIFESTEAL);
      if (heal > 0.05) {
        by.hp += heal;
        addEvent(s, 'heal', by.x, by.y - 14, 1, heal);
      }
    }
  }
  return true;
}

function doUlt(s, p) {
  const kind = ULTS[p.el].kind;
  const foe = nearestFoe(s.players, p);
  const u = { id: s.nextId++, k: kind, owner: p.id, t: 0, n: 0, target: foe ? foe.id : null };
  if (kind === 'wave') Object.assign(u, { x: p.x - p.face * 6, dir: p.face, hits: [] });
  else if (kind === 'quake') u.marks = [];
  else if (kind === 'tornado') Object.assign(u, { x: clamp(p.x + p.face * 26, ARENA_L + 10, ARENA_R - 10), vx: 0, life: 3.2, caught: 0, tick: 0, holdY: 0, victim: null });
  s.ults = s.ults.filter((x) => x.owner !== p.id);
  s.ults.push(u);
  addEvent(s, 'ult', p.x, p.y - 10, ELEMENT_IDS.indexOf(p.el));
}

function stepUlts(s, dt) {
  for (const u of s.ults) {
    const owner = s.players.find((p) => p.id === u.owner);
    u.t += dt;
    if (!owner) {
      u.dead = true;
      continue;
    }
    const foes = s.players.filter((p) => p.id !== owner.id && alive(p));
    if (u.k === 'rain') {
      // 7 meteors in a spread pattern around where the opponent is heading:
      // standing still costs you most of them, running dodges some.
      const foe = ultTarget(s, u, owner);
      if (!foe) {
        u.dead = true;
        continue;
      }
      while (u.n < 7 && u.t >= 0.3 + u.n * 0.2) {
        const off = RAIN_PATTERN[u.n];
        u.n++;
        const dir = foe.x >= owner.x ? 1 : -1;
        const tx = clamp(foe.x + foe.vx * 0.4 + off + (rand(s) - 0.5) * 8, ARENA_L + 8, ARENA_R - 8);
        const vy = 260;
        const fall = (FLOOR_Y + 12) / vy;
        // Explodes at the opponent's level: it smashes through platforms above them.
        const gy = foe.onGround ? foe.y : surfaceBelow(tx, foe.y);
        s.projs.push({ id: s.nextId++, k: 'meteor', owner: owner.id, x: tx - dir * 45 * fall, y: -12, vx: dir * 45, vy, life: PROJ.meteor.life, gy, ult: true });
      }
      if (u.n >= 7) u.dead = true;
    } else if (u.k === 'wave') {
      u.x += u.dir * WAVE_SPEED * dt;
      if (u.x < ARENA_L - WAVE_W || u.x > ARENA_R + WAVE_W) u.dead = true;
      // "Камень пробивает воду": an earth wall breaks the wave.
      for (const w of s.walls) {
        if (w.h > 6 && Math.abs(w.x - u.x) * 2 < WAVE_W + WALL_W && w.y > FLOOR_Y - WAVE_H) {
          u.dead = true;
          w.hp -= 20;
          addEvent(s, 'splash', w.x, FLOOR_Y - 16, 1);
          break;
        }
      }
      if (u.dead) continue;
      // Washes away enemy projectiles near the floor (boulders roll through).
      for (const pr of s.projs) {
        if (pr.owner !== u.owner && pr.k !== 'rock' && pr.life > 0 && Math.abs(pr.x - u.x) * 2 < WAVE_W && pr.y > FLOOR_Y - WAVE_H) {
          pr.life = 0;
          addEvent(s, 'clash', pr.x, pr.y, 1);
        }
      }
      // Sweeps every opponent on the floor, each one once.
      for (const foe of foes) {
        if (u.hits.includes(foe.id) || Math.abs(foe.x - u.x) * 2 >= WAVE_W + PW || foe.y <= FLOOR_Y - WAVE_H + 2) continue;
        if (hitPlayer(s, foe, 16, u.dir * 280, 220, 'water', { slow: 2, by: owner, ult: true })) u.hits.push(foe.id);
      }
    } else if (u.k === 'quake') {
      // Three eruptions; each one is marked by a crack where the opponent stood.
      while (u.n < 3 && u.t >= 0.15 + u.n * 0.45) {
        u.n++;
        const foe = ultTarget(s, u, owner);
        if (!foe) continue;
        const x = clamp(foe.x + foe.vx * 0.2, ARENA_L + 10, ARENA_R - 10);
        const y = foe.onGround ? foe.y : surfaceBelow(x, foe.y);
        u.marks.push({ x, y, t: 0, done: false });
        addEvent(s, 'crack', x, y, 2);
      }
      for (const m of u.marks) {
        m.t += dt;
        if (!m.done && m.t >= QUAKE_DELAY) {
          m.done = true;
          addEvent(s, 'spikes', m.x, m.y - 6, 2);
          for (const foe of foes) {
            if (Math.abs(foe.x - m.x) < 14 && foe.y > m.y - 8 && foe.y <= m.y + 1) {
              hitPlayer(s, foe, 10, (foe.x >= m.x ? 1 : -1) * 70, 330, 'earth', { by: owner, ult: true });
            }
          }
        }
      }
      u.marks = u.marks.filter((m) => m.t < QUAKE_DELAY + 0.4);
      if (u.n >= 3 && !u.marks.length) u.dead = true;
    } else if (u.k === 'tornado') {
      u.life -= dt;
      const foe = u.caught > 0 ? s.players.find((p) => p.id === u.victim) : ultTarget(s, u, owner);
      if (u.caught > 0 && !foe) {
        u.dead = true;
        continue;
      }
      if (u.caught > 0) {
        // Spin the opponent inside the funnel, then fling them.
        u.caught += dt;
        foe.x += (u.x - foe.x) * Math.min(1, 10 * dt);
        foe.y += (u.holdY - foe.y) * Math.min(1, 5 * dt);
        foe.vx = 0;
        foe.vy = 0;
        foe.onGround = false;
        foe.stun = Math.max(foe.stun, 0.15);
        u.tick -= dt;
        if (u.tick <= 0) {
          u.tick = 0.25;
          dealDamage(s, foe, 2.5, owner, 'air', true);
        }
        if (u.caught >= 1.25 || foe.hp <= 0) {
          u.dead = true;
          foe.inv = 0;
          hitPlayer(s, foe, 6, (foe.x >= owner.x ? 1 : -1) * 260, 260, 'air', { by: owner, ult: true });
        }
      } else {
        // Drifts toward its target and pulls in everyone close by.
        if (foe) u.vx = approach(u.vx || 0, Math.sign(foe.x - u.x) * 80, 160 * dt);
        u.x = clamp(u.x + (u.vx || 0) * dt, ARENA_L + 10, ARENA_R - 10);
        for (const f of foes) {
          if (f.dash > 0) continue;
          const dx = f.x - u.x;
          // Pull is slower than running: you can escape by running away.
          if (Math.abs(dx) < 46) f.x = clamp(f.x - Math.sign(dx) * 55 * dt, ARENA_L + PW / 2, ARENA_R - PW / 2);
          if (Math.abs(f.x - u.x) < 9 && f.y > TORNADO_TOP) {
            u.caught = 1e-4;
            u.victim = f.id;
            u.tick = 0;
            u.holdY = Math.max(TORNADO_TOP + 16, f.y - 38);
            addEvent(s, 'caught', f.x, f.y - 8, 3);
            break;
          }
        }
        // The funnel swallows enemy projectiles.
        for (const pr of s.projs) {
          if (pr.owner !== u.owner && pr.life > 0 && Math.abs(pr.x - u.x) < 12 && pr.y > TORNADO_TOP) {
            pr.life = 0;
            addEvent(s, 'clash', pr.x, pr.y, 3);
          }
        }
        if (u.life <= 0) u.dead = true;
      }
    }
  }
  s.ults = s.ults.filter((u) => !u.dead);
}

function explodeMeteor(s, pr, groundY) {
  addEvent(s, 'boom', pr.x, groundY - 4, 0);
  const by = s.players.find((p) => p.id === pr.owner);
  for (const t of s.players) {
    if (t.id === pr.owner || t.ko) continue;
    if (Math.abs(t.x - pr.x) < 16 + PW / 2 && t.y > groundY - 22 && t.y - PH < groundY + 2) {
      hitPlayer(s, t, 4, (t.x >= pr.x ? 1 : -1) * 130, 200, 'fire', { by, ult: true });
    }
  }
}

function stepCombat(s, p, held, pressed, dt) {
  const M = MOVES[p.el];
  const E = ELEMENTS[p.el];
  p.cdA1 -= dt;
  p.cdA2 -= dt;
  p.inv = Math.max(0, p.inv - dt);
  p.cast = Math.max(0, p.cast - dt);
  p.hurt = Math.max(0, p.hurt - dt);
  if (p.shield) p.chi = Math.max(0, p.chi - 26 * dt);
  else p.chi = Math.min(100, p.chi + E.regen * dt);
  if (p.skinCd > 0) p.skinCd = Math.max(0, p.skinCd - dt);
  if (p.burn > 0) {
    p.burn = p.ko ? 0 : Math.max(0, p.burn - dt);
    p.burnAcc += dt;
    if (p.burnAcc >= 0.5) {
      p.burnAcc -= 0.5;
      dealDamage(s, p, BURN_DPS * 0.5, s.players.find((q) => q.id === p.burnBy), 'fire');
    }
  } else p.burnAcc = 0;
  if (p.ko || p.stun > 0 || p.dash > 0 || p.shield) return;
  const want = held | pressed;
  if (want & BTN.A4 && p.ult >= ULT_MAX) {
    doUlt(s, p);
    p.ult = 0;
    p.cast = 0.45;
    p.cdA1 = Math.max(p.cdA1, 0.3);
    p.cdA2 = Math.max(p.cdA2, 0.3);
  } else if (want & BTN.A2 && p.cdA2 <= 0 && p.chi >= M.a2.chi) {
    doSpecial(s, p);
    p.cdA2 = M.a2.cd;
    p.chi -= M.a2.chi;
    p.cast = 0.25;
    p.cdA1 = Math.max(p.cdA1, 0.15);
  } else if (want & BTN.A1 && p.cdA1 <= 0 && p.chi >= M.a1.chi) {
    spawnProj(s, p, M.a1.proj);
    p.cdA1 = M.a1.cd;
    p.chi -= M.a1.chi;
    p.cast = 0.2;
  }
}

function stepProjectiles(s, dt) {
  const players = s.players;
  for (const pr of s.projs) {
    const d = PROJ[pr.k];
    pr.life -= dt;
    if (d.ground) {
      pr.vy = Math.min(pr.vy + GRAV * dt, MAX_FALL);
      const prevBottom = pr.y + d.h / 2;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      let bottom = pr.y + d.h / 2;
      if (bottom >= FLOOR_Y) {
        pr.y = FLOOR_Y - d.h / 2;
        pr.vy = 0;
      } else if (pr.vy >= 0) {
        for (const pl of PLATFORMS) {
          if (prevBottom <= pl.y + 0.01 && bottom >= pl.y && pr.x > pl.x1 && pr.x < pl.x2) {
            pr.y = pl.y - d.h / 2;
            pr.vy = 0;
            break;
          }
        }
      }
    } else if (d.meteor) {
      // Falls from the sky and explodes on the floor or on top of a platform.
      const prevBottom = pr.y + d.h / 2;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      const bottom = pr.y + d.h / 2;
      let land = bottom >= FLOOR_Y ? FLOOR_Y : null;
      if (land == null) {
        for (const pl of PLATFORMS) {
          if (pl.y >= (pr.gy ?? 0) - 0.5 && prevBottom <= pl.y + 0.01 && bottom >= pl.y && pr.x > pl.x1 && pr.x < pl.x2) {
            land = pl.y;
            break;
          }
        }
      }
      if (land != null) {
        pr.life = 0;
        explodeMeteor(s, pr, land);
      }
    } else {
      if (d.grav) pr.vy += d.grav * dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.k === 'rock' && pr.y + d.h / 2 >= FLOOR_Y) {
        pr.life = 0;
        addEvent(s, 'shatter', pr.x, FLOOR_Y - 3, 2);
      }
    }
    if (pr.x < ARENA_L - 4 || pr.x > ARENA_R + 4 || pr.y < -20 || pr.y > DUEL_H + 10) pr.life = 0;
    if (pr.life <= 0) continue;

    for (const w of s.walls) {
      if (w.h < 4) continue;
      if (overlap(pr.x, pr.y, d.w, d.h, w.x, w.y - w.h / 2, WALL_W, w.h)) {
        pr.life = 0;
        w.hp -= d.dmg;
        addEvent(s, 'clash', pr.x, pr.y, ELEMENT_IDS.indexOf(d.el));
        break;
      }
    }
    if (pr.life <= 0) continue;

    for (const t of players) {
      if (t.id === pr.owner || t.ko) continue;
      if (overlap(pr.x, pr.y, d.w, d.h, t.x, t.y - PH / 2, PW, PH)) {
        const dir = (d.meteor ? 0 : Math.sign(pr.vx)) || (t.x > pr.x ? 1 : -1);
        const by = players.find((q) => q.id === pr.owner);
        if (hitPlayer(s, t, d.dmg, dir * d.kb, d.lift, d.el, { slow: d.slow, by, ult: !!pr.ult })) pr.life = 0;
        break;
      }
    }
  }

  // Projectile vs projectile: element wheel decides.
  const ps = s.projs;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    if (a.life <= 0) continue;
    const da = PROJ[a.k];
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j];
      if (b.life <= 0 || b.owner === a.owner) continue;
      const db = PROJ[b.k];
      if (!overlap(a.x, a.y, da.w, da.h, b.x, b.y, db.w, db.h)) continue;
      if (BEATS[da.el] === db.el) b.life = 0;
      else if (BEATS[db.el] === da.el) a.life = 0;
      else {
        a.life = 0;
        b.life = 0;
      }
      addEvent(s, 'clash', (a.x + b.x) / 2, (a.y + b.y) / 2, ELEMENT_IDS.indexOf(da.el));
      if (a.life <= 0) break;
    }
  }
  s.projs = s.projs.filter((p) => p.life > 0);
  if (s.projs.length > 40) s.projs.splice(0, s.projs.length - 40);
}

function stepWalls(s, dt) {
  for (const w of s.walls) {
    w.life -= dt;
    if (w.h < WALL_H) {
      w.h = Math.min(WALL_H, w.h + 220 * dt);
      if (!w.hitDone) {
        for (const t of s.players) {
          if (t.id === w.owner) continue;
          if (Math.abs(t.x - w.x) * 2 < PW + WALL_W + 4 && t.y > w.y - w.h - 2 && t.y - PH < w.y) {
            w.hitDone = true;
            hitPlayer(s, t, 7, (t.x >= w.x ? 1 : -1) * 160, 280, 'earth', { by: s.players.find((q) => q.id === w.owner) });
          }
        }
      }
    }
    if (w.hp <= 0 || w.life <= 0) {
      addEvent(s, 'break', w.x, w.y - w.h / 2, 2);
      w.dead = true;
    }
  }
  s.walls = s.walls.filter((w) => !w.dead);
}

function resetRound(s) {
  s.players.forEach((p, i) => Object.assign(p, spawnState(i, s.players.length)));
  s.projs = [];
  s.walls = [];
  s.ults = [];
  s.roundTime = ROUND_TIME;
  s.roundWinner = null;
}

// inputs: { [playerId]: { held, pressed } }
export function stepDuel(s, inputs, dt) {
  s.t += dt;
  s.events = s.events.filter((e) => s.t - e.t < 0.7);
  const fighting = s.phase === 'fight';

  for (const p of s.players) {
    const foe = nearestFoe(s.players, p);
    const inp = (fighting && inputs[p.id]) || { held: 0, pressed: 0 };
    stepMovement(p, inp.held, inp.pressed, dt, s.walls, foe ? foe.x : null);
    stepCombat(s, p, inp.held, inp.pressed, dt);
  }

  // Air dash contact damage (the first opponent it runs into).
  for (const p of s.players) {
    if (p.dash > 0 && !p.dashHit) {
      const t = s.players.find((q) => q !== p && alive(q) && overlap(p.x, p.y - PH / 2, PW + 4, PH, q.x, q.y - PH / 2, PW, PH));
      if (t) {
        p.dashHit = true;
        hitPlayer(s, t, 7, p.face * 260, 160, 'air', { by: p });
      }
    }
  }

  stepUlts(s, dt);
  stepProjectiles(s, dt);
  stepWalls(s, dt);
  stepRoundFlow(s, dt, resetRound);
}

// Intro -> fight -> round end -> next round or match end, every one for
// themselves. Shared by the fighting games; `reset` puts a new round in place.
export function stepRoundFlow(s, dt, reset) {
  if (s.phase === 'intro') {
    s.timer -= dt;
    if (s.timer <= 0) {
      s.phase = 'fight';
      addEvent(s, 'go', DUEL_W / 2, 60);
    }
  } else if (s.phase === 'fight') {
    s.roundTime -= dt;
    // Knocked out benders lie where they fell until the round is over.
    for (const p of s.players) {
      if (p.hp <= 0 && !p.ko) {
        p.ko = true;
        p.shield = false;
        addEvent(s, 'ko', p.x, p.y - 8);
      }
    }
    const standing = s.players.filter((p) => !p.ko);
    if (standing.length <= 1 || s.roundTime <= 0) {
      // Last one standing wins; on time-out the healthiest one, unless tied.
      let winner = null;
      if (standing.length === 1) winner = standing[0];
      else if (standing.length > 1) {
        const top = Math.max(...standing.map((p) => p.hp));
        const best = standing.filter((p) => p.hp === top);
        if (best.length === 1) winner = best[0];
      }
      if (winner) winner.wins += 1;
      s.roundWinner = winner ? winner.id : 'draw';
      s.phase = 'roundEnd';
      s.timer = 2.6;
    }
  } else if (s.phase === 'roundEnd') {
    s.timer -= dt;
    if (s.timer <= 0) {
      const champ = s.players.find((p) => p.wins >= WINS_NEEDED) || (s.players.length < 2 ? s.players[0] : null);
      // (Only one player can reach WINS_NEEDED per round, so `find` is safe.)
      if (champ) {
        s.winner = champ.id;
        s.phase = 'matchEnd';
        s.timer = 3.5;
      } else {
        s.round += 1;
        reset(s);
        s.phase = 'intro';
        s.timer = 2.0;
      }
    }
  } else if (s.phase === 'matchEnd') {
    s.timer -= dt;
    if (s.timer <= 0) s.done = true;
  }
}

// A fighter left mid-match. With one opponent left, that one wins the match;
// with more, the leaver just drops out and the round goes on.
export function duelForfeit(s, id) {
  const leaving = s.players.find((p) => p.id === id);
  if (!leaving || s.winner) return;
  s.players = s.players.filter((p) => p.id !== id);
  s.ults = s.ults.filter((u) => u.owner !== id);
  if (s.players.length > 1) return;
  const other = s.players[0];
  if (other) {
    other.wins = Math.max(other.wins, WINS_NEEDED);
    s.winner = other.id;
  }
  s.phase = 'matchEnd';
  s.timer = 3;
}

export function duelResults(s) {
  const w = s.players.find((p) => p.id === s.winner);
  return {
    game: 'duel',
    winner: w ? { id: w.id, name: w.name, el: w.el } : null,
    rows: s.players
      .map((p) => ({ id: p.id, name: p.name, el: p.el, wins: p.wins }))
      .sort((a, b) => (b.id === s.winner) - (a.id === s.winner) || b.wins - a.wins),
  };
}

function stateCode(p) {
  if (p.ko) return ST.KO;
  if (p.dash > 0) return ST.DASH;
  if (p.hurt > 0 || p.stun > 0) return ST.HURT;
  if (p.shield) return ST.SHIELD;
  if (p.cast > 0) return ST.CAST;
  if (!p.onGround) return ST.AIR;
  if (Math.abs(p.vx) > 8) return ST.RUN;
  return ST.IDLE;
}

export function duelSnapshot(s, acks) {
  return {
    g: 'duel',
    t: Math.round(s.t * 1000),
    ph: s.phase,
    tm: r1(s.timer),
    rt: Math.max(0, Math.ceil(s.roundTime)),
    rd: s.round,
    rw: s.roundWinner,
    win: s.winner,
    ps: s.players.map((p) => ({
      id: p.id,
      n: p.name,
      el: p.el,
      x: r1(p.x),
      y: r1(p.y),
      vx: r1(p.vx),
      vy: r1(p.vy),
      f: p.face,
      hp: Math.ceil(p.hp),
      chi: Math.round(p.chi),
      w: p.wins,
      st: stateCode(p),
      og: p.onGround ? 1 : 0,
      gp: p.groundPlat,
      jl: p.jumpsLeft,
      dr: r2(p.drop),
      sn: r2(p.stun),
      ds: r2(p.dash),
      sw: r2(p.slow),
      c1: r2(Math.max(0, p.cdA1)),
      c2: r2(Math.max(0, p.cdA2)),
      u: Math.floor(p.ult),
      bn: p.burn > 0 ? 1 : 0,
      sk: p.el === 'earth' && p.skinCd <= 0 ? 1 : 0,
      q: (acks && acks[p.id]) || 0,
    })),
    pr: s.projs.map((p) => [p.id, PROJ_KINDS.indexOf(p.k), r1(p.x), r1(p.y), r1(p.vx), r1(p.vy)]),
    wl: s.walls.map((w) => [w.id, r1(w.x), r1(w.y), r1(w.h), Math.ceil(w.hp)]),
    // Active ultimates: wave [id,'w',x,dir], tornado [id,'t',x,caught,life],
    // quake [id,'q',[[x,y,age],...]], meteor rain [id,'r',age].
    ul: s.ults.map((u) => {
      if (u.k === 'wave') return [u.id, 'w', r1(u.x), u.dir];
      if (u.k === 'tornado') return [u.id, 't', r1(u.x), u.caught > 0 ? 1 : 0, r1(Math.max(0, u.life))];
      if (u.k === 'quake') return [u.id, 'q', u.marks.map((m) => [r1(m.x), r1(m.y), r2(m.t)])];
      return [u.id, 'r', r2(u.t)];
    }),
    ev: s.events.map((e) => [e.id, e.k, r1(e.x), r1(e.y), e.e, r1(e.d || 0)]),
  };
}

// Rebuild a movement-capable player object from snapshot data (prediction).
export function playerFromSnap(sp) {
  return {
    id: sp.id,
    el: sp.el,
    x: sp.x,
    y: sp.y,
    vx: sp.vx,
    vy: sp.vy,
    face: sp.f,
    onGround: !!sp.og,
    groundPlat: sp.gp,
    jumpsLeft: sp.jl,
    drop: sp.dr,
    stun: sp.sn,
    dash: sp.ds,
    slow: sp.sw,
    chi: sp.chi,
    cast: sp.st === ST.CAST ? 0.1 : 0,
    shield: sp.st === ST.SHIELD,
    ko: sp.st === ST.KO,
  };
}

export function wallsFromSnap(snap) {
  return (snap.wl || []).map(([id, x, y, h]) => ({ id, x, y, h }));
}
