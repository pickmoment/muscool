import { useEffect, useId, useRef } from 'react';
import { Check, Layers, Play, Plus, RotateCw, Square, X } from 'lucide-react';
import { pitchName } from '../../music/pitches';
import { barNotes, drumOrder, type Part } from '../../music/song';
import type { BarLayer, NewBarCandidate, NewBarMethod, NewBarOptions } from '../../music/newBar';
import './new-bar.css';

type Props = {
  barNumber: number;
  options: NewBarOptions;
  onOptions: (value: NewBarOptions) => void;
  candidates: NewBarCandidate[];
  selected: number;
  onSelect: (index: number) => void;
  playing: boolean;
  hearing?: 'source' | 'candidate';
  onPlay: () => void;
  onInsert: (saveAll: boolean) => void;
  onClose: () => void;
};

const methods = {
  blank: '빈 마디',
  copy: '그대로 복제',
  parts: '파트 선택 복제',
  variation: '살짝 변형',
  continue: '이어가기',
  answer: '응답하기',
  ending: '마무리하기',
  random: '무작위 생성',
} satisfies Record<NewBarMethod, string>;

const layers = {
  melody: '멜로디',
  drums: '드럼',
  chords: '화음',
  bass: '베이스',
} satisfies Record<BarLayer, string>;

const layerEntries = Object.entries(layers) as [BarLayer, string][];
const methodEntries = Object.entries(methods) as [NewBarMethod, string][];
const generates = (method: NewBarMethod) =>
  method !== 'blank' && method !== 'copy' && method !== 'parts';

function BarSummary({ measure }: { measure: Part }) {
  const notes = barNotes(measure, 0);
  const pitches = notes.map(({ midi }) => midi);
  const chord = [measure.harmony.chords[0], measure.harmony.secondChords?.[0]]
    .filter(Boolean)
    .join(' → ');
  const writtenBass = measure.bassline?.filter((midi) => midi !== null) ?? [];
  const autoBass =
    !measure.bassline &&
    chord &&
    (measure.harmony.patterns?.[0]?.bass.length ?? measure.harmony.bass);
  const drumHits = drumOrder.reduce(
    (sum, drum) => sum + measure.drums[drum].filter(Boolean).length,
    0,
  );
  const summary = [
    pitches.length &&
      `멜로디 ${pitches.slice(0, 4).map(pitchName).join(' ')}${pitches.length > 4 ? ' …' : ''}`,
    chord && `화음 ${chord}`,
    drumHits && `드럼 ${drumHits}타`,
    writtenBass.length
      ? `베이스 ${pitchName(writtenBass[0])} · ${writtenBass.length}음`
      : autoBass && '자동 베이스',
  ].filter(Boolean);

  return <small className="mc-new-bar-summary">{summary.join(' / ') || '쉼'}</small>;
}

function BarSketch({ measure }: { measure: Part }) {
  const notes = barNotes(measure, 0);
  const steps = measure.melody.length;
  const pitches = notes.map(({ midi }) => midi);
  const low = Math.min(...pitches);
  const range = Math.max(4, Math.max(...pitches) - low);
  return (
    <span className="mc-new-bar-sketch" aria-hidden="true">
      <span className="mc-new-bar-notes">
        {notes.map(({ i, midi, from, to }) => (
          <span
            key={i}
            style={{
              left: `${(100 * from) / steps}%`,
              width: `${(100 * (to - from)) / steps}%`,
              bottom: `${4 + (16 * (midi - low)) / range}px`,
            }}
          />
        ))}
      </span>
      {drumOrder.map((drum) => (
        <span className="mc-new-bar-drum" key={drum}>
          {measure.drums[drum].map(
            (hit, step) =>
              hit && (
                <span
                  key={step}
                  style={{ left: `${(100 * step) / steps}%`, width: `${100 / steps}%` }}
                />
              ),
          )}
        </span>
      ))}
    </span>
  );
}

export default function NewBarPanel({
  barNumber,
  options,
  onOptions,
  candidates,
  selected,
  onSelect,
  playing,
  hearing,
  onPlay,
  onInsert,
  onClose,
}: Props) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const generation = generates(options.method);
  const parts = options.method === 'parts';
  const multiple = candidates.length > 1;
  const needsParts = parts && options.keep.length === 0;
  const canInsert = !!candidates[selected] && !needsParts;

  useEffect(() => heading.current?.focus(), []);

  function chooseMethod(method: NewBarMethod) {
    let { keep } = options;
    if (method === 'parts' && !keep.length) keep = ['drums'];
    if (generates(method) && keep.length === layerEntries.length) {
      keep = keep.filter((layer) => layer !== 'melody');
    }
    onOptions({ ...options, method, keep });
  }

  return (
    <section
      className="mc-new-bar"
      aria-labelledby={id + '-heading'}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="mc-new-bar-header">
        <div>
          <h3 id={id + '-heading'} ref={heading} tabIndex={-1}>
            새 마디 만들기
          </h3>
          <p>{barNumber}마디 바로 뒤에 추가</p>
        </div>
        <button type="button" className="mc-icon" onClick={onClose} aria-label="새 마디 패널 닫기">
          <X aria-hidden="true" size={18} />
        </button>
      </header>

      <fieldset className="mc-new-bar-methods" aria-label="만드는 방법">
        {methodEntries.map(([method, label]) => (
          <label className="mc-new-bar-choice" key={method}>
            <input
              type="radio"
              name={id + '-method'}
              checked={options.method === method}
              onChange={() => chooseMethod(method)}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>

      {(parts || generation) && (
        <div className="mc-new-bar-settings">
          <fieldset className="mc-new-bar-layers">
            <legend>{parts ? '복제할 파트' : '그대로 둘 파트'}</legend>
            <div>
              {layerEntries.map(([layer, label]) => {
                const kept = options.keep.includes(layer);
                return (
                  <label className="mc-new-bar-choice" key={layer}>
                    <input
                      type="checkbox"
                      checked={kept}
                      disabled={
                        generation && !kept && options.keep.length >= layerEntries.length - 1
                      }
                      onChange={() =>
                        onOptions({
                          ...options,
                          keep: kept
                            ? options.keep.filter((item) => item !== layer)
                            : [...options.keep, layer],
                        })
                      }
                    />
                    <span>{label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          {generation && (
            <label className="mc-new-bar-amount">
              <strong>변형 강도</strong>
              <input
                type="range"
                min={0}
                max={100}
                value={options.amount}
                onChange={(event) => onOptions({ ...options, amount: event.target.valueAsNumber })}
              />
              <span aria-hidden="true">{options.amount}%</span>
            </label>
          )}
        </div>
      )}

      <div className="mc-new-bar-audition">
        <button type="button" className="mc-btn" onClick={onPlay} disabled={!canInsert}>
          {playing ? (
            <Square size={14} aria-hidden="true" />
          ) : (
            <Play size={14} aria-hidden="true" />
          )}
          {playing ? '반복 듣기 정지' : '앞뒤 두 마디 반복 듣기'}
        </button>
        {generation && (
          <button
            type="button"
            className="mc-link"
            onClick={() => onOptions({ ...options, seed: options.seed + 1 })}
          >
            <RotateCw size={14} aria-hidden="true" /> 다시 생성
          </button>
        )}
      </div>

      {canInsert && (
        <div className="mc-new-bar-position">
          <span aria-current={playing && hearing === 'source' ? 'step' : undefined}>
            {barNumber}마디
          </span>
          <span aria-current={playing && hearing === 'candidate' ? 'step' : undefined}>
            {multiple ? '후보 ' + String.fromCharCode(65 + selected) : '새 마디'}
          </span>
        </div>
      )}
      {!needsParts && candidates.length > 0 && (
        <div
          className="mc-new-bar-candidates"
          data-multiple={multiple}
          style={{ gridTemplateColumns: `repeat(${candidates.length}, minmax(0, 1fr))` }}
          role="group"
          aria-label="새 마디 후보"
        >
          {candidates.map((candidate, index) => {
            const active = selected === index;
            return (
              <button
                type="button"
                className="mc-new-bar-candidate"
                key={index}
                onClick={() => onSelect(index)}
                aria-pressed={active}
                data-playing={active && playing}
              >
                <span className="mc-new-bar-candidate-title">
                  {multiple && (
                    <span className="mc-new-bar-letter">{String.fromCharCode(65 + index)}</span>
                  )}
                  <strong>{candidate.title}</strong>
                  {active ? (
                    <Check size={15} aria-hidden="true" />
                  ) : (
                    <Play size={14} aria-hidden="true" />
                  )}
                </span>
                <BarSketch measure={candidate.measure} />
                <BarSummary measure={candidate.measure} />
                <small className="mc-new-bar-reason">{candidate.reason}</small>
              </button>
            );
          })}
          {multiple && candidates[selected] && (
            <div className="mc-new-bar-details">
              <BarSummary measure={candidates[selected].measure} />
              <small className="mc-new-bar-reason">{candidates[selected].reason}</small>
            </div>
          )}
        </div>
      )}

      <footer className="mc-new-bar-actions">
        {needsParts && <small role="status">복제할 파트를 선택해 주세요.</small>}
        {multiple && (
          <button
            type="button"
            className="mc-btn"
            onClick={() => onInsert(true)}
            disabled={!canInsert}
          >
            <Layers size={15} aria-hidden="true" /> 한 마디에 버전 {candidates.length}개 저장
          </button>
        )}
        <button
          type="button"
          className="mc-primary"
          onClick={() => onInsert(false)}
          disabled={!canInsert}
        >
          <Plus size={16} aria-hidden="true" /> {multiple ? '선택한 마디 삽입' : '새 마디 삽입'}
        </button>
      </footer>
    </section>
  );
}
