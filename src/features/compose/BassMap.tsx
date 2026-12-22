import { useEffect, useMemo, useRef } from 'react';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { bassName } from '../../music/bassline';
import type { Row } from '../../music/sectionBass/types';
import { partBarSteps, type Part } from '../../music/song';
import './bass-map.css';

type Props = {
  part: Part;
  original: Row;
  candidate: Row;
  first: number;
  active: number;
  listeningOriginal: boolean;
  locked: number[];
  protectedBars: number[];
  changed: boolean[];
  toggle: (bar: number) => void;
};

// Both takes share a pitch scale. Mark attacks, not durations, so a kick
// lines up with the same step even when the automatic bass sustains longer.
function compare(part: Part, original: Row, candidate: Row) {
  const steps = partBarSteps(part);
  const notes = [...original, ...candidate].filter((n) => n !== null);
  const low = notes.length ? Math.min(...notes) : 36;
  const high = notes.length ? Math.max(...notes) : 36;
  const middle = (low + high) / 2;
  const scale = 18 / Math.max(12, high - low);
  const width = Math.min(6, 75 / steps);
  const x = (step: number) => (100 * (step + 0.5)) / steps;
  function take(row: Row, start: number) {
    const attacks = row
      .slice(start, start + steps)
      .flatMap((midi, step) => (midi === null ? [] : [{ step, midi, name: bassName(midi) }]));
    return {
      path: attacks
        .map(({ step, midi }) => `M${x(step) - width / 2} ${12 + (middle - midi) * scale}h${width}`)
        .join(''),
      label: attacks.map(({ step, name }) => `${step + 1}칸 ${name}`).join(', ') || '쉼',
      summary: attacks.map((n) => n.name).join(' ') || '쉼',
    };
  }
  return part.harmony.chords.map((chord, bar) => {
    const start = steps * bar;
    const kicks = part.drums.kick
      .slice(start, start + steps)
      .flatMap((on, step) => (on ? [step] : []));
    const before = take(original, start);
    const after = take(candidate, start);
    return {
      chord,
      before,
      after,
      guides: kicks.map((step) => `M${x(step)} 1v53`).join(''),
      markers: kicks.map((step) => `M${x(step) - width / 2} 54h${width}`).join(''),
      detail: [
        chord ?? '코드 없음',
        '원본 ' + before.label,
        '후보 ' + after.label,
        '킥 ' + (kicks.map((step) => step + 1 + '칸').join(', ') || '쉼'),
      ].join(' · '),
    };
  });
}

export default function BassMap({
  part,
  original,
  candidate,
  first,
  active,
  listeningOriginal,
  locked,
  protectedBars,
  changed,
  toggle,
}: Props) {
  const bars = useMemo(() => compare(part, original, candidate), [part, original, candidate]);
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
      className="rg-map bass-map"
      role="group"
      aria-label="마디별 베이스 비교와 잠금"
      data-original={listeningOriginal}
    >
      <div className="rg-map-title">
        <b>베이스 비교</b>
        <div className="bm-key">
          <span className="bm-before">원본 (위)</span>
          <span className="bm-after">후보 (아래)</span>
          <span className="bm-kick">킥</span>
        </div>
        <span>마디를 눌러 원본 잠금</span>
      </div>
      <div className="rg-bars" ref={strip}>
        {bars.map(({ chord, before, after, guides, markers, detail }, i) => {
          const fixed = protectedBars.includes(i);
          const lock = fixed || locked.includes(i);
          const action = fixed ? '보호 중' : lock ? '잠금 해제' : '잠금';
          const label = `${first + i}마디 ${action} · ${detail}`;
          return (
            <button
              type="button"
              key={i}
              disabled={fixed}
              aria-pressed={lock}
              aria-label={label}
              title={label}
              aria-current={active === i ? 'step' : undefined}
              data-active={active === i}
              data-change={changed[i]}
              onClick={() => toggle(i)}
            >
              <span>
                {first + i}
                <b>{chord ?? '—'}</b>
              </span>
              <svg
                viewBox="0 0 100 58"
                preserveAspectRatio="none"
                aria-hidden="true"
                stroke="currentColor"
                strokeWidth="3.5"
                fill="none"
              >
                <path d="M0 24H100" strokeWidth="1" opacity=".18" />
                {guides && <path d={guides} className="bm-kick" strokeWidth="1" opacity=".32" />}
                {before.path && <path d={before.path} className="bm-before" />}
                {after.path && (
                  <path d={after.path} className="bm-after" transform="translate(0 24)" />
                )}
                {markers && <path d={markers} className="bm-kick" />}
              </svg>
              <small>
                {fixed ? (
                  <>
                    <ShieldCheck size={12} />
                    원본 보호
                  </>
                ) : lock ? (
                  <>
                    <LockKeyhole size={12} />
                    잠김
                  </>
                ) : (
                  <b>{listeningOriginal ? before.summary : after.summary}</b>
                )}
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
