// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { Editor } from './Composer';
import { DrumGrid } from './Editors';
import { BassEditor } from './BassEditor';
import BeatStart from '../studio/start/BeatStart';
import { newSong, parseSong, type Song } from '../../music/song';
import { sounds } from '../../audio/score';

it('트랩 시작부터 개별 롤 입력과 킥에 맞춘 808 베이스 편집까지 연결한다', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const transport = {
    playing: false,
    step: -1,
    preview: vi.fn(),
  } as unknown as Editor['transport'];
  const start = vi.fn<(song: Song) => void>();
  const click = (name: string) => {
    const btn = Array.from(host.querySelectorAll('button')).find(
      (el) => el.textContent === name || el.getAttribute('aria-label') === name,
    );
    expect(btn, name).toBeDefined();
    act(() => btn!.click());
  };
  try {
    act(() => root.render(<BeatStart start={start} transport={transport} />));
    click('트랩 + 808');
    click('드럼 편집하기');
    const seed = parseSong(start.mock.calls[0][0]);
    expect(seed.parts[0].drumKit).toBe('punch');
    expect(sounds(seed, 31).filter((e) => e.drum === 'hat')).toHaveLength(3);
    expect(sounds(seed, 0).some((e) => e.instrument === 'bass808')).toBe(true);

    const song = newSong(-1, 2);
    const part = song.parts[0];
    const edit: Editor['edit'] = (fn) => fn(part);
    const editor = { song, part, bar: 1, offset: 0, edit, transport } as Editor;
    const drums = () => act(() => root.render(<DrumGrid machine {...editor} />));
    drums();
    click('트랩');
    drums();
    expect(sounds(song, 15)).toHaveLength(0);
    expect(host.querySelector('[aria-label="칫 16칸 3타"]')).toBeTruthy();
    click('4타');
    click('칫 16칸 3타');
    drums();
    expect(sounds(song, 31).filter((e) => e.drum === 'hat')).toHaveLength(4);
    click('칫 16칸 4타');
    expect(part.drums.hat[31]).toBe(false);
    const bass = () => act(() => root.render(<BassEditor editor={editor} />));
    bass();
    click('이 구간에 808 베이스 사용');
    bass();
    click('이 마디 킥에 맞춰 입력');
    expect(part.bassline?.map(Boolean)).toEqual(part.drums.kick);
    const slider = host.querySelector<HTMLInputElement>('input[aria-label="글라이드"]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        slider,
        '150',
      );
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(parseSong(song).parts[0].bass808?.glide).toBe(150);
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
