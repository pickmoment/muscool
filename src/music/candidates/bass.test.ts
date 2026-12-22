import { describe, expect, it } from 'vitest';
import { sounds } from '../../audio/score';
import { autoBassline, isBassPitch } from '../bassline';
import { applyMeasureCandidate } from '../measure';
import { divisions, signatures, type Signature } from '../meter';
import { changeMeter, newSong } from '../song';
import bass from './bass';
import { makeContext, type Context } from './context';

function line(ctx: Context, name: string) {
  const candidate = bass(ctx).find((c) => c.title === name);
  if (candidate?.element !== '베이스') throw Error(name);
  return candidate.bassline;
}

describe('마디별 베이스 후보', () => {
  it('빈 마디도 모든 박자와 분할에서 의도마다 세 가지 이상의 유효한 패턴을 만든다', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      for (const division of divisions) {
        const song = changeMeter(newSong(-1, 1), { signature, division })!;
        const ctx = makeContext(song, 0, 0);
        const groups = new Map<string, Set<string>>();
        const suggestions = bass(ctx);
        for (const c of suggestions) {
          if (c.element !== '베이스') throw Error(c.title);
          const row = c.bassline;
          expect(row).toHaveLength(ctx.grid.steps);
          expect(Array.from(row).every((n) => n === null || isBassPitch(n))).toBe(true);
          expect(row.some(isBassPitch)).toBe(true);
          expect(c.score >= 0 && c.score <= 100).toBe(true);
          if (!groups.has(c.group)) groups.set(c.group, new Set());
          groups.get(c.group)!.add(row.join(','));
        }
        expect(groups.size).toBe(6);
        for (const group of groups.values()) expect(group.size).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('단조의 자연단음계와 감화음의 감5도, 전위된 화음의 실제 근음을 구별한다', () => {
    const song = newSong(-1, 1);
    song.tonic = 9;
    song.minor = true;
    const ctx = makeContext(song, 0, 0);
    expect(line(ctx, '한 걸음씩 상승').filter(isBassPitch)).toEqual([33, 35, 36, 38]);
    ctx.part.harmony.chords[0] = 'Bdim';
    expect(line(ctx, '근음에서 5도로').filter(isBassPitch)).toEqual([35, 41]);
    ctx.part.harmony.chords[0] = 'F';
    expect(line(ctx, '화음 따라 걷기').filter(isBassPitch)).toEqual([41, 45, 48, 53]);
    ctx.part.harmony.chords[0] = 'Am7';
    expect(line(ctx, '화음 따라 걷기').filter(isBassPitch)).toEqual([33, 36, 40, 43]);
  });

  it('텐션과 생략음을 5음으로 오인하지 않고 증5도와 감5도를 구별한다', () => {
    const ctx = makeContext(newSong(-1, 1), 0, 0);
    for (const [id, interval, walk] of [
      ['Cadd9', 7, [0, 4, 7, 12]],
      ['Cm9', 7, [0, 3, 7, 10]],
      ['C11', 7, [0, 5, 7, 10]],
      ['C13', 7, [0, 4, 9, 10]],
      ['Caug', 8, [0, 4, 8, 12]],
      ['Cm7b5', 6, [0, 3, 6, 10]],
    ] as const) {
      ctx.part.harmony.chords[0] = id;
      expect(line(ctx, '근음에서 5도로').filter(isBassPitch)).toEqual([36, 36 + interval]);
      expect(line(ctx, '화음 따라 걷기').filter(isBassPitch)).toEqual(walk.map((n) => 36 + n));
    }
  });

  it('구간 경계에서 이웃 화음보다 실제 베이스의 마지막 음과 첫 음을 우선한다', () => {
    const song = newSong(-1, 1);
    const left = song.parts[0],
      right = structuredClone(left);
    song.parts.push(structuredClone(left), right);
    left.harmony.chords[0] = 'G';
    right.harmony.chords[0] = 'Am';
    const ctx = makeContext(song, 1, 0);
    expect(line(ctx, '앞 마디 이어받기')[0]).toBe(43);
    expect(line(ctx, '아래 반음 접근').filter(isBassPitch).at(-1)).toBe(32);
    left.bassline = Array<number | null>(16).fill(null);
    left.bassline[0] = 50;
    left.bassline[13] = 38;
    right.bassline = Array<number | null>(16).fill(null);
    right.bassline[2] = 24;
    right.bassline[7] = 42;
    expect(line(ctx, '앞 마디 이어받기').filter(isBassPitch)).toEqual([38, 38]);
    expect(line(ctx, '위 반음 접근').filter(isBassPitch).at(-1)).toBe(25);
    right.bassline[2] = 60;
    expect(line(ctx, '아래 반음 접근').filter(isBassPitch).at(-1)).toBe(59);
    expect(
      bass(makeContext(song, 1, 0, false, false)).some((c) => c.title === '앞 마디 이어받기'),
    ).toBe(false);
  });

  it('앞 마디에서 넘어온 가락은 새 공격으로 세지 않고 실제 어택과 쉼, 킥에 호응한다', () => {
    const song = newSong(-1, 2);
    const ctx = makeContext(song, 0, 1);
    const { part } = ctx;
    part.melody[14] = 60;
    part.melody[22] = 62;
    part.drums.kick[0] = part.drums.kick[17] = part.drums.kick[27] = true;
    const positions = (name: string) => line(ctx, name).flatMap((n, i) => (n === null ? [] : [i]));
    expect(positions('킥과 함께')).toEqual([1, 11]);
    expect(positions('가락과 함께')).toEqual([6]);
    expect(positions('가락이 쉴 때')).toEqual([4, 12]);
  });

  it('추천은 원본을 바꾸지 않고 적용 후에도 옆 마디의 자동 반주와 불규칙한 강박을 유지한다', () => {
    const song = changeMeter(newSong(-1, 3), { signature: '7/8 (2+3+2)', division: 2 })!;
    const ctx = makeContext(song, 0, 1);
    const { part, grid } = ctx;
    part.harmony = { chords: ['F', 'C', 'G'], bass: true };
    const original = structuredClone(song);
    const expected = autoBassline(part, grid);
    const candidate = bass(ctx).find((c) => c.title === '박마다 근음')!;
    expect(song).toEqual(original);
    applyMeasureCandidate(part, 1, candidate, grid);
    expected[14] = expected[18] = expected[24] = 36;
    expect(part.bassline).toEqual(expected);
    expect(
      expected.map((_, i) => sounds(song, i).find((s) => s.channel === 2)?.midi ?? null),
    ).toEqual(expected);
  });
});
