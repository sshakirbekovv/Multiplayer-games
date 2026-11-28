// Common connection plumbing. Every connection (local, socket, claude room)
// exposes the same surface to the UI and the game loop:
//   mode, selfId, localIds, lobby, status, error
//   onChange(fn) -> unsubscribe
//   isHost()
//   setProfile(patch, id?)
//   host(action, arg)        start | addBot | removeBot | settings | lobby
//   input(id, held, edges, pressed, dt)
//   view(now) -> snapshot to render (or null)
//   close()
import { RoomCore } from '@shared/room.js';

export class BaseConn {
  constructor(mode) {
    this.mode = mode;
    this.selfId = null;
    this.localIds = [];
    this.lobby = null;
    this.status = 'connecting';
    this.error = null;
    this.listeners = new Set();
  }
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  changed() {
    for (const fn of this.listeners) fn(this);
  }
  fail(msg) {
    this.status = 'closed';
    this.error = msg;
    this.changed();
  }
  isHost() {
    return !!this.lobby && this.lobby.host === this.selfId;
  }
}

// Runs a RoomCore inside this browser tab. Used by local play and by the
// claude.ai room host.
export class HostEngine {
  constructor(core, onLobby) {
    this.core = core;
    this.onLobby = onLobby;
    this.last = performance.now();
    this.lobbyVersion = -1;
    this.beforeStep = null;
    // Keep simulating when requestAnimationFrame is throttled.
    this.timer = setInterval(() => this.pump(), 1000 / 60);
  }
  pump() {
    const now = performance.now();
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    if (this.beforeStep) this.beforeStep();
    const stepped = this.core.tick(dt);
    if (this.core.version !== this.lobbyVersion) {
      this.lobbyVersion = this.core.version;
      this.onLobby(this.core.lobbyState());
    }
    return stepped;
  }
  stop() {
    clearInterval(this.timer);
  }
}

export function newCore(code, game, hostId) {
  return new RoomCore({ code, game, hostId });
}
