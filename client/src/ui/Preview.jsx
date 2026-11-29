// Live attract-mode previews on the menu: real simulation, bots only.
import { useEffect, useRef } from 'react';
import { RoomCore } from '@shared/room.js';
import { RaceBot } from '@shared/raceBot.js';
import { createDuelRenderer } from '../game/duelRender.js';
import { createRaceRenderer } from '../game/raceRender.js';
import { createHeroesRenderer } from '../game/heroesRender.js';
import { makeCanvas } from '../game/sprites.js';

function makeDemo(game) {
  const core = new RoomCore({ code: 'DEMO', game });
  let driver = null;
  if (game === 'duel') {
    core.addBot();
    core.addBot();
  } else if (game === 'heroes') {
    for (let i = 0; i < 3; i++) core.addBot();
  } else {
    core.addPlayer('demo', 'Демо', { choice: 1 });
    for (let i = 0; i < 4; i++) core.addBot();
    core.setSettings({ track: Math.random() < 0.5 ? 'sunset' : 'serpent', laps: 9 });
    driver = new RaceBot('demo');
  }
  core.start();
  return { core, driver };
}

export default function Preview({ game }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas.getContext('2d');
    const make = { duel: createDuelRenderer, heroes: createHeroesRenderer, race: createRaceRenderer }[game];
    const renderer = make({ silent: true });
    const buf = makeCanvas(renderer.lw, renderer.lh);
    const bg = buf.getContext('2d');
    let demo = makeDemo(game);
    let raf = 0;
    let last = performance.now();
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { core, driver } = demo;
      if (driver && core.sim) {
        const d = driver.decide(core.sim, dt);
        core.setLocalInput('demo', d.held, 0);
      }
      core.tick(reduce ? 0 : dt);
      if (core.phase !== 'playing') demo = makeDemo(game);
      const snap = demo.core.snapshot();
      renderer.draw(bg, snap, { now, dt, selfId: null });
      const W = canvas.width;
      const H = canvas.height;
      g.imageSmoothingEnabled = false;
      g.drawImage(buf, 0, 0, W, H);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [game]);
  const lw = game === 'race' ? 384 : 320;
  const lh = game === 'race' ? 216 : 180;
  return <canvas ref={ref} width={lw * 2} height={lh * 2} className="preview" aria-hidden="true" />;
}
