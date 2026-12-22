import { barGrid, defaultMeter, quartersPerStep, type Meter } from '../music/meter';

export type HummingFrame = { at: number; midi: number | null; level: number };
export type HummingSetup = { meter: Meter; bpm: number; bars: number };

function onsets(frames: readonly HummingFrame[]) {
  const notes: { at: number; accent: number }[] = [];
  let previous: number | null = null;
  let lastVoiced = -Infinity;
  for (let i = 0; i + 1 < frames.length; i++) {
    const frame = frames[i];
    const next = frames[i + 1];
    if (frame.midi === null || next.midi === null || Math.abs(frame.midi - next.midi) > 0.9)
      continue;
    const changed = previous === null || Math.abs(frame.midi - previous) >= 1.2;
    if (
      (changed || frame.at - lastVoiced >= 105) &&
      frame.at - (notes.at(-1)?.at ?? -Infinity) >= 125
    ) {
      const accent = Math.max(frame.level, next.level, frames[i + 2]?.level ?? 0);
      notes.push({ at: frame.at, accent });
      previous = frame.midi;
    }
    lastVoiced = frame.at;
  }
  return notes;
}

const signatures = ['2/4', '3/4', '4/4', '6/8'] as const;
const closeness = (value: number, limit: number) =>
  Math.max(0, 1 - Math.abs(value - Math.round(value)) / limit);
const firstBeatQuarters = (meter: Meter) => barGrid(meter).beats[0] * quartersPerStep(meter);

export function suggestHummingSetup(
  frames: readonly HummingFrame[],
  currentBpm: number,
  currentMeter = defaultMeter,
): { options: HummingSetup[]; clearPulse: boolean } | null {
  const notes = onsets(frames);
  const end = frames.filter((frame) => frame.midi !== null).at(-1)?.at;
  if (!notes.length || end === undefined) return null;
  const duration = Math.max(0, end - notes[0].at);
  const baseGrid = barGrid(currentMeter);
  const currentPulse = (60000 * firstBeatQuarters(currentMeter)) / currentBpm;
  const fallback = (): HummingSetup => ({
    meter: currentMeter,
    bpm: currentBpm,
    bars: Math.max(
      1,
      Math.ceil(duration / ((60000 / currentBpm) * baseGrid.steps * quartersPerStep(currentMeter))),
    ),
  });
  if (notes.length < 3) return { options: [fallback()], clearPulse: false };

  const gaps = notes.slice(1).map((note, index) => note.at - notes[index].at);
  const pulses = new Set([currentPulse]);
  for (const gap of gaps) {
    for (const ratio of [1 / 4, 1 / 3, 1 / 2, 1, 2, 3]) {
      const pulse = Math.round((gap * ratio) / 10) * 10;
      if (pulse >= 375 && pulse <= 1200) pulses.add(pulse);
    }
  }
  const meanAccent = notes.reduce((sum, note) => sum + note.accent, 0) / notes.length || 1;
  const meters = signatures.map((signature): Meter =>
    signature === currentMeter.signature
      ? currentMeter
      : { signature, division: signature === '6/8' ? 1 : 4 },
  );
  if (
    !meters.some(({ signature }) => signature === currentMeter.signature) &&
    new Set(baseGrid.beats).size === 1
  ) {
    meters.push(currentMeter);
  }
  const ranked = meters
    .flatMap((meter) => {
      const grid = barGrid(meter);
      const groupCount = grid.beats.length;
      const compound = meter.signature === '6/8';
      return [...pulses].flatMap((pulse) => {
        const bpm = Math.round((60000 * firstBeatQuarters(meter)) / pulse);
        if (bpm < 50 || bpm > 160) return [];
        const actualPulse = (60000 * firstBeatQuarters(meter)) / bpm;
        const units = notes.map((note) => (note.at - notes[0].at) / actualPulse);
        const fit =
          units.reduce((sum, unit) => {
            const whole = closeness(unit, 0.22);
            const division = compound ? 3 : 2;
            return sum + Math.max(whole, closeness(unit * division, 0.24) * 0.72);
          }, 0) / notes.length;
        const beats = units.flatMap((unit, index) =>
          closeness(unit, 0.2) > 0.3 ? [{ index, beat: Math.round(unit) }] : [],
        );
        const down = beats.filter(({ beat }) => beat % groupCount === 0);
        const off = beats.filter(({ beat }) => beat % groupCount !== 0);
        const mean = (positions: typeof beats) =>
          positions.reduce((sum, { index }) => sum + notes[index].accent / meanAccent, 0) /
          positions.length;
        const accents =
          down.length >= 2 && off.length ? Math.min(0.35, (mean(down) - mean(off)) * 0.25) : 0;
        const triple =
          units.filter((unit) => closeness(unit, 0.22) === 0 && closeness(unit * 3, 0.24) > 0.5)
            .length / units.length;
        const barLength = (60000 / bpm) * grid.steps * quartersPerStep(meter);
        const bars = Math.max(1, Math.ceil((duration - actualPulse * 0.1) / barLength));
        const phraseFit = Math.max(0, 1 - Math.abs(duration / barLength - bars));
        const preference = meter.signature === currentMeter.signature ? 0.045 : 0;
        const score =
          fit +
          accents +
          phraseFit * 0.16 +
          preference -
          Math.abs(Math.log2(pulse / currentPulse)) * 0.13;
        const compoundScore = compound ? (triple >= 0.25 ? 0.12 : -0.17) : 0;
        return [{ meter, bpm, bars, fit, score: score + compoundScore }];
      });
    })
    .sort((a, b) => b.score - a.score);

  if (!ranked.length || ranked[0].fit < 0.55) return { options: [fallback()], clearPulse: false };
  const unique = ranked.filter(
    (option, i) =>
      ranked.findIndex(({ meter }) => meter.signature === option.meter.signature) === i,
  );
  return {
    options: unique.slice(0, 2).map(({ meter, bpm, bars }) => ({ meter, bpm, bars })),
    clearPulse: true,
  };
}
