import { describe, expect, it } from 'vitest';
import { barGrid, defaultMeter, divisions, signatures, type Signature } from '../meter';
import { changeMeter, newSong } from '../song';
import { timing } from './rhythm';
import { developments, styles, type Context, type Settings } from './types';

function fixture(meter = defaultMeter): Context {
  const song = changeMeter(newSong(-1), meter)!;
  const settings: Settings = {
    style: '워킹',
    rhythm: '스타일 기본',
    development: '반복',
    density: 50,
    gap: '으뜸음',
    center: 36,
    pedal: 36,
    source: 0,
    approach: '없음',
    locked: [],
    protect: false,
    connect: false,
  };
  return {
    song,
    settings,
    idx: 0,
    original: Array(song.parts[0].melody.length).fill(null),
    variant: 0,
  };
}

describe('구간 베이스의 리듬', () => {
  it('기존 베이스와 내 마디는 쉼을 포함해 원래 위치를 지키고 잠긴 마디를 건너뛴다', () => {
    const ctx = fixture();
    ctx.original[0] = 24;
    ctx.original[15] = 36;
    ctx.original[34] = 60;
    ctx.settings = { ...ctx.settings, rhythm: '기존 베이스', density: 0, development: '끝맺기' };
    expect(timing(ctx)).toEqual([[0, 15], [], [2], []]);
    ctx.settings.rhythm = '내 마디';
    ctx.settings.locked = [1, 2];
    expect(timing(ctx)).toEqual([[0, 15], [], [2], [0, 15]]);
    ctx.settings.source = 1;
    expect(timing(ctx)).toEqual([[], [], [2], []]);
  });

  it('킥과 멜로디에 맞추면 실제 시작점만 쓰며 다른 마디의 리듬은 복제하지 않는다', () => {
    const ctx = fixture();
    const part = ctx.song.parts[0];
    part.drums.kick[5] = part.drums.kick[57] = true;
    part.melody[13] = part.melody[27] = 72;
    part.lengths[13] = 8;
    ctx.settings.rhythm = '킥과 함께';
    expect(timing(ctx)).toEqual([[5], [], [], [9]]);
    ctx.settings.rhythm = '멜로디와 함께';
    expect(timing(ctx)).toEqual([[13], [11], [], []]);
    ctx.settings.rhythm = '멜로디 빈틈';
    // The last cell is a valid short pickup because bass notes stop at bar lines.
    expect(timing(ctx)).toEqual([
      [0, 4, 8],
      [5, 15],
      [0, 4, 8, 12],
      [0, 4, 8, 12],
    ]);
    part.melody[32] = 64;
    part.lengths[32] = 16;
    expect(timing(ctx)[2]).toEqual([]);
  });

  it('스타일의 첫 박과 엇박, 희소한 페달, 워킹의 밀도와 전개가 구별된다', () => {
    const ctx = fixture();
    const s = ctx.settings;
    expect(timing(ctx)).toEqual(Array(4).fill([0, 4, 8, 12]));
    s.rhythm = '엇박';
    expect(timing(ctx)[0]).toEqual([2, 6, 10, 14]);
    s.rhythm = '스타일 기본';
    s.style = '페달 포인트';
    expect(timing(ctx)[0]).toEqual([0]);
    s.style = '워킹';
    s.development = '점진적 고조';
    const density = timing(ctx).map((h) => h.length);
    expect(density.slice(1).every((n, i) => n > density[i])).toBe(true);
    s.development = '질문과 응답';
    const [a, b, c, d] = timing(ctx);
    expect(a).not.toEqual(b);
    expect([a, b]).toEqual([c, d]);
    s.development = '끝맺기';
    expect(timing(ctx)[2].length).toBeGreaterThan(a.length);
    expect(timing(ctx)[3]).toEqual([0]);
    s.development = '반복';
    const variants = [0, 1, 2].map((variant) => timing({ ...ctx, variant })[0].join(','));
    expect(new Set(variants).size).toBe(3);
  });

  it('홑박자와 혼합박자의 큰박을 보존하고 세분할된 박의 마지막 음에 엇박을 둔다', () => {
    const ctx = fixture({ signature: '7/8 (2+3+2)', division: 2 });
    expect(timing(ctx)[0]).toEqual([0, 4, 10]);
    ctx.settings.rhythm = '엇박';
    expect(timing(ctx)[0]).toEqual([2, 8, 12]);
    const coarse = fixture({ signature: '4/4', division: 1 });
    coarse.settings.rhythm = '엇박';
    expect(timing(coarse)[0]).toEqual([1, 3]);
    expect(timing(fixture({ signature: '3/8', division: 2 }))[0]).toEqual([0, 2, 4]);
  });

  it('모든 격자의 최소·최대 밀도에서 유효한 위치를 중복 없이 반환한다', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      for (const division of divisions) {
        const ctx = fixture({ signature, division });
        const { steps } = barGrid(ctx.song.meter);
        for (const [i, style] of styles.entries()) {
          for (const rhythm of ['스타일 기본', '엇박'] as const) {
            for (const density of [0, 100]) {
              ctx.settings = {
                ...ctx.settings,
                rhythm,
                style,
                density,
                development: developments[i % developments.length],
              };
              ctx.variant = i % 3;
              const valid = timing(ctx).every(
                (row) =>
                  row.length &&
                  row.every(
                    (n, j) => Number.isInteger(n) && n >= 0 && n < steps && (!j || row[j - 1] < n),
                  ),
              );
              expect(valid).toBe(true);
            }
          }
        }
      }
    }
  });
});
