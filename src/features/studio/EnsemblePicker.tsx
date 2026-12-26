import InstrumentOptions from '../../shared/InstrumentOptions';
import { Play, Square } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { useLatest } from '../compose/useLivePreview';
import type { Transport } from '../../audio/useTransport';
import type { Part, Song } from '../../music/song';
import InstrumentButton from './InstrumentButton';
import { examplePhrase, type InstrumentLayer } from './instrumentPreview';
import './ensemble.css';

type Props = {
  song: Song;
  bar?: number;
  part: Part;
  change: (patch: Partial<Part>) => void;
  transport: Transport;
  volume?: (layer: keyof Part['volumes'], label: string) => ReactNode;
};
const layers = [
  ['instrument', '멜로디', 'melody'],
  ['drums', '드럼', 'drums'],
  ['chordInstrument', '화음', 'chords'],
  ['bassInstrument', '베이스', 'bass'],
] as const;

export default function EnsemblePicker(props: Props) {
  const { part, change, transport, volume } = props;
  const example = useLatest(useMemo(() => examplePhrase(part), [part]));
  function listen(solo?: InstrumentLayer) {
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
  const combined = (
    <button
      className="ensemble-combined"
      type="button"
      onClick={() => listen()}
      aria-pressed={allPlaying}
    >
      {allPlaying ? <Square size={14} fill="currentColor" /> : <Play size={14} />}
      {allPlaying ? '예시 정지' : '세 악기 함께 듣기'}
    </button>
  );
  return (
    <div
      className="ensemble-picker"
      role="group"
      aria-label={volume ? '파트별 악기와 음량' : '파트별 악기 편성'}
    >
      <InstrumentButton {...props} />
      {volume && combined}
      {layers.map(([field, label, solo]) => {
        if (field === 'drums')
          return (
            volume && (
              <div key={field} className="ensemble-line">
                <div className="mix-drums">
                  <b>{label}</b>
                  <span>드럼 키트</span>
                </div>
                {volume(solo, label)}
              </div>
            )
          );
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
                <InstrumentOptions />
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
            {volume?.(solo, label)}
          </div>
        );
      })}
      {!volume && combined}
    </div>
  );
}
