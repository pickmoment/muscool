import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, Play, Square } from 'lucide-react';
import { CHORDS, type ChordId } from '../../music/chords';
import { barGrid, defaultMeter } from '../../music/meter';
import {
  applyMeasureCandidate,
  copyMeasure,
  measureContents,
  measureElements,
  recommendMeasure,
  type MeasureElement,
} from '../../music/measure';
import {
  barNotes,
  changeMeter,
  hasBeat,
  maxSongBars,
  partBars,
  progressions,
  repeatPhrase,
  resizePart,
  rhythms,
  setBeat,
  songBars,
} from '../../music/song';
import type { Editor } from './Composer';
import { BarPicker, DrumGrid } from './Editors';
import { BackingGrid } from './BackingGrid';
import { GenreBacking } from './GenreBacking';
import { MelodyGrid } from './MelodyGrid';
import Hum from './Hum';
import { Modal } from '../../shared/Modal';

type Props = {
  editor: Editor;
  initial: MeasureElement;
  selectMeasure: (absoluteBar: number) => void;
  guided: boolean;
  genre?: boolean;
};

export default function MeasureEditor({ editor, initial, selectMeasure, guided, genre }: Props) {
  const { bar, offset, idx, song, part, edit, play, playing, transport, change, notify } = editor;
  const [element, setElement] = useState(initial);
  const [removeLast, setRemoveLast] = useState(false);
  const size = barGrid(song.meter).steps;
  const count = partBars(part);
  const absoluteBar = offset / size + bar;
  const start = offset + size * bar;
  const totalBars = songBars(song);
  const hasNext = bar + 1 < count;
  const contents = measureContents(part, bar);
  const backing = part.harmony.patterns?.[bar];
  const nextContents = hasNext ? measureContents(part, bar + 1) : null;
  const canCopy = !!(
    (contents.melody || contents.rhythm || contents.chord) &&
    nextContents &&
    !nextContents.melody &&
    !nextContents.rhythm &&
    !nextContents.chord
  );
  const candidates = useMemo(
    () => recommendMeasure(song, idx, bar, element),
    [song, idx, bar, element],
  );
  const filled = {
    멜로디: contents.melody,
    리듬: contents.rhythm,
    화음: !!contents.chord,
  };

  const copyNext = () => {
    if (!hasNext) return;
    const next = structuredClone(song);
    copyMeasure(part, bar, next.parts[idx], bar + 1);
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
    if (barNotes(part, count - 1).length || contents.rhythm || contents.chord) {
      transport.stop();
      setRemoveLast(true);
    } else changeLength(count - 1);
  };

  return (
    <div className="mc-measure">
      <div className="mc-line mc-measure-heading">
        <h2>{absoluteBar + 1}마디 편집</h2>
        <div className="mc-line">
          {genre && (
            <GenreBacking
              editor={editor}
              onApply={(layers) => {
                if (layers === 'rhythm') setElement('리듬');
                if (layers === 'harmony') setElement('화음');
              }}
            />
          )}
          <button className="mc-btn" onClick={() => play('measure', song, start, start + size)}>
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
        </div>
      </div>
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
        {measureElements.map((name) => (
          <button
            key={name}
            aria-pressed={element === name}
            onClick={() => {
              if (element === name) return;
              transport.stop();
              setElement(name);
            }}
          >
            <b>{name}</b>
            <small>
              {filled[name]
                ? name === '화음'
                  ? contents.chord
                  : '소리 있음'
                : contents.melody || contents.rhythm || contents.chord
                  ? '후보 보기'
                  : '비어 있음'}
            </small>
          </button>
        ))}
      </div>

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
            {!guided && (
              <Hum
                {...editor}
                availableBars={count - bar + maxSongBars - totalBars}
                applySetup={({ meter, bpm }) => {
                  const current = song.meter ?? defaultMeter;
                  if (
                    current.signature === meter.signature &&
                    current.division === meter.division
                  ) {
                    if (song.bpm !== bpm) change({ ...song, bpm });
                    return true;
                  }
                  const next = changeMeter(song, meter);
                  if (!next) return false;
                  change({ ...next, bpm });
                  return true;
                }}
                apply={(nextPart, firstBar) => {
                  const parts = [...song.parts];
                  parts[idx] = nextPart;
                  change({ ...song, parts }, idx, firstBar);
                  notify('선택한 마디에 허밍 가락을 넣었어요.');
                }}
              />
            )}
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
              disabled={!contents.rhythm || count === 1}
              onClick={() =>
                edit((p) => {
                  for (const row of Object.values(p.drums)) {
                    const pattern = row.slice(bar * size, (bar + 1) * size);
                    for (let i = 0; i < row.length; i++) row[i] = pattern[i % size];
                  }
                })
              }
            >
              이 리듬을 구간 전체에 복사
            </button>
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
              <select
                value={contents.chord ?? ''}
                onChange={(event) => {
                  const chord = event.target.value as ChordId | '';
                  edit((p) => {
                    p.harmony.chords[bar] = chord || null;
                  }, bar);
                }}
              >
                <option value="">쉼</option>
                {Object.entries(CHORDS).map(([id, chord]) => (
                  <option key={id} value={id}>
                    {id} · {chord.name}
                  </option>
                ))}
              </select>
            </label>
            {contents.chord && <small>{CHORDS[contents.chord].tones.join(' · ')}</small>}
          </div>
          {backing ? (
            <BackingGrid editor={editor} pattern={backing} />
          ) : (
            <label className="mc-check">
              <input
                type="checkbox"
                checked={part.harmony.bass}
                disabled={!part.harmony.chords.some(Boolean)}
                onChange={(event) =>
                  edit((p) => {
                    p.harmony.bass = event.target.checked;
                  }, bar)
                }
              />
              {part.harmony.patterns
                ? '구간의 기본 반주에 베이스 넣기'
                : '이 구간에 낮은 베이스 넣기'}
            </label>
          )}
        </div>
      )}

      <section className="mc-measure-recommend" aria-label={element + ' 후보'}>
        <h3>{element} 후보</h3>
        {filled[element] && <small>적용하면 이 마디의 {element} 소리가 바뀌어요.</small>}
        <div className="mc-measure-candidates">
          {candidates.map((candidate, index) => {
            const id = 'measure-candidate-' + element + '-' + index;
            const active = playing === id;
            return (
              <div className="mc-measure-candidate" key={candidate.title}>
                <b>{candidate.title}</b>
                <small>{candidate.reason}</small>
                <div className="mc-line">
                  <button
                    className="mc-btn"
                    aria-label={candidate.title + (active ? ' 정지' : ' 함께 듣기')}
                    aria-pressed={active}
                    onClick={() => {
                      const preview = structuredClone(song);
                      applyMeasureCandidate(preview.parts[idx], bar, candidate);
                      play(id, preview, start, start + size);
                    }}
                  >
                    {active ? (
                      <>
                        <Square size={13} />
                        정지
                      </>
                    ) : (
                      <>
                        <Play size={13} />
                        함께 듣기
                      </>
                    )}
                  </button>
                  <button
                    className="mc-link"
                    aria-label={candidate.title + ' 적용'}
                    disabled={candidate.element === '화음' && candidate.chord === contents.chord}
                    onClick={() => {
                      edit((p) => applyMeasureCandidate(p, bar, candidate));
                      notify(`${absoluteBar + 1}마디에 적용했어요.`);
                    }}
                  >
                    <Check size={14} />
                    적용
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      {!guided && element !== '멜로디' && (
        <details className="mc-details">
          <summary>{element === '리듬' ? '구간 리듬 패턴' : '구간 화음 진행'}</summary>
          <div className="mc-chips">
            {element === '리듬'
              ? rhythms.map((name, i) => (
                  <button
                    key={name}
                    aria-pressed={hasBeat(part, i)}
                    onClick={() => edit((p) => setBeat(p, i), bar)}
                  >
                    {name}
                  </button>
                ))
              : progressions.map(({ name, chords }) => (
                  <button
                    key={name}
                    aria-pressed={part.harmony.chords.every(
                      (chord, i) => chord === chords[i % chords.length],
                    )}
                    onClick={() => {
                      const next = structuredClone(song);
                      next.parts[idx].harmony.chords = part.harmony.chords.map(
                        (_, i) => chords[i % chords.length],
                      );
                      change(next);
                      play('measure-progression', next, offset, offset + size * count);
                    }}
                  >
                    {name}
                  </button>
                ))}
            <button
              onClick={() =>
                edit((p) => {
                  if (element === '리듬') {
                    for (const row of Object.values(p.drums)) row.fill(false);
                  } else {
                    p.harmony.chords.fill(null);
                    p.harmony.bass = false;
                    delete p.harmony.patterns;
                  }
                }, bar)
              }
            >
              {element === '리듬' ? '드럼 없이' : '화음 없이'}
            </button>
          </div>
        </details>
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
