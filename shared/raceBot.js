// Race AI: follows the centerline with a personal lane and lookahead.
import { BTN } from './input.js';
import { getTrack } from './tracks.js';
import { wrapAngle } from './util.js';

export class RaceBot {
  constructor(id, random = Math.random) {
    this.id = id;
    this.rand = random;
    this.lane = (random() - 0.5) * 26;
    this.skill = 0.86 + random() * 0.12;
    this.look = 7 + Math.floor(random() * 4);
    this.laneTimer = 2 + random() * 3;
  }

  decide(s, dt) {
    const c = s.cars.find((x) => x.id === this.id);
    if (!c || s.phase !== 'race' || c.fin != null) return { held: 0, pressed: 0 };
    const track = getTrack(s.trackId);
    const n = track.pts.length;
    this.laneTimer -= dt;
    if (this.laneTimer <= 0) {
      this.laneTimer = 2 + this.rand() * 4;
      this.lane = (this.rand() - 0.5) * 28;
    }
    const ti = c.ti ?? 0;
    const tgt = track.pts[(ti + this.look) % n];
    const far = track.pts[(ti + 26) % n];
    const tx = tgt.x - Math.sin(tgt.a) * this.lane;
    const ty = tgt.y + Math.cos(tgt.a) * this.lane;
    const want = Math.atan2(ty - c.y, tx - c.x);
    const diff = wrapAngle(want - c.a);
    const curve = Math.abs(wrapAngle(far.a - track.pts[ti].a));

    let held = 0;
    if (diff > 0.06) held |= BTN.RIGHT;
    else if (diff < -0.06) held |= BTN.LEFT;

    const speed = c.v || 0;
    const limit = (curve > 1.2 ? 95 : curve > 0.7 ? 120 : 158) * this.skill;
    if (Math.abs(diff) > 1.3) {
      // Badly off course: slow and turn.
      if (speed > 60) held |= BTN.DOWN;
      else held |= BTN.UP;
    } else if (speed < limit) held |= BTN.UP;
    else if (speed > limit + 25) held |= BTN.DOWN;

    if (curve < 0.25 && c.nitro > 55 && this.rand() < 0.05) this.nitroT = 1.0;
    if (this.nitroT > 0) {
      this.nitroT -= dt;
      held |= BTN.A1;
    }
    return { held, pressed: this.useItem(s, c, track, curve, dt) ? BTN.A2 : 0 };
  }

  // Items: rockets when someone is ahead, oil when someone is close behind,
  // shield when a rocket is coming, turbo on a straight; never sit on one forever.
  useItem(s, c, track, curve, dt) {
    if (!c.item) {
      this.itemT = null;
      return false;
    }
    if (this.itemT == null) this.itemT = 0.4 + this.rand() * 1.2;
    this.itemT -= dt;
    if (this.itemT > 0) return false;
    const fx = Math.cos(c.a);
    const fy = Math.sin(c.a);
    const rel = (o) => ({ ahead: (o.x - c.x) * fx + (o.y - c.y) * fy, d: Math.hypot(o.x - c.x, o.y - c.y) });
    const others = s.cars.filter((o) => o !== c && o.fin == null).map(rel);
    let use = this.itemT < -7;
    if (c.item === 'rocket') use ||= others.some((o) => o.ahead > 20 && o.d < 260);
    else if (c.item === 'oil') use ||= others.some((o) => o.ahead < -10 && o.d < 140);
    else if (c.item === 'shield') use ||= (s.rockets || []).some((r) => r.owner !== c.id && Math.hypot(r.x - c.x, r.y - c.y) < 110) || this.itemT < -3;
    else if (c.item === 'turbo') use ||= curve < 0.3;
    void track;
    return use && this.rand() < 0.6;
  }
}
