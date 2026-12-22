import { useLayoutEffect, useRef } from 'react';
import type { PlaybackRange } from '../../audio/engine';
import type { Transport } from '../../audio/useTransport';
import type { Song } from '../../music/song';

// The scheduler reads only committed edits, including changes during audio loading.
export function useLatest<T>(value: T) {
  const current = useRef(value);
  useLayoutEffect(() => {
    current.current = value;
  }, [value]);
  return current;
}

type Preview = { score: Song; range: PlaybackRange };
export function useLivePreview(
  transport: Transport,
  choices: Record<string, Preview | null | undefined>,
) {
  const latest = useLatest(choices);
  const { playingId, stop } = transport;
  // A draft may become invalid (e.g. a structure exceeds the song length limit).
  useLayoutEffect(() => {
    if (playingId in choices && !choices[playingId]) stop();
  }, [choices, playingId, stop]);
  return (id: string) => {
    if (playingId === id) return stop();
    const initial = choices[id];
    if (!initial) return;
    const current = () => latest.current[id] ?? initial;
    const liveRange = () => current().range;
    void transport.start(() => current().score, { ...liveRange(), liveRange }, undefined, id);
  };
}
