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
  const { events, drums, pitched } = useMemo(() => {
    const events = Array.from({ length: bars * 16 }, (_, i) => sounds(project, i, bars === 8));
    const notes = events.flat();
    return { events, drums: notes.some((n) => n.drum), pitched: notes.some((n) => !n.drum) };
  }, [project, bars]);
  const cell = 40 / bars;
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
          fill={
            Math.floor(step / 4) === i ? '#e0ef9b' : Math.floor(i / 4) % 2 ? '#e3ebdf' : '#edf1e7'
          }
        />
      ))}
      {events.map((group, i) =>
        group.map((note, k) => (
          <rect
            key={i + '-' + k}
            x={i * cell + 1}
            y={
              note.drum
                ? (pitched ? 51 : 12) + drumOrder.indexOf(note.drum) * (pitched ? 9 : 21)
                : 5 + (72 - note.midi) * (drums ? 1 : 1.6)
            }
            rx={2}
            width={Math.max(2, cell * note.duration - 3)}
            height={note.drum ? (pitched ? 6 : 11) : note.channel === 1 ? 4 : 7}
            fill={note.drum ? '#47785e' : ['#23533d', '#aa693a', '#446a88'][note.channel]}
          />
        )),
      )}
      {step >= 0 && <rect x={step * cell} width={2} height={78} fill="#528045" />}
    </svg>
  );
}
