import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource-variable/noto-sans-kr';
import './shared/styles.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js').catch((error) => {
    console.warn('muscool 서비스 워커를 등록하지 못했습니다.', error);
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
