import { partBars, partBarSteps, type Part } from '../../music/song';
import { previewBar, previewRange } from '../../shared/notePreview';

export function Notes({ part }: { part: Part }) {
  const range = previewRange(part);
  const unit = 160 / part.melody.length;
  const size = partBarSteps(part);
  const bars = Array.from({ length: partBars(part) }, (_, i) => previewBar(part, i, range));
  return (
    <svg className="st-notes" viewBox="0 0 160 44" preserveAspectRatio="none" aria-hidden="true">
      {bars.some((bar) => bar.length) ? (
        bars.map((bar, i) =>
          bar.map(({ from, to, level }, j) => (
            <rect
              key={i + '-' + j}
              fill="currentColor"
              x={unit * (size * i + from)}
              y={2 + (1 - level) * 35}
              width={Math.max(1, (to - from) * unit - 1.8)}
              height="4.6"
              rx="1.8"
            />
          )),
        )
      ) : (
        <text x="80" y="27" textAnchor="middle" fontSize="14" fill="currentColor" opacity={0.72}>
          빈 구간
        </text>
      )}
    </svg>
  );
}
