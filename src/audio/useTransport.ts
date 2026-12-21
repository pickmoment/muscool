import { useCallback, useEffect, useRef, useState } from 'react';
import type { Score } from './score';
import { AudioEngine } from './engine';
import type { PlaybackRange } from './engine';
export function useTransport(project: Score, onError: (message: string) => void) {
  const engine = useRef(new AudioEngine());
  const projectRef = useRef(project);
  projectRef.current = project;
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(-1);
  const stop = useCallback(() => {
    engine.current.stop();
    setPlaying(false);
    setStep(-1);
  }, []);
  const start = useCallback(
    async (example?: Score, range?: PlaybackRange, onEnded?: () => void) => {
      setPlaying(true);
      setStep(-1);
      try {
        return await engine.current.play(
          () => example ?? projectRef.current,
          setStep,
          range,
          (completed) => {
            setPlaying(false);
            setStep(-1);
            if (completed) onEnded?.();
            else if (onEnded)
              onError('일부 소리가 건너뛰어졌어요. 화면을 열어둔 채 다시 끝까지 들어주세요.');
          },
        );
      } catch {
        stop();
        onError('소리를 시작하지 못했어요. 브라우저의 오디오 권한을 확인하고 다시 눌러주세요.');
        return false;
      }
    },
    [onError, stop],
  );
  const preview = useCallback(
    (
      value: Parameters<AudioEngine['preview']>[0],
      instrument?: Parameters<AudioEngine['preview']>[1],
    ) => {
      const score = projectRef.current;
      void engine.current
        .preview(
          value,
          instrument ?? ('parts' in score ? score.parts[0].instrument : score.instrument),
        )
        .catch(() => onError('소리를 재생하지 못했어요. 다시 시도해 주세요.'));
    },
    [onError],
  );
  const previewChord = useCallback(
    (...args: Parameters<AudioEngine['previewChord']>) => {
      stop();
      void engine.current
        .previewChord(...args)
        .catch(() => onError('화음을 재생하지 못했어요. 다시 눌러주세요.'));
    },
    [stop, onError],
  );
  useEffect(() => () => engine.current.dispose(), []);
  return { playing, step, start, stop, preview, previewChord };
}
export type Transport = ReturnType<typeof useTransport>;
