// On-screen controls for phones, laid over the sides of the game like in
// mobile games: a d-pad under the left thumb, an action cluster under the
// right one. A finger can slide from button to button without lifting.
import { useEffect, useRef, useState } from 'react';
import { BTN } from '@shared/input.js';
import { setTouchBits } from './keyboard.js';

// `pos` names a slot in the CSS (see .tb-* in styles.css).
const LAYOUTS = {
  duel: {
    left: [
      { bit: BTN.UP, label: '▲', pos: 'u', name: 'Прыжок' },
      { bit: BTN.LEFT, label: '◀', pos: 'l', name: 'Влево' },
      { bit: BTN.RIGHT, label: '▶', pos: 'r', name: 'Вправо' },
      { bit: BTN.DOWN, label: '▼', pos: 'd', name: 'Спрыгнуть' },
    ],
    right: [
      { bit: BTN.A1, label: 'Удар', pos: 'main' },
      { bit: BTN.UP, label: 'Прыжок', pos: 'b' },
      { bit: BTN.A2, label: 'Супер', pos: 'c' },
      { bit: BTN.A3, label: 'Щит', pos: 'd2' },
      { bit: BTN.A4, label: 'Ульта', pos: 'e', ult: true },
    ],
  },
  race: {
    left: [
      { bit: BTN.LEFT, label: '◀', pos: 'sl', name: 'Руль влево' },
      { bit: BTN.RIGHT, label: '▶', pos: 'sr', name: 'Руль вправо' },
    ],
    right: [
      { bit: BTN.UP, label: 'Газ', pos: 'main' },
      { bit: BTN.DOWN, label: 'Тормоз', pos: 'b' },
      { bit: BTN.A1, label: 'Нитро', pos: 'c' },
    ],
  },
};

// Which button is under the finger. Buttons ignore pointer events (the
// cluster tracks fingers so they can slide), so hit-test by their boxes;
// a few pixels of slack make the small buttons easier to hit.
function buttonAt(root, x, y) {
  if (!root) return null;
  let best = null;
  let bestD = Infinity;
  for (const el of root.querySelectorAll('[data-tk]')) {
    const r = el.getBoundingClientRect();
    const pad = 6;
    if (x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad) continue;
    const d = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2);
    if (d < bestD) {
      bestD = d;
      best = el.dataset.tk;
    }
  }
  return best;
}

export default function TouchControls({ game }) {
  const L = LAYOUTS[game] || LAYOUTS.duel;
  const all = useRef(new Map()); // key -> bit
  const active = useRef(new Map()); // pointerId -> key
  const [down, setDown] = useState(() => new Set());
  const root = useRef(null);

  all.current = new Map([...L.left.map((b) => [`l-${b.pos}`, b.bit]), ...L.right.map((b) => [`r-${b.pos}`, b.bit])]);

  useEffect(() => () => setTouchBits(0), []);

  const sync = () => {
    let bits = 0;
    const keys = new Set();
    for (const k of active.current.values()) {
      if (!k) continue;
      keys.add(k);
      bits |= all.current.get(k) || 0;
    }
    setTouchBits(bits);
    setDown(keys);
  };
  const buzz = () => {
    if (navigator.vibrate) navigator.vibrate(8);
  };

  const pad = {
    onPointerDown: (e) => {
      const k = buttonAt(root.current, e.clientX, e.clientY);
      if (!k) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId); // keep getting moves while sliding
      } catch {
        /* pointer already gone */
      }
      active.current.set(e.pointerId, k);
      buzz();
      sync();
    },
    onPointerMove: (e) => {
      if (!active.current.has(e.pointerId)) return;
      const k = buttonAt(root.current, e.clientX, e.clientY);
      if (k === active.current.get(e.pointerId)) return;
      active.current.set(e.pointerId, k);
      if (k) buzz();
      sync();
    },
    onPointerUp: (e) => {
      if (!active.current.delete(e.pointerId)) return;
      sync();
    },
    onPointerCancel: (e) => {
      if (!active.current.delete(e.pointerId)) return;
      sync();
    },
    onContextMenu: (e) => e.preventDefault(),
  };

  const btn = (side) => (b) => {
    const k = `${side}-${b.pos}`;
    return (
      <span key={k} data-tk={k} className={`touch-btn tb-${b.pos}${b.ult ? ' tb-ult' : ''}${down.has(k) ? ' on' : ''}`} aria-label={b.name || b.label}>
        {b.label}
      </span>
    );
  };

  return (
    <div ref={root} className={`touch touch-${game}`} aria-hidden="true">
      <div className="touch-cluster touch-left" {...pad}>
        {L.left.map(btn('l'))}
      </div>
      <div className="touch-cluster touch-right" {...pad}>
        {L.right.map(btn('r'))}
      </div>
    </div>
  );
}
