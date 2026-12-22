import { describe, expect, it } from 'vitest';
import {
  applyMeasureCandidate,
  copyMeasure,
  measureContents,
  recommendMeasure,
  repeatDrumBar,
} from './measure';
import { changeMeter, newSong, parseSong } from './song';

describe('마디별 편집과 추천', () => {
  it('선택한 중간 마디의 드럼만 구간 전체에 반복하고 나머지 파트는 보존한다', () => {
    const song = changeMeter(newSong(-1, 3), { signature: '7/8 (2+2+3)', division: 2 })!;
    const part = song.parts[0];
    part.drums.kick[3] = part.drums.snare[37] = true;
    part.drums.kick[14] = part.drums.hat[27] = true;
    part.melody[10] = 67;
    part.harmony.chords[1] = 'F';
    part.bassline = Array(42).fill(null);
    part.bassline[35] = 36;
    const expected = structuredClone(part);
    expected.drums.kick = Array.from({ length: 42 }, (_, i) => i % 14 === 0);
    expected.drums.snare.fill(false);
    expected.drums.hat = Array.from({ length: 42 }, (_, i) => i % 14 === 13);
    repeatDrumBar(part, 1);
    expect(part).toEqual(expected);
    expect(parseSong(song)).toEqual(song);
  });

  it('길고 강한 음을 우선해 서로 다른 화음을 제안한다', () => {
    const song = newSong(-1);
    const part = song.parts[0];
    part.melody[0] = 64;
    part.lengths[0] = 8;
    part.melody[9] = 62;
    part.lengths[9] = 1;
    const original = structuredClone(song);
    const candidates = recommendMeasure(song, 0, 0, '화음');
    expect(candidates.slice(0, 2)).toMatchObject([{ chord: 'C' }, { chord: 'Am' }]);
    expect(song).toEqual(original);
    applyMeasureCandidate(song.parts[0], 0, candidates[1]);
    expect(song.parts[0].harmony.chords).toEqual(['Am', null, null, null]);
    expect(song.parts[0].melody).toEqual(original.parts[0].melody);
  });

  it('7/8에서 코드와 드럼을 바탕으로 다음 칸을 넘지 않는 가락을 제안한다', () => {
    const song = changeMeter(newSong(-1), { signature: '7/8 (2+2+3)', division: 2 })!;
    const part = song.parts[0];
    part.harmony.chords[1] = 'Am';
    part.drums.kick[15] = true;
    part.drums.snare[19] = true;
    const first = recommendMeasure(song, 0, 1, '멜로디')[0];
    expect(first).toMatchObject({ notes: [{ step: 1 }, { step: 5 }, { step: 8 }] });
    const drums = structuredClone(part.drums);
    applyMeasureCandidate(part, 1, first);
    expect(part.melody.slice(0, 14).every((n) => n === null)).toBe(true);
    expect(
      part.melody
        .slice(14, 28)
        .filter((n) => n !== null)
        .every((n) => [0, 4, 9].includes(n! % 12)),
    ).toBe(true);
    expect(part.drums).toEqual(drums);
    expect(parseSong(song)).toEqual(song);
  });

  it('박자에 맞는 한 마디만 복사하고 대상 구간의 악기와 음량을 보존한다', () => {
    const song = changeMeter(newSong(-1), { signature: '6/8', division: 1 })!;
    const source = song.parts[0];
    source.melody[18] = 64;
    source.drums.kick[21] = true;
    source.harmony.chords[3] = 'C';
    const target = changeMeter(newSong(-1), { signature: '6/8', division: 1 })!.parts[0];
    target.instrument = 'bell';
    target.volumes.melody = 0.42;
    copyMeasure(source, 3, target, 0);
    expect(measureContents(target, 0)).toEqual({ melody: true, rhythm: true, chord: 'C' });
    expect(measureContents(target, 1)).toEqual({ melody: false, rhythm: false, chord: null });
    expect(target.instrument).toBe('bell');
    expect(target.volumes.melody).toBe(0.42);
  });
});
