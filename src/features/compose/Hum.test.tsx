// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newSong, partBars, type Song } from '../../music/song';
import type { Transport } from '../../audio/useTransport';
import * as detector from '../../audio/pitch';
import Hum from './Hum';

let root: Root;
const stopTrack = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'AudioContext',
    class {
      sampleRate = 48000;
      resume = async () => {};
      close = async () => {};
      createAnalyser = () => ({ getFloatTimeDomainData() {} });
      createMediaStreamSource = () => ({ connect() {} });
    },
  );
  vi.stubGlobal('navigator', {
    mediaDevices: {
      getUserMedia: async () => ({ getTracks: () => [{ stop: stopTrack }] }),
    },
  });
  root = createRoot(document.body.appendChild(document.createElement('div')));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function button(label: string) {
  const target = Array.from(document.querySelectorAll('button')).find(
    (el) => (el.getAttribute('aria-label') ?? el.textContent ?? '') === label,
  );
  if (!target) throw Error('버튼을 찾지 못했어요. ' + label);
  return target;
}

async function click(label: string) {
  await act(async () => button(label).click());
}

async function open(simple = false) {
  const song = newSong(-1, 2);
  song.bpm = 120;
  song.parts[0].melody[0] = 70;
  const apply = vi.fn<(s: Song, bar: number) => void>();
  const start = vi.fn<Transport['start']>().mockResolvedValue(true);
  const transport = { start, stop: vi.fn(), preview: vi.fn() } as unknown as Transport;
  vi.spyOn(detector, 'pitch').mockImplementation(() => {
    const elapsed = performance.now() - 1500;
    return elapsed % 2000 < 500 ? 64 + Math.floor(elapsed / 2000) : null;
  });
  await act(async () =>
    root.render(
      <Hum
        song={song}
        idx={0}
        bar={1}
        transport={transport}
        availableBars={1}
        simple={simple}
        allowFree={!simple}
        apply={apply}
      />,
    ),
  );
  await click('허밍으로 입력');
  return { song, apply, start };
}

it('8마디를 전부 들어본 뒤 용량 안에서 고른 마디를 수정하고 보정 전환 후에도 한 번만 적용한다', async () => {
  const { song, start, apply } = await open();
  expect(button('16마디').disabled).toBe(false);
  await click('8마디');
  await click('마이크 켜기');
  await act(async () => vi.advanceTimersByTime(18000));
  expect(stopTrack).toHaveBeenCalledOnce();
  await click('전체 듣기');
  expect(start.mock.calls[0][1]).toEqual({ start: 0, end: 128, loop: false, solo: 'melody' });
  expect(button('부른 음정 살리기').getAttribute('aria-pressed')).toBe('true');
  const from = document.querySelector('select')!;
  await act(async () => {
    from.value = '1';
    from.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await click('1칸 F4 고치기');
  await click('반음 올리기');
  await click('단순하게 부르기');
  await click('부른 음정 살리기');
  await click('구절 반복');
  const [draft, range] = start.mock.calls[1];
  expect(range).toEqual({ start: 0, end: 16, loop: true, solo: 'melody' });
  expect((draft as Song).parts[0].melody[0]).toBe(66);
  expect(apply).not.toHaveBeenCalled();
  await click('선택한 마디 적용');
  expect(apply).toHaveBeenCalledOnce();
  const [edited, first] = apply.mock.calls[0];
  expect(first).toBe(1);
  expect(partBars(edited.parts[0])).toBe(2);
  expect(edited.parts[0].melody[0]).toBe(70);
  expect(edited.parts[0].melody[16]).toBe(66);
  expect(song.parts[0].melody[16]).toBeNull();
});

it('자유 허밍도 용량 초과로 버리지 않고 취소하면 원본을 유지한다', async () => {
  const { apply } = await open();
  await click('먼저 불러 보기');
  await act(async () => vi.advanceTimersByTime(4700));
  await click('마디 만들기');
  expect(document.querySelector('select')?.options.length).toBe(2);
  await click('1칸 E4 고치기');
  await click('반음 내리기');
  await click('한 음 수정 되돌리기');
  expect(button('1칸 E4 고치기')).toBeTruthy();
  await click('취소');
  expect(apply).not.toHaveBeenCalled();
  expect(stopTrack).toHaveBeenCalledOnce();
});

it('간단 모드는 한 마디에 도·미·솔만 유지한다', async () => {
  const { apply } = await open(true);
  expect(button('8마디').disabled).toBe(true);
  await click('마이크 켜기');
  await act(async () => vi.advanceTimersByTime(4000));
  expect(document.querySelector('[aria-label="음정 보정"]')).toBeNull();
  expect(document.querySelector('.hum-notes')).toBeNull();
  await click('선택한 마디 적용');
  expect(apply.mock.calls[0][0].parts[0].melody[16]).toBe(64);
});

it('자유 허밍을 다시 부르면 앞서 수정한 음을 버리고 새 녹음을 쓴다', async () => {
  const { apply } = await open();
  await click('먼저 불러 보기');
  await act(async () => vi.advanceTimersByTime(2200));
  await click('마디 만들기');
  await click('1칸 E4 고치기');
  await click('반음 올리기');
  vi.mocked(detector.pitch).mockReturnValue(69);
  await click('다시 불러 보기');
  await act(async () => vi.advanceTimersByTime(2200));
  await click('마디 만들기');
  const pickup = document.querySelector('select')!;
  await act(async () => {
    pickup.value = '12';
    pickup.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await click('선택한 마디 적용');
  const part = apply.mock.calls[0][0].parts[0];
  expect(part.melody[16]).toBeNull();
  expect(part.melody[28]).toBe(69);
});
