// Crisp text drawn on the full-resolution display canvas, positioned in
// low-res world units so it lines up with the pixel art underneath.
export const PIXEL_FONT = '"Press Start 2P", "Courier New", monospace';

export class Hud {
  constructor(g, S, ox, oy) {
    this.g = g;
    this.S = S;
    this.ox = ox;
    this.oy = oy;
  }
  X(x) {
    return this.ox + x * this.S;
  }
  Y(y) {
    return this.oy + y * this.S;
  }
  text(str, x, y, { size = 6, color = '#f4ead7', align = 'left', baseline = 'top', shadow = '#120d24', alpha = 1 } = {}) {
    const g = this.g;
    const px = Math.max(8, Math.round(size * this.S));
    g.save();
    g.globalAlpha = alpha;
    g.font = `${px}px ${PIXEL_FONT}`;
    g.textAlign = align;
    g.textBaseline = baseline;
    const X = Math.round(this.X(x));
    const Y = Math.round(this.Y(y));
    if (shadow) {
      g.fillStyle = shadow;
      const o = Math.max(1, Math.round(px / 8));
      g.fillText(str, X + o, Y + o);
    }
    g.fillStyle = color;
    g.fillText(str, X, Y);
    g.restore();
  }
}
