import { describe, expect, it } from 'vitest';
import { barGrid, divisions, signatures, type Signature } from '../meter';
import { planBars } from './plan';
import type { Development, Hits } from './types';

const grid = barGrid();
const pattern: Hits = {
  kick: [0, 8],
  snare: [4, 12],
  hat: [0, 2, 4, 6, 8, 10, 12, 14],
  chords: [0, 6, 12],
  bass: [0, 8, 10],
};
const settings = {
  development: 'steady',
  cycle: 4,
  density: 50,
  variation: 100,
  swing: 0,
  fill: false,
  followEnergy: false,
} as const;
const count = (hits: Hits) => Object.values(hits).reduce((sum, row) => sum + row.length, 0);

describe('구간 리듬 설계', () => {
  it('기본 밀도에서는 원본을 정확하게 반복하고 마디별로 독립된 배열을 반환한다', () => {
    const original = structuredClone(pattern);
    const bars = planBars(pattern, grid, 4, 10, settings);
    expect(bars.every((b) => b.label === 'A')).toBe(true);
    for (const bar of bars) expect(bar.hits).toEqual(original);
    bars[0].hits.hat.length = 0;
    expect(bars[1].hits).toEqual(original);
    expect(pattern).toEqual(original);
  });

  it('밀도와 선택한 에너지 연동에 따라 각 악기의 타격 수가 바뀐다', () => {
    const hits = (density: number, energy = 100, followEnergy = false) =>
      planBars(pattern, grid, 1, energy, { ...settings, density, followEnergy })[0].hits;
    for (const key of Object.keys(pattern) as (keyof Hits)[]) {
      expect(hits(0)[key].length).toBeLessThan(pattern[key].length);
      expect(hits(100)[key].length).toBeGreaterThan(pattern[key].length);
    }
    expect(hits(50, 0)).toEqual(pattern);
    expect(hits(100, 50, true)).toEqual(pattern);
    expect(count(hits(100, 25, true))).toBeLessThan(count(hits(100, 100, true)));
    const quiet = planBars({ ...pattern, kick: [], snare: [], hat: [] }, grid, 1, 100, {
      ...settings,
      density: 100,
    });
    expect(quiet[0].hits).toMatchObject({ kick: [], snare: [], hat: [] });
  });

  it.each([2, 4, 8] as const)('%i마디 주기로 고조와 감소를 반대 방향으로 반복한다', (cycle) => {
    const plan = (development: Development) =>
      planBars(pattern, grid, cycle * 2, 100, { ...settings, development, cycle });
    const rise = plan('rise');
    const fall = plan('fall');
    expect(rise.slice(cycle)).toEqual(rise.slice(0, cycle));
    expect(fall.map((b) => b.hits).reverse()).toEqual(rise.map((b) => b.hits));
    const counts = rise.slice(0, cycle).map((b) => count(b.hits));
    expect(counts.every((n, i) => !i || n >= counts[i - 1])).toBe(true);
    expect(counts.at(-1)).toBeGreaterThan(counts[0]);
  });

  it('변주는 주기의 끝을 바꾸고 응답은 뒤 절반에 다른 패턴을 배치한다', () => {
    const plan = (development: Development, variation = 100) =>
      planBars(pattern, grid, 5, 100, { ...settings, development, variation });
    const varied = plan('vary');
    const answer = plan('answer');
    expect(varied.map((b) => b.label)).toEqual(['A', 'A', 'A', 'A′', 'A']);
    expect(answer.map((b) => b.label)).toEqual(['A', 'A', 'B', 'B', 'A']);
    expect(answer[2].hits).toEqual(answer[3].hits);
    expect(answer[2].hits).not.toEqual(varied[3].hits);
    for (const mode of ['vary', 'answer'] as const) {
      expect(plan(mode, 0)[3].hits).toEqual(pattern);
      expect(plan(mode, 25)[3].hits).not.toEqual(pattern);
      expect(plan(mode, 25)[3].hits).not.toEqual(plan(mode, 100)[3].hits);
    }
  });

  it('주기 필인과 마지막 필인을 따로 적용하며 브레이크는 모든 악기의 끝 박을 비운다', () => {
    const plan = (development: Development, fill = false) =>
      planBars(pattern, grid, 5, 100, { ...settings, development, fill });
    const filled = plan('fill');
    expect(filled.map((b) => b.label)).toEqual(['A', 'A', 'A', 'F', 'A']);
    expect(filled[3].hits.snare).toEqual([4, 12, 13, 14, 15]);
    expect(filled[3].hits.bass.at(-1)).toBe(15);
    expect(filled[3].hits.chords.at(-1)).toBe(15);
    expect(plan('steady', true)[4]).toEqual(filled[3]);
    expect(plan('break')[3].hits).toEqual({
      kick: [0, 8],
      snare: [4],
      hat: [0, 2, 4, 6, 8, 10],
      chords: [0, 6],
      bass: [0, 8, 10],
    });
  });

  it('드럼 없는 실내악은 마지막 필인에서도 화음과 베이스만 연주한다', () => {
    const base = { ...pattern, kick: [], snare: [], hat: [] };
    const [{ hits }] = planBars(base, grid, 1, 100, { ...settings, fill: true });
    expect(hits).toMatchObject({ kick: [], snare: [], hat: [] });
    expect(hits.chords.at(-1)).toBe(15);
    expect(hits.bass.slice(-4)).toEqual([12, 13, 14, 15]);
  });

  it('4분할은 스윙을 올릴수록 더 많은 박의 엇박이 함께 밀린다', () => {
    const off = [2, 6, 10, 14];
    const base = { kick: off, snare: off, hat: off, bass: off, chords: off };
    const targets = [
      [2, 6, 10, 14],
      [2, 7, 10, 14],
      [2, 7, 10, 15],
      [3, 7, 10, 15],
      [3, 7, 11, 15],
    ];
    for (const [index, expected] of targets.entries()) {
      const [{ hits }] = planBars(base, grid, 1, 100, { ...settings, swing: index * 25 });
      for (const row of Object.values(hits)) expect(row).toEqual(expected);
    }
  });

  it('4분할 엇박만 뒤로 밀며 다음 음과 충돌하거나 격자로 표현할 수 없으면 유지한다', () => {
    const base = { ...pattern, bass: [0, 2, 3, 6] };
    const swung = { ...settings, swing: 100 };
    const [{ hits }] = planBars(base, grid, 1, 100, swung);
    expect(hits.hat).toEqual([0, 2, 4, 7, 8, 11, 12, 15]);
    expect(hits.kick).toEqual(base.kick);
    expect(hits.bass).toEqual([0, 2, 3, 7]);
    expect(hits.chords).toEqual([0, 7, 12]);
    for (const division of [1, 2, 3] as const) {
      const small = barGrid({ signature: '4/4', division });
      expect(planBars(base, small, 1, 100, swung)).toEqual(planBars(base, small, 1, 100, settings));
    }
  });

  it('모든 박자와 분할에서 7가지 전개가 재현 가능하고 중복과 경계 이탈이 없다', () => {
    const modes: Development[] = ['steady', 'rise', 'fall', 'vary', 'answer', 'fill', 'break'];
    for (const signature of Object.keys(signatures) as Signature[])
      for (const division of divisions) {
        const current = barGrid({ signature, division });
        const starts = current.starts;
        const source = {
          kick: starts,
          snare: [current.steps - 1],
          hat: [...starts, current.steps - 1],
          chords: [0],
          bass: starts,
        };
        const snapshot = structuredClone(source);
        for (const development of modes) {
          const options = { ...settings, development, swing: 100, density: 75 };
          const bars = planBars(source, current, 4, 70, options);
          expect(bars).toEqual(planBars(source, current, 4, 70, options));
          expect(bars.length).toBe(4);
          expect(
            bars.every(({ hits }) =>
              Object.values(hits).every((row) =>
                row.every(
                  (n, i) =>
                    Number.isInteger(n) && n >= 0 && n < current.steps && (!i || n > row[i - 1]),
                ),
              ),
            ),
            [signature, division, development].join(' '),
          ).toBe(true);
        }
        expect(source).toEqual(snapshot);
      }
  });
});
