import { describe, expect, it } from 'vitest';
import { sounds } from '../audio/score';
import {
  motifAnswers,
  motifRhythms,
  motifScale,
  motifSong,
  type MotifRhythm,
  type MotifAnswer,
} from './motif';
import { parseSong, partBars, songLength } from './song';
import { toneRole } from './tonality';

describe('모티프에서 시작', () => {
  it('모든 장단조에서 원형과 한 음 높은 가락이 음계를 따른다', () => {
    for (const minor of [false, true]) {
      for (let tonic = 0; tonic < 12; tonic++) {
        const key = { tonic, minor };
        const scale = motifScale(key);
        expect(scale).toHaveLength(9);
        expect(scale[0] % 12).toBe(tonic);
        expect(scale[7] - scale[0]).toBe(12);
        const song = motifSong([0, 2, 7], key, 'even', 'step');
        const pitches = song.parts[0].melody.filter((n) => n !== null);
        expect(pitches).toEqual([scale[0], scale[2], scale[7], scale[1], scale[3], scale[8]]);
        expect(pitches.every((n) => toneRole(n, key, null) === 'scale')).toBe(true);
      }
    }
  });
  it('편집기가 읽는 첫 마디를 보존하고 선택한 발전 기법만 덧붙인다', () => {
    for (const rhythm of Object.keys(motifRhythms) as MotifRhythm[]) {
      for (const degrees of [
        [1, 1, 4],
        [7, 0, 4, 6],
        [0, 4, 5, 7, 2],
      ]) {
        const base = motifSong(degrees, {}, rhythm, 'original').parts[0];
        for (const answer of Object.keys(motifAnswers) as MotifAnswer[]) {
          const song = motifSong(degrees, {}, rhythm, answer);
          const part = song.parts[0];
          expect(song.themes).toBeUndefined();
          expect(partBars(part)).toBe(answer === 'original' ? 1 : 2);
          expect(part.melody.slice(0, 16)).toEqual(base.melody);
          expect(part.lengths.slice(0, 16)).toEqual(base.lengths);
          const events = Array.from({ length: songLength(song) }, (_, step) =>
            sounds(song, step),
          ).flat();
          expect(events.every((e) => e.channel === 0)).toBe(true);
          expect(events.reduce((sum, e) => sum + e.duration, 0)).toBe(songLength(song));
          expect(parseSong(JSON.parse(JSON.stringify(song)))).toEqual(song);
        }
      }
    }
  });
  it('거꾸로와 쪼개기는 다른 응답을 만든다', () => {
    const seed = [0, 2, 4];
    const reverse = motifSong(seed, {}, 'even', 'reverse');
    const split = motifSong(seed, {}, 'even', 'split');
    expect(reverse.parts[0].melody.slice(16).filter((n) => n !== null)).toEqual([67, 64, 60]);
    expect(split.parts[0].melody.slice(16).filter((n) => n !== null)).toEqual([
      60, 60, 64, 64, 67, 67,
    ]);
  });
  it('잘못된 음 개수와 범위 밖 선택을 거부한다', () => {
    for (const degrees of [
      [0, 2],
      [0, 1, 2, 3, 4, 5],
      [0, 4, 8],
      [0, -1, 2],
    ]) {
      expect(() => motifSong(degrees, {}, 'even', 'original')).toThrow();
    }
  });
});
