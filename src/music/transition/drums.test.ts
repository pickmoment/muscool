import { describe, expect, it } from 'vitest';
import { barGrid, defaultMeter, divisions, signatures, type Signature } from '../meter';
import { changeMeter, drumOrder, newSong, resizePart, type Part } from '../song';
import { writeDrums } from './drums';
import type { Context } from './types';

const styles = ['fill', 'syncopate', 'build', 'contrast'] as const;

function pair(bars = 0, meter = defaultMeter): Context {
  const song = changeMeter(newSong(-1, 2), meter)!;
  const left = song.parts[0];
  const right = structuredClone(left);
  song.parts.push(right);
  const target = bars ? resizePart(left, bars, meter.division) : structuredClone(left);
  return { song, left, right, target, insert: bars > 0, grid: barGrid(meter) };
}

function count(part: Part, start: number, end: number) {
  return drumOrder.reduce(
    (n, id) => n + part.drums[id].slice(start, end).filter(Boolean).length,
    0,
  );
}

describe('구간 사이의 드럼 연결', () => {
  it('수동 하이햇, 큰박만 켜진 킥, 꺼진 스네어를 한 마디에서 따로 처리한다', () => {
    for (const style of styles) {
      const ctx = pair();
      const { target, right } = ctx;
      target.texture = [null, { energy: 65, layers: { hat: true, snare: false } }];
      right.texture = [{ energy: 20 }, null];
      target.drums.snare[30] = target.drums.kick[31] = true;
      const before = structuredClone(target);
      writeDrums(ctx, style);
      expect(target.drums.snare).toEqual(before.drums.snare);
      expect(target.drums.hat.slice(16).some(Boolean)).toBe(true);
      for (let i = 16; i < 32; i++)
        if (i % 4) expect(target.drums.kick[i]).toBe(before.drums.kick[i]);
      expect(target.texture).toEqual(before.texture);
    }
  });

  it('연결구에서 앞 마디의 꺼진 드럼 대신 뒷마디에 들리는 비트를 가져온다', () => {
    const ctx = pair(2);
    ctx.left.texture = [null, { layers: { kick: false } }];
    ctx.left.drums.kick[18] = true;
    ctx.right.drums.hat[3] = true;
    writeDrums(ctx, 'fill');
    expect(ctx.target.drums.kick[2]).toBe(false);
    expect(ctx.target.drums.hat[3]).toBe(true);
  });

  it('앞 구간 마지막 마디의 드럼만 바꾸고 다른 파트와 두 원본을 보존한다', () => {
    for (const style of styles) {
      const ctx = pair();
      const { target, left, song } = ctx;
      left.drums.kick[2] = target.drums.kick[2] = true;
      target.melody[31] = 72;
      target.energy = 90;
      target.harmony.chords[1] = 'C';
      const before = structuredClone(target);
      const original = structuredClone(song);
      writeDrums(ctx, style);
      expect(song).toEqual(original);
      expect({ ...target, drums: before.drums }).toEqual(before);
      expect(count(target, 16, 32)).toBeGreaterThan(0);
      for (const id of drumOrder)
        expect(target.drums[id].slice(0, 16)).toEqual(before.drums[id].slice(0, 16));
    }
  });

  it('앞의 비트를 이어받아 마지막 큰박을 채우거나 앞당긴다', () => {
    const ctx = pair(2);
    ctx.left.drums.kick[19] = true;
    ctx.left.drums.snare[23] = true;
    writeDrums(ctx, 'fill');
    const { kick, snare } = ctx.target.drums;
    expect([kick[3], kick[19], snare[7], snare[23]]).toEqual([true, true, true, true]);
    expect(snare.slice(28)).toEqual([true, true, true, true]);
    writeDrums(ctx, 'syncopate');
    expect(snare[26]).toBe(true);
    expect(count(ctx.target, 28, 29)).toBe(0);
    expect(kick[30]).toBe(true);
  });

  it('고조는 네 마디에 걸쳐 밀도를 높이고 대비는 다음 구간 에너지에 반응한다', () => {
    const ctx = pair(4);
    writeDrums(ctx, 'build');
    const density = [0, 16, 32, 48].map((step) => count(ctx.target, step, step + 16));
    expect(density.slice(1).every((n, i) => n > density[i])).toBe(true);
    ctx.right.energy = 80;
    writeDrums(ctx, 'contrast');
    expect(count(ctx.target, 0, 64)).toBe(4);
    ctx.right.energy = 20;
    writeDrums(ctx, 'contrast');
    expect(count(ctx.target, 0, 64)).toBeGreaterThan(16);
  });

  it('기본 비트에서는 큰박만 편집하고 브레이크와 숨은 음을 남겨 둔다', () => {
    const ctx = pair();
    const { target } = ctx;
    target.energy = 70;
    target.dropout = true;
    target.drums.hat[24] = target.drums.snare[29] = target.drums.kick[22] = true;
    writeDrums(ctx, 'syncopate');
    expect(target.drums.snare[20]).toBe(true);
    expect(target.drums.hat[24]).toBe(true);
    expect(target.drums.snare[29]).toBe(true);
    expect(target.drums.kick[22]).toBe(true);
    expect(count(target, 0, 32)).toBe(4);
  });

  it('모든 박자와 분할에서 연결구의 각 마디에 범위 안의 타격을 쓴다', () => {
    for (const signature of Object.keys(signatures) as Signature[])
      for (const division of divisions)
        for (const style of styles) {
          const ctx = pair(3, { signature, division });
          const { target, grid } = ctx;
          writeDrums(ctx, style);
          for (const row of Object.values(target.drums)) {
            expect(row).toHaveLength(grid.steps * 3);
            expect(row.every((hit) => typeof hit === 'boolean')).toBe(true);
          }
          for (let i = 0; i < 3; i++)
            expect(count(target, i * grid.steps, (i + 1) * grid.steps)).toBeGreaterThan(0);
        }
  });
});
