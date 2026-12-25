import { describe, expect, it } from 'vitest';
import { sounds } from '../audio/score';
import { newSong, parseSong, resizePart, withThemeLibrary } from './song';
import { applyDynamics, dynamicsLevels, dynamicsPresets, dynamicsShape } from './dynamics';

describe('마디별 강약', () => {
  it.each(dynamicsPresets)('%s는 한 마디부터 128마디까지 정수 강약을 만든다', (preset) => {
    for (const count of [1, 2, 3, 4, 5, 8, 17, 32, 128]) {
      const levels = dynamicsShape(count, preset);
      expect(levels).toHaveLength(count);
      expect(levels.every((v) => Number.isInteger(v) && v >= 0 && v <= 100)).toBe(true);
    }
  });
  it('곡선의 양 끝과 가운데가 고르게 이어진다', () => {
    expect(dynamicsShape(4, '점점 크게')).toEqual([40, 60, 80, 100]);
    expect(dynamicsShape(4, '점점 작게')).toEqual([100, 80, 60, 40]);
    expect(dynamicsShape(6, '가운데 강조')).toEqual([40, 70, 100, 100, 70, 40]);
  });
  it('다른 구간과 원본 주제를 보존하며 세기만 조절하고 초기화한다', () => {
    const source = withThemeLibrary(newSong(1));
    source.parts.push({
      ...newSong(2).parts[0],
      role: '후렴',
      energy: 80,
      texture: [null, { energy: 65 }, null, null],
    });
    const before = structuredClone(source);
    const levels = dynamicsLevels(source);
    levels.splice(4, 3, 0, 50, 80);
    const { draft, changed } = applyDynamics(source, levels);
    expect(changed).toEqual([4, 5, 6]);
    expect(source).toEqual(before);
    expect(draft.parts[0]).toBe(source.parts[0]);
    expect(draft.themes).toBe(source.themes);
    expect(draft.parts[1]).toEqual({ ...source.parts[1], dynamics: [0, 50, 80, null] });
    expect(parseSong(draft)).toEqual(draft);
    expect(sounds(source, 64).length).toBeGreaterThan(0);
    expect(sounds(draft, 64)).toEqual([]);
    for (let step = 80; step < 96; step++) {
      const original = sounds(source, step);
      expect(sounds(draft, step)).toEqual(
        original.map((event) => ({ ...event, volume: event.volume * 0.5 })),
      );
    }
    expect(applyDynamics(draft, levels).draft).toBe(draft);
    expect(applyDynamics(draft, dynamicsShape(8, '초기화')).draft).toEqual(source);
    expect(resizePart(draft.parts[1], 5, 4).dynamics).toEqual([0, 50, 80, null, null]);
  });
  it('곡 길이와 맞지 않거나 잘못된 강약은 적용하지 않는다', () => {
    const song = newSong(-1, 2);
    for (const values of [[1], [-1, 10], [100, 101], [10, 2.5], [NaN, 0]]) {
      expect(() => applyDynamics(song, values)).toThrow();
      expect(() =>
        parseSong({ ...song, parts: [{ ...song.parts[0], dynamics: values }] }),
      ).toThrow();
    }
  });
});
