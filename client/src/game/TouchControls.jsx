import { useEffect, useRef } from 'react';
import { BTN } from '@shared/input.js';
import { setTouchBits } from './keyboard.js';

const LAYOUTS = {
  duel: {
    left: [
      { bit: BTN.LEFT, label: '◀' },
      { bit: BTN.RIGHT, label: '▶' },
      { bit: BTN.DOWN, label: '▼' },
    ],
    right: [
      { bit: BTN.A4, label: 'Ульта' },
      { bit: BTN.A3, label: 'Щит' },
      { bit: BTN.A2, label: 'Супер' },
      { bit: BTN.A1, label: 'Удар' },
      { bit: BTN.UP, label: 'Прыжок' },
    ],
  },
  race: {
    left: [
      { bit: BTN.LEFT, label: '◀' },
      { bit: BTN.RIGHT, label: '▶' },
    ],
    right: [
      { bit: BTN.A1, label: 'Нитро' },
      { bit: BTN.DOWN, label: 'Тормоз' },
      { bit: BTN.UP, label: 'Газ' },
    ],
  },
};

export default function TouchControls({ game, children }) {
  const active = useRef(new Map());
  useEffect(() => () => setTouchBits(0), []);

  const recompute = () => {
    let b = 0;
    for (const bit of active.current.values()) b |= bit;
    setTouchBits(b);
  };
  const handlers = (bit) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      active.current.set(e.pointerId, bit);
      recompute();
    },
    onPointerUp: (e) => {
      active.current.delete(e.pointerId);
      recompute();
    },
    onPointerCancel: (e) => {
      active.current.delete(e.pointerId);
      recompute();
    },
  });
  const L = LAYOUTS[game] || LAYOUTS.duel;
  return (
    <div className="touch">
      <div className="touch-pad" aria-hidden="true">
        {L.left.map((b) => (
          <button key={b.label} type="button" className="touch-btn" {...handlers(b.bit)}>
            {b.label}
          </button>
        ))}
      </div>
      <div className="touch-mid">{children}</div>
      <div className="touch-pad touch-actions" aria-hidden="true">
        {L.right.map((b) => (
          <button key={b.label} type="button" className="touch-btn" {...handlers(b.bit)}>
            {b.label}
          </button>
        ))}
      </div>
    </div>
  );
}
