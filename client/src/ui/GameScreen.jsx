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

export default function GameScreen({ conn, onLeave }) {
  const coarse = useCoarse();
  const L = conn.lobby;
  return (
    <div className="screen game">
      <GameCanvas conn={conn} game={L.game} />
      <div className="game-bar">
        <button type="button" className="btn btn-ghost btn-small" onClick={onLeave}>
          Выйти
        </button>
        {conn.mode !== 'local' && <span className="hint room-chip">Комната {L.code}</span>}
        <MuteButton />
      </div>
      {coarse && <p className="rotate-hint">Поверни телефон горизонтально: так экран больше</p>}
      {coarse && L.phase === 'playing' && <TouchControls game={L.game} />}
      {L.phase === 'results' && <Results conn={conn} />}
    </div>
  );
}
