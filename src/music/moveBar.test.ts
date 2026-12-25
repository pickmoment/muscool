import { expect, it } from 'vitest';
import { moveBar } from './moveBar';
import { changeMeter, newSong, parseSong } from './song';
import { snapshotBar } from './barVersions';

it('홀수 박자 마디의 모든 트랙, 강약과 추가 악기를 한 단위로 옮긴다', () => {
  const meter = { signature: '7/8 (2+2+3)', division: 1 } as const;
  const song = changeMeter(newSong(-1, 3), meter)!;
  const part = song.parts[0];
  part.melody[1] = 72;
  part.strengths[1] = 97;
  part.lengths[1] = 3;
  part.drums.snare[5] = true;
  part.drums.kick[9] = true;
  part.drums.hat[19] = true;
  part.bassline = Array(21).fill(null);
  part.bassline[2] = 44;
  part.harmony = {
    bass: true,
    chords: ['C', 'G', 'F'],
    secondChords: ['Am', null, null],
    patterns: [{ style: 'pop-steady', chords: [0, 4], bass: [1, 6] }, null, null],
  };
  part.texture = [{ layers: { kick: false } }, null, null];
  part.dynamics = [78, 55, 90];
  part.orchestra = [
    {
      style: 'answer',
      instrument: 'flute',
      volume: 75,
      threshold: 0,
      muted: false,
      bars: [true, false, null],
      answers: [[{ at: 4, midi: 74, length: 2, strength: 80 }], null, []],
    },
  ];
  const original = structuredClone(part);
  const moved = moveBar(part, 0, 2);
  expect(part).toEqual(original);
  expect(parseSong({ ...song, parts: [moved] }).parts[0]).toEqual(moved);
  for (const [to, from] of [1, 2, 0].entries())
    expect(snapshotBar(moved, to, meter)).toEqual(snapshotBar(part, from, meter));
  expect(moveBar(moved, 2, 0)).toEqual(part);
  expect(moveBar(part, 1, 1)).toBe(part);
  expect(moveBar(part, -1, 2)).toBe(part);
  expect(moveBar(part, 0, 3)).toBe(part);
});
