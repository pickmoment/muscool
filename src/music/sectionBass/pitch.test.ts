import { describe, expect, it } from 'vitest';
import { isBassPitch } from '../bassline';
import { CHORDS, type ChordId } from '../chords';
import { barGrid, divisions, signatures, type Signature } from '../meter';
import { inMajor } from '../pitches';
import { changeMeter, newSong } from '../song';
import { pitches } from './pitch';
import { styles, type Context, type Settings } from './types';

function setup(chords: (ChordId | null)[], settings: Partial<Settings> = {}): Context {
  const song = newSong(-1, chords.length);
  song.parts[0].harmony.chords = chords;
  return {
    song,
    idx: 0,
    variant: 0,
    original: Array(chords.length * 16).fill(null),
    settings: {
      style: '근음',
      rhythm: '스타일 기본',
      development: '반복',
      approach: '없음',
      gap: '으뜸음',
      source: 0,
      center: 36,
      density: 50,
      pedal: 31,
      connect: false,
      protect: false,
      locked: [],
      ...settings,
    },
  };
}

const four = [0, 4, 8, 12];

describe('구간 베이스 음정', () => {
  it('근음과 변형된 5음, 옥타브, 코드톤, 페달을 구분한다', () => {
    const ctx = setup(['Cdim', 'Caug']);
    const line = (style: Settings['style']) =>
      pitches({ ...ctx, settings: { ...ctx.settings, style } }, [four, four]).filter(isBassPitch);
    expect(line('근음')).toEqual(Array(8).fill(36));
    expect(line('근음과 5도')).toEqual([36, 42, 36, 42, 36, 44, 36, 44]);
    expect(line('옥타브')).toEqual([36, 48, 36, 48, 36, 48, 36, 48]);
    expect(line('코드톤')).toEqual([36, 39, 42, 48, 36, 40, 44, 48]);
    expect(line('페달 포인트')).toEqual(Array(8).fill(31));
  });

  it('워킹은 음계를 따라 작은 폭으로 움직이고 반진행은 멜로디와 반대로 움직인다', () => {
    const ctx = setup(['C'], { style: '워킹' });
    const part = ctx.song.parts[0];
    [60, 62, 65, 60].forEach((note, i) => (part.melody[four[i]] = note));
    const walk = pitches(ctx, [four]).filter(isBassPitch);
    expect(walk.every((n) => inMajor(n, 0))).toBe(true);
    expect(walk.slice(1).every((n, i) => [1, 2, 3].includes(Math.abs(n - walk[i])))).toBe(true);
    ctx.settings.style = '반진행';
    const line = pitches(ctx, [four]).filter(isBassPitch);
    expect(line[0]).toBeGreaterThan(line[1]);
    expect(line[1]).toBeGreaterThan(line[2]);
    expect(line[3]).toBeGreaterThan(line[2]);
  });

  it('리듬을 고정한 한 마디에서도 워킹과 반진행의 각 후보가 구별된다', () => {
    const ctx = setup(['C'], { rhythm: '멜로디와 함께' });
    [60, 62, 65, 60].forEach((note, i) => (ctx.song.parts[0].melody[four[i]] = note));
    const distinct = new Set<string>();
    for (const style of ['워킹', '반진행'] as const) {
      ctx.settings.style = style;
      for (const variant of [0, 1, 2]) {
        const line = pitches({ ...ctx, variant }, [four]).filter(isBassPitch);
        distinct.add(line.join(','));
        if (style === '반진행') {
          expect(line[1]).toBeLessThan(line[0]);
          expect(line[2]).toBeLessThan(line[1]);
          expect(line[3]).toBeGreaterThan(line[2]);
        }
      }
    }
    expect(distinct.size).toBe(6);
  });

  it('쉼으로 잠근 마디를 건너뛰고 다음 잠금 마디의 첫 실제 음을 향한다', () => {
    const ctx = setup(['C', null, 'F', 'D'], { locked: [1, 2], approach: '도착음 미리 짚기' });
    ctx.original[36] = 49;
    ctx.original[38] = 33;
    const before = structuredClone(ctx);
    const result = pitches(ctx, [four, four, [], [0]]);
    expect(result.slice(16, 48)).toEqual(ctx.original.slice(16, 48));
    expect(result[12]).toBe(49);
    expect(ctx).toEqual(before);
    ctx.settings.approach = '반음';
    expect(pitches(ctx, [four, four, [], [0]])[12]).toBe(48);
    ctx.settings.approach = '음계';
    expect(inMajor(pitches(ctx, [four, four, [], [0]])[12]!, 0)).toBe(true);
    expect(pitches(ctx, [[12], four, [], [0]])[12]).toBe(36);
  });

  it('코드가 없을 때 단조의 으뜸화음, 앞 화음, 쉼을 선택한다', () => {
    const ctx = setup(['F', null], { style: '코드톤' });
    ctx.song.tonic = 9;
    ctx.song.minor = true;
    const second = () =>
      pitches(ctx, [four, four])
        .slice(16)
        .filter(isBassPitch)
        .map((n) => n % 12);
    expect(second()).toEqual([9, 0, 4, 9]);
    ctx.settings.gap = '앞 화음 유지';
    expect(second()).toEqual([5, 9, 0, 5]);
    ctx.settings.gap = '쉼';
    expect(second()).toEqual([]);
  });

  it('구간 연결을 켰을 때만 이웃 구간을 참조하며 브레이크에 가린 음을 보존한다', () => {
    const ctx = setup([null], { gap: '앞 화음 유지', approach: '도착음 미리 짚기' });
    const left = newSong(-1, 1).parts[0],
      right = structuredClone(left);
    left.harmony.chords[0] = 'G';
    right.bassline = Array(16).fill(null);
    right.bassline[3] = 45;
    ctx.song.parts[0].dropout = true;
    ctx.original[14] = 39;
    ctx.song.parts = [left, ctx.song.parts[0], right];
    ctx.idx = 1;
    expect(pitches(ctx, [four]).filter(isBassPitch)).toEqual([36, 36, 36, 39]);
    ctx.settings.connect = true;
    const line = pitches(ctx, [four]);
    expect(line[0]! % 12).toBe(7);
    expect(line[8]).toBe(45);
    expect(line[12]).toBeNull();
    expect(line[14]).toBe(39);
    right.texture = [{ layers: { bass: false } }];
    expect(pitches(ctx, [four])[8]).not.toBe(45);
    right.texture = [{ energy: 0, layers: { bass: true } }];
    expect(pitches(ctx, [four])[8]).toBe(45);
  });

  it('모든 코드의 구성음을 사용하며 음역 끝에서 코드를 벗어나지 않는다', () => {
    const chords = Object.keys(CHORDS) as ChordId[];
    const ctx = setup(['C'], { style: '코드톤' });
    for (const id of chords) {
      ctx.song.parts[0].harmony.chords[0] = id;
      for (const variant of [0, 1, 2]) {
        ctx.settings.center = variant === 1 ? 30 : 48;
        const notes = pitches({ ...ctx, variant }, [Array.from({ length: 16 }, (_, i) => i)]);
        expect(
          notes.every((n) => isBassPitch(n) && CHORDS[id].notes.some((t) => t % 12 === n % 12)),
        ).toBe(true);
      }
    }
  });

  it('모든 박자에서 음역 양끝의 도착음으로 접근해도 타격 수와 음역을 지킨다', () => {
    for (const signature of Object.keys(signatures) as Signature[])
      for (const division of divisions) {
        const ctx = setup(['F#', 'Gm'], { locked: [1], approach: '반음' });
        ctx.song = changeMeter(ctx.song, { signature, division })!;
        const size = barGrid(ctx.song.meter).steps;
        ctx.original = Array(size * 2).fill(null);
        const hits = [Array.from({ length: size }, (_, i) => i), []];
        for (const style of styles) {
          ctx.settings.style = style;
          for (const target of [24, 60]) {
            ctx.original[size] = target;
            const line = pitches(ctx, hits);
            expect(line.filter(isBassPitch)).toHaveLength(size + 1);
            expect(Math.abs(line[size - 1]! - target)).toBe(1);
          }
        }
      }
  });
});
