// Client-side view of a remote (server or browser-host) simulation:
// snapshot interpolation for everyone else, prediction for yourself.
import { FIXED_DT, lerp, lerpAngle } from '@shared/util.js';
import { stepMovement, playerFromSnap, wallsFromSnap, nearestFoe } from '@shared/duel.js';
import { heroFromSnap } from '@shared/heroes.js';
import { stepCar, carFromSnap } from '@shared/race.js';
import { getTrack } from '@shared/tracks.js';

const MAX_HIST = 150;
// Fighting games share the player snapshot format (ps, pr, ul).
const FIGHT = new Set(['duel', 'heroes']);

export class RemoteView {
  constructor(selfId) {
    this.selfId = selfId;
    this.buf = [];
    this.offset = null;
    this.delay = 110;
    this.hist = [];
    this.seq = 0;
    this.acc = 0;
    this.pendingPressed = 0;
    this.held = 0;
    this.pred = null;
    this.err = { x: 0, y: 0 };
    this.lastFrame = performance.now();
  }

  reset() {
    this.buf = [];
    this.offset = null;
    this.hist = [];
    this.pred = null;
    this.err = { x: 0, y: 0 };
  }

  latest() {
    return this.buf[this.buf.length - 1] || null;
  }

  push(snap) {
    if (!snap) return;
    const last = this.latest();
    if (last) {
      if (snap.t === last.t) return;
      if (snap.t < last.t - 800 || snap.g !== last.g) this.reset();
      else if (snap.t < last.t) return; // out of order
    }
    const now = performance.now();
    const off = now - snap.t;
    this.offset = this.offset == null ? off : Math.min(off, this.offset + 1.5);
    this.buf.push(snap);
    if (this.buf.length > 40) this.buf.shift();
    this.reconcile(snap);
  }

  // Called every frame by the game loop with the local player's input.
  // Returns the sequence number to send along with the input.
  input(held, pressed, dt) {
    this.held = held;
    this.pendingPressed |= pressed;
    this.acc = Math.min(this.acc + dt, 0.2);
    while (this.acc >= FIXED_DT) {
      this.acc -= FIXED_DT;
      this.seq += 1;
      const entry = { seq: this.seq, held, pressed: this.pendingPressed };
      this.pendingPressed = 0;
      this.hist.push(entry);
      if (this.hist.length > MAX_HIST) this.hist.shift();
      if (this.pred) this.stepPred(this.pred, entry, this.latest());
    }
    return this.seq;
  }

  stepPred(p, entry, snap) {
    if (!snap) return;
    if (FIGHT.has(snap.g)) {
      const active = snap.ph === 'fight';
      const foe = nearestFoe(snap.ps, p);
      stepMovement(p, active ? entry.held : 0, active ? entry.pressed : 0, FIXED_DT, p._walls, foe ? foe.x : null);
    } else if (snap.g === 'race') {
      if (snap.ph === 'count') return;
      const held = snap.ph === 'race' && p._fin == null ? entry.held : 0;
      stepCar(p, held, FIXED_DT, getTrack(snap.tk));
    }
  }

  reconcile(snap) {
    const list = FIGHT.has(snap.g) ? snap.ps : snap.cs;
    const sp = list && list.find((x) => x.id === this.selfId);
    if (!sp) {
      this.pred = null;
      return;
    }
    this.hist = this.hist.filter((h) => h.seq > sp.q);
    const old = this.pred ? { x: this.pred.x, y: this.pred.y } : null;
    let p;
    if (FIGHT.has(snap.g)) {
      p = snap.g === 'heroes' ? heroFromSnap(sp) : playerFromSnap(sp);
      p._walls = wallsFromSnap(snap);
    } else {
      p = carFromSnap(sp);
      p._fin = sp.f;
    }
    // If the host has not acknowledged anything yet, don't replay a long
    // history from a stale state.
    if (sp.q > 0) for (const h of this.hist) this.stepPred(p, h, snap);
    this.pred = p;
    if (old) {
      this.err.x += old.x - p.x;
      this.err.y += old.y - p.y;
      if (Math.hypot(this.err.x, this.err.y) > 48) this.err = { x: 0, y: 0 };
    }
  }

  // Snapshot to render right now.
  view(now) {
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const k = Math.exp(-12 * dt);
    this.err.x *= k;
    this.err.y *= k;
    if (!this.buf.length) return null;
    const rt = now - this.offset - this.delay;
    let a = null;
    let b = null;
    for (let i = this.buf.length - 1; i >= 0; i--) {
      if (this.buf[i].t <= rt) {
        a = this.buf[i];
        b = this.buf[i + 1] || null;
        break;
      }
    }
    if (!a) {
      a = this.buf[0];
      b = null;
    }
    let out;
    if (!b) out = { ...a };
    else {
      const f = Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t)));
      out = FIGHT.has(a.g) ? lerpDuel(a, b, f) : lerpRace(a, b, f);
    }
    // Use the freshest state for HUD-ish fields.
    const latest = this.latest();
    out.ph = latest.ph;
    out.tm = latest.tm;
    out.rt = latest.rt;
    out.rd = latest.rd;
    out.rw = latest.rw;
    out.win = latest.win;
    out.ev = latest.ev;
    this.applySelf(out, latest);
    return out;
  }

  applySelf(out, latest) {
    const listKey = FIGHT.has(out.g) ? 'ps' : 'cs';
    const list = out[listKey];
    if (!list) return;
    const idx = list.findIndex((x) => x.id === this.selfId);
    const fresh = latest[listKey].find((x) => x.id === this.selfId);
    if (idx < 0 || !fresh) return;
    const me = { ...fresh };
    if (this.pred) {
      me.x = this.pred.x + this.err.x;
      me.y = this.pred.y + this.err.y;
      if (FIGHT.has(out.g)) {
        me.f = this.pred.face;
        me.vx = this.pred.vx;
        me.vy = this.pred.vy;
        me.og = this.pred.onGround ? 1 : 0;
      } else {
        me.a = this.pred.a;
        me.vx = this.pred.vx;
        me.vy = this.pred.vy;
      }
    }
    list[idx] = me;
  }
}

function lerpDuel(a, b, f) {
  const ps = b.ps.map((pb) => {
    const pa = a.ps.find((x) => x.id === pb.id);
    if (!pa) return pb;
    return { ...pb, x: lerp(pa.x, pb.x, f), y: lerp(pa.y, pb.y, f) };
  });
  const prA = new Map(a.pr.map((p) => [p[0], p]));
  const pr = b.pr.map((p) => {
    const q = prA.get(p[0]);
    if (!q) return p;
    return [p[0], p[1], lerp(q[2], p[2], f), lerp(q[3], p[3], f), p[4], p[5]];
  });
  // Moving ultimates (wave, tornado) glide between snapshots too.
  const ulA = new Map((a.ul || []).map((u) => [u[0], u]));
  const ul = (b.ul || []).map((u) => {
    const q = ulA.get(u[0]);
    if (!q || (u[1] !== 'w' && u[1] !== 't')) return u;
    const out = u.slice();
    out[2] = lerp(q[2], u[2], f);
    return out;
  });
  return { ...b, ps, pr, ul };
}

function lerpRace(a, b, f) {
  const cs = b.cs.map((cb) => {
    const ca = a.cs.find((x) => x.id === cb.id);
    if (!ca) return cb;
    return { ...cb, x: lerp(ca.x, cb.x, f), y: lerp(ca.y, cb.y, f), a: lerpAngle(ca.a, cb.a, f) };
  });
  // Rockets are fast: glide them between snapshots too.
  const rkA = new Map((a.rk || []).map((r) => [r[0], r]));
  const rk = (b.rk || []).map((r) => {
    const q = rkA.get(r[0]);
    return q ? [r[0], lerp(q[1], r[1], f), lerp(q[2], r[2], f), lerpAngle(q[3], r[3], f)] : r;
  });
  return { ...b, cs, rk };
}
