// RoomCore: lobby + match lifecycle for one room. Runs on the Node server,
// or inside the host's browser for offline / claude.ai room play.
import { edgesToPressed } from './input.js';
import { FIXED_DT } from './util.js';
import { createDuel, stepDuel, duelSnapshot, duelResults, duelForfeit, ELEMENT_IDS, MAX_DUEL } from './duel.js';
import { createRace, stepRace, raceSnapshot, raceResults, raceRemoveCar, MAX_RACERS, CAR_COLORS } from './race.js';
import { createHeroes, stepHeroes, heroesSnapshot, heroesResults, CLASS_IDS } from './heroes.js';
import { DuelBot } from './duelBot.js';
import { HeroBot } from './heroesBot.js';
import { RaceBot } from './raceBot.js';
import { TRACK_IDS } from './tracks.js';

export const GAMES = ['duel', 'race', 'heroes'];

// Fighting games share the room rules (2–4 fighters, everyone else watches).
const FIGHT = {
  duel: { ids: ELEMENT_IDS, create: createDuel, step: stepDuel, snap: duelSnapshot, results: duelResults, Bot: DuelBot },
  heroes: { ids: CLASS_IDS, create: createHeroes, step: stepHeroes, snap: heroesSnapshot, results: heroesResults, Bot: HeroBot },
};
export const isFightGame = (game) => !!FIGHT[game];
export const MAX_ROOM = 8;
const BOT_NAMES = ['Бот Искра', 'Бот Буря', 'Бот Гранит', 'Бот Волна', 'Бот Комета', 'Бот Шторм', 'Бот Пиксель', 'Бот Турбо'];

export function cleanName(name, fallback = 'Игрок') {
  let s = '';
  for (const ch of String(name ?? '')) {
    const c = ch.codePointAt(0);
    const invisible = c < 32 || (c >= 0x7f && c <= 0x9f) || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e) || (c >= 0x2060 && c <= 0x206f) || c === 0xfeff;
    if (!invisible) s += ch;
  }
  s = s.trim().slice(0, 16);
  return s || fallback;
}

export class RoomCore {
  constructor({ code, game, hostId }) {
    this.code = code;
    this.game = GAMES.includes(game) ? game : 'duel';
    this.hostId = hostId || null;
    this.players = [];
    this.phase = 'lobby'; // lobby | playing | results
    this.sim = null;
    this.bots = new Map();
    this.results = null;
    this.settings = this.game === 'race' ? { track: TRACK_IDS[0], laps: 3 } : {};
    this.acc = 0;
    this.botSeq = 0;
    this.version = 0; // bumps whenever lobby state changes
  }

  touch() {
    this.version += 1;
  }

  get fight() {
    return FIGHT[this.game] || null;
  }

  defaultChoice() {
    const F = this.fight;
    if (F) {
      const used = new Set(this.players.map((p) => p.choice));
      return F.ids.find((e) => !used.has(e)) || F.ids[this.players.length % F.ids.length];
    }
    const used = new Set(this.players.map((p) => p.choice));
    for (let i = 0; i < CAR_COLORS.length; i++) if (!used.has(i)) return i;
    return 0;
  }

  addPlayer(id, name, opts = {}) {
    let p = this.players.find((x) => x.id === id);
    if (p) {
      p.name = cleanName(name, p.name);
      this.touch();
      return p;
    }
    if (this.players.length >= MAX_ROOM) return null;
    p = {
      id,
      name: cleanName(name),
      choice: opts.choice ?? this.defaultChoice(),
      ready: !!opts.isBot,
      isBot: !!opts.isBot,
      held: 0,
      pressed: 0,
      edges: null,
      seq: 0,
    };
    if (this.fight && !this.fight.ids.includes(p.choice)) p.choice = this.defaultChoice();
    if (this.game === 'race' && typeof p.choice !== 'number') p.choice = this.defaultChoice();
    this.players.push(p);
    if (!this.hostId && !p.isBot) this.hostId = id;
    this.touch();
    return p;
  }

  removePlayer(id) {
    const p = this.players.find((x) => x.id === id);
    if (!p) return;
    this.players = this.players.filter((x) => x.id !== id);
    this.bots.delete(id);
    if (this.sim) {
      if (this.fight) duelForfeit(this.sim, id);
      else raceRemoveCar(this.sim, id);
    }
    if (this.hostId === id) {
      const next = this.players.find((x) => !x.isBot);
      this.hostId = next ? next.id : null;
    }
    this.touch();
  }

  humans() {
    return this.players.filter((p) => !p.isBot);
  }

  setProfile(id, patch = {}) {
    const p = this.players.find((x) => x.id === id);
    if (!p) return;
    let changed = false;
    if (patch.name != null) {
      const n = cleanName(patch.name, p.name);
      if (n !== p.name) {
        p.name = n;
        changed = true;
      }
    }
    if (patch.choice != null && this.phase !== 'playing') {
      const ok = this.fight ? this.fight.ids.includes(patch.choice) : Number.isInteger(patch.choice) && patch.choice >= 0 && patch.choice < CAR_COLORS.length;
      if (ok && patch.choice !== p.choice) {
        p.choice = patch.choice;
        changed = true;
      }
    }
    if (patch.ready != null && !!patch.ready !== p.ready) {
      p.ready = !!patch.ready;
      changed = true;
    }
    if (changed) this.touch();
  }

  setInput(id, held, edges, seq) {
    const p = this.players.find((x) => x.id === id);
    if (!p || p.isBot) return;
    p.held = held | 0;
    if (edges != null) {
      if (p.edges != null) p.pressed |= edgesToPressed(p.edges, edges | 0);
      p.edges = edges | 0;
    }
    if (seq != null) p.seq = seq | 0;
  }

  // For players driven inside this process (local keyboard).
  setLocalInput(id, held, pressed) {
    const p = this.players.find((x) => x.id === id);
    if (!p) return;
    p.held = held | 0;
    p.pressed |= pressed | 0;
  }

  addBot() {
    const F = this.fight;
    const limit = F ? MAX_DUEL : MAX_RACERS;
    if (this.players.length >= limit || this.players.length >= MAX_ROOM) return null;
    const id = `bot-${++this.botSeq}-${Math.floor(Math.random() * 1e6).toString(36)}`;
    const name = BOT_NAMES[(this.botSeq - 1) % BOT_NAMES.length];
    let choice;
    if (F) {
      const used = new Set(this.players.map((p) => p.choice));
      const free = F.ids.filter((e) => !used.has(e));
      choice = free[Math.floor(Math.random() * free.length)] || F.ids[Math.floor(Math.random() * F.ids.length)];
    }
    return this.addPlayer(id, name, { isBot: true, choice });
  }

  removeBot(id) {
    const p = this.players.find((x) => x.id === id);
    if (p && p.isBot) this.removePlayer(id);
  }

  setSettings(patch = {}) {
    if (this.phase === 'playing') return;
    if (this.game === 'race') {
      if (TRACK_IDS.includes(patch.track)) this.settings.track = patch.track;
      if (patch.laps != null) this.settings.laps = Math.max(1, Math.min(9, patch.laps | 0));
    }
    this.touch();
  }

  participants() {
    if (this.fight) return this.players.slice(0, MAX_DUEL);
    return this.players.slice(0, MAX_RACERS);
  }

  canStart() {
    if (this.phase === 'playing') return { ok: false, reason: 'Матч уже идёт' };
    if (this.fight && this.players.length < 2) return { ok: false, reason: 'Нужен второй игрок или бот' };
    if (this.players.length < 1) return { ok: false, reason: 'Нет игроков' };
    return { ok: true };
  }

  start() {
    const chk = this.canStart();
    if (!chk.ok) return chk;
    const parts = this.participants();
    this.bots.clear();
    for (const p of parts) {
      if (p.isBot) this.bots.set(p.id, this.fight ? new this.fight.Bot(p.id) : new RaceBot(p.id));
      p.pressed = 0;
    }
    this.sim = this.fight ? this.fight.create(parts) : createRace(parts, this.settings);
    this.phase = 'playing';
    this.results = null;
    this.acc = 0;
    this.touch();
    return { ok: true };
  }

  toLobby() {
    this.sim = null;
    this.phase = 'lobby';
    for (const p of this.players) if (!p.isBot) p.ready = false;
    this.touch();
  }

  // Advance by real elapsed seconds; runs the sim at a fixed 60 Hz.
  tick(elapsed) {
    if (this.phase !== 'playing' || !this.sim) return false;
    this.acc = Math.min(this.acc + elapsed, 0.25);
    let stepped = false;
    while (this.acc >= FIXED_DT) {
      this.acc -= FIXED_DT;
      this.step();
      stepped = true;
      if (this.phase !== 'playing') break;
    }
    return stepped;
  }

  step() {
    const inputs = {};
    for (const p of this.players) {
      if (p.isBot) {
        const bot = this.bots.get(p.id);
        inputs[p.id] = bot ? bot.decide(this.sim, FIXED_DT) : { held: 0, pressed: 0 };
      } else {
        inputs[p.id] = { held: p.held, pressed: p.pressed };
        p.pressed = 0;
      }
    }
    if (this.fight) this.fight.step(this.sim, inputs, FIXED_DT);
    else stepRace(this.sim, inputs, FIXED_DT);
    if (this.sim.done) {
      this.results = this.fight ? this.fight.results(this.sim) : raceResults(this.sim);
      this.phase = 'results';
      this.touch();
    }
  }

  acks() {
    const a = {};
    for (const p of this.players) a[p.id] = p.seq;
    return a;
  }

  snapshot() {
    if (!this.sim) return null;
    return this.fight ? this.fight.snap(this.sim, this.acks()) : raceSnapshot(this.sim, this.acks());
  }

  lobbyState() {
    return {
      code: this.code,
      game: this.game,
      host: this.hostId,
      phase: this.phase,
      settings: this.settings,
      players: this.players.map((p) => ({ id: p.id, n: p.name, c: p.choice, r: p.ready ? 1 : 0, b: p.isBot ? 1 : 0 })),
      results: this.results,
      v: this.version,
    };
  }
}

export function makeRoomCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}
