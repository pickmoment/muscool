import { useEffect, useRef } from 'react';
import { pitchName } from '../../music/pitches';
import type { BoundaryWindow, Hit } from '../../music/transition/window';

function lane(h: Hit, center: number) {
  if (h.channel === 0) return 18 - Math.max(-15, Math.min(15, (h.midi - center) * 1.6));
  if (h.channel === 1) return 40;
  if (h.channel === 2) return 55 - (h.midi - 42) / 2.4;
  if (h.channel !== 9) return 18 - Math.max(-15, Math.min(15, (h.midi - center) * 1.6));
  return h.midi === 36 ? 80 : h.midi === 38 ? 73 : 66;
}
function describe(hits: Hit[]) {
  const pitches = (channel: number) =>
    hits
      .filter((h) => h.channel === channel)
      .map((h) => pitchName(h.midi))
      .join(' ') || '쉼';
  return (
    '멜로디 ' +
    pitches(0) +
    ' · 베이스 ' +
    pitches(2) +
    ' · 드럼 ' +
    hits.filter((h) => h.channel === 9).length +
    '회 · 추가 악기 ' +
    new Set(hits.filter((h) => h.channel >= 3 && h.channel < 9).map((h) => h.channel)).size +
    '개'
  );
}

export default function TransitionMap({
  view,
  original,
  step,
}: {
  view: BoundaryWindow;
  original: BoundaryWindow;
  step: number;
}) {
  const { bars, size } = view;
  const active = Math.floor(step / size);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = row.current;
    const current = container?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!container || !current) return;
    if (
      current.offsetLeft < container.scrollLeft ||
      current.offsetLeft + current.offsetWidth > container.scrollLeft + container.clientWidth
    )
      container.scrollLeft = current.offsetLeft - (container.clientWidth - current.offsetWidth) / 2;
  }, [active]);
  const notes = bars.flatMap((b) => b.hits.filter((h) => h.channel === 0).map((h) => h.midi));
  const center = notes.length ? (Math.min(...notes) + Math.max(...notes)) / 2 : 60;
  return (
    <div className="td-score" ref={row}>
      {bars.map(({ absolute, hits, chord, energy }, i) => {
        const middle = i > 0 && i < bars.length - 1;
        const source = original.bars[i ? 1 : 0];
        const changed = middle || JSON.stringify(hits) !== JSON.stringify(source.hits);
        const label = middle ? '연결구' : i ? '도착' : '출발';
        const sounding = hits.some((h) => h.channel === 1);
        const summary = describe(hits);
        return (
          <div
            className="td-bar"
            key={absolute}
            data-changed={changed}
            aria-current={active === absolute ? 'step' : undefined}
            title={summary}
          >
            <span>
              {absolute + 1}마디 · {label}
            </span>
            <strong>
              {sounding ? chord : '—'}
              <small>{energy}%</small>
            </strong>
            <svg viewBox="0 0 100 86" preserveAspectRatio="none" role="img" aria-label={summary}>
              {[37, 46, 64].map((y) => (
                <path key={y} d={'M0 ' + y + 'h100'} stroke="var(--ink)" opacity=".16" />
              ))}
              {hits.map((hit, j) => (
                <rect
                  key={j}
                  x={(100 * hit.step) / size}
                  y={lane(hit, center)}
                  rx={1}
                  width={Math.max(
                    0.8,
                    Math.min(hit.channel === 9 ? 4 : 100, (100 * hit.duration) / size) - 0.5,
                  )}
                  height={hit.channel === 9 ? 4 : 3.4}
                  fill={
                    hit.channel === 0
                      ? 'var(--accent)'
                      : hit.channel === 1
                        ? 'var(--violet)'
                        : hit.channel === 2
                          ? 'var(--teal)'
                          : hit.channel === 9
                            ? 'var(--amber)'
                            : 'var(--blue)'
                  }
                />
              ))}
              {active === absolute && (
                <path
                  d={'M' + (100 * (step % size)) / size + ' 0v86'}
                  stroke="var(--ink)"
                  strokeWidth={1.4}
                />
              )}
            </svg>
          </div>
        );
      })}
    </div>
  );
}
