import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource-variable/noto-sans-kr';
import './shared/styles.css';
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
