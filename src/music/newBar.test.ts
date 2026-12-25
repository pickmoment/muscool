import { describe, expect, it } from 'vitest';
import { barContent, restoreBar, snapshotBar } from './barVersions';
import { autoBassline } from './bassline';
import { chordAt } from './chords';
import { barGrid, defaultMeter, type Meter } from './meter';
import { newBarCandidates, type BarLayer, type NewBarMethod } from './newBar';
import { inMajor, relativeMajor } from './pitches';
import { barNotes, changeMeter, newSong, parseSong, withThemeLibrary, type Song } from './song';
import { triads } from './tonality';

const methods = ['variation', 'continue', 'answer', 'ending', 'random'] as const;
const layers: BarLayer[] = ['melody', 'drums', 'chords', 'bass'];
function generate(song: Song, method: NewBarMethod, keep: BarLayer[] = [], amount = 40, seed = 0) {
  return newBarCandidates(song, 0, 1, { method, keep, amount, seed }).map((c) => c.measure);
}

describe('새 마디', () => {
  it('보관함과 별개로 선택한 마디의 모든 내용을 복사하고 빈 마디에서 숨은 소리를 지운다', () => {
    const song = withThemeLibrary(newSong(0));
    const part = song.parts[0];
    part.melody[16] = 71;
    part.texture = [null, { layers: { melody: false } }, null, null];
    part.dynamics = [null, 0, null, null];
    part.orchestra = [
      {
        style: 'answer',
        instrument: 'flute',
        volume: 80,
        threshold: 0,
        muted: false,
        bars: [null, true, null, null],
        answers: [null, [{ midi: 60, at: 1, length: 1, strength: 80 }], null, null],
      },
    ];
    const [copy] = generate(song, 'copy');
    expect(copy).toEqual(snapshotBar(part, 1, defaultMeter));
    copy.melody[0] = 72;
    expect(part.melody[16]).toBe(71);
    const [blank] = generate(song, 'blank', layers);
    expect(blank.melody.some(Boolean)).toBe(false);
    expect(Object.values(blank.drums).flat().some(Boolean)).toBe(false);
    expect(blank.harmony.chords).toEqual([null]);
    expect(autoBassline(blank).some(Boolean)).toBe(false);
    for (const measure of [blank, ...generate(song, 'random')]) {
      expect(measure.texture).toBeUndefined();
      expect(measure.dynamics).toBeUndefined();
      expect(measure.orchestra?.[0].bars).toEqual([false]);
      expect(measure.orchestra?.[0].answers).toBeUndefined();
    }
  });

  it('앞뒤 화음과 자동 베이스를 따로 보관하고 복원한다', () => {
    const song = changeMeter(newSong(-1, 2), { signature: '7/8 (2+2+3)', division: 1 })!;
    const part = song.parts[0];
    part.harmony = {
      chords: ['C', 'F'],
      secondChords: [null, 'G'],
      bass: true,
      patterns: [null, { style: 'pop-steady', chords: [0, 4], bass: [1, 4, 6] }],
    };
    const original = snapshotBar(part, 1, song.meter!);
    const wanted = [null, 41, null, null, 43, null, 43];
    const [chords] = generate(song, 'parts', ['chords']);
    expect(chords.harmony).toEqual(original.harmony);
    expect(chords.bassline).toEqual(Array(7).fill(null));
    const [bass] = generate(song, 'parts', ['bass']);
    expect(bass.harmony.chords).toEqual([null]);
    expect(bass.bassline).toEqual(wanted);
    const [both] = generate(song, 'parts', ['bass', 'chords']);
    expect(both.bassline).toBeUndefined();
    for (const measure of generate(song, 'continue', ['bass'])) {
      expect(measure.bassline).toEqual(wanted);
      const target = structuredClone(part);
      restoreBar(target, 0, { measure, meter: song.meter!, number: 1 }, song.meter!);
      expect(target.bassline?.slice(0, 7)).toEqual(wanted);
      expect(target.bassline?.slice(7)).toEqual(wanted);
    }
  });

  it.each(methods)('%s 후보는 고정한 파트를 지키고 원본과 서로 독립적이다', (method) => {
    const song = newSong(0);
    const part = song.parts[0];
    part.bassline = Array(64).fill(null);
    part.bassline[18] = 32;
    part.strengths[16] = 120;
    part.lengths[16] = 2;
    const before = structuredClone(song);
    const source = snapshotBar(part, 1, defaultMeter);
    for (const change of layers) {
      const keep = layers.filter((layer) => layer !== change);
      const choices = generate(song, method, keep);
      expect(choices.length).toBeGreaterThan(0);
      for (const p of choices) {
        if (change !== 'melody') {
          expect(p.melody).toEqual(source.melody);
          expect(p.strengths).toEqual(source.strengths);
          expect(p.lengths).toEqual(source.lengths);
        }
        if (change !== 'drums') expect(p.drums).toEqual(source.drums);
        if (change !== 'chords') expect(p.harmony).toEqual(source.harmony);
        if (change !== 'bass') expect(p.bassline).toEqual(source.bassline);
        p.melody[0] = 36;
      }
    }
    expect(generate(song, method, layers)).toHaveLength(1);
    expect(song).toEqual(before);
  });

  const meters: Meter[] = [
    { signature: '2/4', division: 1 },
    { signature: '3/8', division: 3 },
    { signature: '6/8', division: 2 },
    { signature: '7/8 (3+2+2)', division: 1 },
    { signature: '12/8', division: 8 },
  ];
  it.each(meters)('$signature 빈 마디에서도 박자와 단조에 맞는 세 후보를 만든다', (meter) => {
    const song = changeMeter(newSong(-1, 2), meter)!;
    song.tonic = 6;
    song.minor = true;
    for (const method of methods) {
      const choices = generate(song, method);
      expect(new Set(choices.map((m) => barContent(m, meter))).size).toBe(3);
      for (const p of choices) {
        expect(p.melody).toHaveLength(barGrid(meter).steps);
        expect(barNotes(p, 0).length).toBeGreaterThan(0);
        for (const n of barNotes(p, 0)) expect(inMajor(n.midi, relativeMajor(song))).toBe(true);
        expect(parseSong({ ...song, parts: [p] }).parts).toEqual([p]);
        if (method === 'ending') {
          expect(chordAt(p.harmony, 0, true)).toBe(triads(song)[0]);
          expect(barNotes(p, 0).at(-1)!.midi % 12).toBe(song.tonic);
        }
      }
    }
  });

  it.each(methods)('%s 후보는 같은 시드로 재현되고 다시 만들면 달라진다', (method) => {
    const song = newSong(2);
    const first = generate(song, method);
    expect(generate(song, method)).toEqual(first);
    expect(generate(song, method, [], 40, 1)).not.toEqual(first);
  });

  it('이어가기는 끝음에 가깝게 시작하고 응답은 원래 가락의 엇박을 살린다', () => {
    const song = newSong(-1, 2);
    const part = song.parts[0];
    part.melody[17] = 60;
    part.melody[23] = 67;
    part.melody[27] = 72;
    for (const p of generate(song, 'continue')) {
      expect(Math.abs(p.melody[0]! - 72)).toBeLessThanOrEqual(3);
    }
    for (const p of generate(song, 'answer')) {
      expect(barNotes(p, 0).map((n) => n.from)).toEqual([1, 7, 11]);
    }
  });

  it('한 음만 있는 마디도 리듬을 지키면서 서로 다른 세 변형을 만든다', () => {
    const song = newSong(-1, 2);
    song.parts[0].melody[17] = 60;
    const choices = generate(song, 'variation', [], 0);
    expect(new Set(choices.map((p) => p.melody[1])).size).toBe(3);
    for (const p of choices) {
      expect(p.melody[1]).not.toBe(60);
      expect(p.harmony.chords).toEqual([null]);
    }
  });

  it('작게 변형하면 한 음만 바꾸고 크게 변형하면 더 많은 음을 바꾼다', () => {
    const song = newSong(1);
    const original = snapshotBar(song.parts[0], 1, defaultMeter);
    const count = (amount: number) =>
      generate(song, 'variation', ['drums', 'chords', 'bass'], amount)[0].melody.filter(
        (n, i) => n !== original.melody[i],
      ).length;
    expect(count(0)).toBe(1);
    expect(count(100)).toBe(barNotes(original, 0).length);
  });
});
