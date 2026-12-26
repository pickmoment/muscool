// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Transport } from '../../audio/useTransport';
import type { TheoryProgress } from './progress';
import { catalog } from '../../content/theory';
import Theory from './Theory';
import { parseSong } from '../../music/song';

let root: Root;
let saved: TheoryProgress;
const compose = vi.fn();
const start = vi.fn().mockResolvedValue(true);
const transport = {
  start,
  preview: vi.fn(),
  stop: vi.fn(),
  playingId: '',
  step: -1,
} as unknown as Transport;
function Wrapper({ id }: { id?: string }) {
  const [data, set] = useState(saved);
  return (
    <Theory
      id={id}
      progress={data}
      update={(p) => {
        saved = p;
        set(p);
      }}
      transport={transport}
      compose={compose}
    />
  );
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('scrollTo', vi.fn());
  root = createRoot(document.body.appendChild(document.createElement('div')));
  saved = {};
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
async function click(name: string) {
  const b = [...document.querySelectorAll('button')].find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === name,
  );
  if (!b) throw Error('버튼 누락 ' + name);
  await act(async () => b.click());
}
it('화음 편집, 이어 듣기, 오답, 재시도, 응용, 복습을 기록한다', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.25);
  const lesson = catalog.find((l) => l.id === '04-02')!;
  const render = async () => act(async () => root.render(<Wrapper id={lesson.id} />));
  await render();
  await click('북마크');
  await click('A → B 이어 듣기');
  expect(start.mock.calls.at(-1)?.[3]).toBe('A');
  start.mock.calls.at(-1)?.[2]();
  expect(start.mock.calls.at(-1)?.[3]).toBe('B');
  await click('3소리 실험');
  await click('4도·미♭·솔');
  await click('미♭ Eb4 반음 위');
  const record = () => saved.entries![lesson.id];
  expect(record().draft?.score).toContain('60+64+67');
  await act(async () => root.render(null));
  await render();
  expect(document.body.textContent).toContain('도·미·솔');
  expect(record().marked).toBe(true);
  await click('4귀와 개념 확인');
  await click('소리 듣기');
  await click('B · ' + lesson.b.label);
  expect(record().earMiss).toBe(true);
  await click('A · ' + lesson.a.label);
  await click(lesson.distractor);
  expect(record().conceptMiss).toBe(true);
  await click(lesson.answer);
  expect(record().conceptMiss).toBe(false);
  await click('5작곡에 쓰기');
  await click('작곡하기에서 사본 열기');
  expect(parseSong(compose.mock.calls[0][0]).parts[0].orchestra).toHaveLength(2);
  await click('이 소리로 과제 완성');
  await click('6정리와 복습');
  await click('학습 완료');
  expect(record().finished).toBeTruthy();
  await click('다시 풀기');
  expect(record().step).toBe(3);
  expect(record().reviewing).toBe(true);
  expect(record().concept).toBe(false);
});
it('모든 강의에 사전과 추천 경로를 연결한다', async () => {
  await act(async () => root.render(<Wrapper />));
  await click('이론 사전');
  expect(document.querySelectorAll('.th-row')).toHaveLength(100);
  await click('목표별 추천');
  expect(document.querySelectorAll('.th-paths section').length).toBeGreaterThan(5);
  for (let i = 0; i < 8; i++) await click('잘 모르겠어요');
  expect(document.querySelector('.th-placement a')?.getAttribute('href')).toBe('#theory/01-06');
  expect(saved.last).toBeUndefined();
});
it('5도권에서 사장조를 고르면 파♯을 들려준다', async () => {
  await act(async () => root.render(<Wrapper id="03-09" />));
  await click('2원리 이해');
  await click('G');
  expect(document.querySelector('.th-explorer h3')?.textContent).toBe('G A B C D E F♯ G');
  await click('음계 듣기');
  const song = parseSong(start.mock.calls.at(-1)?.[0]);
  expect(song.parts[0].melody.filter((n) => n !== null)).toEqual([67, 69, 71, 72, 74, 76, 78, 79]);
});
