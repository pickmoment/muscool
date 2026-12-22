import { useCallback, useEffect, useRef, useState } from 'react';
import type { Transport } from '../../audio/useTransport';
import type { Lesson } from '../../content/lessons';
import { lessonExample, lessonRange } from '../../content/examples';
import type { ExampleVariant } from '../../content/examples';
import type { Score } from '../../audio/score';
import type { PlaybackRange } from '../../audio/engine';
import { challenge } from '../../content/workshop';

export function useLessonSession(lesson: Lesson, transport: Transport, onCheck: () => void) {
  const [answer, setAnswer] = useState<number | null>(null);
  const [heard, setHeard] = useState<ExampleVariant[]>([]);
  const [clips, setClips] = useState(() => challenge(lesson, Math.random() < 0.5));
  const [retry, setRetry] = useState(false);
  const [listened, setListened] = useState<number[]>([]);
  const [playing, setPlaying] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const generation = useRef(0),
    active = useRef(false);
  const { start, stop } = transport;
  const cancel = useCallback(() => {
    generation.current++;
    active.current = false;
    setPlaying(null);
    setMessage('');
    stop();
  }, [stop]);
  useEffect(() => {
    const interrupt = () => {
      if (!active.current) return;
      cancel();
      setMessage('중간에 멈춘 소리는 듣기 완료로 기록하지 않아요. 다시 끝까지 들어주세요.');
    };
    const hidden = () => {
      if (document.hidden) interrupt();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') interrupt();
    };
    window.addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('keydown', escape);
    return () => {
      generation.current++;
      active.current = false;
      stop();
      window.removeEventListener('blur', interrupt);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('keydown', escape);
    };
  }, [cancel, stop]);
  useEffect(() => {
    if (!transport.playing && active.current) {
      active.current = false;
      setPlaying(null);
    }
  }, [transport.playing]);
  const play = async (id: string, score: Score, range: PlaybackRange, onEnd: () => void) => {
    if (active.current && playing === id) {
      cancel();
      return;
    }
    cancel();
    const token = generation.current;
    active.current = true;
    setPlaying(id);
    setMessage('');
    const started = await start(score, range, () => {
      if (generation.current !== token || !active.current || document.hidden) return;
      active.current = false;
      setPlaying(null);
      onEnd();
    });
    if (!started && token === generation.current) {
      active.current = false;
      setPlaying(null);
      setMessage('소리를 시작하지 못했어요. 듣기 버튼을 다시 눌러주세요.');
    }
  };
  const correct = answer !== null && clips[answer].correct;
  return {
    answer,
    retry,
    heard,
    playing,
    message,
    correct,
    clips,
    listened,
    cancel,
    play,
    example: (variant: ExampleVariant) =>
      play('example-' + variant, lessonExample(lesson.id, variant), lessonRange(lesson), () => {
        setHeard((previous) => [...new Set([...previous, variant])]);
      }),
    listen: (i: number) =>
      play('quiz-' + i, clips[i].project, lessonRange(lesson), () => {
        setListened((previous) => [...new Set([...previous, i])]);
      }),
    choose: (i: number) => {
      if (listened.length < 2 || active.current || correct) return;
      if (clips[i].correct) {
        setAnswer(i);
        onCheck();
      } else {
        setRetry(true);
        setClips(challenge(lesson, Math.random() < 0.5));
        setListened([]);
      }
    },
  };
}
