import { Play, Square } from 'lucide-react';
import { useMemo } from 'react';
import { useLatest } from '../compose/useLivePreview';
import type { Transport } from '../../audio/useTransport';
import { isRecording, voices, type Instrument } from '../../music/instruments';
import { newSong, type Part } from '../../music/song';
import './ensemble.css';

type Props = {
  part: Part;
  change: (patch: Partial<Part>) => void;
  transport: Transport;
};
const layers = [
  ['instrument', '멜로디', 'melody'],
  ['chordInstrument', '화음', 'chords'],
  ['bassInstrument', '베이스', 'bass'],
] as const;
const instruments = Object.keys(voices) as Instrument[];

// A disposable phrase lets a player choose a sound before entering any notes.
function audition(part: Part) {
  const song = newSong(-1, 1);
  const example = song.parts[0];
  example.instrument = part.instrument;
  example.chordInstrument = part.chordInstrument;
  example.bassInstrument = part.bassInstrument;
  song.bpm = 108;
  [60, 64, 67, 72].forEach((midi, i) => (example.melody[i * 4] = midi));
  example.harmony = { chords: ['C'], bass: true };
  return song;
}
export default function EnsemblePicker({ part, change, transport }: Props) {
  const example = useLatest(useMemo(() => audition(part), [part]));
  function listen(solo?: (typeof layers)[number][2]) {
    const id = 'ensemble-' + (solo ?? 'all');
    if (transport.playingId === id) return transport.stop();
    void transport.start(
      () => example.current,
      { start: 0, end: example.current.parts[0].melody.length, solo, loop: false, audition: true },
      undefined,
      id,
    );
  }
  const allPlaying = transport.playingId === 'ensemble-all';
  return (
    <div className="ensemble-picker" role="group" aria-label="파트별 악기 편성">
      {layers.map(([field, label, solo]) => {
        const playing = transport.playingId === 'ensemble-' + solo;
        return (
          <div className="ensemble-line" key={field}>
            <label>
              {label}
              <select
                aria-label={label + ' 악기'}
                value={part[field] ?? ''}
                onChange={(e) => {
                  change({ [field]: e.target.value || undefined });
                }}
              >
                {field !== 'instrument' && <option value="">기본 {label}</option>}
                {[true, false].map((recording) => (
                  <optgroup key={String(recording)} label={recording ? '녹음 악기' : '합성 악기'}>
                    {instruments
                      .filter((id) => isRecording(id) === recording)
                      .map((id) => (
                        <option key={id} value={id}>
                          {voices[id]}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <button
              type="button"
              aria-label={label + (playing ? ' 예시 정지' : ' 음색 듣기')}
              aria-pressed={playing}
              onClick={() => listen(solo)}
            >
              {playing ? <Square size={14} fill="currentColor" /> : <Play size={14} />}
            </button>
          </div>
        );
      })}
      <button
        className="ensemble-combined"
        type="button"
        onClick={() => listen()}
        aria-pressed={allPlaying}
      >
        {allPlaying ? <Square size={14} fill="currentColor" /> : <Play size={14} />}
        {allPlaying ? '예시 정지' : '세 악기 함께 듣기'}
      </button>
    </div>
  );
}
