// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { changeMeter, newSong } from '../../music/song';
import type { Work } from '../../storage/database';
import type { Transport } from '../../audio/useTransport';
import { defaultPlaybackLevels } from '../../audio/playbackLevels';
import { playbackCursor } from '../../audio/playbackCursor';
import { sounds } from '../../audio/score';
import Composer from './Composer';

async function mountEditor(song = newSong(-1, 4)) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  const start = vi.fn<Transport['start']>();
  const stop = vi.fn();
  let current!: Work;
  function TestEditor() {
    const [work, save] = useState<Work>(() => ({
      song,
      stage: 0,
      free: true,
      part: 0,
      versions: [],
      editorTab: '리듬',
    }));
    current = work;
    const [playingId, setPlayingId] = useState('');
    start.mockImplementation(async (_score, _range, _end, id) => {
      setPlayingId(id ?? '');
      return true;
    });
    stop.mockImplementation(() => setPlayingId(''));
    const transport = {
      start,
      stop,
      preview: vi.fn(),
      playingId,
      playing: !!playingId,
      step: playingId ? 16 : -1,
      levels: defaultPlaybackLevels,
    } as unknown as Transport;
    return <Composer work={work} save={save} transport={transport} status="" notify={vi.fn()} />;
  }
  const click = async (selector: string) =>
    act(async () => document.querySelector<HTMLButtonElement>(selector)!.click());
  const select = async (selector: string, value: string) =>
    act(async () => {
      const el = document.querySelector<HTMLSelectElement>(selector)!;
      el.value = value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  await act(async () => root.render(<TestEditor />));
  async function unmount() {
    await act(async () => root.unmount());
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  }
  return { start, stop, click, select, unmount, work: () => current };
}

it('변박의 박 경계를 마디 미리보기와 편집 격자에서 같은 비율로 나눈다', async () => {
  const song = changeMeter(newSong(-1, 2), { signature: '7/8 (2+3+2)', division: 3 })!;
  const { unmount } = await mountEditor(song);
  try {
    const beats = document.querySelectorAll<HTMLElement>(
      '.mc-bar-picker button:first-child .strip-beat',
    );
    const lines = document.querySelectorAll<HTMLElement>('.drum .mc-beat-divider');
    expect(document.querySelectorAll('.drum .mc-bar-divider')).toHaveLength(2);
    expect(Array.from(lines, (line) => line.style.gridColumnStart)).toEqual(['8', '17']);
    expect(Array.from(beats, (beat) => parseFloat(beat.style.left))).toEqual([
      expect.closeTo(200 / 7),
      expect.closeTo(500 / 7),
    ]);
  } finally {
    await unmount();
  }
});

it('빈 마디에서 반복을 시작한 뒤 이동·편집·되돌리기·범위 변경을 재시작 없이 반영한다', async () => {
  const { start, stop, click, select, unmount } = await mountEditor();
  try {
    await select('[aria-label="반복 시작 마디"]', '1');
    await select('[aria-label="반복 끝 마디"]', '3');
    await click('.mc-bar-loop button');
    const [score, range] = start.mock.calls[0];
    if (typeof score !== 'function') throw Error('실시간 악보가 필요해요.');
    const cursor = playbackCursor(score, range);
    expect(cursor.next()).toMatchObject({ step: 16, window: { start: 16, end: 64, loop: true } });
    expect(document.querySelector('.mc-measure-heading h2')?.textContent).toContain('1마디');
    await click('.mc-bar-picker button:nth-child(3)');
    await click('.drum .mc-cell');
    expect(document.querySelector('.mc-measure-heading h2')?.textContent).toContain('3마디');
    for (let i = 17; i < 32; i++) cursor.next();
    const hit = cursor.next()!;
    expect(sounds(hit.score, hit.step)).toMatchObject([{ drum: 'kick' }]);
    await click('[aria-label="되돌리기"]');
    expect(sounds(score(), 32)).toEqual([]);
    await click('[aria-label="다시 실행"]');
    expect(sounds(score(), 32)).toMatchObject([{ drum: 'kick' }]);
    const saveBar = '[aria-label="3마디 새 버전 저장"]';
    await click(saveBar);
    await click('.drum .mc-cell');
    await click(saveBar);
    await click('.drum .mc-cell:nth-of-type(3)');
    await click(saveBar);
    expect(document.querySelectorAll('.mc-bar-slot')).toHaveLength(3);
    await click('[aria-label="3마디 버전 1 불러오기"]');
    expect(sounds(score(), 32)).toMatchObject([{ drum: 'kick' }]);
    expect(sounds(score(), 33)).toEqual([]);
    await click('[aria-label="3마디 버전 2 불러오기"]');
    expect(sounds(score(), 32)).toEqual([]);
    await click('[aria-label="3마디 버전 2 삭제"]');
    expect(document.querySelector('[aria-label="3마디 버전 2 불러오기"]')).toBeNull();
    await click('[aria-label="3마디 버전 3 불러오기"]');
    expect(sounds(score(), 33)).toMatchObject([{ drum: 'kick' }]);
    await click('.mc-bar-versions .mc-link');
    expect(document.querySelectorAll('.mc-bar-slot')).toHaveLength(3);
    await click('[aria-label="되돌리기"]');
    expect(sounds(score(), 33)).toEqual([]);
    await select('[aria-label="반복 끝 마디"]', '2');
    for (let i = 33; i < 48; i++) cursor.next();
    expect(cursor.next()).toMatchObject({ step: 16, repeat: true });
    await click('[aria-label="2마디 편집"]');
    expect(document.querySelectorAll('.mc-bar-slot')).toHaveLength(0);
    await click('[aria-label="2마디 새 버전 저장"]');
    expect(document.querySelector('[aria-label="2마디 버전 1 불러오기"]')).toBeTruthy();
    await click('[aria-label="3마디 편집"]');
    expect(document.querySelectorAll('.mc-bar-slot')).toHaveLength(3);
    await click('.mc-measure-elements button:first-child');
    await select('.mc-loop-edit select', 'oboe');
    expect(score()).toMatchObject({ parts: [{ instrument: 'oboe' }] });
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    await click('.mc-bar-loop button');
    expect(stop).toHaveBeenCalledTimes(1);
  } finally {
    await unmount();
  }
});

const openCreator = '.mc-measure-length .mc-btn';
const closeCreator = '[aria-label="새 마디 패널 닫기"]';
const continuation = '.mc-new-bar-methods label:nth-child(5) input';
const candidateB = '.mc-new-bar-candidate:nth-child(2)';

it('두 마디를 반복하며 후보를 전환하고 선택한 B와 나머지 버전을 한 마디에 함께 넣는다', async () => {
  const { start, stop, click, select, unmount, work } = await mountEditor();
  try {
    await click('.mc-bar-picker button:nth-child(2)');
    await click('.drum .mc-cell');
    await click('[aria-label="2마디 새 버전 저장"]');
    const saved = work().barVersions!['theme-1'];
    await click('.mc-bar-picker button:first-child');
    await select('[aria-label="반복 끝 마디"]', '3');
    await click('.mc-bar-loop button');
    const [score, range] = start.mock.calls[0];
    if (typeof score !== 'function') throw Error('실시간 악보가 필요해요.');
    const cursor = playbackCursor(score, range);
    const original = work();
    await click(openCreator);
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    await click(continuation);
    const a = score();
    expect(cursor.next()?.window).toMatchObject({ start: 0, end: 32, loop: true });
    expect(document.querySelectorAll('.mc-new-bar-candidate')).toHaveLength(3);
    await click(candidateB);
    expect(score()).not.toEqual(a);
    expect(document.querySelector('.mc-new-bar-position [aria-current]')?.textContent).toBe(
      '후보 B',
    );
    const firstB = score();
    await click('.mc-new-bar-layers label:nth-child(2) input');
    expect(document.querySelector(candidateB)?.getAttribute('aria-pressed')).toBe('true');
    expect(score()).not.toEqual(firstB);
    await click('.mc-new-bar-audition .mc-link');
    expect(document.querySelector('.mc-new-bar-candidate')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(work()).toBe(original);
    await click(closeCreator);
    expect(cursor.next()?.window.end).toBe(64);
    expect(score()).toEqual(original.song);
    expect(stop).not.toHaveBeenCalled();
    await click(openCreator);
    await click(continuation);
    await click(candidateB);
    const chosen = score();
    await click('.mc-new-bar-actions .mc-btn');
    expect(work().song.parts[0].harmony.chords).toHaveLength(5);
    expect(work().editorBar).toBe(1);
    expect(work().barVersions!['theme-2']).toEqual(saved);
    expect(work().barVersions!['theme-1'].map((v) => v.number)).toEqual([1, 2, 3]);
    expect(
      document.querySelector('[aria-label="2마디 버전 2 불러오기"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(cursor.next()?.window.end).toBe(32);
    expect(score()).toMatchObject({ parts: (chosen as Work['song']).parts });
    await click('[aria-label="되돌리기"]');
    expect(work().barVersions).toEqual(original.barVersions);
    expect(cursor.next()?.window.end).toBe(64);
    await click('[aria-label="다시 실행"]');
    expect(work().barVersions!['theme-2']).toEqual(saved);
    expect(document.querySelectorAll('.mc-bar-slot')).toHaveLength(3);
    await click('[aria-label="2마디 버전 1 불러오기"]');
    expect(score()).toMatchObject({ parts: (a as Work['song']).parts });
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
  } finally {
    await unmount();
  }
});

it('멈춘 곡에서 시작한 미리 듣기는 닫으면 멈추고 확정하면 이어진다', async () => {
  const { start, stop, click, unmount, work } = await mountEditor();
  try {
    await click(openCreator);
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    await click(continuation);
    await click(candidateB);
    expect(start).toHaveBeenCalledTimes(1);
    await click(closeCreator);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(work().song.parts[0].harmony.chords).toHaveLength(4);
    await click(openCreator);
    await click(continuation);
    await click(candidateB);
    await click('.mc-new-bar-actions .mc-primary');
    expect(start).toHaveBeenCalledTimes(2);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(work().song.parts[0].harmony.chords).toHaveLength(5);
    expect(work().barVersions).toEqual({});
    expect(document.querySelector('.mc-bar-loop')?.getAttribute('data-active')).toBe('true');
  } finally {
    await unmount();
  }
});

it('주제 사이를 오가며 편집하고 반복 재생 중에 마디와 버전을 함께 옮긴다', async () => {
  const song = newSong(-1, 2);
  const other = newSong(-1, 3).parts[0];
  other.harmony.chords = ['C', 'G', 'F'];
  song.themes = [structuredClone(song.parts[0]), other];
  const { start, stop, click, select, unmount, work } = await mountEditor(song);
  const jump = '[aria-label="편집할 마디로 이동"]';
  const buttons = '.mc-bar-picker button';
  try {
    expect(document.querySelector<HTMLButtonElement>('[aria-label="이전 마디로"]')?.disabled).toBe(
      true,
    );
    await select(jump, '1');
    await click('[aria-label="다음 마디로"]');
    expect(work()).toMatchObject({ part: 1, editorBar: 0 });
    await click('[aria-label="이전 마디로"]');
    expect(work()).toMatchObject({ part: 0, editorBar: 1 });
    await select(jump, '4');
    expect(document.querySelector<HTMLButtonElement>('[aria-label="다음 마디로"]')?.disabled).toBe(
      true,
    );
    await click('[aria-label="5마디 새 버전 저장"]');
    await act(async () => {
      document
        .querySelectorAll(buttons)[2]
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    });
    expect(document.activeElement).toBe(document.querySelector(buttons));
    await click('[aria-label="3마디 새 버전 저장"]');
    const versions = work().barVersions!;
    await select('[aria-label="반복 끝 마디"]', '4');
    await click('.mc-bar-loop button');
    const [score, range] = start.mock.calls[0];
    if (typeof score !== 'function') throw Error('실시간 악보가 필요해요.');
    const cursor = playbackCursor(score, range);
    expect(cursor.next()?.window).toMatchObject({ start: 32, end: 80 });
    await select('[aria-label="3마디 순서 변경"]', '2');
    expect(work().song.themes![1].harmony.chords).toEqual(['G', 'F', 'C']);
    expect(work().song.parts).toEqual(song.parts);
    expect(work().editorBar).toBe(2);
    expect(work().barVersions).toEqual({
      'theme-3': versions['theme-4'],
      'theme-4': versions['theme-2'],
    });
    expect(cursor.next()).toMatchObject({
      step: 33,
      window: { start: 32, end: 80 },
      score: { parts: work().song.themes },
    });
    await click('[aria-label="되돌리기"]');
    expect(work().barVersions).toEqual(versions);
    expect(work().editorBar).toBe(0);
    await click('[aria-label="다시 실행"]');
    expect(work().editorBar).toBe(2);
    const dataTransfer = { setData: vi.fn() };
    async function drag(index: number, type: string) {
      await act(async () => {
        document
          .querySelectorAll(buttons)
          [index].dispatchEvent(
            Object.assign(new Event(type, { bubbles: true, cancelable: true }), { dataTransfer }),
          );
      });
    }
    await click('.mc-bar-picker button:first-child');
    await click('[aria-label="3마디 새 버전 저장"]');
    await click('[aria-label="3마디 버전 1 삭제"]');
    expect(document.querySelector('.mc-bar-versions .mc-link')).toBeTruthy();
    await drag(2, 'dragstart');
    await drag(0, 'dragover');
    expect(document.querySelector(buttons)?.getAttribute('data-drop')).toBe('true');
    await drag(0, 'drop');
    expect(document.querySelector('.mc-bar-versions .mc-link')).toBeNull();
    expect(work().song.themes![1].harmony.chords).toEqual(['C', 'G', 'F']);
    expect(work().barVersions).toEqual({ ...versions, 'theme-3': [] });
    expect(work().editorBar).toBe(0);
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
  } finally {
    await unmount();
  }
});

async function openTexture() {
  const open = Array.from(document.querySelectorAll('button')).find((button) =>
    button.textContent?.includes('구간 텍스처 설계'),
  );
  await act(async () => open!.click());
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  expect(document.querySelector('.texture-modal .tx-grid')).toBeTruthy();
}

const txOriginal = '.texture-modal .rg-actions button:first-child';
const txCandidate = '.texture-modal .rg-actions button:nth-child(2)';
const txApply = '.texture-modal .rg-actions .primary-button';
const txCancel = '.texture-modal .rg-actions button:nth-child(3)';
const txScope = '[aria-label="텍스처 듣기 범위"]';
const firstMelody = '.tx-grid [aria-label^="1마디 멜로디"]';

it('원본을 들으며 텍스처를 바꾸면 화면과 재생이 함께 바뀌고 곡에는 적용할 때만 저장한다', async () => {
  const { start, click, select, work, unmount } = await mountEditor(newSong(0));
  try {
    const before = work().song;
    await openTexture();
    await click('.texture-modal .rg-footer input[type="checkbox"]');
    await click(txOriginal);
    const [score, range] = start.mock.calls[0];
    if (typeof score !== 'function') throw Error('실시간 악보가 필요해요.');
    const cursor = playbackCursor(score, range);
    expect(sounds(score(), 0)).toEqual(sounds(before, 0));
    await click('.texture-modal .tx-tools button:first-child');
    expect(
      document.querySelector('[aria-label="1마디 에너지"]')?.getAttribute('aria-valuenow'),
    ).toBe('20');
    expect(document.querySelector(txCandidate)?.getAttribute('aria-pressed')).toBe('true');
    expect(sounds(score(), 0).map((event) => event.channel)).toEqual([0]);
    await click(firstMelody);
    expect(document.querySelector(firstMelody)?.getAttribute('data-mode')).toBe('rest');
    expect(sounds(score(), 0)).toEqual([]);
    await select(txScope, '선택 마디');
    expect(document.querySelector('.tx-silence')).toBeTruthy();
    expect(cursor.next()?.window).toMatchObject({ start: 0, end: 16, loop: true });
    await click(txOriginal);
    expect(sounds(score(), 0)).toEqual(sounds(before, 0));
    expect(document.querySelector(firstMelody)?.getAttribute('data-mode')).toBe('rest');
    expect(document.querySelector('.tx-silence')).toBeNull();
    await click(txCandidate);
    expect(sounds(score(), 0)).toEqual([]);
    await click('[aria-label="1마디 원본 잠금"]');
    expect(sounds(score(), 0)).toEqual(sounds(before, 0));
    await click('[aria-label="1마디 원본 잠금"]');
    expect(sounds(score(), 0)).toEqual([]);
    expect(start).toHaveBeenCalledTimes(1);
    expect(work().song).toBe(before);
    await click(txApply);
    expect(sounds(work().song, 0)).toEqual([]);
    expect(work().song.parts[0].melody).toEqual(before.parts[0].melody);
    await openTexture();
    expect(document.querySelector(firstMelody)?.getAttribute('data-mode')).toBe('rest');
    await click(txCancel);
    await click('[aria-label="되돌리기"]');
    expect(work().song.parts).toEqual(before.parts);
  } finally {
    await unmount();
  }
});

it('실행 중인 마디 루프로 텍스처 후보를 듣고 취소하거나 적용해도 재생 위치와 범위를 유지한다', async () => {
  const { start, stop, click, select, work, unmount } = await mountEditor(newSong(0));
  try {
    const before = work().song;
    await select('[aria-label="반복 시작 마디"]', '1');
    await select('[aria-label="반복 끝 마디"]', '2');
    await click('.mc-bar-loop button');
    const [score, range] = start.mock.calls[0];
    if (typeof score !== 'function') throw Error('실시간 악보가 필요해요.');
    const cursor = playbackCursor(score, range);
    expect(cursor.next()?.step).toBe(16);
    await openTexture();
    expect(document.querySelector<HTMLSelectElement>(txScope)?.value).toBe('현재 루프');
    const melody = '[aria-label^="2마디 멜로디"]';
    await click('.tx-grid ' + melody);
    expect(sounds(score(), 16).some((e) => e.channel === 0)).toBe(false);
    expect(cursor.next()).toMatchObject({ step: 17, window: { start: 16, end: 48, loop: true } });
    await select(txScope, '선택 마디');
    expect(cursor.next()?.window).toMatchObject({ start: 16, end: 32 });
    await click(txCancel);
    expect(cursor.next()).toMatchObject({ step: 19, window: { start: 16, end: 48, loop: true } });
    expect(score()).toEqual(before);
    expect(work().song).toBe(before);
    await openTexture();
    await click('.tx-grid ' + melody);
    await click(txApply);
    expect(sounds(score(), 16).some((e) => e.channel === 0)).toBe(false);
    expect(work().song.parts[0].texture?.[1]?.layers).toEqual({ melody: false });
    expect(cursor.next()?.step).toBe(20);
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
  } finally {
    await unmount();
  }
});

it('텍스처 곡선을 그리는 도중 연주와 파트 표시가 함께 바뀌고 드래그 취소 시 복구한다', async () => {
  const { start, click, work, unmount } = await mountEditor(newSong(0));
  try {
    await openTexture();
    await click(txOriginal);
    const [score] = start.mock.calls[0];
    if (typeof score !== 'function') throw Error('실시간 악보가 필요해요.');
    const plot = document.querySelector<HTMLElement>('.texture-modal .ec-plot')!;
    plot.setPointerCapture = vi.fn();
    const bounds = () => new DOMRect(0, 0, 400, 100);
    plot.getBoundingClientRect = bounds;
    document.querySelector<HTMLElement>('.texture-modal .ec-scroll')!.getBoundingClientRect =
      bounds;
    const point = (type: string, x: number, y: number) => sendPointer(plot, type, x, y);
    const kick = document.querySelector('.tx-grid [aria-label^="1마디 킥"]')!;
    await point('pointerdown', 50, 80);
    expect(sounds(score(), 0).map((e) => e.channel)).toEqual([0]);
    expect(kick.getAttribute('data-mode')).toBe('off');
    await point('pointermove', 350, 20);
    expect(
      document.querySelector('[aria-label="2마디 에너지"]')?.getAttribute('aria-valuenow'),
    ).toBe('40');
    expect(sounds(score(), 16).some((e) => e.channel === 2)).toBe(false);
    await point('pointercancel', 350, 20);
    expect(score()).toEqual(work().song);
    expect(kick.getAttribute('data-mode')).toBe('full');
    expect(document.querySelector<HTMLButtonElement>(txApply)?.disabled).toBe(true);
    await point('pointerdown', 50, 80);
    await point('pointerup', 350, 20);
    await click(txApply);
    expect(work().song.parts[0].texture?.map((t) => t?.energy)).toEqual([20, 40, 60, 80]);
  } finally {
    await unmount();
  }
});

async function sendPointer(target: Element, type: string, clientX: number, clientY: number) {
  await act(async () => {
    target.dispatchEvent(
      Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY }), {
        isPrimary: true,
        pointerId: 1,
      }),
    );
  });
}

it('곡선 점은 옆으로 흔들려도 선택한 한 마디만 바꾸고 마디 번호는 잠그지 않는다', async () => {
  const { click, work, unmount } = await mountEditor(newSong(0));
  try {
    await openTexture();
    await click('[aria-label="2마디 파트 선택"]');
    expect(
      document.querySelector('[aria-label="2마디 원본 잠금"]')?.getAttribute('aria-pressed'),
    ).toBe('false');
    const plot = document.querySelector<HTMLElement>('.texture-modal .ec-plot')!;
    plot.setPointerCapture = vi.fn();
    const bounds = () => new DOMRect(0, 0, 400, 100);
    plot.getBoundingClientRect = bounds;
    document.querySelector<HTMLElement>('.texture-modal .ec-scroll')!.getBoundingClientRect =
      bounds;
    const handle = document.querySelector('[aria-label="2마디 에너지"]')!;
    await sendPointer(handle, 'pointerdown', 150, 7);
    await sendPointer(plot, 'pointermove', 275, 67);
    expect(handle.getAttribute('aria-valuenow')).toBe('40');
    await sendPointer(plot, 'pointerup', 275, 67);
    expect(document.querySelector<HTMLInputElement>('[aria-label="선택 마디 에너지"]')?.value).toBe(
      '40',
    );
    await click(txApply);
    expect(work().song.parts[0].texture).toEqual([null, { energy: 40 }, null, null]);
  } finally {
    await unmount();
  }
});

it('같은 칸을 다시 누르면 켜지고 가로로 칠할 때 잠긴 마디와 취소한 범위는 보존한다', async () => {
  const { click, work, unmount } = await mountEditor(newSong(0));
  try {
    await openTexture();
    const grid = document.querySelector<HTMLElement>('.texture-modal .tx-grid')!;
    grid.setPointerCapture = vi.fn();
    const cells = [...grid.querySelectorAll<HTMLElement>('.tx-row')][0].querySelectorAll('button');
    cells[0].getBoundingClientRect = () => new DOMRect(0, 0, 97, 34);
    const modes = () => [...cells].map((b) => b.dataset.mode);
    await click(firstMelody);
    expect(modes()[0]).toBe('rest');
    await click(firstMelody);
    expect(modes()[0]).toBe('join');
    await click('.texture-modal .tx-tools button:first-child');
    await click('[aria-label="2마디 원본 잠금"]');
    await sendPointer(cells[0], 'pointerdown', 50, 15);
    await sendPointer(grid, 'pointermove', 350, 15);
    expect(modes()).toEqual(['rest', 'full', 'rest', 'rest']);
    await sendPointer(grid, 'pointermove', 250, 15);
    expect(modes()).toEqual(['rest', 'full', 'rest', 'full']);
    await sendPointer(grid, 'pointercancel', 250, 15);
    expect(modes()).toEqual(['join', 'full', 'full', 'full']);
    await sendPointer(cells[0], 'pointerdown', 50, 15);
    await sendPointer(grid, 'pointerup', 350, 15);
    expect(modes()).toEqual(['rest', 'full', 'rest', 'rest']);
    const automatic = [...document.querySelectorAll<HTMLButtonElement>('.tx-tools button')].find(
      (b) => b.textContent === '파트 모두 자동',
    )!;
    await act(async () => automatic.click());
    expect(modes()).toEqual(['full', 'full', 'full', 'full']);
    expect(automatic.disabled).toBe(true);
    await click('[aria-label="2마디 원본 잠금"]');
    await click(txApply);
    expect(work().song.parts[0].texture).toEqual([
      { energy: 20 },
      { energy: 40 },
      { energy: 70 },
      null,
    ]);
  } finally {
    await unmount();
  }
});

async function compareCandidates() {
  await act(async () =>
    document.querySelector<HTMLButtonElement>('.measure-tools [aria-label="후보 비교"]')!.click(),
  );
  await act(async () => {
    await vi.dynamicImportSettled();
  });
}

it('후보 A와 B가 같은 재생을 공유하고 취소·적용 후 원래 범위로 돌아간다', async () => {
  const { click, select, start, stop, work, unmount } = await mountEditor();
  try {
    await select('[aria-label="반복 시작 마디"]', '0');
    await select('[aria-label="반복 끝 마디"]', '3');
    await click('.mc-bar-loop button');
    await click('.mc-bar-picker button:nth-child(3)');
    const original = work().song;
    const [score, range] = start.mock.calls[0];
    if (typeof score !== 'function' || !range) throw Error('실시간 악보가 필요해요.');
    const drums = () => {
      const song = score();
      if (!('parts' in song)) throw Error('마디 악보가 필요해요.');
      return song.parts[0].drums;
    };
    const full = { start: 0, end: 64, loop: true };
    const bar = { start: 32, end: 48, loop: true };
    expect(range.liveRange?.()).toMatchObject(full);
    await compareCandidates();
    await click('.ideas-compare > button:nth-child(2)');
    const changed = drums();
    expect(changed).not.toEqual(original.parts[0].drums);
    expect(document.querySelectorAll('.drum [data-changed=true]').length).toBeGreaterThan(0);
    expect(work().song).toBe(original);
    expect(range.liveRange?.()).toMatchObject(bar);
    await click('.ideas-compare > button:first-child');
    expect(drums()).toEqual(original.parts[0].drums);
    expect(range.liveRange?.()).toMatchObject(bar);
    await act(async () => {
      document
        .querySelector('.ideas-compare > button:first-child')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(work().song).toBe(original);
    expect(range.liveRange?.()).toMatchObject(full);
    expect(document.querySelector('.ideas-compare')).toBeNull();
    await compareCandidates();
    await click('.ideas-compare > button:nth-child(2)');
    await click('.ideas-decide .mc-primary');
    expect(work().song.parts[0].drums).toEqual(changed);
    expect(range.liveRange?.()).toMatchObject(full);
    await click('[aria-label="되돌리기"]');
    expect(work().song.parts[0].drums).toEqual(original.parts[0].drums);
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
  } finally {
    await unmount();
  }
});

it('상단에서 재생을 재개하면 선택 후보가 들리고 정지한 채 적용하면 다시 시작하지 않는다', async () => {
  const { click, start, work, unmount } = await mountEditor();
  try {
    await click('.mc-measure-elements button:first-child');
    await click('[aria-label="버전"]');
    await click('[aria-label="1마디 새 버전 저장"]');
    await compareCandidates();
    await click('.ideas-compare > button:nth-child(2)');
    expect(document.querySelector('.mc-note-bar[data-changed=true]')).toBeTruthy();
    const [initial] = start.mock.calls[0];
    if (typeof initial !== 'function') throw Error('실시간 악보가 필요해요.');
    const preview = initial();
    await click('.transport-play');
    await click('.transport-play');
    const [resume] = start.mock.calls[1];
    if (typeof resume !== 'function') throw Error('실시간 악보가 필요해요.');
    expect(resume()).toEqual(preview);
    expect(resume()).not.toEqual(work().song);
    await click('.transport-play');
    await click('.ideas-decide .mc-primary');
    expect(start).toHaveBeenCalledTimes(2);
    const melody = work().song.parts[0].melody;
    expect(melody.some(Boolean)).toBe(true);
    await click('[aria-label="버전"]');
    await click('[aria-label="1마디 버전 1 불러오기"]');
    expect(work().song.parts[0].melody.some(Boolean)).toBe(false);
    await click('.mc-bar-versions .mc-btn:last-child');
    expect(work().song.parts[0].melody).toEqual(melody);
  } finally {
    await unmount();
  }
});

it('채워진 칸에서 방향키로 초점만 옮기고 Shift와 함께 누르면 음표를 옮긴다', async () => {
  const { click, work, unmount } = await mountEditor();
  const arrow = async (key: string, shiftKey = false) =>
    act(async () => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }),
      );
    });
  try {
    await click('.mc-measure-elements button:first-child');
    const cells = document.querySelectorAll<HTMLButtonElement>('.mc-roll .mc-cell');
    await act(async () => {
      cells[0].focus();
      cells[0].click();
    });
    const first = work().song.parts[0].melody[0];
    expect(first).toBeTruthy();
    await arrow('ArrowRight');
    expect(document.activeElement).toEqual(cells[1]);
    expect(work().song.parts[0].melody[0]).toBe(first);
    await arrow('ArrowLeft');
    await arrow('ArrowDown', true);
    expect(document.activeElement).toEqual(cells[16]);
    expect(work().song.parts[0].melody[0]).toBeLessThan(first!);
  } finally {
    await unmount();
  }
});

it('공통 재생부에서 범위 반복을 끄고 안내와 마디를 바꿔도 재생 위치가 유지된다', async () => {
  const { start, stop, select, click, work, unmount } = await mountEditor();
  try {
    expect(document.querySelectorAll('.mc-bar-loop')).toHaveLength(1);
    await select('[aria-label="반복 시작 마디"]', '1');
    await select('[aria-label="반복 끝 마디"]', '2');
    await click('.transport-play');
    const [, range] = start.mock.calls[0];
    await click('.transport-repeat');
    await click('[aria-label="편집 안내"]');
    await click('.mc-bar-picker button:last-child');
    expect(work().free).toBe(false);
    expect(work().editorBar).toBe(3);
    expect(range?.liveRange?.()).toMatchObject({ start: 16, end: 48, loop: false });
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    await select('[aria-label="재생 대상"]', 'measure');
    expect(stop).toHaveBeenCalledTimes(1);
    await click('.transport-play');
    expect(start.mock.calls[1][1]?.liveRange?.()).toMatchObject({ start: 48, end: 64 });
  } finally {
    await unmount();
  }
});

it('곡 구성의 사본 위치와 원본을 구분하고 믹스에서 내보내기에 초점을 맞춘다', async () => {
  const original = newSong(-1, 4);
  original.parts[0].melody[0] = 60;
  const { click, select, work, start, unmount } = await mountEditor(original);
  vi.stubGlobal('scrollTo', vi.fn());
  try {
    await click('.mc-stages button:nth-child(2)');
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    await click('.st-name .st-dark');
    expect(work().editorSection).toBe(true);
    await click('.mc-bar-picker button:nth-child(3)');
    await click('.drum .mc-cell');
    expect(work().song.parts[0].drums.kick[32]).toBe(true);
    expect(work().song.themes?.[0].drums.kick[32]).toBe(false);
    await click('.project-back');
    expect(work().editorSection).toBe(false);
    await click('.mc-stages button:first-child');
    await select('[aria-label="조성"]', '2');
    expect(work().song.parts[0].melody[0]).toBe(62);
    expect(work().song.themes?.[0].melody[0]).toBe(62);
    await select('[aria-label="재생 대상"]', 'all');
    await click('.transport-play');
    const [score] = start.mock.calls[0];
    if (typeof score !== 'function') throw Error('원본의 실시간 재생이 필요합니다');
    expect(score()).toMatchObject({ parts: work().song.themes });
    await click('.project-export');
    expect(work().stage).toBe(3);
    expect(document.activeElement?.id).toBe('mix-export');
    expect(document.querySelectorAll('.mc-bar-loop')).toHaveLength(1);
  } finally {
    await unmount();
  }
});
