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
    return { held, pressed: 0 };
  }
}
