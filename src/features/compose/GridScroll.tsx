import { useRef, type CSSProperties, type ReactNode } from 'react';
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
          className="mc-beat-divider"
          aria-hidden="true"
          style={{ gridColumnStart: start + 2 }}
        />
      ))}
    </>
  );
}

export function GridScroll({
  children,
  fine,
  steps = 16,
}: {
  children: ReactNode;
  fine: boolean;
  steps?: number;
}) {
  const grid = useRef<HTMLDivElement>(null);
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
      {fine && steps > 8 && (
        <div className={'mc-grid-jump' + (steps > 16 ? ' mc-grid-jump-wide' : '')}>
          {Array.from({ length: Math.ceil(steps / 8) }, (_, i) => (
            <button key={i} onClick={() => scrollTo(i * 8)}>
              {i * 8 + 1}–{Math.min((i + 1) * 8, steps)}칸
            </button>
          ))}
        </div>
      )}
      <div
        ref={grid}
        className="mc-scroll"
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
