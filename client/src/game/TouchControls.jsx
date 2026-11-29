// On-screen controls for phones. Fights: two columns beside the arena (the
// game fits between them, so thumbs never cover a fighter): a joystick pad on
// the left whose centre is wherever the thumb lands (up jumps, sideways runs,
// up-sideways jumps on the run), round icon buttons on the right.
// Race: the car accelerates by itself, two big arrows steer, the right thumb
// has the item, nitro and brake. A finger can slide from button to button.
import { useEffect, useRef, useState } from 'react';
import { BTN } from '@shared/input.js';
import { MOVES, ULT_MAX, ST } from '@shared/duel.js';
import { HERO_MOVES } from '@shared/heroes.js';
import { ITEM_KINDS } from '@shared/race.js';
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
  // Race items
  rocket: <path d="M20.6 3.4c-4.7.1-8.5 2.2-11 5.6l-3.3-.2-3 3 3.9 1.1 3.5 3.5 1.1 3.9 3-3-.2-3.3c3.4-2.5 5.5-6.3 5.6-11zM6.2 15.9 3.4 20.6l4.7-2.8z" />,
  oil: <path d="M12 3c3.6 4.6 6.2 7.7 6.2 11a6.2 6.2 0 0 1-12.4 0C5.8 10.7 8.4 7.6 12 3z" />,
  turbo: <path d="M3.5 5.5 11 12l-7.5 6.5zM12 5.5l7.5 6.5-7.5 6.5z" />,
  empty: (
    <g {...STROKE} strokeWidth={2.4}>
      <path d="M8.8 9a3.3 3.3 0 1 1 4.6 3c-.9.4-1.4 1.1-1.4 2.1v.6" />
      <path d="M12 18.6v.2" />
    </g>
  ),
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

// Width of each control column beside the arena, in CSS px (keep in sync
// with --col in styles.css). GameCanvas leaves this much room on each side.
export function touchColumn(viewportW) {
  return Math.max(110, Math.min(170, viewportW * 0.18));
}

// Right-thumb buttons; `pos` names a slot in the CSS (see .tb-* in styles.css).
// Fighting games: a big attack button in the corner, super and block around
// it, the ultimate apart and filling up as it charges. Jump is on the pad.
const BUTTONS = {
  fight: [
    { key: 'atk', bit: BTN.A1, icon: 'attack', pos: 'atk', name: 'Удар' },
    { key: 'super', bit: BTN.A2, icon: 'super', pos: 'sup', name: 'Супер', ring: 'sup' },
    { key: 'shield', bit: BTN.A3, icon: 'shield', pos: 'blk', name: 'Блок' },
    { key: 'ult', bit: BTN.A4, icon: 'ult', pos: 'ult', name: 'Ульта', ring: 'ult', fill: true },
  ],
  // Race: gas is automatic, so the right thumb has the item, nitro and brake.
  race: [
    { key: 'item', bit: BTN.A2, icon: 'item', pos: 'main', name: 'Предмет' },
    { key: 'nitro', bit: BTN.A1, icon: 'nitro', pos: 'b', name: 'Нитро', ring: 'nitro' },
    { key: 'brake', bit: BTN.DOWN, icon: 'brake', pos: 'd', name: 'Тормоз' },
  ],
};
// Race steering: two big arrows under the left thumb.
const STEER = [
  { key: 'sl', bit: BTN.LEFT, icon: 'left', pos: 'sl', name: 'Влево' },
  { key: 'sr', bit: BTN.RIGHT, icon: 'right', pos: 'sr', name: 'Вправо' },
];

// Fight pad: 8 directions from the thumb's offset to the pad's centre. A
// short push is enough; up counts from 30° above level, so a flat run never
// jumps but up-right / up-left jump on the run. Down needs a clearer push, so
// running doesn't drop you through a platform by accident.
function padBits(dx, dy, radius) {
  const len = Math.hypot(dx, dy);
  if (len < radius * 0.2) return 0;
  const nx = dx / len;
  const ny = dy / len;
  let b = 0;
  if (nx < -0.38) b |= BTN.LEFT;
  if (nx > 0.38) b |= BTN.RIGHT;
  if (ny < -0.5) b |= BTN.UP;
  if (ny > 0.65) b |= BTN.DOWN;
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
    return me ? { nitro: Math.round(me.ni / 5) / 20, item: ITEM_KINDS[me.it] || '' } : null;
  }
  const me = snap.ps && snap.ps.find((p) => p.id === selfId);
  const M = me && (MOVES[me.el] || HERO_MOVES[me.el]);
  if (!M) return null;
  // Knocked out: keep the icons, grey everything until the next round.
  if (me.st === ST.KO) return { el: me.el, ko: true, sup: 0, ult: Math.round(((me.u || 0) / ULT_MAX) * 20) / 20 };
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

const PAD_ARROWS = [
  ['up', BTN.UP],
  ['left', BTN.LEFT],
  ['right', BTN.RIGHT],
  ['down', BTN.DOWN],
];

export default function TouchControls({ game, snapRef, selfId }) {
  const race = game === 'race';
  const buttons = race ? BUTTONS.race : BUTTONS.fight;
  const bitOf = useRef(new Map());
  bitOf.current = new Map([...(race ? STEER : []), ...buttons].map((b) => [b.key, b.bit]));
  const pressed = useRef(new Map()); // pointerId -> button key
  const pad = useRef({ id: null, bits: 0, cx: 0, cy: 0, r: 50, upY: 0, pulse: false }); // fight pad
  const [down, setDown] = useState(() => new Set());
  const [padOn, setPadOn] = useState(0);
  const [status, setStatus] = useState(null);
  const padZone = useRef(null);
  const padRing = useRef(null);
  const padKnob = useRef(null);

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
    let bits = race ? 0 : pad.current.pulse ? pad.current.bits & ~BTN.UP : pad.current.bits;
    const keys = new Set();
    for (const k of pressed.current.values()) {
      if (!k) continue;
      keys.add(k);
      bits |= bitOf.current.get(k) || 0;
    }
    // Race: the gas is held for you unless you brake.
    if (race && !(bits & BTN.DOWN)) bits |= BTN.UP;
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

  // ---------- fight pad (centre where the thumb lands, 8 directions) ----------
  const placePad = () => {
    const ring = padRing.current;
    if (!ring) return;
    ring.style.left = `${pad.current.cx}px`;
    ring.style.top = `${pad.current.cy}px`;
  };
  const movePad = (e) => {
    const P = pad.current;
    const z = padZone.current.getBoundingClientRect();
    let dx = e.clientX - z.left - P.cx;
    let dy = e.clientY - z.top - P.cy;
    const len = Math.hypot(dx, dy);
    if (len > P.r) {
      // Past the rim the pad follows the thumb, so turning back is instant.
      const pull = (len - P.r) / len;
      P.cx += dx * pull;
      P.cy += dy * pull;
      dx -= dx * pull;
      dy -= dy * pull;
      placePad();
    }
    const bits = padBits(dx, dy, P.r);
    // The knob follows the thumb, held inside the ring.
    const l2 = Math.hypot(dx, dy);
    const max = P.r * 0.62;
    const k = l2 > max ? max / l2 : 1;
    if (padKnob.current) padKnob.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    // Already holding up and pushing further up: jump again (double jump).
    if (bits & BTN.UP && P.bits & BTN.UP && dy < P.upY - P.r * 0.35 && !P.pulse) {
      P.pulse = true;
      sync();
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          P.pulse = false;
          sync();
        }),
      );
      P.upY = dy;
    }
    if (bits & BTN.UP && !(P.bits & BTN.UP)) P.upY = dy;
    if (bits !== P.bits) {
      if (bits & ~P.bits) buzz(6);
      P.bits = bits;
      setPadOn(bits);
      sync();
    }
  };
  const padEvents = {
    onPointerDown: (e) => {
      const P = pad.current;
      if (P.id != null) return;
      e.preventDefault();
      capture(e);
      const z = padZone.current.getBoundingClientRect();
      const ring = padRing.current;
      P.id = e.pointerId;
      P.r = (ring ? ring.offsetWidth : 120) / 2;
      // The pad jumps under the thumb: touching never presses a direction.
      P.cx = e.clientX - z.left;
      P.cy = e.clientY - z.top;
      P.upY = 0;
      if (ring) ring.classList.add('active');
      placePad();
      movePad(e);
    },
    onPointerMove: (e) => {
      if (e.pointerId === pad.current.id) movePad(e);
    },
    onPointerUp: (e) => {
      const P = pad.current;
      if (e.pointerId !== P.id) return;
      P.id = null;
      P.bits = 0;
      P.pulse = false;
      setPadOn(0);
      const ring = padRing.current;
      if (ring) {
        ring.classList.remove('active');
        ring.style.left = '';
        ring.style.top = '';
      }
      if (padKnob.current) padKnob.current.style.transform = '';
      sync();
    },
    onContextMenu: (e) => e.preventDefault(),
  };
  padEvents.onPointerCancel = padEvents.onPointerUp;

  // ---------- buttons ----------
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
    if (st.ko) cls.push('dim');
    let frac = null;
    let style;
    if (b.key === 'atk') {
      if (status && !st.atk) cls.push('dim');
      if (st.el && FIGHTER_COLORS[st.el]) style = { '--tint': FIGHTER_COLORS[st.el].main };
    }
    if (b.key === 'shield' && status && !st.shield) cls.push('dim');
    if (b.key === 'item') cls.push(st.item ? 'ready' : 'dim');
    if (b.ring && status) {
      frac = st[b.ring] ?? 0;
      if (frac >= 1) cls.push('ready');
      else if (b.ring !== 'nitro') cls.push('charging');
    }
    return (
      <span key={b.key} data-tk={b.key} className={cls.join(' ')} style={style} aria-label={b.name}>
        {b.fill && (
          <span className="tb-fill" aria-hidden="true">
            <span style={{ height: `${Math.round((frac ?? 0) * 100)}%` }} />
          </span>
        )}
        <Icon name={b.icon === 'attack' ? st.el || 'orb' : b.icon === 'item' ? st.item || 'empty' : b.icon} />
        {frac != null && <Ring frac={frac} />}
      </span>
    );
  };

  return (
    <div className={`touch ${race ? 'touch-race' : 'touch-fight'}`} aria-hidden="true">
      {race ? (
        <div className="touch-cluster touch-steer" {...btnEvents}>
          {STEER.map((b) => (
            <span key={b.key} data-tk={b.key} className={`touch-btn steer-btn tb-${b.pos}${down.has(b.key) ? ' on' : ''}`} aria-label={b.name}>
              <Icon name={b.icon} />
            </span>
          ))}
        </div>
      ) : (
        <div ref={padZone} className="touch-pad-zone" {...padEvents}>
          <div ref={padRing} className="pad">
            {PAD_ARROWS.map(([dir, bit]) => (
              <span key={dir} className={`pad-arrow pad-${dir}${padOn & bit ? ' on' : ''}`}>
                <Icon name={dir} />
              </span>
            ))}
            <div ref={padKnob} className="pad-knob" />
          </div>
        </div>
      )}
      <div className="touch-cluster touch-right" {...btnEvents}>
        {buttons.map(btn)}
      </div>
    </div>
  );
}
