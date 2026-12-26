// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newSong, withThemeLibrary } from '../../music/song';
import type { Editor } from '../compose/Composer';
import Finish from '../compose/Finish';
import Workspace from './Workspace';

let root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

function arrangement() {
  const song = withThemeLibrary(newSong(-1, 2));
  const part = song.parts[0];
  song.parts.push({ ...newSong(-1, 6).parts[0], role: '후렴', energy: 75 });
  const change = vi.fn<Editor['change']>();
  const setSectionVolume = vi.fn();
  const editor = {
    song,
    part,
    idx: 0,
    bar: 0,
    offset: 0,
    change,
    playing: 'all',
    playingBar: 2,
    transport: { playingId: 'all', stop: vi.fn(), setSectionVolume },
    notify: vi.fn(),
  } as unknown as Editor;
  return { editor, change, song, setSectionVolume };
}

it('재생 위치와 편집 대상이 달라도 연결점과 에너지 점은 실제 마디 수에 맞춘다', async () => {
  const { editor, change, song } = arrangement();
  const select = vi.fn();
  await act(async () =>
    root.render(<Workspace editor={editor} select={select} open={vi.fn()} theme={vi.fn()} />),
  );
  const blocks = document.querySelector<HTMLElement>('.st-blocks')!;
  expect(blocks.style.gridTemplateColumns).toBe('minmax(0, 2fr) minmax(0, 6fr)');
  expect(blocks.querySelector('[aria-pressed=true]')?.textContent).toContain('1–2마디');
  expect(blocks.querySelector('[aria-current=step]')?.textContent).toContain('3–8마디');
  for (const selector of ['.st-join', '.st-now', '.st-boundary']) {
    expect(document.querySelector<HTMLElement>(selector)?.style.left).toBe('25%');
  }
  const points = document.querySelectorAll<HTMLButtonElement>('.st-point');
  expect([...points].map((el) => el.style.left)).toEqual(['12.5%', '62.5%']);
  await act(async () => {
    points[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
  });
  expect(change.mock.calls[0][0].parts[1].energy).toBe(80);
  expect(song.parts[1].energy).toBe(75);
  await act(async () =>
    document.querySelector<HTMLButtonElement>('[aria-label="구간 뒤로"]')!.click(),
  );
  expect(change.mock.calls[1][0].parts).toEqual([...song.parts].reverse());
  await act(async () =>
    document.querySelector<HTMLButtonElement>('[aria-label="구간 삭제"]')!.click(),
  );
  expect(document.querySelector('[role=dialog] h2')?.textContent).toBe('1–2마디 삭제');
  expect(change).toHaveBeenCalledTimes(2);
  await act(async () => document.querySelector<HTMLButtonElement>('.modal-close')!.click());
  expect(change).toHaveBeenCalledTimes(2);
});

it('원본 사본을 추가하거나 선택 구간을 교체해도 기존 구간과 원본의 음은 보존된다', async () => {
  const { editor, change, song } = arrangement();
  const source = song.themes![0];
  source.melody[0] = 60;
  await act(async () =>
    root.render(<Workspace editor={editor} select={vi.fn()} open={vi.fn()} theme={vi.fn()} />),
  );
  await act(async () =>
    document.querySelector<HTMLButtonElement>('[aria-label^="곡에 사본 추가"]')!.click(),
  );
  await act(async () =>
    document.querySelector<HTMLButtonElement>('[aria-label^="선택 구간 교체"]')!.click(),
  );
  const [[added, insertIndex], [replaced, replaceIndex]] = change.mock.calls;
  expect(insertIndex).toBe(1);
  expect(replaceIndex).toBe(0);
  expect(added.parts).toHaveLength(3);
  expect(replaced.parts).toHaveLength(2);
  expect(added.parts[2]).toEqual(song.parts[1]);
  expect(replaced.parts[1]).toEqual(song.parts[1]);
  expect(added.parts[1].melody[0]).toBe(60);
  added.parts[1].melody[0] = 64;
  expect(replaced.parts[0].melody[0]).toBe(60);
  replaced.parts[0].melody[0] = 69;
  expect(source.melody[0]).toBe(60);
  expect(song.parts[0].melody[0]).toBeNull();
});

it('믹스는 변경될 구간만 세고, 드럼 음량을 조절하는 동안 미리 듣고 한 번 저장한다', async () => {
  const { editor, change, song, setSectionVolume } = arrangement();
  song.parts[1].volumes.drums = 0;
  song.parts.push(structuredClone(song.parts[0]));
  const setVolume = vi.fn();
  await act(async () =>
    root.render(
      <Finish {...editor} history={vi.fn()} study={false} setVolume={setVolume} select={vi.fn()} />,
    ),
  );
  expect(document.querySelectorAll('.mix-volume input')).toHaveLength(4);
  const apply = document.querySelector<HTMLButtonElement>('.mix-copy button')!;
  expect(apply.textContent).toContain('1개 구간 변경');
  await act(async () => apply.click());
  const next = change.mock.calls[0][0];
  expect(next.parts[1].volumes).toEqual(song.parts[0].volumes);
  expect(next.parts[1].energy).toBe(75);
  expect(next.parts[2]).toBe(song.parts[2]);
  expect(next.themes).toBe(song.themes);
  expect(song.parts[1].volumes.drums).toBe(0);
  const input = document.querySelector<HTMLInputElement>('[aria-label="드럼 음량"]')!;
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.value = '25';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(setSectionVolume).toHaveBeenCalledWith(0, 'drums', 0.25);
  expect(setVolume).not.toHaveBeenCalled();
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown', bubbles: true }));
  });
  expect(setVolume).toHaveBeenCalledExactlyOnceWith('drums', 0.25);
});
