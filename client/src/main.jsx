import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

if (document.fonts && document.fonts.load) {
  document.fonts.load('12px "Press Start 2P"').catch(() => {});
}

const el = document.getElementById('root');
createRoot(el).render(<App />);
