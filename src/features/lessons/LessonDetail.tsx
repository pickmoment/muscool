import { useEffect, useMemo, useRef, useState } from 'react';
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
  SlidersHorizontal,
} from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { lessons, lessonUnits, type Lesson } from '../../content/lessons';
import { lessonExample } from '../../content/examples';
import { insights } from '../../content/insights';
import { useLessonSession } from './useLessonSession';
import { tasks, training } from '../../content/workshop';
import { finishCourse, milestone, startCourse } from '../../music/course';
import { studioCopy } from '../../music/lessonTransfer';
import { Workshop, type CourseProps } from './Workshop';
import { SoundLab } from './SoundLab';
import { ExperimentSummary } from './ExperimentSummary';

const stages = ['비교 듣기', '원리 실험', '귀로 구별', '내 곡 실습', '돌아보기'];
export default function LessonDetail({
  lesson,
  onSelect,
  completed,
  onComplete,
  transport,
  course,
  save,
  status,
  checked,
  onCheck,
  initialStage,
  onFocus,
  fromLibrary,
}: CourseProps & {
  lesson: Lesson;
  onSelect: (id: string | null) => void;
  completed: string[];
  onComplete: (id: string) => void;
  transport: Transport;
  initialStage?: number;
  fromLibrary: boolean;
  onFocus: (stage: number) => void;
}) {
  const [seed] = useState(() => course ?? startCourse(lesson));
  const work = course ?? seed;
  const session = useLessonSession(lesson, transport, () => onCheck(lesson.id));
  const [title, setTitle] = useState(
    work.song.name === '배우기 · 나의 첫 곡' ? '' : work.song.name,
  );
  const final = lesson.id === 'complete-piece';
  const task = tasks[lesson.id];
  const insight = insights[lesson.id];
  const entry = work.course?.[lesson.id];
  const passed = checked.includes(lesson.id);
  const remaining = milestone(lesson.id, work.song);
  const ready = passed && entry?.heard && !remaining && (!final || title.trim().length > 0);
  const index = lessons.indexOf(lesson);
  const unit = lessonUnits.find((u) => u.id === lesson.unit)!;
  const done = completed.includes(lesson.id);
  const next = lessons[index + 1];
  const [stage, setStage] = useState(() => {
    if (fromLibrary) return work.song.finished ? 4 : 3;
    if (initialStage !== undefined && stages[initialStage]) return initialStage;
    if (done) return 0;
    if (passed && entry?.heard && !remaining) return 4;
    return passed || entry ? 3 : 0;
  });
  const [reveal, show] = useState(false);
  const explained = reveal || session.heard.length === 2;
  const examples = useMemo(
    () => ({ a: lessonExample(lesson.id, 'a'), b: lessonExample(lesson.id, 'b') }),
    [lesson.id],
  );
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (initialStage !== stage) onFocus(stage);
  }, [stage, initialStage, onFocus]);
  const move = (i: number) => {
    session.cancel();
    setStage(i);
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  const complete = done && (!final || work.song.finished);
  const finish = () => {
    if (!ready) return;
    session.cancel();
    if (final) save(finishCourse(work, title));
    onComplete(lesson.id);
  };
  const openStudio = () => {
    session.cancel();
    const copy = studioCopy(work.song, lesson);
    save(copy);
    location.hash = 'edit/' + copy.song.id + '/' + lesson.id;
  };
  return (
    <div className="learn-studio">
      <div className="mc-head">
        <div className="mc-line">
          <button className="mc-icon" aria-label="수업 목록" onClick={() => onSelect(null)}>
            <ArrowLeft size={19} />
          </button>
          <h1 ref={heading} tabIndex={-1}>
            {lesson.title}
          </h1>
          <small>
            {index + 1}/{lessons.length}강 · {lesson.minutes}분
          </small>
        </div>
        <div className="mc-line">
          {stage === 3 && course && <small role="status">{status}</small>}
          <a className="mc-mode" href={'#daily/' + lesson.id}>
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
            <p>{insight.feel}</p>
            <div className="ac-key">
              <small>옅은 배경 한 칸이 한 박이에요. 왼쪽부터 따라가세요.</small>
              {lesson.category === 'rhythm' && <small>쿵 · 킥　짝 · 스네어　칫 · 하이햇</small>}
            </div>
            {(['a', 'b'] as const).map((v, i) => {
              const playing = session.playing === 'example-' + v;
              return (
                <button
                  key={v}
                  className="learn-example"
                  aria-pressed={playing}
                  aria-describedby={explained ? 'example-' + v : undefined}
                  aria-label={'예시 ' + v.toUpperCase() + (playing ? ' 정지' : ' 듣기')}
                  onClick={() => void session.example(v)}
                >
                  <span className="mc-line">
                    <b id={'example-' + v}>
                      {v.toUpperCase()} ·{' '}
                      {explained ? lesson.exercise.settings[i] : lesson.bars + '마디'}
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
            {explained ? (
              <div className="ac-answer" role="status">
                <b>무엇이 달랐나요?</b>
                <p>{lesson.instruction}</p>
              </div>
            ) : (
              <div className="mc-line">
                <small>{session.heard.length}/2 듣기 완료</small>
                <button className="mc-link" onClick={() => show(true)}>
                  차이 먼저 확인하기
                </button>
              </div>
            )}
            <div className="mc-bottom">
              <button className="mc-primary" onClick={() => move(1)}>
                직접 바꿔 보기 <ArrowRight size={17} />
              </button>
            </div>
          </section>
        )}
        <div hidden={stage !== 1} className="learn-edit">
          <section className="mc-panel">
            <h2>{lesson.exercise.parameter}</h2>
            <p>{lesson.principle[0]}</p>
            <SoundLab lesson={lesson} transport={transport} session={session} />
            <div className="ac-reason">
              <h3>
                <Lightbulb size={18} />왜 그렇게 들릴까요?
              </h3>
              <p>{lesson.principle[1]}</p>
              <p>{insight.why}</p>
              <b>{insight.tryIt}</b>
            </div>
            <div className="mc-bottom">
              <button className="mc-link" onClick={() => move(0)}>
                <ArrowLeft size={16} />
                예시 듣기
              </button>
              <button className="mc-primary" onClick={() => move(2)}>
                귀로 구별하기 <ArrowRight size={17} />
              </button>
            </div>
          </section>
        </div>
        {stage === 2 && (
          <section className="mc-panel learn-quiz">
            <h2>{lesson.question}</h2>
            <p>
              앞의 두 예시를 다른 빠르기로 연주해요. 두 소리를 끝까지 듣고 골라 보세요. 순서는
              무작위예요.
            </p>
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
            <div className="ac-answer" role="status">
              {session.correct ? (
                <>
                  <b>차이를 찾았어요!</b>
                  <p>처음 비교한 예시에서 {lesson.explanation}</p>
                </>
              ) : session.retry ? (
                <>
                  <b>다시 들어볼까요? 두 소리의 순서를 새로 정했어요.</b>
                  <p>{lesson.instruction}</p>
                </>
              ) : passed ? (
                '이미 구별한 문제예요. 다시 풀어도 좋아요.'
              ) : session.listened.length === 2 ? (
                '어느 쪽인지 골라 보세요.'
              ) : (
                '두 소리를 들으면 선택할 수 있어요.'
              )}
            </div>
            <div className="mc-bottom">
              <button className="mc-link" onClick={() => move(1)}>
                <ArrowLeft size={16} />
                원리 실험
              </button>
              <button className="mc-primary" onClick={() => move(3)}>
                내 곡 실습하기 <ArrowRight size={17} />
              </button>
            </div>
          </section>
        )}
        <div hidden={stage !== 3} className="learn-edit">
          <Workshop
            key={work.versions[0]?.updatedAt}
            work={work}
            lesson={lesson}
            session={session}
            save={save}
            next={() => move(4)}
            transport={transport}
          />
        </div>
        {stage === 4 && (
          <section className="mc-panel">
            <h2>
              {complete
                ? final
                  ? '내 첫 곡을 완성했어요'
                  : '수업을 마쳤어요'
                : final
                  ? '첫 곡에 이름을 붙여요'
                  : '내가 바꾼 소리 떠올리기'}
            </h2>
            <p>{lesson.exercise.reflection}</p>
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
                  { ok: passed, name: '두 소리 구별하기', to: 2 },
                  { ok: !!entry, name: lesson.exercise.parameter + ' 편집하기', to: 3 },
                  { ok: entry?.heard, name: final ? '전체 곡 듣기' : '수정한 곡 듣기', to: 3 },
                ].map(({ ok, name, to }) => (
                  <button key={name} onClick={() => move(to)}>
                    {ok ? <Check size={17} /> : <Circle size={15} />}
                    {name}
                    <small>{ok ? '완료' : '이동 →'}</small>
                  </button>
                ))}
              </div>
            )}
            {remaining && !complete && (
              <button className="mc-link" onClick={() => move(3)}>
                {remaining}
                <ArrowRight size={15} />
              </button>
            )}
            {complete && (
              <div className="ac-answer" role="status">
                {final
                  ? '내 음악에 완성본을 보관했어요. 작곡하기에서 사본을 열면 믹스와 출력으로 이어집니다.'
                  : next?.unit === lesson.unit
                    ? '다음 수업에서는 ' + next.description
                    : unit.connection}
              </div>
            )}
            <div className="mc-bottom">
              <button className="mc-link" onClick={() => move(3)}>
                <ArrowLeft size={16} />
                실습으로 돌아가기
              </button>
              {complete ? (
                next ? (
                  <button className="mc-primary" onClick={() => onSelect(next.id)}>
                    다음 수업 · {next.title} <ArrowRight size={17} />
                  </button>
                ) : (
                  <a className="mc-primary" href="#lessons/projects">
                    작품 만들기 <ArrowRight size={17} />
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
          <section className="mc-coach">
            {stage >= 3 ? (
              <>
                <h3>
                  <SlidersHorizontal size={17} />
                  {insight.tool}
                </h3>
                <p>
                  <b>{insight.path}</b>
                </p>
                <p>{insight.tip}</p>
                {course && (
                  <button className="mc-btn" onClick={openStudio}>
                    작곡하기에서 사본 열기 <ArrowRight size={16} />
                  </button>
                )}
                <p>
                  {course
                    ? '사본에서 바꾼 내용은 연습곡에 반영되지 않아요.'
                    : '첫 편집부터 연습곡이 자동 저장돼요. 수업마다 같은 곡을 이어 만들어요.'}
                </p>
              </>
            ) : (
              <>
                <h3>
                  <Headphones size={17} />
                  오늘의 목표
                </h3>
                <p>{lesson.objective}</p>
                <details>
                  <summary>헷갈리기 쉬운 점</summary>
                  <p>{lesson.misconception}</p>
                </details>
              </>
            )}
          </section>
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
          <a className="mc-lesson" href="#lessons/projects">
            <BookOpen size={16} />
            작품 만들기 <ArrowRight size={15} />
          </a>
        </aside>
      </div>
    </div>
  );
}
