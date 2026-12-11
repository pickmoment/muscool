import { useCallback, useEffect, useRef, useState } from 'react';
import type { Transport } from '../../audio/useTransport';
import { createMelodyRound, melodyExample } from '../../music/melodyPractice';
import type { MelodyKind, PitchRange } from '../../music/melodyPractice';

export function useMelodyPractice(kind: MelodyKind, transport: Transport, onComplete: () => void) {
  const [range, setRange] = useState<PitchRange>('three');
  const [questions, setQuestions] = useState(() => createMelodyRound(kind, 'three'));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [heard, setHeard] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [finished, setFinished] = useState(false);
  const generation = useRef(0);
  const active = useRef(false);
  const answered = useRef(false);
  const completed = useRef(false);
  const { start, stop } = transport;
  const cancel = useCallback(() => {
    generation.current++;
    active.current = false;
    stop();
    setPlaying(null);
  }, [stop]);
  useEffect(() => {
    const interrupt = () => {
      if (active.current) {
        cancel();
        setMessage('재생이 중단됐어요. 듣기 버튼으로 다시 들을 수 있어요.');
      }
    };
    const hide = () => {
      if (document.hidden) interrupt();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') interrupt();
    };
    window.addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('keydown', escape);
    return () => {
      generation.current++;
      active.current = false;
      stop();
      window.removeEventListener('blur', interrupt);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('keydown', escape);
    };
  }, [cancel, stop]);
  // The transport reports failed/skipped playback without a completion callback.
  useEffect(() => {
    if (!transport.playing && active.current) {
      active.current = false;
      setPlaying(null);
    }
  }, [transport.playing]);
  const play = async (id: string, notes: number[]) => {
    if (playing === id && active.current) {
      cancel();
      return;
    }
    cancel();
    const token = generation.current;
    active.current = true;
    setPlaying(id);
    setMessage('');
    const started = await start(
      melodyExample(notes),
      { start: 0, end: notes.length * 4, loop: false },
      () => {
        if (generation.current !== token || document.hidden || !active.current) return;
        active.current = false;
        setPlaying(null);
        if (id === 'reference') setHeard(true);
      },
    );
    if (!started && generation.current === token) {
      active.current = false;
      setPlaying(null);
      setMessage('소리를 시작하지 못했어요. 다시 눌러주세요.');
    }
  };
  const choose = (id: string) => {
    if (
      !heard ||
      active.current ||
      answered.current ||
      finished ||
      !questions[index].options.some((o) => o.id === id)
    )
      return;
    answered.current = true;
    cancel();
    setAnswers((previous) => [...previous, id]);
  };
  const next = () => {
    if (!answered.current || completed.current) return;
    cancel();
    if (index === questions.length - 1) {
      completed.current = true;
      setFinished(true);
      onComplete();
    } else {
      answered.current = false;
      setIndex((i) => i + 1);
      setHeard(false);
      setMessage('');
    }
  };
  const reset = (nextRange = range) => {
    cancel();
    answered.current = false;
    completed.current = false;
    setRange(nextRange);
    setQuestions(createMelodyRound(kind, nextRange));
    setIndex(0);
    setAnswers([]);
    setHeard(false);
    setFinished(false);
    setMessage('');
  };
  return {
    range,
    questions,
    index,
    answers,
    heard,
    playing,
    message,
    finished,
    play,
    choose,
    next,
    reset,
  };
}
