import { describe, expect, it } from 'vitest';
import { suggestHummingSetup } from './hummingAnalysis';
import { defaultMeter } from '../music/meter';

describe('사전 허밍의 박자와 길이 추천', () => {
  it('세 박마다 들어가는 강세로 3/4의 세 마디를 제안한다', () => {
    const frames = Array.from({ length: 180 }, (_, index) => {
      const at = index * 30;
      const beat = Math.floor(at / 600);
      const voiced = at % 600 < 420;
      return {
        at,
        midi: voiced ? 60 + (beat % 3) : null,
        level: voiced ? (beat % 3 === 0 ? 0.5 : 0.12) : 0,
      };
    });
    const suggestion = suggestHummingSetup(frames, 96);
    expect(suggestion?.clearPulse).toBe(true);
    expect(suggestion?.options[0]).toEqual({
      meter: { signature: '3/4', division: 4 },
      bpm: 100,
      bars: 3,
    });
  });

  it('소리가 없으면 제안하지 않고, 짧은 한 음은 현재 박자를 기준으로 표시한다', () => {
    expect(suggestHummingSetup([{ at: 0, midi: null, level: 0 }], 96)).toBeNull();
    const frames = Array.from({ length: 25 }, (_, index) => ({
      at: index * 30,
      midi: 60,
      level: 0.2,
    }));
    expect(suggestHummingSetup(frames, 96)).toEqual({
      clearPulse: false,
      options: [{ meter: defaultMeter, bpm: 96, bars: 1 }],
    });
  });
});
