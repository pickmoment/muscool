import { BassEditor } from './BassEditor';
import CandidatePanel from './CandidatePanel';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Copy, Play, Square } from 'lucide-react';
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
import { BarPicker, DrumGrid } from './Editors';
import { BackingGrid } from './BackingGrid';
import { GenreBacking } from './GenreBacking';
import { MelodyGrid } from './MelodyGrid';
import Hum from './Hum';
import { Modal } from '../../shared/Modal';
import InstrumentButton from '../studio/InstrumentButton';
import { CoachButton, PracticeButton } from './Practice';

type Props = {
  editor: Editor;
  initial: MeasureElement | '베이스';
  onTab?: (element: MeasureElement | '베이스') => void;
  selectMeasure: (absoluteBar: number) => void;
  guided: boolean;
  independent?: boolean;
  genre?: boolean;
  crossSections?: boolean;
  pinMeasure: () => void;
};

export default function MeasureEditor({
  editor,
  initial,
  selectMeasure,
  guided,
  independent = false,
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
  const start = offset + size * bar;
  const totalBars = songBars(song);
  const hasNext = bar + 1 < count;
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

  const changeLength = (nextCount: number) => {
    if (nextCount < 1 || totalBars - count + nextCount > maxSongBars) return;
    const parts = [...song.parts];
    parts[idx] = resizePart(part, nextCount, (song.meter ?? defaultMeter).division);
    change({ ...song, parts }, idx, nextCount > count ? count : Math.min(bar, nextCount - 1));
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
    } else changeLength(count - 1);
  };

  const helping = !guided && !editor.free;
  const hasMaterial =
    contents.melody || contents.rhythm || contents.bass || hasChord || contents.answer;
  const moreTools = (
    <div className="mc-measure-actions">
      {genre && (
        <GenreBacking
          editor={editor}
          onApply={(layers) => {
            if (layers === 'rhythm') selectElement('리듬');
            if (layers === 'harmony') selectElement('화음');
          }}
        />
      )}
      {!guided && <SectionDesignButtons editor={editor} arranged={crossSections} />}
      {!guided && <Dynamics editor={editor} />}
      {element !== '리듬' && (
        <InstrumentButton
          song={song}
          part={part}
          bar={bar}
          transport={transport}
          initialLayer={element === '화음' ? 'chords' : element === '베이스' ? 'bass' : 'melody'}
          change={(patch) => edit((p) => Object.assign(p, patch))}
        />
      )}
      {!guided && (
        <button
          className="mc-btn"
          onClick={() => {
            const panel = document.getElementById('measure-ideas');
            panel?.focus({ preventScroll: true });
            panel?.scrollIntoView({ block: 'start' });
          }}
        >
          {measureLabel(element)} 후보 비교
        </button>
      )}
    </div>
  );
  return (
    <div className="mc-measure" onPointerDownCapture={pinMeasure}>
      <div className="mc-line mc-measure-heading">
        <h2>{absoluteBar + 1}마디 편집</h2>
        <div className="mc-measure-actions">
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
        </div>
      </div>
      {!guided && !independent && (
        <div className={helping ? 'mc-step-tip' : 'mc-measure-actions'}>
          {helping && (
            <p>
              {!hasMaterial
                ? '한 음을 찍거나 드럼을 두드려 보세요. 목소리로 시작하려면 멜로디에서 허밍을 골라요.'
                : count < 4 && (contents.melody || contents.rhythm)
                  ? '내 곡으로 연습에서 반복한 안과 끝을 바꾼 안을 들어보고 다음 마디를 붙여 보세요.'
                  : contents.melody && !contents.chord
                    ? '내 곡으로 연습에서 같은 가락에 화음 두 가지를 대 보세요.'
                    : '작곡 도우미에서 바꾸고 싶은 느낌을 고르세요. 원래 소리와 비교할 수 있어요.'}
            </p>
          )}
          <div className="mc-line">
            {(contents.melody || contents.rhythm) && <PracticeButton editor={editor} />}
            <CoachButton editor={editor} themesOnly={!crossSections} />
          </div>
        </div>
      )}
      {helping || independent ? (
        <details className="mc-fold">
          <summary>반주 · 구간 설계 · 악기와 후보</summary>
          {moreTools}
        </details>
      ) : (
        moreTools
      )}
      <div className="mc-measure-length">
        <BarPicker {...editor} />
        <div className="mc-line">
          <button
            className="mc-link"
            disabled={totalBars >= maxSongBars}
            onClick={() => changeLength(count + 1)}
          >
            마디 추가
          </button>
          <button className="mc-link" disabled={count === 1} onClick={deleteLast}>
            끝 마디 빼기
          </button>
        </div>
      </div>
      {removeLast && (
        <Modal title="끝 마디를 뺄까요?" onClose={() => setRemoveLast(false)}>
          <p>이 구간의 마지막 마디에 놓은 소리도 함께 지워집니다. 되돌리기로 복구할 수 있어요.</p>
          <div className="modal-actions">
            <button className="secondary-button" onClick={() => setRemoveLast(false)}>
              취소
            </button>
            <button className="primary-button" onClick={() => changeLength(count - 1)}>
              마디 빼기
            </button>
          </div>
        </Modal>
      )}
      <div className="mc-measure-elements" role="group" aria-label="편집할 요소">
        {(guided ? measureElements : [...measureElements, '베이스' as const]).map((name) => (
          <button
            key={name}
            aria-pressed={element === name}
            onClick={() => {
              if (element === name) return;
              if (
                playing.startsWith('measure-candidate-') ||
                playing.startsWith('compare-voicing-')
              )
                transport.stop();
              setElement(name);
            }}
          >
            <b>{measureLabel(name)}</b>
            <small>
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

      {element === '베이스' && <BassEditor editor={editor} />}
      {element === '멜로디' && (
        <>
          <MelodyGrid key={idx + '-' + bar + '-' + size} {...editor} guided={guided} />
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
        </>
      )}
      {element === '리듬' && (
        <>
          <small>
            쿵은 킥, 짝은 스네어, 칫은 하이햇이에요. 왼쪽 이름을 눌러 소리를 들어보세요.
          </small>
          <DrumGrid {...editor} />
          <div className="mc-chips">
            <button
              disabled={!contents.rhythm}
              onClick={() =>
                edit((p) => {
                  for (const row of Object.values(p.drums))
                    row.fill(false, bar * size, (bar + 1) * size);
                })
              }
            >
              이 마디 드럼 비우기
            </button>
          </div>
        </>
      )}
      {element === '화음' && (
        <div className="mc-measure-harmony">
          <div className="mc-line">
            <label>
              {absoluteBar + 1}마디 코드{' '}
              <ChordPicker
                song={song}
                guided={guided}
                chord={contents.chord}
                onPick={(chord) => {
                  edit((p) => {
                    p.harmony.chords[bar] = chord;
                  }, bar);
                }}
              />
            </label>
            {contents.chord && <small>{CHORDS[contents.chord].tones.join(' · ')}</small>}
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
          {!guided && <PivotChords key={String(song.tonic) + '-' + song.minor} editor={editor} />}
        </div>
      )}

      <CandidatePanel
        editor={editor}
        guided={guided}
        element={element}
        filled={filled[element]}
        crossSections={crossSections}
      />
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
      <div className="mc-line mc-measure-nav">
        <button
          className="mc-link"
          disabled={bar === 0}
          onClick={() => selectMeasure(absoluteBar - 1)}
        >
          <ArrowLeft size={15} />
          이전 마디
        </button>
        {canCopy && (
          <button className="mc-btn" onClick={copyNext}>
            <Copy size={14} />
            다음 마디에 복사
          </button>
        )}
        <button
          className="mc-link"
          disabled={!hasNext}
          onClick={() => selectMeasure(absoluteBar + 1)}
        >
          다음 마디
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}
