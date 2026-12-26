import { useLayoutEffect, useState } from 'react';

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

// The prompt is valid once. Keep it in App so changing screens or opening
// the editor menu doesn't discard Chrome's install offer.
export function useInstallPrompt(notify: (message: string) => void) {
  const [offer, setOffer] = useState<InstallPrompt>();
  useLayoutEffect(() => {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return;
    const available = (event: Event) => {
      event.preventDefault();
      setOffer(event as InstallPrompt);
    };
    const installed = () => setOffer(undefined);
    window.addEventListener('beforeinstallprompt', available);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', available);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  if (!offer) return;
  return async () => {
    setOffer(undefined);
    try {
      await offer.prompt();
    } catch {
      notify('설치 창을 열 수 없어요. Chrome 메뉴에서 앱 설치를 선택해 주세요.');
    }
  };
}
