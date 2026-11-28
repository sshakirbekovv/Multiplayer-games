import { useEffect, useRef } from 'react';
import { InputTracker } from '@shared/input.js';
import { readBits, setGameActive, endFrame } from './keyboard.js';
import { createDuelRenderer } from './duelRender.js';
import { createRaceRenderer } from './raceRender.js';
import { makeCanvas } from './sprites.js';
import { Hud } from './hud.js';

export default function GameCanvas({ conn, game }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas.getContext('2d');
    const renderer = game === 'duel' ? createDuelRenderer() : createRaceRenderer();
    const buf = makeCanvas(renderer.lw, renderer.lh);
    const bg = buf.getContext('2d');
    const trackers = new Map();
    setGameActive(true);
    let raf = 0;
    let last = performance.now();

    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const dpr = window.devicePixelRatio || 1;
      const W = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const H = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }

      const ids = conn.localIds || [];
      const schemes = ids.length > 1 ? ['left', 'right'] : ['solo'];
      ids.forEach((id, i) => {
        let t = trackers.get(id);
        if (!t) {
          t = new InputTracker();
          trackers.set(id, t);
        }
        t.update(readBits(schemes[i] || 'solo', game));
        conn.input(id, t.held, t.edges(), t.takePressed(), dt);
      });
      endFrame();

      const snap = conn.view(now);
      bg.imageSmoothingEnabled = false;
      renderer.draw(bg, snap, { now, dt, selfId: conn.selfId });

      g.fillStyle = '#0c0a1a';
      g.fillRect(0, 0, W, H);
      let S = Math.min(W / renderer.lw, H / renderer.lh);
      // Crisp integer scaling only when it costs little screen space.
      if (S >= 3 && Math.floor(S) / S > 0.9) S = Math.floor(S);
      const ox = Math.floor((W - renderer.lw * S) / 2);
      const oy = Math.floor((H - renderer.lh * S) / 2);
      g.imageSmoothingEnabled = false;
      g.drawImage(buf, ox, oy, Math.round(renderer.lw * S), Math.round(renderer.lh * S));
      renderer.overlay(new Hud(g, S, ox, oy), snap, { now, selfId: conn.selfId });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      setGameActive(false);
    };
  }, [conn, game]);

  return <canvas ref={ref} className="game-canvas" aria-label={game === 'duel' ? 'Арена дуэли' : 'Гоночная трасса'} />;
}
