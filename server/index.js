// Pixel Arena game server: Express serves the built React client,
// Socket.io runs the rooms. The simulation is authoritative here.
import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { Server } from 'socket.io';
import QRCode from 'qrcode';
import { RoomCore, makeRoomCode, cleanName, GAMES } from '../shared/room.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0'; // all interfaces: phones on the same Wi-Fi can connect
const CLIENT_DIST = path.resolve(__dirname, '../client/dist');
const TICK_HZ = 60;
const SNAPSHOT_HZ = 30;

const app = express();
const http = createServer(app);
const io = new Server(http, {
  cors: { origin: process.env.CORS_ORIGIN || '*' },
  pingInterval: 10000,
  pingTimeout: 8000,
});

/** @type {Map<string, {core: RoomCore, lastLobbyVersion: number, createdAt: number}>} */
const rooms = new Map();

app.get('/health', (_req, res) => res.json({ ok: true, rooms: rooms.size, players: io.engine.clientsCount }));

// Local network addresses of this computer, best guess first. Virtual
// adapters (VirtualBox, WSL, Docker, VPN) are pushed to the end.
function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || a.address.startsWith('169.254.')) continue;
      const virtual = /vethernet|virtual|vbox|vmware|docker|wsl|tailscale|zerotier|hyper-v|loopback|br-|veth/i.test(name) || a.address.startsWith('192.168.56.');
      let score = virtual ? 10 : 0;
      if (a.address.startsWith('192.168.')) score += 0;
      else if (a.address.startsWith('10.')) score += 1;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(a.address)) score += 2;
      else score += 3;
      out.push({ address: a.address, name, score });
    }
  }
  return out.sort((x, y) => x.score - y.score).map((x) => x.address);
}

app.get('/api/lan', (_req, res) => res.json({ ips: lanAddresses(), port: PORT }));

app.get('/api/qr', async (req, res) => {
  const u = String(req.query.u || '');
  if (!/^https?:\/\/[\w.:-]{3,80}\/?$/.test(u)) return res.status(400).send('bad url');
  try {
    const svg = await QRCode.toString(u, { type: 'svg', margin: 1, color: { dark: '#151229', light: '#f4ead7' } });
    res.type('image/svg+xml').set('Cache-Control', 'no-store').send(svg);
  } catch {
    res.status(500).send('qr error');
  }
});

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST, { index: false, maxAge: '1h' }));
  app.get('*', (_req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));
} else {
  app.get('/', (_req, res) => res.send('Pixel Arena server is running. Build the client with `npm run build`.'));
}

function publicRooms() {
  const list = [];
  for (const { core } of rooms.values()) {
    const host = core.players.find((p) => p.id === core.hostId);
    list.push({
      code: core.code,
      game: core.game,
      host: host ? host.name : '—',
      count: core.players.length,
      phase: core.phase,
    });
  }
  return list.slice(0, 50);
}

function broadcastLobby(entry) {
  entry.lastLobbyVersion = entry.core.version;
  io.to(entry.core.code).emit('lobby', entry.core.lobbyState());
}

let roomsDirty = false;

function leaveCurrent(socket) {
  const code = socket.data.room;
  if (!code) return;
  socket.leave(code);
  socket.data.room = null;
  const entry = rooms.get(code);
  if (!entry) return;
  entry.core.removePlayer(socket.id);
  if (entry.core.humans().length === 0) rooms.delete(code);
  else broadcastLobby(entry);
  roomsDirty = true;
}

function joinRoom(socket, entry, name) {
  leaveCurrent(socket);
  const p = entry.core.addPlayer(socket.id, name);
  if (!p) return { ok: false, error: 'Комната заполнена' };
  socket.join(entry.core.code);
  socket.data.room = entry.core.code;
  broadcastLobby(entry);
  roomsDirty = true;
  return { ok: true, code: entry.core.code, selfId: socket.id, lobby: entry.core.lobbyState() };
}

function hostEntry(socket) {
  const entry = rooms.get(socket.data.room);
  if (!entry || entry.core.hostId !== socket.id) return null;
  return entry;
}

io.on('connection', (socket) => {
  socket.data.room = null;
  const ackFn = (ack) => (typeof ack === 'function' ? ack : () => {});

  socket.on('rooms:list', (ack) => ackFn(ack)(publicRooms()));

  socket.on('room:create', (msg = {}, ack) => {
    const game = GAMES.includes(msg.game) ? msg.game : 'duel';
    let code = makeRoomCode();
    while (rooms.has(code)) code = makeRoomCode();
    const entry = { core: new RoomCore({ code, game }), lastLobbyVersion: -1, createdAt: Date.now() };
    rooms.set(code, entry);
    ackFn(ack)(joinRoom(socket, entry, cleanName(msg.name)));
  });

  socket.on('room:join', (msg = {}, ack) => {
    const code = String(msg.code || '').toUpperCase().trim();
    const entry = rooms.get(code);
    if (!entry) return ackFn(ack)({ ok: false, error: 'Комната не найдена' });
    ackFn(ack)(joinRoom(socket, entry, cleanName(msg.name)));
  });

  socket.on('room:leave', () => leaveCurrent(socket));

  socket.on('profile', (patch = {}) => {
    const entry = rooms.get(socket.data.room);
    if (!entry) return;
    entry.core.setProfile(socket.id, {
      name: patch.name,
      choice: patch.choice,
      ready: patch.ready,
    });
  });

  socket.on('in', (msg) => {
    const entry = rooms.get(socket.data.room);
    if (!entry || !Array.isArray(msg)) return;
    entry.core.setInput(socket.id, msg[0], msg[1], msg[2]);
  });

  socket.on('host:start', (_m, ack) => {
    const entry = hostEntry(socket);
    if (!entry) return ackFn(ack)({ ok: false, reason: 'Только хост может начать' });
    ackFn(ack)(entry.core.start());
  });
  socket.on('host:addBot', () => hostEntry(socket)?.core.addBot());
  socket.on('host:removeBot', (id) => hostEntry(socket)?.core.removeBot(String(id)));
  socket.on('host:settings', (patch) => hostEntry(socket)?.core.setSettings(patch || {}));
  socket.on('host:lobby', () => hostEntry(socket)?.core.toLobby());

  socket.on('disconnect', () => leaveCurrent(socket));
});

let last = performance.now();
let snapAcc = 0;
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  snapAcc += dt;
  const sendSnap = snapAcc >= 1 / SNAPSHOT_HZ;
  if (sendSnap) snapAcc = 0;
  for (const entry of rooms.values()) {
    const { core } = entry;
    core.tick(dt);
    if (sendSnap && core.phase === 'playing') {
      io.to(core.code).volatile.emit('snap', core.snapshot());
    }
    if (core.version !== entry.lastLobbyVersion) {
      broadcastLobby(entry);
      roomsDirty = true;
    }
  }
}, 1000 / TICK_HZ);

setInterval(() => {
  if (!roomsDirty) return;
  roomsDirty = false;
  io.emit('rooms', publicRooms());
}, 1000);

http.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Порт ${PORT} уже занят. Закрой другую копию игры или запусти с другим портом: PORT=3002 npm start`);
    process.exit(1);
  }
  throw err;
});

http.listen(PORT, HOST, () => {
  const ips = lanAddresses();
  console.log('');
  console.log('  Пиксель-Арена запущена');
  console.log(`  На этом компьютере:   http://localhost:${PORT}`);
  if (ips.length) {
    console.log(`  С телефона (та же Wi-Fi сеть): http://${ips[0]}:${PORT}`);
    for (const ip of ips.slice(1)) console.log(`                         или http://${ip}:${PORT}`);
  } else {
    console.log('  Локальная сеть не найдена: подключи компьютер к Wi-Fi, чтобы играть с телефона.');
  }
  if (!fs.existsSync(CLIENT_DIST)) console.log('  Клиент не собран: выполни npm run build');
  console.log('');
});
