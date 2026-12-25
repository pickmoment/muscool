import { barGrid, defaultMeter } from '../music/meter';
import { scoreLength, type Score } from './score';
import type { PlaybackPart } from './playbackLevels';

type PlaybackWindow = {
  start: number;
  end: number;
  loop?: boolean;
  loopStart?: number;
  solo?: PlaybackPart;
};

export type PlaybackRange = PlaybackWindow & {
  arrangement?: boolean;
  kickGain?: number;
  liveMix?: boolean;
  audition?: boolean;
  /** Keep instrument comparisons honest when the selected recording is unavailable. */
  requireSamples?: boolean;
  liveRange?: () => PlaybackWindow;
  /** Runs before scheduling the first step of a repeat. May switch the score getter. */
  onLoop?: () => void;
  /** Runs at playback time. False if the scheduler had to skip audio. */
  onLoopHeard?: (completed: boolean) => void;
};

function readWindow(score: Score, range?: PlaybackRange) {
  const value = range?.liveRange?.() ?? range;
  const length = scoreLength(score, range?.arrangement);
  const meter = ('parts' in score && score.meter) || defaultMeter;
  const size = barGrid(meter).steps;
  const end = Math.max(0, Math.min(value?.end ?? length, length));
  // Removing the current section may leave the old selection past the end.
  const start = Math.max(0, Math.min(value?.start ?? 0, end - 1));
  const loopStart = Math.max(0, Math.min(value?.loopStart ?? start, end - 1));
  return {
    start,
    end,
    loopStart,
    size,
    loop: value?.loop ?? range?.loop ?? true,
    solo: value?.solo,
    meter: meter.signature + ':' + meter.division,
  };
}

// `step` always denotes the next unscheduled step. Audio already queued by Web Audio
// finishes naturally, even when the user drags a control across many values.
export function playbackCursor(getScore: () => Score, range?: PlaybackRange) {
  let score = getScore();
  let window = readWindow(score, range);
  let step = window.start;
  return {
    next(skipped = 0) {
      const latest = getScore();
      const updated = readWindow(latest, range);
      if (!updated.end) return null;
      const newGrid = window.meter !== updated.meter;
      const moved = window.start !== updated.start || window.loopStart !== updated.loopStart;
      // Finish an old bar before switching meters. Keep the same bar within
      // the selected passage when its index or subdivision changes.
      if (!newGrid || step % window.size === 0 || step >= window.end) {
        if (newGrid || moved) {
          const origin = Math.min(window.start, window.loopStart);
          const nextOrigin = Math.min(updated.start, updated.loopStart);
          step = nextOrigin + Math.floor(((step - origin) * updated.size) / window.size);
        }
        window = updated;
        score = latest;
      }
      step += skipped;
      const repeat = step >= window.end;
      if (repeat) {
        if (!window.loop) return null;
        const overshoot = skipped ? step - window.end : 0;
        range?.onLoop?.();
        score = getScore();
        window = readWindow(score, range);
        if (!window.end) return null;
        step = window.loopStart + (overshoot % (window.end - window.loopStart));
      }
      return { score, window, repeat, step: step++ };
    },
  };
}
