import { describe, expect, it } from 'vitest';
import { CHORDS } from '../chords';
import { barGrid, divisions, signatures, type Signature } from '../meter';
import { inMajor } from '../pitches';
import { changeMeter, newSong } from '../song';
import { relativeMajor } from '../tonality';
import { shape } from './pitch';
import { contours, type Settings, type Bar } from './types';

const defaults: Settings = {
  source: '내 마디',
  start: 0,
  span: 2,
  motif: [60, 62, 64, 67],
  contour: '원형',
  technique: '자동',
  form: '반복과 변형',
  interval: '혼합형',
  rhythm: '소재 리듬',
  followChords: false,
  low: 52,
  center: 64,
  high: 76,
  peak: null,
  locked: [],
};
const phrase = (pitches: number[], bars = 4): Bar[] =>
  Array.from({ length: bars }, () => ({
    label: 'A',
    technique: '반복',
    notes: pitches.map((midi, i) => ({
      midi,
      step: i * 2,
      length: 2,
      strength: i === 0 ? 90 : 70,
    })),
  }));
const line = (bars: Bar[]) => bars.flatMap((b) => b.notes.map((n) => n.midi));
const sizes = (bars: Bar[]) => {
  const pitches = line(bars);
  return pitches.slice(1).map((n, i) => Math.abs(n - pitches[i]));
};

describe('구간 멜로디의 음높이와 강세', () => {
  it('원형 반복은 반음계의 음과 길이, 강세까지 유지하며 원본과 별개로 편집할 수 있다', () => {
    const song = newSong(-1);
    const bars = phrase([61, 65, 72, 60, 62, 68, 59, 70]);
    const before = structuredClone(bars);
    const output = shape(song, 0, { ...defaults, technique: '반복' }, bars, 2);
    expect(output).toEqual(bars);
    output[0].notes[0].midi = 39;
    expect(bars).toEqual(before);
  });
  it('기존 리듬과 음 순서를 유지하면서 조성 밖 화음도 강박에 반영한다', () => {
    const song = newSong(-1);
    song.tonic = 9;
    song.minor = true;
    const chords = ['Am', 'D7', 'Gm7', 'E7'] as const;
    song.parts[0].harmony.chords = [...chords];
    const bars = phrase([61, 63, 66, 68, 70, 71, 72, 67]);
    const output = shape(
      song,
      0,
      { ...defaults, rhythm: '기존 리듬', followChords: true },
      bars,
      0,
    );
    for (const [i, bar] of output.entries()) {
      for (const [j, n] of bar.notes.entries()) {
        if (n.step % 4 === 0)
          expect(CHORDS[chords[i]].notes.some((m) => m % 12 === n.midi % 12)).toBe(true);
        else expect(inMajor(n.midi, relativeMajor(song))).toBe(true);
        expect({ ...n, midi: 0 }).toEqual({ ...bars[i].notes[j], midi: 0 });
      }
    }
    expect(Math.max(...sizes(output))).toBeLessThanOrEqual(8);
  });
  it('같은 소재에서도 상행·하행·아치·파동의 윤곽이 구분된다', () => {
    const song = newSong(-1, 8);
    const bars = phrase([60, 62, 64, 62], 8);
    const heights = (contour: Settings['contour']) =>
      shape(song, 0, { ...defaults, contour }, bars, 0).map(
        (b) => b.notes.reduce((sum, n) => sum + n.midi, 0) / b.notes.length,
      );
    const up = heights('상승형'),
      down = heights('하강형'),
      arch = heights('아치형'),
      wave = heights('파동형');
    expect(up[7] - up[0]).toBeGreaterThan(8);
    expect(down[0] - down[7]).toBeGreaterThan(8);
    expect(arch[3]).toBeGreaterThan(Math.max(arch[0], arch[7]) + 6);
    expect(Math.min(wave[2], wave[5])).toBeGreaterThan(Math.max(wave[0], wave[3], wave[7]) + 4);
    expect(heights('정점형')[5]).toBeGreaterThan(heights('정점형')[0]);
    expect(heights('원형')).toEqual(Array(8).fill(62));
  });
  it('순차진행과 도약진행을 구별하고 중심 음역을 옮긴다', () => {
    const song = newSong(-1);
    const bars = phrase([60, 62, 67, 64, 65, 64, 62, 60]);
    const steps = shape(song, 0, { ...defaults, interval: '순차진행' }, bars, 0);
    const leaps = shape(song, 0, { ...defaults, interval: '도약진행' }, bars, 0);
    expect(sizes(steps).filter((x) => x <= 2).length).toBeGreaterThan(24);
    expect(sizes(leaps).filter((x) => x >= 3).length).toBeGreaterThan(22);
    const high = shape(song, 0, { ...defaults, center: 74 }, bars, 0);
    expect(Math.min(...line(high))).toBeGreaterThan(65);
  });
  it('한 박 한 음인 선율도 순차진행에서는 화음 사이 경과음을 살린다', () => {
    const song = newSong(-1, 1);
    song.parts[0].harmony.chords[0] = 'C';
    const bars = phrase([60, 62, 64, 62], 1);
    for (const note of bars[0].notes) note.step *= 2;
    const out = shape(song, 0, { ...defaults, followChords: true, interval: '순차진행' }, bars, 0);
    expect(line(out)).toEqual([60, 62, 64, 62]);
  });
  it('정점은 잠그지 않은 마디에서 가장 높고 강한 음이다', () => {
    const song = newSong(-1);
    song.parts[0].harmony.chords[1] = 'F';
    const bars = phrase([60, 62, 67, 64, 65, 64, 62, 60]);
    bars[0].notes[0].midi = 94;
    const before = structuredClone(bars);
    const settings = { ...defaults, followChords: true, peak: 1, locked: [0] };
    const output = shape(song, 0, settings, bars, 1);
    expect(output[0]).toEqual(before[0]);
    const peaked = output[1].notes[0];
    expect(peaked.midi).toBeGreaterThan(Math.max(...line(output.slice(2))));
    expect(peaked.strength).toBeGreaterThan(90);
    expect(CHORDS.F.notes.some((m) => m % 12 === peaked.midi % 12)).toBe(true);
    expect(bars).toEqual(before);
    expect(shape(song, 0, { ...settings, locked: [0, 1, 2, 3] }, bars, 0)).toEqual(bars);
    expect(shape(song, 0, settings, phrase([]), 1)).toEqual(phrase([]));
  });
  it('모든 박자에서 음역이 한 음뿐이거나 좁아도 유효한 음만 선택한다', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      for (const division of divisions) {
        const song = changeMeter(newSong(-1), { signature, division })!;
        song.parts[0].harmony.chords.fill('F#');
        const bars = phrase([92]);
        bars[0].notes[0].length = barGrid(song.meter).steps;
        for (const contour of contours) {
          const settings = {
            ...defaults,
            contour,
            followChords: true,
            low: 61,
            center: 61,
            high: 61,
            peak: 0,
          };
          expect(line(shape(song, 0, settings, bars, 0))).toEqual([61, 61, 61, 61]);
        }
      }
    }
  });
  it('128마디 12/8의 촘촘한 분할도 음을 잃지 않는다', () => {
    const song = changeMeter(newSong(-1, 128), { signature: '12/8', division: 8 })!;
    const bars = phrase([], 128);
    for (const bar of bars)
      bar.notes = Array.from({ length: 96 }, (_, step) => ({
        step,
        midi: 60 + (step % 7),
        strength: 80,
        length: 1,
      }));
    const output = shape(song, 0, { ...defaults, low: 36, high: 96, contour: '파동형' }, bars, 0);
    expect(line(output).length).toBe(128 * 96);
    expect(line(output).every((n) => n >= 36 && n <= 96 && inMajor(n, 0))).toBe(true);
  });
});
