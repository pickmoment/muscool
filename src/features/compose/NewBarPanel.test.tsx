// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { NewBarOptions } from '../../music/newBar';
import { newSong } from '../../music/song';
import NewBarPanel from './NewBarPanel';

it('compares candidates and passes the chosen insertion mode to the editor', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const onOptions = vi.fn<(options: NewBarOptions) => void>();
  const onInsert = vi.fn();
  const onClose = vi.fn();
  const measure = newSong(-1, 1).parts[0];
  measure.melody[0] = 60;
  measure.drums.kick[0] = true;
  const candidates = ['첫 후보', '둘째 후보', '셋째 후보'].map((title) => ({
    measure,
    title,
    reason: '이전 마디의 리듬을 이어가요.',
  }));

  function Editor() {
    const [options, setOptions] = useState<NewBarOptions>({
      method: 'parts',
      keep: ['melody', 'drums', 'chords', 'bass'],
      amount: 50,
      seed: 4,
    });
    const [selected, setSelected] = useState(0);
    const [playing, setPlaying] = useState(false);
    return (
      <NewBarPanel
        barNumber={2}
        options={options}
        onOptions={(next) => {
          onOptions(next);
          setOptions(next);
        }}
        candidates={options.method === 'parts' ? candidates.slice(0, 1) : candidates}
        selected={selected}
        onSelect={(index) => {
          setSelected(index);
          setPlaying(true);
        }}
        playing={playing}
        onPlay={() => setPlaying(!playing)}
        onInsert={(saveAll) => onInsert(selected, saveAll)}
        onClose={onClose}
      />
    );
  }

  function clickWithText(selector: string, label: string) {
    const element = [...host.querySelectorAll<HTMLElement>(selector)].find((item) =>
      item.textContent?.includes(label),
    );
    expect(element).toBeDefined();
    act(() => element!.click());
  }

  try {
    act(() => root.render(<Editor />));
    expect(document.activeElement?.textContent).toBe('새 마디 만들기');
    expect(host.querySelectorAll('input[type="radio"]')).toHaveLength(8);
    expect(host.querySelector('input[type="range"]')).toBeNull();
    clickWithText('label', '이어가기');
    expect(onOptions).toHaveBeenLastCalledWith({
      method: 'continue',
      keep: ['drums', 'chords', 'bass'],
      amount: 50,
      seed: 4,
    });
    expect(host.querySelector<HTMLInputElement>('input[type="checkbox"]')?.disabled).toBe(true);

    const slider = host.querySelector<HTMLInputElement>('input[type="range"]')!;
    expect([slider.min, slider.max]).toEqual(['0', '100']);
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        slider,
        '100',
      );
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    });
    clickWithText('button', '다시 생성');
    expect(onOptions).toHaveBeenLastCalledWith({
      method: 'continue',
      keep: ['drums', 'chords', 'bass'],
      amount: 100,
      seed: 5,
    });

    expect(host.querySelectorAll('.mc-new-bar-candidate')).toHaveLength(3);
    clickWithText('button', '둘째 후보');
    const active = host.querySelector('.mc-new-bar-candidate[aria-pressed="true"]');
    expect(active?.getAttribute('data-playing')).toBe('true');
    expect(active?.textContent).toContain('멜로디 C4 / 드럼 1타');
    clickWithText('button', '반복 듣기 정지');
    expect(active?.getAttribute('data-playing')).toBe('false');
    clickWithText('button', '선택한 마디 삽입');
    clickWithText('button', '한 마디에 버전 3개 저장');
    expect(onInsert.mock.calls).toEqual([
      [1, false],
      [1, true],
    ]);

    act(() => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    expect(onClose).toHaveBeenCalledOnce();
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
