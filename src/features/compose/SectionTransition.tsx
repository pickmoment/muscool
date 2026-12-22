import { useMemo, useState } from 'react';
import { ArrowRight, Repeat2, Square } from 'lucide-react';
import { barGrid } from '../../music/meter';
import { numberThemes, partBars, partLabel, partStartBar, type Song } from '../../music/song';
import { transitionCandidates } from '../../music/transitions';
import { Modal } from '../../shared/Modal';
import type { Editor } from './Composer';
import { MelodyBarNotes } from './CompositionListening';

type Props = Pick<Editor, 'song' | 'idx' | 'change' | 'transport'>;

export default function SectionTransition({ song, idx, change, transport }: Props) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState('');
  const before = Math.min(idx, song.parts.length - 2);
  const after = before + 1;
  const candidates = useMemo(
    () => (open ? transitionCandidates(song, before) : []),
    [song, before, open],
  );
  if (before < 0) return null;
  const selected = candidates.find(({ id }) => id === choice) ?? candidates[0];
  const named = numberThemes(song.parts);
  const nextBar = partStartBar(song, after);
  const size = barGrid(song.meter).steps;
  const originalActive = transport.playingId === 'transition-original';
  const candidateActive = transport.playingId === 'transition-candidate';
  const activeBar = originalActive || candidateActive ? Math.floor(transport.step / size) : -1;
  const displayed = originalActive ? song : (selected?.song ?? song);

  function close() {
    transport.stop();
    setOpen(false);
  }

  function listen(score: Song, id: string) {
    if (transport.playingId === id) transport.stop();
    else
      void transport.start(
        score,
        { start: (nextBar - 1) * size, end: (nextBar + 1) * size, loop: true, audition: true },
        undefined,
        id,
      );
  }

  return (
    <>
      <button
        className="mc-btn"
        onClick={() => {
          transport.stop();
          setChoice('');
          setOpen(true);
        }}
      >
        <ArrowRight size={15} />
        {before === idx ? '다음 구간과 연결' : '이전 구간과 연결'}
      </button>
      {open && (
        <Modal title={`${nextBar}–${nextBar + 1}마디 연결`} onClose={close}>
          <div className="mc-transition-flow" role="group" aria-label="구간 경계의 멜로디">
            {[before, after].map((index) => {
              const part = displayed.parts[index];
              const absolute = index === before ? nextBar - 1 : nextBar;
              return (
                <div key={index}>
                  <div className="mc-transition-label">{partLabel(named[index])}</div>
                  <div
                    className="mc-sketch-bar"
                    aria-current={activeBar === absolute ? 'step' : undefined}
                  >
                    <span>{absolute + 1}마디</span>
                    <MelodyBarNotes part={part} bar={index === before ? partBars(part) - 1 : 0} />
                    {activeBar === absolute && (
                      <i
                        className="mc-sketch-playhead"
                        aria-hidden="true"
                        style={{ left: `${((transport.step % size) / size) * 100}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {candidates.length > 0 ? (
            <div className="mc-transition-options" role="radiogroup" aria-label="연결 후보">
              {candidates.map((candidate) => (
                <label key={candidate.id}>
                  <input
                    type="radio"
                    name="section-transition"
                    checked={selected?.id === candidate.id}
                    onChange={() => {
                      transport.stop();
                      setChoice(candidate.id);
                    }}
                  />
                  <span>
                    <strong>{candidate.title}</strong>
                    <small>{candidate.detail}</small>
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p>이 경계에서 바꿀 수 있는 멜로디, 드럼, 화음 후보가 없어요.</p>
          )}
          <div className="mc-chips" role="group" aria-label="연결 비교 듣기">
            <button
              aria-pressed={originalActive}
              onClick={() => listen(song, 'transition-original')}
            >
              {originalActive ? <Square size={14} /> : <Repeat2 size={14} />}
              {originalActive ? '원래 구간 정지' : '원래 구간 반복'}
            </button>
            {selected && (
              <button
                aria-pressed={candidateActive}
                onClick={() => listen(selected.song, 'transition-candidate')}
              >
                {candidateActive ? <Square size={14} /> : <Repeat2 size={14} />}
                {candidateActive ? '후보 정지' : '후보 반복'}
              </button>
            )}
          </div>
          <div className="modal-actions">
            <button className="secondary-button" onClick={close}>
              취소
            </button>
            <button
              className="primary-button"
              disabled={!selected}
              onClick={() => {
                if (!selected) return;
                close();
                change(selected.song, idx);
              }}
            >
              연결 적용
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
