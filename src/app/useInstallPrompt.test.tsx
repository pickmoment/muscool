// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useInstallPrompt } from './useInstallPrompt';

const notify = vi.fn();
let root: Root;

function Menu() {
  const install = useInstallPrompt(notify);
  return install && <button onClick={install}>앱 설치</button>;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function offerInstall() {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn().mockResolvedValue({ outcome: 'dismissed' }),
  });
  await act(async () => {
    window.dispatchEvent(event);
  });
  return event;
}

it('Chrome이 설치를 제안한 뒤에만 버튼을 표시하고 한 번만 설치 창을 연다', async () => {
  await act(async () => root.render(<Menu />));
  expect(document.querySelector('button')).toBeNull();
  const offer = await offerInstall();
  expect(offer.defaultPrevented).toBe(true);
  expect(offer.prompt).not.toHaveBeenCalled();
  await act(async () => document.querySelector('button')!.click());
  expect(offer.prompt).toHaveBeenCalledOnce();
  expect(document.querySelector('button')).toBeNull();
  expect(notify).not.toHaveBeenCalled();

  await offerInstall();
  expect(document.querySelector('button')).toBeTruthy();
  await act(async () => {
    window.dispatchEvent(new Event('appinstalled'));
  });
  expect(document.querySelector('button')).toBeNull();
});

it('설치된 앱 창에서는 설치를 제안하지 않는다', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  await act(async () => root.render(<Menu />));
  const offer = await offerInstall();
  expect(offer.defaultPrevented).toBe(false);
  expect(document.querySelector('button')).toBeNull();
});
