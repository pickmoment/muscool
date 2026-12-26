import { useState } from 'react';
import { AudioLines, Drum } from 'lucide-react';
import { default808, kits, setHat, type Kit } from '../../music/hiphop';
import { barGrid } from '../../music/meter';
import { applyMeasureCandidate } from '../../music/measure';
import { patterns, patternHits } from '../../music/sectionRhythm/patterns';
import type { Editor } from './Composer';
import './hiphop.css';

type Controls = Pick<Editor, 'part' | 'edit' | 'bar'>;
const grooves = patterns.filter((p) => p.genre === '힙합');

// Commit a pointer drag as one undoable edit. Keyboard changes apply immediately.
function Dial({
  label,
  value,
  min = 0,
  max,
  step,
  unit,
  change,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  step: number;
  unit: string;
  change: (n: number) => void;
}) {
  const [draft, setDraft] = useState<number>();
  const display = draft ?? value;
  return (
    <label className="beat-dial">
      <span>{label}</span>
      <output>
        {display}
        {unit}
      </output>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={display + unit}
        min={min}
        max={max}
        step={step}
        value={display}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDraft(value);
        }}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          if (draft === undefined) change(n);
          else setDraft(n);
        }}
        onLostPointerCapture={() => {
          if (draft !== undefined && draft !== value) change(draft);
          setDraft(undefined);
        }}
      />
    </label>
  );
}

export function SubControls({ part, edit, bar, follow }: Controls & { follow?: () => void }) {
  const settings = part.bass808 ?? default808;
  if (part.bassInstrument !== 'bass808')
    return (
      <div className="mc-chips">
        <button
          onClick={() =>
            edit((p) => {
              p.bassInstrument = 'bass808';
            }, bar)
          }
        >
          <AudioLines size={16} />이 구간에 808 베이스 사용
        </button>
      </div>
    );
  const adjust = (key: keyof typeof default808) => (n: number) =>
    edit((p) => {
      p.bass808 = { ...settings, [key]: n };
    });
  return (
    <section className="beat-panel" aria-label="808 베이스 설정">
      <div className="beat-row">
        <strong>
          <AudioLines size={16} />
          808 베이스
        </strong>
        <small>구간 전체</small>
        <button
          className="mc-link"
          onClick={() =>
            edit((p) => {
              delete p.bass808;
            })
          }
        >
          기본값으로
        </button>
      </div>
      <div className="beat-knobs">
        <Dial
          label="글라이드"
          value={settings.glide}
          max={300}
          step={10}
          unit="ms"
          change={adjust('glide')}
        />
        <Dial
          label="감쇠"
          value={settings.decay}
          min={200}
          max={3000}
          step={50}
          unit="ms"
          change={adjust('decay')}
        />
        <Dial
          label="드라이브"
          value={settings.drive}
          max={100}
          step={5}
          unit="%"
          change={adjust('drive')}
        />
      </div>
      <div className="beat-row">
        <button className="mc-btn" disabled={!follow} onClick={follow}>
          이 마디 킥에 맞춰 입력
        </button>
        <small>
          {follow
            ? '선택한 음으로 이 마디의 베이스를 바꿔요.'
            : '드럼에 킥을 찍으면 그 자리에 베이스를 넣을 수 있어요.'}
        </small>
      </div>
    </section>
  );
}

export function DrumMachine({
  part,
  edit,
  bar,
  grid,
  roll,
  select,
}: Controls & {
  grid: ReturnType<typeof barGrid>;
  roll: number;
  select: (n: number) => void;
}) {
  return (
    <section className="beat-panel" aria-label="힙합 드럼 머신">
      <div className="beat-row">
        <strong>
          <Drum size={16} />
          힙합 드럼 머신
        </strong>
        <label>
          구간 키트{' '}
          <select
            value={part.drumKit ?? 'classic'}
            onChange={(e) =>
              edit((p) => {
                p.drumKit = e.target.value as Kit;
              }, bar)
            }
          >
            {Object.entries(kits).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <Dial
          label="구간 스윙"
          value={part.swing ?? 0}
          max={100}
          step={5}
          unit="%"
          change={(n) =>
            edit((p) => {
              p.swing = n;
            })
          }
        />
      </div>
      <div className="beat-row">
        <div className="beat-picker">
          <span>이 마디 교체</span>
          <div className="mc-chips">
            {grooves.map((pattern) => (
              <button
                key={pattern.id}
                title={pattern.description}
                onClick={() => {
                  const hits = patternHits(pattern, grid);
                  edit((p) => {
                    applyMeasureCandidate(p, bar, {
                      element: '리듬',
                      hits,
                      title: pattern.name,
                      reason: pattern.description,
                    });
                    if (pattern.id === 'hiphop-trap') {
                      const last = hits.hat.at(-1);
                      if (last !== undefined) setHat(p, bar * grid.steps + last, 3);
                    }
                  }, bar);
                }}
              >
                {pattern.name}
              </button>
            ))}
          </div>
        </div>
        <div className="beat-picker">
          <span>하이햇 롤</span>
          <div className="mc-chips" role="group" aria-label="한 칸의 하이햇 타수">
            {[1, 2, 3, 4].map((n) => (
              <button key={n} aria-pressed={roll === n} onClick={() => select(n)}>
                {n}타
              </button>
            ))}
          </div>
        </div>
      </div>
      <small>
        타수를 고르고 칫 줄에 찍으세요. 같은 타수로 다시 누르면 지워져요. 스윙은 드럼과 808에 함께
        적용돼요.
      </small>
    </section>
  );
}
