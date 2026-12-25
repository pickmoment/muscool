import { barGrid } from './meter';
import { partStartBar, songBars, type Song } from './song';

// Zero-based, inclusive endpoints for the two bar selectors.
export type BarSpan = { first: number; last: number };
export function loopSpan(first: number, last: number, bars: number): BarSpan {
  const limit = (n: number) => Math.max(0, Math.min(n, bars - 1));
  return { first: limit(Math.min(first, last)), last: limit(Math.max(first, last)) };
}

// Store the requested span in bars so a change of meter doesn't shift the music.
export function editorRange(
  id: string,
  fromBar: number,
  toBar: number,
  {
    song,
    idx,
    bar,
    loop,
    span,
  }: { song: Song; idx: number; bar: number; loop: boolean; span: BarSpan },
) {
  const size = barGrid(song.meter).steps;
  const bars = songBars(song);
  const first = Math.min(fromBar, bars - 1);
  const start = first * size;
  const end = bars * size;
  if (id === 'all') return { start, end, loopStart: 0, loop };
  if (id === 'section') {
    const offset = partStartBar(song, idx) * size;
    return { start: offset, end: offset + song.parts[idx].melody.length, loop };
  }
  if (id === 'measure' || id === 'bar' || id === 'bass-solo') {
    const offset = (partStartBar(song, idx) + bar) * size;
    return { start: offset, end: offset + size, loop };
  }
  if (id === 'bar-loop') {
    return { start: span.first * size, end: (span.last + 1) * size, loop: true };
  }
  if (id.startsWith('timeline-')) return { start, end, loop };
  return { start, end: Math.min(toBar, bars) * size, loop: false };
}
