// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defaultPlaybackLevels } from '../../audio/playbackLevels';
import type { Transport } from '../../audio/useTransport';
import { lessons } from '../../content/lessons';
import { addSection, startCourse } from '../../music/course';
import { newSong, songLength } from '../../music/song';
import type { Work } from '../../storage/database';
import { Collection } from '../compose/Collection';
import LessonDetail from '../lessons/LessonDetail';
import Launcher from './Launcher';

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

async function click(label: string) {
  const button = [...document.querySelectorAll('button')].find(
    (item) =>
      !item.closest('[hidden]') &&
      (item.getAttribute('aria-label') ?? item.textContent)?.trim().startsWith(label),
  );
  if (!button) throw new Error(`버튼을 찾을 수 없어요 · ${label}`);
  await act(async () => button.click());
}

function work(name: string, updatedAt: number, finished = false): Work {
  return {
    song: { ...newSong(-1), name, updatedAt, finished },
    versions: [],
    part: 0,
    stage: 0,
    free: true,
  };
}

function mockTransport() {
  return {
    playing: false,
    playingId: '',
    step: -1,
    start: vi.fn<Transport['start']>().mockResolvedValue(true),
    stop: vi.fn(),
    preview: vi.fn(),
    previewChord: vi.fn(),
    setSectionVolume: vi.fn(),
    levels: defaultPlaybackLevels,
  } satisfies Transport;
}

it('시작 방법을 오가도 멜로디를 유지하고 접은 방법의 이름을 보여 준다', async () => {
  const transport = mockTransport();
  const active = { ...work('저녁 산책', 2), editorBar: 2, editorTab: '화음' as const };
  const create = vi.fn();
  await act(async () =>
    root.render(<Launcher active={active} create={create} transport={transport} />),
  );
  expect(document.querySelector('.seed-resume')?.textContent).toContain(
    '원본 주제 1 · 3마디 · 화음',
  );
  await click('C4');
  await click('다른 시작 방법 8가지');
  await click('자유 작곡');
  await click('다른 시작 방법 8가지');
  expect(document.querySelector('.seed-more strong')?.textContent).toBe('자유 작곡');
  await click('멜로디');
  await click('이 멜로디로 시작');
  expect(create.mock.calls[0][0].parts[0].melody[0]).toBe(60);
});

it('명상 음악은 재생 중에 바꾼 가락과 배경음으로 편집을 시작한다', async () => {
  const transport = mockTransport();
  const create = vi.fn();
  await act(async () => root.render(<Launcher create={create} transport={transport} />));
  await click('명상 음악');
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  await click('미리 듣기');
  const current = transport.start.mock.calls[0][0];
  if (typeof current !== 'function') throw Error('미리 듣기 악보가 없어요.');
  await click('바다 호흡');
  const original = current() as Work['song'];
  await click('포근하게');
  await click('자연음만 듣기');
  expect(transport.start.mock.calls[1][1]).toMatchObject({ natureOnly: true, loop: true });
  await click('다른 가락');
  expect((current() as Work['song']).parts[0].melody).not.toEqual(original.parts[0].melody);
  await click('이 곡으로 시작');
  expect(create.mock.calls[0][0]).toMatchObject({
    name: '바다 호흡',
    bpm: 56,
    meditation: { nature: 'waves', tone: { bass: 4, treble: -7, speed: 90 } },
    parts: (current() as Work['song']).parts,
  });
});

it('보관함은 검색과 상태를 함께 적용하고 재생과 편집을 분리한다', async () => {
  const transport = mockTransport();
  const older = work('저녁 산책', 10);
  const newest = work('아침 산책', 30, true);
  const third = work('별빛', 20);
  const render = () =>
    act(async () =>
      root.render(
        <Collection
          works={[older, newest, third]}
          transport={transport}
          create={vi.fn()}
          remove={vi.fn()}
          notify={vi.fn()}
        />,
      ),
    );
  const titles = () =>
    [...document.querySelectorAll('.library-title h2')].map((title) => title.textContent);
  await render();
  expect(titles()).toEqual(['아침 산책', '별빛', '저녁 산책']);
  await click('만드는 중');
  const search = document.querySelector<HTMLInputElement>('input[type="search"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, '산책');
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(titles()).toEqual(['저녁 산책']);
  await click('저녁 산책 듣기');
  expect(transport.start).toHaveBeenCalledWith(
    older.song,
    { start: 0, end: songLength(older.song), loop: false },
    undefined,
    `library-${older.song.id}`,
  );
  expect(document.querySelector('.library-row-actions a')?.getAttribute('href')).toBe(
    `#edit/${older.song.id}`,
  );
  await click('저녁 산책 추가 작업');
  await click('삭제');
  expect(document.querySelector('[role="dialog"] strong')?.textContent).toBe('저녁 산책');
});

it('실습 화면의 힌트를 열고 현재 구간의 마디를 내 곡으로 복사한다', async () => {
  const lesson = lessons[0];
  const course = startCourse(lesson);
  addSection(course.song, true);
  const save = vi.fn<(work: Work) => void>();
  const transport = mockTransport();
  await act(async () =>
    root.render(
      <LessonDetail
        lesson={lesson}
        course={course}
        transport={transport}
        completed={[]}
        status="자동 저장됨"
        note=""
        onNote={vi.fn()}
        initialStage={3}
        fromLibrary
        onFocus={vi.fn()}
        onSelect={vi.fn()}
        onComplete={vi.fn()}
        save={save}
      />,
    ),
  );
  await click('힌트');
  expect(document.querySelector<HTMLDetailsElement>('#mission-hints')?.open).toBe(true);
  await click('B구간');
  const bars = document.querySelectorAll<HTMLButtonElement>('.workshop .mc-bar-picker button');
  expect(bars).toHaveLength(4);
  await act(async () => bars[2].click());
  await click('내 곡으로 복사');
  expect(save.mock.calls[0][0]).toMatchObject({
    stage: 2,
    editorSection: true,
    part: 1,
    editorBar: 2,
    editorTab: '리듬',
  });
});
