import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import App from './App';
import { boot } from './boot';

boot();   // 저장 자료의 판 올리기 — 화면이 자료를 읽기 전에

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
