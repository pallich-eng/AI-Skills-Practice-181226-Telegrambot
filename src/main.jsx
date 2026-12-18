import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initBotId } from 'botid/client/core';
import App from './App.jsx';
import './styles.css';

// Невидима перевірка на ботів. На localhost її немає, тому вмикаємо лише у збірці.
if (import.meta.env.PROD) initBotId({ protect: [{ path: '/api/order', method: 'POST' }] });

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
