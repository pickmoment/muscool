import { describe, expect, it } from 'vitest';
import { autoBassline, isBassPitch } from '../bassline';
import { barGrid, divisions, signatures, type Signature } from '../meter';
import { isPitch, inMajor } from '../pitches';
import { changeMeter, newSong, parseSong } from '../song';
import { writeBass, writeMelody } from './lines';
import type { Context } from './types';

function boundary(): Context {
  const song = newSong(0);
  const left = song.parts[0];
  const right = newSong(-1, 1).parts[0];
  right.melody[4] = 69;
  right.harmony.chords[0] = 'F';
  right.bassline = Array(16).fill(null);
  right.bassline![3] = 45;
  song.parts.push(right);
  return { song, left, right, target: structuredClone(left), insert: false, grid: barGrid() };
}

describe('연결구의 멜로디와 베이스', () => {
  it('마지막 두 박만 고치고 쉼 뒤에 나오는 첫 멜로디와 직접 쓴 베이스로 접근한다', () => {
    const ctx = boundary();
    const before = structuredClone(ctx.song);
    const { target, left } = ctx;
    writeMelody(ctx, 'passing');
    writeBass(ctx, 'chromatic');
    expect(target.melody.slice(0, 56)).toEqual(left.melody.slice(0, 56));
    const last = target.melody.filter(Boolean).at(-1)!;
    expect(inMajor(last, 0)).toBe(true);
    expect([1, 2]).toContain(Math.abs(last - 69));
    expect(target.bassline!.slice(0, 56)).toEqual(autoBassline(left).slice(0, 56));
    expect(Math.abs(target.bassline!.filter(Boolean).at(-1)! - 45)).toBe(1);
    expect(ctx.song).toEqual(before);
  });

  it('같은 화음이 반복돼도 순차진행과 반음 진행의 마지막 두 음이 구별된다', () => {
    const ctx = boundary();
    ctx.right.harmony.chords[0] = 'C';
    delete ctx.right.bassline;
    writeBass(ctx, 'step');
    expect(ctx.target.bassline!.slice(-8).filter(Boolean)).toEqual([33, 35]);
    writeBass(ctx, 'chromatic');
    expect(ctx.target.bassline!.slice(-8).filter(Boolean)).toEqual([38, 37]);
  });

  it('동기는 첫 네 음과 강세를 압축해 인용하고 못갖춘마디는 마지막 약박에 들어온다', () => {
    const ctx = boundary();
    writeMelody(ctx, 'quote');
    expect(ctx.target.melody.slice(56).filter(Boolean)).toEqual([60, 64, 67, 64]);
    expect([56, 58, 60, 62].map((i) => ctx.target.strengths[i])).toEqual([94, 74, 85, 74]);
    ctx.target = structuredClone(ctx.left);
    writeMelody(ctx, 'pickup');
    expect(ctx.target.melody.slice(0, 60)).toEqual(ctx.left.melody.slice(0, 60));
    expect(ctx.target.melody.slice(60, 62)).toEqual([null, null]);
    expect(ctx.target.melody.slice(62).filter(Boolean)).toHaveLength(2);
  });

  it('삽입한 연결구의 음계 진행과 워킹 베이스는 다음 마디 화음으로 이어진다', () => {
    const ctx = boundary();
    ctx.insert = true;
    ctx.target = newSong(-1, 2).parts[0];
    ctx.target.harmony.chords = ['Dm7', 'G7'];
    ctx.right.melody.fill(null);
    delete ctx.right.bassline;
    writeBass(ctx, 'walk');
    expect(ctx.target.bassline?.filter(Boolean)).toHaveLength(8);
    expect(ctx.target.bassline?.[0]).toBe(38);
    expect(ctx.target.bassline?.[16]).toBe(43);
    expect(Math.abs(ctx.target.bassline![28]! - 41)).toBe(1);
    for (const style of ['rise', 'fall'] as const) {
      writeMelody(ctx, style);
      const pitches = ctx.target.melody.filter((n) => n !== null);
      const direction = style === 'rise' ? 1 : -1;
      expect(pitches.slice(1).every((n, i) => (n - pitches[i]) * direction > 0)).toBe(true);
      expect([1, 2]).toContain((65 - pitches.at(-1)!) * direction);
    }
  });

  it('모든 격자에서 음역 양끝과 빈 구간을 포함해 저장 가능한 연결구를 만든다', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      for (const division of divisions) {
        const song = changeMeter(newSong(-1, 4), { signature, division })!;
        const grid = barGrid(song.meter);
        const left = song.parts[0];
        const right = structuredClone(left);
        const target = structuredClone(left);
        const ctx = { song, left, right, target, insert: true, grid };
        for (const style of ['passing', 'quote', 'pickup', 'rise', 'fall'] as const) {
          right.melody[0] = style === 'rise' ? 36 : style === 'fall' ? 96 : null;
          writeMelody(ctx, style);
          expect(target.melody.some(Boolean)).toBe(true);
          expect(target.melody.every((n) => n === null || isPitch(n))).toBe(true);
          expect(target.lengths.every((n) => n > 0 && n <= grid.steps)).toBe(true);
        }
        for (const style of ['step', 'walk', 'chromatic'] as const) {
          right.bassline = [style === 'walk' ? 60 : 24, ...left.melody.slice(1)];
          writeBass(ctx, style);
          expect(target.bassline!.every((n) => n === null || isBassPitch(n))).toBe(true);
        }
        const result = { ...song, parts: [left, target, right] };
        expect(parseSong(result)).toEqual(result);
      }
    }
  });
});
