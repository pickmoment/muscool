import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, LockKeyhole } from 'lucide-react';
import { partBarSteps, partLabel, partRange } from '../../music/song';
import { keyName } from '../../music/tonality';
import { layerMode } from '../../music/texture';
import { defaults, harmonyDraft, patternId, recommend } from '../../music/sectionHarmony/design';
import type { Scope } from '../../music/sectionPreview';
import SectionPreview from './SectionPreview';
import {
  colors,
  developments,
  genres,
  moods,
  type Settings,
} from '../../music/sectionHarmony/types';
import type { Editor } from './Composer';
import './section-designer.css';
import './harmony-designer.css';

const fields = [
  ['genre', '장르', ['전체', ...genres]],
  ['mood', '선호 분위기', moods],
  ['development', '발전 방식', developments],
  ['color', '화음 색채', colors],
] as const;

export default function HarmonyDesigner({
  editor,
  arranged,
  close,
}: {
  editor: Editor;
  arranged: boolean;
  close: () => void;
}) {
  const { song, idx, part, transport, playing, offset } = editor;
  const available = useMemo(() => defaults(song, idx, arranged), [song, idx, arranged]);
  const [settings, setSettings] = useState(available);
  const [selected, setSelected] = useState('');
  const [scope, setScope] = useState<Scope>('합주');
  const strip = useRef<HTMLDivElement>(null);
  const { stop } = transport;
  useEffect(() => () => stop(), [stop]);
  const from = part.harmony.chords;
  const size = partBarSteps(part);
  const first = offset / size + 1;
  const list = useMemo(
    () => recommend(song, idx, settings, selected),
    [song, idx, settings, selected],
  );
  const index = Math.max(
    0,
    list.findIndex(({ pattern }) => patternId(pattern) === selected),
  );
  const choice = list[index];
  const { draft, changed } = useMemo(() => harmonyDraft(song, idx, choice), [song, idx, choice]);
  const { locked } = settings;
  const allLocked = locked.length === from.length;
  const coded = from.flatMap((id, i) => (id && !locked.includes(i) ? [i] : []));
  const original = playing === 'harmony-original';
  const candidate = playing === 'harmony-candidate';
  const active =
    (original || candidate) && transport.step >= 0
      ? Math.floor((transport.step - offset) / size)
      : -1;
  const page = Math.floor(index / 3) * 3;
  useEffect(() => {
    const track = strip.current;
    const cell = track?.children[active] as HTMLElement | undefined;
    if (
      track &&
      cell &&
      (cell.offsetLeft < track.scrollLeft ||
        cell.offsetLeft + cell.offsetWidth > track.scrollLeft + track.clientWidth)
    )
      track.scrollLeft = cell.offsetLeft;
  }, [active]);
  function choose(n: number) {
    stop();
    setSelected(patternId(list[n].pattern));
  }
  function update(patch: Partial<Settings>) {
    stop();
    setSelected(patch.locked || patch.development || patch.color ? patternId(choice.pattern) : '');
    setSettings({ ...settings, ...patch });
  }
  return (
    <>
      <div className="rg-sub">
        {partLabel(part)}　·　{partRange(song, idx)}　·　{keyName(song)}　·　{song.bpm} BPM
      </div>
      <div className="rg-controls">
        <div className="rg-fields">
          {fields.map(([field, label, options]) => (
            <label key={field}>
              {label}
              <select
                value={settings[field]}
                disabled={field === 'development' && from.length === 1}
                onChange={(e) => update({ [field]: e.target.value })}
              >
                {options.map((o) => (
                  <option
                    key={o}
                    disabled={from.length === 1 && (o === '차용화음' || o === '대리화음')}
                  >
                    {o}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="rg-checks hd-fit">
          {(
            [
              ['melody', '멜로디 반영'],
              ['bass', '직접 입력한 베이스 반영'],
              ['connect', '앞뒤 구간 연결'],
            ] as const
          ).map(([field, label]) => (
            <label key={field}>
              <input
                type="checkbox"
                checked={settings[field]}
                disabled={!available[field]}
                onChange={(e) => update({ [field]: e.target.checked })}
              />
              {label}
            </label>
          ))}
        </div>
        {!allLocked && (
          <>
            <div className="hd-nav">
              <b>추천 진행</b>
              <button
                aria-label="이전 진행"
                disabled={index === 0}
                onClick={() => choose(index - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <select
                aria-label="전체 진행 후보"
                value={index}
                onChange={(e) => choose(Number(e.target.value))}
              >
                {list.map(({ pattern: p }, i) => (
                  <option key={patternId(p)} value={i}>
                    {i + 1}/{list.length} · {p.genre} · {p.name}
                  </option>
                ))}
              </select>
              <button
                aria-label="다음 진행"
                disabled={index + 1 === list.length}
                onClick={() => choose(index + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="hd-choices" role="group" aria-label="화성 진행 비교">
              {list.slice(page, page + 3).map(({ pattern: p, chords }, i) => (
                <button
                  key={patternId(p)}
                  aria-pressed={index === page + i}
                  onClick={() => choose(page + i)}
                >
                  <small>
                    {p.genre} · {p.name}
                  </small>
                  <b>
                    {chords
                      .slice(0, 4)
                      .map((id) => id ?? '쉼')
                      .join(' · ')}
                    {chords.length > 4 ? ' …' : ''}
                  </b>
                </button>
              ))}
            </div>
            <div className="rg-notes hd-description">
              <p>
                원형 {choice.pattern.chords.length}마디 · {choice.pattern.description}
              </p>
              {choice.reasons.length > 0 && <p>{choice.reasons.join(' ')}</p>}
            </div>
          </>
        )}
        <div className="rg-map">
          <div className="rg-map-title">
            <b>원본 → 후보</b>
            <span>마디를 누르면 원래 코드나 쉼을 유지해요.</span>
          </div>
          <div className="rg-bars hd-bars" ref={strip}>
            {from.map((id, i) => {
              const lock = locked.includes(i);
              const next = choice.chords[i];
              return (
                <button
                  key={i}
                  aria-pressed={lock}
                  aria-label={
                    first +
                    i +
                    '마디 ' +
                    (lock ? '잠금 해제' : '잠금') +
                    ' · 원본 ' +
                    (id ?? '쉼') +
                    ' · 후보 ' +
                    (next ?? '쉼')
                  }
                  data-change={id !== next}
                  data-active={i === active}
                  onClick={() =>
                    update({ locked: lock ? locked.filter((b) => b !== i) : [...locked, i] })
                  }
                >
                  <span>
                    {first + i}
                    {lock && <LockKeyhole size={12} />}
                  </span>
                  <small>{id ?? '쉼'}</small>
                  <b>{next ?? '쉼'}</b>
                </button>
              );
            })}
          </div>
          <div className="hd-locks">
            <small role="status">
              {allLocked
                ? '모든 마디가 잠겨 있어요.'
                : changed
                  ? changed + '마디 변경 · ' + locked.length + '마디 잠금'
                  : '원본과 같아요.'}
            </small>
            <button
              disabled={!coded.length}
              onClick={() => update({ locked: [...locked, ...coded] })}
            >
              기존 코드 잠금
            </button>
            <button disabled={!locked.length} onClick={() => update({ locked: [] })}>
              잠금 해제
            </button>
          </div>
        </div>
        <div className="rg-notes">
          {scope === '화음만' ? (
            <p>화음만 들을 때는 마디별 편성과 반주 패턴을 잠시 풀고 기본 박자로 연주해요.</p>
          ) : (
            <p>
              코드만 바뀌고 반주 리듬은 유지돼요.{' '}
              {part.bassline
                ? '직접 입력한 베이스는 그대로예요.'
                : '자동 베이스는 새 코드를 따라가요.'}
            </p>
          )}
          {scope !== '화음만' &&
            (from.some((_, i) => layerMode(part, i, 'chords') === 'off') ||
              !part.volumes.chords ||
              part.harmony.patterns?.some((p) => p && !p.chords.length)) && (
              <p>현재 일부 화음이 들리지 않을 수 있어요. ‘화음만’으로 비교해 보세요.</p>
            )}
        </div>
      </div>
      <SectionPreview
        editor={editor}
        arranged={arranged}
        kind="화성"
        draft={draft}
        changed={changed}
        scope={scope}
        setScope={setScope}
        close={close}
      />
    </>
  );
}
