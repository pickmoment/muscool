import { useState } from 'react';
import { ensembles, emptyStart, type Ensemble } from '../../../music/starts';
import EnsemblePicker from '../EnsemblePicker';
import { Bars, Launch, type StartProps } from './Controls';
export default function EnsembleStart({ start, transport }: StartProps) {
  const [bars, setBars] = useState(4);
  const [sound, setSound] = useState<Ensemble>(ensembles[0].instruments);
  const song = emptyStart(bars, '악기 편성 스케치', 96, sound);
  return (
    <div className="seed-controls">
      <div className="seed-line seed-options">
        {ensembles.map(({ name, instruments }) => (
          <button
            key={name}
            aria-pressed={sound === instruments}
            onClick={() => {
              transport.stop();
              setSound(instruments);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <EnsemblePicker
        part={song.parts[0]}
        transport={transport}
        change={(patch) => setSound({ ...sound, ...patch })}
      />
      <div className="seed-line">
        <Bars value={bars} set={setBars} />
        <small>예시 음표는 새 곡에 들어가지 않아요.</small>
      </div>
      <Launch start={start} song={song} transport={transport} label="이 편성으로 시작" />
    </div>
  );
}
