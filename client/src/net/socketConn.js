// Online play through the Node.js server (Socket.io).
import { io } from 'socket.io-client';
import { BaseConn } from './base.js';
import { RemoteView } from './remoteView.js';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || undefined; // same origin by default

let shared = null;
function socket() {
  if (!shared) {
    // Default transports: start with HTTP long-polling, upgrade to WebSocket when
    // the network allows it. Works even where WebSockets are blocked.
    shared = io(SERVER_URL, { autoConnect: true });
  }
  return shared;
}

// Live list of open rooms for the menu.
export function watchSocketRooms(cb) {
  const s = socket();
  const onRooms = (list) => cb({ ok: true, rooms: list });
  const refresh = () => s.emit('rooms:list', onRooms);
  const onErr = () => cb({ ok: false, rooms: [], error: 'Сервер недоступен' });
  s.on('rooms', onRooms);
  s.on('connect', refresh);
  s.on('connect_error', onErr);
  if (s.connected) refresh();
  return () => {
    s.off('rooms', onRooms);
    s.off('connect', refresh);
    s.off('connect_error', onErr);
  };
}

export class SocketConn extends BaseConn {
  constructor({ create, game, code, name }) {
    super('socket');
    this.s = socket();
    this.view_ = null;
    this.lastSent = 0;
    this.lastInput = null;
    this.onLobby = (lobby) => {
      this.lobby = lobby;
      this.changed();
    };
    this.onSnap = (snap) => this.view_ && this.view_.push(snap);
    this.onDisconnect = () => this.fail('Соединение с сервером потеряно');
    this.s.on('lobby', this.onLobby);
    this.s.on('snap', this.onSnap);
    this.s.on('disconnect', this.onDisconnect);

    const timeout = setTimeout(() => {
      if (this.status === 'connecting') this.fail('Сервер не отвечает');
    }, 8000);
    const done = (res) => {
      clearTimeout(timeout);
      if (!res || !res.ok) return this.fail((res && res.error) || 'Не удалось войти');
      this.selfId = res.selfId;
      this.localIds = [res.selfId];
      this.view_ = new RemoteView(res.selfId);
      this.lobby = res.lobby;
      this.status = 'ready';
      this.changed();
    };
    if (create) this.s.emit('room:create', { game, name }, done);
    else this.s.emit('room:join', { code, name }, done);
  }
  setProfile(patch) {
    this.s.emit('profile', patch);
  }
  host(action, arg) {
    const map = { start: 'host:start', addBot: 'host:addBot', removeBot: 'host:removeBot', settings: 'host:settings', lobby: 'host:lobby' };
    if (map[action]) this.s.emit(map[action], arg);
    return { ok: true };
  }
  input(_id, held, edges, pressed, dt) {
    if (!this.view_) return;
    const seq = this.view_.input(held, pressed, dt);
    const now = performance.now();
    const changed = !this.lastInput || this.lastInput[0] !== held || this.lastInput[1] !== edges;
    if (changed || now - this.lastSent > 50) {
      this.lastInput = [held, edges, seq];
      this.lastSent = now;
      this.s.volatile.emit('in', this.lastInput);
    }
  }
  view(now) {
    if (!this.lobby || this.lobby.phase === 'lobby' || !this.view_) return null;
    return this.view_.view(now);
  }
  close() {
    this.s.emit('room:leave');
    this.s.off('lobby', this.onLobby);
    this.s.off('snap', this.onSnap);
    this.s.off('disconnect', this.onDisconnect);
    this.status = 'closed';
  }
}
