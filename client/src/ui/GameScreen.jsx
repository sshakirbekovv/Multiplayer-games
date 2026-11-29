import { useEffect, useState } from 'react';
import GameCanvas from '../game/GameCanvas.jsx';
import TouchControls from '../game/TouchControls.jsx';
import { ELEMENTS } from '@shared/duel.js';
import { CAR_COLORS } from '@shared/race.js';
import { TRACK_NAMES } from '@shared/tracks.js';
import { fmtTime } from '../game/raceRender.js';
import { FighterImg, CarImg, MuteButton } from './bits.jsx';
import { useAutoFullscreen, canFullscreen, enterFullscreen, exitFullscreen, isFullscreen, isIOS, isStandalone, isTouchDevice, onFullscreenChange } from '../game/fullscreen.js';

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
              <button
                type="button"
                className="btn btn-big btn-ember"
                onClick={() => {
                  if (isTouchDevice()) enterFullscreen();
                  conn.host('start');
                }}
              >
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

function FullscreenButton({ className = 'btn btn-ghost btn-small' }) {
  const [on, setOn] = useState(isFullscreen());
  useEffect(() => onFullscreenChange(() => setOn(isFullscreen())), []);
  if (!canFullscreen()) return null;
  return (
    <button type="button" className={className} onClick={() => (on ? exitFullscreen() : enterFullscreen())} aria-pressed={on}>
      {on ? 'Свернуть' : 'Во весь экран'}
    </button>
  );
}

// Phones: one small round button in the corner opens this sheet instead of a
// toolbar over the game.
function MobileMenu({ conn, onLeave, onClose }) {
  const L = conn.lobby;
  const iphoneTip = isIOS() && !canFullscreen() && !isStandalone();
  return (
    <div className="mobile-menu" role="dialog" aria-label="Меню игры" onClick={onClose}>
      <div className="mobile-menu-card" onClick={(e) => e.stopPropagation()}>
        <span className="eyebrow">{conn.mode !== 'local' ? `Комната ${L.code}` : 'Меню'}</span>
        <button type="button" className="btn btn-big btn-ember" onClick={onClose}>
          Продолжить
        </button>
        <FullscreenButton className="btn" />
        <MuteButton />
        <button type="button" className="btn btn-ghost" onClick={onLeave}>
          Выйти из игры
        </button>
        {iphoneTip && (
          <p className="hint">
            На iPhone полный экран — через «Поделиться» → «На экран Домой»: игра откроется без панелей браузера.
          </p>
        )}
      </div>
    </div>
  );
}

export default function GameScreen({ conn, onLeave }) {
  const coarse = useCoarse();
  const [menu, setMenu] = useState(false);
  useAutoFullscreen(coarse);
  const L = conn.lobby;
  const playing = L.phase === 'playing';
  return (
    <div className={`screen game game-${L.game}${coarse ? ' touch-mode' : ''}${playing ? ' playing' : ''}`}>
      <GameCanvas conn={conn} game={L.game} />
      {!coarse && (
        <div className="game-bar">
          <button type="button" className="btn btn-ghost btn-small" onClick={onLeave}>
            Выйти
          </button>
          {conn.mode !== 'local' && <span className="hint room-chip">Комната {L.code}</span>}
          <FullscreenButton />
          <MuteButton />
        </div>
      )}
      {coarse && (
        <>
          <button type="button" className="menu-btn" aria-label="Меню" onClick={() => setMenu(true)}>
            <span aria-hidden="true" />
          </button>
          <p className="rotate-hint">↻ Поверни телефон горизонтально — игра развернётся на весь экран</p>
          {playing && <TouchControls game={L.game} />}
          {menu && <MobileMenu conn={conn} onLeave={onLeave} onClose={() => setMenu(false)} />}
        </>
      )}
      {L.phase === 'results' && <Results conn={conn} />}
    </div>
  );
}
