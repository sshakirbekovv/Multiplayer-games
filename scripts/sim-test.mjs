// Headless smoke test of all three games: bots play full matches on the shared engine.
// Run: npm test
import assert from 'node:assert/strict';
import { RoomCore } from '../shared/room.js';
import { RaceBot } from '../shared/raceBot.js';
import { DuelBot } from '../shared/duelBot.js';
import { BTN } from '../shared/input.js';
import { ELEMENT_IDS, ULT_MAX, MAX_DUEL, PLATFORMS, createDuel, stepDuel, stepMovement, duelSnapshot } from '../shared/duel.js';
import { CLASS_IDS, createHeroes, stepHeroes } from '../shared/heroes.js';
import { createRace, stepRace } from '../shared/race.js';
import { getTrack, pointAtDistance, nearestIndex } from '../shared/tracks.js';
import { wrapAngle } from '../shared/util.js';

const DT = 1 / 60;
const maxBytes = (o) => Buffer.byteLength(JSON.stringify(o));

// 1. Every element pairing finishes a duel and produces a winner.
let duelWins = { spam: 0, bot: 0 };
for (const a of ELEMENT_IDS) {
  for (const b of ELEMENT_IDS) {
    const r = new RoomCore({ code: 'T', game: 'duel' });
    r.addPlayer('h', 'Human', { choice: a });
    r.addBot();
    r.players[1].choice = b;
    assert.equal(r.start().ok, true);
    let t = 0;
    let big = 0;
    // "Human" just holds attack and walks toward the bot: the bot should usually win.
    while (r.phase === 'playing' && t < 400) {
      const me = r.sim.players.find((p) => p.id === 'h');
      const foe = r.sim.players.find((p) => p.id !== 'h');
      let held = BTN.A1;
      if (me && foe) held |= foe.x > me.x ? BTN.RIGHT : BTN.LEFT;
      r.setLocalInput('h', held, 0);
      r.tick(DT);
      t += DT;
      if (r.phase === 'playing') big = Math.max(big, maxBytes({ L: r.lobbyState(), S: r.snapshot() }));
    }
    assert.equal(r.phase, 'results', `duel ${a} vs ${b} did not finish`);
    assert.ok(r.results.winner, `duel ${a} vs ${b} has no winner`);
    assert.ok(big < 3900, `presence payload too big: ${big}`);
    if (r.results.winner.id === 'h') duelWins.spam++;
    else duelWins.bot++;
  }
}
console.log('duel: attack-spammer vs bot ->', duelWins);

// 2. Bot vs bot duels end.
{
  const r = new RoomCore({ code: 'T', game: 'duel' });
  r.addBot();
  r.addBot();
  r.start();
  let t = 0;
  while (r.phase === 'playing' && t < 400) {
    r.tick(DT);
    t += DT;
  }
  assert.equal(r.phase, 'results');
  console.log(`duel: bot vs bot finished in ${t.toFixed(1)}s`);
}

// 3. Races on every track complete with a bot-driven "human".
for (const track of ['sunset', 'serpent']) {
  const r = new RoomCore({ code: 'T', game: 'race' });
  r.addPlayer('h', 'Human');
  for (let i = 0; i < 7; i++) r.addBot();
  r.setSettings({ track, laps: 2 });
  r.start();
  const driver = new RaceBot('h');
  let t = 0;
  let big = 0;
  while (r.phase === 'playing' && t < 400) {
    r.setLocalInput('h', driver.decide(r.sim, DT).held, 0);
    r.tick(DT);
    t += DT;
    if (r.phase === 'playing') big = Math.max(big, maxBytes({ L: r.lobbyState(), S: r.snapshot() }));
  }
  assert.equal(r.phase, 'results', `race on ${track} did not finish`);
  const finished = r.results.rows.filter((x) => x.time != null).length;
  assert.ok(finished >= 1, `nobody finished on ${track}`);
  // The race ends 3 s after the (bot-driven) human finishes, so slower bots may
  // not cross the line; they must still be on their last lap, not stuck.
  const stuck = r.sim.cars.filter((c) => c.fin == null && c.lap < 2);
  assert.equal(stuck.length, 0, `${stuck.length} cars stuck on ${track}`);
  assert.ok(big < 3900, `presence payload too big: ${big}`);
  console.log(`race ${track}: ${finished}/8 finished, winner ${r.results.rows[0].name} ${r.results.rows[0].time}s, max payload ${big}B`);
}

// 4. Input edges survive packing.
{
  const r = new RoomCore({ code: 'T', game: 'duel' });
  r.addPlayer('x', 'X');
  r.setInput('x', 0, 0, 1);
  r.setInput('x', 0, 1, 2); // jump counter +1 while UP already released
  assert.ok(r.players[0].pressed & BTN.UP, 'tap lost');
  r.setInput('x', 0, 1 | (1 << 16), 3); // ultimate counter (5th edge) +1
  assert.ok(r.players[0].pressed & BTN.A4, 'ultimate tap lost');
}

// 5. Every ultimate lands on an opponent who stands still, and none of them
// recharges the caster's own meter.
const duelAt = (elA, elB, ax, bx) => {
  const s = createDuel([{ id: 'a', choice: elA }, { id: 'b', choice: elB }]);
  s.phase = 'fight';
  s.timer = 99;
  s.seed = 12345; // meteor jitter is random; keep the check reproducible
  Object.assign(s.players[0], { x: ax });
  Object.assign(s.players[1], { x: bx });
  return s;
};
for (const el of ELEMENT_IDS) {
  const s = duelAt(el, el === 'fire' ? 'water' : 'fire', 80, 180);
  const [a, b] = s.players;
  a.ult = ULT_MAX;
  let i = 0;
  for (; i < 400; i++) {
    stepDuel(s, { a: { held: 0, pressed: i === 0 ? BTN.A4 : 0 } }, DT);
    if (i > 5 && !s.ults.length && !s.projs.length) break;
  }
  assert.ok(i < 400, `${el} ultimate never ended`);
  assert.ok(b.hp <= 86, `${el} ultimate did too little: ${b.hp}`);
  assert.ok(a.ult < 10, `${el} ultimate recharged its own meter: ${a.ult}`);
  assert.ok(maxBytes(duelSnapshot(s)) < 3900);
}

// 6. Passives: burn, lifesteal, stone skin.
{
  const s = duelAt('fire', 'air', 140, 170);
  for (let i = 0; i < 20; i++) stepDuel(s, { a: { held: i < 2 ? BTN.A1 : 0, pressed: 0 } }, DT);
  const [, b] = s.players;
  assert.ok(b.burn > 0, 'fire did not set the target on fire');
  const hp = b.hp;
  for (let i = 0; i < 200; i++) stepDuel(s, {}, DT);
  assert.ok(hp - b.hp >= 5, 'burn did no damage');
}
{
  const s = duelAt('water', 'air', 140, 170);
  s.players[0].hp = 50;
  for (let i = 0; i < 20; i++) stepDuel(s, { a: { held: i < 2 ? BTN.A1 : 0, pressed: 0 } }, DT);
  assert.ok(s.players[0].hp > 50, 'water hit did not heal');
}
{
  const s = duelAt('fire', 'earth', 140, 170);
  for (let i = 0; i < 20; i++) stepDuel(s, { a: { held: i < 2 ? BTN.A1 : 0, pressed: 0 } }, DT);
  const [, b] = s.players;
  assert.ok(b.hp > 95 && b.stun === 0 && b.skinCd > 0, 'stone skin did not soak the first hit');
}
console.log('duel: ultimates and passives ok');

// 7. Free-for-all: four bots finish a match with one winner, and the
// presence payload (lobby + snapshot) stays small enough.
{
  const r = new RoomCore({ code: 'T', game: 'duel' });
  for (let i = 0; i < 6; i++) r.addBot();
  assert.equal(r.players.length, MAX_DUEL, 'room took more fighters than a match holds');
  r.start();
  assert.equal(r.sim.players.length, MAX_DUEL);
  assert.equal(new Set(r.sim.players.map((p) => p.x)).size, MAX_DUEL, 'fighters spawn on top of each other');
  let t = 0;
  let big = 0;
  while (r.phase === 'playing' && t < 600) {
    r.tick(DT);
    t += DT;
    if (r.phase === 'playing') big = Math.max(big, maxBytes({ L: r.lobbyState(), S: r.snapshot() }));
  }
  assert.equal(r.phase, 'results', '4-player duel did not finish');
  assert.ok(r.results.winner, '4-player duel has no winner');
  assert.equal(r.results.rows[0].id, r.results.winner.id, 'winner is not listed first');
  assert.ok(big < 3900, `4-player payload too big: ${big}`);
  console.log(`duel: 4 bots finished in ${t.toFixed(1)}s, winner ${r.results.winner.name}, max payload ${big}B`);
}

// 8. Ultimates hit every opponent they reach, and a leaver doesn't end a 3-way match.
{
  const s = createDuel([{ id: 'a', choice: 'water' }, { id: 'b', choice: 'fire' }, { id: 'c', choice: 'earth' }]);
  s.phase = 'fight';
  Object.assign(s.players[0], { x: 60, face: 1, ult: ULT_MAX });
  Object.assign(s.players[1], { x: 150 });
  Object.assign(s.players[2], { x: 230 });
  s.players[2].skinCd = 99; // no stone skin, so the hit shows up as damage
  for (let i = 0; i < 200; i++) stepDuel(s, { a: { held: 0, pressed: i === 0 ? BTN.A4 : 0 } }, DT);
  assert.ok(s.players[1].hp < 100 && s.players[2].hp < 100, 'tsunami did not sweep both opponents');
}
{
  const r = new RoomCore({ code: 'T', game: 'duel' });
  r.addPlayer('h', 'Human');
  r.addBot();
  r.addBot();
  r.start();
  for (let i = 0; i < 200; i++) r.tick(DT);
  r.removePlayer('h');
  assert.equal(r.sim.players.length, 2);
  assert.ok(!r.sim.winner, 'a leaver ended a match that still has two fighters');
  let t = 0;
  while (r.phase === 'playing' && t < 400) {
    r.tick(DT);
    t += DT;
  }
  assert.equal(r.phase, 'results', 'match did not finish after a player left');
}

// 9. Every element can climb all three levels: floor -> level 1 -> 2 -> 3.
for (const el of ELEMENT_IDS) {
  const [p] = createDuel([{ id: 'a', choice: el }, { id: 'b', choice: 'fire' }]).players;
  const climb = (x, hold, want) => {
    Object.assign(p, { x, vx: 0, vy: 0 });
    stepMovement(p, hold, BTN.UP, DT, []);
    for (let i = 0; i < 120 && !p.onGround; i++) stepMovement(p, hold, 0, DT, []);
    assert.equal(p.groundPlat, want, `${el} did not reach platform ${want} (landed at y=${p.y.toFixed(0)})`);
  };
  climb(60, 0, 0); // floor -> level 1 (left)
  climb(98, BTN.RIGHT, 2); // level 1 -> level 2 (middle)
  climb(122, BTN.LEFT, 3); // level 2 -> level 3 (left)
  assert.deepEqual(
    [...new Set(PLATFORMS.map((pl) => pl.y))].length,
    3,
    'arena should have three platform levels',
  );
}
console.log('duel: free-for-all and three levels ok');

// 10. Hero arena: every class pairing finishes with a winner; four heroes fit the payload.
for (const a of CLASS_IDS) {
  for (const b of CLASS_IDS) {
    const r = new RoomCore({ code: 'T', game: 'heroes' });
    r.addBot();
    r.addBot();
    r.players[0].choice = a;
    r.players[1].choice = b;
    r.start();
    let t = 0;
    while (r.phase === 'playing' && t < 600) {
      r.tick(DT);
      t += DT;
    }
    assert.equal(r.phase, 'results', `heroes ${a} vs ${b} did not finish`);
    assert.ok(r.results.winner, `heroes ${a} vs ${b} has no winner`);
  }
}
{
  const r = new RoomCore({ code: 'T', game: 'heroes' });
  for (let i = 0; i < 4; i++) r.addBot();
  assert.deepEqual(new Set(r.players.map((p) => p.choice)).size, 4, 'bots should take different classes');
  r.start();
  let t = 0;
  let big = 0;
  while (r.phase === 'playing' && t < 600) {
    r.tick(DT);
    t += DT;
    if (r.phase === 'playing') big = Math.max(big, maxBytes({ L: r.lobbyState(), S: r.snapshot() }));
  }
  assert.equal(r.phase, 'results');
  assert.ok(big < 3900, `heroes payload too big: ${big}`);
  console.log(`heroes: 4 bots finished in ${t.toFixed(1)}s, winner ${r.results.winner.el}, max payload ${big}B`);
}

// 11. Hero moves do what they say.
const heroesAt = (list) => {
  const s = createHeroes(list.map(([cls], i) => ({ id: 'abcd'[i], choice: cls })));
  s.phase = 'fight';
  s.seed = 777;
  list.forEach(([, x, face], i) => Object.assign(s.players[i], { x, face: face ?? (i ? -1 : 1) }));
  return s;
};
const run = (s, inputs, n) => {
  for (let i = 0; i < n; i++) stepHeroes(s, typeof inputs === 'function' ? inputs(i) : inputs, DT);
};
const press = (bit) => (i) => ({ a: { held: 0, pressed: i === 0 ? bit : 0 } });
{
  // Warrior's sword hits everyone in front of him.
  const s = heroesAt([['warrior', 100], ['mage', 116], ['archer', 120]]);
  run(s, press(BTN.A1), 3);
  assert.ok(s.players[1].hp < 100 && s.players[2].hp < 100, 'sword did not cleave');
}
{
  // Mage: chain lightning jumps to a second opponent; every third fireball is the big one.
  const s = heroesAt([['mage', 60], ['warrior', 150], ['archer', 190]]);
  run(s, press(BTN.A2), 3);
  assert.ok(s.players[1].hp < 100 && s.players[2].hp < 100, 'lightning did not chain');
  const m = heroesAt([['mage', 60], ['warrior', 300]]);
  const kinds = [];
  for (let k = 0; k < 3; k++) {
    m.players[0].cdA1 = 0;
    m.players[0].chi = 100;
    run(m, press(BTN.A1), 1);
    kinds.push(m.projs[m.projs.length - 1].k);
  }
  assert.deepEqual(kinds, ['bolt', 'bolt', 'bigbolt'], 'third fireball is not the big one');
}
{
  // Archer: a long shot hits harder than a close one.
  const far = heroesAt([['archer', 40], ['mage', 200]]);
  run(far, press(BTN.A1), 60);
  const near = heroesAt([['archer', 140], ['mage', 200]]);
  run(near, press(BTN.A1), 60);
  assert.ok(100 - far.players[1].hp > (100 - near.players[1].hp) * 1.3, 'long shot bonus missing');
}
{
  // Assassin: a stab in the back always crits.
  const s = heroesAt([['assassin', 100, 1], ['mage', 112, 1]]);
  run(s, press(BTN.A1), 2);
  const dealt = 100 - s.players[1].hp;
  assert.ok(dealt >= 12, `backstab did not crit: ${dealt}`);
}
{
  // Shadow step lands behind the target.
  const s = heroesAt([['assassin', 60], ['archer', 160, 1]]);
  run(s, press(BTN.A2), 2);
  assert.ok(s.players[0].x < s.players[1].x && s.players[1].hp < 100, 'shadow step did not hit from behind');
}
// Every ultimate lands on an opponent standing still.
for (const cls of CLASS_IDS) {
  const s = heroesAt([[cls, cls === 'warrior' ? 140 : 90], ['mage', 170]]);
  s.players[0].ult = ULT_MAX;
  let inputs = press(BTN.A4);
  if (cls === 'assassin') {
    // Vanish, then walk up and stab: the hit is a 2.5x crit.
    inputs = (i) => ({ a: { held: i > 2 && i < 30 ? BTN.RIGHT : 0, pressed: i === 0 ? BTN.A4 : i === 34 ? BTN.A1 : 0 } });
  }
  run(s, inputs, 120);
  const [a, b] = s.players;
  if (cls === 'warrior') {
    // Rage is a buff: the battle cry only knocks them back a little.
    assert.ok(b.hp < 95 && a.rage > 0, `rage did not go off: ${b.hp}`);
  } else if (cls === 'assassin') {
    // Invisible, then a normal stab that crits for 2.5x.
    assert.ok(b.hp <= 86, `shadow dance stab did not crit: ${b.hp}`);
    continue;
  } else assert.ok(b.hp <= 88, `${cls} ultimate did too little: ${b.hp}`);
  assert.ok(a.ult < 10, `${cls} ultimate recharged its own meter: ${a.ult}`);
}
console.log('heroes: classes, moves and ultimates ok');

// 12. Race items: boxes give items, rockets home in, shields block, oil spins.
{
  const raceAt = () => {
    const s = createRace([{ id: 'a', choice: 0 }, { id: 'b', choice: 1 }], { track: 'sunset', laps: 3 });
    s.phase = 'race';
    const tr = getTrack('sunset');
    const put = (c, d, lane = 0) => {
      const p = pointAtDistance(tr, d);
      Object.assign(c, { x: p.x + p.nx * lane, y: p.y + p.ny * lane, a: p.a, vx: Math.cos(p.a) * 120, vy: Math.sin(p.a) * 120, ti: p.i, s: d, lastS: d });
    };
    return { s, tr, put };
  };
  const drive = (s, n, inputs = {}) => {
    for (let i = 0; i < n; i++) stepRace(s, typeof inputs === 'function' ? inputs(i) : inputs, DT);
  };
  const gas = (i) => ({ a: { held: BTN.UP, pressed: i === 0 ? BTN.A2 : 0 }, b: { held: BTN.UP, pressed: 0 } });
  {
    // Driving through a box fills the empty item slot.
    const { s, tr, put } = raceAt();
    const box = tr.boxes[1];
    const i = nearestIndex(tr, box.x, box.y, -1);
    put(s.cars[0], tr.pts[i].d - 40);
    put(s.cars[1], tr.pts[i].d - 200, 20);
    drive(s, 40, { a: { held: BTN.UP, pressed: 0 } });
    assert.ok(s.cars[0].item, 'driving through a box gave no item');
  }
  {
    // A rocket catches the car ahead and spins it out; a shield blocks one.
    for (const shielded of [false, true]) {
      const { s, put } = raceAt();
      put(s.cars[0], 300);
      put(s.cars[1], 420);
      s.cars[0].item = 'rocket';
      if (shielded) s.cars[1].shield = 7;
      let spun = false;
      for (let i = 0; i < 150 && !spun; i++) {
        stepRace(s, gas(i), DT);
        spun = s.cars[1].spin > 0;
      }
      if (shielded) assert.ok(!spun && s.cars[1].shield === 0, 'shield did not stop the rocket');
      else assert.ok(spun, 'rocket did not hit the car ahead');
    }
  }
  {
    // Oil dropped in front of a following car spins it.
    const { s, put } = raceAt();
    put(s.cars[0], 400);
    put(s.cars[1], 340);
    s.cars[0].item = 'oil';
    let spun = false;
    for (let i = 0; i < 120 && !spun; i++) {
      stepRace(s, gas(i), DT);
      spun = s.cars[1].spin > 0;
    }
    assert.ok(spun, 'oil did not spin the car behind');
    assert.ok(s.cars[0].item === '', 'oil was not used up');
  }
  {
    // Steering assist: let go of the wheel at an angle and the nose comes back to the road.
    const { s, tr, put } = raceAt();
    put(s.cars[0], 300);
    put(s.cars[1], 900, 20);
    const c = s.cars[0];
    c.a += 0.5;
    const before = Math.abs(wrapAngle(tr.pts[c.ti].a - c.a));
    drive(s, 40, { a: { held: BTN.UP, pressed: 0 } });
    const after = Math.abs(wrapAngle(tr.pts[c.ti].a - c.a));
    assert.ok(after < before - 0.25, `steering assist did not straighten the car: ${before.toFixed(2)} -> ${after.toFixed(2)}`);
  }
  console.log('race: item boxes, rockets, shield, oil and steering assist ok');
}
void DuelBot;
console.log('all checks passed');
