import { useCallback, useEffect, useRef, useState } from 'react';
import type { Transport } from '../../audio/useTransport';
import type { Score } from '../../audio/score';
import type { PlaybackRange } from '../../audio/engine';

export function useLessonSession(transport: Transport) {
  const [message, setMessage] = useState('');
  const { start, stop, playingId } = transport;
  const generation = useRef(0);
  const cancel = useCallback(() => {
    generation.current++;
    setMessage('');
    stop();
  }, [stop]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) cancel();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.getElementById('root')?.inert) cancel();
    };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('keydown', escape);
      generation.current++;
      stop();
    };
  }, [cancel, stop]);
  const play = async (id: string, score: () => Score, range: PlaybackRange, onEnd?: () => void) => {
    setMessage('');
    const token = ++generation.current;
    const started = await start(
      score,
      range.onLoopHeard
        ? {
            ...range,
            onLoopHeard: (completed) => {
              if (token === generation.current && !document.hidden) range.onLoopHeard?.(completed);
            },
          }
        : range,
      onEnd
        ? () => {
            if (token === generation.current && !document.hidden) onEnd();
          }
        : undefined,
      id,
    );
    if (!started && token === generation.current)
      setMessage('소리를 시작하지 못했어요. 재생을 다시 눌러 주세요.');
  };
  return { cancel, play, playing: playingId, message };
}

export type LessonSession = ReturnType<typeof useLessonSession>;
