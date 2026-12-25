import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { LockKeyhole, LockKeyholeOpen } from 'lucide-react';
import { enabled } from '../../music/orchestra';
import { catalog } from '../../music/instruments';
import { levelsOf } from '../../music/energy';
import { partBarSteps, partLabel, partRange } from '../../music/song';
import { layerMode, layers, type Layer } from '../../music/texture';
import {
  audibleLayers,
  curve,
  design,
  initial,
  names,
  paint,
  shapes,
  type Mix,
} from '../../music/sectionTexture/design';
import type { Scope } from '../../music/sectionPreview';
import type { Editor } from './Composer';
import EnergyCurve from './EnergyCurve';
import SectionPreview from './SectionPreview';
import './section-designer.css';
import './texture-designer.css';

const brushes = { 전환: 'toggle', 합류: true, 쉼: false, 자동: undefined } as const;
type PaintStroke = {
  id: number;
  layer: Layer | number;
  value: boolean | undefined;
  start: number;
  end: number;
  step: number;
  center: number;
  before: Mix;
  selected: number;
  original: boolean;
};
const shapeNames = Object.keys(shapes) as (keyof typeof shapes)[];

export default function TextureDesigner({
  editor,
  arranged,
  close,
}: {
  editor: Editor;
  arranged: boolean;
  close: () => void;
}) {
  const { song, idx, part, offset, playing, transport } = editor;
  const [loopSpan] = useState(editor.activeLoop?.span);
  const [scope, setScope] = useState<Scope>(loopSpan ? '현재 루프' : '합주');
  const [compareOriginal, setOriginal] = useState(true);
  const [drawing, draw] = useState<number[] | null>(null);
  const [mix, setMix] = useState(() => initial(part));
  const [selected, selectBar] = useState(editor.bar);
  const [locked, setLocked] = useState<number[]>([]);
  const [brush, setBrush] = useState<keyof typeof brushes>('전환');
  const [through, setThrough] = useState(false);
  const {
    draft,
    part: shown,
    changed,
    count,
  } = useMemo(
    () => design(song, idx, drawing ? { ...mix, levels: drawing } : mix, locked),
    [song, idx, mix, locked, drawing],
  );
  const original = count === 0 || (compareOriginal && !drawing);
  const listening =
    !!editor.activeLoop || playing === 'texture-original' || playing === 'texture-candidate';
  // The controls always edit the candidate, even during an A/B comparison.
  const audible = useMemo(() => audibleLayers(draft, idx), [draft, idx]);
  const levels = levelsOf(shown);
  const bars = levels.length;
  const size = partBarSteps(part);
  const first = offset / size + 1;
  const outsideLoop =
    scope === '현재 루프' &&
    loopSpan &&
    (first + selected - 1 < loopSpan.first || first + selected - 1 > loopSpan.last);
  const current = Math.floor((transport.step - offset) / size);
  const active = listening && current >= 0 && current < bars ? current : -1;
  const allLocked = locked.length === bars;
  const viewport = useRef<HTMLDivElement>(null);
  const stroke = useRef<PaintStroke | null>(null);
  useEffect(() => {
    const grid = viewport.current;
    if (!grid || stroke.current) return;
    const cell = grid.querySelectorAll<HTMLElement>('.tx-column')[selected];
    if (!cell) return;
    const left = cell.offsetLeft - grid.firstElementChild!.clientWidth;
    const right = cell.offsetLeft + cell.offsetWidth - grid.clientWidth;
    if (left < grid.scrollLeft) grid.scrollLeft = left;
    else if (right > grid.scrollLeft) grid.scrollLeft = right;
  }, [selected]);

  function select(i: number) {
    selectBar(i);
  }
  function applyCell(layer: Layer | number, i: number, value: boolean | undefined) {
    select(i);
    setOriginal(false);
    setMix((current) => paint(current, layer, value, i, through ? bars - 1 : i, locked));
  }

  function beginPaint(
    e: PointerEvent<HTMLButtonElement>,
    layer: Layer | number,
    i: number,
    value: boolean | undefined,
  ) {
    if (!e.isPrimary || e.button !== 0 || stroke.current || locked.includes(i)) return;
    const grid = viewport.current!;
    const bounds = e.currentTarget.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    stroke.current = {
      id: e.pointerId,
      layer,
      value,
      start: i,
      end: i,
      step: bounds.width + gap,
      center: bounds.left + bounds.width / 2 + grid.scrollLeft,
      before: mix,
      selected,
      original: compareOriginal,
    };
    grid.setPointerCapture(e.pointerId);
    applyCell(layer, i, value);
  }

  function dragPaint(e: PointerEvent<HTMLDivElement>) {
    const down = stroke.current;
    if (!down || down.id !== e.pointerId || through || !down.step) return;
    const grid = e.currentTarget;
    if (e.type === 'pointermove' && grid.scrollWidth > grid.clientWidth) {
      const bounds = grid.getBoundingClientRect();
      const left = bounds.left + grid.firstElementChild!.clientWidth;
      grid.scrollLeft += Math.max(
        -18,
        Math.min(18, e.clientX - Math.max(left, Math.min(bounds.right, e.clientX))),
      );
    }
    const distance = e.clientX + grid.scrollLeft - down.center;
    const end = Math.max(0, Math.min(bars - 1, down.start + Math.round(distance / down.step)));
    if (end === down.end) return;
    down.end = end;
    // Rebuild from the initial row so reversing a stroke restores crossed cells.
    setMix(paint(down.before, down.layer, down.value, down.start, end, locked));
    if (!locked.includes(end)) select(end);
  }

  function endPaint(e: PointerEvent<HTMLDivElement>) {
    if (e.type === 'lostpointercapture' && e.target !== e.currentTarget) return;
    const down = stroke.current;
    if (!down || down.id !== e.pointerId) return;
    if (e.type === 'pointerup') dragPaint(e);
    else {
      setMix(down.before);
      setOriginal(down.original);
      select(down.selected);
    }
    stroke.current = null;
  }

  function toggle(i: number) {
    select(i);
    setOriginal(false);
    setLocked(locked.includes(i) ? locked.filter((x) => x !== i) : [...locked, i]);
  }
  function update(patch: Partial<Mix>) {
    setOriginal(false);
    setMix((current) => ({ ...current, ...patch }));
  }
  function setLevels(values: number[]) {
    update({ levels: mix.levels.map((n, i) => (locked.includes(i) ? n : values[i])) });
  }
  const hasManual = mix.overrides.some(
    (row, i) =>
      !locked.includes(i) &&
      (Object.keys(row).length > 0 || mix.voices.some((voice) => voice[i] !== null)),
  );
  function automaticParts() {
    return {
      voices: mix.voices.map((row) => row.map((n, i) => (locked.includes(i) ? n : null))),
      overrides: mix.overrides.map((row, i) => (locked.includes(i) ? row : {})),
    };
  }
  function reset() {
    update({
      levels: mix.levels.map((n, i) => (locked.includes(i) ? n : (part.energy ?? 100))),
      ...automaticParts(),
      dropout: locked.includes(bars - 1) ? mix.dropout : false,
    });
  }

  return (
    <>
      <div className="rg-sub">
        {partLabel(part)} · {partRange(song, idx)} · {song.bpm} BPM · 기존 음표를 유지하면서 파트가
        들어오고 쉬는 시점을 바꿔요.
      </div>
      <div className="tx-body">
        <div className="tx-tools" role="group" aria-label="에너지 빠른 설정">
          {bars === 1
            ? [20, 40, 55, 70, 100].map((n) => (
                <button key={n} disabled={allLocked} onClick={() => setLevels([n])}>
                  {n}%
                </button>
              ))
            : shapeNames.map((name, i) => (
                <button
                  key={name}
                  disabled={allLocked || bars < [2, 2, 3, 4, 3][i]}
                  onClick={() => setLevels(curve(name, bars))}
                >
                  {name}
                </button>
              ))}
          <button
            disabled={allLocked}
            title="잠그지 않은 마디를 구간 기본 에너지와 자동 편성으로 되돌리고 마지막 한 박 쉼을 해제해요."
            onClick={reset}
          >
            구간 기본값
          </button>
          <button
            disabled={!count && !locked.length}
            onClick={() => {
              setLocked([]);
              update(initial(part));
            }}
          >
            원본 복원
          </button>
        </div>
        <EnergyCurve
          {...{ levels, locked, first, selected, active, select }}
          change={setLevels}
          preview={draw}
        />
        <div className="rg-checks tx-level">
          <label>
            {first + selected}마디
            <input
              type="range"
              min={0}
              max={100}
              value={levels[selected]}
              disabled={locked.includes(selected)}
              aria-label="선택 마디 에너지"
              onChange={(e) =>
                setLevels(mix.levels.map((n, i) => (i === selected ? +e.target.value : n)))
              }
            />
            <b>{levels[selected]}%</b>
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!shown.dropout}
              disabled={locked.includes(bars - 1)}
              onChange={(e) => update({ dropout: e.target.checked })}
            />
            마지막 한 박 모두 쉬기
          </label>
        </div>
        <p className="tx-hint">
          자동 편성은 0%에도 멜로디가 들려요. 25%부터 화음, 45%부터 베이스, 60%부터 킥·스네어 큰박,
          80%부터 전체 드럼이 합류해요. 직접 정한 합류·쉼은 에너지를 바꿔도 유지돼요.
        </p>
        <div className="rg-checks tx-tools">
          <b>파트 편성</b>
          <div className="tx-brush" role="group" aria-label="칸에 적용할 설정">
            {(Object.keys(brushes) as (keyof typeof brushes)[]).map((b) => (
              <button key={b} aria-pressed={brush === b} onClick={() => setBrush(b)}>
                {b}
              </button>
            ))}
          </div>
          {bars > 1 && (
            <label>
              <input
                type="checkbox"
                checked={through}
                onChange={(e) => setThrough(e.target.checked)}
              />
              이후 마디까지
            </label>
          )}
          <button
            disabled={!hasManual}
            title="에너지 곡선과 잠근 마디를 유지하고 수동으로 정한 합류와 쉼을 해제해요."
            onClick={() => update(automaticParts())}
          >
            파트 모두 자동
          </button>
          {!!locked.length && (
            <button
              onClick={() => {
                setOriginal(false);
                setLocked([]);
              }}
            >
              잠금 모두 해제
            </button>
          )}
        </div>
        <div
          className="tx-grid"
          ref={viewport}
          onPointerMove={dragPaint}
          onPointerUp={endPaint}
          onPointerCancel={endPaint}
          onLostPointerCapture={endPaint}
          style={{ gridTemplateColumns: '58px repeat(' + bars + ', minmax(52px,1fr))' }}
        >
          <b>마디 · 잠금</b>
          {levels.map((_, i) => {
            const fixed = locked.includes(i);
            const Icon = fixed ? LockKeyhole : LockKeyholeOpen;
            return (
              <div className="tx-column" key={i}>
                <button
                  type="button"
                  aria-label={first + i + '마디 파트 선택'}
                  aria-pressed={selected === i}
                  data-change={changed[i]}
                  aria-current={active === i ? 'step' : undefined}
                  onClick={() => select(i)}
                >
                  {first + i}
                </button>
                <button
                  type="button"
                  aria-label={first + i + '마디 원본 잠금'}
                  title={fixed ? '잠금 해제' : '원본으로 잠금'}
                  aria-pressed={fixed}
                  className="tx-lock"
                  onClick={() => toggle(i)}
                >
                  <Icon size={14} />
                </button>
              </div>
            );
          })}
          {[...layers, ...(shown.orchestra ?? []).map((_, j) => j)].map((layer) => {
            const voice = typeof layer === 'number' ? shown.orchestra?.[layer] : undefined;
            const name =
              typeof layer === 'number'
                ? layer + 1 + ' ' + catalog[voice!.instrument].name
                : names[layer];
            return (
              <div key={typeof layer === 'number' ? 'extra-' + layer : layer} className="tx-row">
                <b title={name}>
                  <span>{name}</span>
                </b>
                {levels.map((_, i) => {
                  const mode =
                    typeof layer === 'number'
                      ? enabled(shown, voice!, i)
                        ? 'full'
                        : 'off'
                      : layerMode(shown, i, layer);
                  const manual =
                    typeof layer === 'number'
                      ? (voice!.bars[i] ?? undefined)
                      : shown.texture?.[i]?.layers?.[layer];
                  const label =
                    manual === undefined
                      ? mode === 'beat'
                        ? '큰박'
                        : mode === 'full'
                          ? '자동'
                          : '–'
                      : manual
                        ? '합류'
                        : '쉼';
                  const value = brush === '전환' ? !(manual ?? mode !== 'off') : brushes[brush];
                  const sounds = audible[i].has(layer);
                  const text =
                    first +
                    i +
                    '마디 ' +
                    name +
                    ' · ' +
                    (label === '–' ? '자동 쉼' : label) +
                    (sounds ? ' · 소리 있음' : ' · 소리 없음');
                  return (
                    <button
                      key={i}
                      aria-label={text}
                      title={text}
                      disabled={locked.includes(i)}
                      data-mode={manual === undefined ? mode : manual ? 'join' : 'rest'}
                      data-audible={sounds}
                      data-selected={selected === i}
                      aria-current={active === i ? 'step' : undefined}
                      onPointerDown={(e) => beginPaint(e, layer, i, value)}
                      onClick={(e) => {
                        // Pointer input is handled on press. Keep keyboard and assistive activation.
                        if (e.detail === 0) applyCell(layer, i, value);
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        <p className="tx-hint">
          칸을 눌러 켜고 끄거나 가로로 끌어 보세요. ● 실제 연주 · – 자동 쉼 · 빈 파트는 합류해도
          소리가 나지 않아요.
        </p>
      </div>
      <SectionPreview
        {...{ editor, arranged, draft, scope, setScope, close }}
        bar={selected}
        kind="텍스처"
        comparison={{ original, choose: setOriginal, span: loopSpan }}
        changed={count}
        notice={
          <p className="tx-status" role="status">
            {listening && (original ? '원본 재생 중 · ' : '후보 재생 중 · ')}
            {count ? count + '마디 변경' : '원본과 같아요'} · 후보 {first + selected}마디{' '}
            {audible[selected].size}파트 연주
            {locked.length > 0 && ' · ' + locked.length + '마디 잠금'}
            {locked.includes(selected) && ' · 잠긴 마디예요. 자물쇠를 누르면 편집할 수 있어요.'}
            {outsideLoop && ' · 이 마디는 루프 밖에 있어요. 듣기 범위에서 선택 마디를 고르세요.'}
          </p>
        }
      />
    </>
  );
}
