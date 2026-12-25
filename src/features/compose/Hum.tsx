import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Play, Square } from 'lucide-react';
import { pitch, type PitchCorrection } from '../../audio/pitch';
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
  alignHummedTake,
  describeHummedBar,
  editHummedNote,
  hummedPhrases,
  hummedBarNotes,
  insertHummedBars,
  sliceHummedTake,
  type HummedRange,
  type HummedTake,
} from '../../music/humming';
import { barGrid, defaultMeter } from '../../music/meter';
import {
  barNotes,
  changeMeter,
  emptyPart,
  partBars,
  partStartBar,
  type Song,
} from '../../music/song';
import { pitchName, solfege } from '../../music/pitches';
import { Modal } from '../../shared/Modal';
import type { Editor } from './Composer';
import './hum.css';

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

const lengths = [1, 2, 4, 8, 16] as const;
const previewPrefix = 'hum-preview-';
const corrections = { preserve: '부른 음정 살리기', easy: '단순하게 부르기' } as const;
const edits = [
  ['down', '반음 내리기'],
  ['up', '반음 올리기'],
  ['earlier', '시작 한 칸 앞'],
  ['later', '시작 한 칸 뒤'],
  ['split', '둘로 나누기'],
  ['merge', '다음 음과 합치기'],
] as const;
type Recording = Record<PitchCorrection, HummedTake> & {
  song: Song;
  history: Record<PitchCorrection, HummedTake[]>;
};

function setupKey(song: Song) {
  const { signature, division } = song.meter ?? defaultMeter;
  return [signature, division, song.bpm].join('/');
}

function nonEmptyBars(take: HummedTake, size: number) {
  const indexes = new Set<number>();
  for (const note of take.notes) {
    for (let i = Math.floor(note.step / size); i * size < note.step + note.length; i++)
      indexes.add(i);
  }
  return Array.from(indexes);
}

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
  const [recording, setRecording] = useState<Recording | null>(null);
  const [correction, setCorrection] = useState<PitchCorrection>('preserve');
  const [range, setRange] = useState<HummedRange>({ from: 0, to: 1 });
  const [editing, setEditing] = useState<{ index: number; bar: number } | null>(null);
  const undo = recording?.history[correction] ?? [];
  const arrangements = useRef(new Map<string, Recording>());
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
  const resultGrid = barGrid(recording ? recording.song.meter : song.meter);
  const size = resultGrid.steps;
  const full = recording?.[correction];
  const result = useMemo(
    () =>
      recording && full ? { song: recording.song, take: sliceHummedTake(full, size, range) } : null,
    [recording, full, size, range],
  );
  const phrases = useMemo(() => (full ? hummedPhrases(full, size) : []), [full, size]);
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
    setRecording(null);
    arrangements.current.clear();
    setEditing(null);
    setCorrection('preserve');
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

  function selectRange(take: HummedTake, next: HummedRange, steps = size) {
    stopPreview();
    setEditing(null);
    setRange(next);
    setSelected(nonEmptyBars(sliceHummedTake(take, steps, next), steps));
  }

  function showTake(frames: HummingFrame[], target: Song, bars?: number) {
    const steps = barGrid(target.meter).steps;
    const ms = stepSeconds(target) * 1000;
    const take = detectHummedTake(frames, ms, steps, bars, simple);
    setEditing(null);
    if (!take.notes.length) {
      setRecording(null);
      setSelected([]);
      setError('높이가 잘 들리지 않았어요. 마이크 가까이에서 다시 불러보세요.');
      return;
    }
    setError('');
    const easy = simple ? take : detectHummedTake(frames, ms, steps, bars, false, 'easy');
    setRecording({ song: target, preserve: take, easy, history: { preserve: [], easy: [] } });
    selectRange(take, { from: 0, to: Math.min(take.bars, availableBars) }, steps);
  }

  function showFreeTake(target: Song) {
    stopPreview();
    if (recording) arrangements.current.set(setupKey(recording.song), recording);
    const cached = arrangements.current.get(setupKey(target));
    if (!cached) return showTake(freeFrames.current, target);
    setError('');
    setRecording(cached);
    const take = cached[correction];
    selectRange(
      take,
      { from: 0, to: Math.min(take.bars, availableBars) },
      barGrid(target.meter).steps,
    );
  }

  function alignFirstNote(firstStep: number) {
    if (!recording) return;
    const preserve = alignHummedTake(recording.preserve, size, firstStep);
    const easy = alignHummedTake(recording.easy, size, firstStep);
    const bars = Math.max(preserve.bars, easy.bars);
    const shifted = {
      song: recording.song,
      preserve: { ...preserve, bars },
      easy: { ...easy, bars },
      history: { preserve: [], easy: [] },
    };
    setRecording(shifted);
    selectRange(shifted[correction], { from: 0, to: Math.min(bars, availableBars) });
  }

  async function listen(kind: typeof mode) {
    stopCapture();
    stopPreview();
    setRecording(null);
    setCorrection('preserve');
    arrangements.current.clear();
    setEditing(null);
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
          // A new performance replaces the previous take, including cached edits.
          showTake(captured, song);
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
          showTake(captured, target, count);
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

  function preview(index: number | 'all' | 'loop') {
    if (!result || !full) return;
    const id = previewPrefix + index;
    if (transport.playingId === id) {
      stopPreview();
      return;
    }
    const take =
      index === 'all'
        ? full
        : index === 'loop'
          ? result.take
          : sliceHummedTake(result.take, size, { from: index, to: index + 1 });
    const { song: target } = result;
    // Audition in isolation, even when the take exceeds the remaining song length.
    const blank = emptyPart(target.parts[idx], take.bars, (target.meter ?? defaultMeter).division);
    const melody = insertHummedBars(blank, target.meter, 0, take, nonEmptyBars(take, size));
    previewStarted.current = true;
    void transport.start(
      { ...target, parts: [melody] },
      { start: 0, end: take.bars * size, loop: index === 'loop', solo: 'melody' },
      undefined,
      id,
    );
  }

  function updateTake(next: HummedTake, index: number, history: HummedTake[]) {
    if (!recording || !full) return;
    stopPreview();
    setRecording({
      ...recording,
      [correction]: next,
      history: { ...recording.history, [correction]: history },
    });
    const updated = next.notes[index];
    setEditing(
      updated ? { index, bar: Math.max(0, Math.floor(updated.step / size) - range.from) } : null,
    );
    if (updated) transport.preview(updated.midi, part.instrument);
    syncSelection(full, next);
  }

  function syncSelection(previous: HummedTake, next: HummedTake) {
    const before = nonEmptyBars(sliceHummedTake(previous, size, range), size);
    const after = nonEmptyBars(sliceHummedTake(next, size, range), size);
    // Preserve explicit choices when the contents of a bar didn't change from/to silence.
    setSelected((current) =>
      Array.from({ length: range.to - range.from }, (_, i) => i).filter((i) =>
        before.includes(i) === after.includes(i) ? current.includes(i) : after.includes(i),
      ),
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
        <Modal title="허밍으로 가락 만들기" onClose={close} className="hum-dialog">
          {!result && (
            <p>
              {mode === 'free' && busy
                ? '평소 속도로 흥얼거리고, 가락이 끝나면 ‘마디 만들기’를 누르세요.'
                : mode === 'free'
                  ? `첫 음을 기준으로 ${startBar + 1}마디부터 가락을 놓아요.`
                  : `${startBar + 1}마디부터 입력해요. 화면의 박을 보며 가락을 부르면 음의 위치와 길이를 칸에 맞춰 가져와요.`}
            </p>
          )}
          {mode === 'timed' && !result && (
            <div className="hum-length" role="group" aria-label="허밍 길이">
              {[...new Set([...lengths, count])]
                .sort((a, b) => a - b)
                .map((length) => (
                  <button
                    key={length}
                    aria-pressed={count === length}
                    disabled={busy || (simple && length !== 1)}
                    onClick={() => {
                      stopPreview();
                      setCount(length);
                      setRecording(null);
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
                    ? '내가 부른 가락과 비슷한가요?'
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
          {result && full && recording && (
            <div className="hum-review">
              <div className="hum-actions">
                {(['all', 'loop'] as const).map((id) => {
                  const playing = transport.playingId === previewPrefix + id;
                  const name = id === 'all' ? '전체 듣기' : '구절 반복';
                  return (
                    <button
                      key={id}
                      className={id === 'all' ? 'primary-button' : 'secondary-button'}
                      aria-pressed={playing}
                      disabled={id === 'loop' && !result.take.notes.length}
                      onClick={() => preview(id)}
                    >
                      {playing ? <Square size={14} /> : <Play size={14} />}
                      {name}
                      {playing ? ' 정지' : ''}
                    </button>
                  );
                })}
              </div>
              {!simple && (
                <div className="mc-chips" role="group" aria-label="음정 보정">
                  {(['preserve', 'easy'] as const).map((key) => (
                    <button
                      key={key}
                      aria-pressed={correction === key}
                      onClick={() => {
                        if (key === correction) return;
                        stopPreview();
                        syncSelection(full, recording[key]);
                        setEditing(null);
                        setCorrection(key);
                      }}
                    >
                      {corrections[key]}
                    </button>
                  ))}
                </div>
              )}
              {full.bars > 1 && (
                <div className="hum-range">
                  <small>
                    녹음 {full.bars}마디 중 {range.from + 1}~{range.to}마디를 곡의 {startBar + 1}
                    마디부터 넣어요.
                    {full.bars > availableBars &&
                      ` 최대 ${availableBars}마디까지 가져올 수 있어요.`}
                  </small>
                  <div className="hum-actions">
                    <label>
                      시작
                      <select
                        value={range.from}
                        onChange={(event) => {
                          const from = Number(event.target.value);
                          selectRange(full, {
                            from,
                            to: Math.min(
                              full.bars,
                              from + availableBars,
                              from + (range.to - range.from),
                            ),
                          });
                        }}
                      >
                        {Array.from({ length: full.bars }, (_, i) => (
                          <option key={i} value={i}>
                            {i + 1}마디
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      끝
                      <select
                        value={range.to}
                        onChange={(event) =>
                          selectRange(full, { ...range, to: Number(event.target.value) })
                        }
                      >
                        {Array.from(
                          { length: Math.min(availableBars, full.bars - range.from) },
                          (_, i) => (
                            <option key={i} value={range.from + i + 1}>
                              {range.from + i + 1}마디
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  </div>
                  {phrases.length > 0 && (
                    <div className="mc-chips" role="group" aria-label="추천 구절">
                      {phrases.map(({ from, to }) => {
                        const end = Math.min(to, from + availableBars);
                        return (
                          <button
                            key={from}
                            aria-pressed={range.from === from && range.to === end}
                            onClick={() => selectRange(full, { from, to: end })}
                          >
                            {from + 1}~{end}마디
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              {mode === 'free' && !simple && (
                <div className="hum-actions">
                  <label>
                    첫 음 위치
                    <select
                      value={full.notes[0].step}
                      onChange={(event) => alignFirstNote(Number(event.target.value))}
                    >
                      {Array.from({ length: size }, (_, i) => (
                        <option key={i} value={i}>
                          {i === 0 ? '첫 박에 시작' : `다음 첫 박 ${size - i}칸 전`}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              {!simple && (
                <small>음을 누르면 높이와 시작점을 바꾸거나 나누고 합칠 수 있어요.</small>
              )}
              {undo.length > 0 && (
                <button
                  className="mc-link"
                  onClick={() => {
                    updateTake(undo[undo.length - 1], editing?.index ?? 0, undo.slice(0, -1));
                  }}
                >
                  한 음 수정 되돌리기
                </button>
              )}
            </div>
          )}
          {options.length > 0 && (
            <div className="hum-results" role="group" aria-label="가락을 배치할 박자와 빠르기">
              <small>박자와 빠르기마다 수정한 음을 따로 유지해요.</small>
              <div className="mc-chips">
                <button
                  aria-pressed={result?.song === song}
                  onClick={() => result?.song !== song && showFreeTake(song)}
                >
                  현재 곡 설정
                </button>
                {options.map((option) => (
                  <button
                    key={option.meter.signature}
                    aria-pressed={!!result && matchesSetup(result.song, option)}
                    onClick={() => {
                      if (result && matchesSetup(result.song, option)) return;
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
          {result && full && (
            <div className="hum-results hum-bars">
              {Array.from({ length: result.take.bars }, (_, index) => {
                const notes = hummedBarNotes(result.take, resultGrid.steps, index);
                const number = startBar + index + 1;
                const playing = transport.playingId === previewPrefix + index;
                const first = (range.from + index) * size;
                const firstNote = full.notes.findIndex((note) => note.step + note.length > first);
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
                    {!simple && notes.length > 0 && (
                      <div
                        className="hum-notes mc-chips"
                        role="group"
                        aria-label={number + '마디 한 음 고치기'}
                      >
                        {notes.map((note, i) => {
                          const noteIndex = firstNote + i;
                          return (
                            <button
                              key={note.step}
                              aria-pressed={editing?.bar === index && editing.index === noteIndex}
                              aria-label={`${note.step + 1}칸 ${pitchName(note.midi)} 고치기`}
                              onClick={() => {
                                stopPreview();
                                setEditing({ index: noteIndex, bar: index });
                                transport.preview(note.midi, part.instrument);
                              }}
                            >
                              {solfege[note.midi % 12]} <small>{pitchName(note.midi)}</small>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {editing?.bar === index && (
                      <div className="hum-notes mc-chips" role="group" aria-label="선택한 음 수정">
                        {edits.map(([action, label]) => {
                          const next = editHummedNote(full, editing.index, action);
                          const original = full.notes[editing.index];
                          const moving = action === 'earlier' || action === 'later';
                          const pastRange =
                            action === 'merge' &&
                            full.notes[editing.index + 1]?.step >= range.to * size;
                          return (
                            <button
                              key={action}
                              disabled={
                                !next ||
                                pastRange ||
                                (moving &&
                                  (original.step < range.from * size ||
                                    next.notes[editing.index].step < range.from * size ||
                                    next.notes[editing.index].step >= range.to * size))
                              }
                              onClick={() => {
                                if (!next) return;
                                updateTake(next, editing.index, [...undo, full]);
                              }}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {result && overwrites.length > 0 && (
            <p>{overwrites.join('·')}마디의 기존 멜로디를 바꿉니다.</p>
          )}
          {result && moreBars > 0 && <p>이 구간 끝에 {moreBars}마디를 추가합니다.</p>}
          {result && mode === 'timed' && !simple && (
            <div className="hum-actions">
              <label>
                다시 부를 길이
                <select value={count} onChange={(event) => setCount(Number(event.target.value))}>
                  {[...new Set([...lengths, count])]
                    .sort((a, b) => a - b)
                    .map((length) => (
                      <option key={length} value={length}>
                        {length}마디
                      </option>
                    ))}
                </select>
              </label>
            </div>
          )}
          {!busy && mode === 'free' && !startFreely && (
            <button
              className="mc-link"
              onClick={() => {
                stopPreview();
                setMode('timed');
                setTimedSetup(result?.song ?? null);
                if (result) setCount(Math.min(16, result.take.bars));
                setRecording(null);
                arrangements.current.clear();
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
