import { useMemo } from 'react';
import { sounds } from '../../audio/score';
import type { Project } from '../../music/model';
import { drumOrder } from '../../music/song';

export function ExperimentSummary({
  project,
  bars,
  step,
}: {
  project: Project;
  bars: number;
  step: number;
}) {
  const events = useMemo(
    () => Array.from({ length: bars * 16 }, (_, i) => sounds(project, i, bars === 8)),
    [project, bars],
  );
  return (
    <svg className="learn-score" aria-hidden="true" viewBox="0 0 640 78" preserveAspectRatio="none">
      {Array.from({ length: bars * 4 }, (_, i) => (
        <rect
          key={i}
          x={(i * 160) / bars}
          y={0}
          rx={5}
          width={160 / bars - 3}
          height={78}
          fill={Math.floor(step / 4) === i ? '#e0ef9b' : '#edf1e7'}
        />
      ))}
      {events.map((group, i) =>
        group.map((note, k) => (
          <rect
            key={i + '-' + k}
            x={(i * 40) / bars + 2}
            y={note.drum ? 14 + drumOrder.indexOf(note.drum) * 20 : 64 - (note.midi - 32) * 1.42}
            rx={3}
            width={Math.max(2, Math.min(36, 40 / bars - 4))}
            height={note.drum ? 10 : 6}
            fill={note.channel === 0 || note.drum ? '#34634b' : '#839b66'}
          />
        )),
      )}
    </svg>
  );
}
