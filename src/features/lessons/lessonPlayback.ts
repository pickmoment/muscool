import type { Score } from '../../audio/score';
import type { PlaybackRange } from '../../audio/engine';

export type Track = { score: Score; start: number; end: number; label: string };
export type Tracks = { before?: Track; example?: Track; after: Track };
export type Source = keyof Tracks;
type Options = {
  tracks: Tracks;
  loop: boolean;
  alternate: boolean;
  pair: 'example' | 'after';
  heard?: (track: Track) => void;
};

function same(a: Track, b: Track) {
  return a.score === b.score && a.start === b.start && a.end === b.end;
}

// The scheduler requests the next score before the listener reaches the boundary.
// Hold the finished pass until it has actually played and recheck it against the latest edit.
export function lessonPlayback(
  options: () => Options,
  source: { current: Source },
  show: (key: Source) => void,
  base?: PlaybackRange,
) {
  const read = () => {
    const { tracks } = options();
    return tracks[source.current] ?? tracks.after;
  };
  let pass = read();
  let clean = source.current === 'after';
  const pending: { track?: Track; source: Source }[] = [];
  const finish = () =>
    clean && source.current === 'after' && same(pass, read()) ? pass : undefined;
  const credit = (track?: Track) => {
    const { tracks, heard } = options();
    if (track && same(track, tracks.after)) heard?.(track);
  };
  const liveRange = () => {
    const { start, end } = read();
    return { start, end, loop: options().loop };
  };
  const range: PlaybackRange = {
    ...base,
    ...liveRange(),
    liveMix: true,
    liveRange,
    onLoop() {
      const track = finish();
      const opts = options();
      if (opts.alternate && opts.tracks.before)
        source.current = source.current === 'before' ? opts.pair : 'before';
      pending.push({ track, source: source.current });
      pass = read();
      clean = source.current === 'after';
    },
    onLoopHeard(completed) {
      const boundary = pending.shift();
      if (boundary?.source === source.current) show(source.current);
      if (completed) credit(boundary?.track);
    },
  };
  return {
    range,
    score: () => {
      if (!finish()) clean = false;
      return read().score;
    },
    end: () => credit(finish()),
  };
}
