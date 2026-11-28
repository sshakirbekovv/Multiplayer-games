// Client-only pixel particles (never networked).
export class Particles {
  constructor(max = 600) {
    this.list = [];
    this.max = max;
  }
  add(x, y, vx, vy, life, color, size = 1, grav = 0, drag = 0) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ x, y, vx, vy, life, max: life, color, size, grav, drag });
  }
  burst(x, y, n, colors, speed = 60, life = 0.5, grav = 120, size = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.add(x, y, Math.cos(a) * s, Math.sin(a) * s - speed * 0.3, life * (0.5 + Math.random() * 0.5), colors[i % colors.length], size, grav, 1.5);
    }
  }
  step(dt) {
    for (const p of this.list) {
      p.life -= dt;
      p.vy += p.grav * dt;
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }
  draw(g, ox = 0, oy = 0) {
    for (const p of this.list) {
      g.globalAlpha = Math.min(1, (p.life / p.max) * 1.6);
      g.fillStyle = p.color;
      const s = p.size;
      g.fillRect(Math.round(p.x - ox - s / 2), Math.round(p.y - oy - s / 2), s, s);
    }
    g.globalAlpha = 1;
  }
}

// Remembers which networked events were already shown.
export class Seen {
  constructor() {
    this.ids = new Set();
    this.order = [];
  }
  fresh(id) {
    if (this.ids.has(id)) return false;
    this.ids.add(id);
    this.order.push(id);
    if (this.order.length > 400) this.ids.delete(this.order.shift());
    return true;
  }
  clear() {
    this.ids.clear();
    this.order = [];
  }
}
