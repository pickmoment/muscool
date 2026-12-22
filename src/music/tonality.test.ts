import { describe, expect, it } from 'vitest';
import { CHORDS, shiftChord, type ChordId } from './chords';
import { applyGenre } from './genre';
import { recommendMeasure } from './measure';
import { barGrid } from './meter';
import { roots } from './pitches';
import { newSong, parseSong } from './song';
import {
  approachChord,
  chordInKey,
  chordPalette,
  commonTriads,
  keyProgressions,
  toneRole,
  triads,
} from './tonality';
import { transitionCandidates } from './transitions';

describe('조성별 화음과 선율', () => {
  it('전조할 때 두 음계가 공유하는 3화음만 찾는다', () => {
    expect(commonTriads({}, { tonic: 7 })).toEqual(['C', 'Em', 'G', 'Am']);
    expect(commonTriads({}, { tonic: 9, minor: true })).toEqual(triads({}));
    expect(commonTriads({}, { tonic: 6 })).toEqual([]);
  });
  it('모든 근음과 화음에서 여러 옥타브 이조를 왕복한다', () => {
    const ids = Object.keys(CHORDS) as ChordId[];
    expect(ids).toHaveLength(240);
    for (const id of ids)
      for (const step of [-25, 1, 6, 13]) {
        const next = shiftChord(id, step);
        expect(shiftChord(next, -step)).toBe(id);
        expect(CHORDS[next].root % 12).toBe((CHORDS[id].root + step + 12) % 12);
      }
  });
  it('12개 장조와 자연 단조에서 음계 안의 화음을 추천한다', () => {
    for (const tonic of roots.keys())
      for (const minor of [true, false]) {
        const key = { tonic, minor };
        expect(triads(key)[0]).toBe(roots[tonic] + (minor ? 'm' : ''));
        expect(new Set(chordPalette(key, true)).size).toBe(13);
        for (const chord of chordPalette(key, true)) expect(chordInKey(chord, key)).toBe(true);
        for (const { chords } of keyProgressions(key)) {
          for (const chord of chords) expect(CHORDS[chord]).toBeDefined();
        }
      }
  });
  it('단조에서 화음과 음계의 색을 구별하고 빈 마디에 단조와 7화음을 추천한다', () => {
    const song = { ...newSong(-1), tonic: 2, minor: true };
    expect(toneRole(65, song, 'Dm')).toBe('chord');
    expect(toneRole(64, song, 'Dm')).toBe('scale');
    expect(toneRole(66, song, 'Dm')).toBe('outside');
    expect(recommendMeasure(song, 0, 0, '화음')[0]).toMatchObject({ chord: 'Dm' });
    expect(recommendMeasure(song, 0, 0, '화음', true)[0]).toMatchObject({ chord: 'Dm7' });
    const melody = recommendMeasure(song, 0, 0, '멜로디')[0];
    expect(
      melody.element === '멜로디' &&
        melody.notes.every((n) => toneRole(n.midi, song, 'Dm') === 'chord'),
    ).toBe(true);
  });
  it('조성에 따라 장르 반주와 구간 연결을 바꾼다', () => {
    const song = { ...newSong(-1), tonic: 7 };
    const part = song.parts[0];
    applyGenre(part, 0, barGrid(), 'pop-steady', 'all', song);
    expect(part.harmony.chords[0]).toBe('G');
    part.melody[0] = 36;
    part.melody[4] = 96;
    part.melody[8] = 66;
    song.parts.push(structuredClone(part));
    const chord = transitionCandidates(song, 0).find((t) => t.id === 'chord');
    expect(chord?.song.parts[0].harmony.chords.at(-1)).toBe('D');
    expect(parseSong(JSON.parse(JSON.stringify(song)))).toEqual(song);
    expect(approachChord('F#m', { tonic: 6, minor: true })).toBe('C#7');
  });
});
