import type { PlaybackLevels, PlaybackPart } from '../../audio/playbackLevels';
import { sounds, type Sound } from '../../audio/score';
import { barGrid } from '../meter';
import type { Song } from '../song';
import { energyAt, layers } from '../texture';

export type Finding = {
  category: '구조' | '멜로디' | '화성' | '리듬' | '편성' | '연결';
  severity: '확인' | '제안';
  start: number;
  end: number;
  title: string;
  detail: string;
  advice: string;
  target: 'structure' | 'notes' | 'texture' | 'transition' | 'orchestra' | 'mix';
  repeat?: true;
  drumRestBar?: number;
};

export type Hit = Sound & { at: number; carry: boolean };
export type Bar = {
  index: number;
  level: number;
  hits: Hit[];
  lines: Hit[];
  parts: Set<string | number>;
  instruments: Set<string>;
  muted: Set<PlaybackPart>;
  silence?: 'empty' | 'mix' | 'gate';
};

// Work on one section at a time to avoid walking the entire song on each tick.
// The engine can resume a note held across a bar line. Keep this sounding time
// for harmony and silence checks, but do not count it as a second attack.
export function scan(song: Song, levels: PlaybackLevels) {
  const grid = barGrid(song.meter);
  const bars: Bar[] = [];
  const sections = song.parts.map((part) => {
    const score = { ...song, parts: [part] };
    const dry = {
      ...song,
      parts: [
        {
          ...part,
          energy: 100,
          texture: undefined,
          dynamics: undefined,
          dropout: false,
          volumes: { melody: 1, bass: 1, chords: 1, drums: 1 },
          orchestra: part.orchestra?.map((v) => ({
            ...v,
            muted: false,
            volume: 100,
            threshold: 0,
            bars: v.bars.map(() => null),
          })),
        },
      ],
    };
    return part.harmony.chords.map((_, i) => {
      const base = i * grid.steps;
      const bar: Bar = {
        index: bars.length,
        level: energyAt(part, i),
        hits: [],
        lines: [],
        parts: new Set(),
        instruments: new Set(),
        muted: new Set(),
      };
      for (let at = 0; at < grid.steps; at++) {
        for (const event of sounds(score, base + at, false, undefined, at === 0)) {
          const key = event.drum ?? (event.channel < 3 ? layers[event.channel] : event.channel);
          if (typeof key === 'string' && levels[key] === 0) {
            bar.muted.add(key);
            continue;
          }
          const hit = {
            ...event,
            at,
            carry: !at && event.channel === 0 && part.melody[base] === null,
          };
          bar.hits.push(hit);
          bar.parts.add(key);
          bar.instruments.add(key + '-' + event.instrument);
          if (hit.channel === 0) bar.lines.push(hit);
        }
      }
      if (!bar.hits.length && bar.muted.size) bar.silence = 'mix';
      else if (!bar.hits.length) {
        bar.silence = 'empty';
        // Compare an unmuted rendering with the silent result. Written chords
        // alone need not produce sound if the backing pattern contains rests.
        for (let at = 0; at < grid.steps; at++) {
          const raw = sounds(dry, base + at, false, undefined, at === 0);
          if (!raw.length) continue;
          bar.silence = part.dynamics?.[i] === 0 ? 'mix' : 'gate';
          if (
            raw.some((e) => {
              if (e.drum) return !levels[e.drum] || !part.volumes.drums;
              if (e.channel >= 3) {
                const v = part.orchestra![e.channel - 3];
                return v.muted || !v.volume;
              }
              const id = (['melody', 'chords', 'bass'] as const)[e.channel];
              return !levels[id] || !part.volumes[id];
            })
          ) {
            bar.silence = 'mix';
            break;
          }
        }
      }
      bars.push(bar);
      return bar;
    });
  });
  return { song, grid, bars, sections };
}

export type Review = ReturnType<typeof scan>;

export function span(first: Bar, last = first) {
  return { start: first.index, end: last.index };
}
export function range(first: Bar, last = first) {
  return first.index === last.index
    ? first.index + 1 + '마디'
    : first.index + 1 + '–' + (last.index + 1) + '마디';
}

// Keep neighbouring occurrences together, including across section boundaries.
export function runs<T>(items: T[], key: (item: T) => string | undefined) {
  const result: T[][] = [];
  let previous: string | undefined;
  for (const item of items) {
    const next = key(item);
    if (next) {
      if (next !== previous) result.push([]);
      result.at(-1)!.push(item);
    }
    previous = next;
  }
  return result;
}
