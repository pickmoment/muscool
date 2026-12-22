import { describe, it, expect } from 'vitest';
import { sounds } from '../audio/score';
import { parseSong, songLength } from './song';
import { mixPattern, remixSource, remixWork, renderMix, stems } from './remix';
const original = remixSource();
describe('여덟 마디 편곡', () => {
  it('원본과 같은 음을 보존하고 파트를 켜고 끌 수 있다', () => {
    expect(songLength(original)).toBe(128);
    const all = renderMix(original, mixPattern());
    const empty = renderMix(
      original,
      mixPattern(() => false),
    );
    for (let i = 0; i < 128; i++) {
      expect(sounds(all, i)).toEqual(sounds(original, i));
      expect(sounds(empty, i)).toEqual([]);
    }
    expect(remixSource()).toEqual(original);
  });
  it.each(stems.map((s, i) => [s.name, i, s.channel] as const))(
    '%s를 다섯째 마디에만 놓는다',
    (_, row, channel) => {
      const score = renderMix(
        original,
        mixPattern((r, b) => r === row && b === 4),
      );
      const actual = Array.from({ length: 128 }, (_, i) => sounds(score, i));
      expect(actual.flat().length).toBeGreaterThan(0);
      actual.forEach((events, i) =>
        expect(events).toEqual(
          i >= 64 && i < 80 ? sounds(original, i).filter((e) => e.channel === channel) : [],
        ),
      );
      const work = remixWork(score);
      expect(work.song.id).not.toBe(original.id);
      expect(work.song.parts).not.toBe(score.parts);
      expect(parseSong(work.song)).toEqual(work.song);
    },
  );
});
