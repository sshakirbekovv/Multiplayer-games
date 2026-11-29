// On-screen controls for phones, laid over the sides of the game like in
// mobile games. Left thumb: arrow d-pad in the duel, a floating joystick in
// the race (it appears where the thumb lands). Right thumb: round icon
// buttons that show when a move is ready. A finger can slide from button to
// button without lifting.
import { useEffect, useRef, useState } from 'react';
import { BTN } from '@shared/input.js';
import { MOVES, ULT_MAX, ST } from '@shared/duel.js';
import { HERO_MOVES } from '@shared/heroes.js';
import { setTouchBits } from './keyboard.js';
import { FIGHTER_COLORS } from './sprites.js';

// ---------- icons (24×24, drawn in currentColor) ----------
const burst = (() => {
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    const r = i % 2 ? 4.4 : 10.5;
    pts.push(`${(12 + Math.cos(a) * r).toFixed(1)},${(12 + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
})();

const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round' };
const ICONS = {
  fire: <path d="M12 2c2 4 6.2 6 6.2 11.2a6.2 6.2 0 0 1-12.4 0c0-3 1.6-4.9 3.1-6.1 0 2 .9 3.4 2.3 3.9C10.4 7.7 10.7 4.6 12 2z" />,
  water: <path d="M12 2.5c3.8 4.9 6.6 8.2 6.6 11.8a6.6 6.6 0 0 1-13.2 0c0-3.6 2.8-6.9 6.6-11.8z" />,
  earth: <path d="M5 19 3 12.5 7.2 6.3 14 4.8l5.8 4.1 1.2 7.2-4.3 2.9z" />,
  air: (
    <g {...STROKE} strokeWidth={2.3}>
      <path d="M3 8.5h10.5a2.6 2.6 0 1 0-2.6-2.6" />
      <path d="M3 12.5h15a3 3 0 1 1-3 3" />
      <path d="M3 16.5h6" />
    </g>
  ),
  orb: (
    <g>
      <circle cx="14" cy="12" r="5.5" />
      <path {...STROKE} strokeWidth={2.2} d="M2.5 9h4M1.5 12h4M2.5 15h4" />
    </g>
  ),
  jump: (
    <g {...STROKE}>
      <path d="M6 12.5 12 6.5l6 6" />
      <path d="M6 18.5l6-6 6 6" />
    </g>
  ),
  super: <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />,
  shield: <path d="M12 2.3 19.6 5.4v5.8c0 4.9-3.2 8.9-7.6 10.5-4.4-1.6-7.6-5.6-7.6-10.5V5.4z" />,
  ult: <polygon points={burst} />,
  gas: <path d="M12 2.5 20.5 12H15v9.5H9V12H3.5z" />,
  brake: <path d="M12 21.5 3.5 12H9V2.5h6V12h5.5z" />,
  nitro: <path d="M13.8 1.8 4.5 13.6h6.3L9.4 22.2l10.1-12h-6.4z" />,
  // Hero classes' basic attacks
  warrior: <path d="M19.5 2.5 21.5 4.5 11 15l-2-2zM7 13.5l3.5 3.5-1.6 1.6-1.2-1.2-3 3-1.3-1.3 3-3-1.2-1.2z" />,
  mage: (
    <g>
      <circle cx="16" cy="8" r="4.4" />
      <path d="M13.4 11.6 4.4 20.6 3 19.2l9-9z" />
    </g>
  ),
  archer: (
    <g {...STROKE} strokeWidth={2.2}>
      <path d="M7 3c7 3 7 15 0 18M7 3v18" />
      <path d="M3.5 12h16M16.5 9l3 3-3 3" />
    </g>
  ),
  assassin: <path d="M20.5 3.5 19 9 11.5 16.5 7.5 12.5 15 5zM7 13.5l3.5 3.5-1.5 1.5-1.3-1.3L5 19.9 4.1 19l2.7-2.7L5.5 15z" />,
  up: <path d="M12 5.5 20 17.5H4z" />,
  down: <path d="M12 18.5 4 6.5h16z" />,
  left: <path d="M5.5 12 17.5 4v16z" />,
  right: <path d="M18.5 12 6.5 20V4z" />,
};

function Icon({ name }) {
  return (
    <svg className="tb-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {ICONS[name] || ICONS.orb}
    </svg>
  );
}

// Charge ring around a button (0..1).
function Ring({ frac }) {
  return (
    <svg className="tb-ring" viewBox="0 0 100 100" aria-hidden="true">
      <circle className="tb-ring-bg" cx="50" cy="50" r="46" />
      <circle className="tb-ring-fg" cx="50" cy="50" r="46" pathLength="100" strokeDasharray={`${Math.max(0, Math.min(1, frac)) * 100} 100`} />
    </svg>
  );
}

// Duel d-pad under the left thumb (slots .dp-* in styles.css).
const DPAD = [
  { key: 'up', bit: BTN.UP, icon: 'up', pos: 'u', name: 'Прыжок' },
  { key: 'left', bit: BTN.LEFT, icon: 'left', pos: 'l', name: 'Влево' },
  { key: 'right', bit: BTN.RIGHT, icon: 'right', pos: 'r', name: 'Вправо' },
  { key: 'down', bit: BTN.DOWN, icon: 'down', pos: 'd', name: 'Спрыгнуть' },
];

// Right-thumb buttons; `pos` names a slot in the CSS (see .tb-* in styles.css).
const BUTTONS = {
  duel: [
    { key: 'atk', bit: BTN.A1, icon: 'attack', pos: 'main', name: 'Удар' },
    { key: 'jump', bit: BTN.UP, icon: 'jump', pos: 'b', name: 'Прыжок' },
    { key: 'shield', bit: BTN.A3, icon: 'shield', pos: 'c', name: 'Щит' },
    { key: 'super', bit: BTN.A2, icon: 'super', pos: 'd', name: 'Супер', ring: 'sup' },
    { key: 'ult', bit: BTN.A4, icon: 'ult', pos: 'e', name: 'Ульта', ring: 'ult' },
  ],
  race: [
    { key: 'gas', bit: BTN.UP, icon: 'gas', pos: 'main', name: 'Газ' },
    { key: 'brake', bit: BTN.DOWN, icon: 'brake', pos: 'b', name: 'Тормоз' },
    { key: 'nitro', bit: BTN.A1, icon: 'nitro', pos: 'd', name: 'Нитро', ring: 'nitro' },
  ],
};

// Race joystick: sideways deflection (-1..1) steers.
function stickBits(x) {
  let b = 0;
  if (x < -0.22) b |= BTN.LEFT;
  if (x > 0.22) b |= BTN.RIGHT;
  return b;
}

// Which button is under the finger: the nearest one whose circle (a bit
// enlarged, so small misses still count) contains the point.
function buttonAt(root, x, y) {
  if (!root) return null;
  let best = null;
  let bestD = Infinity;
  for (const el of root.querySelectorAll('[data-tk]')) {
    const r = el.getBoundingClientRect();
    const d = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2);
    if (d <= (r.width / 2) * 1.3 && d < bestD) {
      bestD = d;
      best = el.dataset.tk;
    }
  }
  return best;
}

// What the buttons should show for the local player, from the last snapshot.
function readStatus(game, snap, selfId) {
  if (!snap) return null;
  if (game === 'race') {
    const me = snap.cs && snap.cs.find((c) => c.id === selfId);
    return me ? { nitro: Math.round(me.ni / 5) / 20 } : null;
  }
  const me = snap.ps && snap.ps.find((p) => p.id === selfId);
  if (!me || me.st === ST.KO) return null;
  const M = MOVES[me.el] || HERO_MOVES[me.el];
  const cd = me.c2 > 0 ? 1 - me.c2 / M.a2.cd : 1;
  const sup = Math.min(cd, me.chi / M.a2.chi, 1);
  return {
    el: me.el,
    atk: me.chi >= M.a1.chi,
    shield: me.chi > 3,
    sup: Math.round(sup * 20) / 20,
    ult: Math.round(((me.u || 0) / ULT_MAX) * 20) / 20,
  };
}

const buzz = (ms = 8) => {
  if (navigator.vibrate) navigator.vibrate(ms);
};

export default function TouchControls({ game, snapRef, selfId }) {
  const buttons = BUTTONS[game] || BUTTONS.duel;
  const dpad = game !== 'race';
  const bitOf = useRef(new Map());
  bitOf.current = new Map([...(dpad ? DPAD : []), ...buttons].map((b) => [b.key, b.bit]));
  const pressed = useRef(new Map()); // pointerId -> button key
  const stick = useRef({ id: null, cx: 0, cy: 0, x: 0, y: 0, r: 40 });
  const [down, setDown] = useState(() => new Set());
  const [status, setStatus] = useState(null);
  const zone = useRef(null);
  const base = useRef(null);
  const knob = useRef(null);

  useEffect(() => () => setTouchBits(0), []);

  // Cooldown / charge display, a few times a second is plenty.
  useEffect(() => {
    if (!snapRef) return undefined;
    let prev = '';
    let wasReady = false;
    const t = setInterval(() => {
      const st = readStatus(game, snapRef.current, selfId);
      const key = JSON.stringify(st);
      if (key === prev) return;
      prev = key;
      setStatus(st);
      const ready = !!st && st.ult >= 1;
      if (ready && !wasReady) buzz([18, 60, 18]);
      wasReady = ready;
    }, 120);
    return () => clearInterval(t);
  }, [game, snapRef, selfId]);

  const sync = () => {
    const s = stick.current;
    let bits = s.id != null ? stickBits(s.x) : 0;
    const keys = new Set();
    for (const k of pressed.current.values()) {
      if (!k) continue;
      keys.add(k);
      bits |= bitOf.current.get(k) || 0;
    }
    setTouchBits(bits);
    setDown((old) => (old.size === keys.size && [...keys].every((k) => old.has(k)) ? old : keys));
  };

  const capture = (e) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId); // keep getting moves while sliding
    } catch {
      /* pointer already gone */
    }
  };

  // ---------- joystick ----------
  const drawStick = () => {
    const s = stick.current;
    const b = base.current;
    const k = knob.current;
    if (!b || !k) return;
    if (s.id == null) {
      b.classList.remove('active');
      b.style.left = '';
      b.style.top = '';
      k.style.transform = '';
      return;
    }
    b.classList.add('active');
    b.style.left = `${s.cx}px`;
    b.style.top = `${s.cy}px`;
    k.style.transform = `translate(${s.x * s.r}px, ${s.y * s.r}px)`;
  };
  const moveStick = (e) => {
    const s = stick.current;
    const z = zone.current.getBoundingClientRect();
    let dx = e.clientX - z.left - s.cx;
    let dy = e.clientY - z.top - s.cy;
    const d = Math.hypot(dx, dy);
    if (d > s.r) {
      // Past the edge the base follows the thumb, so turning back is quick.
      const pull = (d - s.r) / d;
      s.cx += dx * pull;
      s.cy += dy * pull;
      dx -= dx * pull;
      dy -= dy * pull;
    }
    s.x = dx / s.r;
    s.y = dy / s.r;
  };
  const stickEvents = {
    onPointerDown: (e) => {
      const s = stick.current;
      if (s.id != null) return;
      e.preventDefault();
      capture(e);
      const z = zone.current.getBoundingClientRect();
      s.id = e.pointerId;
      s.r = (base.current ? base.current.offsetWidth : 100) * 0.4;
      s.cx = e.clientX - z.left;
      s.cy = e.clientY - z.top;
      s.x = 0;
      s.y = 0;
      drawStick();
      sync();
    },
    onPointerMove: (e) => {
      if (e.pointerId !== stick.current.id) return;
      const before = stickBits(stick.current.x);
      moveStick(e);
      drawStick();
      if (stickBits(stick.current.x) !== before) sync();
    },
    onPointerUp: (e) => {
      if (e.pointerId !== stick.current.id) return;
      stick.current.id = null;
      drawStick();
      sync();
    },
    onContextMenu: (e) => e.preventDefault(),
  };
  stickEvents.onPointerCancel = stickEvents.onPointerUp;

  // ---------- buttons (d-pad and right cluster alike) ----------
  const btnEvents = {
    onPointerDown: (e) => {
      const k = buttonAt(e.currentTarget, e.clientX, e.clientY);
      if (!k) return;
      e.preventDefault();
      capture(e);
      pressed.current.set(e.pointerId, k);
      buzz();
      sync();
    },
    onPointerMove: (e) => {
      if (!pressed.current.has(e.pointerId)) return;
      const k = buttonAt(e.currentTarget, e.clientX, e.clientY);
      if (k === pressed.current.get(e.pointerId)) return;
      pressed.current.set(e.pointerId, k);
      if (k) buzz();
      sync();
    },
    onPointerUp: (e) => {
      if (!pressed.current.delete(e.pointerId)) return;
      sync();
    },
    onContextMenu: (e) => e.preventDefault(),
  };
  btnEvents.onPointerCancel = btnEvents.onPointerUp;

  const st = status || {};
  const btn = (b) => {
    const cls = ['touch-btn', `tb-${b.pos}`, `tb-${b.key}`];
    if (down.has(b.key)) cls.push('on');
    let frac = null;
    let style;
    if (b.key === 'atk') {
      if (status && !st.atk) cls.push('dim');
      if (st.el && FIGHTER_COLORS[st.el]) style = { '--tint': FIGHTER_COLORS[st.el].main };
    }
    if (b.key === 'shield' && status && !st.shield) cls.push('dim');
    if (b.ring && status) {
      frac = st[b.ring] ?? 0;
      if (frac >= 1) cls.push('ready');
      else if (b.ring !== 'nitro') cls.push('charging');
    }
    return (
      <span key={b.key} data-tk={b.key} className={cls.join(' ')} style={style} aria-label={b.name}>
        <Icon name={b.icon === 'attack' ? st.el || 'orb' : b.icon} />
        {frac != null && <Ring frac={frac} />}
      </span>
    );
  };

  const arrow = (b) => (
    <span key={b.key} data-tk={b.key} className={`touch-btn dpad-btn dp-${b.pos}${down.has(b.key) ? ' on' : ''}`} aria-label={b.name}>
      <Icon name={b.icon} />
    </span>
  );

  return (
    <div className={`touch touch-${game}`} aria-hidden="true">
      {dpad ? (
        <div className="touch-cluster touch-dpad" {...btnEvents}>
          {DPAD.map(arrow)}
        </div>
      ) : (
        <div ref={zone} className="touch-stick-zone" {...stickEvents}>
          <div ref={base} className="stick-base">
            <div ref={knob} className="stick-knob" />
          </div>
        </div>
      )}
      <div className="touch-cluster touch-right" {...btnEvents}>
        {buttons.map(btn)}
      </div>
    </div>
  );
}
