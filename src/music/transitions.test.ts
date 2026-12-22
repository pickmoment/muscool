import { describe, expect, it } from 'vitest';
import { arrange, changeMeter, newSong, resizePart, withThemeLibrary } from './song';
import { transitionCandidates } from './transitions';

describe('구간 연결', () => {
  it('경계의 가락, 마지막 박, 화음 후보를 만들고 원본 주제를 보호한다', () => {
    const base = newSong(0);
    base.parts.push(arrange(base.parts[0], '응답'));
    const song = withThemeLibrary(base);
    const original = structuredClone(song);
    const candidates = transitionCandidates(song, 0);
    expect(candidates.map(({ id }) => id)).toEqual(['melody', 'rest', 'chord']);
    const [melody, rest, chord] = candidates.map(({ song }) => song);
    expect(melody.parts[1].melody[0]).toBe(song.parts[0].melody[60]);
    expect(melody.parts[1].lengths[0]).toBe(song.parts[1].lengths[0]);
    expect(rest.parts[0].melody.slice(60)).toEqual([null, null, null, null]);
    expect(rest.parts[0].drums.hat.slice(60).some(Boolean)).toBe(false);
    expect(chord.parts[0].harmony.chords).toEqual(['C', 'Am', 'F', 'G']);
    for (const candidate of candidates) expect(candidate.song.themes).toEqual(original.themes);
    expect(song).toEqual(original);
    expect(transitionCandidates(song, 1)).toEqual([]);
  });

  it('6/8 마지막 박에 들어온 앞 마디의 지속음을 줄인다', () => {
    const song = changeMeter(newSong(-1), { signature: '6/8', division: 1 })!;
    const left = resizePart(song.parts[0], 2, 1);
    const right = resizePart(song.parts[0], 1, 1);
    left.melody[5] = 67;
    left.lengths[5] = 5;
    left.drums.kick[10] = true;
    song.parts = [left, right];
    const rest = transitionCandidates(song, 0).find(({ id }) => id === 'rest')!.song.parts[0];
    expect(rest.lengths[5]).toBe(4);
    expect(rest.drums.kick[10]).toBe(false);
    expect(rest.melody[5]).toBe(67);
    expect(left.lengths[5]).toBe(5);
  });
});
