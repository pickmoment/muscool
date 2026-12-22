import { describe, expect, it } from 'vitest';
import { backingStyles } from '../backing';
import { barGrid, divisions, signatures, type Division, type Signature } from '../meter';
import { patternHits, patterns } from './patterns';

function hits(id: string, signature: Signature = '4/4', division: Division = 4) {
  const pattern = patterns.find((p) => p.id === id)!;
  return patternHits(pattern, barGrid({ signature, division }));
}

describe('구간 리듬 패턴', () => {
  it('팝 스트레이트부터 11개 장르에 서로 다른 30개 이상의 연주를 제공한다', () => {
    expect(patterns[0]).toMatchObject({ genre: '팝', name: '스트레이트' });
    const genres = [...new Set(patterns.map((p) => p.genre))];
    expect(genres).toEqual([
      '팝',
      '록',
      '발라드',
      '재즈',
      '힙합',
      'EDM',
      '라틴',
      '펑크·R&B',
      '레게',
      '클래식',
      '영화음악',
    ]);
    expect(patterns.length).toBeGreaterThanOrEqual(30);
    expect(new Set(patterns.map((p) => p.id)).size).toBe(patterns.length);
    for (const genre of genres) {
      const group = patterns.filter((p) => p.genre === genre);
      expect(group.length).toBeGreaterThanOrEqual(2);
      expect(group.length).toBeLessThanOrEqual(4);
      expect(new Set(group.map((p) => p.name)).size).toBe(group.length);
    }
    const unique = new Set<string>();
    for (const p of patterns) {
      expect(p.description.length).toBeGreaterThan(0);
      expect(backingStyles[p.style]).toBeDefined();
      unique.add(JSON.stringify(patternHits(p, barGrid())));
    }
    expect(unique.size).toBe(patterns.length);
  });

  it('66개 박자와 분할에서 타격을 중복이나 마디 넘김 없이 정렬한다', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      for (const division of divisions) {
        const grid = barGrid({ signature, division });
        for (const pattern of patterns) {
          const result = patternHits(pattern, grid);
          const rows = Object.values(result);
          expect(result.chords.length && result.bass.length).toBeTruthy();
          expect(
            rows.every((row) =>
              row.every(
                (step, i) =>
                  Number.isInteger(step) &&
                  step >= 0 &&
                  step < grid.steps &&
                  (i === 0 || step > row[i - 1]),
              ),
            ),
            pattern.id + ' ' + signature + ' ' + division,
          ).toBe(true);
        }
      }
    }
  });

  it('2+2+3, 2+3+2, 3+2+2 각각의 긴 박에 맞춰 하우스의 엇박을 배치한다', () => {
    expect(hits('edm-house', '7/8 (2+2+3)', 2)).toMatchObject({
      kick: [0, 4, 8],
      hat: [2, 6, 11],
      chords: [2, 6, 11],
    });
    expect(hits('edm-house', '7/8 (2+3+2)', 2)).toMatchObject({
      kick: [0, 4, 10],
      hat: [2, 7, 12],
    });
    expect(hits('edm-house', '7/8 (3+2+2)', 2)).toMatchObject({
      kick: [0, 6, 10],
      hat: [3, 8, 12],
    });
    expect(hits('rock-backbeat', '5/4', 2).snare).toEqual([2, 8]);
  });

  it('스트레이트와 스윙, 셔플은 같은 분할에서도 하이햇의 위치가 다르다', () => {
    expect(hits('pop-straight', '4/4', 6).hat).toEqual([0, 3, 6, 9, 12, 15, 18, 21]);
    expect(hits('jazz-swing', '4/4', 6)).toMatchObject({
      hat: [0, 6, 10, 12, 18, 22],
      bass: [0, 6, 12, 18],
    });
    expect(hits('jazz-shuffle', '4/4', 6).hat).toEqual([0, 4, 6, 10, 12, 16, 18, 22]);
    expect(hits('jazz-shuffle', '12/8', 1).hat).toEqual([0, 2, 3, 5, 6, 8, 9, 11]);
  });

  it('왈츠는 저음 뒤에 두 화음으로 답하고 드럼을 쉬게 한다', () => {
    expect(hits('classical-waltz', '3/4')).toEqual({
      kick: [],
      snare: [],
      hat: [],
      bass: [0],
      chords: [4, 8],
    });
    expect(hits('classical-waltz', '3/8', 1)).toMatchObject({ bass: [0], chords: [1, 2] });
    expect(hits('classical-waltz', '6/8', 2)).toMatchObject({
      bass: [0, 6],
      chords: [2, 4, 8, 10],
    });
  });

  it('원 드롭은 짧은 마디에도 킥과 스네어를 함께 남기고 트레시요는 3+3+2를 짚는다', () => {
    expect(hits('reggae-one-drop')).toMatchObject({
      kick: [8],
      snare: [8],
      chords: [2, 6, 10, 14],
    });
    expect(hits('reggae-one-drop', '2/4', 1)).toMatchObject({ kick: [1], snare: [1] });
    expect(hits('latin-tresillo')).toMatchObject({ kick: [0, 6, 12], bass: [0, 6, 12] });
  });

  it('화음과 드럼을 고쳐도 원본과 다음 호출의 결과는 변하지 않는다', () => {
    const edited = hits('pop-straight');
    edited.kick.length = 0;
    edited.chords.push(15);
    expect(hits('pop-straight')).toMatchObject({ kick: [0, 8, 10], chords: [0, 8] });
  });
});
