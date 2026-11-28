// Headless smoke test of both games: bots play full matches on the shared engine.
// Run: npm test
import assert from 'node:assert/strict';
import { RoomCore } from '../shared/room.js';
import { RaceBot } from '../shared/raceBot.js';
import { DuelBot } from '../shared/duelBot.js';
import { BTN } from '../shared/input.js';
import { ELEMENT_IDS } from '../shared/duel.js';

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
  assert.ok(finished >= 6, `only ${finished} cars finished on ${track}`);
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
}
void DuelBot;
console.log('all checks passed');
