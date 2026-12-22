import { useEffect, useMemo, useRef, useState } from 'react';
import { LockKeyhole, LockKeyholeOpen } from 'lucide-react';
import { enabled } from '../../music/orchestra';
import { voices } from '../../music/instruments';
import { levelsOf } from '../../music/energy';
import { partBarSteps, partLabel, partRange } from '../../music/song';
import { layerMode, layers } from '../../music/texture';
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

const brushes = { 합류: true, 쉼: false, 자동: undefined };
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
  const { stop } = transport;
  useEffect(() => () => stop(), [stop]);
  const [scope, setScope] = useState<Scope>('합주');
  const [mix, setMix] = useState(() => initial(part));
  const [selected, selectBar] = useState(editor.bar);
  const [locked, setLocked] = useState<number[]>([]);
  const [brush, setBrush] = useState<keyof typeof brushes>('쉼');
  const [through, setThrough] = useState(false);
  const {
    draft,
    part: proposed,
    changed,
    count,
  } = useMemo(() => design(song, idx, mix, locked), [song, idx, mix, locked]);
  const original = playing === 'texture-original';
  const shown = original ? part : proposed;
  const score = original ? song : draft;
  const audible = useMemo(() => audibleLayers(score, idx), [score, idx]);
  const levels = levelsOf(shown);
  const bars = levels.length;
  const size = partBarSteps(part);
  const first = offset / size + 1;
  const current = Math.floor((transport.step - offset) / size);
  const active =
    (original || playing === 'texture-candidate') && current >= 0 && current < bars ? current : -1;
  const allLocked = locked.length === bars;
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const grid = viewport.current;
    if (!grid) return;
    const bar = active < 0 ? selected : active;
    const cell = grid.querySelectorAll('button')[bar];
    if (!cell) return;
    const left = cell.offsetLeft - grid.firstElementChild!.clientWidth;
    const right = cell.offsetLeft + cell.offsetWidth - grid.clientWidth;
    if (left < grid.scrollLeft) grid.scrollLeft = left;
    else if (right > grid.scrollLeft) grid.scrollLeft = right;
  }, [selected, active]);

  function select(i: number) {
    stop();
    selectBar(i);
  }
  function toggle(i: number) {
    select(i);
    setLocked(locked.includes(i) ? locked.filter((x) => x !== i) : [...locked, i]);
  }
  function update(patch: Partial<Mix>) {
    stop();
    setMix({ ...mix, ...patch });
  }
  function setLevels(values: number[]) {
    update({ levels: mix.levels.map((n, i) => (locked.includes(i) ? n : values[i])) });
  }
  function reset() {
    update({
      levels: mix.levels.map((n, i) => (locked.includes(i) ? n : (part.energy ?? 100))),
      voices: mix.voices.map((row) => row.map((n, i) => (locked.includes(i) ? n : null))),
      overrides: mix.overrides.map((row, i) => (locked.includes(i) ? row : {})),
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
          editLevels={levelsOf(proposed)}
          change={setLevels}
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
          자동 편성은 멜로디부터 시작해 25%에 화음, 45%에 베이스, 60%에 킥·스네어 큰박, 80%에 전체
          드럼이 합류해요.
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
          {!!locked.length && (
            <button
              onClick={() => {
                stop();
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
          style={{ gridTemplateColumns: '58px repeat(' + bars + ', minmax(52px,1fr))' }}
        >
          <b>원본 잠금</b>
          {levels.map((_, i) => {
            const fixed = locked.includes(i);
            const Icon = fixed ? LockKeyhole : LockKeyholeOpen;
            return (
              <button
                key={i}
                aria-label={first + i + '마디 원본 잠금'}
                aria-pressed={fixed}
                data-change={changed[i]}
                aria-current={active === i ? 'step' : undefined}
                className="tx-lock"
                onClick={() => toggle(i)}
              >
                <Icon size={12} />
                {first + i}
              </button>
            );
          })}
          {[...layers, ...(shown.orchestra ?? []).map((_, j) => j)].map((layer) => {
            const voice = typeof layer === 'number' ? shown.orchestra?.[layer] : undefined;
            const name =
              typeof layer === 'number'
                ? layer + 1 + ' ' + voices[voice!.instrument].split(' · ')[0]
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
                      onClick={() => {
                        select(i);
                        setMix(paint(mix, layer, brushes[brush], i, through, locked));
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
          설정을 고르고 칸을 누르세요. ● 실제 연주 · – 자동 쉼 · 합류해도 음표가 없거나 음량이 0이면
          소리가 나지 않아요.
        </p>
      </div>
      <SectionPreview
        {...{ editor, arranged, draft, scope, setScope, close }}
        bar={selected}
        kind="텍스처"
        changed={count}
        notice={
          <p className="tx-status" role="status">
            {original
              ? '원본 재생 중'
              : playing === 'texture-candidate'
                ? '후보 재생 중'
                : count
                  ? count + '마디 변경'
                  : '원본과 같아요'}{' '}
            · {first + selected}마디 {audible[selected].size}파트 연주
            {locked.length > 0 && ' · ' + locked.length + '마디 잠금'}
          </p>
        }
      />
    </>
  );
}
