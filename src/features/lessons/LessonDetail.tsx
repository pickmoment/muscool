import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Lightbulb,
  Play,
  Square,
  Headphones,
  Circle,
  BookOpen,
} from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { lessons, lessonUnits } from '../../content/lessons';
import type { Lesson } from '../../content/lessons';
import { lessonExample } from '../../content/examples';
import { useLessonSession } from './useLessonSession';
import { tasks, training } from '../../content/workshop';
import { finishCourse, milestone, startCourse } from '../../music/course';
import { Workshop } from './Workshop';
import type { CourseProps } from './Workshop';
import { ExperimentSummary } from './ExperimentSummary';
import Cover from '../compose/Cover';

const stages = ['비교 듣기', '소리 구별', '내 곡 실습', '마무리'];
export function LessonDetail({
  lesson,
  onSelect,
  completed,
  onComplete,
  activeSongId,
  transport,
  course,
  save,
  status,
  checked,
  onCheck,
}: CourseProps & {
  lesson: Lesson;
  onSelect: (id: string | null) => void;
  completed: string[];
  onComplete: (id: string) => void;
  activeSongId?: string;
  transport: Transport;
}) {
  const [seed] = useState(() => course ?? startCourse(lesson));
  const work = course ?? seed;
  const session = useLessonSession(lesson, transport, () => onCheck(lesson.id));
  const songId = course?.song.id ?? activeSongId;
  const [title, setTitle] = useState(
    work.song.name === '배우기 · 나의 첫 곡' ? '' : work.song.name,
  );
  const final = lesson.id === 'complete-piece';
  const task = tasks[lesson.id];
  const entry = work.course?.[lesson.id];
  const passed = checked.includes(lesson.id);
  const remaining = milestone(lesson.id, work.song);
  const ready = passed && entry?.heard && !remaining && (!final || title.trim().length > 0);
  const finish = () => {
    if (!ready) return;
    session.cancel();
    if (final) save(finishCourse(work, title));
    onComplete(lesson.id);
  };
  const index = lessons.findIndex((l) => l.id === lesson.id);
  const unit = lessonUnits.find((u) => u.id === lesson.unit)!;
  const done = completed.includes(lesson.id);
  const next = lessons[index + 1];
  const [stage, setStage] = useState(() => {
    if (done) return 0;
    if (passed && entry?.heard && !remaining) return 3;
    return passed || entry ? 2 : 0;
  });
  const examples = useMemo(
    () => ({ a: lessonExample(lesson.id, 'a'), b: lessonExample(lesson.id, 'b') }),
    [lesson.id],
  );
  const move = (i: number) => {
    session.cancel();
    setStage(i);
    window.scrollTo(0, 0);
  };
  const complete = done && (!final || work.song.finished);
  return (
    <div className="learn-studio">
      <div className="mc-head">
        <div className="mc-line">
          <button className="mc-icon" aria-label="수업 목록" onClick={() => onSelect(null)}>
            <ArrowLeft size={19} />
          </button>
          <div className="mc-title">
            <h1>{lesson.title}</h1>
          </div>
          <small role="status">
            {stage === 2 && course
              ? status
              : lesson.minutes + '분 · ' + (index + 1) + '/' + lessons.length}
          </small>
        </div>
        <div className="mc-line">
          {songId && (
            <a className="mc-btn" href={'#edit/' + songId}>
              내 곡 열기
            </a>
          )}
          <a className="mc-mode" href={task.practice ? '#daily/' + lesson.id : '#daily'}>
            <Headphones size={16} />
            {task.practice ? training[task.practice] : '리듬 · 음감 연습'}
          </a>
        </div>
      </div>
      <div className="mc-stages" role="group" aria-label="수업 단계">
        {stages.map((s, i) => (
          <button key={s} aria-pressed={stage === i} onClick={() => move(i)}>
            <span aria-hidden="true">{i + 1}</span>
            {s}
          </button>
        ))}
      </div>
      {session.message && (
        <p className="mc-note" role="status">
          {session.message}
        </p>
      )}
      <div className="mc-layout">
        {stage === 0 && (
          <section className="mc-panel">
            <h2>{lesson.prediction}</h2>
            <p>{lesson.instruction}</p>
            {(['a', 'b'] as const).map((v, i) => {
              const playing = session.playing === 'example-' + v;
              return (
                <button
                  key={v}
                  className="learn-example"
                  aria-label={'예시 ' + v.toUpperCase() + (playing ? ' 정지' : ' 듣기')}
                  onClick={() => void session.example(v)}
                >
                  <span className="mc-line">
                    <b>
                      {v.toUpperCase()} · {lesson.exercise.settings[i]}
                    </b>
                    <span className="mc-listen">
                      {playing ? (
                        <Square size={14} fill="currentColor" />
                      ) : (
                        <Play size={14} fill="currentColor" />
                      )}
                      {playing ? '멈추기' : session.heard.includes(v) ? '다시 듣기' : '듣기'}
                    </span>
                  </span>
                  <ExperimentSummary
                    project={examples[v]}
                    bars={lesson.bars}
                    step={playing ? transport.step : -1}
                  />
                </button>
              );
            })}
            <div className="mc-bottom">
              <small>
                {lesson.bars}마디씩 · {session.heard.length}/2 듣기 완료
              </small>
              <button className="mc-primary" onClick={() => move(1)}>
                소리 구별하기 <ArrowRight size={17} />
              </button>
            </div>
          </section>
        )}
        {stage === 1 && (
          <section className="mc-panel learn-quiz">
            <h2>{lesson.question}</h2>
            <p>빠르기를 바꾼 두 소리예요. 순서는 무작위예요. 둘 다 끝까지 듣고 답을 골라보세요.</p>
            <div className="learn-pair">
              {session.clips.map((clip, i) => {
                const playing = session.playing === 'quiz-' + i;
                const heard = session.listened.includes(i);
                return (
                  <div key={i}>
                    <button
                      className="learn-play"
                      aria-pressed={playing}
                      onClick={() => void session.listen(i)}
                      aria-label={'소리 ' + (i + 1) + (playing ? ' 정지' : ' 듣기')}
                    >
                      {playing ? (
                        <Square fill="currentColor" size={22} />
                      ) : (
                        <Play fill="currentColor" size={22} />
                      )}
                      <b>
                        소리 {i + 1} {playing ? '멈추기' : '듣기'}
                      </b>
                      <small>
                        {session.correct
                          ? '예시 ' + clip.variant.toUpperCase() + '와 같은 구성'
                          : playing
                            ? Math.floor(Math.max(0, transport.step) / 16) + 1 + '마디 재생 중'
                            : heard
                              ? '끝까지 들었어요'
                              : lesson.bars + '마디'}
                      </small>
                    </button>
                    <button
                      className="mc-btn"
                      aria-pressed={session.answer === i}
                      disabled={
                        session.listened.length < 2 || session.playing !== null || session.correct
                      }
                      onClick={() => session.choose(i)}
                    >
                      {session.correct && session.answer === i && <Check size={15} />}소리 {i + 1}{' '}
                      선택
                    </button>
                  </div>
                );
              })}
            </div>
            <p role="status">
              {session.correct
                ? '차이를 찾았어요! 처음 예시에서 ' + lesson.explanation
                : session.answer !== null
                  ? lesson.exercise.parameter + '에 집중해서 두 소리를 다시 들어보세요.'
                  : passed
                    ? '이미 확인한 문제예요. 다시 풀어도 좋아요.'
                    : '두 소리를 들으면 선택할 수 있어요.'}
            </p>
            <div className="mc-bottom">
              <button className="mc-link" onClick={() => move(0)}>
                <ArrowLeft size={16} />
                예시 다시 듣기
              </button>
              <button className="mc-primary" onClick={() => move(2)}>
                내 곡에서 연습하기 <ArrowRight size={17} />
              </button>
            </div>
          </section>
        )}
        <div hidden={stage !== 2} className="learn-edit">
          <Workshop
            key={work.versions[0]?.updatedAt}
            work={work}
            lesson={lesson}
            session={session}
            save={save}
            next={() => move(3)}
            transport={transport}
          />
        </div>
        {stage === 3 && (
          <section className="mc-panel">
            <div className="mc-line mc-finish">
              <Cover mood={work.song.mood} />
              <div>
                <h2>
                  {complete
                    ? '수업을 마쳤어요'
                    : final
                      ? '내 첫 곡을 완성해요'
                      : '이번 수업 돌아보기'}
                </h2>
                <p>{lesson.exercise.reflection}</p>
              </div>
            </div>
            {final && !complete && (
              <label>
                곡 제목
                <input
                  className="learn-title"
                  value={title}
                  maxLength={60}
                  placeholder="첫 곡에 이름을 지어보세요"
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
            )}
            {!complete && (
              <div className="learn-checks">
                {[
                  { ok: passed, name: '두 소리 구별하기', to: 1 },
                  { ok: !!entry, name: lesson.exercise.parameter + ' 편집하기', to: 2 },
                  { ok: entry?.heard, name: final ? '전체 곡 듣기' : '수정한 곡 듣기', to: 2 },
                ].map(({ ok, name, to }) => (
                  <button key={name} onClick={() => move(to)}>
                    {ok ? <Check size={17} /> : <Circle size={15} />}
                    {name}
                    <small>{ok ? '완료' : '이동 →'}</small>
                  </button>
                ))}
              </div>
            )}
            {remaining && !complete && <p>{remaining}</p>}
            {complete && (
              <p role="status">
                {final
                  ? '내 음악에서 완성한 곡과 보관한 버전을 확인할 수 있어요.'
                  : next?.unit === lesson.unit
                    ? '다음 수업에서는 ' + next.description
                    : unit.connection}
              </p>
            )}
            <div className="mc-bottom">
              <button className="mc-link" onClick={() => move(2)}>
                <ArrowLeft size={16} />
                실습으로 돌아가기
              </button>
              {complete ? (
                next ? (
                  <button className="mc-primary" onClick={() => onSelect(next.id)}>
                    다음 수업 · {next.title} <ArrowRight size={17} />
                  </button>
                ) : (
                  <a className="mc-primary" href="#library">
                    내 음악 보기 <ArrowRight size={17} />
                  </a>
                )
              ) : (
                <button className="mc-primary" disabled={!ready} onClick={finish}>
                  <Check size={16} />
                  {final ? '곡 완성하기' : '수업 완료'}
                </button>
              )}
            </div>
          </section>
        )}
        <aside className="mc-aside">
          <div className="mc-timeline">
            <div className="mc-line">
              <h3>{unit.title}</h3>
              <button onClick={() => onSelect(null)}>모든 단원</button>
            </div>
            {unit.lessons.map((l, i) => (
              <button
                key={l.id}
                className="mc-flow learn-item"
                aria-pressed={lesson.id === l.id}
                onClick={() => (l.id === lesson.id ? move(0) : onSelect(l.id))}
              >
                <span>
                  {i + 1} · {l.title}
                </span>
                {completed.includes(l.id) ? <Check size={15} /> : <small>{l.minutes}분</small>}
              </button>
            ))}
          </div>
          <div className="mc-coach">
            <h3>
              <Lightbulb size={17} />
              {stage === 2 ? '실습 도우미' : '듣기 도우미'}
            </h3>
            {stage === 2 ? (
              <>
                <p>{lesson.exercise.task}</p>
                <ol>
                  {lesson.exercise.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </>
            ) : (
              <>
                <p>{stage === 0 ? lesson.principle[0] : lesson.objective}</p>
                <p>{stage === 0 ? lesson.principle[1] : lesson.misconception}</p>
              </>
            )}
            {stage === 0 && (
              <details>
                <summary>헷갈리기 쉬운 점</summary>
                <p>{lesson.misconception}</p>
              </details>
            )}
            {stage !== 0 && (
              <button className="mc-link" onClick={() => move(0)}>
                <Headphones size={15} /> 예시 비교하기
              </button>
            )}
          </div>
          <button className="mc-lesson" onClick={() => onSelect(null)}>
            <BookOpen size={16} /> 수업 목록 보기 <ArrowRight size={15} />
          </button>
        </aside>
      </div>
    </div>
  );
}
