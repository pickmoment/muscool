import { describe, it, expect } from 'vitest';
import { CHORDS, shiftChord, type ChordId } from '../chords';
import { newSong, parseSong, type Song } from '../song';
import { keyProgressions } from '../tonality';
import { sounds } from '../../audio/score';
import { ranked } from './rank';
import { makeContext } from './context';
import harmony from './harmony';

function choices(song: Song, bar: number, sevenths = false) {
  return ranked(makeContext(song, 0, bar, sevenths), harmony).filter((c) => c.element === '화음');
}

describe('화음의 기능과 색채', () => {
  it('장단조 24개에서 II–V–I 연결과 딸림화음의 해결을 우선한다', () => {
    for (const minor of [false, true])
      for (let tonic = 0; tonic < 12; tonic++) {
        const song = { ...newSong(-1, 3), tonic, minor };
        const key = (id: ChordId) => shiftChord(id, tonic);
        const home = key(minor ? 'Cm' : 'C');
        const [part] = song.parts;
        part.harmony.chords = [key(minor ? 'Dm7b5' : 'Dm7'), null, home];
        const list = choices(song, 1);
        expect(list[0].chord).toBe(key('G7'));
        expect(list[0].reason).toContain(home);
        expect(new Set(list.map((c) => c.group)).size).toBe(5);
        part.harmony.chords = [null, key('G7'), null];
        const arrival = choices(song, 2);
        expect(arrival[0].chord).toBe(home);
        expect(arrival[0].reason).toContain(key('G7'));
        expect(choices(song, 2, true)[0].chord).toBe(key(minor ? 'Cm7' : 'Cmaj7'));
        const patterns = keyProgressions(song);
        expect(new Set(patterns.map((p) => p.name)).size).toBe(minor ? 10 : 11);
      }
  });
  it('다음 코드에 맞춰 세컨더리 도미넌트와 반음 접근을 바꾼다', () => {
    const s = newSong(-1, 3);
    s.parts[0].harmony.chords = [null, null, 'Am'];
    const list = choices(s, 1);
    expect(list[0].chord).toBe('E7');
    expect(list.map((c) => c.chord)).toEqual(
      expect.arrayContaining(['Bb7', 'Abdim7', 'E13', 'Fm', 'Cm']),
    );
    expect(list.find((c) => c.chord === 'Bb7')?.reason).toContain('Am');
  });
  it('멜로디의 긴 음과 수동 베이스를 평가해 안정적인 화음을 고른다', () => {
    const s = newSong(-1, 2);
    const p = s.parts[0];
    p.bassline = p.melody.map((_, i) => (i === 0 ? 38 : null));
    p.melody[0] = 65;
    p.lengths[0] = 10;
    p.melody[10] = 62;
    p.lengths[10] = 4;
    const list = choices(s, 0);
    expect(list[0].chord).toBe('Dm');
    expect(list[0].reason).toContain('F·D');
    expect(list.at(-1)!.score).toBeLessThan(list[0].score);
  });
  it('확장음과 반감7화음을 저장하고 선택한 음높이로 연주한다', () => {
    const s = newSong(-1, 4);
    const chords: ChordId[] = ['Dm7b5', 'G13', 'Cmaj9', 'Cmadd9'];
    s.parts[0].harmony.chords = chords;
    expect(CHORDS.G13.notes).toEqual([55, 59, 65, 69, 76]);
    const saved = parseSong(JSON.parse(JSON.stringify(s)));
    chords.forEach((chord, i) => {
      expect(
        sounds(saved, i * 16)
          .filter((e) => e.channel === 1)
          .map((e) => e.midi),
      ).toEqual(CHORDS[chord].notes);
    });
  });
});
