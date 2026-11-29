import { useEffect, useRef } from 'react';
import { InputTracker } from '@shared/input.js';
import { readBits, setGameActive, endFrame } from './keyboard.js';
import { createDuelRenderer } from './duelRender.js';
import { createRaceRenderer } from './raceRender.js';
import { createHeroesRenderer } from './heroesRender.js';
import { makeCanvas } from './sprites.js';
import { Hud } from './hud.js';
import { DUEL_W, DUEL_H } from '@shared/duel.js';
import { touchColumn } from './TouchControls.jsx';

// `snapRef` (optional) receives the snapshot drawn each frame, so the touch
// controls can show cooldowns. `touch` lays the HUD out around them.
export default function GameCanvas({ conn, game, snapRef, touch = false }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas.getContext('2d');
    const make = { duel: createDuelRenderer, heroes: createHeroesRenderer, race: createRaceRenderer }[game] || createDuelRenderer;
    const renderer = make({ touch });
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

      // Fill the screen and show as much of the scene as it allows, so wide
      // phones get more arena / track instead of black bars. In the fights on
      // a phone held sideways the arena fits between the two control columns,
      // so thumbs never cover a fighter; the scenery fills in behind them.
      // Crisp integer scaling only on desktop and only when it costs little.
      let S;
      if (game === 'race') S = H / renderer.lh;
      else {
        const cols = touch && W > H ? 2 * touchColumn(canvas.clientWidth) * dpr : 0;
        S = Math.min(H / DUEL_H, (W - cols) / DUEL_W);
      }
      if (!touch && S >= 3 && Math.floor(S) / S > 0.9) S = Math.floor(S);
      renderer.fit(W / S, H / S);
      S = Math.min(S, W / renderer.lw, H / renderer.lh);
      if (buf.width !== renderer.lw || buf.height !== renderer.lh) {
        buf.width = renderer.lw;
        buf.height = renderer.lh;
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
      if (snapRef) snapRef.current = snap;
      bg.imageSmoothingEnabled = false;
      renderer.draw(bg, snap, { now, dt, selfId: conn.selfId });

      g.fillStyle = '#0c0a1a';
      g.fillRect(0, 0, W, H);
      const ox = Math.floor((W - renderer.lw * S) / 2);
      const oy = Math.floor((H - renderer.lh * S) / 2);
      g.imageSmoothingEnabled = false;
      g.drawImage(buf, ox, oy, Math.round(renderer.lw * S), Math.round(renderer.lh * S));
      // The HUD works in scene units; `ox` of the renderer is where its x = 0 sits.
      renderer.overlay(new Hud(g, S, ox + (renderer.ox || 0) * S, oy + (renderer.oy || 0) * S), snap, { now, selfId: conn.selfId });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      setGameActive(false);
    };
  }, [conn, game, touch, snapRef]);

  return <canvas ref={ref} className="game-canvas" aria-label={game === 'race' ? 'Гоночная трасса' : game === 'heroes' ? 'Арена героев' : 'Арена дуэли'} />;
}
