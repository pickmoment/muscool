import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Archive, Check, Drum, FileMusic, Music2, Square } from 'lucide-react';
import { availableStems, exportStems, waveBytes, type Progress } from '../../audio/stemExport';
import type { StemId } from '../../audio/engine';
import type { PlaybackLevels } from '../../audio/playbackLevels';
import { defaultMeter } from '../../music/meter';
import { songBars, songDuration, type Song } from '../../music/song';
import { download } from '../../shared/files';
import './stem-export.css';

type Props = { song: Song; levels: PlaybackLevels; close: () => void };
type Result = { size: number; warnings: string[] };
const size = (bytes: number) => (bytes / 1_000_000).toFixed(1) + ' MB';
const isDrum = (id: StemId) => id === 'kick' || id === 'snare' || id === 'hat' || id === 'drums';
export default function StemExport({ song, levels, close }: Props) {
  const [split, setSplit] = useState(false);
  const [skip, setSkip] = useState<StemId[]>([]);
  const [mix, setMix] = useState(false);
  const [midi, setMidi] = useState(false);
  const [progress, report] = useState<Progress | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result>();
  const job = useRef<AbortController | null>(null);
  useLayoutEffect(
    () => () => {
      job.current?.abort();
      job.current = null;
    },
    [],
  );
  const rows = useMemo(() => availableStems(song, levels, split), [song, levels, split]);
  const chosen = rows.filter((s) => !skip.includes(s.id));
  const everything = chosen.length === rows.length;
  const count = chosen.length + Number(mix);
  const bytes = waveBytes(song, count);
  const busy = !!progress;
  const filename = song.name + '-stems.zip';
  function reset() {
    setError('');
    setResult(undefined);
  }
  function changeSplit(value: boolean) {
    const ids: StemId[] = skip.filter((id) => !isDrum(id));
    if (!chosen.some((s) => isDrum(s.id))) ids.push('drums', 'kick', 'snare', 'hat');
    setSkip(ids);
    setSplit(value);
  }
  async function start() {
    if (!chosen.length || job.current) return;
    reset();
    const controller = new AbortController();
    job.current = controller;
    try {
      const { blob, warnings } = await exportStems(
        song,
        levels,
        chosen,
        { mix, midi },
        controller.signal,
        report,
      );
      if (controller.signal.aborted) return;
      download(blob, filename);
      setResult({ size: blob.size, warnings });
    } catch {
      if (!controller.signal.aborted)
        setError('저장할 파일을 만들지 못했어요. 선택한 파트 수를 줄여 다시 시도해 주세요.');
    } finally {
      if (job.current === controller) {
        job.current = null;
        report(null);
      }
    }
  }
  return (
    <div className="stem-body">
      <div className="stem-info">
        <b>{song.name}</b>
        <span>
          {songBars(song)}마디 · {song.bpm} BPM · {(song.meter ?? defaultMeter).signature} ·{' '}
          {songDuration(song)}
        </span>
      </div>
      <p>
        연주되는 파트만 표시합니다. 각 WAV의 시작점과 길이가 같아 DAW의 첫 마디에 함께 놓을 수
        있어요.
      </p>
      {!rows.length ? (
        <p className="stem-empty" role="status">
          들리는 파트가 없어요. 음표와 음량, 텍스처의 쉼 설정을 확인해 주세요.
        </p>
      ) : (
        <>
          <fieldset disabled={busy} onChange={reset}>
            <div className="stem-row">
              <b>
                저장할 파트 {chosen.length}/{rows.length}
              </b>
              <button
                onClick={() => {
                  reset();
                  setSkip(everything ? rows.map((s) => s.id) : []);
                }}
              >
                {everything ? '전체 해제' : '전체 선택'}
              </button>
              {rows.some((s) => isDrum(s.id)) && (
                <label>
                  <input
                    type="checkbox"
                    checked={split}
                    onChange={(e) => changeSplit(e.target.checked)}
                  />
                  드럼 개별 분리
                </label>
              )}
            </div>
            <div className="stem-list">
              {rows.map((row) => {
                const picked = !skip.includes(row.id);
                const Icon = isDrum(row.id)
                  ? Drum
                  : row.id.startsWith('layer')
                    ? FileMusic
                    : Music2;
                return (
                  <label key={row.id} data-selected={picked}>
                    <input
                      type="checkbox"
                      aria-label={row.title}
                      checked={picked}
                      onChange={() =>
                        setSkip(picked ? [...skip, row.id] : skip.filter((id) => id !== row.id))
                      }
                    />
                    <Icon size={16} />
                    <span>
                      <b>{row.title}</b>
                      <small title={row.instruments.join(', ')}>
                        {isDrum(row.id) && row.id !== 'drums'
                          ? row.filename
                          : row.instruments.join(', ')}
                      </small>
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="stem-options">
              <label>
                <input type="checkbox" checked={mix} onChange={(e) => setMix(e.target.checked)} />
                비교용 전체 믹스 WAV
              </label>
              <label>
                <input type="checkbox" checked={midi} onChange={(e) => setMidi(e.target.checked)} />
                곡 전체 트랙 분리 MIDI
              </label>
            </div>
          </fieldset>
          <p className="stem-note">
            44.1 kHz · 16비트 스테레오 · 잔향 1초 포함
            <br />
            추가 악기는 번호별로 묶어요. 각 파일에 음량 제한이 따로 적용돼 합친 소리가 전체 믹스와
            다를 수 있어요.
          </p>
          {bytes > 250_000_000 && (
            <p className="stem-warning">
              용량이 큰 곡이에요. 메모리가 부족하면 파트를 나눠서 저장하세요.
            </p>
          )}
        </>
      )}
      <div className="stem-bottom">
        {error && (
          <p role="alert" className="stem-warning">
            {error}
          </p>
        )}
        {result && (
          <div role="status" className="stem-result">
            <b>
              <Check size={15} /> 다운로드 요청 완료 · {size(result.size)}
            </b>
            {result.warnings.map((w) => (
              <p className="stem-warning" key={w}>
                {w}
              </p>
            ))}
          </div>
        )}
        {progress && (
          <div role="status" className="stem-progress">
            <span>
              {progress.label} · {progress.done + 1}/{progress.total}
            </span>
            <progress max={progress.total} value={progress.done} />
          </div>
        )}
        <div className="stem-actions">
          {!!rows.length && (
            <b>{chosen.length ? 'WAV ' + count + '개 · 약 ' + size(bytes) : '파트를 선택하세요'}</b>
          )}
          <button
            className="secondary-button"
            onClick={() => {
              job.current?.abort();
              close();
            }}
          >
            {busy ? (
              <>
                <Square size={12} />
                중단
              </>
            ) : (
              '닫기'
            )}
          </button>
          {!!rows.length && (
            <button
              className="primary-button"
              disabled={busy || !chosen.length}
              onClick={() => void start()}
            >
              <Archive size={16} />
              {busy ? '만드는 중…' : 'ZIP 저장'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
