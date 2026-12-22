import { barGrid } from './meter';
import { partStartBar, songBars, type Song } from './song';

// Store the requested span in bars so a change of meter doesn't shift the music.
export function editorRange(
  id: string,
  fromBar: number,
  toBar: number,
  { song, idx, bar, loop }: { song: Song; idx: number; bar: number; loop: boolean },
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
  if (id === 'timeline-loop') {
    const anchor = Math.min(first, Math.max(0, bars - 2));
    return { start: anchor * size, end: Math.min(bars, anchor + 2) * size, loop: true };
  }
  if (id.startsWith('timeline-')) return { start, end, loop };
  return { start, end: Math.min(toBar, bars) * size, loop: false };
}
