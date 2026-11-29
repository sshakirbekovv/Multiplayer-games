// "Арена героев" — RPG brawl for 2–4 heroes (every one for themselves):
// warrior, mage, archer and assassin. Runs on the duel engine (movement,
// platforms, rounds); only the classes and their moves live here.
import { BTN } from './input.js';
import { clamp, r1, r2 } from './util.js';
import {
  DUEL_W,
  FLOOR_Y,
  ARENA_L,
  ARENA_R,
  PW,
  PH,
  ST,
  MAX_DUEL,
  ULT_MAX,
  ULT_DEAL,
  ULT_TAKE,
  ROUND_TIME,
  stepMovement,
  stepRoundFlow,
  nearestFoe,
  alive,
  overlap,
  surfaceBelow,
  addEvent,
  rand,
  gainUlt,
  spawnX,
  playerFromSnap,
} from './duel.js';

export const CLASS_IDS = ['warrior', 'mage', 'archer', 'assassin'];
// Movement stats (read by stepMovement) plus defence.
export const CLASSES = {
  warrior: { name: 'Воин', speed: 92, jump: 292, airJumps: 0, armor: 0.88, kb: 0.6, regen: 18 },
  mage: { name: 'Маг', speed: 96, jump: 296, airJumps: 0, armor: 1.05, kb: 1, regen: 24 },
  archer: { name: 'Лучник', speed: 110, jump: 302, airJumps: 1, armor: 0.92, kb: 1, regen: 20 },
  assassin: { name: 'Ассасин', speed: 116, jump: 306, airJumps: 0, armor: 1.05, kb: 1.1, regen: 21 },
};

// `chi` is the energy cost; the lobby and the touch buttons read these.
export const HERO_MOVES = {
  warrior: {
    a1: { cd: 0.46, chi: 13, name: 'Удар мечом (бьёт всех перед собой)' },
    a2: { cd: 2.2, chi: 30, name: 'Рывок щитом (оглушает)' },
  },
  mage: {
    a1: { cd: 0.4, chi: 14, name: 'Огненный шар' },
    a2: { cd: 2.4, chi: 34, name: 'Цепная молния (перескакивает)' },
  },
  archer: {
    a1: { cd: 0.46, chi: 10, name: 'Стрела' },
    a2: { cd: 2.0, chi: 28, name: 'Залп из трёх стрел' },
  },
  assassin: {
    a1: { cd: 0.24, chi: 11, name: 'Удар кинжалами' },
    a2: { cd: 2.6, chi: 32, name: 'Теневой шаг (за спину врагу)' },
  },
};

export const HERO_PASSIVES = {
  warrior: { name: 'Тяжёлая броня', desc: 'на 12% меньше урона и почти не отлетает от ударов' },
  mage: { name: 'Чародейство', desc: 'каждый третий огненный шар — большой и взрывается, задевая всех рядом' },
  archer: { name: 'Меткость', desc: 'стрелы издалека бьют на 35% сильнее; двойной прыжок' },
  assassin: { name: 'Тень', desc: 'уворачивается от каждого пятого удара; удар в спину всегда крит ×2, иначе шанс 30%' },
};

export const HERO_ULTS = {
  warrior: { kind: 'rage', name: 'Ярость берсерка', desc: 'боевой клич отбрасывает всех рядом; 5 с урон ×1,35, удары не сбивают и лечат' },
  mage: { kind: 'storm', name: 'Гроза', desc: 'над каждым соперником вспыхивает метка — через миг бьёт молния, и так дважды' },
  archer: { kind: 'pierce', name: 'Пронзающая стрела', desc: 'прицел через всю арену, затем стрела насквозь бьёт всех на линии' },
  assassin: { kind: 'shadow', name: 'Танец теней', desc: '5 с невидимости и быстрый бег; три следующих удара — крит ×2,5' },
};

// Projectiles. Index order matters: snapshots send the index.
export const HERO_PROJ_KINDS = ['bolt', 'bigbolt', 'arrow'];
const HPROJ = {
  bolt: { w: 7, h: 7, speed: 215, life: 1.4, dmg: 7, kb: 140, lift: 60 },
  bigbolt: { w: 11, h: 11, speed: 185, life: 1.6, dmg: 12, kb: 210, lift: 130, blast: 26 },
  arrow: { w: 10, h: 5, speed: 340, life: 1.3, dmg: 8, kb: 120, lift: 40, grav: 90 },
};
const ARROW_FAR = 95; // archer: farther than this counts as a long shot
const FAR_BONUS = 1.35;
export const LIGHTNING_RANGE = 130;

const RAGE_TIME = 5;
const DODGE = 0.2; // assassin's chance to slip a hit
const SHADOW_TIME = 5;
export const STORM_DELAY = 0.6; // warning mark before the lightning
export const PIERCE_AIM = 0.55; // archer aims this long, then fires

function heroState(slot, n, cls) {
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
    stats: CLASSES[cls],
    speedMul: 1,
    rage: 0,
    shadow: 0,
    crits: 0,
    casts: 0,
  };
}

export function createHeroes(participants) {
  const parts = participants.slice(0, MAX_DUEL);
  return {
    game: 'heroes',
    t: 0,
    phase: 'intro',
    timer: 2.2,
    round: 1,
    roundTime: ROUND_TIME,
    players: parts.map((p, i) => {
      const cls = CLASSES[p.choice] ? p.choice : CLASS_IDS[i % 4];
      return { id: p.id, name: p.name, el: cls, slot: i, wins: 0, ult: 0, ...heroState(i, parts.length, cls) };
    }),
    projs: [],
    ults: [],
    events: [],
    nextId: 1,
    seed: (0x85ebca6b ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0,
    roundWinner: null,
    winner: null,
    done: false,
  };
}

function resetRound(s) {
  s.players.forEach((p, i) => Object.assign(p, heroState(i, s.players.length, p.el)));
  s.projs = [];
  s.ults = [];
  s.roundTime = ROUND_TIME;
  s.roundWinner = null;
}

const clsIdx = (p) => (p ? CLASS_IDS.indexOf(p.el) : 0);

// Lines between two points (lightning) carry a second point.
function addLine(s, k, x, y, x2, y2, e) {
  addEvent(s, k, x, y, e);
  const ev = s.events[s.events.length - 1];
  ev.x2 = x2;
  ev.y2 = y2;
}

// extra: by (attacker), crit, stun (seconds), ult (does not charge the attacker's meter)
function hitPlayer(s, t, dmg, kbx, lift, extra = {}) {
  if ((t.inv > 0 && !extra.multi) || t.ko) return false;
  const C = CLASSES[t.el];
  if (t.el === 'assassin' && !extra.ult && !t.shield && rand(s) < DODGE) {
    t.inv = 0.06;
    addEvent(s, 'dodge', t.x, t.y - 10, 3);
    return false;
  }
  const by = extra.by || null;
  let d = dmg * C.armor;
  if (by && by.rage > 0) d *= 1.35;
  let kx = kbx * C.kb;
  let ky = lift * C.kb;
  if (t.shield) {
    d *= 0.25;
    kx *= 0.2;
    ky = 0;
    t.chi = Math.max(0, t.chi - dmg * 1.4);
  } else if (t.rage > 0) {
    // A raging warrior shrugs it off: no stun, barely moved.
    kx *= 0.3;
    ky *= 0.3;
  } else {
    t.stun = Math.max(t.stun, extra.stun ?? 0.18 + Math.min(0.25, Math.abs(kbx) / 1200));
    t.hurt = 0.22;
  }
  t.hp = Math.max(0, t.hp - d);
  t.vx = kx;
  if (ky > 0) {
    t.vy = Math.min(t.vy, -ky);
    t.onGround = false;
  }
  t.inv = 0.06;
  addEvent(s, t.shield ? 'block' : extra.crit ? 'crit' : 'hit', t.x, t.y - 8, clsIdx(by), d);
  if (!extra.ult) gainUlt(by, d * ULT_DEAL);
  gainUlt(t, d * ULT_TAKE);
  if (by && by.rage > 0 && !t.shield && by.hp > 0) {
    const heal = Math.min(100 - by.hp, d * 0.2);
    if (heal > 0.05) {
      by.hp += heal;
      addEvent(s, 'heal', by.x, by.y - 14, 0, heal);
    }
  }
  return true;
}

function foesOf(s, p) {
  return s.players.filter((q) => q.id !== p.id && alive(q));
}

// Melee swing: everyone in a box in front of the hero.
function swing(s, p, reach, h, dmg, kb, lift, assassin) {
  const cx = p.x + p.face * (reach / 2 + 2);
  const cy = p.y - 8;
  let hitAny = false;
  let critUsed = false;
  for (const t of foesOf(s, p)) {
    if (!overlap(cx, cy, reach, h, t.x, t.y - PH / 2, PW, PH)) continue;
    let mult = 1;
    let crit = false;
    if (assassin) {
      const behind = (t.x - p.x) * p.face > 0 && t.face === p.face;
      if (p.crits > 0) {
        mult = 2.5;
        crit = true;
        critUsed = true;
      } else if (behind || rand(s) < 0.3) {
        mult = 2;
        crit = true;
      }
    }
    if (hitPlayer(s, t, dmg * mult, p.face * kb, lift, { by: p, crit })) hitAny = true;
  }
  if (critUsed) p.crits -= 1;
  addEvent(s, assassin ? 'stab' : 'slash', cx, cy, clsIdx(p), p.face);
  return hitAny;
}

function spawnProj(s, p, kind, angle = 0, multi = false) {
  const d = HPROJ[kind];
  s.projs.push({
    multi, // volley arrows: each one can hit
    id: s.nextId++,
    k: kind,
    owner: p.id,
    x: p.x + p.face * 8,
    y: p.y - 9,
    vx: Math.cos(angle) * d.speed * p.face,
    vy: Math.sin(angle) * d.speed,
    life: d.life,
    ox: p.x,
  });
}

function doAttack(s, p) {
  if (p.el === 'warrior') swing(s, p, 26, 20, 10, 140, 90, false);
  else if (p.el === 'assassin') swing(s, p, 21, 16, 6, 100, 50, true);
  else if (p.el === 'mage') {
    p.casts += 1;
    spawnProj(s, p, p.casts % 3 === 0 ? 'bigbolt' : 'bolt');
    addEvent(s, 'cast', p.x + p.face * 8, p.y - 9, clsIdx(p));
  } else {
    spawnProj(s, p, 'arrow', -0.04);
    addEvent(s, 'shoot', p.x, p.y - 9, clsIdx(p));
  }
}

function doSpecial(s, p) {
  if (p.el === 'warrior') {
    // Shield charge: a dash that stuns whoever it runs into.
    p.dash = 0.24;
    p.vx = p.face * 360;
    p.vy = 0;
    p.dashHit = false;
    addEvent(s, 'charge', p.x, p.y - 8, 0, p.face);
  } else if (p.el === 'mage') {
    // Chain lightning: the nearest opponent in front, then one more near them.
    const ahead = s.players.filter((q) => q.id !== p.id && alive(q) && (q.x - p.x) * p.face > -16 && Math.hypot(q.x - p.x, q.y - p.y) < LIGHTNING_RANGE);
    const first = nearestFoe(ahead, p);
    if (first) {
      addLine(s, 'zap', p.x + p.face * 6, p.y - 12, first.x, first.y - 8, 1);
      hitPlayer(s, first, 9, Math.sign(first.x - p.x || p.face) * 120, 60, { by: p, stun: 0.18 });
      const rest = foesOf(s, p).filter((q) => q !== first && Math.hypot(q.x - first.x, q.y - first.y) < 95);
      const second = rest.sort((a, b) => Math.hypot(a.x - first.x, a.y - first.y) - Math.hypot(b.x - first.x, b.y - first.y))[0];
      if (second) {
        addLine(s, 'zap', first.x, first.y - 8, second.x, second.y - 8, 1);
        hitPlayer(s, second, 8, Math.sign(second.x - first.x || 1) * 100, 40, { by: p, stun: 0.3 });
      }
    } else {
      addLine(s, 'zap', p.x + p.face * 6, p.y - 12, p.x + p.face * 70, p.y - 14, 1);
    }
  } else if (p.el === 'archer') {
    for (const a of [-0.11, -0.04, 0.03]) spawnProj(s, p, 'arrow', a, true);
    addEvent(s, 'shoot', p.x, p.y - 9, clsIdx(p));
  } else {
    // Shadow step: appear behind the nearest opponent and stab them in the back.
    const t = nearestFoe(s.players, p);
    const from = { x: p.x, y: p.y };
    if (t && Math.hypot(t.x - p.x, t.y - p.y) < 150) {
      p.x = clamp(t.x - t.face * 13, ARENA_L + PW / 2, ARENA_R - PW / 2);
      p.y = t.y;
      p.face = t.x >= p.x ? 1 : -1;
      p.vx = 0;
      p.vy = 0;
      p.onGround = t.onGround;
      p.groundPlat = t.groundPlat;
    } else {
      p.x = clamp(p.x + p.face * 60, ARENA_L + PW / 2, ARENA_R - PW / 2);
    }
    addEvent(s, 'blink', from.x, from.y - 8, 3);
    addEvent(s, 'blink', p.x, p.y - 8, 3);
    swing(s, p, 18, 18, 8, 150, 80, true);
  }
}

function doUlt(s, p) {
  const kind = { warrior: 'rage', mage: 'storm', archer: 'pierce', assassin: 'shadow' }[p.el];
  addEvent(s, 'ult', p.x, p.y - 10, clsIdx(p));
  if (kind === 'rage') {
    p.rage = RAGE_TIME;
    addEvent(s, 'roar', p.x, p.y - 8, 0);
    for (const t of foesOf(s, p)) {
      if (Math.abs(t.x - p.x) < 60 && Math.abs(t.y - p.y) < 30) hitPlayer(s, t, 6, (t.x >= p.x ? 1 : -1) * 280, 170, { by: p, ult: true });
    }
  } else if (kind === 'shadow') {
    p.shadow = SHADOW_TIME;
    p.crits = 3;
  } else {
    s.ults = s.ults.filter((u) => u.owner !== p.id);
    if (kind === 'storm') s.ults.push({ id: s.nextId++, k: 'storm', owner: p.id, t: 0, n: 0, marks: [] });
    else s.ults.push({ id: s.nextId++, k: 'pierce', owner: p.id, t: 0, x: p.x, y: p.y - 9, dir: p.face, fired: false });
  }
}

function stepUlts(s, dt) {
  for (const u of s.ults) {
    const owner = s.players.find((p) => p.id === u.owner);
    u.t += dt;
    if (!owner) {
      u.dead = true;
      continue;
    }
    if (u.k === 'storm') {
      // Two waves: a mark over every opponent, lightning a moment later.
      while (u.n < 2 && u.t >= 0.1 + u.n * 0.85) {
        u.n += 1;
        for (const f of foesOf(s, owner)) {
          const x = clamp(f.x + f.vx * 0.2, ARENA_L + 8, ARENA_R - 8);
          u.marks.push({ x, y: f.onGround ? f.y : surfaceBelow(x, f.y), t: 0, done: false });
        }
      }
      for (const m of u.marks) {
        m.t += dt;
        if (!m.done && m.t >= STORM_DELAY) {
          m.done = true;
          addEvent(s, 'bolt', m.x, m.y, 1);
          for (const f of foesOf(s, owner)) {
            if (Math.abs(f.x - m.x) < 12 && f.y <= m.y + 1) hitPlayer(s, f, 12, (f.x >= m.x ? 1 : -1) * 60, 120, { by: owner, ult: true, stun: 0.5 });
          }
        }
      }
      u.marks = u.marks.filter((m) => m.t < STORM_DELAY + 0.3);
      if (u.n >= 2 && !u.marks.length) u.dead = true;
    } else if (u.k === 'pierce') {
      if (!u.fired) {
        // Aiming: the line follows the archer, who can't attack meanwhile.
        u.x = owner.x;
        u.y = owner.y - 9;
        u.dir = owner.face;
        owner.cast = Math.max(owner.cast, 0.1);
        if (u.t >= PIERCE_AIM) {
          u.fired = true;
          addEvent(s, 'pierce', u.x, u.y, 2, u.dir);
          for (const f of foesOf(s, owner)) {
            if (Math.abs(f.y - 8 - u.y) < 11 && (f.x - u.x) * u.dir > 0) hitPlayer(s, f, 20, u.dir * 320, 150, { by: owner, ult: true });
          }
        }
      } else if (u.t >= PIERCE_AIM + 0.3) u.dead = true;
    }
  }
  s.ults = s.ults.filter((u) => !u.dead);
}

function stepCombat(s, p, held, pressed, dt) {
  const M = HERO_MOVES[p.el];
  const C = CLASSES[p.el];
  p.cdA1 -= dt;
  p.cdA2 -= dt;
  p.inv = Math.max(0, p.inv - dt);
  p.cast = Math.max(0, p.cast - dt);
  p.hurt = Math.max(0, p.hurt - dt);
  p.rage = Math.max(0, p.rage - dt);
  p.shadow = Math.max(0, p.shadow - dt);
  if (p.shadow <= 0) p.crits = 0;
  p.speedMul = p.shadow > 0 ? 1.3 : p.rage > 0 ? 1.1 : 1;
  if (p.shield) p.chi = Math.max(0, p.chi - 26 * dt);
  else p.chi = Math.min(100, p.chi + C.regen * dt);
  if (p.ko || p.stun > 0 || p.dash > 0 || p.shield) return;
  const aiming = s.ults.some((u) => u.k === 'pierce' && u.owner === p.id && !u.fired);
  if (aiming) return;
  const want = held | pressed;
  const fast = p.rage > 0 ? 0.7 : 1; // berserk swings faster
  if (want & BTN.A4 && p.ult >= ULT_MAX) {
    doUlt(s, p);
    p.ult = 0;
    p.cast = 0.4;
    p.cdA1 = Math.max(p.cdA1, 0.25);
    p.cdA2 = Math.max(p.cdA2, 0.25);
  } else if (want & BTN.A2 && p.cdA2 <= 0 && p.chi >= M.a2.chi) {
    p.cdA2 = M.a2.cd;
    p.chi -= M.a2.chi;
    p.cast = 0.25;
    p.cdA1 = Math.max(p.cdA1, 0.15);
    doSpecial(s, p);
  } else if (want & BTN.A1 && p.cdA1 <= 0 && p.chi >= M.a1.chi) {
    p.cdA1 = M.a1.cd * fast;
    p.chi -= M.a1.chi;
    p.cast = 0.2;
    doAttack(s, p);
  }
}

function stepProjectiles(s, dt) {
  for (const pr of s.projs) {
    const d = HPROJ[pr.k];
    pr.life -= dt;
    if (d.grav) pr.vy += d.grav * dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    if (pr.x < ARENA_L - 4 || pr.x > ARENA_R + 4 || pr.y < -20 || pr.y > FLOOR_Y + 2) pr.life = 0;
    if (pr.life <= 0) continue;
    for (const t of s.players) {
      if (t.id === pr.owner || t.ko) continue;
      if (!overlap(pr.x, pr.y, d.w, d.h, t.x, t.y - PH / 2, PW, PH)) continue;
      const by = s.players.find((q) => q.id === pr.owner);
      let dmg = pr.multi ? d.dmg * 0.65 : d.dmg; // volley arrows are lighter
      let crit = false;
      if (pr.k === 'arrow' && Math.abs(t.x - pr.ox) > ARROW_FAR) {
        dmg *= FAR_BONUS;
        crit = true;
      }
      const dir = Math.sign(pr.vx) || (t.x > pr.x ? 1 : -1);
      if (hitPlayer(s, t, dmg, dir * d.kb, d.lift, { by, crit, multi: pr.multi })) {
        pr.life = 0;
        if (d.blast) {
          addEvent(s, 'boom', pr.x, pr.y, 1);
          for (const o of s.players) {
            if (o === t || o.id === pr.owner || !alive(o)) continue;
            if (Math.hypot(o.x - pr.x, o.y - 8 - pr.y) < d.blast) hitPlayer(s, o, 6, (o.x >= pr.x ? 1 : -1) * 160, 120, { by });
          }
        }
      }
      break;
    }
  }
  // Projectile vs projectile: the big fireball eats a small one, the rest cancel out.
  const ps = s.projs;
  const eats = (x, y) => x.k === 'bigbolt' && y.k === 'bolt';
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    if (a.life <= 0) continue;
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j];
      if (b.life <= 0 || b.owner === a.owner) continue;
      if (!overlap(a.x, a.y, HPROJ[a.k].w, HPROJ[a.k].h, b.x, b.y, HPROJ[b.k].w, HPROJ[b.k].h)) continue;
      if (eats(a, b)) b.life = 0;
      else if (eats(b, a)) a.life = 0;
      else {
        a.life = 0;
        b.life = 0;
      }
      addEvent(s, 'clash', (a.x + b.x) / 2, (a.y + b.y) / 2, a.k === 'arrow' ? 2 : 1);
      if (a.life <= 0) break;
    }
  }
  s.projs = s.projs.filter((p) => p.life > 0);
  if (s.projs.length > 40) s.projs.splice(0, s.projs.length - 40);
}

// inputs: { [playerId]: { held, pressed } }
export function stepHeroes(s, inputs, dt) {
  s.t += dt;
  s.events = s.events.filter((e) => s.t - e.t < 0.7);
  const fighting = s.phase === 'fight';
  for (const p of s.players) {
    const foe = nearestFoe(s.players, p);
    const inp = (fighting && inputs[p.id]) || { held: 0, pressed: 0 };
    const aiming = s.ults.some((u) => u.k === 'pierce' && u.owner === p.id && !u.fired);
    stepMovement(p, aiming ? inp.held & ~(BTN.LEFT | BTN.RIGHT) : inp.held, aiming ? 0 : inp.pressed, dt, null, foe ? foe.x : null);
    stepCombat(s, p, inp.held, inp.pressed, dt);
  }
  // Shield charge: the first opponent it runs into is stunned.
  for (const p of s.players) {
    if (p.el !== 'warrior' || p.dash <= 0 || p.dashHit) continue;
    const t = s.players.find((q) => q !== p && alive(q) && overlap(p.x, p.y - PH / 2, PW + 6, PH, q.x, q.y - PH / 2, PW, PH));
    if (t) {
      p.dashHit = true;
      p.dash = 0;
      p.vx *= 0.2;
      hitPlayer(s, t, 9, p.face * 240, 130, { by: p, stun: 0.75 });
      addEvent(s, 'bash', t.x, t.y - 8, 0);
    }
  }
  stepUlts(s, dt);
  stepProjectiles(s, dt);
  stepRoundFlow(s, dt, resetRound);
}

export function heroesResults(s) {
  const w = s.players.find((p) => p.id === s.winner);
  return {
    game: 'heroes',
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

export function heroesSnapshot(s, acks) {
  return {
    g: 'heroes',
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
      sw: 0,
      c1: r2(Math.max(0, p.cdA1)),
      c2: r2(Math.max(0, p.cdA2)),
      u: Math.floor(p.ult),
      rg: p.rage > 0 ? 1 : 0,
      iv: p.shadow > 0 ? 1 : 0,
      cr: p.crits,
      nx: p.casts % 3 === 2 ? 1 : 0, // mage: the next fireball is the big one
      q: (acks && acks[p.id]) || 0,
    })),
    pr: s.projs.map((p) => [p.id, HERO_PROJ_KINDS.indexOf(p.k), r1(p.x), r1(p.y), r1(p.vx), r1(p.vy)]),
    wl: [],
    // Storm [id,'s',[[x,y,age],...]], aimed / fired arrow [id,'p',x,y,dir,age,fired].
    ul: s.ults.map((u) => (u.k === 'storm' ? [u.id, 's', u.marks.map((m) => [r1(m.x), r1(m.y), r2(m.t)])] : [u.id, 'p', r1(u.x), r1(u.y), u.dir, r2(u.t), u.fired ? 1 : 0])),
    ev: s.events.map((e) => (e.x2 != null ? [e.id, e.k, r1(e.x), r1(e.y), e.e, r1(e.d || 0), r1(e.x2), r1(e.y2)] : [e.id, e.k, r1(e.x), r1(e.y), e.e, r1(e.d || 0)])),
  };
}

// Client prediction: the duel's snapshot reader plus this class's stats.
export function heroFromSnap(sp) {
  const p = playerFromSnap(sp);
  p.stats = CLASSES[sp.el] || CLASSES.warrior;
  p.speedMul = sp.iv ? 1.3 : sp.rg ? 1.1 : 1;
  return p;
}

