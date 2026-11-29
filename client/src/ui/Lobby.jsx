import { useState } from 'react';
import { ELEMENT_IDS, ELEMENTS, MOVES, PASSIVES, ULTS, MAX_DUEL } from '@shared/duel.js';
import { CLASS_IDS, CLASSES, HERO_MOVES, HERO_PASSIVES, HERO_ULTS } from '@shared/heroes.js';
import { CAR_COLORS, CAR_COLOR_NAMES } from '@shared/race.js';
import { TRACK_IDS, TRACK_NAMES } from '@shared/tracks.js';
import { FighterImg, CarImg, copyText } from './bits.jsx';
import { enterFullscreen, isTouchDevice } from '../game/fullscreen.js';

// Fighter choices per fighting game: elements or hero classes.
const ROSTERS = {
  duel: { ids: ELEMENT_IDS, stats: ELEMENTS, moves: MOVES, ults: ULTS, passives: PASSIVES, label: 'Стихия', mine: 'Твоя стихия' },
  heroes: { ids: CLASS_IDS, stats: CLASSES, moves: HERO_MOVES, ults: HERO_ULTS, passives: HERO_PASSIVES, label: 'Класс', mine: 'Твой класс' },
};
const TITLES = { duel: 'Повелители стихий', heroes: 'Арена героев', race: 'Пиксельные гонки' };

function FighterPicker({ game, value, onPick, disabled }) {
  const R = ROSTERS[game];
  return (
    <div className="picker" role="radiogroup" aria-label={R.label}>
      {R.ids.map((el) => (
        <button
          key={el}
          type="button"
          role="radio"
          aria-checked={value === el}
          className={`pick el-${el}${value === el ? ' on' : ''}`}
          disabled={disabled}
          onClick={() => onPick(el)}
        >
          <FighterImg el={el} size={42} frame={value === el ? 'cast' : 'idle'} />
          <span className="pick-name">{R.stats[el].name}</span>
          <span className="pick-line">J: {R.moves[el].a1.name}</span>
          <span className="pick-line">K: {R.moves[el].a2.name}</span>
          <span className="pick-line ult" title={R.ults[el].desc}>
            I: {R.ults[el].name}
          </span>
          <span className="pick-line dim" title={R.passives[el].desc}>
            {R.passives[el].name}: {R.passives[el].desc}
          </span>
        </button>
      ))}
    </div>
  );
}

function CarPicker({ value, onPick, taken, disabled }) {
  return (
    <div className="swatches" role="radiogroup" aria-label="Цвет машины">
      {CAR_COLORS.map((c, i) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={CAR_COLOR_NAMES[i]}
          title={CAR_COLOR_NAMES[i]}
          className={`swatch${value === i ? ' on' : ''}${taken.has(i) && value !== i ? ' taken' : ''}`}
          disabled={disabled}
          onClick={() => onPick(i)}
        >
          <CarImg color={i} size={40} />
        </button>
      ))}
    </div>
  );
}

export default function Lobby({ conn, onLeave }) {
  const L = conn.lobby;
  const [copied, setCopied] = useState(null);
  const [startErr, setStartErr] = useState(null);
  if (!L) {
    return (
      <div className="screen lobby center">
        <p className="hint">Подключаемся к комнате…</p>
        <button type="button" className="btn" onClick={onLeave}>
          Отмена
        </button>
      </div>
    );
  }
  const host = conn.isHost();
  const local = conn.mode === 'local';
  const game = L.game;
  const mine = conn.localIds.map((id) => L.players.find((p) => p.id === id)).filter(Boolean);
  const me = mine[0];
  const inRoom = !!me;
  const fight = game !== 'race';
  const fighters = fight ? L.players.slice(0, MAX_DUEL).map((p) => p.id) : null;
  const takenColors = new Set(L.players.map((p) => p.c));
  const bots = L.players.filter((p) => p.b).length;
  const canAddBot = fight ? L.players.length < MAX_DUEL : L.players.length < 8;

  const start = () => {
    // Phones: this tap is our chance to go fullscreen (browsers need a gesture).
    if (isTouchDevice()) enterFullscreen();
    const res = conn.host('start');
    setStartErr(res && res.ok === false ? res.reason || 'Нельзя начать' : null);
  };

  return (
    <div className={`screen lobby lobby-${game}`}>
      <div className="lobby-top">
        <button type="button" className="btn btn-ghost btn-small" onClick={onLeave}>
          Выйти
        </button>
        <div className="room-title">
          <span className="eyebrow">{TITLES[game]}</span>
          {local ? (
            <h2>{conn.localIds.length > 1 ? 'Вдвоём за одной клавиатурой' : 'Тренировка'}</h2>
          ) : (
            <h2>
              Комната <span className="code">{L.code}</span>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => copyText(L.code, (ok) => setCopied(ok ? 'Код скопирован' : 'Скопируй код вручную'))}
              >
                Копировать
              </button>
            </h2>
          )}
          {copied && <span className="hint">{copied}</span>}
        </div>
      </div>

      <div className="lobby-grid">
        <section className="panel" aria-label="Игроки">
          <h3 className="label">
            Игроки {Math.min(L.players.length, fight ? MAX_DUEL : 8)}/{fight ? MAX_DUEL : 8}
            {fight && L.players.length > MAX_DUEL ? ' + зрители' : ''}
          </h3>
          <ul className="players">
            {L.players.map((p, i) => {
              const isMine = conn.localIds.includes(p.id);
              const spectator = fighters && !fighters.includes(p.id);
              return (
                <li key={p.id} className={isMine ? 'mine' : ''}>
                  {fight ? <FighterImg el={p.c} size={28} /> : <CarImg color={p.c} size={30} />}
                  <span className="pname">{p.n}</span>
                  <span className="tags">
                    {p.id === L.host && !local && <span className="tag gold">хост</span>}
                    {p.b ? <span className="tag">бот</span> : null}
                    {isMine && !local && <span className="tag mine">ты</span>}
                    {spectator && <span className="tag dim">зритель</span>}
                    {!p.b && !local && p.id !== L.host && <span className={`tag ${p.r ? 'ok' : 'dim'}`}>{p.r ? 'готов' : 'не готов'}</span>}
                    {fight && !spectator && fighters.length === 2 && <span className="tag dim">{i === 0 ? 'слева' : 'справа'}</span>}
                  </span>
                  {host && p.b ? (
                    <button type="button" className="btn btn-ghost btn-small" onClick={() => conn.host('removeBot', p.id)} aria-label={`Убрать ${p.n}`}>
                      ✕
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {host && (
            <button type="button" className="btn btn-small" onClick={() => conn.host('addBot')} disabled={!canAddBot}>
              + Добавить бота
            </button>
          )}
          {!local && (
            <p className="hint">
              Друг открывает эту же игру, вводит код <b>{L.code}</b> и нажимает «Войти».
              {fight ? ` Дерутся до ${MAX_DUEL} первых в списке, каждый сам за себя; остальные смотрят.` : ''}
            </p>
          )}
          {game === 'race' && bots === 0 && host && <p className="hint">Боты займут пустые места, если добавить их кнопкой выше.</p>}
          {fight && host && canAddBot && (
            <p className="hint">Можно вдвоём или вчетвером: добавь ботов или позови друзей — каждый сам за себя.</p>
          )}
        </section>

        <section className="panel" aria-label="Выбор">
          {!inRoom ? (
            <p className="hint">Комната заполнена: ты смотришь со стороны.</p>
          ) : fight ? (
            mine.map((p, idx) => (
              <div key={p.id} className="pick-block">
                <h3 className="label">
                  {mine.length > 1 ? `${ROSTERS[game].label}: ${p.n} (${idx === 0 ? 'WASD + F G H, ульта R' : 'стрелки + , . /, ульта M'})` : ROSTERS[game].mine}
                </h3>
                <FighterPicker game={game} value={p.c} onPick={(el) => conn.setProfile({ choice: el }, p.id)} />
              </div>
            ))
          ) : (
            <>
              <h3 className="label">Твоя машина</h3>
              <CarPicker value={me.c} taken={takenColors} onPick={(i) => conn.setProfile({ choice: i })} />
              <h3 className="label">Трасса</h3>
              <div className="seg" role="radiogroup" aria-label="Трасса">
                {TRACK_IDS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={L.settings.track === t}
                    className={`btn btn-small${L.settings.track === t ? ' on' : ' btn-ghost'}`}
                    disabled={!host}
                    onClick={() => conn.host('settings', { track: t })}
                  >
                    {TRACK_NAMES[t]}
                  </button>
                ))}
              </div>
              <h3 className="label">Круги</h3>
              <div className="seg" role="radiogroup" aria-label="Количество кругов">
                {[1, 2, 3, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={L.settings.laps === n}
                    className={`btn btn-small${L.settings.laps === n ? ' on' : ' btn-ghost'}`}
                    disabled={!host}
                    onClick={() => conn.host('settings', { laps: n })}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {!host && <p className="hint">Трассу и круги выбирает хост.</p>}
            </>
          )}

          <div className="go">
            {host ? (
              <>
                <button type="button" className={`btn btn-big ${{ duel: 'btn-ember', heroes: 'btn-hero', race: 'btn-tide' }[game]}`} onClick={start}>
                  {fight ? 'В бой!' : 'На старт!'}
                </button>
                {startErr && <p className="hint warn">{startErr}</p>}
              </>
            ) : inRoom ? (
              <>
                <button type="button" className={`btn btn-big${me.r ? ' on' : ''}`} onClick={() => conn.setProfile({ ready: !me.r })}>
                  {me.r ? 'Готов!' : 'Я готов'}
                </button>
                <p className="hint">Матч запускает хост.</p>
              </>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
