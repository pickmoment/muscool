import { useEffect, useMemo, useRef, useState } from 'react';
import { Headphones, Plus, Square, Trash2, Volume2, VolumeX } from 'lucide-react';
import { isRecording, voices, type Instrument } from '../../music/instruments';
import { barGrid } from '../../music/meter';
import { enabled, maxVoices, type AnswerNote, type Style, type Voice } from '../../music/orchestra';
import { automaticAnswerNotes } from '../../music/orchestraNotes';
import {
  arrange,
  ensemble,
  isolate,
  presets,
  roles,
  suggest,
} from '../../music/sectionOrchestra/design';
import { audibleLayers } from '../../music/sounding';
import type { Scope } from '../../music/sectionPreview';
import { partBars, partBarSteps, partLabel, partRange } from '../../music/song';
import { energyAt } from '../../music/texture';
import type { Editor } from './Composer';
import AnswerEditor from './AnswerEditor';
import SectionPreview from './SectionPreview';
import { useLivePreview } from './useLivePreview';
import './section-designer.css';
import './orchestra-designer.css';

const instrumentIds = Object.keys(voices) as Instrument[];
const gates = { 자동: null, 합류: true, 쉼: false } as const;
const shortName = (v: Voice) => voices[v.instrument].split(' · ')[0];

export default function OrchestraDesigner({
  editor,
  arranged,
  close,
}: {
  editor: Editor;
  arranged: boolean;
  close: () => void;
}) {
  const { song, part, idx, transport, playing, offset } = editor;
  const { stop } = transport;
  useEffect(() => () => stop(), [stop]);
  const [list, setList] = useState<Voice[]>(() => part.orchestra ?? []);
  const [slot, setSlot] = useState(0);
  const [bar, setBar] = useState(editor.bar);
  const [all, setAll] = useState(false);
  const [scope, setScope] = useState<Scope>('합주');
  const { draft, count } = useMemo(() => arrange(song, idx, list, all), [song, idx, list, all]);
  const sounding = useMemo(() => audibleLayers(draft, idx), [draft, idx]);
  const bars = partBars(part);
  const width = partBarSteps(part);
  const first = offset / width + 1;
  const active = playing.startsWith('orchestra-')
    ? Math.floor((transport.step - offset) / width)
    : -1;
  const track = useRef<HTMLDivElement>(null);
  const voice = list[slot];
  const automaticAnswer = useMemo(
    () =>
      voice?.style === 'answer' ? automaticAnswerNotes(part, bar, barGrid(song.meter), song) : [],
    [voice?.style, part, bar, song],
  );
  const solo = playing === 'orchestra-solo';
  const soundingCount = (j: number) => sounding.filter((row) => row.has(j)).length;
  const current = active >= 0 && active < bars ? active : bar;
  useEffect(() => {
    const scroll = track.current;
    const cell = scroll?.children[current] as HTMLElement | undefined;
    if (!cell || !scroll) return;
    if (
      cell.offsetLeft < scroll.scrollLeft ||
      cell.offsetLeft + cell.offsetWidth > scroll.scrollLeft + scroll.clientWidth
    )
      scroll.scrollLeft = cell.offsetLeft - (scroll.clientWidth - cell.offsetWidth) / 2;
  }, [current, voice !== undefined]);

  function replace(next: Voice[], i = 0) {
    setList(next);
    setSlot(i);
  }
  function patch(p: Partial<Voice>) {
    replace(
      list.map((v, i) => (i === slot ? { ...v, ...p } : v)),
      slot,
    );
  }
  function setFixedAnswer(notes: AnswerNote[] | null) {
    if (!voice) return;
    const answers = voice.bars.map((_, i) => (i === bar ? notes : (voice.answers?.[i] ?? null)));
    patch({ answers: answers.some((answer) => answer !== null) ? answers : undefined });
    if (!all) setScope('선택 마디');
  }
  const isolated = useMemo(() => voice && isolate(draft, idx, slot), [voice, draft, idx, slot]);
  const listen = useLivePreview(transport, {
    'orchestra-solo': isolated && {
      score: isolated,
      range: { start: offset, end: offset + part.melody.length, audition: true },
    },
  });
  const canPlay = voice && soundingCount(slot) > 0;
  const automatic = voice?.bars[bar] === null;
  const material =
    voice &&
    (voice.style === 'sub'
      ? '베이스가 있는지 확인하세요.'
      : ['answer', 'third', 'octave'].includes(voice.style)
        ? voice.style === 'answer'
          ? voice.answers?.[bar]
            ? '응답 선율에 음을 추가할 수 있어요.'
            : '멜로디 뒤에 응답할 빈자리가 필요해요.'
          : '멜로디가 필요해요.'
        : '코드가 필요해요.');
  return (
    <>
      <div className="rg-sub">
        {partLabel(part)} · {partRange(song, idx)} · 멜로디·화음·베이스를 따라 연주할 악기를 최대{' '}
        {maxVoices}개까지 더해요.
      </div>
      <div className="od-body">
        <div className="od-tools" role="group" aria-label="빠른 편성">
          <b>빠른 편성</b>
          {Object.keys(presets).map((name) => (
            <button key={name} onClick={() => replace(ensemble(name, bars))}>
              {name}
            </button>
          ))}
          <button
            onClick={() => {
              setAll(false);
              setScope('합주');
              replace(part.orchestra ?? []);
            }}
            disabled={!count && !all}
          >
            원본 복원
          </button>
        </div>
        <p className="od-hint">
          빠른 편성을 고르면 아래 추가 악기 목록이 바뀌어요. 기존 파트의 음표와 음량은 유지돼요.
        </p>
        <div className="od-rack" role="group" aria-label="추가 악기 목록">
          {list.map((v, j) => (
            <button
              key={j}
              aria-pressed={slot === j}
              onClick={() => {
                setSlot(j);
              }}
            >
              <strong>
                {j + 1} · {shortName(v)}
              </strong>
              <span>{roles[v.style].title}</span>
              <small>
                {v.muted ? '음소거' : soundingCount(j) + '마디 연주'} · {v.volume}%
              </small>
            </button>
          ))}
          {list.length < maxVoices && (
            <button
              className="od-add"
              onClick={() => replace([...list, suggest(part, list)], list.length)}
            >
              <Plus size={18} />
              악기 추가
            </button>
          )}
        </div>
        {voice ? (
          <section className="od-editor" aria-label={'추가 악기 ' + (slot + 1) + ' 설정'}>
            <div className="od-fields">
              <label>
                연주 방식
                <select
                  value={voice.style}
                  onChange={(e) => {
                    const style = e.target.value as Style;
                    patch({ style, answers: style === 'answer' ? voice.answers : undefined });
                  }}
                >
                  {(Object.keys(roles) as Style[]).map((key) => (
                    <option key={key} value={key}>
                      {roles[key].title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                악기 음색
                <select
                  value={voice.instrument}
                  onChange={(e) => patch({ instrument: e.target.value as Instrument })}
                >
                  {[true, false].map((live) => (
                    <optgroup key={String(live)} label={live ? '녹음 악기' : '합성 악기'}>
                      {instrumentIds
                        .filter((id) => isRecording(id) === live)
                        .map((id) => (
                          <option key={id} value={id}>
                            {voices[id]}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              {(['volume', 'threshold'] as const).map((key) => (
                <label key={key}>
                  <span>
                    {key === 'volume' ? '음량' : '합류 에너지'} <b>{voice[key]}%</b>
                  </span>
                  <input
                    type="range"
                    aria-label={key === 'volume' ? '추가 악기 음량' : '합류 에너지'}
                    min={0}
                    max={100}
                    value={voice[key]}
                    onChange={(e) => patch({ [key]: Number(e.target.value) })}
                  />
                </label>
              ))}
            </div>
            <div className="od-tools">
              <button aria-pressed={voice.muted} onClick={() => patch({ muted: !voice.muted })}>
                {voice.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                {voice.muted ? '음소거 해제' : '음소거'}
              </button>
              <button
                disabled={!solo && !canPlay}
                aria-pressed={solo}
                onClick={() => listen('orchestra-solo')}
              >
                {solo ? <Square size={14} /> : <Headphones size={15} />}
                {solo ? '단독 정지' : '이 악기만 듣기'}
              </button>
              <button
                className="od-remove"
                onClick={() =>
                  replace(
                    list.filter((_, i) => i !== slot),
                    Math.max(0, slot - 1),
                  )
                }
              >
                <Trash2 size={14} />
                악기 제거
              </button>
            </div>
            <p className="od-hint">
              {roles[voice.style].hint} 자동으로 설정한 마디는 에너지가 {voice.threshold}% 이상일 때
              합류해요.
            </p>
            <div className="od-strip" ref={track} role="group" aria-label="마디별 합류">
              {voice.bars.map((gate, i) => {
                const audible = sounding[i].has(slot);
                const mode = gate === null ? '자동' : gate ? '합류' : '쉼';
                const level = energyAt(part, i);
                return (
                  <button
                    key={i}
                    onClick={() => {
                      setBar(i);
                    }}
                    aria-label={
                      first + i + '마디 ' + level + '% ' + mode + (audible ? ' 연주' : ' 무음')
                    }
                    aria-pressed={i === bar}
                    aria-current={i === active ? 'step' : undefined}
                    data-sound={audible}
                  >
                    <span>{first + i}마디</span>
                    <div>
                      <i style={{ height: level + '%' }} />
                      {level}%
                    </div>
                    <b>
                      {audible ? '● ' : ''}
                      {mode}
                    </b>
                  </button>
                );
              })}
            </div>
            <div className="od-tools">
              <b>{first + bar}마디</b>
              {(Object.keys(gates) as (keyof typeof gates)[]).map((label) => (
                <button
                  key={label}
                  aria-pressed={voice.bars[bar] === gates[label]}
                  onClick={() =>
                    patch({ bars: voice.bars.map((v, i) => (i === bar ? gates[label] : v)) })
                  }
                >
                  {label}
                </button>
              ))}
              <button
                disabled={voice.bars.every((g) => g === null)}
                onClick={() => patch({ bars: voice.bars.map(() => null) })}
              >
                모두 자동
              </button>
            </div>
            {voice.style === 'answer' && (
              <AnswerEditor
                bar={first + bar}
                steps={width}
                automatic={automaticAnswer}
                fixed={voice.answers?.[bar] ?? null}
                setFixed={setFixedAnswer}
              />
            )}
            <p className="od-hint" role="status">
              {voice.muted
                ? '이 악기의 음소거를 해제하면 연주해요.'
                : !voice.volume
                  ? '악기 음량을 올려 주세요.'
                  : !enabled(part, voice, bar)
                    ? automatic
                      ? '합류 에너지에 못 미쳐 쉬어요. 이 마디만 합류시킬 수 있어요.'
                      : '이 마디는 쉽니다.'
                    : !sounding[bar].has(slot)
                      ? '이 마디에 연주할 음이 없어요. ' + material
                      : '● 표시한 마디에서 연주해요. 구간 텍스처 설계에서 여러 마디를 한 번에 바꿀 수 있어요.'}
            </p>
          </section>
        ) : (
          <div className="od-empty">
            악기를 추가해 연주 방식과 음색을 고르세요. 멜로디만 있다면 ‘멜로디 듀오’로 시작해
            보세요.
          </div>
        )}
        {arranged && song.parts.length > 1 && (
          <div className="rg-checks">
            <label>
              <input
                type="checkbox"
                checked={all}
                onChange={(e) => {
                  setAll(e.target.checked);
                  setScope(e.target.checked ? '곡 전체' : '합주');
                }}
              />
              모든 구간의 추가 악기 교체
            </label>
            {all && (
              <span className="od-hint">
                {list.length
                  ? '다른 구간은 각 구간의 에너지에 맞춰 자동으로 합류하고, 응답도 그 구간의 가락을 따라요.'
                  : '모든 구간에서 추가 악기를 제거해요.'}
              </span>
            )}
          </div>
        )}
      </div>
      <SectionPreview
        {...{ editor, arranged, draft, scope, setScope, bar, close }}
        kind="편성"
        changed={count}
        notice={
          <p className="od-status" role="status">
            {playing === 'orchestra-original'
              ? '원본 재생 중 · 화면은 후보 편성'
              : playing === 'orchestra-candidate'
                ? '후보 재생 중'
                : solo
                  ? '추가 악기 ' + (slot + 1) + ' 단독 재생 중'
                  : count
                    ? count + '개 구간 변경'
                    : '원본과 같아요'}{' '}
            · 추가 악기 {list.length}/{maxVoices}
            {voice && !canPlay ? ' · 선택 악기는 이 구간 내내 쉬어요.' : ''}
          </p>
        }
      />
    </>
  );
}
