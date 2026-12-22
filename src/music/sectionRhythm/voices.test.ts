import { describe, expect, it } from 'vitest';
import { autoBassline, isBassPitch } from '../bassline';
import { barGrid, divisions, signatures, type Signature } from '../meter';
import { changeMeter, melodyDuration, newSong, type Part } from '../song';
import { writeBass, writeMelody } from './voices';

const grid = barGrid();
function note(part: Part, step: number, midi: number, strength: number, length: number) {
  part.melody[step] = midi;
  part.strengths[step] = strength;
  part.lengths[step] = length;
}
const melody = (p: Part) =>
  p.melody.flatMap((n, i) => (n === null ? [] : [[i, n, p.strengths[i], melodyDuration(p, i)]]));
const bass = (p: Part) => p.bassline?.flatMap((n, i) => (n === null ? [] : [[i, n]]));

describe('구간 리듬의 멜로디 배치', () => {
  it('앞뒤 마디에 걸친 음은 그대로 두고 남는 구간에서만 강약과 음 순서를 옮긴다', () => {
    const p = newSong(-1, 3).parts[0];
    note(p, 14, 62, 90, 6);
    note(p, 20, 67, 60, 4);
    note(p, 25, 65, 70, 3);
    note(p, 30, 64, 85, 6);
    note(p, 39, 63, 60, 1);
    writeMelody(p, 1, grid, [0, 2, 6, 8, 14, 15]);
    expect(melody(p)).toEqual([
      [14, 62, 90, 6],
      [22, 67, 60, 2],
      [24, 65, 70, 3],
      [30, 64, 85, 6],
      [39, 63, 60, 1],
    ]);
  });

  it('첫 음이 이전 마디의 긴 음을 끊고 있으면 그 위치를 유지한다', () => {
    const p = newSong(-1, 2).parts[0];
    note(p, 12, 62, 90, 12);
    note(p, 17, 64, 71, 2);
    note(p, 24, 65, 72, 1);
    writeMelody(p, 1, grid, [0, 4, 9]);
    expect(melody(p)).toEqual([
      [12, 62, 90, 5],
      [17, 64, 71, 2],
      [25, 65, 72, 1],
    ]);
  });

  it('리듬이 성기거나 촘촘해도 음을 추가하거나 잃지 않고 가까운 위치에 맞춘다', () => {
    const p = newSong(-1, 1).parts[0];
    note(p, 0, 60, 78, 2);
    note(p, 5, 64, 80, 1);
    note(p, 10, 62, 82, 2);
    writeMelody(p, 0, grid, [11, 11, -1, 16, 2.5]);
    expect(melody(p)).toEqual([
      [0, 60, 78, 2],
      [5, 64, 80, 1],
      [11, 62, 82, 2],
    ]);
    writeMelody(p, 0, grid, [1, 4, 7, 10, 15]);
    expect(melody(p)).toEqual([
      [1, 60, 78, 2],
      [4, 64, 80, 1],
      [10, 62, 82, 2],
    ]);
    writeMelody(p, 0, grid, [5, 8, 15]);
    expect(melody(p)).toEqual([
      [5, 60, 78, 2],
      [8, 64, 80, 1],
      [15, 62, 82, 1],
    ]);
  });

  it('빈 가락이나 빈 패턴을 그대로 둔다', () => {
    const p = newSong(-1, 2).parts[0];
    note(p, 0, 60, 82, 8);
    const before = structuredClone(p);
    writeMelody(p, 0, grid, []);
    writeMelody(p, 1, grid, [0, 2]);
    writeBass(p, 1, grid, [0, 2], 'keep', {});
    expect(p).toEqual(before);
  });
});

describe('구간 리듬의 베이스 배치', () => {
  it('코드가 없을 때 단조의 으뜸음부터 걷고 전위된 화음은 실제 근음부터 연주한다', () => {
    const p = newSong(-1, 2).parts[0];
    p.harmony.chords[1] = 'F';
    writeBass(p, 0, grid, [0, 2, 4, 6, 8, 10, 12, 14], 'walk', { tonic: 9, minor: true });
    expect(p.bassline?.filter(isBassPitch)).toEqual([33, 35, 36, 38, 40, 38, 36, 35]);
    writeBass(p, 1, grid, [5, 2, 2, 9, -1, 16], 'octave', {});
    expect(bass(p)?.slice(-3)).toEqual([
      [18, 41],
      [21, 53],
      [25, 41],
    ]);
    writeBass(p, 1, grid, [0, 7], 'root', {});
    expect(bass(p)?.slice(-2)).toEqual([
      [16, 41],
      [23, 41],
    ]);
    p.harmony.chords[1] = 'Bdim';
    writeBass(p, 1, grid, [0, 1, 2, 3, 4], 'walk', {});
    expect(p.bassline?.slice(16, 21)).toEqual([35, 36, 38, 40, 41]);
  });

  it('keep은 이전 음 수와 실제 음높이를 보존하고 다른 모드의 빈 패턴은 해당 마디만 쉰다', () => {
    const p = newSong(-1, 2).parts[0];
    p.harmony = { chords: ['C', 'G'], bass: true };
    writeBass(p, 0, grid, [], 'keep', {});
    expect(p.bassline).toBeUndefined();
    writeBass(p, 0, grid, [2, 6], 'keep', {});
    expect(bass(p)).toEqual([
      [2, 36],
      [6, 36],
      [16, 43],
      [24, 43],
    ]);
    p.bassline![2] = 60;
    p.bassline![6] = 24;
    writeBass(p, 0, grid, [8], 'keep', {});
    expect(bass(p)).toEqual([
      [2, 60],
      [8, 24],
      [16, 43],
      [24, 43],
    ]);
    writeBass(p, 0, grid, [1, 7, 13], 'keep', {});
    expect(bass(p)).toEqual([
      [1, 60],
      [7, 24],
      [16, 43],
      [24, 43],
    ]);
    writeBass(p, 1, grid, [], 'root', {});
    expect(bass(p)).toEqual([
      [1, 60],
      [7, 24],
    ]);
  });

  it('66가지 박자와 분할에서 멜로디와 베이스를 옮겨도 양옆 마디를 건드리지 않는다', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      for (const division of divisions) {
        const song = changeMeter(newSong(-1, 3), { signature, division })!;
        const p = song.parts[0];
        const meter = barGrid(song.meter);
        const { steps } = meter;
        p.harmony = {
          chords: ['C', 'F', 'G'],
          bass: true,
          patterns: [{ style: 'pop-steady', chords: [0], bass: [0, steps - 1] }, null, null],
        };
        note(p, 0, 60, 70, 1);
        note(p, steps, 64, 80, 1);
        note(p, 2 * steps, 67, 90, 1);
        const before = structuredClone(p);
        const automatic = autoBassline(p, meter);
        writeMelody(p, 1, meter, [steps - 1]);
        expect(melody(p)).toEqual([
          [0, 60, 70, 1],
          [2 * steps - 1, 64, 80, 1],
          [2 * steps, 67, 90, 1],
        ]);
        for (const mode of ['walk', 'root', 'octave', 'keep'] as const) {
          writeBass(p, 1, meter, [0, steps - 1], mode, {});
          expect(p.bassline).toHaveLength(3 * steps);
          expect(p.bassline?.slice(0, steps)).toEqual(automatic.slice(0, steps));
          expect(p.bassline?.slice(2 * steps)).toEqual(automatic.slice(2 * steps));
          expect(p.bassline?.slice(steps, 2 * steps).filter(isBassPitch)).toHaveLength(2);
        }
        for (const key of ['melody', 'strengths', 'lengths'] as const) {
          expect(p[key].slice(0, steps)).toEqual(before[key].slice(0, steps));
          expect(p[key].slice(2 * steps)).toEqual(before[key].slice(2 * steps));
        }
        expect(p.harmony).toEqual(before.harmony);
      }
    }
  });
});
