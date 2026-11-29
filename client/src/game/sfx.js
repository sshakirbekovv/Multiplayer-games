// Tiny synthesized 8-bit sound effects (WebAudio, no files).
let ctx = null;
let muted = false;
try {
  muted = localStorage.getItem('pa-muted') === '1';
} catch {
  /* storage unavailable */
}

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

if (typeof window !== 'undefined') {
  const unlock = () => ac();
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

export function isMuted() {
  return muted;
}
export function setMuted(v) {
  muted = v;
  try {
    localStorage.setItem('pa-muted', v ? '1' : '0');
  } catch {
    /* ignore */
  }
}

function tone(freq, dur, { type = 'square', vol = 0.06, slide = 0, delay = 0 } = {}) {
  const a = ac();
  if (!a || muted) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let noiseBuf = null;
function noise(dur, { vol = 0.08, freq = 1200, delay = 0 } = {}) {
  const a = ac();
  if (!a || muted) return;
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime + delay;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
  src.stop(t + dur);
}

const last = new Map();
export function play(name, variant = 0) {
  if (muted) return;
  const now = performance.now();
  if (now - (last.get(name) || 0) < 40) return;
  last.set(name, now);
  switch (name) {
    case 'shoot':
      if (variant === 0) noise(0.18, { vol: 0.05, freq: 900 });
      else if (variant === 1) tone(520, 0.12, { type: 'sine', vol: 0.07, slide: -260 });
      else if (variant === 2) tone(120, 0.16, { type: 'square', vol: 0.05, slide: -60 });
      else noise(0.14, { vol: 0.04, freq: 3000 });
      break;
    case 'cast':
      tone(220, 0.25, { type: 'sawtooth', vol: 0.04, slide: 440 });
      break;
    case 'hit':
      noise(0.12, { vol: 0.1, freq: 2000 });
      tone(160, 0.1, { vol: 0.05, slide: -80 });
      break;
    case 'block':
      tone(880, 0.08, { type: 'triangle', vol: 0.06 });
      break;
    case 'clash':
      noise(0.2, { vol: 0.07, freq: 4000 });
      break;
    case 'ko':
      tone(400, 0.6, { type: 'square', vol: 0.07, slide: -340 });
      break;
    case 'jump':
      tone(300, 0.1, { type: 'square', vol: 0.03, slide: 300 });
      break;
    case 'beep':
      tone(440, 0.15, { type: 'square', vol: 0.06 });
      break;
    case 'go':
      tone(880, 0.35, { type: 'square', vol: 0.07 });
      break;
    case 'boost':
      tone(200, 0.4, { type: 'sawtooth', vol: 0.04, slide: 600 });
      break;
    case 'bump':
      noise(0.1, { vol: 0.08, freq: 600 });
      break;
    case 'lap':
      tone(660, 0.1, { vol: 0.05 });
      tone(990, 0.15, { vol: 0.05, delay: 0.1 });
      break;
    case 'ult':
      // Rising chord + element colour on top.
      tone(160, 0.5, { type: 'sawtooth', vol: 0.05, slide: 500 });
      tone(320, 0.45, { type: 'square', vol: 0.03, slide: 640, delay: 0.05 });
      if (variant === 0) noise(0.5, { vol: 0.05, freq: 1200, delay: 0.1 });
      else if (variant === 1) noise(0.7, { vol: 0.05, freq: 700, delay: 0.1 });
      else if (variant === 2) tone(70, 0.6, { type: 'square', vol: 0.06, slide: -30, delay: 0.1 });
      else noise(0.7, { vol: 0.04, freq: 3500, delay: 0.1 });
      break;
    case 'boom':
      noise(0.35, { vol: 0.1, freq: 700 });
      tone(90, 0.3, { type: 'square', vol: 0.05, slide: -50 });
      break;
    case 'splash':
      noise(0.4, { vol: 0.08, freq: 1500 });
      break;
    case 'quake':
      tone(55, 0.35, { type: 'square', vol: 0.05, slide: -15 });
      noise(0.3, { vol: 0.05, freq: 300 });
      break;
    case 'heal':
      tone(880, 0.12, { type: 'sine', vol: 0.05 });
      tone(1320, 0.16, { type: 'sine', vol: 0.04, delay: 0.08 });
      break;
    case 'skin':
      noise(0.15, { vol: 0.08, freq: 500 });
      tone(200, 0.12, { type: 'triangle', vol: 0.05, slide: -100 });
      break;
    case 'wind':
      noise(0.6, { vol: 0.06, freq: 2500 });
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, { vol: 0.06, delay: i * 0.12 }));
      break;
    // Hero arena
    case 'slash':
      noise(0.14, { vol: 0.07, freq: 5000 });
      tone(700, 0.09, { type: 'triangle', vol: 0.03, slide: -400 });
      break;
    case 'stab':
      noise(0.07, { vol: 0.06, freq: 6500 });
      break;
    case 'arrow':
      tone(1400, 0.1, { type: 'triangle', vol: 0.03, slide: -900 });
      noise(0.08, { vol: 0.03, freq: 4000 });
      break;
    case 'zap':
      noise(0.25, { vol: 0.08, freq: 7000 });
      tone(1200, 0.18, { type: 'sawtooth', vol: 0.03, slide: -900 });
      break;
    case 'roar':
      tone(110, 0.5, { type: 'sawtooth', vol: 0.07, slide: -40 });
      noise(0.4, { vol: 0.06, freq: 600 });
      break;
    case 'blink':
      tone(900, 0.16, { type: 'sine', vol: 0.05, slide: -700 });
      break;
    case 'crit':
      tone(1200, 0.08, { type: 'square', vol: 0.05 });
      noise(0.12, { vol: 0.09, freq: 3000 });
      break;
    case 'dodge':
      noise(0.12, { vol: 0.04, freq: 2000 });
      break;
    default:
      break;
  }
}
