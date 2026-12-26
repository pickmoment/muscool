import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { LockKeyhole } from 'lucide-react';
import { drawSegment, type Stroke } from '../../music/sectionTexture/design';
import './energy-curve.css';

type Props = {
  label?: string;
  levels: number[];
  preview?: (values: number[] | null) => void;
  locked: number[];
  first: number;
  active: number;
  selected: number;
  select: (bar: number) => void;
  change: (levels: number[]) => void;
};
type Drag = Stroke & {
  id: number;
  initial: number[];
  handle: boolean;
  startY: number;
  startLevel: number;
  height: number;
};
const clamp = (value: number, max = 100) => Math.min(max, Math.max(0, Math.round(value)));

export default function EnergyCurve({
  label = '에너지',
  levels,
  preview,
  locked,
  first,
  active,
  selected,
  select,
  change,
}: Props) {
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const stroke = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<number[] | null>(null);
  function renderStroke(next: number[] | null) {
    setDraft(next);
    preview?.(next);
  }
  const values = draft ?? levels;
  const count = values.length;
  const path = values.map((n, i) => (i ? 'L' : 'M') + (i * 100 + 50) + ' ' + (100 - n)).join(' ');
  const line = count === 1 ? 'M0 ' + (100 - values[0]) + ' H100' : path;
  const margin = count === 1 ? 0 : 50;

  // Live texture editing keeps the selected bar in view as playback advances.
  const visible = !preview && active >= 0 && active < count ? active : selected;
  useEffect(() => {
    const track = viewport.current;
    if (!track || stroke.current) return;
    const bar = visible;
    const width = track.scrollWidth / count;
    if (bar * width < track.scrollLeft) track.scrollLeft = bar * width;
    else if ((bar + 1) * width > track.scrollLeft + track.clientWidth)
      track.scrollLeft = (bar + 1) * width - track.clientWidth;
  }, [visible, count]);

  function focus(bar: number) {
    select(bar);
    plot.current?.querySelectorAll('button')[bar]?.focus({ preventScroll: true });
  }
  function coordinates(e: PointerEvent<HTMLDivElement>) {
    const track = viewport.current!;
    const { left, right } = track.getBoundingClientRect();
    const x = Math.min(right, Math.max(left, e.clientX));
    if (e.type === 'pointermove' && x !== e.clientX)
      track.scrollLeft += Math.sign(e.clientX - x) * Math.min(20, Math.abs(e.clientX - x));
    const rect = e.currentTarget.getBoundingClientRect();
    const position = ((x - rect.left) / rect.width) * count - 0.5;
    return {
      bar: clamp(position, count - 1),
      position,
      level: clamp(((rect.bottom - e.clientY) * 100) / rect.height),
    };
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || stroke.current) return;
    const handle = (e.target as Element).closest('.ec-handle');
    const { bar, position, level: pointed } = coordinates(e);
    const level = handle ? levels[bar] : pointed;
    if (handle && locked.includes(bar)) {
      select(bar);
      return;
    }
    const values = [...levels];
    if (!locked.includes(bar)) values[bar] = level;
    stroke.current = {
      id: e.pointerId,
      initial: levels,
      handle: !!handle,
      startY: e.clientY,
      startLevel: levels[bar],
      height: e.currentTarget.getBoundingClientRect().height,
      bar,
      anchor: level,
      values,
      level,
      position,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    renderStroke(values);
    select(bar);
  }
  function draw(e: PointerEvent<HTMLDivElement>) {
    const down = stroke.current;
    if (!down || down.id !== e.pointerId) return;
    // A handle adjusts one bar. Measure displacement from the grab point so
    // small horizontal drift or a resizing dialog cannot move another bar.
    if (down.handle) {
      const level = clamp(down.startLevel + ((down.startY - e.clientY) * 100) / down.height);
      if (level === down.level) return;
      const values = [...down.initial];
      values[down.bar] = level;
      stroke.current = { ...down, level, values };
      renderStroke(values);
      return;
    }
    const point = coordinates(e);
    if (point.position === down.position && point.level === down.level) return;
    const segment = drawSegment(down, point, locked);
    stroke.current = { ...down, ...segment };
    renderStroke(segment.values);
    if (point.bar !== down.bar) select(point.bar);
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    if (e.type === 'lostpointercapture' && e.currentTarget !== e.target) return;
    if (e.type === 'pointerup') draw(e);
    const down = stroke.current;
    if (!down || down.id !== e.pointerId) return;
    stroke.current = null;
    renderStroke(null);
    if (e.type !== 'pointerup') return;
    focus(down.bar);
    if (down.values.some((n, i) => n !== down.initial[i])) change(down.values);
  }
  function adjust(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (stroke.current) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const bar = clamp(i + (e.key === 'ArrowLeft' ? -1 : 1), count - 1);
      focus(bar);
      return;
    }
    const step = e.shiftKey ? 1 : 5;
    const target: Record<string, number> = {
      ArrowUp: levels[i] + step,
      ArrowDown: levels[i] - step,
      PageUp: levels[i] + 10,
      PageDown: levels[i] - 10,
      Home: 0,
      End: 100,
    };
    if (!Object.hasOwn(target, e.key)) return;
    e.preventDefault();
    if (locked.includes(i)) return;
    const level = clamp(target[e.key]);
    if (level !== levels[i]) change(levels.map((n, b) => (b === i ? level : n)));
  }
  return (
    <section className="ec-curve" aria-label={'마디별 ' + label + ' 곡선'}>
      <div className="ec-title">
        <b>{label} 곡선</b>
        <span id={id + '-hint'}>
          점을 위아래로 조절 · 빈 곳에서 여러 마디 그리기 · ←→ 이동 · ↑↓ 조절
        </span>
      </div>
      <div className="ec-scroll" ref={viewport}>
        <div style={{ minWidth: count * 46 }}>
          <div
            className="ec-plot"
            ref={plot}
            onPointerDown={start}
            onPointerMove={draw}
            onPointerUp={finish}
            onPointerCancel={finish}
            onLostPointerCapture={finish}
          >
            <svg
              width="100%"
              height="100%"
              viewBox={'0 0 ' + count * 100 + ' 100'}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id={id}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="100"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="var(--accent)" stopOpacity=".28" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity=".04" />
                </linearGradient>
              </defs>
              <path
                fill={'url(#' + id + ')'}
                d={line + ' L' + (count * 100 - margin) + ' 100 H' + margin + 'Z'}
              />
              <path
                fill="none"
                d={line}
                stroke="var(--accent)"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {values.map((level, i) => {
              const fixed = locked.includes(i);
              return (
                <div
                  className="ec-lane"
                  key={i}
                  data-active={active === i}
                  data-selected={selected === i}
                >
                  <button
                    type="button"
                    role="slider"
                    aria-orientation="vertical"
                    aria-label={first + i + '마디 ' + label}
                    aria-describedby={id + '-hint'}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={level}
                    aria-valuetext={level + '%' + (fixed ? ' 잠금' : '')}
                    aria-disabled={fixed}
                    className="ec-handle"
                    style={{ top: 100 - level + '%' }}
                    tabIndex={selected === i ? 0 : -1}
                    onKeyDown={(e) => adjust(e, i)}
                    onClick={() => select(i)}
                  >
                    <span data-below={level > 60}>{level}%</span>
                  </button>
                </div>
              );
            })}
          </div>
          <div className="ec-bars">
            {values.map((_, i) => (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                aria-label={first + i + '마디 선택'}
                aria-pressed={selected === i}
                aria-current={active === i ? 'step' : undefined}
                onClick={() => focus(i)}
              >
                {locked.includes(i) && <LockKeyhole size={11} />}
                {first + i}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
