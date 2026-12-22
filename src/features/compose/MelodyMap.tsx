import { memo, useEffect, useMemo, useRef } from 'react';
import { LockKeyhole, Mountain, ShieldCheck } from 'lucide-react';
import { pitchName } from '../../music/pitches';
import type { Bar } from '../../music/sectionMelody/types';
import { barNotes, partBars, partBarSteps, type Part } from '../../music/song';
import './melody-map.css';

type Props = {
  part: Part;
  draft: Part;
  bars: Bar[];
  first: number;
  active: number;
  original: boolean;
  locked: number[];
  protectedBars: number[];
  changed: boolean[];
  peak: number | null;
  toggle: (bar: number) => void;
};
type Notes = ReturnType<typeof barNotes>;

// Use a single pitch scale for the two takes across the whole section.
function compare(part: Part, draft: Part) {
  const rows = Array.from({ length: partBars(part) }, (_, i) => ({
    before: barNotes(part, i),
    after: barNotes(draft, i),
  }));
  const pitches = [...part.melody, ...draft.melody].filter((n) => n !== null);
  const low = pitches.length ? Math.min(...pitches) : 60;
  const high = pitches.length ? Math.max(...pitches) : 60;
  return {
    rows,
    middle: (low + high) / 2,
    span: Math.max(12, high - low),
    steps: partBarSteps(part),
  };
}

function summarize(notes: Notes) {
  if (!notes.length) return '쉼';
  const start = notes
    .slice(0, 6)
    .map((n) => pitchName(n.midi))
    .join(' ');
  return notes.length > 6 ? start + ' 외 ' + (notes.length - 6) + '음' : start;
}

const Strips = memo(function Strips({
  view,
  index,
}: {
  view: ReturnType<typeof compare>;
  index: number;
}) {
  const { rows, middle, span, steps } = view;
  const { before, after } = rows[index];
  return (
    <svg
      className="melody-strips"
      viewBox="0 0 100 48"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d="M0 24H100" stroke="currentColor" opacity=".16" />
      {[before, after].map((notes, take) => (
        <g
          key={take}
          transform={`translate(0 ${take * 24})`}
          className={take ? 'mm-after' : 'mm-before'}
        >
          {!notes.length && <path d="M44 12H56" stroke="currentColor" strokeWidth="1.5" />}
          {notes.map(({ from, to, midi }) => (
            <rect
              key={from}
              x={(from * 100) / steps}
              y={10 + ((middle - midi) * 18) / span}
              width={Math.max(1, ((to - from) * 100) / steps - 1)}
              height={4}
              rx={1.4}
              fill="currentColor"
            />
          ))}
        </g>
      ))}
    </svg>
  );
});

export default function MelodyMap({
  part,
  draft,
  bars,
  first,
  active,
  original,
  locked,
  protectedBars,
  changed,
  peak,
  toggle,
}: Props) {
  const view = useMemo(() => compare(part, draft), [part, draft]);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const track = strip.current;
    const cell = track?.children[active] as HTMLElement | undefined;
    if (!track || !cell) return;
    const right = cell.offsetLeft + cell.offsetWidth + 3;
    if (cell.offsetLeft < track.scrollLeft + 3) track.scrollLeft = cell.offsetLeft - 3;
    else if (right > track.scrollLeft + track.clientWidth)
      track.scrollLeft = right - track.clientWidth;
  }, [active]);

  return (
    <div
      className="rg-map melody-map"
      role="group"
      aria-label="마디별 선율 비교와 잠금"
      data-original={original}
    >
      <div className="rg-map-title">
        <b>선율 비교</b>
        <div className="mm-key">
          <span className="mm-before">원본 (위)</span>
          <span className="mm-after">후보 (아래)</span>
          {peak !== null && (
            <span>
              <Mountain size={13} />
              절정
            </span>
          )}
        </div>
        <span>마디를 눌러 원본 잠금</span>
      </div>
      <div className="rg-bars" ref={strip}>
        {bars.map(({ label, technique }, i) => {
          const fixed = protectedBars.includes(i);
          const lock = fixed || locked.includes(i);
          const action = fixed ? '보호 중' : lock ? '잠금 해제' : '잠금';
          const { before, after } = view.rows[i];
          const state = fixed
            ? '원본 보호'
            : lock
              ? '잠김'
              : !changed[i]
                ? '유지'
                : !after.length
                  ? '쉼'
                  : technique;
          const info = [
            first + i + '마디 ' + action,
            label + (peak === i ? ' 절정' : ''),
            state,
            '원본 ' + summarize(before),
            '후보 ' + summarize(after),
          ].join(' · ');
          return (
            <button
              key={i}
              type="button"
              aria-pressed={lock}
              disabled={fixed}
              aria-label={info}
              title={info}
              aria-current={active === i ? 'step' : undefined}
              data-active={active === i}
              data-change={changed[i]}
              onClick={() => toggle(i)}
            >
              <span>
                {first + i}
                {peak === i && <Mountain size={13} />}
                <b>{label}</b>
              </span>
              <Strips view={view} index={i} />
              <small>
                {fixed ? <ShieldCheck size={12} /> : lock ? <LockKeyhole size={12} /> : null}
                {state}
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
