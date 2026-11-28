import { useMemo, useState } from 'react';
import { fighterSprite, carSprite } from '../game/sprites.js';
import { isMuted, setMuted } from '../game/sfx.js';

export function FighterImg({ el, size = 48, frame = 'idle', face = 1 }) {
  const src = useMemo(() => fighterSprite(el, frame, face).toDataURL(), [el, frame, face]);
  return <img className="pix" src={src} width={size} height={Math.round((size * 18) / 14)} alt="" />;
}

export function CarImg({ color, size = 48 }) {
  const src = useMemo(() => carSprite(color).toDataURL(), [color]);
  return <img className="pix" src={src} width={size} height={Math.round((size * 10) / 16)} alt="" />;
}

export function MuteButton() {
  const [m, setM] = useState(isMuted());
  return (
    <button
      type="button"
      className="btn btn-ghost btn-small"
      aria-pressed={m}
      onClick={() => {
        setMuted(!m);
        setM(!m);
      }}
    >
      {m ? 'Звук: выкл' : 'Звук: вкл'}
    </button>
  );
}

export function copyText(text, onDone) {
  try {
    const p = navigator.clipboard && navigator.clipboard.writeText(text);
    if (p && p.then) p.then(() => onDone(true), () => onDone(false));
    else onDone(false);
  } catch {
    onDone(false);
  }
}
