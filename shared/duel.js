// "Повелители стихий" — 1v1 elemental duel. Pure simulation, no DOM.
import { BTN } from './input.js';
import { approach, clamp, r1, r2 } from './util.js';

export const DUEL_W = 320;
export const DUEL_H = 180;
export const FLOOR_Y = 160;
export const ARENA_L = 8;
export const ARENA_R = DUEL_W - 8;
export const PLATFORMS = [
  { x1: 36, x2: 112, y: 116 },
  { x1: 208, x2: 284, y: 116 },
  { x1: 122, x2: 198, y: 78 },
];
export const PW = 10; // player hitbox width
export const PH = 16; // player hitbox height
const GRAV = 820;
const MAX_FALL = 420;
export const ROUND_TIME = 75;
export const WINS_NEEDED = 2;

export const ELEMENT_IDS = ['fire', 'water', 'earth', 'air'];
export const ELEMENTS = {
  fire: { name: 'Огонь', speed: 104, jump: 300, airJumps: 0, armor: 1, regen: 19 },
  water: { name: 'Вода', speed: 98, jump: 296, airJumps: 0, armor: 1, regen: 25 },
  earth: { name: 'Земля', speed: 88, jump: 288, airJumps: 0, armor: 0.8, regen: 18 },
  air: { name: 'Воздух', speed: 114, jump: 304, airJumps: 1, armor: 1.08, regen: 20 },
};

// Projectile kinds. Index order matters: snapshots send the index.
export const PROJ_KINDS = ['fire', 'flame', 'water', 'ice', 'rock', 'gust'];
export const PROJ = {
  fire: { el: 'fire', w: 7, h: 7, speed: 240, life: 1.4, dmg: 8, kb: 150, lift: 60 },
  flame: { el: 'fire', w: 6, h: 6, speed: 170, life: 0.34, dmg: 4, kb: 100, lift: 40 },
  water: { el: 'water', w: 8, h: 7, speed: 195, life: 1.5, dmg: 7, kb: 120, lift: 50, slow: 1.3 },
  ice: { el: 'water', w: 12, h: 10, speed: 150, life: 1.25, dmg: 13, kb: 110, lift: 270, ground: true },
  rock: { el: 'earth', w: 9, h: 9, speed: 175, life: 2.0, dmg: 12, kb: 220, lift: 90, grav: 520, vy0: -150 },
  gust: { el: 'air', w: 9, h: 12, speed: 280, life: 0.8, dmg: 5, kb: 340, lift: 110 },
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

// Who wins when two projectiles collide.
const BEATS = { water: 'fire', fire: 'air', air: 'earth', earth: 'water' };

// Animation/state codes sent in snapshots.
export const ST = { IDLE: 0, RUN: 1, AIR: 2, CAST: 3, HURT: 4, SHIELD: 5, DASH: 6, KO: 7 };

const WALL_W = 8;
const WALL_H = 26;

function spawnState(slot) {
  return {
    x: slot === 0 ? 64 : DUEL_W - 64,
    y: FLOOR_Y,
    vx: 0,
    vy: 0,
    face: slot === 0 ? 1 : -1,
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
    players: participants.slice(0, 2).map((p, i) => ({
      id: p.id,
      name: p.name,
      el: ELEMENTS[p.choice] ? p.choice : ELEMENT_IDS[i],
      slot: i,
      wins: 0,
      ...spawnState(i),
    })),
    projs: [],
    walls: [],
    events: [],
    nextId: 1,
    roundWinner: null,
    winner: null,
    done: false,
  };
  return s;
}

function surfaceBelow(x, y) {
  let best = FLOOR_Y;
  for (const pl of PLATFORMS) {
    if (x > pl.x1 && x < pl.x2 && pl.y >= y - 0.5 && pl.y < best) best = pl.y;
  }
  return best;
}

function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
  // (x,y) = center
  return Math.abs(ax - bx) * 2 < aw + bw && Math.abs(ay - by) * 2 < ah + bh;
}

// Movement only. Shared with client-side prediction, so it must not touch
// anything other than the player object itself.
export function stepMovement(p, held, pressed, dt, walls, faceX) {
  const E = ELEMENTS[p.el];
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
  const speed = E.speed * (p.slow > 0 ? 0.6 : 1) * (p.shield ? 0.4 : 1);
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

  const gliding = p.el === 'air' && ctl && held & BTN.UP && p.vy > 0;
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

function addEvent(s, k, x, y, e = 0) {
  s.events.push({ id: s.nextId++, k, x, y, e, t: s.t });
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

function hitPlayer(s, t, dmg, kbx, lift, element, extra = {}) {
  if (t.inv > 0 || t.ko) return false;
  const E = ELEMENTS[t.el];
  let d = dmg * E.armor;
  let kx = kbx;
  let ky = lift;
  if (t.shield) {
    d *= 0.25;
    kx *= 0.2;
    ky = 0;
    t.chi = Math.max(0, t.chi - dmg * 1.4);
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
  addEvent(s, t.shield ? 'block' : 'hit', t.x, t.y - 8, ELEMENT_IDS.indexOf(element));
  return true;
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
  if (p.ko || p.stun > 0 || p.dash > 0 || p.shield) return;
  const want = held | pressed;
  if (want & BTN.A2 && p.cdA2 <= 0 && p.chi >= M.a2.chi) {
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
    } else {
      if (d.grav) pr.vy += d.grav * dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.k === 'rock' && pr.y + d.h / 2 >= FLOOR_Y) {
        pr.life = 0;
        addEvent(s, 'shatter', pr.x, FLOOR_Y - 3, 2);
      }
    }
    if (pr.x < ARENA_L - 4 || pr.x > ARENA_R + 4 || pr.y < -20) pr.life = 0;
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
        const dir = Math.sign(pr.vx) || (t.x > pr.x ? 1 : -1);
        if (hitPlayer(s, t, d.dmg, dir * d.kb, d.lift, d.el, { slow: d.slow })) pr.life = 0;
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
            hitPlayer(s, t, 7, (t.x >= w.x ? 1 : -1) * 160, 280, 'earth');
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
  s.players.forEach((p, i) => Object.assign(p, spawnState(i)));
  s.projs = [];
  s.walls = [];
  s.roundTime = ROUND_TIME;
  s.roundWinner = null;
}

// inputs: { [playerId]: { held, pressed } }
export function stepDuel(s, inputs, dt) {
  s.t += dt;
  s.events = s.events.filter((e) => s.t - e.t < 0.7);
  const fighting = s.phase === 'fight';
  const [a, b] = s.players;

  for (const p of s.players) {
    const other = p === a ? b : a;
    const inp = (fighting && inputs[p.id]) || { held: 0, pressed: 0 };
    stepMovement(p, inp.held, inp.pressed, dt, s.walls, other ? other.x : null);
    stepCombat(s, p, inp.held, inp.pressed, dt);
  }

  // Air dash contact damage.
  for (const p of s.players) {
    if (p.dash > 0 && !p.dashHit) {
      const t = p === a ? b : a;
      if (t && overlap(p.x, p.y - PH / 2, PW + 4, PH, t.x, t.y - PH / 2, PW, PH)) {
        p.dashHit = true;
        hitPlayer(s, t, 7, p.face * 260, 160, 'air');
      }
    }
  }

  stepProjectiles(s, dt);
  stepWalls(s, dt);

  if (s.phase === 'intro') {
    s.timer -= dt;
    if (s.timer <= 0) {
      s.phase = 'fight';
      addEvent(s, 'go', DUEL_W / 2, 60);
    }
  } else if (s.phase === 'fight') {
    s.roundTime -= dt;
    const dead = s.players.filter((p) => p.hp <= 0);
    if (dead.length || s.roundTime <= 0 || s.players.length < 2) {
      let winner = null;
      if (s.players.length < 2) winner = s.players[0] || null;
      else if (dead.length === 1) winner = s.players.find((p) => p.hp > 0);
      else if (dead.length === 0) {
        if (a.hp !== b.hp) winner = a.hp > b.hp ? a : b;
      }
      for (const p of dead) {
        p.ko = true;
        addEvent(s, 'ko', p.x, p.y - 8);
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
      if (champ) {
        s.winner = champ.id;
        s.phase = 'matchEnd';
        s.timer = 3.5;
      } else {
        s.round += 1;
        resetRound(s);
        s.phase = 'intro';
        s.timer = 2.0;
      }
    }
  } else if (s.phase === 'matchEnd') {
    s.timer -= dt;
    if (s.timer <= 0) s.done = true;
  }
}

export function duelForfeit(s, id) {
  const leaving = s.players.find((p) => p.id === id);
  if (!leaving || s.winner) return;
  const other = s.players.find((p) => p.id !== id);
  s.players = s.players.filter((p) => p.id !== id);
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
    rows: s.players.map((p) => ({ id: p.id, name: p.name, el: p.el, wins: p.wins })),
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
      q: (acks && acks[p.id]) || 0,
    })),
    pr: s.projs.map((p) => [p.id, PROJ_KINDS.indexOf(p.k), r1(p.x), r1(p.y), r1(p.vx), r1(p.vy)]),
    wl: s.walls.map((w) => [w.id, r1(w.x), r1(w.y), r1(w.h), Math.ceil(w.hp)]),
    ev: s.events.map((e) => [e.id, e.k, r1(e.x), r1(e.y), e.e]),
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
