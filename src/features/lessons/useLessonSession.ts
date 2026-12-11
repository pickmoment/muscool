import { useCallback, useEffect, useRef, useState } from 'react';
import type { Transport } from '../../audio/useTransport';
import type { Lesson } from '../../content/lessons';
import { lessonExample, lessonRange } from '../../content/examples';
import type { ExampleVariant } from '../../content/examples';

export function useLessonSession(
  lesson: Lesson,
  transport: Transport,
  onComplete: (id: string) => void,
) {
  const [answer, setAnswer] = useState<number | null>(null);
  const [heard, setHeard] = useState<ExampleVariant[]>([]);
  const [setting, setSetting] = useState<ExampleVariant>('a');
  const [experimentHeard, setExperimentHeard] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const generation = useRef(0),
    active = useRef(false),
    recorded = useRef(false);
  const { start, stop } = transport;
  const cancel = useCallback(() => {
    generation.current++;
    active.current = false;
    setPlaying(null);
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
  const play = async (variant: ExampleVariant, experiment = false) => {
    const id = `${experiment ? 'experiment' : 'example'}-${variant}`;
    if (active.current && playing === id) {
      cancel();
      return;
    }
    cancel();
    const token = generation.current;
    active.current = true;
    setPlaying(id);
    setMessage('');
    const started = await start(lessonExample(lesson.id, variant), lessonRange(lesson), () => {
      if (generation.current !== token || !active.current || document.hidden) return;
      active.current = false;
      setPlaying(null);
      if (experiment) {
        if (variant === 'b') setExperimentHeard(true);
      } else setHeard((previous) => [...new Set([...previous, variant])]);
    });
    if (!started && token === generation.current) {
      active.current = false;
      setPlaying(null);
      setMessage('소리를 시작하지 못했어요. 듣기 버튼을 다시 눌러주세요.');
    }
  };
  const change = (next: ExampleVariant) => {
    cancel();
    setMessage('');
    setSetting(next);
  };
  const correct = answer === lesson.answer;
  const canComplete = heard.length === 2 && correct && setting === 'b' && experimentHeard;
  const finish = () => {
    if (!canComplete || recorded.current) return;
    cancel();
    recorded.current = true;
    onComplete(lesson.id);
  };
  return {
    answer,
    heard,
    setting,
    experimentHeard,
    playing,
    message,
    correct,
    canComplete,
    play,
    change,
    finish,
    choose: (index: number) => {
      if (
        heard.length < 2 ||
        active.current ||
        correct ||
        index < 0 ||
        index >= lesson.choices.length
      )
        return;
      setAnswer(index);
    },
  };
}
