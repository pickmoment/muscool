import type { BarSpan } from './editorPlayback';
import { audibleRange } from './sounding';
import { autoBassline } from './bassline';
import { barGrid } from './meter';
import { partBarSteps, partStartBar, songLength, type Song } from './song';
export type Scope =
  | '현재 루프'
  | '합주'
  | '곡 전체'
  | '선택 마디'
  | '화음만'
  | '멜로디만'
  | '베이스만'
  | '킥과 베이스'
  | '앞뒤 한 마디 포함';
export function preview(song: Song, idx: number, scope: Scope, bar = 0, loop?: BarSpan) {
  const part = song.parts[idx];
  const width = partBarSteps(part);
  if (scope === '현재 루프' && loop) {
    const start = loop.first * width;
    const end = (loop.last + 1) * width;
    return {
      score: song,
      audible: audibleRange(song, start, end),
      range: { start, end, audition: true },
    };
  }
  const around = scope === '앞뒤 한 마디 포함';
  const solo = scope === '화음만' || scope === '멜로디만';
  const first = around ? Math.max(0, idx - 1) : idx;
  const endIndex = around ? Math.min(song.parts.length, idx + 2) : idx + 1;
  const start = partStartBar(song, idx) * width;
  // Keep the exact backing hits and articulations for the automatic bass.
  if (scope === '베이스만' || scope === '킥과 베이스') {
    const kick = scope === '킥과 베이스';
    const parts = [...song.parts];
    const silent = Array<boolean>(part.melody.length).fill(false);
    parts[idx] = {
      ...part,
      texture: undefined,
      orchestra: undefined,
      energy: 100,
      dropout: false,
      volumes: { bass: 0.65, melody: 0, chords: 0, drums: kick ? 0.55 : 0 },
      drums: { kick: part.drums.kick, snare: silent, hat: silent },
    };
    return {
      score: { ...song, parts },
      audible:
        (part.bassline ?? autoBassline(part, barGrid(song.meter))).some(Boolean) ||
        (kick && part.drums.kick.some(Boolean)),
      range: {
        start,
        end: start + part.melody.length,
        solo: kick ? undefined : ('bass' as const),
        audition: true,
      },
    };
  }
  // Solo is a listening aid even when the arrangement mutes the chord layer.
  if (solo) {
    const melody = scope === '멜로디만';
    const parts = [...song.parts];
    parts[idx] = {
      ...part,
      texture: undefined,
      orchestra: undefined,
      energy: 100,
      dropout: false,
      volumes: { ...part.volumes, chords: 0.5, melody: 0.65 },
      harmony: { ...part.harmony, patterns: undefined, bass: false },
    };
    return {
      score: { ...song, parts },
      audible: melody
        ? part.melody.some((n) => n !== null)
        : part.harmony.chords.some(Boolean) || !!part.harmony.secondChords?.some(Boolean),
      range: {
        start,
        end: start + part.melody.length,
        solo: melody ? ('melody' as const) : ('chords' as const),
        audition: true,
      },
    };
  }
  const single = scope === '선택 마디';
  const from = single ? start + bar * width : start - (first < idx ? width : 0);
  const end = single ? from + width : start + part.melody.length + (endIndex > idx + 1 ? width : 0);
  const range = {
    start: scope === '곡 전체' ? 0 : from,
    end: scope === '곡 전체' ? songLength(song) : end,
    audition: true,
    solo: undefined,
  };
  return { score: song, range, audible: audibleRange(song, range.start, range.end) };
}
