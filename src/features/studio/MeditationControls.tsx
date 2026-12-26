import type { MeditationMix } from '../../music/song';
import './meditation.css';

export function MeditationControls({
  mix,
  change,
}: {
  mix: MeditationMix;
  change: (mix: MeditationMix) => void;
}) {
  return (
    <div className="meditation-mix">
      <label>
        자연음
        <select
          value={mix.nature}
          onChange={(e) => change({ ...mix, nature: e.target.value as MeditationMix['nature'] })}
        >
          <option value="none">없음</option>
          <option value="rain">빗소리</option>
          <option value="waves">파도 소리</option>
        </select>
      </label>
      {(['level', 'reverb'] as const).map((key) => {
        const label = key === 'level' ? '자연음 크기' : '잔향';
        const disabled = key === 'level' && mix.nature === 'none';
        return (
          <label key={key}>
            {label}
            <span>
              <input
                type="range"
                min={0}
                max={100}
                disabled={disabled}
                aria-label={label}
                value={mix[key]}
                onChange={(e) => change({ ...mix, [key]: +e.target.value })}
              />
              <b>{disabled ? '꺼짐' : mix[key] + '%'}</b>
            </span>
          </label>
        );
      })}
    </div>
  );
}
