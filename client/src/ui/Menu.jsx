import { useEffect, useState } from 'react';
import Preview from './Preview.jsx';
import { MuteButton } from './bits.jsx';
import PhonePanel from './PhonePanel.jsx';

const GAME_TITLE = { duel: 'Повелители стихий', heroes: 'Арена героев', race: 'Пиксельные гонки' };

export default function Menu({ name, setName, onStart, online, notice, watchRooms, showPhone }) {
  const [code, setCode] = useState('');
  const [rooms, setRooms] = useState({ ok: true, rooms: [], loading: true });

  useEffect(() => watchRooms((r) => setRooms({ ...r, loading: false })), [watchRooms]);

  const join = (c) => {
    const v = String(c || '').trim().toUpperCase();
    if (v.length >= 4) onStart({ kind: 'online', create: false, code: v });
  };

  return (
    <div className="screen menu">
      <header className="masthead">
        <div className="brand">
          <h1 className="logo">
            ПИКСЕЛЬ<span>·</span>АРЕНА
          </h1>
          <p className="tagline">Три онлайн-игры в одном окне: битва стихий и RPG-арена героев до четырёх игроков, гонки до восьми машин.</p>
        </div>
        <div className="who">
          <label htmlFor="nick" className="label">
            Твой ник
          </label>
          <input
            id="nick"
            className="field"
            value={name}
            maxLength={16}
            autoComplete="nickname"
            onChange={(e) => setName(e.target.value)}
          />
          <MuteButton />
        </div>
      </header>

      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}

      <section className="games" aria-label="Игры">
        <article className="game-card duel">
          <div className="preview-wrap">
            <Preview game="duel" />
            <span className="badge">до 4 игроков</span>
          </div>
          <div className="card-body">
            <h2>{GAME_TITLE.duel}</h2>
            <p>
              Выбери одну из четырёх стихий: огонь, воду, землю или воздух. У каждой своя пассивка и ульта: метеоритный дождь, цунами,
              землетрясение или торнадо. Бейся вдвоём или вчетвером, каждый сам за себя, на арене с тремя уровнями платформ — до двух побед в раундах.
              Стихии сталкиваются по кругу: вода гасит огонь, огонь сжигает ветер, ветер разбивает камень, камень пробивает воду.
            </p>
            <div className="actions">
              <button type="button" className="btn btn-ember" onClick={() => onStart({ kind: 'online', create: true, game: 'duel' })} disabled={!online.ok}>
                Создать комнату
              </button>
              <button type="button" className="btn" onClick={() => onStart({ kind: 'local', game: 'duel', bots: 1 })}>
                Против бота
              </button>
              <button type="button" className="btn hotseat-btn" onClick={() => onStart({ kind: 'local', game: 'duel', hotseat: true, bots: 0 })}>
                Вдвоём за одной клавиатурой
              </button>
            </div>
          </div>
        </article>

        <article className="game-card heroes">
          <div className="preview-wrap">
            <Preview game="heroes" />
            <span className="badge">до 4 игроков</span>
          </div>
          <div className="card-body">
            <h2>{GAME_TITLE.heroes}</h2>
            <p>
              RPG-битва классов: воин с мечом и щитом, маг огня и молний, меткий лучник и ассасин из тени. У каждого свой удар,
              суперприём, пассивка и ульта — ярость берсерка, гроза, пронзающая стрела, танец теней. Вдвоём или вчетвером, каждый сам за себя.
            </p>
            <div className="actions">
              <button type="button" className="btn btn-hero" onClick={() => onStart({ kind: 'online', create: true, game: 'heroes' })} disabled={!online.ok}>
                Создать комнату
              </button>
              <button type="button" className="btn" onClick={() => onStart({ kind: 'local', game: 'heroes', bots: 1 })}>
                Против бота
              </button>
              <button type="button" className="btn hotseat-btn" onClick={() => onStart({ kind: 'local', game: 'heroes', hotseat: true, bots: 0 })}>
                Вдвоём за одной клавиатурой
              </button>
            </div>
          </div>
        </article>

        <article className="game-card race">
          <div className="preview-wrap">
            <Preview game="race" />
            <span className="badge">до 8 игроков</span>
          </div>
          <div className="card-body">
            <h2>{GAME_TITLE.race}</h2>
            <p>
              Вид из-за машины, две трассы, до восьми машин. Коробки на трассе дают ракету, масло, щит или турбо: сбей соперника
              ракетой, разлей масло перед преследователем. Нитро, ускорители, боты на свободные места.
            </p>
            <div className="actions">
              <button type="button" className="btn btn-tide" onClick={() => onStart({ kind: 'online', create: true, game: 'race' })} disabled={!online.ok}>
                Создать комнату
              </button>
              <button type="button" className="btn" onClick={() => onStart({ kind: 'local', game: 'race', bots: 5 })}>
                Заезд с ботами
              </button>
            </div>
          </div>
        </article>
      </section>

      {showPhone && <PhonePanel />}

      <section className="online" aria-label="Онлайн">
        <form
          className="join"
          onSubmit={(e) => {
            e.preventDefault();
            join(code);
          }}
        >
          <label htmlFor="code" className="label">
            Код комнаты от друга
          </label>
          <div className="join-row">
            <input
              id="code"
              className="field code-field"
              value={code}
              maxLength={6}
              placeholder="ABCD"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
            <button type="submit" className="btn" disabled={code.length < 4 || !online.ok}>
              Войти
            </button>
          </div>
          <p className="hint">{online.ok ? online.label : online.reason}</p>
        </form>

        <div className="rooms">
          <h3 className="label">Открытые комнаты</h3>
          {rooms.loading ? (
            <p className="hint">Ищем комнаты…</p>
          ) : !rooms.ok ? (
            <p className="hint">{rooms.error}</p>
          ) : rooms.rooms.length === 0 ? (
            <p className="hint">Пока никого. Создай комнату и отправь другу её код.</p>
          ) : (
            <ul className="room-list">
              {rooms.rooms.map((r) => (
                <li key={r.code}>
                  <span className={`dot ${r.game}`} aria-hidden="true" />
                  <span className="room-code">{r.code}</span>
                  <span className="room-meta">
                    {GAME_TITLE[r.game]} · {r.host} · {r.count} чел.{r.phase !== 'lobby' ? ' · идёт игра' : ''}
                  </span>
                  <button type="button" className="btn btn-small" onClick={() => join(r.code)}>
                    Войти
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="help" aria-label="Управление">
        <div>
          <h3 className="label">Дуэль</h3>
          <dl className="keys">
            <dt>A D / ← →</dt>
            <dd>бег</dd>
            <dt>W / ↑ / Пробел</dt>
            <dd>прыжок (у воздуха двойной, удерживай для планирования)</dd>
            <dt>S / ↓</dt>
            <dd>спрыгнуть с платформы</dd>
            <dt>J или Z</dt>
            <dd>атака стихией</dd>
            <dt>K или X</dt>
            <dd>суперприём</dd>
            <dt>L или C</dt>
            <dd>щит (тратит ци)</dd>
            <dt>I или V</dt>
            <dd>ульта, когда шкала силы стихии полна (копится от урона)</dd>
          </dl>
          <p className="hint">Вдвоём: игрок 1 — WASD + F G H, ульта R; игрок 2 — стрелки + , . /, ульта M</p>
        </div>
        <div>
          <h3 className="label">Гонки</h3>
          <dl className="keys">
            <dt>W / ↑</dt>
            <dd>газ</dd>
            <dt>S / ↓</dt>
            <dd>тормоз и задний ход</dd>
            <dt>A D / ← →</dt>
            <dd>руль</dd>
            <dt>Пробел / Shift</dt>
            <dd>нитро</dd>
          </dl>
          <p className="hint">Жёлтые площадки на асфальте дают ускорение. Трава тормозит.</p>
        </div>
      </section>
    </div>
  );
}
