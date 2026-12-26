// Keep navigations on the current deployment without caching a partial set
// of lazy-loaded editors. Only handle the app entry when the network is down.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  const root = new URL(self.registration.scope);
  if (url.pathname !== root.pathname && url.pathname !== root.pathname + 'index.html') return;
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(
          `<!doctype html><html lang="ko"><meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>muscool — 연결 확인</title>
          <style>
            body { margin: 12vh auto; padding: 24px; max-width: 28rem; font: 1rem/1.6 system-ui; color-scheme: light dark; color: CanvasText; background: Canvas }
            button { background: #173e34; color: #e0f692; border: none; border-radius: 8px; padding: 10px 20px; font: inherit }
          </style>
          <h1>muscool</h1><p>작곡 작업실을 열려면 인터넷 연결이 필요해요.</p>
          <button onclick="location.reload()">다시 시도</button></html>`,
          { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
        ),
    ),
  );
});
