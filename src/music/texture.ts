import type { Part } from './song';
import type { barGrid } from './meter';
import type { DrumId } from './model';

export const layers = ['melody', 'chords', 'bass', 'kick', 'snare', 'hat'] as const;
export type Layer = (typeof layers)[number];
export type BarTexture = { energy?: number; layers?: Partial<Record<Layer, boolean>> };

export function parseTexture(value: unknown, bars: number): (BarTexture | null)[] {
  function record(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype;
  }
  const error = '마디별 에너지와 악기 설정을 확인해 주세요.';
  if (!Array.isArray(value) || value.length !== bars) throw Error(error);
  return Array.from(value, (item: unknown) => {
    if (item === null) return null;
    if (!record(item) || Object.keys(item).some((k) => k !== 'energy' && k !== 'layers'))
      throw Error(error);
    const entry: BarTexture = {};
    if (Object.hasOwn(item, 'energy')) {
      const level = item.energy;
      if (typeof level !== 'number' || !Number.isInteger(level) || level < 0 || level > 100)
        throw Error(error);
      entry.energy = level;
    }
    if (Object.hasOwn(item, 'layers')) {
      if (!record(item.layers)) throw Error(error);
      entry.layers = {};
      for (const [key, enabled] of Object.entries(item.layers)) {
        if (!layers.includes(key as Layer) || typeof enabled !== 'boolean') throw Error(error);
        entry.layers[key as Layer] = enabled;
      }
    }
    return entry;
  });
}

export function energyAt(part: Part, bar: number): number {
  return part.texture?.[bar]?.energy ?? part.energy ?? 100;
}

export function layerMode(part: Part, bar: number, layer: Layer): 'full' | 'beat' | 'off' {
  const override = part.texture?.[bar]?.layers?.[layer];
  if (override !== undefined) return override ? 'full' : 'off';
  const level = energyAt(part, bar);
  if (layer === 'melody') return 'full';
  if (layer === 'chords') return level >= 25 ? 'full' : 'off';
  if (layer === 'bass') return level >= 45 ? 'full' : 'off';
  if (level >= 80) return 'full';
  return level >= 60 && layer !== 'hat' ? 'beat' : 'off';
}

export function textureLabel(level: number) {
  if (level < 25) return '멜로디';
  if (level < 45) return '멜로디 · 화음';
  if (level < 60) return '화음 · 베이스';
  if (level < 80) return '기본 비트';
  return '전체 반주';
}

// Energy gates existing layers at playback time. Lowering a point never deletes notes.
export function texture<
  T extends { channel: number; drum?: DrumId; duration: number; volume: number },
>(events: T[], part: Part, step: number, grid: ReturnType<typeof barGrid>, melodyAttack = step) {
  const end = part.melody.length - (part.dropout ? grid.beats.at(-1)! : 0);
  if (step >= end) return [];
  const bar = Math.floor(step / grid.steps);
  const attackBar = Math.floor(melodyAttack / grid.steps);
  const boundary = (bar + 1) * grid.steps;
  return events
    .filter((event) => {
      const layer = event.drum ?? layers[event.channel];
      // Auditioning a held note cannot resurrect an attack that was muted.
      if (layer === 'melody' && attackBar !== bar && layerMode(part, attackBar, layer) === 'off')
        return false;
      const mode = layerMode(part, bar, layer);
      return mode === 'full' || (mode === 'beat' && grid.starts.includes(step % grid.steps));
    })
    .map((event) => {
      // Only a melody can cross a bar line, and its span is at most one bar.
      const melody = event.channel === 0;
      const cut =
        melody && step + event.duration > boundary && layerMode(part, bar + 1, 'melody') === 'off';
      const level = energyAt(part, melody ? attackBar : bar);
      return {
        ...event,
        duration: Math.min(end - step, event.duration, cut ? boundary - step : Infinity),
        volume: event.volume * (0.76 + 0.0024 * level),
      };
    });
}
