import BarVersions, { type BarLibrary } from './BarVersions';
import { BassEditor } from './BassEditor';
import CandidatePanel, { type CandidatePreview } from './CandidatePanel';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Play,
  Plus,
  Square,
  MoreHorizontal,
  X,
  Layers,
} from 'lucide-react';
import { CHORDS, setSecondChord } from '../../music/chords';
import { secondBackingStep } from '../../music/bassline';
import ConnectedChords from './ConnectedChords';
import Dynamics from './Dynamics';
import SectionDesignButtons from './SectionDesignButtons';
import ChordPicker from './ChordPicker';
import { PivotChords } from './PivotChords';
import { barGrid, defaultMeter } from '../../music/meter';
import {
  copyMeasure,
  measureContents,
  measureElements,
  measureLabel,
  repeatDrumBar,
  type MeasureElement,
} from '../../music/measure';
import {
  barNotes,
  maxSongBars,
  partBars,
  repeatPhrase,
  resizePart,
  songBars,
} from '../../music/song';
import type { Editor } from './Composer';
import { BarLoop, type LoopControls } from './CompositionListening';
import InstrumentOptions from '../../shared/InstrumentOptions';
import { defaultChords, defaultBass, type Instrument } from '../../music/instruments';
import { BarPicker, DrumGrid } from './Editors';
import ThemeBarNav from './ThemeBarNav';
import { moveBar } from '../../music/moveBar';
import { BackingGrid } from './BackingGrid';
import { GenreBacking } from './GenreBacking';
import { MelodyGrid } from './MelodyGrid';
import Hum from './Hum';
import { Modal } from '../../shared/Modal';
import InstrumentButton from '../studio/InstrumentButton';
import { CoachButton, PracticeButton } from './Practice';
import './measure-studio.css';

const NewBarCreator = lazy(() => import('./NewBarCreator'));

function chordLesson(chord: string | null | undefined) {
  if (!chord) return '04-01';
  if (/sus|add/.test(chord)) return '05-03';
  if (/9|11|13/.test(chord)) return '05-07';
  if (/dim7/.test(chord)) return '10-05';
  if (/7/.test(chord)) return '05-02';
  if (/dim|aug/.test(chord)) return '04-03';
  if (/6/.test(chord)) return '04-04';
  return '04-02';
}

type Props = {
  previewBar: (score: Editor['song'] | null) => void;
  editor: Editor;
  barLoop: LoopControls;
  barLibrary: BarLibrary;
  initial: MeasureElement | '베이스';
  onTab?: (element: MeasureElement | '베이스') => void;
  selectMeasure: (absoluteBar: number) => void;
  guided: boolean;
  independent?: boolean;
  embeddedTransport?: boolean;
  genre?: boolean;
  crossSections?: boolean;
  pinMeasure: () => void;
};

export default function MeasureEditor({
  editor,
  previewBar,
  barLoop,
  barLibrary,
  initial,
  selectMeasure,
  guided,
  independent = false,
  embeddedTransport = false,
  genre,
  crossSections = false,
  pinMeasure,
  onTab,
}: Props) {
  const { bar, offset, idx, song, part, edit, play, playing, transport, change, notify } = editor;
  const [element, selectElement] = useState(initial);
  useEffect(() => selectElement(initial), [initial]);
  function setElement(next: Props['initial']) {
    selectElement(next);
    onTab?.(next);
  }
  const [removeLast, setRemoveLast] = useState(false);
  const grid = barGrid(song.meter);
  const size = grid.steps;
  const count = partBars(part);
  const absoluteBar = offset / size + bar;
  const [source, setSource] = useState<{ song: Editor['song']; absoluteBar: number }>();
  useEffect(() => setSource(undefined), [song, absoluteBar]);
  const start = offset + size * bar;
  const totalBars = songBars(song);
  const instrumentField =
    element === '멜로디' ? 'instrument' : element === '화음' ? 'chordInstrument' : 'bassInstrument';
  const hasNext = bar + 1 < count;
  const canReorder = !crossSections && count > 1;
  const first = offset / size;
  function reorder(from: number, to: number) {
    const moved = moveBar(part, from, to);
    if (moved === part) return;
    const parts = [...song.parts];
    parts[idx] = moved;
    change({ ...song, parts }, idx, to, {
      barEdit: { kind: 'move', position: first + from, to: first + to },
    });
    notify(`${first + from + 1}마디를 ${first + to + 1}마디 자리로 옮겼어요.`);
  }
  const contents = measureContents(part, bar);
  const hasChord = !!(contents.chord || contents.secondChord);
  const anyChords = part.harmony.chords.some(Boolean) || part.harmony.secondChords?.some(Boolean);
  const backing = part.harmony.patterns?.[bar];
  const nextContents = hasNext ? measureContents(part, bar + 1) : null;
  const canCopy = !!(
    (contents.melody || contents.rhythm || hasChord || contents.bass || contents.answer) &&
    nextContents &&
    !nextContents.melody &&
    !nextContents.rhythm &&
    !nextContents.chord &&
    !nextContents.secondChord &&
    !nextContents.answer &&
    !nextContents.bass
  );
  const filled = {
    멜로디: contents.melody,
    리듬: contents.rhythm,
    화음: hasChord,
    베이스: part.bassline
      ? !!contents.bass
      : !!(hasChord && (backing ? backing.bass.length : part.harmony.bass)),
  };

  const copyNext = () => {
    if (!hasNext) return;
    const next = structuredClone(song);
    copyMeasure(part, bar, next.parts[idx], bar + 1, barGrid(song.meter));
    change(next, idx, bar + 1);
    notify(`${absoluteBar + 2}마디에 복사했어요.`);
  };

  const removeEnd = () => {
    if (count <= 1) return;
    const parts = [...song.parts];
    parts[idx] = resizePart(part, count - 1, (song.meter ?? defaultMeter).division);
    change({ ...song, parts }, idx, Math.min(bar, count - 2), {
      barEdit: { kind: 'remove', position: offset / size + count - 1 },
    });
    setRemoveLast(false);
  };
  const deleteLast = () => {
    const contents = measureContents(part, count - 1);
    if (
      barNotes(part, count - 1).length ||
      contents.rhythm ||
      contents.chord ||
      contents.secondChord ||
      contents.bass ||
      contents.answer
    ) {
      setRemoveLast(true);
    } else removeEnd();
  };

  type Tool = '속성' | '후보 비교' | '버전' | '구간 설계' | '마디 관리';
  const [tool, setTool] = useState<Tool | null>(() =>
    window.matchMedia?.('(max-width: 980px)').matches ? null : '속성',
  );
  const [draft, setDraft] = useState<
    (CandidatePreview & { base: Editor['song']; position: number; layer: typeof element }) | null
  >(null);
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const focusPanel = useRef(false);
  useLayoutEffect(() => {
    if (tool && focusPanel.current) panel.current?.focus({ preventScroll: true });
    focusPanel.current = false;
  }, [tool]);
  const preview =
    draft && draft.base === song && draft.position === absoluteBar && draft.layer === element
      ? draft
      : null;
  const compare = editor.previewCandidate;
  function changePreview(value: CandidatePreview | null) {
    if (!value && !draft) return;
    setDraft(value ? { ...value, base: song, position: absoluteBar, layer: element } : null);
    compare?.(value);
  }
  const latest = useRef({ draft, compare });
  useLayoutEffect(() => {
    latest.current = { draft, compare };
    if (draft && !preview) {
      compare?.(null);
      setDraft(null);
    }
  }, [draft, preview, compare]);
  useLayoutEffect(
    () => () => {
      if (latest.current.draft) latest.current.compare?.(null);
    },
    [],
  );
  function showTool(next: Tool | null, trigger?: HTMLButtonElement) {
    changePreview(null);
    if (playing.startsWith('measure-candidate-') || playing.startsWith('compare-idea-'))
      transport.stop();
    setTool(next);
    if (trigger) opener.current = trigger;
    else opener.current?.focus({ preventScroll: true });
    if (panel.current) panel.current.scrollTop = 0;
  }
  function closeComparison() {
    showTool(window.matchMedia?.('(max-width: 980px)').matches ? null : '속성');
  }
  useEffect(() => {
    if (!tool) return;
    const escape = (e: KeyboardEvent) => {
      if (
        e.key !== 'Escape' ||
        e.defaultPrevented ||
        document.querySelector('[aria-modal="true"], dialog[open]') ||
        (e.target instanceof HTMLElement && e.target.closest('input,select,textarea,details'))
      )
        return;
      if (tool === '후보 비교') closeComparison();
      else showTool(null);
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  });
  const comparing = preview && preview.index >= 0;
  const view = comparing
    ? { ...editor, song: preview.score, part: preview.score.parts[idx] }
    : editor;
  const original = comparing ? part : undefined;
  const displayChord = view.part.harmony.chords[bar];
  const visibleLoop =
    preview && transport.playing
      ? { first: preview.start / size, last: preview.end / size - 1 }
      : (barLoop.highlight ?? (embeddedTransport && barLoop.active ? barLoop.span : undefined));
  const hasMaterial =
    contents.melody || contents.rhythm || contents.bass || hasChord || contents.answer;
  if (source?.song === song && source.absoluteBar === absoluteBar)
    return (
      <div className="mc-measure">
        <Suspense fallback={<p role="status">새 마디 준비 중…</p>}>
          <NewBarCreator
            editor={editor}
            previewBar={previewBar}
            close={() => setSource(undefined)}
          />
        </Suspense>
      </div>
    );
  const control = (name: Tool, label: React.ReactNode = name) => (
    <button
      type="button"
      aria-label={name}
      aria-pressed={tool === name}
      onClick={(event) => {
        const next = tool === name ? null : name;
        focusPanel.current = event.detail === 0;
        showTool(next, event.currentTarget);
      }}
    >
      {label}
    </button>
  );
  return (
    <div className="mc-measure studio-measure" onPointerDownCapture={pinMeasure}>
      <div className="mc-measure-length">
        <div className="mc-measure-heading">
          {!crossSections && totalBars > 1 ? (
            <ThemeBarNav song={song} position={absoluteBar} select={selectMeasure} />
          ) : (
            <>
              <button
                className="mc-icon"
                aria-label="이전 마디로"
                disabled={bar === 0}
                onClick={() => selectMeasure(absoluteBar - 1)}
              >
                <ArrowLeft size={15} />
              </button>
              <h2>{absoluteBar + 1}마디 편집</h2>
              <button
                className="mc-icon"
                aria-label="다음 마디로"
                disabled={!hasNext}
                onClick={() => selectMeasure(absoluteBar + 1)}
              >
                <ArrowRight size={15} />
              </button>
            </>
          )}
        </div>
        <BarPicker
          {...editor}
          loopSpan={visibleLoop}
          library={barLibrary}
          step={transport.step}
          moveBar={canReorder ? reorder : undefined}
        />
        <div className="strip-actions">
          <button
            className="mc-btn"
            title="새 마디"
            aria-label="새 마디"
            disabled={totalBars >= maxSongBars}
            onClick={() => {
              changePreview(null);
              pinMeasure();
              setSource({ song, absoluteBar });
            }}
          >
            <Plus size={18} />
          </button>
          {control('마디 관리', <MoreHorizontal size={18} />)}
        </div>
      </div>
      {embeddedTransport && (
        <div className="mc-line">
          <button className="mc-listen" onClick={() => play('measure', song, start, start + size)}>
            {playing === 'measure' ? (
              <>
                <Square size={14} />
                정지
              </>
            ) : (
              <>
                <Play size={14} />이 마디 듣기
              </>
            )}
          </button>
          <BarLoop {...barLoop} />
        </div>
      )}
      {removeLast && (
        <Modal title="끝 마디를 뺄까요?" onClose={() => setRemoveLast(false)}>
          <p>
            이 구간의 마지막 마디({first + count}마디)에 놓은 소리도 함께 지워집니다. 되돌리기로
            복구할 수 있어요.
          </p>
          <div className="modal-actions">
            <button className="secondary-button" onClick={() => setRemoveLast(false)}>
              취소
            </button>
            <button className="primary-button" onClick={removeEnd}>
              마디 빼기
            </button>
          </div>
        </Modal>
      )}

      <div className="measure-desk" data-open={!!tool}>
        <div className="measure-controls">
          <div className="mc-measure-elements" role="group" aria-label="편집할 요소">
            {(guided ? measureElements : [...measureElements, '베이스' as const]).map((name) => (
              <button
                key={name}
                aria-pressed={element === name}
                onClick={() => {
                  if (element === name) return;
                  if (
                    playing.startsWith('compare-idea-') ||
                    playing.startsWith('measure-candidate-') ||
                    playing.startsWith('compare-voicing-')
                  )
                    transport.stop();
                  changePreview(null);
                  setElement(name);
                }}
              >
                <b>{measureLabel(name)}</b>
                <small hidden={!embeddedTransport}>
                  {filled[name]
                    ? name === '화음'
                      ? contents.secondChord
                        ? (contents.chord ?? '쉼') + ' → ' + contents.secondChord
                        : contents.chord
                      : '소리 있음'
                    : name === '베이스'
                      ? part.bassline
                        ? '직접 입력'
                        : '자동'
                      : hasMaterial
                        ? '후보 보기'
                        : '비어 있음'}
                </small>
              </button>
            ))}
          </div>
          <div className="mc-loop-edit">
            {element !== '리듬' && (
              <select
                aria-label={'구간 ' + measureLabel(element) + ' 악기'}
                disabled={!!preview}
                value={part[instrumentField] ?? (element === '화음' ? defaultChords : defaultBass)}
                onChange={(e) => {
                  const id = e.target.value as Instrument;
                  edit((p) => {
                    p[instrumentField] = id;
                  });
                }}
              >
                <InstrumentOptions />
              </select>
            )}
          </div>
          {element === '멜로디' && (
            <Hum
              {...editor}
              availableBars={count - bar + maxSongBars - totalBars}
              allowFree
              preserveTiming={guided || independent}
              apply={(next, firstBar) => {
                change(next, idx, firstBar);
                notify('선택한 마디에 허밍 가락을 넣었어요.');
              }}
            />
          )}
          {!guided &&
            control(
              '구간 설계',
              <>
                <Layers size={15} />
                구간 설계
              </>,
            )}
        </div>
        <div className="measure-tools" role="group" aria-label="마디 도구">
          {control('속성')}
          {control('후보 비교')}
          {control(
            '버전',
            <>버전{barLibrary.versions.length > 0 && ' ' + barLibrary.versions.length}</>,
          )}
        </div>
        <section className="measure-board" aria-label="마디 편집기">
          {preview && (
            <small className="compare-caption" role="status">
              {String.fromCharCode(66 + preview.index)} · {preview.index === -1 ? '현재' : '후보'}{' '}
              {measureLabel(element)}
              {' · '}
              {preview.start / size + 1}
              {preview.end - preview.start > size && '–' + preview.end / size}마디{' '}
              {transport.playing ? '반복 중' : '정지'}
            </small>
          )}
          <fieldset disabled={!!preview} className="measure-input">
            {element === '베이스' && <BassEditor editor={view} original={original} />}
            {element === '멜로디' && (
              <MelodyGrid
                key={idx + '-' + bar + '-' + size}
                {...view}
                studio={!embeddedTransport}
                original={original}
                guided={guided}
              />
            )}
            {element === '리듬' && (
              <>
                {embeddedTransport && (
                  <small>
                    쿵은 킥, 짝은 스네어, 칫은 하이햇이에요. 왼쪽 이름을 눌러 소리를 들어보세요.
                  </small>
                )}
                <DrumGrid {...view} original={original} machine />
              </>
            )}
            {element === '화음' && (
              <div className="mc-measure-harmony" data-changed={!!comparing}>
                <div className="mc-line">
                  <label>
                    {absoluteBar + 1}마디 코드{' '}
                    <ChordPicker
                      song={song}
                      guided={guided}
                      chord={displayChord}
                      onPick={(chord) => {
                        edit((p) => {
                          p.harmony.chords[bar] = chord;
                        }, bar);
                      }}
                    />
                  </label>
                  {displayChord && <small>{CHORDS[displayChord].tones.join(' · ')}</small>}
                  <a className="mc-link" href={'#theory/' + chordLesson(displayChord)}>
                    화음 원리 배우기
                  </a>
                </div>
                {(!guided || contents.secondChord) && (
                  <div className="mc-line">
                    <label>
                      {grid.starts.indexOf(secondBackingStep(grid)) + 1}박부터{' '}
                      <ChordPicker
                        song={song}
                        guided={guided}
                        chord={contents.secondChord ?? null}
                        emptyLabel="앞 화음 유지"
                        onPick={(chord) => edit((p) => setSecondChord(p.harmony, bar, chord), bar)}
                      />
                    </label>
                    {contents.secondChord && (
                      <small>{CHORDS[contents.secondChord].tones.join(' · ')}</small>
                    )}
                  </div>
                )}
                {!guided && <ConnectedChords editor={editor} />}
                {backing ? (
                  <BackingGrid editor={editor} pattern={backing} />
                ) : (
                  <label className="mc-check">
                    <input
                      type="checkbox"
                      checked={part.harmony.bass}
                      disabled={!!part.bassline || !anyChords}
                      onChange={(event) =>
                        edit((p) => {
                          p.harmony.bass = event.target.checked;
                        }, bar)
                      }
                    />
                    {part.bassline
                      ? '베이스 탭에서 직접 편집 중'
                      : part.harmony.patterns
                        ? '구간의 기본 반주에 베이스 넣기'
                        : '이 구간에 낮은 베이스 넣기'}
                  </label>
                )}
                {!guided && (
                  <PivotChords key={String(song.tonic) + '-' + song.minor} editor={editor} />
                )}
              </div>
            )}
          </fieldset>
          {!embeddedTransport && !editor.free && !preview && (
            <p className="input-hint">
              {element === '멜로디'
                ? contents.melody
                  ? '음을 끌어 옮기고, 양 끝을 당겨 길이를 조절하세요. 후보 비교에서 다른 가락도 들어볼 수 있어요.'
                  : '첫 박의 빈칸에 음을 놓아 보세요. 왼쪽 음이름을 누르면 먼저 소리를 들을 수 있어요.'
                : element === '리듬'
                  ? '왼쪽에서 킥 소리를 확인한 뒤 첫 박과 셋째 박에 놓아 보세요.'
                  : element === '화음'
                    ? '첫 화음을 고르고, 마디 중간에 바꾸려면 두 번째 화음도 선택하세요.'
                    : '첫 박에 낮은 음을 놓고 드럼의 킥과 함께 들어보세요.'}
            </p>
          )}
        </section>
        <aside
          ref={panel}
          tabIndex={-1}
          className="measure-inspector"
          hidden={!tool}
          aria-label="마디 상세 도구"
        >
          <div className="inspector-title">
            <strong>
              {absoluteBar + 1}마디 ·{' '}
              {tool === '마디 관리' || tool === '구간 설계' ? tool : measureLabel(element)}
            </strong>
            <button aria-label="마디 도구 닫기" className="mc-icon" onClick={() => showTool(null)}>
              <X size={16} />
            </button>
          </div>
          <div className="inspector-body" hidden={tool !== '마디 관리'}>
            {canReorder && (
              <select
                className="mc-reorder-bar"
                aria-label={`${absoluteBar + 1}마디 순서 변경`}
                value=""
                onChange={(event) => reorder(bar, Number(event.target.value))}
              >
                <option disabled value="">
                  순서 변경
                </option>
                {Array.from({ length: count }, (_, i) => (
                  <option key={i} value={i} disabled={i === bar}>
                    {first + i + 1}마디 자리로
                  </option>
                ))}
              </select>
            )}
            <button className="mc-link" disabled={count === 1} onClick={deleteLast}>
              끝 마디({first + count}마디) 빼기
            </button>
            {canCopy && (
              <button className="mc-btn" onClick={copyNext}>
                <Copy size={14} />
                다음 마디에 복사
              </button>
            )}
            <small>이 마디 · {measureLabel(element)}</small>
            {element === '멜로디' && (
              <div className="mc-chips">
                <button
                  onClick={() => edit((p) => repeatPhrase(p, bar))}
                  disabled={!contents.melody || count === 1}
                >
                  이 멜로디를 구간 전체에 복사
                </button>
                <button
                  onClick={() => edit((p) => p.melody.fill(null, bar * size, (bar + 1) * size))}
                  disabled={!contents.melody}
                >
                  이 마디 멜로디 비우기
                </button>
              </div>
            )}
            {element === '리듬' && (
              <div className="mc-chips">
                <button
                  disabled={!contents.rhythm}
                  onClick={() =>
                    edit((p) => {
                      p.hatRolls?.fill(1, bar * size, (bar + 1) * size);
                      for (const row of Object.values(p.drums))
                        row.fill(false, bar * size, (bar + 1) * size);
                    })
                  }
                >
                  이 마디 드럼 비우기
                </button>
              </div>
            )}
            {element === '리듬' && count > 1 && (
              <div className="mc-chips" role="group" aria-label="구간 전체 드럼 편집">
                <button
                  disabled={!contents.rhythm}
                  onClick={() => {
                    edit((p) => repeatDrumBar(p, bar));
                    notify(`${absoluteBar + 1}마디의 드럼을 구간 전체(${count}마디)에 복사했어요.`);
                  }}
                >
                  이 마디 드럼을 구간 전체에 복사
                </button>
                {!guided && (
                  <button
                    disabled={!Object.values(part.drums).some((row) => row.some(Boolean))}
                    onClick={() => {
                      edit((p) => {
                        delete p.hatRolls;
                        for (const row of Object.values(p.drums)) row.fill(false);
                      });
                      notify(`이 구간 전체(${count}마디)의 드럼을 비웠어요.`);
                    }}
                  >
                    이 구간 드럼 비우기
                  </button>
                )}
              </div>
            )}
            {!guided && element === '화음' && (
              <div className="mc-chips">
                <button
                  disabled={!anyChords}
                  onClick={() => {
                    edit((p) => {
                      p.harmony.chords.fill(null);
                      delete p.harmony.secondChords;
                    });
                    notify('이 구간의 코드를 비웠어요. 화음 연주 패턴은 유지돼요.');
                  }}
                >
                  이 구간 화음 비우기
                </button>
              </div>
            )}
          </div>
          <div className="inspector-body" hidden={tool !== '속성'}>
            <dl className="measure-info">
              <div>
                <dt>멜로디</dt>
                <dd>{barNotes(part, bar).length}음</dd>
              </div>
              <div>
                <dt>드럼</dt>
                <dd>
                  {Object.values(part.drums).reduce(
                    (n, row) => n + row.slice(bar * size, (bar + 1) * size).filter(Boolean).length,
                    0,
                  )}
                  타
                </dd>
              </div>
              <div>
                <dt>화음</dt>
                <dd>
                  {contents.chord ?? '쉼'}
                  {contents.secondChord && ' → ' + contents.secondChord}
                </dd>
              </div>
              <div>
                <dt>베이스</dt>
                <dd>{part.bassline ? '직접 입력' : '자동'}</dd>
              </div>
            </dl>
            {element !== '리듬' && (
              <InstrumentButton
                song={song}
                part={part}
                bar={bar}
                transport={transport}
                initialLayer={
                  element === '화음' ? 'chords' : element === '베이스' ? 'bass' : 'melody'
                }
                change={(patch) => edit((p) => Object.assign(p, patch))}
              />
            )}
            {genre && (
              <GenreBacking
                editor={editor}
                onApply={(layers) => {
                  if (layers === 'rhythm') selectElement('리듬');
                  if (layers === 'harmony') selectElement('화음');
                }}
              />
            )}
            {!guided && <Dynamics editor={editor} />}
            {!guided && !independent && (
              <>
                {(contents.melody || contents.rhythm) && <PracticeButton editor={editor} />}
                <CoachButton editor={editor} themesOnly={!crossSections} />
              </>
            )}
            {element === '멜로디' && !guided && (
              <details>
                <summary>음표 조작법</summary>빈 칸을 눌러 음을 놓고, 가운데를 끌어 옮기세요. 양
                끝은 길이, 위쪽은 세기를 조절합니다. 방향키로 칸을 고르고 Enter로 입력하세요.
                Shift와 방향키로 음을 옮기고 Delete로 지웁니다.
              </details>
            )}
          </div>
          <div className="inspector-body" hidden={tool !== '구간 설계'}>
            {!guided && <SectionDesignButtons editor={editor} arranged={crossSections} />}
          </div>
          <div hidden={tool !== '버전'}>
            <BarVersions
              key={absoluteBar}
              editor={editor}
              position={absoluteBar}
              library={barLibrary}
            />
          </div>
          {tool === '후보 비교' && (
            <CandidatePanel
              editor={editor}
              guided={guided}
              element={element}
              filled={filled[element]}
              crossSections={crossSections}
              comparison={
                compare && !guided
                  ? { active: preview?.index, change: changePreview, close: closeComparison }
                  : undefined
              }
            />
          )}
        </aside>
      </div>
    </div>
  );
}
