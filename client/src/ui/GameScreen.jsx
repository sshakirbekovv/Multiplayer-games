import { useEffect, useState } from 'react';
import GameCanvas from '../game/GameCanvas.jsx';
import TouchControls from '../game/TouchControls.jsx';
import { ELEMENTS } from '@shared/duel.js';
import { CAR_COLORS } from '@shared/race.js';
import { TRACK_NAMES } from '@shared/tracks.js';
import { fmtTime } from '../game/raceRender.js';
import { FighterImg, CarImg, MuteButton } from './bits.jsx';

function useCoarse() {
  const q = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
  const [v, setV] = useState(q ? q.matches : false);
  useEffect(() => {
    if (!q) return undefined;
    const f = () => setV(q.matches);
    q.addEventListener?.('change', f);
    return () => q.removeEventListener?.('change', f);
  }, []);
  return v;
}

function Results({ conn }) {
  const L = conn.lobby;
  const R = L.results;
  const host = conn.isHost();
  if (!R) return null;
  return (
    <div className="results" role="dialog" aria-label="Итоги">
      <div className="results-card">
        {R.game === 'duel' ? (
          <>
            <span className="eyebrow">Итог дуэли</span>
            {R.winner ? (
              <div className="winner">
                <FighterImg el={R.winner.el} size={56} frame="cast" />
                <div>
                  <h2>{R.winner.name}</h2>
                  <p className="hint">Победа · стихия {ELEMENTS[R.winner.el].name.toLowerCase()}</p>
                </div>
              </div>
            ) : (
              <h2>Ничья</h2>
            )}
            <ul className="score">
              {R.rows.map((r) => (
                <li key={r.id}>
                  <span>{r.name}</span>
                  <b>{r.wins}</b>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <span className="eyebrow">
              Итог заезда · {TRACK_NAMES[R.track]} · {R.laps} кр.
            </span>
            <ol className="standings">
              {R.rows.map((r) => (
                <li key={r.id} className={conn.localIds.includes(r.id) ? 'mine' : ''}>
                  <span className="place">{r.place}</span>
                  <CarImg color={r.color} size={28} />
                  <span className="pname" style={{ color: CAR_COLORS[r.color] }}>
                    {r.name}
                  </span>
                  <span className="time">{r.time != null ? fmtTime(r.time) : 'не доехал'}</span>
                </li>
              ))}
            </ol>
          </>
        )}
        <div className="actions">
          {host ? (
            <>
              <button type="button" className="btn btn-big btn-ember" onClick={() => conn.host('start')}>
                Ещё раз
              </button>
              <button type="button" className="btn" onClick={() => conn.host('lobby')}>
                В лобби
              </button>
            </>
          ) : (
            <p className="hint">Ждём, когда хост запустит следующий матч…</p>
          )}
        </div>
      </div>
    </div>
  );
}

function FullscreenButton() {
  const [on, setOn] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const f = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  if (!document.fullscreenEnabled) return null;
  const toggle = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }
    document.documentElement
      .requestFullscreen()
      .then(() => {
        // Phones: prefer landscape where the browser allows it.
        const o = window.screen && window.screen.orientation;
        if (o && o.lock) o.lock('landscape').catch(() => {});
      })
      .catch(() => {});
  };
  return (
    <button type="button" className="btn btn-ghost btn-small" onClick={toggle} aria-pressed={on}>
      {on ? 'Свернуть' : 'Во весь экран'}
    </button>
  );
}

export default function GameScreen({ conn, onLeave }) {
  const coarse = useCoarse();
  const L = conn.lobby;
  const exit = (
    <button type="button" className="btn btn-ghost btn-small" onClick={onLeave}>
      Выйти
    </button>
  );
  const playing = L.phase === 'playing';
  return (
    <div className={`screen game${coarse ? ' touch-mode' : ''}${playing ? ' playing' : ''}`}>
      <GameCanvas conn={conn} game={L.game} />
      <div className="game-bar">
        {exit}
        {conn.mode !== 'local' && <span className="hint room-chip">Комната {L.code}</span>}
        <FullscreenButton />
        <MuteButton />
      </div>
      {coarse && <p className="rotate-hint">Поверни телефон горизонтально: так экран больше</p>}
      {coarse && playing && (
        <TouchControls game={L.game}>
          {exit}
          <FullscreenButton />
          <MuteButton />
        </TouchControls>
      )}
      {L.phase === 'results' && <Results conn={conn} />}
    </div>
  );
}
