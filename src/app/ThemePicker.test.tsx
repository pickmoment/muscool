// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ThemePicker } from './ThemePicker';

const html = document.documentElement;
let root: Root;
let device: EventTarget & { matches: boolean };

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  device = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal('matchMedia', () => device);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  delete html.dataset.theme;
  delete html.dataset.appearance;
  html.style.removeProperty('color-scheme');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.removeItem('muscool-theme');
});

async function choose(value: string) {
  const picker = document.querySelector<HTMLSelectElement>('select[aria-label="화면 테마"]')!;
  picker.value = value;
  await act(async () => {
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function setDeviceLight(matches: boolean) {
  device.matches = matches;
  device.dispatchEvent(new Event('change'));
}

it('기기 설정에서는 화면 밝기 변경을 따르고 직접 선택하면 그 테마를 유지한다', async () => {
  await act(async () => root.render(<ThemePicker />));
  expect(html.dataset.theme).toBe('light');
  setDeviceLight(false);
  expect(html.dataset.theme).toBe('dark');
  await choose('light');
  expect(localStorage.getItem('muscool-theme')).toBe('light');
  setDeviceLight(true);
  setDeviceLight(false);
  expect(html.dataset.theme).toBe('light');
  expect(html.style.colorScheme).toBe('light');
  await choose('system');
  expect(localStorage.getItem('muscool-theme')).toBeNull();
  expect(html.dataset.theme).toBe('dark');
  setDeviceLight(true);
  expect(html.dataset.theme).toBe('light');
});

it('첫 화면에 적용된 선택을 메뉴에도 표시한다', async () => {
  html.dataset.appearance = 'dark';
  await act(async () => root.render(<ThemePicker />));
  expect(document.querySelector('select')?.value).toBe('dark');
  expect(html.dataset.theme).toBe('dark');
});

it('저장소가 차단돼도 화면을 옮기는 동안 테마를 유지한다', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Blocked', 'SecurityError');
  });
  await act(async () => root.render(<ThemePicker />));
  await choose('dark');
  await act(async () => root.render(<ThemePicker key="editor" />));
  expect(html.dataset.theme).toBe('dark');
  expect(document.querySelector('select')?.value).toBe('dark');
});
