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
import { barGrid } from '../../music/meter';
import { barNotes, partBars, partStartBar, type Part } from '../../music/song';
import { Modal } from '../../shared/Modal';
import type { Editor } from './Composer';

type Props = Pick<Editor, 'song' | 'idx' | 'bar' | 'transport'> & {
  availableBars: number;
  simple?: boolean;
  apply: (part: Part, firstBar: number) => void;
  applySetup?: (setup: HummingSetup) => boolean;
};

const lengths = [1, 2, 4] as const;
const previewPrefix = 'hum-preview-';

export default function Hum({
  song,
  idx,
  bar,
  transport,
  availableBars,
  simple = false,
  apply,
  applySetup,
}: Props) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(1);
  const [mode, setMode] = useState<'timed' | 'free'>('timed');
  const [phase, setPhase] = useState<'idle' | 'connecting' | 'ready' | 'recording'>('idle');
  const [countdown, setCountdown] = useState(hummingCountInBeats);
  const [position, setPosition] = useState(0);
  const [result, setResult] = useState<HummedTake | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [setup, setSetup] = useState<ReturnType<typeof suggestHummingSetup>>(null);
  const [setupApplied, setSetupApplied] = useState(false);
  const release = useRef(() => {});
  const finishFree = useRef<(() => void) | null>(null);
  const request = useRef(0);
  const previewStarted = useRef(false);
  const { stop: stopPlayback } = transport;
  const grid = barGrid(song.meter);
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
    setSetup(null);
    setSetupApplied(false);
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

  async function listen(kind: typeof mode) {
    stopCapture();
    stopPreview();
    setResult(null);
    setSelected([]);
    setSetup(null);
    setSetupApplied(false);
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
      const millisecondsPerStep = stepSeconds(song) * 1000;
      const beatMs = grid.beats[0] * millisecondsPerStep;
      const analysisWindowMs = (frames.length / context.sampleRate) * 1000;
      const captureEnd = count * grid.steps * millisecondsPerStep;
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
          const suggestion = suggestHummingSetup(captured, song.bpm, song.meter);
          if (suggestion) setSetup(suggestion);
          else setError('박자를 판단할 가락이 들리지 않았어요. 다시 불러보세요.');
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
          const take = detectHummedTake(captured, millisecondsPerStep, grid.steps, count, simple);
          if (!take.notes.length) {
            setError('높이가 잘 들리지 않았어요. 마이크 가까이에서 다시 불러보세요.');
            return;
          }
          setResult(take);
          setSelected(
            Array.from({ length: take.bars }, (_, i) => i).filter(
              (i) => hummedBarNotes(take, grid.steps, i).length,
            ),
          );
          return;
        }
        sample(elapsed);
        const slot = hummingBeat(grid, elapsed / millisecondsPerStep, count);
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

  function preview(index: number) {
    if (!result) return;
    const id = previewPrefix + index;
    if (transport.playingId === id) {
      stopPreview();
      return;
    }
    const draft = { ...song, parts: [...song.parts] };
    draft.parts[idx] = insertHummedBars(part, song.meter, bar, result, [index]);
    const start = (startBar + index) * grid.steps;
    previewStarted.current = true;
    void transport.start(
      draft,
      { start, end: start + grid.steps, loop: false, solo: 'melody' },
      undefined,
      id,
    );
  }

  return (
    <>
      <button
        className="mc-link"
        onClick={() => {
          stopPlayback();
          setOpen(true);
        }}
      >
        <Mic size={15} />
        허밍으로 입력
      </button>
      {open && (
        <Modal title="허밍으로 가락 만들기" onClose={close}>
          <p>
            {mode === 'free' && busy
              ? '평소 속도로 자유롭게 흥얼거리고, 가락이 끝나면 ‘추천 보기’를 누르세요.'
              : `${startBar + 1}마디부터 입력해요. 화면의 박을 보며 가락을 부르면 음의 위치와 길이를 칸에 맞춰 가져와요.`}
          </p>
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
                  : setupApplied
                    ? '추천 설정을 적용했어요. 녹음을 시작해 보세요.'
                    : setup
                      ? '가락에 어울리는 박자와 길이 후보예요.'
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
          {setup && (
            <div className="hum-results">
              <small>
                {setup.clearPulse
                  ? '음을 낸 간격과 강세를 바탕으로 추정했어요.'
                  : '규칙적으로 짚을 박이 뚜렷하지 않아 지금 곡의 박자로 길이를 추정했어요.'}
              </small>
              {setup.options.map((option) => (
                <div className="hum-bar" key={option.meter.signature}>
                  <b>
                    {option.meter.signature} · {option.bars}마디
                  </b>
                  <small>{option.bpm} BPM</small>
                  <button
                    className="secondary-button"
                    aria-label={`${option.meter.signature}, ${option.bars}마디, ${option.bpm} BPM 설정 적용`}
                    disabled={option.bars > availableBars}
                    onClick={() => {
                      if (!applySetup?.(option)) {
                        setError(
                          '새 박자에 기존 음을 모두 넣기 어려워요. 현재 설정으로 녹음할 수 있어요.',
                        );
                        return;
                      }
                      setCount(option.bars);
                      setSetup(null);
                      setSetupApplied(true);
                      setError('');
                    }}
                  >
                    이 설정 적용
                  </button>
                </div>
              ))}
              <small>박자와 빠르기는 곡 전체에 적용돼요. 기존 음은 새 격자에 맞춰 옮겨져요.</small>
            </div>
          )}
          {result && (
            <div className="hum-results">
              {Array.from({ length: result.bars }, (_, index) => {
                const notes = hummedBarNotes(result, grid.steps, index);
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
                    <small>{describeHummedBar(notes, grid)}</small>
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
          <div className="modal-actions">
            <button className="secondary-button" onClick={close}>
              취소
            </button>
            {!busy && !result && applySetup && (
              <button className="secondary-button" onClick={() => void listen('free')}>
                먼저 불러 보기
              </button>
            )}
            {phase === 'recording' && mode === 'free' && (
              <button className="primary-button" onClick={() => finishFree.current?.()}>
                추천 보기
              </button>
            )}
            {!busy && (
              <button
                className={result ? 'secondary-button' : 'primary-button'}
                onClick={() => void listen('timed')}
              >
                {result ? '다시 부르기' : setup ? '현재 설정으로 녹음' : '마이크 켜기'}
              </button>
            )}
            {result && (
              <button
                className="primary-button"
                disabled={!selected.length}
                onClick={() => {
                  const next = insertHummedBars(part, song.meter, bar, result, selected);
                  close();
                  apply(next, bar + Math.min(...selected));
                }}
              >
                선택한 마디 적용
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
