// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Transport } from '../../audio/useTransport';
import type { Work } from '../../storage/database';
import { independentWork, windowSong, windowWork } from '../../music/journey';
import Journeys from './Journeys';
import Studio from './Studio';
import type { Editor } from '../compose/Composer';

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
function button(label: string) {
  const target = Array.from(document.querySelectorAll('button')).find((el) =>
    (el.getAttribute('aria-label') ?? el.textContent)?.includes(label),
  );
  if (!target) throw Error(label);
  return target;
}
async function click(label: string) {
  await act(async () => button(label).click());
}
async function open(works: Work[]) {
  const save = vi.fn<(work: Work) => void>();
  const start = vi.fn<Transport['start']>().mockResolvedValue(true);
  const transport = { start, stop: vi.fn() } as unknown as Transport;
  await act(async () => root.render(<Journeys works={works} save={save} transport={transport} />));
  return { save, start };
}

it('내 음악이 있어도 비교 창 상단에 포커스하고, 듣기와 선택을 분리한다', async () => {
  const { save, start } = await open([independentWork({ scene: '눈', lead: '드럼', bars: 8 })]);
  await click('비교하고 시작');
  expect(document.activeElement?.tagName).toBe('BUTTON');
  await click('드럼 쉬기');
  expect(start.mock.calls[0][1]).toEqual({ start: 14 * 16, end: 18 * 16, loop: false });
  expect(button('드럼 쉬기 선택').getAttribute('aria-pressed')).toBe('false');
  await click('Am 선택');
  expect(save).not.toHaveBeenCalled();
  await click('선택한 예시 그대로 시작');
  expect(save.mock.calls[0][0].song.parts).toEqual(windowSong([false, true]).parts);
});

it('독립 작곡 복습의 장면 설정을 취소하면 복습을 소진하지 않는다', async () => {
  const work = independentWork({ scene: '겨울', lead: '화음', bars: 6 });
  work.study!.completedAt = 1;
  work.song.finished = true;
  const { save } = await open([work]);
  await click('혼자 해 보기');
  await click('닫기');
  expect(save).not.toHaveBeenCalled();
  expect(button('혼자 해 보기')).toBeDefined();
});

it('초안을 별도로 보관하고 표시한 곳의 앞뒤를 같은 범위로 비교한다', async () => {
  const { song, study } = windowWork();
  const saveStudy = vi.fn();
  const play = vi.fn();
  const editor = {
    song,
    play,
    idx: 0,
    bar: 0,
    part: song.parts[0],
    offset: 0,
    transport: {},
    playingBar: null,
  } as unknown as Editor;
  const render = () =>
    act(async () =>
      root.render(
        <Studio
          editor={editor}
          study={{ ...study! }}
          saveStudy={saveStudy}
          stage={2}
          tabs={null}
          finish={vi.fn()}
          themesOnly={false}
          listenScope={null}
          listenWorkspace={vi.fn()}
          editMeasure={vi.fn()}
        >
          {null}
        </Studio>,
      ),
    );
  await render();
  await click('비교할 초안 보관');
  study!.draft = saveStudy.mock.calls[0][0].draft;
  study!.marker = 15;
  expect(study!.draft?.parts).not.toBe(song.parts);
  await render();
  await click('초안');
  await click('지금 곡');
  expect(play.mock.calls.map((args) => args.slice(2))).toEqual([
    [224, 272],
    [224, 272],
  ]);
});
