import { describe, expect, it } from 'vitest';
import { sounds } from '../audio/score';
import { hasAudibleMaterial } from './arrangement';
import { backingStyles, type BackingStyleId } from './backing';
import { applyGenre } from './genre';
import { copyMeasure } from './measure';
import { barGrid } from './meter';
import { arrange, changeMeter, newSong, parseSong, resizePart } from './song';

describe('장르 반주', () => {
  it('각 반주의 재생이 서로 다르고 원래 멜로디와 다른 마디를 보존한다', () => {
    const source = newSong(-1, 2);
    source.parts[0].melody[0] = 64;
    source.parts[0].lengths[0] = 8;
    source.parts[0].strengths[0] = 97;
    source.parts[0].harmony.chords[1] = 'F';
    source.parts[0].harmony.bass = true;
    source.parts[0].drums.hat[16] = true;
    const grid = barGrid(source.meter);
    const variants = Object.keys(backingStyles) as BackingStyleId[];
    const arrangements = variants.map((style) => {
      const song = structuredClone(source);
      const part = song.parts[0];
      applyGenre(part, 0, grid, style, 'all');
      expect(part.melody).toEqual(source.parts[0].melody);
      expect(part.lengths).toEqual(source.parts[0].lengths);
      expect(part.strengths).toEqual(source.parts[0].strengths);
      expect(sounds(song, 16)).toEqual(sounds(source, 16));
      return Array.from({ length: grid.steps }, (_, step) => sounds(song, step));
    });
    expect(new Set(arrangements.map((frames) => JSON.stringify(frames))).size).toBe(
      variants.length,
    );
  });

  it('현재 킥에 힙합 베이스를 맞추고 길게 부른 음과 어울리는 화음을 고른다', () => {
    const song = newSong(-1, 1);
    const part = song.parts[0];
    part.melody[0] = 62;
    part.lengths[0] = 12;
    part.drums.kick[0] = part.drums.kick[9] = true;
    const original = structuredClone(part);
    applyGenre(part, 0, barGrid(), 'hiphop-pocket', 'harmony');

    expect(part.drums).toEqual(original.drums);
    expect(part.harmony.chords).toEqual(['G']);
    expect(part.harmony.patterns?.[0]?.bass).toEqual([0, 9]);
    expect(sounds(song, 9)).toContainEqual(expect.objectContaining({ channel: 2, midi: 43 }));
    expect(sounds(song, 8).some((event) => event.channel === 2)).toBe(false);
    const harmony = structuredClone(part.harmony);
    applyGenre(part, 0, barGrid(), 'rock-backbeat', 'rhythm');
    expect(part.harmony).toEqual(harmony);
    expect(part.drums.snare[4]).toBe(true);
  });

  it('7/8에서 반주를 격자에 맞추고 복사, 마디 추가, 박자 변경과 저장에 반영한다', () => {
    const song = changeMeter(newSong(-1, 2), { signature: '7/8 (2+2+3)', division: 1 })!;
    const grid = barGrid(song.meter);
    const part = song.parts[0];
    applyGenre(part, 0, grid, 'pop-lively', 'all');
    expect(part.harmony.patterns?.[0]?.chords).toEqual([0, 3, 6]);
    copyMeasure(part, 0, part, 1);
    expect(part.harmony.patterns?.[1]).toEqual(part.harmony.patterns?.[0]);
    expect(part.harmony.patterns?.[1]).not.toBe(part.harmony.patterns?.[0]);
    song.parts[0] = resizePart(part, 3, 1);
    expect(song.parts[0].harmony.patterns?.[2]).toBeNull();
    const next = changeMeter(song, { signature: '4/4', division: 4 })!;
    expect(next.parts[0].harmony.patterns?.[1]?.chords).toEqual([0, 7, 14]);
    expect(parseSong(JSON.parse(JSON.stringify(next)))).toEqual(next);
  });

  it('편집한 쉼과 펼친 화음을 재생하고 도입에서는 베이스를 뺀다', () => {
    const song = newSong(-1, 1);
    const part = song.parts[0];
    part.harmony.bass = true;
    applyGenre(part, 0, barGrid(), 'ballad-open', 'harmony');
    const pattern = part.harmony.patterns?.[0];
    expect(pattern).toBeTruthy();
    expect(sounds(song, 0).filter(({ channel }) => channel === 1)).toHaveLength(1);
    expect(sounds(song, 5).filter(({ channel }) => channel === 1)).toHaveLength(1);
    expect(arrange(part, '도입').harmony.patterns?.[0]?.bass).toEqual([]);
    pattern!.chords = [];
    pattern!.bass = [];
    expect(sounds(song, 0)).toEqual([]);
    expect(hasAudibleMaterial(part)).toBe(false);
  });
});
