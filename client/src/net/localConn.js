// Offline play: the whole room runs in this tab. Supports vs-bot and
// two players on one keyboard.
import { BaseConn, HostEngine, newCore } from './base.js';

export class LocalConn extends BaseConn {
  constructor({ game, name, hotseat = false, bots = 1 }) {
    super('local');
    const core = newCore('LOCAL', game, 'p1');
    core.addPlayer('p1', name || 'Игрок 1');
    if (hotseat) core.addPlayer('p2', 'Игрок 2');
    for (let i = 0; i < bots; i++) core.addBot();
    this.core = core;
    this.selfId = 'p1';
    this.localIds = hotseat ? ['p1', 'p2'] : ['p1'];
    this.hotseat = hotseat;
    this.engine = new HostEngine(core, (lobby) => {
      this.lobby = lobby;
      this.changed();
    });
    this.status = 'ready';
    this.engine.pump();
  }
  setProfile(patch, id = this.selfId) {
    this.core.setProfile(id, patch);
    this.engine.pump();
  }
  isHost() {
    return true;
  }
  host(action, arg) {
    const c = this.core;
    let res = { ok: true };
    if (action === 'start') res = c.start();
    else if (action === 'addBot') c.addBot();
    else if (action === 'removeBot') c.removeBot(arg);
    else if (action === 'settings') c.setSettings(arg);
    else if (action === 'lobby') c.toLobby();
    this.engine.pump();
    return res;
  }
  input(id, held, _edges, pressed) {
    this.core.setLocalInput(id, held, pressed);
  }
  view() {
    this.engine.pump();
    return this.core.snapshot();
  }
  close() {
    this.engine.stop();
    this.status = 'closed';
  }
}
