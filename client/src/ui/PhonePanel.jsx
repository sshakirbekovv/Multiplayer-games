// "Play from your phone" card: shows this computer's Wi-Fi address and a QR
// code. Only rendered when the page is served by our own Node server.
import { useEffect, useState } from 'react';

export default function PhonePanel() {
  const [lan, setLan] = useState(null);
  useEffect(() => {
    let alive = true;
    fetch('/api/lan')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && setLan(d && Array.isArray(d.ips) ? d : null))
      .catch(() => alive && setLan(null));
    return () => {
      alive = false;
    };
  }, []);
  if (!lan) return null;
  const port = window.location.port ? `:${window.location.port}` : '';
  const urls = lan.ips.map((ip) => `${window.location.protocol}//${ip}${port}`);
  if (!urls.length) {
    return (
      <section className="phone" aria-label="Игра с телефона">
        <div className="phone-text">
          <h3 className="label">Играть с телефона</h3>
          <p className="hint">Компьютер не подключён к локальной сети. Подключи его к Wi-Fi и перезапусти игру.</p>
        </div>
      </section>
    );
  }
  return (
    <section className="phone" aria-label="Игра с телефона">
      <img className="qr" src={`/api/qr?u=${encodeURIComponent(urls[0] + '/')}`} width="132" height="132" alt={`QR-код адреса ${urls[0]}`} />
      <div className="phone-text">
        <h3 className="label">Играть с телефона</h3>
        <p>
          Подключи телефон к той же Wi-Fi сети, что и этот компьютер, и наведи камеру на код или открой адрес вручную:
        </p>
        <p className="lan-url">{urls[0]}</p>
        {urls.length > 1 && <p className="hint">Если не открывается, попробуй: {urls.slice(1).join(', ')}</p>}
        <p className="hint">
          Создай комнату здесь, а на телефоне выбери её в списке «Открытые комнаты». Если телефон не может подключиться, разреши Node.js доступ к частным сетям в брандмауэре Windows.
        </p>
      </div>
    </section>
  );
}
