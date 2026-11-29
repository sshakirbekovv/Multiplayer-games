import { useEffect, useRef, useState } from 'react';
import GameCanvas from '../game/GameCanvas.jsx';
import TouchControls from '../game/TouchControls.jsx';
import { ELEMENTS } from '@shared/duel.js';
import { CLASSES } from '@shared/heroes.js';
import { CAR_COLORS } from '@shared/race.js';
import { TRACK_NAMES } from '@shared/tracks.js';
import { fmtTime } from '../game/raceRender.js';
import { FighterImg, CarImg, MuteButton } from './bits.jsx';
import { useAutoFullscreen, useScreenState, canFullscreen, enterFullscreen, exitFullscreen, isFullscreen, isIOS, isStandalone, isTouchDevice, onFullscreenChange, TOUCH_QUERY } from '../game/fullscreen.js';

function useCoarse() {
  const q = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(TOUCH_QUERY) : null;
  const [v, setV] = useState(isTouchDevice());
  useEffect(() => {
    if (!q) return undefined;
    const f = () => setV(isTouchDevice());
    q.addEventListener?.('change', f);
    return () => q.removeEventListener?.('change', f);
  }, []);
  return v;
}

// Phones: a clear button whenever the game is not fullscreen yet (a tap on
// it always counts as a gesture), or the iPhone home-screen tip once.
function FullscreenPrompt() {
  const { fullscreen, landscape } = useScreenState();
  const [tipClosed, setTipClosed] = useState(() => {
    try {
      return localStorage.getItem('pa-ios-tip') === '1';
    } catch {
      return false;
    }
  });
  if (fullscreen || isStandalone()) return null;
  if (canFullscreen()) {
    return (
      <button type="button" className="fs-prompt" onClick={() => enterFullscreen()}>
        {landscape ? '⛶ На весь экран' : '↻ Поверни телефон или нажми — на весь экран'}
      </button>
    );
  }
  if (isIOS() && !tipClosed) {
    const close = () => {
      setTipClosed(true);
      try {
        localStorage.setItem('pa-ios-tip', '1');
      } catch {
        /* ignore */
      }
    };
    return (
      <div className="fs-prompt fs-tip" role="note">
        <span>На iPhone на весь экран: «Поделиться» → «На экран Домой», потом открой игру с иконки.</span>
        <button type="button" className="fs-tip-close" aria-label="Закрыть подсказку" onClick={close}>
          ✕
        </button>
      </div>
    );
  }
  return landscape ? null : <p className="fs-prompt fs-tip">↻ Поверни телефон горизонтально</p>;
}

function Results({ conn }) {
  const L = conn.lobby;
  const R = L.results;
  const host = conn.isHost();
  if (!R) return null;
  return (
    <div className="results" role="dialog" aria-label="Итоги">
      <div className="results-card">
        {R.game !== 'race' ? (
          <>
            <span className="eyebrow">{R.game === 'heroes' ? 'Итог битвы' : 'Итог дуэли'}</span>
            {R.winner ? (
              <div className="winner">
                <FighterImg el={R.winner.el} size={56} frame="cast" />
                <div>
                  <h2>{R.winner.name}</h2>
                  <p className="hint">
                    Победа · {R.game === 'heroes' ? `класс ${CLASSES[R.winner.el].name.toLowerCase()}` : `стихия ${ELEMENTS[R.winner.el].name.toLowerCase()}`}
                  </p>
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
  const snapRef = useRef(null); // last drawn snapshot, for the touch buttons
  useAutoFullscreen(coarse);
  const L = conn.lobby;
  const playing = L.phase === 'playing';
  return (
    <div className={`screen game game-${L.game}${coarse ? ' touch-mode' : ''}${playing ? ' playing' : ''}`}>
      <GameCanvas conn={conn} game={L.game} snapRef={snapRef} touch={coarse} />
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
          <FullscreenPrompt />
          {playing && <TouchControls game={L.game} snapRef={snapRef} selfId={conn.selfId} />}
          {menu && <MobileMenu conn={conn} onLeave={onLeave} onClose={() => setMenu(false)} />}
        </>
      )}
      {L.phase === 'results' && <Results conn={conn} />}
    </div>
  );
}
