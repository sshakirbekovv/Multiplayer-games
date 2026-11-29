// Input bitmask shared by client, browser host and Node server.
export const BTN = {
  LEFT: 1,
  RIGHT: 2,
  UP: 4, // duel: jump, race: throttle
  DOWN: 8, // duel: drop through platform, race: brake / reverse
  A1: 16, // duel: basic attack, race: nitro
  A2: 32, // duel: special move
  A3: 64, // duel: shield
  A4: 128, // duel: elemental ultimate
};

// Buttons whose short taps must never be lost between network updates.
// Each one gets a 4-bit press counter packed into a single integer.
export const EDGE_BUTTONS = [BTN.UP, BTN.A1, BTN.A2, BTN.DOWN, BTN.A4];

export function packEdges(counters) {
  let e = 0;
  for (let i = 0; i < EDGE_BUTTONS.length; i++) e |= (counters[i] & 15) << (i * 4);
  return e;
}

// Bits that were pressed since the previous packed counter value.
export function edgesToPressed(prev, next) {
  let pressed = 0;
  for (let i = 0; i < EDGE_BUTTONS.length; i++) {
    if (((prev >> (i * 4)) & 15) !== ((next >> (i * 4)) & 15)) pressed |= EDGE_BUTTONS[i];
  }
  return pressed;
}

// Client-side helper: turns held bits into held + edge counters.
export class InputTracker {
  constructor() {
    this.held = 0;
    this.counters = EDGE_BUTTONS.map(() => 0);
    this.pressed = 0; // pressed edges not yet consumed by a local fixed tick
  }
  update(held) {
    for (let i = 0; i < EDGE_BUTTONS.length; i++) {
      const b = EDGE_BUTTONS[i];
      if (held & b && !(this.held & b)) {
        this.counters[i] = (this.counters[i] + 1) & 15;
        this.pressed |= b;
      }
    }
    this.held = held;
  }
  edges() {
    return packEdges(this.counters);
  }
  takePressed() {
    const p = this.pressed;
    this.pressed = 0;
    return p;
  }
}
