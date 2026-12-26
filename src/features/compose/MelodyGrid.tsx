import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Minus, Plus, Trash2, Volume2 } from 'lucide-react';
import { barGrid, quartersPerStep } from '../../music/meter';
import { NOTE_NAMES, NOTE_ROWS } from '../../music/model';
import { pitchName, pitchRows, solfege } from '../../music/pitches';
import { keyName, toneRole } from '../../music/tonality';
import { secondBackingStep } from '../../music/bassline';
import './piano-roll.css';
import {
  barNotes,
  melodyDuration,
  melodySpace,
  moveMelodyNote,
  resizeMelodyNote,
  type Part,
} from '../../music/song';
import type { Editor } from './Composer';
import { BarGridHeader, GridScroll } from './GridScroll';

type Props = Pick<Editor, 'part' | 'song' | 'bar' | 'edit' | 'transport' | 'offset'> & {
  guided?: boolean;
  studio?: boolean;
  original?: Part;
};
type Drag = {
  id: number;
  i: number;
  x: number;
  y: number;
  step: number;
  rowStep: number;
  row: number;
  kind: 'draw' | 'move' | 'left' | 'right' | 'top';
  viewport: HTMLElement;
  scrollStart: number;
};
const guidedName = (n: number) => (n === 72 ? '높은 도' : NOTE_NAMES[n]);
const studioName = (n: number) => solfege[n % 12] + (Math.floor(n / 12) - 1);
const octaves = [2, 3, 4, 5, 6];
const clamp = (value: number, max: number) => Math.max(1, Math.min(max, value));

export function MelodyGrid({
  part,
  song,
  bar,
  edit,
  transport,
  offset,
  guided,
  studio,
  original,
}: Props) {
  const grid = barGrid(song.meter);
  const size = grid.steps;
  const cells = Array.from({ length: size }, (_, step) => step);
  const start = bar * size;
  const position = (i: number) => (i % size === 0 ? '첫 칸' : `${(i % size) + 1}번째 칸`);
  const [selection, select] = useState<number | null>(null);
  const [draft, setDraft] = useState<Part | null>(null);
  const [warning, setWarning] = useState<{ part: Part; message: string } | null>(null);
  const blocked = warning?.part === part ? warning.message : '';
  const drag = useRef<Drag | null>(null);
  const scrollTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  useEffect(() => () => clearInterval(scrollTimer.current), []);
  const sliding = useRef(false);
  const view = draft ?? part;
  const notes = barNotes(view, bar);
  const [octave, setOctave] = useState(() => {
    const first = notes[0]?.midi ?? 60;
    return Math.min(6, Math.floor(first / 12) - 1);
  });
  const [scaleOnly, setScaleOnly] = useState(!!studio);
  const base = (octave + 1) * 12;
  const chord = part.harmony.chords[bar];
  const later = part.harmony.secondChords?.[bar];
  const split = secondBackingStep(grid);
  const role = (midi: number) =>
    later && toneRole(midi, song, later) === 'chord' ? 'chord' : toneRole(midi, song, chord);
  // Keep the row geometry fixed until the pointer is released.
  const placed = new Set(barNotes(part, bar).map((n) => n.midi));
  const rows = pitchRows.filter(
    (n) =>
      placed.has(n) ||
      (guided
        ? NOTE_ROWS.some((midi) => midi === n)
        : n >= base && n <= base + 12 && (!scaleOnly || role(n) !== 'outside')),
  );
  const name = guided ? guidedName : studio ? studioName : pitchName;
  const changed = (i: number) =>
    original &&
    (original.melody[i] !== view.melody[i] ||
      original.lengths[i] !== view.lengths[i] ||
      original.strengths[i] !== view.strengths[i]);
  const selected =
    notes.find((n) => n.i === selection) ?? notes.find((n) => n.i >= start) ?? notes[0];
  const index = selected?.i ?? start;
  const duration = melodyDuration(view, index);
  const limit = melodySpace(view, index);
  const strength = view.strengths[index];
  const active = transport.step - offset - start;

  function describeNote() {
    if (!part.volumes.melody || !transport.levels.melody)
      return '멜로디 음량이 0이라 소리가 나지 않아요.';
    if (index < start) return '앞 마디에서 이어지는 음이에요.';
    const end = index + duration;
    if (end === view.melody.length) return '이 구간의 마지막 칸까지 소리가 나요.';
    const next = view.melody[end];
    if (next !== null) {
      const where = (end >= start + size ? '다음 마디 ' : '') + position(end);
      return `${where}에 ‘${name(next)}’ 음이 있어 ‘${name(selected.midi)}’의 길이는 최대 ${duration}칸이에요.`;
    }
    if (end > start + size) return `다음 마디로 ${end - start - size}칸 이어져요.`;
    return `${duration}칸 동안 울려요. 막대가 두꺼울수록 소리가 커져요.`;
  }

  function preview(p: Part, i: number) {
    const midi = p.melody[i];
    if (midi === null || transport.playing) return;
    transport.preview(midi, p.instrument, {
      seconds: (melodyDuration(p, i) * quartersPerStep(song.meter) * 60) / song.bpm,
      volume: (p.volumes.melody * p.strengths[i]) / 100,
      velocity: p.strengths[i],
    });
  }

  // A drag only creates one saved edit and one undo step, on release.
  function commit(p: Part, i: number, from = i) {
    setWarning(null);
    setDraft(null);
    select(i);
    if (
      from !== i ||
      p.melody[i] !== part.melody[i] ||
      p.lengths[i] !== part.lengths[i] ||
      p.strengths[i] !== part.strengths[i]
    ) {
      edit((target) => {
        target.melody = p.melody;
        target.lengths = p.lengths;
        target.strengths = p.strengths;
      });
    }
    preview(p, i);
  }
  function place(i: number, midi: number) {
    const p = structuredClone(part);
    p.melody[i] = midi;
    commit(p, i);
  }
  function resize(length: number) {
    const p = structuredClone(part);
    p.lengths[index] = clamp(length, limit);
    commit(p, index);
  }
  function adjustStrength(i: number, value: number, release: boolean) {
    const p = structuredClone(part);
    p.strengths[i] = clamp(value, 127);
    if (release) commit(p, i);
    else {
      select(i);
      setDraft(p);
    }
  }
  function remove(i: number) {
    setWarning(null);
    edit((p) => {
      p.melody[i] = null;
    });
    select(null);
  }
  function relocate(from: number, to: number, row: number, release: boolean) {
    const midi = rows[row];
    const outside =
      (to !== from && (to < start || to >= start + size)) ||
      to + melodyDuration(part, from) > part.melody.length ||
      midi === undefined;
    const p = outside ? null : moveMelodyNote(part, from, to, midi);
    if (!p) {
      setDraft(null);
      select(from);
      setWarning({
        part,
        message: outside
          ? '현재 마디 안에서 음을 옮겨 주세요.'
          : '다른 음과 겹쳐요. 막대 전체가 들어갈 빈 곳으로 옮겨 주세요.',
      });
      return false;
    }
    if (release) commit(p, to, from);
    else {
      setWarning(null);
      select(to);
      setDraft(p);
    }
    return true;
  }
  function nudge(e: KeyboardEvent<HTMLButtonElement>, i: number, row: number) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      remove(i);
      return;
    }
    if (!e.shiftKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const to = i + (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0);
    const dest = row + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
    if (relocate(i, to, dest, true)) {
      const roll = e.currentTarget.closest('.mc-roll');
      roll
        ?.querySelectorAll<HTMLButtonElement>('.mc-cell')
        [dest * size + Math.max(0, to - start)]?.focus();
    }
  }
  function begin(e: PointerEvent<HTMLButtonElement>, i: number, row: number, filled: boolean) {
    if (e.button !== 0 || !e.isPrimary) return;
    setWarning(null);
    const cell = e.currentTarget;
    cell.setPointerCapture(e.pointerId);
    const edge = (e.target as HTMLElement).dataset.edge;
    const grid = cell.closest('.mc-grid')!;
    const viewport = grid.parentElement!;
    const gap = parseFloat(getComputedStyle(grid).columnGap);
    const keys = grid.querySelectorAll('.mc-key');
    drag.current = {
      id: e.pointerId,
      i,
      x: e.clientX,
      y: e.clientY,
      step: cell.getBoundingClientRect().width + gap,
      rowStep: keys[1].getBoundingClientRect().top - keys[0].getBoundingClientRect().top,
      row,
      kind: !filled
        ? 'draw'
        : edge === 'left' || edge === 'right' || edge === 'top'
          ? edge
          : 'move',
      viewport,
      scrollStart: viewport.scrollLeft,
    };
  }
  function move(e: PointerEvent<HTMLButtonElement>, midi: number, release = false) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== e.pointerId) return;
    const i = gesture.i;
    const dx = e.clientX - gesture.x;
    const dy = gesture.y - e.clientY;
    clearInterval(scrollTimer.current);
    const { viewport, step, scrollStart, kind } = gesture;
    if (kind === 'top') {
      adjustStrength(i, part.strengths[i] + Math.round(dy), release);
      return;
    }
    const update = () => {
      const delta = Math.round((dx + viewport.scrollLeft - scrollStart) / step);
      if (kind === 'move') {
        const row = gesture.row - Math.round(dy / gesture.rowStep);
        relocate(i, i + delta, row, release);
        return;
      }
      let target: { part: Part; index: number };
      if (kind === 'draw') {
        const p = structuredClone(part);
        p.melody[i] = midi;
        if (delta > 0) p.lengths[i] = clamp(1 + delta, melodySpace(p, i));
        else if (Math.abs(dy) >= 8) p.strengths[i] = clamp(part.strengths[i] + Math.round(dy), 127);
        target = { part: p, index: i };
      } else {
        target = resizeMelodyNote(part, i, kind, delta);
      }
      if (release) commit(target.part, target.index, i);
      else {
        select(target.index);
        setDraft(target.part);
      }
    };
    update();
    // Scroll across the two halves of a mobile bar without losing the grab point.
    if (release || viewport.scrollWidth <= viewport.clientWidth) return;
    const bounds = viewport.getBoundingClientRect();
    const direction =
      dx > 12 && e.clientX >= bounds.right - 22
        ? 1
        : dx < -12 && e.clientX <= bounds.left + 48
          ? -1
          : 0;
    if (direction) {
      scrollTimer.current = setInterval(() => {
        const before = viewport.scrollLeft;
        viewport.scrollLeft += direction * step;
        if (viewport.scrollLeft === before) clearInterval(scrollTimer.current);
        else update();
      }, 160);
    }
  }
  function cancel() {
    clearInterval(scrollTimer.current);
    if (drag.current) select(drag.current.i);
    setWarning(null);
    drag.current = null;
    sliding.current = false;
    setDraft(null);
  }

  return (
    <>
      {!guided && !studio && (
        <p className="mc-hint">
          빈 칸을 눌러 음을 놓으세요. 가운데를 끌어 옮기고, 양 끝으로 길이를 바꿔요. 위쪽 손잡이를
          올리면 소리가 커지고 내리면 작아져요.
        </p>
      )}
      {!guided && (
        <div className="roll-toolbar">
          <div className="roll-octaves" role="group" aria-label="건반 음역">
            {octaves.map((n) => (
              <button
                key={n}
                aria-pressed={octave === n}
                aria-label={`C${n}부터 C${n + 1}까지`}
                onClick={() => setOctave(n)}
              >
                C{n}
              </button>
            ))}
          </div>
          {studio && (
            <select
              className="octave-select"
              aria-label="건반 음역"
              value={octave}
              onChange={(e) => setOctave(Number(e.target.value))}
            >
              {octaves.map((n) => (
                <option key={n} value={n}>
                  도{n} – 도{n + 1}
                </option>
              ))}
            </select>
          )}
          <div className="roll-legend">
            <span data-tone="scale">{keyName(song)}</span>
            {(chord || later) && (
              <span data-tone="chord">
                {chord ?? '쉼'}
                {later && ' → ' + later} 구성음
              </span>
            )}
          </div>
          <label>
            <input
              type="checkbox"
              checked={scaleOnly}
              onChange={(e) => setScaleOnly(e.target.checked)}
            />
            음계·코드음 위주
          </label>
        </div>
      )}
      <GridScroll fine steps={size} meter={song.meter}>
        <div
          className={
            'mc-grid fine mc-roll' + (guided ? '' : ' roll-free') + (blocked ? ' blocked' : '')
          }
          role="group"
          data-scale={scaleOnly}
          aria-label="멜로디 음표 편집"
        >
          <BarGridHeader active={active} meter={song.meter} />
          {rows.map((midi, r) => (
            <div className="mc-row" key={midi} data-tone={role(midi)}>
              <button
                className="mc-key"
                style={{ gridRow: r + 3, gridColumn: 1 }}
                aria-label={name(midi) + ' 미리 듣기'}
                onClick={() => transport.preview(midi, part.instrument)}
              >
                {guided && midi === 72 ? '도↑' : name(midi)}
              </button>
              {cells.map((k) => {
                const hit = notes.find((n) => n.midi === midi && n.from <= k && k < n.to);
                const i = hit?.i ?? start + k;
                return (
                  <button
                    key={k}
                    data-tone={toneRole(midi, song, later && k >= split ? later : chord)}
                    style={{ gridRow: r + 3, gridColumn: k + 2 }}
                    className={'mc-cell' + (hit ? ' filled' : '') + (k === active ? ' now' : '')}
                    aria-pressed={!!hit}
                    tabIndex={k === 0 && r === 0 ? 0 : -1}
                    aria-label={
                      `${offset / size + bar + 1}마디 ${k + 1}번째 칸 ${name(midi)}` +
                      (hit ? `, ${melodyDuration(view, i)}칸, 세기 ${view.strengths[i]} 선택` : '')
                    }
                    onPointerDown={(e) => begin(e, i, r, !!hit)}
                    onPointerMove={(e) => move(e, midi)}
                    onPointerCancel={cancel}
                    onLostPointerCapture={(e) => {
                      if (drag.current?.id === e.pointerId) cancel();
                    }}
                    onPointerUp={(e) => {
                      if (drag.current?.id !== e.pointerId) return;
                      move(e, midi, true);
                      drag.current = null;
                    }}
                    onClick={(e) => {
                      if (e.detail === 0) place(i, midi);
                    }}
                    onKeyDown={hit ? (e) => nudge(e, i, r) : undefined}
                  >
                    {hit && (
                      <span className="mc-strength-grip" data-edge="top" aria-hidden="true" />
                    )}
                    {hit && i === start + k && (
                      <span className="mc-grip" data-edge="left" aria-hidden="true" />
                    )}
                    {hit && i + melodyDuration(view, i) === start + k + 1 && (
                      <span className="mc-grip" data-edge="right" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
          {notes.map(({ i, midi, from, to }) => (
            <div
              key={i}
              aria-hidden="true"
              data-changed={changed(i)}
              className={
                'mc-note-bar' +
                (i >= start ? ' has-start' : '') +
                (i + melodyDuration(view, i) <= start + size ? ' has-end' : '') +
                (i === selected?.i ? ' chosen' : '') +
                (active >= from && active < to ? ' playing' : '')
              }
              style={{
                gridRow: rows.indexOf(midi) + 3,
                gridColumn: `${from + 2} / ${to + 2}`,
              }}
            >
              <span style={{ height: 4 + view.strengths[i] * 0.14 }} />
              {studio && <b>{name(midi)}</b>}
            </div>
          ))}
        </div>
      </GridScroll>
      {selected ? (
        <div className="mc-note-tools">
          <div className="mc-note-actions">
            <button
              className="mc-btn"
              aria-label={name(selected.midi) + ' 선택한 음 듣기'}
              onClick={() => preview(view, index)}
            >
              <Volume2 size={16} />
              {index < start && '앞 마디 '}
              {position(index)} · {name(selected.midi)}
            </button>
            <div className="mc-length">
              길이
              <button
                className="mc-icon"
                aria-label="한 칸 줄이기"
                disabled={duration === 1}
                onClick={() => resize(duration - 1)}
              >
                <Minus size={16} />
              </button>
              <b aria-live="polite">{duration}칸</b>
              <button
                className="mc-icon"
                aria-label="한 칸 늘리기"
                disabled={duration === limit}
                onClick={() => resize(duration + 1)}
              >
                <Plus size={16} />
              </button>
            </div>
            <label className="mc-strength">
              세기
              <input
                type="range"
                min={1}
                max={127}
                value={strength}
                aria-label="음 세기"
                onPointerDown={(e) => {
                  sliding.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onChange={(e) => adjustStrength(index, e.target.valueAsNumber, !sliding.current)}
                onPointerUp={() => {
                  sliding.current = false;
                  if (draft) commit(draft, index);
                }}
                onPointerCancel={cancel}
              />
              <b>{strength}</b>
            </label>
            <button
              className="mc-icon mc-remove-note"
              aria-label="선택한 음 지우기"
              title="선택한 음 지우기"
              onClick={() => remove(index)}
            >
              <Trash2 size={17} />
            </button>
          </div>
          <small role="status">
            {blocked ? <strong className="mc-move-warning">{blocked}</strong> : describeNote()}
          </small>
        </div>
      ) : (
        <p className="mc-hint">음 하나를 놓으면 여기서 길이와 세기를 조절할 수 있어요.</p>
      )}
    </>
  );
}
