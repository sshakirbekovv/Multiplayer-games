// Hero AI: melee classes close in, ranged ones keep their distance; everyone
// goes after the closest visible opponent, uses moves when they will land and
// gets out of the way of storm marks and the archer's aimed shot.
import { BTN } from './input.js';
import { PLATFORMS, ULT_MAX, nearestFoe } from './duel.js';
import { HERO_MOVES, STORM_DELAY, LIGHTNING_RANGE } from './heroes.js';

const PREF = { warrior: 14, assassin: 12, mage: 100, archer: 125 };
const MELEE = { warrior: 24, assassin: 21 };

export class HeroBot {
  constructor(id, random = Math.random) {
    this.id = id;
    this.rand = random;
    this.think = 0;
    this.held = 0;
    this.jumpCooldown = 0;
  }

  // Closest opponent we can see: an invisible assassin only when it's right next to us.
  target(s, me) {
    const seen = s.players.filter((p) => p.id === me.id || !(p.shadow > 0) || Math.abs(p.x - me.x) < 26);
    return nearestFoe(seen, me);
  }

  decide(s, dt) {
    const me = s.players.find((p) => p.id === this.id);
    this.think -= dt;
    this.jumpCooldown -= dt;
    if (!me || me.ko || s.phase !== 'fight') return { held: 0, pressed: 0 };
    if (this.think > 0) return { held: this.held, pressed: 0 };
    this.think = 0.08 + this.rand() * 0.08;
    let pressed = 0;
    const foe = this.target(s, me);
    if (!foe) {
      this.held = 0;
      return { held: 0, pressed: 0 };
    }

    const dodge = this.dodge(s, me);
    if (dodge) {
      this.held = dodge.held;
      if (dodge.jump && me.onGround && this.jumpCooldown <= 0) {
        pressed |= BTN.UP;
        this.jumpCooldown = 0.4;
      }
      return { held: dodge.held, pressed };
    }

    const dx = foe.x - me.x;
    const dy = foe.y - me.y;
    const dist = Math.abs(dx);
    const toward = dx > 0 ? BTN.RIGHT : BTN.LEFT;
    const away = dx > 0 ? BTN.LEFT : BTN.RIGHT;
    const lined = Math.abs(dy) < 12;
    const M = HERO_MOVES[me.el];
    let held = 0;

    // Ultimate, when it is likely to land.
    if (me.ult >= ULT_MAX && this.rand() < 0.5) {
      const ok =
        me.el === 'mage' ||
        (me.el === 'warrior' && dist < 55 && Math.abs(dy) < 26) ||
        (me.el === 'archer' && lined && dist > 30) ||
        (me.el === 'assassin' && dist < 160);
      if (ok) {
        this.held = BTN.A4;
        return { held: BTN.A4, pressed: 0 };
      }
    }

    // Incoming arrow or fireball at our height: block or hop over it.
    const danger = s.projs.find((p) => {
      if (p.owner === me.id) return false;
      const rel = me.x - p.x;
      return Math.sign(p.vx) === Math.sign(rel) && Math.abs(rel) < 80 && Math.abs(p.y - (me.y - 8)) < 12;
    });
    // Arrows are fast: like a person, the bot often reacts too late.
    if (danger && this.rand() < (danger.k === 'arrow' ? 0.45 : 0.75)) {
      if (me.chi > 20 && this.rand() < 0.5) held |= BTN.A3;
      else if (me.onGround && this.jumpCooldown <= 0) {
        pressed |= BTN.UP;
        this.jumpCooldown = 0.5;
      }
      this.held = held;
      return { held, pressed };
    }

    // Ranged heroes cornered against a wall hop over the attacker.
    const ranged = me.el === 'mage' || me.el === 'archer';
    if (ranged && dist < 34 && (me.x < 44 || me.x > 276) && this.jumpCooldown <= 0) {
      this.jumpCooldown = 0.5;
      this.held = toward;
      return { held: toward, pressed: me.onGround || me.jumpsLeft > 0 ? BTN.UP : 0 };
    }

    // Spacing.
    const pref = PREF[me.el];
    if (dist > pref + 16) held |= toward;
    else if (dist < pref - 18) held |= away;
    else if (this.rand() < 0.25) held |= this.rand() < 0.5 ? BTN.LEFT : BTN.RIGHT;

    // Follow them up or down the levels.
    if (dy < -20 && me.onGround && this.jumpCooldown <= 0 && this.rand() < 0.55) {
      pressed |= BTN.UP;
      this.jumpCooldown = 0.7;
    } else if (dy > 20 && me.onGround && me.groundPlat >= 0 && me.groundPlat < PLATFORMS.length && this.rand() < 0.45) {
      pressed |= BTN.DOWN;
    }

    // Moves.
    const canA2 = me.cdA2 <= 0 && me.chi >= M.a2.chi;
    const canA1 = me.cdA1 <= 0 && me.chi >= M.a1.chi;
    const face = () => {
      held &= ~away;
      held |= toward;
    };
    if (me.el === 'warrior') {
      if (canA2 && lined && dist > 34 && dist < 110 && this.rand() < 0.4) {
        face();
        held |= BTN.A2;
      } else if (canA1 && lined && dist < MELEE.warrior && this.rand() < 0.8) {
        face();
        held |= BTN.A1;
      }
    } else if (me.el === 'assassin') {
      if (canA2 && dist > 40 && dist < 140 && this.rand() < 0.3) held |= BTN.A2;
      else if (canA1 && lined && dist < MELEE.assassin && this.rand() < 0.85) {
        face();
        held |= BTN.A1;
      }
    } else if (me.el === 'mage') {
      if (canA2 && Math.hypot(dx, dy) < LIGHTNING_RANGE - 10 && this.rand() < 0.35) {
        face();
        held |= BTN.A2;
      }
      else if (canA1 && lined && this.rand() < 0.7) {
        face();
        if (dist > 26) held |= BTN.A1;
      }
    } else if (canA2 && lined && dist > 50 && this.rand() < 0.3) {
      face();
      held |= BTN.A2;
    } else if (canA1 && lined && this.rand() < 0.75) {
      face();
      if (dist > 26) held |= BTN.A1;
    }

    this.held = held;
    return { held, pressed };
  }

  dodge(s, me) {
    const awayFrom = (x) => (me.x >= x ? BTN.RIGHT : BTN.LEFT);
    for (const u of s.ults || []) {
      if (u.owner === me.id) continue;
      if (u.k === 'storm') {
        for (const m of u.marks) {
          if (m.done || Math.abs(me.x - m.x) > 16 || me.y > m.y + 1) continue;
          return { held: awayFrom(m.x), jump: m.t < STORM_DELAY - 0.25 };
        }
      } else if (u.k === 'pierce' && !u.fired && (me.x - u.x) * u.dir > 0 && Math.abs(me.y - 8 - u.y) < 14) {
        return { held: 0, jump: true };
      }
    }
    return null;
  }
}
