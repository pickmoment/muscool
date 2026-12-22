import { useState } from 'react';
import { Delete, RotateCcw } from 'lucide-react';
import { pitchName, solfege } from '../../../music/pitches';
import { melodyStart } from '../../../music/starts';
import { type Instrument, voices } from '../../../music/instruments';
import { Launch, Tempo, type StartProps } from './Controls';

const white = [0, 2, 4, 5, 7, 9, 11, 12];
export default function MelodyStart({ transport, start }: StartProps) {
  const [octave, setOctave] = useState(4);
  const [instrument, setInstrument] = useState<Instrument>('upright');
  const [steps, setSteps] = useState<2 | 4>(4);
  const [bpm, setBpm] = useState(100);
  const [notes, setNotes] = useState<(number | null)[]>([]);
  const full = notes.length >= 16;
  const song = melodyStart(notes, steps, bpm, instrument);
  const audible = notes.some((n) => n !== null);
  const playing = transport.playingId === 'seed' ? Math.floor(transport.step / steps) : -1;
  function key(n: number, index: number, black = false) {
    const midi = 12 * (octave + 1) + n;
    return (
      <button
        key={midi}
        className={black ? 'seed-black' : 'seed-white'}
        style={black ? { left: index * 12.5 + '%' } : undefined}
        aria-label={pitchName(midi)}
        title={pitchName(midi)}
        data-playing={notes[playing] === midi}
        onClick={() => {
          transport.stop();
          transport.preview(midi, instrument);
          if (!full) setNotes([...notes, midi]);
        }}
      >
        {!black && (
          <>
            <b>{solfege[n % 12]}</b>
            <small>{pitchName(midi)}</small>
          </>
        )}
      </button>
    );
  }
  return (
    <div className="seed-controls" onChange={() => transport.stop()}>
      <div className="seed-line">
        <label>
          악기
          <select value={instrument} onChange={(e) => setInstrument(e.target.value as Instrument)}>
            {Object.entries(voices).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          음역
          <select value={octave} onChange={(e) => setOctave(+e.target.value)}>
            {[2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                C{n} – C{n + 1}
              </option>
            ))}
          </select>
        </label>
        <label>
          음 길이
          <select value={steps} onChange={(e) => setSteps(+e.target.value as 2 | 4)}>
            <option value={4}>4분음표</option>
            <option value={2}>8분음표</option>
          </select>
        </label>
      </div>
      <div className="seed-keys" role="group" aria-label="멜로디 건반">
        {white.map((n, i) => key(n, i))}
        {white.map((n, i) => [0, 2, 5, 7, 9].includes(n) && key(n + 1, i + 1, true))}
      </div>
      <div className="seed-track" aria-label="입력한 음">
        {Array.from({ length: 16 }, (_, i) => (
          <span
            key={i}
            className={
              i === playing ? 'now' : i === notes.length ? 'next' : i < notes.length ? 'filled' : ''
            }
          >
            {i >= notes.length ? '·' : notes[i] === null ? '쉼' : pitchName(notes[i])}
          </span>
        ))}
      </div>
      <div className="seed-line seed-edit">
        <small>{full ? '이어서 편집기에서 더 입력하세요.' : notes.length + ' / 16'}</small>
        <button
          disabled={full}
          onClick={() => {
            transport.stop();
            setNotes([...notes, null]);
          }}
        >
          쉼표
        </button>
        <button
          disabled={!notes.length}
          onClick={() => {
            transport.stop();
            setNotes(notes.slice(0, -1));
          }}
        >
          <Delete size={16} />한 음 지우기
        </button>
        <button
          title="모두 비우기"
          aria-label="모두 비우기"
          disabled={!notes.length}
          onClick={() => {
            transport.stop();
            setNotes([]);
          }}
        >
          <RotateCcw size={15} />
        </button>
      </div>
      <Tempo value={bpm} set={setBpm} />
      <Launch
        start={start}
        transport={transport}
        song={song}
        preview={audible ? song : undefined}
        label={audible ? '이 멜로디로 시작' : '피아노롤 열기'}
        tab="멜로디"
      />
    </div>
  );
}
