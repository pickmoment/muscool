import { useCallback, useEffect, useRef, useState } from 'react';
import type { Score } from './score';
import { AudioEngine } from './engine';
import type { PlaybackRange } from './engine';
import type { PlaybackLevels } from './playbackLevels';
export function useTransport(
  project: Score,
  onError: (message: string) => void,
  levels: PlaybackLevels,
) {
  const engine = useRef(new AudioEngine());
  const projectRef = useRef(project);
  projectRef.current = project;
  const [playingId, setPlayingId] = useState('');
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(-1);
  const session = useRef(0);
  const stop = useCallback(() => {
    session.current++;
    engine.current.stop();
    setPlaying(false);
    setStep(-1);
  }, []);
  const start = useCallback(
    async (
      example?: Score | (() => Score),
      range?: PlaybackRange,
      onEnded?: () => void,
      id = '',
    ) => {
      const current = ++session.current;
      setPlayingId(id);
      setPlaying(true);
      setStep(-1);
      try {
        const started = await engine.current.play(
          typeof example === 'function' ? example : () => example ?? projectRef.current,
          setStep,
          range,
          (completed) => {
            setPlaying(false);
            setStep(-1);
            if (completed) onEnded?.();
            else if (onEnded)
              onError('일부 소리가 건너뛰어졌어요. 화면을 열어둔 채 다시 끝까지 들어주세요.');
          },
          () => {
            if (current !== session.current) return;
            if (range?.natureOnly) stop();
            onError('자연음을 불러오지 못했어요. 연결을 확인하고 다시 재생해 주세요.');
          },
        );
        if (!started && session.current === current) stop();
        return started;
      } catch {
        if (session.current !== current) return false;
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
      melody?: Parameters<AudioEngine['preview']>[2],
      percussion?: Parameters<AudioEngine['preview']>[3],
    ) => {
      const score = projectRef.current;
      void engine.current
        .preview(
          value,
          instrument ?? ('parts' in score ? score.parts[0].instrument : score.instrument),
          melody,
          percussion,
        )
        .catch(() => onError('소리를 재생하지 못했어요. 다시 시도해 주세요.'));
    },
    [onError],
  );
  const previewChord = useCallback(
    (...args: Parameters<AudioEngine['previewChord']>) => {
      void engine.current
        .previewChord(...args)
        .catch(() => onError('화음을 재생하지 못했어요. 다시 눌러주세요.'));
    },
    [onError],
  );
  const setSectionVolume = useCallback(
    (...args: Parameters<AudioEngine['setSectionVolume']>) =>
      engine.current.setSectionVolume(...args),
    [],
  );
  useEffect(() => () => engine.current.dispose(), []);
  useEffect(() => engine.current.setPlaybackLevels(levels), [levels]);
  return {
    playingId: playing ? playingId : '',
    playing,
    step,
    start,
    stop,
    preview,
    previewChord,
    setSectionVolume,
    levels,
  };
}
export type Transport = ReturnType<typeof useTransport>;
