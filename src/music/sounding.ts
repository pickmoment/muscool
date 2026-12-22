import { sounds } from '../audio/score';
import { partBarSteps, type Song } from './song';
import { layers, type Layer } from './texture';

export function audibleRange(song: Song, start: number, end: number) {
  for (let i = start; i < end; i++)
    if (sounds(song, i, false, undefined, i === start).length) return true;
  return false;
}

// Numeric keys are the zero-based extra voice slots, separate from drums and
// the three main instruments. Include notes that ring into the next bar.
export function audibleLayers(song: Song, idx: number) {
  const part = song.parts[idx];
  const steps = partBarSteps(part);
  const score = { ...song, parts: [part] };
  const result = part.harmony.chords.map(() => new Set<Layer | number>());
  for (let i = 0; i < part.melody.length; i++) {
    const bar = Math.floor(i / steps);
    for (const event of sounds(score, i)) {
      const layer = event.drum ?? (event.channel >= 3 ? event.channel - 3 : layers[event.channel]);
      result[bar].add(layer);
      if (i + event.duration > (bar + 1) * steps) result[bar + 1]?.add(layer);
    }
  }
  return result;
}
