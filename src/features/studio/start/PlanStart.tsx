import { useMemo, useState } from 'react';
import { forms, restyle, type FormId } from '../../../music/forms';
import { backingStyles, type BackingStyleId } from '../../../music/backing';
import { energyStart, formStart } from '../../../music/starts';
import { songBars } from '../../../music/song';
import { Bars, Launch, Tempo, type StartProps } from './Controls';
const curves = [
  { name: '점점 고조', values: [30, 50, 70, 100] },
  { name: '절정과 여운', values: [30, 68, 100, 45] },
  { name: '두 번 고조', values: [50, 90, 40, 100] },
];
export default function PlanStart({
  transport,
  start,
  energy = false,
}: StartProps & { energy?: boolean }) {
  const [form, setForm] = useState<FormId>('ternary');
  const [bpm, setBpm] = useState(100);
  const [bars, setBars] = useState(4);
  const [levels, setLevels] = useState(curves[1].values);
  const [style, setStyle] = useState<BackingStyleId | ''>('');
  const layout = useMemo(
    () => (energy ? energyStart(levels, bars, bpm) : formStart(form, bars, bpm)),
    [energy, levels, bars, bpm, form],
  );
  const song = useMemo(() => (style ? restyle(layout, style) : layout), [style, layout]);
  const canPreview = style && song.parts.some((p) => (p.energy ?? 100) >= 25);
  return (
    <div className="seed-controls" onChange={() => transport.stop()}>
      {energy ? (
        <>
          <div className="seed-line seed-options">
            {curves.map((c) => (
              <button
                key={c.name}
                aria-pressed={levels.join() === c.values.join()}
                onClick={() => {
                  transport.stop();
                  setLevels(c.values);
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
          <div className="seed-energy">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline
                points={levels
                  .map((n, i) => [((i + 0.5) * 100) / levels.length, 100 - n].join(','))
                  .join(' ')}
                fill="none"
                stroke="#3e7750"
                strokeWidth={2.5}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {levels.map((value, i) => (
              <label key={i}>
                <b>{value}%</b>
                <input
                  aria-label={i + 1 + '구간 에너지'}
                  type="range"
                  min={0}
                  max={100}
                  value={value}
                  onChange={(e) => setLevels(levels.map((v, j) => (j === i ? +e.target.value : v)))}
                />
                <small>{i + 1}구간</small>
              </label>
            ))}
          </div>
          <div className="seed-line seed-edit">
            <small>{songBars(song)}마디</small>
            <button
              disabled={levels.length <= 2}
              onClick={() => {
                transport.stop();
                setLevels(levels.slice(0, -1));
              }}
            >
              구간 빼기
            </button>
            <button
              disabled={levels.length >= 6}
              onClick={() => {
                transport.stop();
                setLevels([...levels, 60]);
              }}
            >
              구간 추가
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="seed-formats">
            {Object.entries(forms).map(([id, f]) => (
              <button
                key={id}
                aria-pressed={form === id}
                onClick={() => {
                  transport.stop();
                  setForm(id as FormId);
                }}
              >
                {f.title}
              </button>
            ))}
          </div>
          <div className="seed-shape">
            {layout.parts.map((p, i) => (
              <div data-tone={p.theme} key={i}>
                <b>{p.label}</b>
                <small>{bars}마디</small>
              </div>
            ))}
          </div>
          <small>
            {forms[form].sequence}　·　총 {songBars(song)}마디
          </small>
        </>
      )}
      <div className="seed-line">
        <Bars value={bars} set={setBars} title="구간 길이" />
        <label>
          반주 선택
          <select value={style} onChange={(e) => setStyle(e.target.value as BackingStyleId | '')}>
            <option value="">반주 없이 시작</option>
            {Object.entries(backingStyles).map(([id, p]) => (
              <option value={id} key={id}>
                {p.genre} · {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Tempo value={bpm} set={setBpm} />
      {style && !canPreview && (
        <small>반주를 들으려면 한 구간의 에너지를 25% 이상으로 올리세요.</small>
      )}
      <Launch
        song={song}
        transport={transport}
        start={start}
        preview={canPreview ? song : undefined}
        label="곡 구성 열기"
      />
    </div>
  );
}
