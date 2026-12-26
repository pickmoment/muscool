import { lazy, Suspense, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Play, Square } from 'lucide-react';
import {
  applyMeasureCandidate,
  measureLabel,
  recommendMeasure,
  type MeasureCandidate,
} from '../../music/measure';
import { makeContext, type Context } from '../../music/candidates/context';
import { autoBassline } from '../../music/bassline';
import { pitchName } from '../../music/pitches';
import { compareOrder, isCurrent, ranked, type Engine } from '../../music/candidates/rank';
import { audition, type Scope } from '../../music/candidates/audition';
import { drumNames, drumOrder, partBars } from '../../music/song';
import { layerMode } from '../../music/texture';
import { CHORDS } from '../../music/chords';
import { useLivePreview } from './useLivePreview';
import type { Editor } from './Composer';
import './candidates.css';

type Props = {
  editor: Editor;
  element: MeasureCandidate['element'];
  guided: boolean;
  filled: boolean;
  crossSections: boolean;
  comparison?: {
    active?: number;
    change: (value: CandidatePreview | null) => void;
    close: () => void;
  };
};

export type CandidatePreview = { score: Editor['song']; start: number; end: number; index: number };

function describeChanges({ part, bar, grid }: Context, candidate: MeasureCandidate) {
  const start = bar * grid.steps;
  if (candidate.element === '화음')
    return (part.harmony.chords[bar] ?? '쉼') + ' → ' + candidate.chord;
  if (candidate.element === '리듬') {
    return drumOrder
      .flatMap((id) => {
        const count = part.drums[id]
          .slice(start, start + grid.steps)
          .filter((on, i) => on !== candidate.hits[id].includes(i)).length;
        return count ? [drumNames[id] + ' ' + count + '칸'] : [];
      })
      .join(' · ');
  }
  const bass = candidate.element === '베이스' && (part.bassline ?? autoBassline(part, grid));
  const label = (n: number | null) => (n === null ? '쉼' : pitchName(n));
  const changes = [];
  for (let i = 0; i < grid.steps; i++) {
    const previous = (bass || part.melody)[start + i];
    const note =
      candidate.element === '멜로디' ? candidate.notes.find((n) => n.step === i) : undefined;
    const next = candidate.element === '베이스' ? candidate.bassline[i] : (note?.midi ?? null);
    if (previous !== next) changes.push(`${i + 1}칸 ${label(previous)} → ${label(next)}`);
    else if (note && note.length !== part.lengths[start + i])
      changes.push(`${label(previous)} 길이 ${note.length}칸`);
  }
  return (
    changes.slice(0, 2).join(' · ') + (changes.length > 2 ? ` 외 ${changes.length - 2}곳` : '')
  );
}

function loadEngine(load: () => Promise<{ default: Engine; basicDrumCandidates?: Engine }>) {
  return lazy(async () => {
    const { default: generate, basicDrumCandidates } = await load();
    return {
      default: (props: Props) => (
        <Choices {...props} generate={generate} presets={basicDrumCandidates} />
      ),
    };
  });
}
const engines = {
  멜로디: loadEngine(() => import('../../music/candidates/melody')),
  리듬: loadEngine(() => import('../../music/candidates/rhythm')),
  화음: loadEngine(() => import('../../music/candidates/harmony')),
  베이스: loadEngine(() => import('../../music/candidates/bass')),
};

export default function CandidatePanel(props: Props) {
  if (props.guided) return <Choices {...props} />;
  const Panel = engines[props.element];
  return (
    <Suspense fallback={<p role="status">후보를 준비하고 있어요…</p>}>
      <Panel key={props.editor.idx + '-' + props.editor.bar} {...props} />
    </Suspense>
  );
}

function Pattern({ item, steps }: { item: MeasureCandidate; steps: number }) {
  if (item.element === '화음')
    return (
      <div className="ideas-tones">
        {CHORDS[item.chord].tones.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
    );
  const points =
    item.element === '리듬'
      ? drumOrder.flatMap((d, i) => item.hits[d].map((step) => ({ step, length: 1, midi: i * 5 })))
      : item.element === '베이스'
        ? item.bassline.flatMap((midi, step) => (midi === null ? [] : [{ step, length: 1, midi }]))
        : item.notes;
  const pitches = points.map((p) => p.midi);
  const high = item.element === '리듬' ? 10 : Math.max(...pitches);
  const low = item.element === '리듬' ? 0 : Math.min(...pitches);
  const dx = 180 / steps;
  return (
    <svg
      className="ideas-pattern"
      viewBox="0 0 180 30"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {points.map(({ step, midi, length }, i) => (
        <rect
          key={i}
          x={step * dx}
          y={high === low ? 13 : 3 + (20 * (high - midi)) / (high - low)}
          rx="1.8"
          width={Math.max(1, length * dx - 1.5)}
          height="4"
          fill="currentColor"
        />
      ))}
    </svg>
  );
}

function Choices({
  editor,
  element,
  filled,
  crossSections,
  guided,
  generate,
  presets,
  comparison,
}: Props & { generate?: Engine; presets?: Engine }) {
  const { song, idx, bar, offset, playing, play, part, edit, notify, transport } = editor;
  const partName = measureLabel(element);
  const [group, setGroup] = useState('');
  const [page, setPage] = useState(0);
  const [sevenths, setSevenths] = useState(false);
  const [scope, setScope] = useState<Scope>('bar');
  const context = useMemo(
    () => makeContext(song, idx, bar, sevenths, crossSections),
    [song, idx, bar, sevenths, crossSections],
  );
  const all = useMemo(() => (generate ? ranked(context, generate) : []), [context, generate]);
  const groups = [...new Set(all.map((item) => item.group))].sort((a, b) =>
    a.localeCompare(b, 'ko'),
  );
  if (presets) groups.unshift('기본');
  const current = groups.includes(group) ? group : '';
  const basic = current === '기본' && !!presets;
  const list = useMemo(
    () => (basic ? presets(context) : compareOrder(all, current)),
    [basic, context, all, current],
  );
  const pageSize = basic ? 4 : 3;
  const pages = Math.max(1, Math.ceil(list.length / pageSize));
  const activePage = Math.min(page, pages - 1);
  const startIndex = activePage * pageSize;
  const cards: MeasureCandidate[] =
    guided && element !== '베이스'
      ? recommendMeasure(song, idx, bar, element)
      : list.slice(startIndex, startIndex + pageSize);
  const number = offset / context.grid.steps + bar + 1;
  const previews = useMemo(() => {
    const prefix = 'compare-idea-' + element + '-';
    return Object.fromEntries(
      Array.from({ length: 4 }, (_, i) => {
        const item = list[startIndex + i];
        if (guided || comparison || i >= pageSize || !item) return [prefix + i, null];
        const { draft, start, end } = audition(context, item, scope);
        return [prefix + i, { score: draft, range: { start, end, audition: true, loop: false } }];
      }),
    );
  }, [context, element, guided, list, pageSize, scope, startIndex]);
  const preview = useLivePreview(transport, previews);
  function choose(name: string, nextPage = 0) {
    comparison?.change(null);
    setGroup(name);
    setPage(nextPage);
  }
  const subdued =
    element === '리듬'
      ? drumOrder.some((id) => layerMode(part, bar, id) !== 'full')
      : layerMode(
          part,
          bar,
          element === '화음' ? 'chords' : element === '베이스' ? 'bass' : 'melody',
        ) === 'off';
  const selectedIndex = comparison?.active;
  const choice = cards[selectedIndex ?? -1];
  const letter = (index: number) => String.fromCharCode(66 + index);
  function listen(index: number, range = scope) {
    const { draft, start, end } = audition(context, cards[Math.max(0, index)], range, index === -1);
    comparison?.change({ score: draft, start, end, index });
  }
  return (
    <section
      id="measure-ideas"
      tabIndex={-1}
      className="mc-measure-recommend"
      aria-label={partName + ' 후보'}
    >
      <div className="ideas-heading">
        <h3>{partName} 후보</h3>
        {!guided && (
          <>
            {element === '화음' && (
              <label className="mc-check">
                <input
                  type="checkbox"
                  checked={sevenths}
                  onChange={(e) => {
                    choose(current);
                    setSevenths(e.target.checked);
                  }}
                />
                7화음 우선 추천
              </label>
            )}
            <select
              aria-label="후보 듣기 범위"
              value={scope}
              onChange={(e) => {
                setScope(e.target.value as Scope);
                if (selectedIndex !== undefined) listen(selectedIndex, e.target.value as Scope);
              }}
            >
              <option value="solo">후보만 듣기</option>
              <option value="bar">이 마디 듣기</option>
              {(context.prev || context.next) && <option value="around">앞뒤 마디 듣기</option>}
            </select>
          </>
        )}
      </div>
      {comparison ? (
        <select
          className="ideas-filter"
          aria-label={partName + ' 후보 유형'}
          value={current}
          onChange={(e) => choose(e.target.value)}
        >
          {['', ...groups].map((name) => (
            <option value={name} key={name}>
              {name || '추천'} · {name === '기본' ? '드럼 패턴' : '후보 유형'}
            </option>
          ))}
        </select>
      ) : (
        !guided && (
          <div className="ideas-tabs" role="group" aria-label={partName + ' 후보 유형'}>
            {['', ...groups].map((name) => (
              <button key={name} aria-pressed={current === name} onClick={() => choose(name)}>
                {name || '추천'}
              </button>
            ))}
          </div>
        )
      )}
      {comparison && (
        <div className="ideas-compare">
          <button
            aria-pressed={selectedIndex === -1}
            disabled={!cards.length}
            onClick={() => listen(-1)}
          >
            <b>A</b>
            <span>현재 {partName}</span>
            <Play size={14} />
          </button>
          {cards.map((item, index) => (
            <button
              key={index}
              aria-pressed={selectedIndex === index}
              onClick={() => listen(index)}
            >
              <b>{letter(index)}</b>
              <span>{item.title}</span>
              <Pattern item={item} steps={context.grid.steps} />
            </button>
          ))}
          {choice && (
            <small role="status">
              {choice.reason}
              <strong>{describeChanges(context, choice)}</strong>
            </small>
          )}
          {!cards.length && <small>다른 유형을 선택해 보세요.</small>}
          <div className="ideas-decide">
            <button className="mc-btn" onClick={comparison.close}>
              취소
            </button>
            <button
              className="mc-primary"
              disabled={!choice || isCurrent(context, choice)}
              onClick={() => {
                comparison.close();
                edit((p) => applyMeasureCandidate(p, bar, choice, context.grid));
                notify(number + '마디에 ' + choice.title + ' 적용');
              }}
            >
              <Check size={14} />
              {choice ? letter(selectedIndex!) + ' 적용' : '후보 적용'}
            </button>
          </div>
        </div>
      )}
      {element === '리듬' ? (
        <small>적용하면 {number}마디의 드럼만 바뀌어요.</small>
      ) : element === '베이스' && !part.bassline ? (
        <small>
          적용하면 이 구간의 자동 베이스를 직접 편집할 음표로 옮기고 {number}마디만 바꿔요.
        </small>
      ) : (
        filled && <small>적용하면 이 마디의 {partName} 소리가 바뀌어요.</small>
      )}
      {!guided && (subdued || (part.dropout && bar === partBars(part) - 1)) && (
        <small>
          마디별 편성과 마지막 박 쉼에 따라 일부 음이 빠질 수 있어요. 후보만 들으면 모든 음이
          들려요.
        </small>
      )}
      {!comparison && (
        <div className="mc-measure-candidates" data-presets={basic}>
          {cards.map((item, i) => {
            const selected = basic && isCurrent(context, item);
            const id = (guided ? 'measure-candidate-' : 'compare-idea-') + element + '-' + i;
            const active = playing === id;
            const label = active
              ? '정지'
              : scope === 'solo'
                ? '후보 듣기'
                : scope === 'around'
                  ? '앞뒤 듣기'
                  : '함께 듣기';
            return (
              <div
                className="mc-measure-candidate"
                key={item.title}
                data-playing={active}
                data-selected={selected}
              >
                {!guided && (
                  <span className="ideas-group">
                    {selected ? '현재 패턴' : list[startIndex + i].group}
                  </span>
                )}
                <b>{item.title}</b>
                {!guided && <Pattern item={item} steps={context.grid.steps} />}
                <small>{item.reason}</small>
                <div className="mc-line">
                  <button
                    className="mc-btn"
                    aria-label={item.title + ' ' + label}
                    aria-pressed={active}
                    onClick={() => {
                      if (!guided) return preview(id);
                      if (active) {
                        transport.stop();
                        return;
                      }
                      const { draft, start, end } = audition(context, item, scope);
                      play(id, draft, start, end);
                    }}
                  >
                    {active ? <Square size={13} /> : <Play size={13} />}
                    {label}
                  </button>
                  <button
                    className="mc-link"
                    aria-label={item.title + ' 적용'}
                    disabled={
                      selected ||
                      (item.element === '화음' && item.chord === part.harmony.chords[bar])
                    }
                    onClick={() => {
                      edit((p) => applyMeasureCandidate(p, bar, item, context.grid));
                      notify(number + '마디에 ' + item.title + ' 적용');
                    }}
                  >
                    <Check size={14} /> 적용
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {!guided && pages > 1 && (
        <div className="ideas-paging">
          <button
            className="mc-link"
            disabled={activePage === 0}
            onClick={() => choose(current, activePage - 1)}
          >
            <ArrowLeft size={14} />
            이전 후보
          </button>
          <small aria-live="polite">
            {activePage + 1} / {pages}　·　{list.length}개
          </small>
          <button className="mc-link" onClick={() => choose(current, (activePage + 1) % pages)}>
            {activePage + 1 === pages ? '처음 후보' : '다른 후보'}
            <ArrowRight size={14} />
          </button>
        </div>
      )}
    </section>
  );
}
