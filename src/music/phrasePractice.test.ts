import { describe, expect, it } from 'vitest';
import { phraseExercises } from './phrasePractice';
import { changeMeter, newSong, parseSong, partBars, songBars } from './song';

describe('내 곡으로 연습', () => {
  it('앞의 주제와 뒷부분을 보존하고 마지막에 두 마디만 붙인다', () => {
    const song = newSong(-1, 3);
    const part = song.parts[0];
    part.melody[0] = 64;
    part.melody[18] = 65;
    part.melody[44] = 59;
    part.strengths[18] = 115;
    part.texture = [{ energy: 94 }, null, { energy: 78 }];
    song.parts.unshift(newSong(-1, 2).parts[0]);
    song.parts.push(newSong(1).parts[0]);
    const before = structuredClone(song);
    const task = phraseExercises(song, 1, 0)[0];
    expect(task.editBar).toBe(3);
    expect([task.start, task.end]).toEqual([48, 112]);
    const [a, b] = task.options.map((t) => parseSong(t.song).parts[1]);
    expect(partBars(a)).toBe(5);
    expect(a.melody.slice(0, 48)).toEqual(part.melody);
    expect(a.melody.slice(48)).toEqual(part.melody.slice(0, 32));
    expect(a.strengths[66]).toBe(115);
    expect(a.texture?.[3]).toEqual(part.texture[0]);
    expect(b.melody[66]).not.toBe(a.melody[66]);
    expect({ ...b, melody: a.melody }).toEqual(a);
    expect(task.options[1].song.parts[2]).toEqual(before.parts[2]);
    expect(song).toEqual(before);
  });
  it('변박의 마지막 박만 쉬고 곡의 남은 길이를 지킨다', () => {
    const song = changeMeter(newSong(-1, 2), { signature: '7/8 (2+2+3)', division: 2 })!;
    const part = song.parts[0];
    part.drums.kick[0] = true;
    part.drums.hat[12] = true;
    song.parts.push(changeMeter(newSong(-1, 125), song.meter!)!.parts[0]);
    const [a, b] = phraseExercises(song, 0, 0)[0].options.map((t) => parseSong(t.song));
    expect(songBars(a)).toBe(128);
    expect(a.parts[0].drums.hat[40]).toBe(true);
    expect(b.parts[0].drums.hat[40]).toBe(false);
    expect(b.parts[0].drums.kick[28]).toBe(true);
    expect(phraseExercises(b, 0, 0)).toHaveLength(0);
  });
  it('화음 비교는 직접 입력한 저음을, 강약 비교는 음높이와 리듬을 유지한다', () => {
    const song = newSong(-1, 1);
    const part = song.parts[0];
    part.bassline = Array(16).fill(null);
    part.bassline[0] = 40;
    part.melody[0] = 60;
    part.melody[5] = 64;
    const [, harmony, accent] = phraseExercises(song, 0, 0);
    for (const take of harmony.options) {
      expect(take.song.parts[0].bassline).toEqual(part.bassline);
      expect(take.song.parts[0].harmony.chords[0]).toBeTruthy();
    }
    for (const take of accent.options)
      expect({ ...take.song.parts[0], strengths: part.strengths }).toEqual(part);
    expect(accent.options[1].song.parts[0].strengths[5]).toBeGreaterThan(
      accent.options[0].song.parts[0].strengths[5],
    );
  });
  it('무음인 경우 또는 끝 박이 잠긴 경우에는 구간 확장을 제안하지 않는다', () => {
    const song = newSong(-1, 1);
    expect(phraseExercises(song, 0, 0)).toEqual([]);
    song.parts[0].drums.kick[0] = true;
    song.parts[0].dropout = true;
    expect(phraseExercises(song, 0, 0)).toEqual([]);
  });
});
