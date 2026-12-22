import { useEffect, useMemo, useState } from 'react';
import { partLabel, partBarSteps, partBars, partRange } from '../../music/song';
import { pitchName, pitchRows } from '../../music/pitches';
import { keyName } from '../../music/tonality';
import { layerMode } from '../../music/texture';
import {
  sources,
  techniques,
  forms,
  contours,
  intervals,
  rhythms,
} from '../../music/sectionMelody/types';
import {
  defaults,
  design,
  maxTarget,
  protection,
  sourceBars,
  type Options,
} from '../../music/sectionMelody/design';
import type { Scope } from '../../music/sectionPreview';
import type { Editor } from './Composer';
import SectionPreview from './SectionPreview';
import MelodyMap from './MelodyMap';
import './section-designer.css';
import './melody-designer.css';

const fields = [
  ['form', '악구 구조', forms],
  ['technique', '발전 기법', techniques],
  ['contour', '선율 윤곽', contours],
  ['interval', '음정 성격', intervals],
] as const;
const pitches = [...pitchRows].reverse();
function pitchOptions(low = 36, high = 96) {
  return pitches
    .filter((n) => low <= n && n <= high)
    .map((n) => (
      <option key={n} value={n}>
        {pitchName(n)}
      </option>
    ));
}

export default function MelodyDesigner({
  editor,
  arranged,
  close,
}: {
  editor: Editor;
  arranged: boolean;
  close: () => void;
}) {
  const { song, idx, part, offset, transport, playing } = editor;
  const { stop } = transport;
  useEffect(() => () => stop(), [stop]);
  const [settings, setSettings] = useState(() => defaults(song, idx));
  const [variant, setVariant] = useState(0);
  const [scope, setScope] = useState<Scope>('합주');
  const { target, start, span, source, low, high, center, peak, motif } = settings;
  const total = partBars(part);
  const size = partBarSteps(part);
  const first = offset / size + 1;
  const own = source === '내 마디';
  const filled = useMemo(() => sourceBars(part), [part]);
  const limit = maxTarget(song, idx);
  const result = useMemo(() => design(song, idx, settings), [song, idx, settings]);
  const { choices, locked, protectedBars } = result;
  const choice = choices.find((c) => c.variant === variant) ?? choices[0];
  const { draft, count, changed, bars } = choice;
  const original = playing === 'melody-original';
  const active =
    (original || playing === 'melody-candidate') && transport.step >= 0
      ? Math.floor((transport.step - offset) / size)
      : -1;
  const peakMissing = peak !== null && !bars[peak].notes.length;
  const allLocked = locked.length === target;
  function update(patch: Partial<Options>) {
    stop();
    const next = { ...settings, ...patch };
    const length = next.source === '내 마디' ? total - next.start : next.target;
    next.span = Math.min(next.span, length);
    if (patch.target !== undefined) {
      next.locked = next.locked.filter((i) => i < next.target);
      if (next.target > target && own && span === target) next.keepSource = true;
    }
    if (
      next.peak !== null &&
      (next.peak >= next.target || protection(part, next).locked.includes(next.peak))
    )
      next.peak = null;
    setSettings(next);
  }
  function toggle(bar: number) {
    update({
      locked: settings.locked.includes(bar)
        ? settings.locked.filter((i) => i !== bar)
        : [...settings.locked, bar],
    });
  }
  return (
    <>
      <div className="rg-sub">
        {partLabel(part)}　·　{partRange(song, idx)}　·　{keyName(song)}　·　{song.bpm} BPM
      </div>
      <div className="rg-controls">
        <div className="rg-fields md-fields">
          <label>
            출발 소재
            <select
              value={source}
              onChange={(e) => update({ source: e.target.value as Options['source'] })}
            >
              {sources.map((name) => (
                <option key={name} disabled={name === '내 마디' && !filled.length}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            구간 길이
            <select value={target} onChange={(e) => update({ target: Number(e.target.value) })}>
              {Array.from({ length: limit - total + 1 }, (_, i) => (
                <option key={i} value={total + i}>
                  {total + i}마디{i ? '' : ' (현재)'}
                </option>
              ))}
            </select>
          </label>
          {own && (
            <label>
              시작 마디
              <select value={start} onChange={(e) => update({ start: Number(e.target.value) })}>
                {filled.map((i) => (
                  <option key={i} value={i}>
                    {first + i}마디
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {own ? '소재 길이' : '악구 길이'}
            <select value={span} onChange={(e) => update({ span: Number(e.target.value) })}>
              {Array.from({ length: Math.min(4, own ? total - start : target) }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}마디
                </option>
              ))}
            </select>
          </label>
          {!own && source === '모티프' && (
            <label>
              모티프 음 수
              <select
                value={motif.length}
                onChange={(e) =>
                  update({
                    motif: Array.from(
                      { length: Number(e.target.value) },
                      (_, i) => motif[i] ?? motif[0],
                    ),
                  })
                }
              >
                {[3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}음
                  </option>
                ))}
              </select>
            </label>
          )}
          {!own && source === '새 선율' && (
            <PeakSelect {...{ first, target, peak, locked, update }} />
          )}
        </div>
        {source === '모티프' && (
          <div className="md-motif" role="group" aria-label="모티프 음높이">
            {motif.map((n, i) => (
              <label key={i}>
                {i + 1}번째 음
                <select
                  value={n}
                  onChange={(e) => {
                    const midi = Number(e.target.value);
                    update({ motif: motif.map((p, j) => (i === j ? midi : p)) });
                    transport.preview(midi, part.instrument);
                  }}
                >
                  {pitchOptions()}
                </select>
              </label>
            ))}
          </div>
        )}
        <div className="rg-fields md-fields">
          {fields.map(([field, label, values]) => (
            <label key={field}>
              {label}
              <select
                value={settings[field]}
                disabled={field === 'form' && settings.technique !== '자동'}
                onChange={(e) => update({ [field]: e.target.value })}
              >
                {values.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="md-options">
          <label>
            리듬
            <select
              value={settings.rhythm}
              onChange={(e) => update({ rhythm: e.target.value as Options['rhythm'] })}
            >
              {rhythms.map((r) => (
                <option key={r} disabled={r === '기존 리듬' && !filled.length}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          {source !== '새 선율' && <PeakSelect {...{ first, target, peak, locked, update }} />}
          <div className="rg-checks">
            {own && (
              <label>
                <input
                  type="checkbox"
                  checked={settings.keepSource}
                  onChange={(e) => update({ keepSource: e.target.checked })}
                />
                소재 마디 보호
              </label>
            )}
            <label>
              <input
                type="checkbox"
                checked={settings.protect}
                disabled={!filled.length}
                onChange={(e) => update({ protect: e.target.checked })}
              />
              기존 멜로디 보호
            </label>
            <label>
              <input
                type="checkbox"
                disabled={!part.harmony.chords.some(Boolean)}
                checked={settings.followChords}
                onChange={(e) => update({ followChords: e.target.checked })}
              />
              코드 반영
            </label>
          </div>
        </div>
        <details className="md-range">
          <summary>
            음역 {pitchName(low)} – {pitchName(high)} · 중심 {pitchName(center)}
          </summary>
          <div className="rg-fields">
            <label>
              최저음
              <select
                value={low}
                onChange={(e) =>
                  update({ low: +e.target.value, center: Math.max(center, +e.target.value) })
                }
              >
                {pitchOptions(36, high - 1)}
              </select>
            </label>
            <label>
              중심음
              <select value={center} onChange={(e) => update({ center: +e.target.value })}>
                {pitchOptions(low, high)}
              </select>
            </label>
            <label>
              최고음
              <select
                value={high}
                onChange={(e) =>
                  update({ high: +e.target.value, center: Math.min(center, +e.target.value) })
                }
              >
                {pitchOptions(low + 1, 96)}
              </select>
            </label>
          </div>
        </details>
        <div className="md-choices" role="group" aria-label="멜로디 후보 비교">
          {choices.map((c, i) => (
            <button
              key={c.variant}
              aria-pressed={choice === c}
              onClick={() => {
                stop();
                setVariant(c.variant);
              }}
            >
              후보 {i + 1}
            </button>
          ))}
          <small role="status">
            {count ? count + '마디 변경' : allLocked ? '모든 마디가 보호돼요.' : '원본과 같아요'}
            {!allLocked && locked.length > 0 ? ' · ' + locked.length + '마디 잠금' : ''}
          </small>
          {settings.locked.length > 0 && (
            <button onClick={() => update({ locked: [] })}>잠금 해제</button>
          )}
        </div>
        <MelodyMap
          part={result.part}
          draft={draft.parts[idx]}
          {...{ first, active, original, bars, locked, protectedBars, changed, peak, toggle }}
        />
        <div className="rg-notes">
          {target > total && (
            <p>적용하면 {target - total}마디가 늘어나요. 추가한 마디에는 멜로디만 들어가요.</p>
          )}
          {allLocked && (
            <p>
              보호를 끄거나 마디 잠금을 풀어 보세요.
              {limit > target ? ' 구간 길이를 늘려 뒷부분을 채울 수도 있어요.' : ''}
            </p>
          )}
          {source === '모티프' && span * size < motif.length && (
            <p>모든 음을 넣으려면 악구 길이나 박자 분할을 늘려 주세요.</p>
          )}
          {settings.rhythm === '기존 리듬' && (
            <p>음이 있는 마디의 시작 위치와 길이를 유지하고 빈 마디에는 소재의 리듬을 써요.</p>
          )}
          {settings.technique !== '자동' && (
            <p>선택한 기법을 적용해요. 악구 구조에 맞춰 기법을 섞으려면 ‘자동’을 고르세요.</p>
          )}
          {peakMissing && <p>절정으로 고른 마디에 시작하는 음이 없어요. 다른 마디를 선택하세요.</p>}
          {scope !== '멜로디만' &&
            (!part.volumes.melody ||
              part.dropout ||
              draft.parts[idx].harmony.chords.some(
                (_, i) => layerMode(draft.parts[idx], i, 'melody') === 'off',
              )) && <p>일부 음이 들리지 않으면 ‘멜로디만’으로 비교하세요.</p>}
        </div>
      </div>
      <SectionPreview
        editor={editor}
        arranged={arranged}
        kind="멜로디"
        draft={draft}
        changed={count}
        scope={scope}
        setScope={setScope}
        close={close}
      />
    </>
  );
}

function PeakSelect({
  first,
  target,
  peak,
  locked,
  update,
}: {
  first: number;
  target: number;
  peak: number | null;
  locked: number[];
  update: (patch: Partial<Options>) => void;
}) {
  return (
    <label>
      절정 마디
      <select
        value={peak ?? ''}
        onChange={(e) => update({ peak: e.target.value === '' ? null : +e.target.value })}
      >
        <option value="">자동</option>
        {Array.from({ length: target }, (_, i) => (
          <option key={i} value={i} disabled={locked.includes(i)}>
            {first + i}마디
          </option>
        ))}
      </select>
    </label>
  );
}
