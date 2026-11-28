// Simple duel AI: keeps a preferred distance, shoots when lined up,
// shields or dodges incoming projectiles.
import { BTN } from './input.js';
import { MOVES, PROJ, PLATFORMS } from './duel.js';

const PREF_DIST = { fire: 70, water: 95, earth: 85, air: 60 };

export class DuelBot {
  constructor(id, random = Math.random) {
    this.id = id;
    this.rand = random;
    this.think = 0;
    this.held = 0;
    this.pressed = 0;
    this.jumpCooldown = 0;
    this.strafe = 0;
  }

  decide(s, dt) {
    const me = s.players.find((p) => p.id === this.id);
    const foe = s.players.find((p) => p.id !== this.id);
    this.think -= dt;
    this.jumpCooldown -= dt;
    let pressed = 0;
    if (!me || !foe || s.phase !== 'fight') return { held: 0, pressed: 0 };
    if (this.think > 0) {
      const out = { held: this.held, pressed: this.pressed };
      this.pressed = 0;
      return out;
    }
    this.think = 0.09 + this.rand() * 0.08;

    let held = 0;
    const dx = foe.x - me.x;
    const dy = foe.y - me.y;
    const dist = Math.abs(dx);
    const toward = dx > 0 ? BTN.RIGHT : BTN.LEFT;
    const away = dx > 0 ? BTN.LEFT : BTN.RIGHT;

    // Incoming danger? Predict where each enemy projectile will be when it
    // reaches our x position (rocks fly in an arc).
    const danger = s.projs.find((p) => {
      if (p.owner === me.id) return false;
      const d = PROJ[p.k];
      const rel = me.x - p.x;
      if (Math.sign(p.vx) !== Math.sign(rel) || Math.abs(rel) > 85 || p.vx === 0) return false;
      const t = Math.abs(rel / p.vx);
      const g = d.grav || 0;
      const yAt = d.ground ? p.y : p.y + p.vy * t + 0.5 * g * t * t;
      return Math.abs(yAt - (me.y - 8)) < 10 + d.h;
    });
    if (danger && this.rand() < 0.85) {
      if (me.el === 'air' && me.chi > 30 && me.cdA2 <= 0 && this.rand() < 0.4) {
        held |= BTN.A2 | toward;
      } else if (me.chi > 20 && this.rand() < 0.55) {
        held |= BTN.A3;
      } else if (me.onGround && this.jumpCooldown <= 0) {
        pressed |= BTN.UP;
        this.jumpCooldown = 0.5;
      }
    } else {
      const pref = PREF_DIST[me.el] || 80;
      if (dist > pref + 20) held |= toward;
      else if (dist < pref - 25) held |= away;
      else if (this.rand() < 0.3) {
        this.strafe = this.rand() < 0.5 ? BTN.LEFT : BTN.RIGHT;
        held |= this.strafe;
      }

      // Follow the opponent to higher platforms now and then.
      if (dy < -20 && me.onGround && this.jumpCooldown <= 0 && this.rand() < 0.5) {
        pressed |= BTN.UP;
        this.jumpCooldown = 0.8;
      } else if (dy > 20 && me.onGround && me.groundPlat >= 0 && me.groundPlat < PLATFORMS.length && this.rand() < 0.4) {
        pressed |= BTN.DOWN;
      } else if (me.onGround && this.jumpCooldown <= 0 && this.rand() < 0.08) {
        pressed |= BTN.UP;
        this.jumpCooldown = 1.0;
      }

      const lined = Math.abs(dy) < 14 || me.el === 'earth';
      const M = MOVES[me.el];
      if (dist < 60 && me.cdA2 <= 0 && me.chi >= M.a2.chi && this.rand() < 0.5) {
        held |= BTN.A2;
        held &= ~away;
        held |= toward;
      } else if (lined && me.cdA1 <= 0 && this.rand() < 0.7) {
        held &= ~away;
        if (dist > 30) held |= BTN.A1;
      }
      if (me.el === 'earth' && dist > 110 && me.cdA2 <= 0 && me.chi > 60 && this.rand() < 0.2) held |= BTN.A2;
    }

    this.held = held;
    this.pressed = 0;
    return { held, pressed };
  }
}
