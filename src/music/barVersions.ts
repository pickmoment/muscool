import { copyMeasure } from './measure';
import { barGrid, type Meter } from './meter';
import { resizePart, type Part } from './song';
import { autoBassline } from './bassline';

export type BarVersion = {
  number: number;
  meter: Meter;
  measure: Part;
};

// A version owns only one bar. Its section settings provide context for
// automatic bass and compatible orchestra slots, never a replacement section.
function copyBar(source: Part, from: number, target: Part, to: number, meter: Meter) {
  const grid = barGrid(meter);
  if (!source.bassline && source.harmony.bass !== target.harmony.bass) {
    source = { ...source, bassline: autoBassline(source, grid) };
  }
  copyMeasure(source, from, target, to, grid);
  if (source.texture || target.texture) {
    target.texture ??= target.harmony.chords.map(() => null);
    target.texture[to] = structuredClone(source.texture?.[from] ?? null);
  }
  target.orchestra?.forEach((voice, i) => {
    const original = source.orchestra?.[i];
    if (original?.style === voice.style && original.instrument === voice.instrument) {
      voice.bars[to] = original.bars[from];
    }
  });
}

export function snapshotBar(part: Part, bar: number, meter: Meter) {
  const measure = resizePart(part, 1, meter.division);
  copyBar(part, bar, measure, 0, meter);
  return measure;
}

export function matchesMeter(version: BarVersion, meter: Meter) {
  return version.meter.signature === meter.signature && version.meter.division === meter.division;
}

export function restoreBar(part: Part, bar: number, version: BarVersion, meter: Meter) {
  if (!matchesMeter(version, meter)) throw Error('저장된 버전과 박자 또는 칸 나누기가 달라요.');
  copyBar(version.measure, 0, part, bar, meter);
}

// Compare just the editable bar data. A section-level fader or instrument
// change must not make a saved bar look like a new take.
export function barContent(measure: Part, meter: Meter) {
  const { melody, lengths, strengths, drums, harmony, texture, dynamics, orchestra } = measure;
  return JSON.stringify([
    melody,
    lengths,
    strengths,
    drums.kick,
    drums.snare,
    drums.hat,
    drums.hat.map((hit, i) => (hit ? (measure.hatRolls?.[i] ?? 1) : 0)),
    harmony.chords[0],
    harmony.secondChords?.[0],
    harmony.patterns?.[0],
    measure.bassline ?? autoBassline(measure, barGrid(meter)),
    texture?.[0],
    dynamics?.[0],
    orchestra?.map((v) => [v.style, v.instrument, v.bars[0], v.answers?.[0]]),
  ]);
}
