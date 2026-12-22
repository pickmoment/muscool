import { describe, it, expect } from 'vitest';
import { sounds } from '../audio/score';
import { renderMidi } from '../audio/midi';
import { autoBassline } from './bassline';
import { hasAudibleMaterial } from './arrangement';
import { barGrid } from './meter';
import { applyGenre } from './genre';
import { develop, rekey } from './development';
import { applyMeasureCandidate, copyMeasure, measureContents } from './measure';
import { appendTheme, changeMeter, newSong, parseSong, resizePart, withThemeLibrary } from './song';

describe('독립 베이스라인', () => {
  it('코드 없이도 베이스 한 파트를 연주하고 MIDI 3번 채널로 내보낸다', async () => {
    const s = newSong(-1, 1),
      p = s.parts[0];
    p.bassline = Array(16).fill(null);
    p.bassline![0] = 24;
    p.bassline![2] = 60;
    p.bassline![15] = 36;
    expect(hasAudibleMaterial(p)).toBe(true);
    expect(sounds(s, 0)).toMatchObject([{ channel: 2, midi: 24, duration: 2 }]);
    expect(sounds(s, 2)).toMatchObject([{ channel: 2, midi: 60, duration: 4 }]);
    expect(sounds(s, 15)).toMatchObject([{ channel: 2, midi: 36, duration: 1 }]);
    const bytes = new Uint8Array(await renderMidi(s).arrayBuffer());
    expect(bytes.some((n, i) => n === 146 && bytes[i + 1] === 24)).toBe(true);
    expect(parseSong(JSON.parse(JSON.stringify(s)))).toEqual(s);
    p.volumes.bass = 0;
    expect(hasAudibleMaterial(p)).toBe(false);
  });
  it('직접 입력은 자동 베이스를 대체하며 무음 입력도 유지한다', () => {
    const s = newSong(-1, 2),
      p = s.parts[0];
    p.harmony = { chords: ['F', 'Am'], bass: true };
    applyGenre(p, 1, barGrid(), 'pop-steady', 'harmony');
    const automatic = autoBassline(p, barGrid());
    for (const [i, n] of automatic.entries())
      expect(sounds(s, i).find((e) => e.channel === 2)?.midi ?? null).toBe(n);
    p.bassline = automatic;
    p.bassline.fill(null);
    p.volumes.chords = 0;
    expect(hasAudibleMaterial(p)).toBe(false);
    for (let step = 0; step < 32; step++) expect(sounds(s, step)).toEqual([]);
    delete p.bassline;
    expect(sounds(s, 0)[0].midi).toBe(41);
  });
  it('한 마디의 베이스 후보를 적용해도 앞뒤 마디의 기본 반주와 장르별 음 길이는 그대로다', () => {
    const song = newSong(-1, 3);
    const part = song.parts[0];
    const grid = barGrid();
    part.harmony = { chords: ['C', 'Am', 'F'], bass: true };
    applyGenre(part, 2, grid, 'ballad-open', 'harmony');
    const barSounds = (bar: number) =>
      Array.from({ length: grid.steps }, (_, i) => sounds(song, bar * grid.steps + i));
    const first = barSounds(0);
    const last = barSounds(2);
    expect(first[0].find((e) => e.channel === 2)?.duration).toBe(5);
    expect(last[0].find((e) => e.channel === 2)?.duration).toBe(13);
    const bassline = Array<number | null>(grid.steps).fill(null);
    bassline[0] = 33;
    bassline[8] = 40;
    applyMeasureCandidate(
      part,
      1,
      { element: '베이스', title: '도약', reason: '', bassline },
      grid,
    );
    expect(barSounds(0)).toEqual(first);
    expect(barSounds(2)).toEqual(last);
    // The first onset still matches the automatic line, but the second differs.
    expect(sounds(song, 16).filter((e) => e.channel === 2)).toMatchObject([
      { midi: 33, duration: 4 },
    ]);
    expect(sounds(song, 24).filter((e) => e.channel === 2)).toMatchObject([
      { midi: 40, duration: 4 },
    ]);
    part.harmony.chords[2] = 'G';
    expect(sounds(song, 32).filter((e) => e.channel === 2)).toMatchObject([
      { midi: 41, duration: 4 },
    ]);
  });
  it('반주 패턴에서 한 음만 옮기거나 지워도 그 마디 전체에 수동 음 길이를 사용한다', () => {
    const song = newSong(-1, 1);
    const part = song.parts[0];
    applyGenre(part, 0, barGrid(), 'pop-steady', 'harmony');
    part.bassline = autoBassline(part, barGrid());
    const bass = (step: number) => sounds(song, step).filter((e) => e.channel === 2);
    expect(bass(0)).toMatchObject([{ midi: 36, duration: 5 }]);
    expect(bass(8)).toMatchObject([{ midi: 36, duration: 1 }]);
    part.bassline[10] = null;
    expect(bass(0)).toMatchObject([{ midi: 36, duration: 4 }]);
    expect(bass(10)).toEqual([]);
    part.bassline[11] = 36;
    expect(bass(8)).toMatchObject([{ midi: 36, duration: 3 }]);
    expect(bass(11)).toMatchObject([{ midi: 36, duration: 4 }]);
    part.bassline[10] = 36;
    expect(bass(8)).toMatchObject([{ midi: 36, duration: 2 }]);
  });
  it.each(['7/8 (2+3+2)', '3/8', '5/4'] as const)(
    '%s에서 박 묶음에 맞춘 길이를 유지한다',
    (signature) => {
      const song = changeMeter(newSong(-1, 2), { signature, division: 4 })!;
      const grid = barGrid(song.meter);
      const part = song.parts[0];
      part.harmony = { chords: ['F', 'Am'], bass: true };
      applyGenre(part, 1, grid, 'pop-lively', 'harmony');
      const render = () => part.melody.map((_, i) => sounds(song, i));
      const before = render();
      part.bassline = autoBassline(part, grid);
      expect(render()).toEqual(before);
      part.harmony.chords[0] = 'C';
      expect(sounds(song, 0).filter((e) => e.channel === 2)).toMatchObject([
        { midi: 41, duration: 4 },
      ]);
      expect(render().slice(grid.steps)).toEqual(before.slice(grid.steps));
    },
  );
  it('박자, 복사, 길이 및 주제 변경에도 격자를 지킨다', () => {
    const s = newSong(-1, 2),
      p = s.parts[0];
    p.bassline = Array(32).fill(null);
    p.bassline![8] = 40;
    expect(measureContents(p, 0).bass).toBe(true);
    copyMeasure(p, 0, p, 1);
    expect(p.bassline![24]).toBe(40);
    expect(resizePart(p, 3, 4).bassline).toHaveLength(48);
    expect(appendTheme(s, 0, { bars: 3, keepBacking: true })!.parts[1].bassline?.[40]).toBe(40);
    expect(appendTheme(s, 0)!.parts[1].bassline).toBeUndefined();
    const triplet = changeMeter(withThemeLibrary(s), { signature: '6/8', division: 1 })!;
    expect(triplet.parts[0].bassline).toHaveLength(12);
    expect(triplet.themes![0].bassline?.[9]).toBe(40);
    expect(parseSong(triplet)).toEqual(triplet);
    p.bassline!.fill(36);
    expect(changeMeter(s, { signature: '6/8', division: 1 })).toBeNull();
  });
  it('변주와 이조가 베이스의 길이와 음역을 지킨다', () => {
    const s = newSong(-1, 1),
      p = s.parts[0];
    p.bassline = Array(16).fill(null);
    p.bassline![0] = 24;
    p.bassline![4] = 40;
    p.bassline![8] = 60;
    const doubled = develop(p, 'expand');
    expect(doubled.bassline).toHaveLength(32);
    expect(doubled.bassline?.[8]).toBe(40);
    expect(rekey(s, 11, false).parts[0].bassline?.[0]).toBe(35);
    expect(rekey(s, 0, true).parts[0].bassline?.[4]).toBe(39);
    expect(rekey(s, 2, false).parts[0].bassline?.[8]).toBe(50);
    expect(p.bassline![4]).toBe(40);
  });
  it('멜로디 없이 첫 베이스 동기를 6/8의 같은 칸에 반복하며 올린다', () => {
    const s = changeMeter(newSong(-1, 3), { signature: '6/8', division: 1 })!;
    const p = s.parts[0];
    p.bassline = Array<number | null>(18).fill(null);
    p.bassline[7] = 36;
    p.bassline[10] = 43;
    const original = structuredClone(p);
    const v = develop(p, 'rise');
    expect(v.bassline).toEqual([38, 40, 42].flatMap((n) => [null, n, null, null, n + 7, null]));
    expect(v.melody.every((n) => n === null)).toBe(true);
    expect(v.harmony.chords).toEqual([null, null, null]);
    expect(sounds({ ...s, parts: [v] }, 7)).toMatchObject([{ channel: 2, midi: 40 }]);
    expect(p).toEqual(original);
  });
  it('코드만 있어도 첫 화음을 기준으로 올리고, 다른 마디에서 시작하는 베이스를 함께 살린다', () => {
    const p = newSong(-1, 3).parts[0];
    p.harmony.chords[1] = 'Cm7';
    expect(develop(p, 'rise').harmony.chords).toEqual(['Dm7', 'Em7', 'F#m7']);
    p.bassline = Array<number | null>(48).fill(null);
    p.bassline[0] = 36;
    const sequence = develop(p, 'rise');
    expect(sequence.bassline?.filter(Boolean)).toEqual([38, 40, 42]);
    expect(sequence.harmony.chords).toEqual(['Dm7', 'Em7', 'F#m7']);
  });
  it.each([23, 61, 36.5, '36', false, {}, undefined])('잘못된 음표 %j을 거부한다', (value) => {
    const s = newSong(-1, 1);
    s.parts[0].bassline = Array(16).fill(value);
    expect(() => parseSong(s)).toThrow();
  });
  it('길이가 맞지 않는 베이스라인을 거부한다', () => {
    const s = newSong(-1, 1);
    s.parts[0].bassline = [36];
    expect(() => parseSong(s)).toThrow();
  });
});
