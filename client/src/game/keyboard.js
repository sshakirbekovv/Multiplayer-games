// Keyboard state by physical key code (works with any layout, e.g. ЙЦУКЕН).
import { BTN } from '@shared/input.js';

const down = new Set();
const tapped = new Set(); // pressed since the last frame, even if already released
let touchBits = 0;

function onKey(e, isDown) {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
  if (isDown) {
    down.add(e.code);
    tapped.add(e.code);
  } else down.delete(e.code);
  if (gameActive && GAME_KEYS.has(e.code)) e.preventDefault();
}

let gameActive = false;
export function setGameActive(v) {
  gameActive = v;
  if (!v) {
    down.clear();
    tapped.clear();
  }
}

// Call once per frame after every local player's bits were read.
export function endFrame() {
  tapped.clear();
}

const GAME_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'KeyJ', 'KeyK', 'KeyL', 'KeyZ', 'KeyX', 'KeyC', 'KeyF', 'KeyG', 'KeyH', 'Comma', 'Period', 'Slash',
  'ShiftLeft', 'ShiftRight', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'KeyI', 'KeyV', 'KeyR', 'KeyM', 'KeyE', 'ControlLeft', 'ControlRight',
]);

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));
  window.addEventListener('blur', () => down.clear());
}

const any = (...codes) => codes.some((c) => down.has(c) || tapped.has(c));

// Schemes:
//  solo  — WASD or arrows; J/K/L/I or Z/X/C/V for actions; Space jumps (duel) / nitro (race)
//  left  — hot-seat player 1: WASD + F/G/H, R = ultimate
//  right — hot-seat player 2: arrows + , . /  (or Numpad 1/2/3), M or Numpad 4 = ultimate
export function readBits(scheme, game) {
  let b = 0;
  if (scheme === 'solo') {
    if (any('KeyA', 'ArrowLeft')) b |= BTN.LEFT;
    if (any('KeyD', 'ArrowRight')) b |= BTN.RIGHT;
    if (any('KeyW', 'ArrowUp')) b |= BTN.UP;
    if (any('KeyS', 'ArrowDown')) b |= BTN.DOWN;
    if (game !== 'race') {
      if (any('Space')) b |= BTN.UP;
      if (any('KeyJ', 'KeyZ')) b |= BTN.A1;
      if (any('KeyK', 'KeyX')) b |= BTN.A2;
      if (any('KeyL', 'KeyC')) b |= BTN.A3;
      if (any('KeyI', 'KeyV')) b |= BTN.A4;
    } else {
      if (any('Space', 'ShiftLeft', 'ShiftRight', 'KeyJ', 'KeyZ')) b |= BTN.A1;
      if (any('KeyE', 'KeyK', 'KeyX', 'ControlLeft', 'ControlRight')) b |= BTN.A2; // race item
    }
    b |= touchBits;
  } else if (scheme === 'left') {
    if (any('KeyA')) b |= BTN.LEFT;
    if (any('KeyD')) b |= BTN.RIGHT;
    if (any('KeyW')) b |= BTN.UP;
    if (any('KeyS')) b |= BTN.DOWN;
    if (any('KeyF')) b |= BTN.A1;
    if (any('KeyG')) b |= BTN.A2;
    if (any('KeyH')) b |= BTN.A3;
    if (game !== 'race' && any('KeyR')) b |= BTN.A4;
    if (game === 'race' && any('ShiftLeft')) b |= BTN.A1;
  } else if (scheme === 'right') {
    if (any('ArrowLeft')) b |= BTN.LEFT;
    if (any('ArrowRight')) b |= BTN.RIGHT;
    if (any('ArrowUp')) b |= BTN.UP;
    if (any('ArrowDown')) b |= BTN.DOWN;
    if (any('Comma', 'Numpad1')) b |= BTN.A1;
    if (any('Period', 'Numpad2')) b |= BTN.A2;
    if (any('Slash', 'Numpad3')) b |= BTN.A3;
    if (game !== 'race' && any('KeyM', 'Numpad4')) b |= BTN.A4;
    if (game === 'race' && any('ShiftRight')) b |= BTN.A1;
  }
  return b;
}

export function setTouchBits(bits) {
  touchBits = bits;
}
