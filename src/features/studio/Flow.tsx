import { Fragment, useRef, useState, useEffect, type PointerEvent, type ReactNode } from 'react';
import { GripVertical, Activity } from 'lucide-react';
import {
  partBars,
  partLabel,
  partRange,
  partStartBar,
  songBars,
  type Song,
} from '../../music/song';
import { textureLabel } from '../../music/texture';
import { levelsOf, sectionLevel, setLevel } from '../../music/energy';
import { Notes } from './Notes';

type Props = {
  song: Song;
  selected: number;
  playingBar: number | null;
  select: (i: number) => void;
  move: (from: number, to: number) => void;
  energy: (i: number, level: number) => void;
  connection: (i: number) => ReactNode;
};
export default function Flow({
  song,
  selected,
  playingBar,
  select,
  move,
  energy,
  connection,
}: Props) {
  const [draft, setDraft] = useState<{ index: number; level: number } | null>(null);
  const scrolling = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const parts = song.parts;
  const display = parts.map((p, i) => (draft?.index === i ? setLevel(p, draft.level) : p));
  const levels = display.map(sectionLevel);
  const detail = display.map((p) => (p.texture ? levelsOf(p) : null));
  // All horizontal coordinates use bars, including points and boundaries.
  const width = songBars(song);
  const bars = parts.map(partBars);
  const start = parts.map((_, i) => partStartBar(song, i));
  const middle = bars.map((n, i) => start[i] + n / 2);
  const columns = { gridTemplateColumns: bars.map((n) => `minmax(0, ${n}fr)`).join(' ') };
  const path =
    'M0 ' +
    (100 - levels[0]) +
    levels.map((level, i) => ' L' + middle[i] + ' ' + (100 - level)).join('') +
    ' H' +
    width;
  useEffect(() => {
    const viewport = scrolling.current;
    if (!viewport) return;
    const card = viewport.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    if (!card) return;
    const x = card.getBoundingClientRect().left - viewport.getBoundingClientRect().left;
    if (x < 0 || x + card.offsetWidth > viewport.clientWidth)
      viewport.scrollLeft += x - Math.max(0, (viewport.clientWidth - card.offsetWidth) / 2);
  }, [selected, columns.gridTemplateColumns]);
  function levelAt(e: PointerEvent<HTMLButtonElement>) {
    const rect = e.currentTarget.parentElement!.getBoundingClientRect();
    return Math.max(0, Math.min(100, Math.round((100 * (rect.bottom - e.clientY)) / rect.height)));
  }
  return (
    <div className="st-flow" ref={scrolling} role="region" aria-label="구간 순서와 에너지">
      <div style={{ minWidth: width * Math.max(16, 116 / Math.min(...bars)) }}>
        <div className="st-blocks" style={columns}>
          {parts.map((p, i) => (
            <Fragment key={i}>
              <button
                draggable
                onDragStart={(e) => {
                  dragging.current = i;
                  e.dataTransfer.setData('text/plain', String(i));
                }}
                onDragEnd={() => (dragging.current = null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragging.current !== null) move(dragging.current, i);
                  dragging.current = null;
                }}
                onClick={() => select(i)}
                aria-pressed={i === selected}
                aria-current={
                  playingBar !== null && playingBar >= start[i] && playingBar < start[i] + bars[i]
                    ? 'step'
                    : undefined
                }
                title={partRange(song, i) + ' · ' + partLabel(p)}
                data-color={(p.theme ?? i + 1) % 5}
              >
                <span>
                  {partRange(song, i)}
                  <GripVertical size={15} />
                </span>
                <b>{partLabel(p)}</b>
                <span className="st-staff" style={{ backgroundSize: 100 / bars[i] + '% 100%' }}>
                  <Notes part={p} />
                </span>
              </button>
              {i + 1 < parts.length && connection(i)}
            </Fragment>
          ))}
          {playingBar !== null && (
            <i
              aria-hidden="true"
              className="st-now"
              style={{ left: (100 * playingBar) / width + '%' }}
            />
          )}
        </div>
        <div className="st-curve-title">
          <Activity size={16} />
          에너지{' '}
          <small>
            {detail.some(Boolean)
              ? '점은 구간 평균 · 점선은 마디별 에너지'
              : '점을 위아래로 끌어 반주 밀도 조절'}
          </small>
        </div>
        <div className="st-graph">
          <svg
            width="100%"
            height="100%"
            viewBox={'0 0 ' + width + ' 100'}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="power" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="var(--accent)" stopOpacity=".34" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity=".04" />
              </linearGradient>
            </defs>
            <path fill="url(#power)" d={path + ' V100 H0 Z'} />
            <path
              stroke="var(--accent)"
              fill="none"
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
              d={path}
            />
            {detail.map(
              (row, i) =>
                row &&
                row.length > 1 && (
                  <polyline
                    key={i}
                    points={row.map((n, j) => [start[i] + j + 0.5, 100 - n].join(',')).join(' ')}
                    stroke="var(--teal)"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    vectorEffect="non-scaling-stroke"
                    fill="none"
                  />
                ),
            )}
          </svg>
          {start.slice(1).map((bar) => (
            <i
              aria-hidden="true"
              className="st-boundary"
              key={bar}
              style={{ left: (100 * bar) / width + '%' }}
            />
          ))}
          {levels.map((level, i) => (
            <button
              key={i}
              role="slider"
              aria-orientation="vertical"
              aria-label={partLabel(parts[i]) + ' 에너지'}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={level}
              aria-valuetext={
                detail[i] ? '마디 평균 ' + level + '%' : level + '% ' + textureLabel(level)
              }
              className="st-point"
              style={{ left: (middle[i] * 100) / width + '%', top: 100 - level + '%' }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setDraft({ index: i, level });
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  setDraft({ index: i, level: levelAt(e) });
              }}
              onPointerUp={() => {
                if (draft?.index === i && level !== sectionLevel(parts[i])) energy(i, level);
                else select(i);
                setDraft(null);
              }}
              onLostPointerCapture={() => setDraft(null)}
              onKeyDown={(e) => {
                const d = ['ArrowUp', 'ArrowRight'].includes(e.key)
                  ? 5
                  : ['ArrowDown', 'ArrowLeft'].includes(e.key)
                    ? -5
                    : 0;
                if (d || e.key === 'Home' || e.key === 'End') {
                  e.preventDefault();
                  const next =
                    e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                        ? 100
                        : Math.min(100, Math.max(0, level + d));
                  if (next !== level) energy(i, next);
                }
              }}
            >
              <b>{level}%</b>
            </button>
          ))}
        </div>
        <div className="st-levels" style={columns}>
          {levels.map((level, i) => (
            <span key={i}>
              {detail[i]
                ? Math.min(...detail[i]) === Math.max(...detail[i])
                  ? '파트별 설정'
                  : Math.min(...detail[i]) + '–' + Math.max(...detail[i]) + '% · 마디별'
                : textureLabel(level)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
