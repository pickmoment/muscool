import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { barGrid, type Meter } from '../../music/meter';

export function BarGridHeader({ active, meter }: { active: number; meter?: Meter }) {
  const { beats, starts, steps } = barGrid(meter);
  return (
    <>
      <span aria-hidden="true" />
      {beats.map((count, i) => (
        <span key={i} className="mc-beat" style={{ gridColumn: 'span ' + count }}>
          {i + 1}박
        </span>
      ))}
      <span className="mc-column-label">칸</span>
      {Array.from({ length: steps }, (_, step) => (
        <span
          key={step}
          className="mc-step-number"
          aria-current={active === step ? 'step' : undefined}
        >
          {step + 1}
        </span>
      ))}
      {starts.map((start) => (
        <span
          key={'divider-' + start}
          className={start === 0 ? 'mc-bar-divider' : 'mc-beat-divider'}
          aria-hidden="true"
          style={{ gridColumnStart: start + 2 }}
        />
      ))}
      <span className="mc-bar-divider end" aria-hidden="true" />
      {active >= 0 && active < steps && (
        <span
          className="grid-playhead"
          aria-hidden="true"
          style={{ position: 'absolute', gridColumnStart: active + 2 }}
        />
      )}
    </>
  );
}

export function GridScroll({
  children,
  fine,
  steps = 16,
  meter,
}: {
  children: ReactNode;
  fine: boolean;
  steps?: number;
  meter?: Meter;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(false);
  const beats = barGrid(meter);
  const grouped = beats.steps === steps;
  const scrollTo = (index: number) => {
    const viewport = grid.current;
    const numbers = viewport?.querySelectorAll('.mc-step-number');
    if (!viewport || !numbers?.[index]) return;
    const left =
      numbers[index].getBoundingClientRect().left - numbers[0].getBoundingClientRect().left;
    viewport.scrollTo({ left });
  };
  return (
    <>
      {fine && steps > 4 && (
        <div className={'mc-grid-jump' + (steps > 16 ? ' mc-grid-jump-wide' : '')}>
          {(grouped
            ? beats.starts
            : Array.from({ length: Math.ceil(steps / 8) }, (_, i) => i * 8)
          ).map((step, i) => (
            <button key={i} onClick={() => scrollTo(step)}>
              {grouped ? i + 1 + '박' : step + 1 + '칸'}
            </button>
          ))}
          <button aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
            확대
          </button>
        </div>
      )}
      <div
        ref={grid}
        className="mc-scroll"
        data-zoom={zoom}
        onKeyDown={(e) => {
          if (
            e.defaultPrevented ||
            e.ctrlKey ||
            e.metaKey ||
            e.altKey ||
            e.shiftKey ||
            !(e.target instanceof HTMLButtonElement) ||
            !e.target.matches('.mc-cell')
          )
            return;
          const cells = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.mc-cell'));
          const index = cells.indexOf(e.target);
          const width = fine ? steps : 4;
          const col = index % width;
          const delta = {
            ArrowUp: -width,
            ArrowDown: width,
            ArrowLeft: col ? -1 : 0,
            ArrowRight: col < width - 1 ? 1 : 0,
            Home: -col,
            End: width - 1 - col,
          }[e.key];
          if (delta === undefined) return;
          e.preventDefault();
          cells[index + delta]?.focus();
        }}
        style={
          fine
            ? ({
                '--grid-steps': steps,
                '--grid-min': 32 + steps * 34 + 'px',
                '--grid-mobile': (steps * 100) / 8 + '%',
              } as CSSProperties)
            : undefined
        }
      >
        {children}
      </div>
    </>
  );
}
