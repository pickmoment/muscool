import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Play, Square, Undo2 } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import {
  motifAnswers,
  motifRhythms,
  motifScale,
  motifSong,
  type MotifAnswer,
  type MotifRhythm,
} from '../../music/motif';
import { pitchName, solfege } from '../../music/pitches';
import { songLength, type Song } from '../../music/song';
import { KeySelect } from './KeySelect';
import { Notes } from './Notes';
import './motif.css';

type Props = { transport: Transport; start: (song: Song) => void };

export default function MotifStart({ transport, start }: Props) {
  const [key, setKey] = useState({ tonic: 0, minor: false });
  const [degrees, setDegrees] = useState<number[]>([]);
  const [rhythm, setRhythm] = useState<MotifRhythm>('even');
  const [answer, setAnswer] = useState<MotifAnswer>('original');
  const { stop, preview, playingId, step } = transport;
  useEffect(() => () => stop(), [stop]);
  const scale = motifScale(key);
  const song = useMemo(
    () => (degrees.length >= 3 ? motifSong(degrees, key, rhythm, answer) : null),
    [degrees, key, rhythm, answer],
  );
  const playing = playingId === 'motif';

  return (
    <div className="mf-start">
      <div className="mf-settings">
        <label>
          조성
          <KeySelect
            {...key}
            change={(tonic, minor) => {
              stop();
              setKey({ tonic, minor });
            }}
          />
        </label>
        <label>
          리듬
          <select
            value={rhythm}
            onChange={(e) => {
              stop();
              setRhythm(e.target.value as MotifRhythm);
            }}
          >
            {Object.entries(motifRhythms).map(([id, pattern]) => (
              <option key={id} value={id}>
                {pattern.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mf-keys" role="group" aria-label="모티프 건반">
        {scale.slice(0, 8).map((midi, degree) => (
          <button
            key={degree}
            disabled={degrees.length === 5}
            aria-label={solfege[midi % 12] + ' ' + pitchName(midi) + ' 추가'}
            onClick={() => {
              stop();
              preview(midi, 'soft');
              setDegrees([...degrees, degree]);
            }}
          >
            {solfege[midi % 12]}
            <small>{pitchName(midi)}</small>
          </button>
        ))}
      </div>
      <div className="mf-selection">
        <span aria-live="polite">
          {degrees.length
            ? degrees.map((d) => pitchName(scale[d])).join(' · ')
            : '건반에서 음을 3~5개 골라 보세요.'}
        </span>
        <button
          aria-label="마지막 음 지우기"
          title="마지막 음 지우기"
          disabled={!degrees.length}
          onClick={() => {
            stop();
            setDegrees(degrees.slice(0, -1));
          }}
        >
          <Undo2 size={16} />
        </button>
      </div>
      <div className="mf-answers" role="group" aria-label="모티프 발전">
        {Object.entries(motifAnswers).map(([id, label]) => (
          <button
            key={id}
            aria-pressed={answer === id}
            onClick={() => {
              stop();
              setAnswer(id as MotifAnswer);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mf-line">
        {song ? (
          <>
            <Notes part={song.parts[0]} />
            {playing && step >= 0 && <i style={{ left: (step * 100) / songLength(song) + '%' }} />}
          </>
        ) : (
          <small>음을 {3 - degrees.length}개 더 고르면 가락을 들을 수 있어요.</small>
        )}
      </div>
      <div className="mf-actions">
        <button
          disabled={!song}
          onClick={() => {
            if (!song) return;
            if (playing) stop();
            else
              void transport.start(song, { start: 0, end: songLength(song) }, undefined, 'motif');
          }}
        >
          {playing ? <Square size={14} /> : <Play size={14} />}
          {playing ? '정지' : '듣기'}
        </button>
        <button
          disabled={!song}
          onClick={() => {
            if (song) {
              stop();
              start(song);
            }
          }}
        >
          {answer === 'original' ? '1마디' : '2마디'}로 시작 <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}
