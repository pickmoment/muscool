// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { newSong, withThemeLibrary } from '../../music/song';
import type { Editor } from './Composer';
import Dynamics from './Dynamics';

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it('같은 범위의 원본과 후보를 비교하고 취소와 적용을 구분한다', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  const song = withThemeLibrary(newSong(0));
  song.parts.push({ ...newSong(2).parts[0], role: '후렴' });
  const start = vi.fn();
  const change = vi.fn();
  const editor = {
    song,
    idx: 1,
    part: song.parts[1],
    bar: 1,
    transport: { start, stop: vi.fn(), playingId: '', step: -1 },
    playing: '',
    change,
    notify: vi.fn(),
  } as unknown as Editor;
  async function click(label: string) {
    const target = Array.from(document.querySelectorAll('button')).find(
      (el) => el.textContent === label,
    );
    if (!target) throw Error(label);
    await act(async () => target.click());
  }
  await act(async () => root.render(<Dynamics editor={editor} />));
  await click('강약 곡선');
  await click('점점 크게');
  await click('원본 듣기');
  await click('후보 듣기');
  for (const [, range] of start.mock.calls)
    expect(range).toMatchObject({ start: 64, end: 128, loop: false });
  expect(start.mock.calls[0][0]()).toBe(song);
  expect(start.mock.calls[1][0]().parts[1].dynamics).toEqual([40, 60, 80, null]);
  await click('취소');
  expect(change).not.toHaveBeenCalled();
  await click('강약 곡선');
  const slider = document.querySelector('[aria-label="6마디 강약"]')!;
  await act(async () => {
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  });
  expect(slider.getAttribute('aria-valuenow')).toBe('95');
  await click('강약 적용');
  expect(change).toHaveBeenCalledTimes(1);
  expect(change.mock.calls[0][0].parts[1].dynamics).toEqual([null, 95, null, null]);
  expect(song.parts[1].dynamics).toBeUndefined();
  await act(async () => root.unmount());
});
