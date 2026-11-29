// Online play inside a claude.ai artifact, using the `room` capability.
// There is no server: the player who creates a room hosts the simulation
// in their own tab. Everything travels through presence objects:
//   guest presence: { n: name, c: choice, r: ready, j: 1, i: [held, edges, seq] }
//   host presence:  { h: {code, g}, n: name, L: lobbyState, S: snapshot }
//   lobby-room presence of a host: { open: {code, g, h, c, ph} } (room list)
import { makeRoomCode, GAMES } from '@shared/room.js';
import { BaseConn, HostEngine, newCore } from './base.js';
import { RemoteView } from './remoteView.js';

const PRESENCE_LIMIT = 3900;
const enc = new TextEncoder();
const bytes = (o) => enc.encode(JSON.stringify(o)).length;

let roomPromise = null;
export function hasClaudeRuntime() {
  return typeof window !== 'undefined' && !!window.claude && typeof window.claude.use === 'function';
}
export function getClaudeRoom() {
  if (!roomPromise) {
    roomPromise = hasClaudeRuntime() ? window.claude.use('room').catch(() => null) : Promise.resolve(null);
  }
  return roomPromise;
}

function waitSelf(room, ms = 10000) {
  return new Promise((resolve) => {
    const find = () => {
      const me = room.peers().find((p) => p.sameTab);
      return me ? me.peer : null;
    };
    const now = find();
    if (now) return resolve(now);
    let unsub = () => {};
    const t = setTimeout(() => {
      unsub();
      resolve(null);
    }, ms);
    unsub = room.onPeers(() => {
      const id = find();
      if (id) {
        clearTimeout(t);
        unsub();
        resolve(id);
      }
    });
  });
}

export function watchClaudeRooms(cb) {
  let unsub = () => {};
  let stopped = false;
  getClaudeRoom().then((room) => {
    if (stopped) return;
    if (!room) return cb({ ok: false, rooms: [], error: 'Онлайн недоступен в этом окне' });
    const emit = () => {
      const rooms = [];
      for (const p of room.peers()) {
        const o = p.presence && p.presence.open;
        if (!o || typeof o.code !== 'string' || p.sameTab) continue;
        rooms.push({
          code: String(o.code).slice(0, 6),
          game: GAMES.includes(o.g) ? o.g : 'duel',
          host: String(o.h || '—').slice(0, 16),
          count: Number(o.c) || 1,
          phase: o.ph === 'lobby' ? 'lobby' : 'playing',
        });
      }
      cb({ ok: true, rooms });
    };
    emit();
    unsub = room.onPeers(emit, () => cb({ ok: false, rooms: [], error: 'Онлайн недоступен' }));
  });
  return () => {
    stopped = true;
    unsub();
  };
}

export class ClaudeConn extends BaseConn {
  constructor(opts) {
    super('claude');
    this.timers = [];
    this.unsubs = [];
    this.init(opts).catch(() => this.fail('Не удалось подключиться к комнате'));
  }

  async init({ create, game, code, name }) {
    const lobbyRoom = await getClaudeRoom();
    if (!lobbyRoom) return this.fail('Онлайн-комнаты недоступны: откройте игру на claude.ai, войдя в аккаунт');
    this.lobbyRoom = lobbyRoom;
    const me = await waitSelf(lobbyRoom);
    if (!me) return this.fail('Нет связи с комнатой claude.ai');
    if (this.status === 'closed') return;
    this.selfId = me;
    this.localIds = [me];
    this.name = name;
    this.code = create ? makeRoomCode() : String(code || '').toUpperCase().trim();
    if (!/^[A-Z0-9]{4,6}$/.test(this.code)) return this.fail('Неверный код комнаты');
    try {
      this.r = await lobbyRoom.join('pa-' + this.code.toLowerCase());
    } catch (e) {
      return this.fail(e && e.code === 'limit_reached' ? 'Слишком много комнат открыто' : 'Не удалось войти в комнату');
    }
    if (this.status === 'closed') {
      this.r.leave().catch(() => {});
      return;
    }
    if (create) this.startHost(game);
    else this.startGuest();
  }

  // ---------- host ----------
  startHost(game) {
    this.hosting = true;
    this.game = game;
    const core = newCore(this.code, game, this.selfId);
    core.addPlayer(this.selfId, this.name);
    this.core = core;
    this.engine = new HostEngine(core, (lobby) => {
      this.lobby = lobby;
      this.changed();
    });
    this.engine.beforeStep = () => this.syncPeers();
    this.unsubs.push(this.r.onPeers(() => this.syncPeers()));
    this.timers.push(setInterval(() => this.publish(), 33));
    this.lastAd = 0;
    this.status = 'ready';
    this.engine.pump();
    this.publish();
  }

  syncPeers() {
    const core = this.core;
    const seen = new Set();
    for (const p of this.r.peers()) {
      if (p.sameTab || p.kind !== 'viewer') continue;
      const pr = p.presence || {};
      if (pr.h || !pr.j) continue;
      seen.add(p.peer);
      if (!core.players.find((x) => x.id === p.peer)) {
        if (!core.addPlayer(p.peer, typeof pr.n === 'string' ? pr.n : 'Игрок')) continue;
      }
      core.setProfile(p.peer, {
        name: typeof pr.n === 'string' ? pr.n : null,
        choice: pr.c ?? null,
        ready: pr.r != null ? !!pr.r : null,
      });
      if (Array.isArray(pr.i)) core.setInput(p.peer, pr.i[0], pr.i[1], pr.i[2]);
    }
    for (const pl of [...core.players]) {
      if (!pl.isBot && pl.id !== this.selfId && !seen.has(pl.id)) core.removePlayer(pl.id);
    }
  }

  publish() {
    if (!this.r || this.status === 'closed') return;
    const core = this.core;
    const lobby = core.lobbyState();
    const snap = core.phase === 'lobby' ? null : core.snapshot();
    const payload = { h: { code: this.code, g: core.game }, n: this.name, L: lobby, S: snap };
    if (snap && bytes(payload) > PRESENCE_LIMIT) {
      snap.ev = snap.ev.slice(-4);
      if (snap.pr) snap.pr = snap.pr.slice(-16);
    }
    if (bytes(payload) > PRESENCE_LIMIT) {
      lobby.results = null;
    }
    if (bytes(payload) > PRESENCE_LIMIT) payload.S = null;
    this.r.presence(payload).catch(() => {});
    const now = performance.now();
    if (now - this.lastAd > 1500) {
      this.lastAd = now;
      const host = core.players.find((p) => p.id === this.selfId);
      this.lobbyRoom
        .presence({ open: { code: this.code, g: core.game, h: host ? host.name : this.name, c: core.players.length, ph: core.phase } })
        .catch(() => {});
    }
  }

  // ---------- guest ----------
  startGuest() {
    this.hosting = false;
    this.view_ = new RemoteView(this.selfId);
    this.profile = { n: this.name, j: 1 };
    this.r.presence(this.profile).catch(() => {});
    this.unsubs.push(this.r.onPeers(() => this.readHost()));
    this.timers.push(
      setTimeout(() => {
        if (!this.hostPeer && this.status !== 'closed') this.fail('Комната не найдена: проверьте код или попросите друга создать её заново');
      }, 8000),
    );
    this.readHost();
  }

  readHost() {
    if (!this.r || this.status === 'closed') return;
    const hosts = this.r.peers().filter((p) => !p.sameTab && p.presence && p.presence.h && p.presence.h.code === this.code);
    hosts.sort((a, b) => (a.peer < b.peer ? -1 : 1));
    const host = hosts[0];
    if (!host) {
      if (this.hostPeer) this.fail('Хост покинул комнату');
      return;
    }
    this.hostPeer = host.peer;
    const pr = host.presence;
    if (pr.L && typeof pr.L === 'object' && (!this.lobby || pr.L.v !== this.lobby.v || pr.L.phase !== this.lobby.phase)) {
      this.lobby = { ...pr.L, host: host.peer };
      if (this.status !== 'ready') this.status = 'ready';
      this.changed();
    }
    if (pr.S && typeof pr.S === 'object') this.view_.push(pr.S);
  }

  // ---------- shared surface ----------
  setProfile(patch) {
    if (this.hosting) {
      this.core.setProfile(this.selfId, patch);
      if (patch.name) this.name = patch.name;
      this.engine.pump();
      return;
    }
    if (!this.r) return;
    if (patch.name != null) this.profile.n = patch.name;
    if (patch.choice != null) this.profile.c = patch.choice;
    if (patch.ready != null) this.profile.r = patch.ready ? 1 : 0;
    this.r.presence({ n: this.profile.n, c: this.profile.c ?? null, r: this.profile.r ?? 0, j: 1 }).catch(() => {});
  }

  isHost() {
    return !!this.hosting;
  }

  host(action, arg) {
    if (!this.hosting) return { ok: false };
    const c = this.core;
    let res = { ok: true };
    if (action === 'start') res = c.start();
    else if (action === 'addBot') c.addBot();
    else if (action === 'removeBot') c.removeBot(arg);
    else if (action === 'settings') c.setSettings(arg);
    else if (action === 'lobby') c.toLobby();
    this.engine.pump();
    this.publish();
    return res;
  }

  input(id, held, edges, pressed, dt) {
    if (this.hosting) {
      this.core.setLocalInput(id, held, pressed);
      return;
    }
    if (!this.r || !this.view_) return;
    const seq = this.view_.input(held, pressed, dt);
    this.r.presence({ i: [held, edges, seq] }).catch(() => {});
  }

  view(now) {
    if (this.hosting) {
      this.engine.pump();
      return this.core.snapshot();
    }
    this.readHost();
    if (!this.lobby || this.lobby.phase === 'lobby' || !this.view_) return null;
    return this.view_.view(now);
  }

  close() {
    this.status = 'closed';
    for (const t of this.timers) clearInterval(t);
    for (const u of this.unsubs) u();
    if (this.engine) this.engine.stop();
    if (this.r) this.r.leave().catch(() => {});
    if (this.hosting && this.lobbyRoom) this.lobbyRoom.presence({ open: null }).catch(() => {});
  }
}
