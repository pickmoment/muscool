import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Play, Square } from 'lucide-react';
import { pitch } from '../../audio/pitch';
import { detectHummedTake } from '../../audio/hummedNotes';
import {
  suggestHummingSetup,
  type HummingFrame,
  type HummingSetup,
} from '../../audio/hummingAnalysis';
import { stepSeconds } from '../../audio/score';
import {
  hummingBeat,
  hummingCountIn,
  hummingCountInBeats,
  describeHummedBar,
  hummedBarNotes,
  insertHummedBars,
  type HummedTake,
} from '../../music/humming';
import { barGrid, defaultMeter } from '../../music/meter';
import { barNotes, changeMeter, partBars, partStartBar, type Song } from '../../music/song';
import { Modal } from '../../shared/Modal';
import type { Editor } from './Composer';

type Props = Pick<Editor, 'song' | 'idx' | 'bar' | 'transport'> & {
  availableBars: number;
  simple?: boolean;
  allowFree?: boolean;
  startFreely?: boolean;
  preserveTiming?: boolean;
  applyLabel?: string;
  apply: (song: Song, firstBar: number) => void;
};

function matchesSetup(song: Song, { meter, bpm }: HummingSetup) {
  const current = song.meter ?? defaultMeter;
  return (
    current.signature === meter.signature && current.division === meter.division && song.bpm === bpm
  );
}

const lengths = [1, 2, 4] as const;
const previewPrefix = 'hum-preview-';

export default function Hum({
  song,
  idx,
  bar,
  transport,
  availableBars,
  simple = false,
  allowFree = false,
  startFreely = false,
  preserveTiming = false,
  applyLabel = startFreely ? '이 가락으로 곡 만들기' : '선택한 마디 적용',
  apply,
}: Props) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(1);
  const [mode, setMode] = useState<'timed' | 'free'>('timed');
  const [timedSetup, setTimedSetup] = useState<Song | null>(null);
  const [phase, setPhase] = useState<'idle' | 'connecting' | 'ready' | 'recording'>('idle');
  const [countdown, setCountdown] = useState(hummingCountInBeats);
  const [position, setPosition] = useState(0);
  const [result, setResult] = useState<{ take: HummedTake; song: Song } | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [options, setOptions] = useState<HummingSetup[]>([]);
  const freeFrames = useRef<HummingFrame[]>([]);
  const release = useRef(() => {});
  const finishFree = useRef<(() => void) | null>(null);
  const request = useRef(0);
  const previewStarted = useRef(false);
  const { stop: stopPlayback } = transport;
  const grid = barGrid((timedSetup ?? song).meter);
  const resultGrid = barGrid(result ? result.song.meter : song.meter);
  const part = song.parts[idx];
  const startBar = partStartBar(song, idx) + bar;
  const busy = phase !== 'idle';
  const lastSelected = Math.max(-1, ...selected);
  const moreBars = Math.max(0, bar + lastSelected + 1 - partBars(part));
  const overwrites = selected
    .filter((i) => bar + i < partBars(part) && barNotes(part, bar + i).length > 0)
    .map((i) => startBar + i + 1)
    .sort((a, b) => a - b);

  const stopCapture = useCallback(() => {
    request.current++;
    release.current();
    release.current = () => {};
    finishFree.current = null;
  }, []);
  const stopPreview = useCallback(() => {
    if (previewStarted.current) stopPlayback();
    previewStarted.current = false;
  }, [stopPlayback]);
  const close = useCallback(() => {
    stopCapture();
    stopPreview();
    setOpen(false);
    setPhase('idle');
    setResult(null);
    setSelected([]);
    setError('');
    setCount(1);
    setMode('timed');
    setTimedSetup(null);
    setOptions([]);
    freeFrames.current = [];
  }, [stopCapture, stopPreview]);
  useEffect(
    () => () => {
      stopCapture();
      stopPreview();
    },
    [stopCapture, stopPreview],
  );
  useEffect(() => {
    if (!open) return;
    const hide = () => {
      if (document.hidden) close();
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [close, open]);

  function showTake(take: HummedTake, target: Song) {
    if (!take.notes.length) {
      setResult(null);
      setSelected([]);
      setError('높이가 잘 들리지 않았어요. 마이크 가까이에서 다시 불러보세요.');
      return;
    }
    if (take.bars > availableBars) {
      setResult(null);
      setSelected([]);
      setError(
        `이 가락은 ${take.bars}마디예요. ${availableBars}마디 안에 들어가도록 짧게 불러보세요.`,
      );
      return;
    }
    setError('');
    setResult({ take, song: target });
    const size = barGrid(target.meter).steps;
    setSelected(
      Array.from({ length: take.bars }, (_, i) => i).filter(
        (i) => hummedBarNotes(take, size, i).length,
      ),
    );
  }

  function showFreeTake(target: Song) {
    stopPreview();
    showTake(
      detectHummedTake(freeFrames.current, stepSeconds(target) * 1000, barGrid(target.meter).steps),
      target,
    );
  }

  async function listen(kind: typeof mode) {
    stopCapture();
    stopPreview();
    setResult(null);
    setSelected([]);
    setOptions([]);
    freeFrames.current = [];
    setMode(kind);
    setError('');
    setPhase('connecting');
    setPosition(0);
    const token = request.current;
    try {
      const context = new AudioContext();
      const closeContext = () => {
        void context.close().catch(() => {});
      };
      release.current = closeContext;
      await context.resume();
      if (token !== request.current) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const stopTracks = () => stream.getTracks().forEach((track) => track.stop());
      if (token !== request.current) {
        stopTracks();
        return;
      }
      release.current = () => {
        stopTracks();
        closeContext();
      };
      const analyser = context.createAnalyser();
      analyser.fftSize = kind === 'timed' ? 2048 : 4096;
      context.createMediaStreamSource(stream).connect(analyser);
      const frames = new Float32Array(analyser.fftSize);
      const captured: HummingFrame[] = [];
      const target = kind === 'timed' ? (timedSetup ?? song) : song;
      const captureGrid = barGrid(target.meter);
      const millisecondsPerStep = stepSeconds(target) * 1000;
      const beatMs = captureGrid.beats[0] * millisecondsPerStep;
      const analysisWindowMs = (frames.length / context.sampleRate) * 1000;
      const captureEnd = count * captureGrid.steps * millisecondsPerStep;
      const start = performance.now() + beatMs * hummingCountInBeats;
      const sample = (elapsed: number) => {
        const at = elapsed - analysisWindowMs / 2;
        if (kind === 'free' ? elapsed < analysisWindowMs : at < 0 || at >= captureEnd) return;
        analyser.getFloatTimeDomainData(frames);
        const level =
          kind === 'free'
            ? Math.sqrt(frames.reduce((sum, frame) => sum + frame ** 2, 0) / frames.length)
            : 0;
        captured.push({
          at,
          midi: pitch(frames, context.sampleRate),
          level,
        });
      };
      if (kind === 'free') {
        finishFree.current = () => {
          stopCapture();
          setPhase('idle');
          freeFrames.current = captured;
          if (!preserveTiming) {
            const suggestion = suggestHummingSetup(captured, song.bpm, song.meter);
            setOptions(suggestion?.options.filter((option) => !matchesSetup(song, option)) ?? []);
          }
          showFreeTake(song);
        };
      }
      setCountdown(hummingCountInBeats);
      setPhase('ready');
      const timer = window.setInterval(() => {
        const elapsed = performance.now() - start;
        const remaining = hummingCountIn(elapsed, beatMs);
        if (remaining) {
          setCountdown(remaining);
          return;
        }
        if (kind === 'free') {
          setPhase('recording');
          setPosition(Math.floor(elapsed / 1000));
          sample(elapsed);
          return;
        }
        if (elapsed >= captureEnd + analysisWindowMs / 2) {
          stopCapture();
          setPhase('idle');
          showTake(
            detectHummedTake(captured, millisecondsPerStep, captureGrid.steps, count, simple),
            target,
          );
          return;
        }
        sample(elapsed);
        const slot = hummingBeat(captureGrid, elapsed / millisecondsPerStep, count);
        if (slot) {
          setPhase('recording');
          setPosition(slot.index);
        }
      }, 28);
      release.current = () => {
        window.clearInterval(timer);
        stopTracks();
        closeContext();
      };
    } catch {
      if (token === request.current) {
        stopCapture();
        setPhase('idle');
        setError('마이크를 열지 못했어요. 브라우저에서 이 앱의 마이크 권한을 확인해 주세요.');
      }
    }
  }

  function songWithBars(result: { take: HummedTake; song: Song }, indexes: readonly number[]) {
    const target = result.song;
    const parts = [...target.parts];
    parts[idx] = insertHummedBars(parts[idx], target.meter, bar, result.take, indexes);
    return { ...target, parts };
  }

  function preview(index: number) {
    if (!result) return;
    const id = previewPrefix + index;
    if (transport.playingId === id) {
      stopPreview();
      return;
    }
    const draft = songWithBars(result, [index]);
    const start = (startBar + index) * resultGrid.steps;
    previewStarted.current = true;
    void transport.start(
      draft,
      { start, end: start + resultGrid.steps, loop: false, solo: 'melody' },
      undefined,
      id,
    );
  }

  return (
    <>
      <button
        className={startFreely ? 'mc-primary' : 'mc-link'}
        onClick={() => {
          stopPlayback();
          setOpen(true);
          if (startFreely) void listen('free');
        }}
      >
        <Mic size={15} />
        {startFreely ? '허밍으로 시작' : '허밍으로 입력'}
      </button>
      {open && (
        <Modal title="허밍으로 가락 만들기" onClose={close}>
          <p>
            {mode === 'free' && busy
              ? '평소 속도로 흥얼거리고, 가락이 끝나면 ‘마디 만들기’를 누르세요.'
              : mode === 'free'
                ? `첫 음을 기준으로 ${startBar + 1}마디부터 가락을 놓아요.`
                : `${startBar + 1}마디부터 입력해요. 화면의 박을 보며 가락을 부르면 음의 위치와 길이를 칸에 맞춰 가져와요.`}
          </p>
          {mode === 'timed' && (
            <div className="hum-length" role="group" aria-label="허밍 길이">
              {[...new Set([...lengths, count])]
                .sort((a, b) => a - b)
                .map((length) => (
                  <button
                    key={length}
                    aria-pressed={count === length}
                    disabled={busy || length > availableBars || (simple && length !== 1)}
                    onClick={() => {
                      stopPreview();
                      setCount(length);
                      setResult(null);
                      setSelected([]);
                      setError('');
                    }}
                  >
                    {length}마디
                  </button>
                ))}
            </div>
          )}
          {phase === 'ready' || phase === 'recording' ? (
            <div className="hum-capture-status" role="status">
              <strong>
                {phase === 'ready'
                  ? countdown
                  : position === 0
                    ? '시작'
                    : mode === 'free'
                      ? '듣는 중'
                      : (position % grid.beats.length) + 1 + '박'}
              </strong>
              <small>
                {phase === 'ready'
                  ? '녹음 준비'
                  : mode === 'free'
                    ? `${position}초 · 자유 허밍`
                    : `${Math.floor(position / grid.beats.length) + 1} / ${count}마디 녹음 중`}
              </small>
            </div>
          ) : (
            <p role="status">
              {error ||
                (phase === 'connecting'
                  ? '마이크 연결 중…'
                  : result
                    ? '마디별로 들어보고 가져올 마디를 고르세요.'
                    : '음성은 이 기기에서 분석하고 저장하지 않아요.')}
            </p>
          )}
          {phase === 'recording' && mode === 'timed' && (
            <div className="hum-beats" aria-label="녹음 중인 박">
              {grid.beats.map((_, i) => (
                <span
                  key={i}
                  aria-current={position % grid.beats.length === i ? 'step' : undefined}
                >
                  {i + 1}박
                </span>
              ))}
            </div>
          )}
          {options.length > 0 && (
            <div className="hum-results" role="group" aria-label="가락을 배치할 박자와 빠르기">
              <div className="mc-chips">
                <button aria-pressed={result?.song === song} onClick={() => showFreeTake(song)}>
                  현재 곡 설정
                </button>
                {options.map((option) => (
                  <button
                    key={option.meter.signature}
                    aria-pressed={!!result && matchesSetup(result.song, option)}
                    onClick={() => {
                      const next = changeMeter(song, option.meter);
                      if (!next) {
                        setError('이 박자에는 곡의 기존 음을 모두 넣기 어려워요.');
                        return;
                      }
                      showFreeTake({ ...next, bpm: option.bpm });
                    }}
                  >
                    {option.meter.signature} · {option.bpm} BPM
                  </button>
                ))}
              </div>
              {result && result.song !== song && (
                <small>마디를 적용하면 이 박자와 빠르기가 곡 전체에 적용돼요.</small>
              )}
            </div>
          )}
          {result && (
            <div className="hum-results">
              {Array.from({ length: result.take.bars }, (_, index) => {
                const notes = hummedBarNotes(result.take, resultGrid.steps, index);
                const number = startBar + index + 1;
                const playing = transport.playingId === previewPrefix + index;
                return (
                  <div className="hum-bar" key={index}>
                    <label>
                      <input
                        type="checkbox"
                        checked={selected.includes(index)}
                        onChange={(event) =>
                          setSelected(
                            event.target.checked
                              ? [...selected, index]
                              : selected.filter((i) => i !== index),
                          )
                        }
                      />
                      {number}마디에 넣기
                    </label>
                    <small>{describeHummedBar(notes, resultGrid)}</small>
                    <button
                      className="secondary-button"
                      aria-label={number + '마디 허밍 ' + (playing ? '정지' : '듣기')}
                      disabled={!notes.length}
                      onClick={() => preview(index)}
                    >
                      {playing ? <Square size={14} /> : <Play size={14} />}
                      {playing ? '정지' : '미리 듣기'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {result && overwrites.length > 0 && (
            <p>{overwrites.join('·')}마디의 기존 멜로디를 바꿉니다.</p>
          )}
          {result && moreBars > 0 && <p>이 구간 끝에 {moreBars}마디를 추가합니다.</p>}
          {!busy && mode === 'free' && !startFreely && (
            <button
              className="mc-link"
              onClick={() => {
                stopPreview();
                setMode('timed');
                setTimedSetup(result?.song ?? null);
                if (result) setCount(result.take.bars);
                setResult(null);
                setSelected([]);
                setOptions([]);
                setError('');
                freeFrames.current = [];
              }}
            >
              박에 맞춰 녹음하기
            </button>
          )}
          <div className="modal-actions">
            <button className="secondary-button" onClick={close}>
              취소
            </button>
            {!busy && ((allowFree && !result) || mode === 'free') && (
              <button className="secondary-button" onClick={() => void listen('free')}>
                {mode === 'free' ? '다시 불러 보기' : '먼저 불러 보기'}
              </button>
            )}
            {phase === 'recording' && mode === 'free' && (
              <button className="primary-button" onClick={() => finishFree.current?.()}>
                마디 만들기
              </button>
            )}
            {!busy && mode === 'timed' && (
              <button
                className={result ? 'secondary-button' : 'primary-button'}
                onClick={() => void listen('timed')}
              >
                {result ? '다시 부르기' : '마이크 켜기'}
              </button>
            )}
            {result && (
              <button
                className="primary-button"
                disabled={!selected.length}
                onClick={() => {
                  const next = songWithBars(result, selected);
                  close();
                  apply(next, bar + Math.min(...selected));
                }}
              >
                {applyLabel}
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
