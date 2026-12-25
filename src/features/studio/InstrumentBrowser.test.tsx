// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newSong } from '../../music/song';
import { defaultPlaybackLevels } from '../../audio/playbackLevels';
import type { Transport } from '../../audio/useTransport';
import InstrumentButton from './InstrumentButton';

let root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // jsdom has no top layer, but the actual dialog's events still run.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function button(label: string) {
  const target = [...document.querySelectorAll('button')].find((el) =>
    (el.getAttribute('aria-label') ?? el.textContent ?? '').startsWith(label),
  );
  if (!target) throw Error('버튼을 찾지 못했어요. ' + label);
  return target;
}
async function click(label: string) {
  await act(async () => button(label).click());
}
async function open() {
  const song = newSong(0);
  const original = structuredClone(song);
  const change = vi.fn();
  const start = vi.fn<Transport['start']>().mockResolvedValue(true);
  const prepareAudition = vi.fn<Transport['prepareAudition']>().mockResolvedValue(true);
  const stop = vi.fn();
  const transport = {
    start,
    prepareAudition,
    stop,
    levels: defaultPlaybackLevels,
  } as unknown as Transport;
  await act(async () => {
    root.render(
      <InstrumentButton song={song} part={song.parts[0]} transport={transport} change={change} />,
    );
  });
  await act(async () => {
    button('악기 탐색').click();
    await import('./InstrumentBrowser');
  });
  expect(document.querySelector('dialog[open]')).toBeTruthy();
  return { song, original, change, start, stop, prepareAudition };
}

it('원본과 후보를 반복 전환한 뒤 현재 파트의 후보만 한 번 적용한다', async () => {
  const { song, original, change, start, stop, prepareAudition } = await open();
  await click('클래식 기타');
  await click('합주');
  await click('2마디');
  await click('A기존 악기');
  await click('B후보 악기');
  expect(start).toHaveBeenCalledTimes(1);
  expect(prepareAudition).toHaveBeenLastCalledWith(
    expect.objectContaining({ parts: [expect.objectContaining({ instrument: 'studioGuitar' })] }),
    expect.objectContaining({ start: 0, end: 32, solo: undefined }),
  );
  await click('화음');
  await click('현악 합주');
  expect(change).not.toHaveBeenCalled();
  await click('화음에 B 적용');
  expect(change).toHaveBeenCalledExactlyOnceWith({ chordInstrument: 'studioStrings' });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(document.querySelector('dialog')).toBeNull();
  expect(song).toEqual(original);
});

it('즐겨찾기를 보관하고 닫을 때 후보와 재생을 취소한다', async () => {
  const { change, stop } = await open();
  await click('그랜드 피아노 · 스튜디오 녹음 즐겨찾기');
  await click('그랜드 피아노');
  await act(async () => {
    document.querySelector('dialog')!.dispatchEvent(new Event('cancel'));
  });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(change).not.toHaveBeenCalled();
  await click('악기 탐색');
  await click('즐겨찾기');
  expect(button('그랜드 피아노').getAttribute('aria-pressed')).toBe('false');
  expect(button('멜로디에 B 적용').disabled).toBe(true);
});

it('녹음 로드에 실패하면 대체 음색을 적용하지 않는다', async () => {
  const { start, change } = await open();
  start.mockResolvedValueOnce(false);
  await click('그랜드 피아노');
  expect(document.querySelector('[role=alert]')?.textContent).toContain('준비하지 못했어요');
  expect(button('멜로디에 B 적용').disabled).toBe(true);
  await click('A기존 악기');
  expect(button('멜로디에 B 적용').disabled).toBe(true);
  await click('원래대로');
  expect(document.querySelector('[role=alert]')).toBeNull();
  expect(change).not.toHaveBeenCalled();
});
