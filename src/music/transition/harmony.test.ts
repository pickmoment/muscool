import { describe, expect, it } from 'vitest';
import { autoBassline } from '../bassline';
import { CHORDS, shiftChord, type ChordId } from '../chords';
import { barGrid, defaultMeter, type Meter } from '../meter';
import { changeMeter, newSong, parseSong, resizePart } from '../song';
import { commonTriads } from '../tonality';
import { writeHarmony } from './harmony';
import type { Context } from './types';

function setup(chord: ChordId | null, bars = 0, meter: Meter = defaultMeter): Context {
  const song = changeMeter(newSong(-1, 2), meter)!;
  const left = song.parts[0];
  const right = structuredClone(left);
  right.harmony.chords[0] = chord;
  song.parts.push(right);
  const target = bars ? resizePart(left, bars, meter.division) : structuredClone(left);
  return { song, left, right, target, insert: bars > 0, grid: barGrid(meter) };
}

describe('구간 연결 화성', () => {
  it('마지막 한 마디만 바꾸고 자동 베이스의 리듬과 반주 패턴을 보존한다', () => {
    const ctx = setup('Am7', 0, { signature: '7/8 (2+2+3)', division: 2 });
    const { left, target, song, grid } = ctx;
    left.harmony = {
      chords: ['C', 'F'],
      bass: true,
      patterns: [null, { style: 'pop-lively', chords: [0, 5], bass: [0, 4, 8] }],
    };
    target.harmony = structuredClone(left.harmony);
    const before = structuredClone(song);
    expect(writeHarmony(ctx, 'dominant')).toContain('Am7');
    expect(target.harmony).toEqual({ ...left.harmony, chords: ['C', 'E7'] });
    const bass = autoBassline(target, grid);
    expect(bass.slice(grid.steps).filter(Boolean)).toEqual(Array(3).fill(CHORDS.E7.root));
    expect(song).toEqual(before);
  });

  it('도착 화음이 없으면 첫 선율음, 그마저 없으면 곡의 으뜸화음을 기준으로 한다', () => {
    const ctx = setup(null, 1);
    ctx.song.tonic = 2;
    ctx.song.minor = true;
    expect(writeHarmony(ctx, 'dominant')).toContain('으뜸화음 Dm');
    expect(ctx.target.harmony.chords).toEqual(['A7']);
    ctx.right.melody[3] = 67;
    expect(writeHarmony(ctx, 'dominant')).toContain('첫 음 G4');
    expect(ctx.target.harmony.chords).toEqual(['D7']);
  });

  it('두 조에서 실제로 공유하는 화음을 사용하고, 공통 화음이 없으면 쓰지 않는다', () => {
    for (const count of [1, 2, 3, 4]) {
      const ctx = setup('Gmaj7', count);
      expect(writeHarmony(ctx, 'pivot')).toContain('G 장조');
      const shared = commonTriads(ctx.song, { tonic: 7 });
      const line = ctx.target.harmony.chords;
      expect(line[count === 4 ? 1 : 0]).toBeOneOf(shared);
      if (count > 1) expect(line.at(-1)).toBe('D7');
      expect(line.every(Boolean)).toBe(true);
    }
    const distant = setup('F#', 2);
    expect(writeHarmony(distant, 'pivot')).toBeNull();
    expect(distant.target.harmony.chords).toEqual([null, null]);
  });

  it('장·단조에 맞는 전조 진행을 넣되 곡의 조성과 실제 도착 화음은 건드리지 않는다', () => {
    for (const [arrival, expected] of [
      ['Dmaj9', ['Em7', 'A7']],
      ['Dm9', ['Em7b5', 'A7']],
    ] as const) {
      const ctx = setup(arrival, 2);
      const before = structuredClone(ctx.song);
      expect(writeHarmony(ctx, 'modulate')).toContain(arrival);
      expect(ctx.target.harmony.chords).toEqual(expected);
      expect(ctx.song).toEqual(before);
    }
    expect(writeHarmony(setup('G', 1), 'modulate')).toBeNull();
    expect(writeHarmony(setup('C', 2), 'modulate')).toBeNull();
  });

  it('모든 근음에서 1~4마디 반음계 접근을 저장하며 수동 베이스를 유지한다', () => {
    for (let tonic = 0; tonic < 12; tonic++) {
      for (let count = 1; count <= 4; count++) {
        const ctx = setup(shiftChord('Cm', tonic), count);
        const { target, left, right, song } = ctx;
        const bass = Array(target.melody.length).fill(null);
        bass[0] = 36;
        target.bassline = [...bass];
        writeHarmony(ctx, 'chromatic');
        target.harmony.chords.forEach((id, i) => {
          expect(CHORDS[id!].root % 12).toBe((tonic + count - i) % 12);
        });
        expect(target.bassline).toEqual(bass);
        const result = { ...song, parts: [left, target, right] };
        expect(parseSong(result)).toEqual(result);
      }
    }
  });
});
