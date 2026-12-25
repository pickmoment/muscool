import { useMemo, useState } from 'react';
import { Headphones, Lightbulb, Square, Play } from 'lucide-react';
import { phraseExercises } from '../../music/phrasePractice';
import { partBars, partBarSteps, partLabel } from '../../music/song';
import { Modal } from '../../shared/Modal';
import Coach from './Coach';
import type { Editor } from './Composer';
import './practice.css';

type Props = { editor: Editor; themesOnly?: boolean };
export function CoachButton({ editor, themesOnly }: Props) {
  const [open, setOpen] = useState(false);
  function close() {
    editor.transport.stop();
    setOpen(false);
  }
  return (
    <>
      <button
        className="mc-btn"
        onClick={() => {
          editor.transport.stop();
          setOpen(true);
        }}
      >
        <Lightbulb size={15} />
        작곡 도우미
      </button>
      {open && (
        <Modal title={partLabel(editor.part) + ' 다듬기'} onClose={close}>
          <Coach
            {...editor}
            themesOnly={themesOnly}
            change={(...args) => {
              close();
              editor.change(...args);
            }}
          />
        </Modal>
      )}
    </>
  );
}

function PracticeDialog({ editor, close }: Props & { close: () => void }) {
  const { song, idx, bar, part, playing, transport, change, notify } = editor;
  const exercises = useMemo(() => phraseExercises(song, idx, bar), [song, idx, bar]);
  const [selected, setSelected] = useState(0);
  const task = exercises[selected];
  const size = partBarSteps(part);
  const extending = task && task.editBar >= partBars(part);
  return (
    <Modal title="내 곡으로 연습" onClose={close} className="mc-practice" focusFirstButton>
      {task ? (
        <>
          <div className="mc-chips">
            {exercises.map(({ title }, i) => (
              <button
                key={title}
                aria-pressed={i === selected}
                onClick={() => {
                  transport.stop();
                  setSelected(i);
                }}
              >
                {title}
              </button>
            ))}
          </div>
          <h3>{task.question}</h3>
          <p>
            {extending ? '기존 마디를 유지하고 이 구간 끝에 붙여요. ' : ''}
            {task.start / size + 1}
            {task.end - task.start > size ? '~' + task.end / size : ''}마디를 들어보세요.
          </p>
          <div className="mp-options">
            {task.options.map(({ song: take, title }, i) => {
              const id = 'phrase-take-' + i;
              return (
                <div key={id}>
                  <strong>
                    {i ? 'B' : 'A'} · {title}
                  </strong>
                  <button
                    className="mc-btn"
                    aria-pressed={playing === id}
                    onClick={() => {
                      if (playing === id) transport.stop();
                      else
                        void transport.start(
                          take,
                          { start: task.start, end: task.end, loop: false, audition: true },
                          undefined,
                          id,
                        );
                    }}
                  >
                    {playing === id ? (
                      <>
                        <Square size={14} />
                        정지
                      </>
                    ) : (
                      <>
                        <Play size={14} />
                        {i ? 'B' : 'A'} 듣기
                      </>
                    )}
                  </button>
                  <button
                    className="primary-button"
                    onClick={() => {
                      close();
                      if (take === song) return;
                      change(take, idx, task.editBar);
                      notify('‘' + title + '’ 적용 완료. 되돌리기로 이전 소리를 찾을 수 있어요.');
                    }}
                  >
                    {take === song ? '그대로 두기' : (i ? 'B' : 'A') + ' 적용'}
                  </button>
                </div>
              );
            })}
          </div>
          <details>
            <summary>어떤 차이가 있나요?</summary>
            <p>{task.explanation}</p>
          </details>
        </>
      ) : (
        <p>
          멜로디나 드럼이 있는 마디를 골라 보세요. 소리가 꺼져 있거나 마디가 가득 찬 경우에도 비교할
          안이 없을 수 있어요.
        </p>
      )}
      <div className="modal-actions">
        <button className="secondary-button" onClick={close}>
          유지하고 직접 편집
        </button>
      </div>
    </Modal>
  );
}

export function PracticeButton({ editor }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="mc-btn"
        onClick={() => {
          editor.transport.stop();
          setOpen(true);
        }}
      >
        <Headphones size={15} />내 곡으로 연습
      </button>
      {open && (
        <PracticeDialog
          editor={editor}
          close={() => {
            editor.transport.stop();
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
