import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Copy, LockKeyhole, Play, Plus, Square, Trash2 } from 'lucide-react';
import type { Editor } from '../compose/Composer';
import { useLivePreview } from '../compose/useLivePreview';
import { forms, type FormId } from '../../music/forms';
import { transformations, type Transformation } from '../../music/development';
import { barGrid } from '../../music/meter';
import { sectionLevel } from '../../music/energy';
import {
  roles,
  partBars,
  partLabel,
  songBars,
  songDuration,
  maxSongBars,
  type Role,
} from '../../music/song';
import {
  assemble,
  arcs,
  contour,
  durationTarget,
  fit,
  layout,
  naturalBars,
  placement,
  total,
  type Placement,
} from '../../music/structure/design';
import './structure-designer.css';

function caption(r: Placement) {
  return r.label.trim() || partLabel({ ...r.seed, label: undefined, role: r.role });
}

export default function StructureDesigner({
  editor,
  close,
}: {
  editor: Editor;
  close: () => void;
}) {
  const { song, idx, transport, playing } = editor;
  const { stop } = transport;
  const [rows, setRows] = useState(() => layout(song, 'current'));
  const [index, select] = useState(idx);
  const [form, setForm] = useState<FormId | 'current'>('current');
  const [unit, setUnit] = useState('마디');
  const [target, setTarget] = useState(String(songBars(song)));
  const [loop, setLoop] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const draft = useMemo(() => assemble(song, rows), [rows, song]);
  const changed = useMemo(
    () => draft && JSON.stringify(draft.parts) !== JSON.stringify(song.parts),
    [draft, song],
  );
  const row = rows[index];
  const length = total(rows);
  const desired = unit === '초' ? durationTarget(song, Number(target)) : Number(target);
  const fitted = fit(rows, desired);
  const minimum = rows.reduce((n, r) => n + (r.locked ? r.bars : 1), 0);
  const allLocked = rows.every((r) => r.locked);
  const themes = song.themes ?? [];
  const library = [...themes, ...song.parts];
  const from = library.indexOf(row.seed);
  const levels = rows.map((r, i) =>
    draft ? sectionLevel(draft.parts[i]) : (r.energy ?? sectionLevel(r.seed)),
  );
  const start = total(rows.slice(0, index));
  const { steps } = barGrid(song.meter);
  const current =
    playing.startsWith('design-') && playing !== 'design-before'
      ? Math.floor(transport.step / steps)
      : -1;
  const trimmed = rows.filter((r) => r.bars < naturalBars(r)).length;
  const extended = rows.filter((r) => r.bars > naturalBars(r)).length;
  useEffect(() => () => stop(), [stop]);
  useEffect(() => {
    const el = strip.current;
    const item = el?.children[index] as HTMLElement | undefined;
    if (
      el &&
      item &&
      (item.offsetLeft < el.scrollLeft ||
        item.offsetLeft + item.offsetWidth > el.scrollLeft + el.clientWidth)
    )
      el.scrollLeft = item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2;
  }, [index, rows]);
  function update(next: Placement[], i = index) {
    setRows(next);
    select(i);
  }
  function patch(change: Partial<Placement>) {
    update(rows.map((r, i) => (i === index ? { ...r, ...change } : r)));
  }
  function move(delta: number) {
    const next = rows.slice();
    next.splice(index, 1);
    next.splice(index + delta, 0, row);
    update(next, index + delta);
  }
  function insert(r: Placement) {
    const next = rows.slice();
    next.splice(index + 1, 0, r);
    update(next, index + 1);
  }
  function load(id: typeof form) {
    const next = layout(song, id);
    setForm(id);
    update(next, id === 'current' ? idx : 0);
    setTarget(String(Math.min(maxSongBars, total(next))));
    setUnit('마디');
  }
  const listen = useLivePreview(transport, {
    'design-before': {
      score: song,
      range: { start: 0, end: songBars(song) * steps, loop, audition: true },
    },
    'design-all': draft && {
      score: draft,
      range: { start: 0, end: length * steps, loop, audition: true },
    },
    'design-section': draft && {
      score: draft,
      range: { start: start * steps, end: (start + row.bars) * steps, loop, audition: true },
    },
  });
  let pos = 0;
  return (
    <div className="sd-content">
      <div className="sd-summary">
        <span>
          현재 {songBars(song)}마디 · {songDuration(song)}
        </span>{' '}
        →{' '}
        <b>
          초안 {rows.length}구간 · {length}마디 {draft ? ' · ' + songDuration(draft) : ''}
        </b>
        <button onClick={() => load('current')}>원래 구성으로</button>
      </div>
      <div className="sd-plan">
        <label>
          구성 시작점
          <select value={form} onChange={(e) => load(e.target.value as typeof form)}>
            <option value="current">현재 곡</option>
            {Object.entries(forms).map(([id, f]) => (
              <option key={id} value={id}>
                보관함 · {f.title}
              </option>
            ))}
          </select>
        </label>
        <div className="sd-target">
          <label>
            목표 길이
            <input
              type="number"
              min={1}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <select aria-label="목표 단위" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option>마디</option>
            <option>초</option>
          </select>
          <button disabled={!fitted || length === desired} onClick={() => fitted && update(fitted)}>
            {unit === '초' && desired > 0 ? desired + '마디로 ' : ''}길이 배분
          </button>
        </div>
      </div>
      <p className="sd-hint" role="status">
        {!fitted
          ? allLocked
            ? '길이 고정을 풀면 다시 배분할 수 있어요.'
            : '목표를 ' + minimum + '~' + maxSongBars + '마디 안에 맞춰 주세요.'
          : form === 'current'
            ? '고정한 구간을 제외하고 기존 길이에 비례해 배분해요. 형식을 바꾸면 초안이 새로 만들어져요.'
            : forms[form].sequence + ' · 보관함에 없는 주제는 첫 주제의 변주를 사용해요.'}
      </p>
      <div className="sd-strip" ref={strip} aria-label="구간별 길이와 에너지">
        {rows.map((r, i) => {
          const first = pos;
          pos += r.bars;
          const range = (first + 1 === pos ? pos : first + 1 + '–' + pos) + '마디';
          return (
            <button
              key={i}
              aria-pressed={i === index}
              data-playing={current >= first && current < pos}
              style={{ flex: r.bars + ' 0 0' }}
              title={range + ' · ' + caption(r)}
              onClick={() => {
                select(i);
              }}
            >
              <i style={{ height: levels[i] + '%' }} />
              <span>
                {i + 1} {r.locked && <LockKeyhole size={11} />} · {levels[i]}%
              </span>
              <strong>{caption(r)}</strong>
              <span>{range}</span>
            </button>
          );
        })}
      </div>
      <div className="sd-actions sd-arcs">
        <b>에너지 흐름</b>
        {Object.entries(arcs).map(([key, title]) => (
          <button
            key={key}
            disabled={allLocked || rows.length < 2}
            onClick={() => update(contour(rows, key as keyof typeof arcs))}
          >
            {title}
          </button>
        ))}
      </div>
      <section className="sd-panel">
        <div className="sd-actions">
          <strong>{index + 1}번 구간</strong>
          <button disabled={!index} onClick={() => move(-1)} aria-label="앞으로 이동">
            <ArrowLeft size={15} />
          </button>
          <button
            disabled={index === rows.length - 1}
            onClick={() => move(1)}
            aria-label="뒤로 이동"
          >
            <ArrowRight size={15} />
          </button>
          <button
            disabled={rows.length >= maxSongBars}
            onClick={() => insert({ ...row, locked: false })}
          >
            <Copy size={14} />
            복제
          </button>
          <button
            disabled={rows.length >= maxSongBars}
            onClick={() => insert(placement(themes[0] ?? song.parts[0]))}
          >
            <Plus size={14} />
            주제 추가
          </button>
          <button
            disabled={rows.length === 1}
            onClick={() =>
              update(
                rows.filter((_, i) => i !== index),
                Math.max(0, index - 1),
              )
            }
            aria-label="선택 구간 삭제"
          >
            <Trash2 size={14} />
          </button>
        </div>
        <div className="sd-fields">
          <label>
            연주 소재
            <select
              value={from}
              onChange={(e) => {
                const seed = library[Number(e.target.value)];
                patch({ seed, bars: row.locked ? row.bars : partBars(seed), variation: undefined });
              }}
            >
              {from < 0 && <option value={-1}>첫 주제 변주</option>}
              <optgroup label="주제 보관함">
                {themes.map((p, i) => (
                  <option value={i} key={i}>
                    {partLabel(p)} · {partBars(p)}마디
                  </option>
                ))}
              </optgroup>
              <optgroup label="현재 곡">
                {song.parts.map((p, i) => (
                  <option value={themes.length + i} key={i}>
                    {i + 1}. {partLabel(p)}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <label>
            구간 이름
            <input
              maxLength={60}
              placeholder={caption(row)}
              value={row.label}
              onChange={(e) => patch({ label: e.target.value })}
            />
          </label>
          <label>
            역할
            <select value={row.role} onChange={(e) => patch({ role: e.target.value as Role })}>
              {roles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            변주
            <select
              value={row.variation ?? ''}
              onChange={(e) => {
                const variation = (e.target.value || undefined) as Transformation | undefined;
                patch({
                  variation,
                  bars:
                    !row.locked && row.bars === naturalBars(row)
                      ? naturalBars({ ...row, variation })
                      : row.bars,
                });
              }}
            >
              <option value="">원곡 그대로</option>
              {Object.entries(transformations).map(([id, t]) => (
                <option key={id} value={id}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            길이 (마디)
            <select value={row.bars} onChange={(e) => patch({ bars: Number(e.target.value) })}>
              {Array.from({ length: Math.max(maxSongBars, row.bars) }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
          <label>
            에너지 {levels[index]}%
            <input
              type="range"
              min="0"
              max="100"
              value={levels[index]}
              onChange={(e) => patch({ energy: Number(e.target.value) })}
            />
          </label>
        </div>
        <label className="sd-check">
          <input
            type="checkbox"
            checked={row.locked}
            onChange={(e) => patch({ locked: e.target.checked })}
          />
          길이 배분과 에너지 흐름에서 이 구간 고정
        </label>
      </section>
      <p className="sd-hint" role="status">
        {!draft
          ? '최대 ' +
            maxSongBars +
            '마디까지 적용할 수 있어요. 목표 길이를 배분하거나 구간을 줄여 주세요.'
          : trimmed || extended
            ? '소재의 뒷부분 생략 ' +
              trimmed +
              '구간 · 반복 연장 ' +
              extended +
              '구간. 보관함의 원본은 유지돼요.'
            : '구조 적용을 누르기 전까지 현재 곡은 바뀌지 않아요.'}
      </p>
      <footer className="sd-actions">
        {['현재 곡', '초안 전체', '선택 구간'].map((label, i) => {
          const key = ['before', 'all', 'section'][i],
            active = playing === 'design-' + key;
          return (
            <button
              key={key}
              aria-pressed={active}
              disabled={i > 0 && !draft}
              onClick={() => listen('design-' + key)}
            >
              {active ? <Square size={13} /> : <Play size={13} />}
              {active ? '정지' : label}
            </button>
          );
        })}
        <label className="sd-check">
          <input
            type="checkbox"
            checked={loop}
            onChange={(e) => {
              setLoop(e.target.checked);
            }}
          />
          반복
        </label>
        <button
          className="sd-apply"
          disabled={!changed}
          onClick={() => {
            if (draft) {
              editor.change(draft, index, 0);
              close();
              editor.notify('곡 전체 구조를 적용했어요. 되돌리기로 이전 구성에 돌아갈 수 있어요.');
            }
          }}
        >
          구조 적용
        </button>
      </footer>
    </div>
  );
}
