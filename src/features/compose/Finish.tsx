import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  Archive,
  AudioLines,
  CirclePlay,
  Download,
  Music2,
  SlidersHorizontal,
} from 'lucide-react';
import { partLabel, partRange, songDuration, type Part } from '../../music/song';
import { renderMidi, renderMultitrackMidi } from '../../audio/midi';
import OrchestraButton from './OrchestraButton';
import { renderWav } from '../../audio/engine';
import { backup, download } from '../../shared/files';
import { Modal } from '../../shared/Modal';
import Cover from './Cover';
import EnsemblePicker from '../studio/EnsemblePicker';
import Dynamics from './Dynamics';
import type { Editor } from './Composer';
import './finish.css';

const StemExport = lazy(() => import('./StemExport'));
const channels = ['melody', 'drums', 'chords', 'bass'] as const;

function sameMix(a: Part, b: Part) {
  return (
    a.instrument === b.instrument &&
    a.chordInstrument === b.chordInstrument &&
    a.bassInstrument === b.bassInstrument &&
    channels.every((id) => a.volumes[id] === b.volumes[id])
  );
}

export default function Finish(
  editor: Editor & {
    history: () => void;
    select: (part: number) => void;
    study: boolean;
    setVolume: (layer: keyof Part['volumes'], volume: number) => void;
  },
) {
  const { song, part, idx, change, edit, history, notify, transport, setVolume, select, study } =
    editor;
  const count = song.parts.filter((p) => !sameMix(p, part)).length;
  function applyMix() {
    change({
      ...song,
      parts: song.parts.map((p) =>
        sameMix(p, part)
          ? p
          : {
              ...p,
              instrument: part.instrument,
              chordInstrument: part.chordInstrument,
              bassInstrument: part.bassInstrument,
              volumes: { ...part.volumes },
            },
      ),
    });
    notify(count + '개 구간의 기본 파트 음색과 음량을 바꿨어요.');
  }
  const [busy, setBusy] = useState(false);
  const [stems, setStems] = useState(false);
  const closeStems = () => setStems(false);
  const wav = async () => {
    setBusy(true);
    try {
      download(await renderWav(song, false, transport.levels), song.name + '.wav');
    } catch {
      notify('WAV를 만들지 못했어요. 브라우저 메모리를 확인해 주세요.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mix-board">
      <section className="mix-section" aria-label="선택 구간 믹스">
        <div className="mix-heading">
          <h3>
            <SlidersHorizontal size={17} /> 구간 믹스
          </h3>
          {study ? (
            <b>
              {partRange(song, idx)} · {partLabel(part)}
            </b>
          ) : (
            <select aria-label="믹스 구간" value={idx} onChange={(e) => select(+e.target.value)}>
              {song.parts.map((p, i) => (
                <option key={i} value={i}>
                  {partRange(song, i)} · {partLabel(p)}
                </option>
              ))}
            </select>
          )}
        </div>
        {study && (
          <label className="mc-slider">
            전체 빠르기
            <input
              type="range"
              min={50}
              max={220}
              value={song.bpm}
              onChange={(e) => change({ ...song, bpm: +e.target.value })}
            />
            <b>{song.bpm} BPM</b>
          </label>
        )}
        <EnsemblePicker
          song={song}
          bar={editor.bar}
          part={part}
          transport={transport}
          change={(patch) => edit((p) => Object.assign(p, patch))}
          volume={(id, label) => (
            <VolumeSlider
              key={`${idx}-${id}`}
              label={label}
              value={part.volumes[id]}
              preview={(volume) => transport.setSectionVolume(idx, id, volume)}
              commit={(volume) => setVolume(id, volume)}
            />
          )}
        />
        <div className="mix-actions">
          <Dynamics editor={editor} />
          <OrchestraButton editor={editor} arranged />
          <button className="mc-btn" onClick={history}>
            <CirclePlay size={15} />
            버전 비교
          </button>
        </div>
        {song.parts.length > 1 && (
          <div className="mix-copy">
            <span>기본 파트의 음색과 음량</span>
            <button className="mc-btn" disabled={!count} onClick={applyMix}>
              {count ? '전체에 적용 · ' + count + '개 구간 변경' : '모든 구간이 같아요'}
            </button>
          </div>
        )}
        {song.finished && (
          <div className="mc-graduate">
            {!editor.free && (
              <p>
                방금 만든 곡에서 가장 좋아하는 한 마디를 떠올려 보세요. 빈 곡에서 그 리듬을 먼저
                놓고 다른 음으로 답해 보세요.
              </p>
            )}
            <a className="mc-link" href="#make">
              새 곡 시작하기 <ArrowRight size={15} />
            </a>
          </div>
        )}
      </section>
      <section className="mix-export" id="mix-export" tabIndex={-1} aria-label="전체 곡 내보내기">
        <div className="mix-heading">
          <Cover mood={song.mood} />
          <div>
            <h3>전체 곡 내보내기</h3>
            <small>
              {song.name} · {songDuration(song)}
            </small>
          </div>
        </div>
        <div className="mix-formats">
          <div>
            <button onClick={() => void wav()} disabled={busy || stems}>
              <AudioLines size={17} />
              <span role="status">{busy ? 'WAV 만드는 중…' : '감상용 WAV'}</span>
              <Download size={15} />
            </button>
            <button
              disabled={busy || stems}
              aria-haspopup="dialog"
              onClick={() => {
                transport.stop();
                setStems(true);
              }}
            >
              파트별 WAV
            </button>
          </div>
          <div>
            <button onClick={() => download(renderMidi(song), song.name + '.mid')}>
              <Music2 size={17} />
              편집용 MIDI
              <Download size={15} />
            </button>
            <button onClick={() => download(renderMultitrackMidi(song), song.name + '-tracks.mid')}>
              트랙 분리 MIDI
            </button>
          </div>
          <div>
            <button onClick={() => backup(song)}>
              <Archive size={17} />
              백업용 작업 파일
              <Download size={15} />
            </button>
          </div>
        </div>
        {!editor.free && (
          <p>
            다른 프로그램에서 파트별 소리를 섞으려면 파트별 WAV를, 음표를 고치려면 트랙 분리 MIDI를
            선택하세요.
          </p>
        )}
      </section>
      {stems && (
        <Modal className="stem-modal" title="파트별 WAV 내보내기" onClose={closeStems}>
          <Suspense fallback={<p role="status">연주되는 파트를 확인하고 있어요…</p>}>
            <StemExport song={song} levels={transport.levels} close={closeStems} />
          </Suspense>
        </Modal>
      )}
    </div>
  );
}

const sliderKeys = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowDown',
  'ArrowUp',
  'PageDown',
  'PageUp',
  'Home',
  'End',
];

function VolumeSlider({
  label,
  value,
  preview,
  commit,
}: {
  label: string;
  value: number;
  preview: (volume: number) => void;
  commit: (volume: number) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<number | null>(null);
  const pending = useRef<number | null>(null);
  const keyboard = useRef(false);
  const percent = draft ?? Math.round(value * 100);

  function saveDraft() {
    if (pending.current === null) return;
    const next = pending.current;
    pending.current = null;
    setDraft(null);
    commit(next / 100);
  }

  useEffect(() => {
    const element = input.current;
    const finishPointer = () => {
      if (!keyboard.current) saveDraft();
    };
    element?.addEventListener('change', finishPointer);
    return () => element?.removeEventListener('change', finishPointer);
  });

  return (
    <label className="mix-volume">
      <input
        ref={input}
        type="range"
        aria-label={label + ' 음량'}
        aria-valuetext={percent ? percent + '%' : '0% · 음소거'}
        min={0}
        max={100}
        value={percent}
        onInput={(event) => {
          const next = event.currentTarget.valueAsNumber;
          pending.current = next;
          setDraft(next);
          preview(next / 100);
        }}
        onKeyDown={(event) => {
          if (sliderKeys.includes(event.key)) keyboard.current = true;
        }}
        onKeyUp={(event) => {
          if (!sliderKeys.includes(event.key)) return;
          keyboard.current = false;
          saveDraft();
        }}
        onBlur={() => {
          keyboard.current = false;
          saveDraft();
        }}
      />
      <b data-muted={!percent}>{percent}%</b>
    </label>
  );
}
