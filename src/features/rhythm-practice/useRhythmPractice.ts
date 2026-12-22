import { useCallback, useEffect, useRef, useState } from 'react';
import { PracticeEngine } from '../../audio/practiceEngine';
import type { PracticeCallbacks, PracticeFrame } from '../../audio/practiceEngine';
import {
  assessRhythm,
  calibrationFromTaps,
  defaultRhythmProfile,
  matchingWindow,
} from '../../music/rhythmPractice';
import type {
  InputMethod,
  PracticeKind,
  PracticeMode,
  PracticePlan,
  RhythmProfile,
  RhythmResult,
  RhythmSummary,
} from '../../music/rhythmPractice';
import { storage } from '../../storage/database';
export type CalibrationCandidate = ReturnType<typeof calibrationFromTaps> & { input: InputMethod };
export function useRhythmPractice(kind: PracticeKind, onComplete: () => void) {
  const engine = useRef(new PracticeEngine());
  const active = useRef(false),
    generation = useRef(0),
    rawTaps = useRef<number[]>([]),
    lastTap = useRef(-Infinity);
  const run = useRef<{
    plan: PracticePlan;
    input: InputMethod;
    offset: number;
    calibrated: boolean;
  } | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const [profile, setProfile] = useState<RhythmProfile>(defaultRhythmProfile);
  const [history, setHistory] = useState<RhythmSummary[]>([]);
  const historyRef = useRef(history);
  historyRef.current = history;
  const [ready, setReady] = useState(false),
    [running, setRunning] = useState(false);
  const [frame, setFrame] = useState<PracticeFrame>({ phase: 'ready', beat: 0, progress: 0 });
  const [result, setResult] = useState<RhythmResult | null>(null),
    [calibration, setCalibration] = useState<CalibrationCandidate | null>(null);
  const [message, setMessage] = useState(''),
    [tapCount, setTapCount] = useState(0);
  const [flash, setFlash] = useState(0),
    [runMode, setRunMode] = useState<PracticeMode>(kind);
  const pad = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let live = true;
    void Promise.allSettled([storage.loadRhythmProfile(), storage.loadRhythmHistory()]).then(
      ([settings, summaries]) => {
        if (!live) return;
        if (settings.status === 'fulfilled') setProfile(settings.value);
        if (summaries.status === 'fulfilled') {
          historyRef.current = summaries.value;
          setHistory(summaries.value);
        }
        if (settings.status === 'rejected' || summaries.status === 'rejected')
          setMessage('저장된 훈련 설정을 일부 읽지 못했어요. 기본 설정으로 연습할 수 있어요.');
        setReady(true);
      },
    );
    return () => {
      live = false;
      generation.current++;
      active.current = false;
      engine.current.dispose();
    };
  }, []);
  useEffect(() => {
    if (running) {
      pad.current?.focus({ preventScroll: true });
      pad.current?.scrollIntoView({
        block: 'center',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      });
    }
  }, [running]);
  const stop = useCallback((reason = '') => {
    generation.current++;
    active.current = false;
    run.current = null;
    engine.current.stop();
    setRunning(false);
    setFrame({ phase: 'ready', beat: 0, progress: 0 });
    if (reason) setMessage(reason);
  }, []);
  useEffect(() => {
    stop();
    setResult(null);
    setCalibration(null);
    setMessage('');
    setRunMode(kind);
  }, [kind, stop]);
  const updateProfile = (next: RhythmProfile) => {
    setProfile(next);
    void storage
      .saveRhythmProfile(next)
      .catch(() => setMessage('설정을 저장하지 못했어요. 현재 화면에서는 적용되어 있어요.'));
  };
  const start = async (mode: PracticeMode, patternId: string, kickLevel: number) => {
    stop();
    const ticket = generation.current;
    setResult(null);
    setCalibration(null);
    setMessage('');
    setTapCount(0);
    setRunMode(mode);
    rawTaps.current = [];
    lastTap.current = -Infinity;
    active.current = true;
    setRunning(true);
    const calibration = mode === 'calibration' ? null : profile.calibrations[profile.input];
    try {
      const callbacks: PracticeCallbacks = {
        onStart: (plan) => {
          run.current = {
            plan,
            input: profile.input,
            offset: calibration?.offsetMs ?? 0,
            calibrated: calibration !== null,
          };
          pad.current?.focus({ preventScroll: true });
        },
        onFrame: setFrame,
        onInterrupted: (reason) => stop(reason),
        onFinish: () => {
          if (ticket !== generation.current || !run.current) return;
          active.current = false;
          setRunning(false);
          setFrame({ phase: 'ready', beat: 0, progress: 0 });
          const config = run.current,
            taps = [...rawTaps.current];
          if (mode === 'calibration') {
            setCalibration({ ...calibrationFromTaps(config.plan, taps), input: config.input });
            return;
          }
          const assessed = {
            ...assessRhythm(config.plan, taps, config.offset),
            calibrated: config.calibrated,
          };
          setResult(assessed);
          const summary: RhythmSummary = {
            id: crypto.randomUUID(),
            kind: assessed.kind,
            bpm: assessed.bpm,
            date: Date.now(),
            matched: assessed.matches.length,
            total: assessed.targetsMs.length,
            extra: assessed.extra.length,
            averageAbsoluteMs: assessed.averageAbsoluteMs,
            calibrated: assessed.calibrated,
            input: config.input,
            offsetMs: config.calibrated ? config.offset : null,
          };
          const next = [...historyRef.current.slice(-19), summary];
          historyRef.current = next;
          setHistory(next);
          void storage
            .saveRhythmHistory(next)
            .catch(() =>
              setMessage(
                '연습 기록을 저장하지 못했어요. 현재 결과는 계속 확인하고 음악으로 가져올 수 있어요.',
              ),
            ); // The visible result remains available even if storage fails.
          if (taps.length > 0) onCompleteRef.current();
        },
      };
      await engine.current.start(mode, profile.bpm, patternId, callbacks, kickLevel);
    } catch {
      if (ticket === generation.current)
        stop('소리를 시작하지 못했어요. 브라우저에서 소리 재생을 허용한 뒤 다시 눌러주세요.');
    }
  };
  const tap = useCallback(
    (timestamp: number, input: InputMethod) => {
      const config = run.current;
      if (!active.current || !config) return;
      if (input !== config.input) {
        setMessage(
          config.input === 'keyboard'
            ? '현재 키보드 모드예요. 스페이스바로 눌러주세요.'
            : '현재 화면 모드예요. 큰 패드를 직접 눌러주세요.',
        );
        return;
      }
      const audio = engine.current.tapTime(timestamp);
      if (audio === null || audio - lastTap.current < 45) return;
      const relative = audio - config.plan.responseStartMs,
        corrected = relative - config.offset;
      const window = config.plan.mode === 'calibration' ? 300 : matchingWindow(config.plan.bpm);
      if (
        corrected < -window ||
        corrected > config.plan.responseEndMs - config.plan.responseStartMs + window
      )
        return;
      if (rawTaps.current.length >= 128) {
        stop('입력이 너무 많이 들어왔어요. 빠르게 연타하기보다 박에 맞춰 다시 시작해 보세요.');
        return;
      }
      lastTap.current = audio;
      rawTaps.current.push(relative);
      setTapCount(rawTaps.current.length);
      setFlash((n) => n + 1);
    },
    [stop],
  );
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (!active.current) return;
      if (event.code === 'Escape') {
        event.preventDefault();
        stop('연습을 중단했어요. 중단한 입력은 평가하거나 저장하지 않아요.');
      }
      if (
        event.code !== 'Space' ||
        event.repeat ||
        (event.target instanceof Element && event.target.closest('input,select,textarea')) ||
        (event.target instanceof HTMLButtonElement && event.target !== pad.current)
      )
        return;
      event.preventDefault();
      tap(event.timeStamp, 'keyboard');
    };
    const hidden = () => {
      if (active.current && document.hidden)
        stop('화면이 숨겨져 연습을 멈췄어요. 이번 입력은 평가하지 않아요. 다시 시작해 주세요.');
    };
    const blurred = () => {
      if (active.current)
        stop('다른 창으로 이동해 연습을 멈췄어요. 화면으로 돌아와 다시 시작해 주세요.');
    };
    document.addEventListener('keydown', keyboard);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('blur', blurred);
    return () => {
      document.removeEventListener('keydown', keyboard);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('blur', blurred);
    };
  }, [tap, stop]);
  const applyCalibration = () => {
    if (!calibration?.reliable || calibration.offsetMs === null || calibration.spreadMs === null)
      return;
    updateProfile({
      ...profile,
      calibrations: {
        ...profile.calibrations,
        [calibration.input]: {
          offsetMs: calibration.offsetMs,
          spreadMs: calibration.spreadMs,
          samples: calibration.samples,
          savedAt: Date.now(),
        },
      },
    });
    setMessage(
      `${calibration.input === 'keyboard' ? '키보드' : '화면'} 보정을 적용했어요. 연습을 시작해 보세요.`,
    );
    setCalibration(null);
  };
  return {
    profile,
    updateProfile,
    history,
    ready,
    running,
    frame,
    result,
    calibration,
    message,
    tapCount,
    flash,
    pad,
    runMode,
    start,
    stop,
    tap,
    applyCalibration,
  };
}
