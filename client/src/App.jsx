import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import Menu from './ui/Menu.jsx';
import Lobby from './ui/Lobby.jsx';
import GameScreen from './ui/GameScreen.jsx';
import { LocalConn } from './net/localConn.js';
import { ClaudeConn, watchClaudeRooms, getClaudeRoom, hasClaudeRuntime } from './net/claudeConn.js';

// eslint-disable-next-line no-undef
const ARTIFACT = typeof __ARTIFACT__ !== 'undefined' && __ARTIFACT__;

let socketModule = null;
async function loadSocket() {
  if (ARTIFACT) return null;
  if (!socketModule) socketModule = import('./net/socketConn.js');
  return socketModule;
}

function initialName() {
  try {
    const n = localStorage.getItem('pa-name');
    if (n) return n;
  } catch {
    /* ignore */
  }
  return `Игрок-${Math.floor(100 + Math.random() * 900)}`;
}

export default function App() {
  const [name, setNameState] = useState(initialName);
  const [conn, setConn] = useState(null);
  const [notice, setNotice] = useState(null);
  const [, force] = useReducer((x) => x + 1, 0);
  const [online, setOnline] = useState({ ok: false, reason: 'Проверяем онлайн…' });

  const useClaude = ARTIFACT || hasClaudeRuntime();

  useEffect(() => {
    let alive = true;
    if (useClaude) {
      getClaudeRoom().then((room) => {
        if (!alive) return;
        setOnline(
          room
            ? { ok: true, label: 'Онлайн работает через claude.ai: друзьям нужен доступ к этой странице.' }
            : { ok: false, reason: 'Онлайн-комнаты недоступны в этом окне. Можно играть с ботами или вдвоём.' },
        );
      });
    } else {
      setOnline({ ok: true, label: 'Онлайн через игровой сервер.' });
    }
    return () => {
      alive = false;
    };
  }, [useClaude]);

  const watchRooms = useMemo(() => {
    if (useClaude) return watchClaudeRooms;
    return (cb) => {
      let unsub = () => {};
      let stop = false;
      loadSocket().then((m) => {
        if (!stop && m) unsub = m.watchSocketRooms(cb);
      });
      return () => {
        stop = true;
        unsub();
      };
    };
  }, [useClaude]);

  const setName = (n) => {
    setNameState(n);
    try {
      localStorage.setItem('pa-name', n);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (!conn) return undefined;
    return conn.onChange(() => {
      if (conn.status === 'closed' && conn.error) {
        setNotice(conn.error);
        conn.close();
        setConn(null);
        return;
      }
      force();
    });
  }, [conn]);

  const start = useCallback(
    async (opts) => {
      setNotice(null);
      const nick = name.trim() || 'Игрок';
      let c;
      if (opts.kind === 'local') c = new LocalConn({ game: opts.game, name: nick, hotseat: opts.hotseat, bots: opts.bots });
      else if (useClaude) c = new ClaudeConn({ ...opts, name: nick });
      else {
        const m = await loadSocket();
        c = new m.SocketConn({ ...opts, name: nick });
      }
      setConn(c);
    },
    [name, useClaude],
  );

  const leave = useCallback(() => {
    if (conn) conn.close();
    setConn(null);
  }, [conn]);

  if (!conn) {
    const desktop = typeof window !== 'undefined' && window.matchMedia ? !window.matchMedia('(pointer: coarse)').matches : true;
    return <Menu name={name} setName={setName} onStart={start} online={online} notice={notice} watchRooms={watchRooms} showPhone={!useClaude && desktop} />;
  }
  const L = conn.lobby;
  if (!L || L.phase === 'lobby') return <Lobby conn={conn} onLeave={leave} />;
  return <GameScreen conn={conn} onLeave={leave} />;
}
