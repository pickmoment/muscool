import { describe, expect, it } from 'vitest';
import { isChordId, shiftChord } from '../chords';
import { keyProgressions } from '../tonality';
import { patterns } from './patterns';
import { genres, moods } from './types';

describe.each([false, true])('장르별 화음 진행 (단조 %s)', (minor) => {
  it('기본 진행은 기존 이름, 순서와 코드를 보존하고 각 장르는 모든 분위기를 다룬다', () => {
    const library = patterns({ minor });
    expect(
      library.filter((p) => p.genre === '기본').map(({ name, chords }) => ({ name, chords })),
    ).toEqual(keyProgressions({ minor }));
    expect(new Set(library.map((p) => p.name)).size).toBe(library.length);
    expect(new Set(library.map((p) => p.chords.join())).size).toBe(library.length);
    for (const genre of genres) {
      const list = library.filter((p) => p.genre === genre);
      expect(list.length).toBeGreaterThanOrEqual(5);
      expect(new Set(list.flatMap((p) => p.moods))).toEqual(new Set(moods.slice(1)));
      expect(list.every((p) => p.description && p.chords.length >= 2)).toBe(true);
    }
  });

  it('열두 조성으로 옮겨도 원래 음정과 화음 종류를 보존한다', () => {
    const source = patterns({ minor });
    for (let tonic = 0; tonic < 12; tonic++) {
      const library = patterns({ minor, tonic });
      expect(library.flatMap((p) => p.chords).every(isChordId)).toBe(true);
      expect(library.map((p) => p.chords)).toEqual(
        source.map((p) => p.chords.map((id) => shiftChord(id, tonic))),
      );
    }
  });

  it('12마디 블루스는 다섯째 마디에 버금딸림으로 이동하고 끝에서 회귀한다', () => {
    const blues = patterns({ minor }).filter((p) => p.genre === '블루스');
    const [standard, quick] = blues;
    expect(standard.chords).toHaveLength(12);
    expect(standard.chords.slice(0, 4)).toEqual(Array(4).fill(minor ? 'Cm7' : 'C7'));
    expect(standard.chords[4]).toBe(minor ? 'Fm7' : 'F7');
    expect(quick.chords[1]).toBe(standard.chords[4]);
    expect(standard.chords.slice(-2)).toEqual([standard.chords[0], 'G7']);
  });
});
