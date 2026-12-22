import { describe, expect, it } from 'vitest';
import { CHORDS, isChordId, shiftChord } from '../chords';
import { patterns } from './patterns';
import { plan } from './plan';
import { colors, developments } from './types';

describe.each([false, true])('화성 발전 (단조 %s)', (minor) => {
  const key = { minor };
  const library = patterns(key);
  const base = library[0];

  it('반복은 2·4·8·12마디 원형을 그대로 확장하고 원본을 바꾸지 않는다', () => {
    const before = structuredClone(library);
    for (const pattern of library) {
      const chords = pattern.chords;
      expect(plan(pattern, key, 27, '반복', '원형')).toEqual(
        Array.from({ length: 27 }, (_, i) => chords[i % chords.length]),
      );
      const varied = plan(pattern, key, chords.length * 2, '변형', '원형');
      expect(varied.slice(0, chords.length)).toEqual(chords);
      expect(varied.slice(chords.length)).not.toEqual(chords);
    }
    expect(library).toEqual(before);
  });

  it('종지, 강한 긴장, 부드러운 해소와 첫 화음으로 돌아가는 순환을 구분한다', () => {
    const home = minor ? 'Cm' : 'C';
    expect(plan(base, key, 8, '긴장 고조', '원형').slice(-4)).toEqual(['E7', 'A7', 'D7', 'G7']);
    expect(plan(base, key, 8, '종지', '원형').slice(-3)).toEqual([
      minor ? 'Dm7b5' : 'Dm7',
      'G7',
      home,
    ]);
    expect(plan(base, key, 8, '해소', '원형').slice(-3)).toEqual(['F', 'Fm', home]);
    const nonTonic = library.find((p) => p.chords[0] === (minor ? 'Ab' : 'Am'))!;
    expect(plan(nonTonic, key, 8, '순환', '원형').at(-1)).toBe(minor ? 'Eb7' : 'E7');
    expect(plan(base, key, 1, '종지', '원형')).toEqual([home]);
  });

  it('화음의 근음과 장단을 살리고 반감7화음을 올바르게 축약한다', () => {
    for (const pattern of library) {
      const triads = plan(pattern, key, 12, '반복', '3화음');
      const sevenths = plan(pattern, key, 12, '반복', '7화음');
      const tensions = plan(pattern, key, 12, '반복', '텐션');
      expect(triads.every((id) => CHORDS[id].notes.length === 3)).toBe(true);
      expect(sevenths.every((id) => CHORDS[id].notes.length === 4)).toBe(true);
      expect(tensions.every((id) => CHORDS[id].notes.length >= 4)).toBe(true);
      for (const line of [triads, sevenths, tensions]) {
        expect(
          line.every(
            (id, i) => CHORDS[id].root === CHORDS[pattern.chords[i % pattern.chords.length]].root,
          ),
        ).toBe(true);
      }
    }
    expect(plan(base, key, 2, '반복', '7화음')[0]).toBe(minor ? 'Cm7' : 'Cmaj7');
    expect(plan(base, key, 2, '반복', '텐션')[0]).toBe(minor ? 'Cm9' : 'Cmaj9');
    if (minor) expect(plan(library[4], key, 1, '반복', '3화음')).toEqual(['Ddim']);
  });

  it('4마디에서 발전과 차용·대리를 함께 적용하고 종지를 보존한다', () => {
    for (const development of developments) {
      const plain = plan(base, key, 4, development, '원형');
      for (const color of ['차용화음', '대리화음'] as const) {
        const line = plan(base, key, 4, development, color);
        expect(line).not.toEqual(plain);
        expect(line.at(-1)).toBe(plain.at(-1));
        if (development === '종지') expect(line.slice(-2)).toEqual(plain.slice(-2));
      }
    }
    expect(plan(base, key, 4, '종지', '대리화음')[1]).toBe('Ab7');
    expect(plan(base, key, 4, '종지', '차용화음')[1]).toBe(minor ? 'Dm' : 'Ab');
  });

  it('모든 발전·색채 조합은 마디 수를 지키고 조옮김에 일관적이다', () => {
    const other = { minor, tonic: 9 };
    const moved = patterns(other);
    for (const color of colors) {
      for (const development of developments) {
        for (const bars of [1, 2, 3, 4, 5, 7, 8, 12, 17, 128]) {
          const i = bars % library.length;
          const line = plan(library[i], key, bars, development, color);
          expect(line.length).toBe(bars);
          expect(line.every(isChordId)).toBe(true);
          expect(plan(moved[i], other, bars, development, color)).toEqual(
            line.map((c) => shiftChord(c, other.tonic)),
          );
        }
      }
    }
  });
});
