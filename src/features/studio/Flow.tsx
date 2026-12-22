import { Fragment, useRef, useState, useEffect, type PointerEvent, type ReactNode } from 'react';
import { GripVertical, Activity } from 'lucide-react';
import { partLabel, partRange, type Song } from '../../music/song';
import { textureLabel } from '../../music/texture';
import { levelsOf, sectionLevel, setLevel } from '../../music/energy';
import { Notes } from './Notes';

type Props = {
  song: Song;
  selected: number;
  select: (i: number) => void;
  move: (from: number, to: number) => void;
  energy: (i: number, level: number) => void;
  connection: (i: number) => ReactNode;
};
export default function Flow({ song, selected, select, move, energy, connection }: Props) {
  const [draft, setDraft] = useState<{ index: number; level: number } | null>(null);
  const scrolling = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const parts = song.parts;
  const display = parts.map((p, i) => (draft?.index === i ? setLevel(p, draft.level) : p));
  const levels = display.map(sectionLevel);
  const detail = display.map((p) => (p.texture ? levelsOf(p) : null));
  const path =
    levels.length === 1
      ? 'M0 ' + (100 - levels[0]) + ' H100'
      : levels.map((level, i) => (i ? 'L' : 'M') + (i + 0.5) * 100 + ' ' + (100 - level)).join(' ');
  const width = 100 * parts.length;
  useEffect(() => {
    const viewport = scrolling.current;
    if (!viewport) return;
    const card = viewport.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    if (!card) return;
    const x = card.getBoundingClientRect().left - viewport.getBoundingClientRect().left;
    if (x < 0 || x + card.offsetWidth > viewport.clientWidth)
      viewport.scrollLeft += x - (viewport.clientWidth - card.offsetWidth) / 2;
  }, [selected]);
  function levelAt(e: PointerEvent<HTMLButtonElement>) {
    const rect = e.currentTarget.parentElement!.getBoundingClientRect();
    return Math.max(0, Math.min(100, Math.round((100 * (rect.bottom - e.clientY)) / rect.height)));
  }
  return (
    <div className="st-flow" ref={scrolling}>
      <div style={{ minWidth: parts.length * 122 }}>
        <div className="st-blocks">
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
                data-color={(p.theme ?? i + 1) % 5}
              >
                <span>
                  {partRange(song, i)}
                  <GripVertical size={15} />
                </span>
                <b>{partLabel(p)}</b>
                <Notes part={p} />
              </button>
              {i + 1 < parts.length && connection(i)}
            </Fragment>
          ))}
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
                <stop stopColor="#a2ca58" stopOpacity=".44" />
                <stop offset="100%" stopColor="#a2ca58" stopOpacity=".06" />
              </linearGradient>
            </defs>
            <path
              fill="url(#power)"
              d={
                path +
                (levels.length === 1 ? ' L100 100 L0 100Z' : ' L' + (width - 50) + ' 100 L50 100Z')
              }
            />
            <path
              stroke="#49804e"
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
                    points={row
                      .map((n, j) => [100 * i + 6 + (88 * j) / (row.length - 1), 100 - n].join(','))
                      .join(' ')}
                    stroke="#527493"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    vectorEffect="non-scaling-stroke"
                    fill="none"
                  />
                ),
            )}
          </svg>
          {levels.map((level, i) => (
            <button
              key={i}
              role="slider"
              aria-label={partLabel(parts[i]) + ' 에너지'}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={level}
              aria-valuetext={
                detail[i] ? '마디 평균 ' + level + '%' : level + '% ' + textureLabel(level)
              }
              className="st-point"
              style={{ left: ((i + 0.5) * 100) / parts.length + '%', top: 100 - level + '%' }}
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
                if (d) {
                  e.preventDefault();
                  energy(i, Math.min(100, Math.max(0, level + d)));
                }
              }}
            >
              <b>{level}%</b>
            </button>
          ))}
        </div>
        <div className="st-levels">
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
