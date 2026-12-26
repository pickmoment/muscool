import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Lightbulb,
  Headphones,
  Circle,
  BookOpen,
  SlidersHorizontal,
} from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { lessons, lessonUnits, type Lesson } from '../../content/lessons';
import { missions } from '../../content/missions';
import { insights } from '../../content/insights';
import { useLessonSession } from './useLessonSession';
import { tasks, training } from '../../content/workshop';
import { LivePlayer, useLivePlayer } from './LivePlayer';
import { missionFeedback } from '../../music/missionFeedback';
import {
  comparePractice,
  heardPractice,
  finishCourse,
  milestone,
  startCourse,
} from '../../music/course';
import { studioCopy, type PracticeLocation } from '../../music/lessonTransfer';
import { Workshop, type CourseProps } from './Workshop';
import { SoundLab } from './SoundLab';

// Retain the persisted stage numbers of the original course.
const stages = [
  { id: 1, label: '소리 실험' },
  { id: 3, label: '내 곡 미션' },
  { id: 4, label: '발견 기록' },
];
export default function LessonDetail({
  lesson,
  onSelect,
  completed,
  onComplete,
  transport,
  course,
  save,
  status,
  note,
  onNote,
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
  note: string;
  onNote: (value: string) => void;
  fromLibrary: boolean;
  onFocus: (stage: number) => void;
}) {
  const [seed] = useState(() => course ?? startCourse(lesson));
  const work = course ?? seed;
  const session = useLessonSession(transport);
  const [title, setTitle] = useState(
    work.song.name === '배우기 · 나의 첫 곡' ? '' : work.song.name,
  );
  const final = lesson.id === 'complete-piece';
  const task = tasks[lesson.id];
  const insight = insights[lesson.id];
  const entry = work.course?.[lesson.id];
  const mission = missions[lesson.id];
  const review = useMemo(() => {
    if (!entry) return;
    const scope = comparePractice(lesson, seed.song, work.song, entry.bar);
    return { ...scope, feedback: missionFeedback(lesson.id, seed.song, work.song, entry.bar) };
  }, [entry, lesson, seed.song, work.song]);
  const player = useLivePlayer({
    id: 'discovery',
    session,
    tracks: {
      before:
        review?.changed && review.hasBefore
          ? {
              label: '수업 시작 때',
              score: seed.song,
              start: review.start,
              end: review.originalEnd,
            }
          : undefined,
      after: {
        label: '연습곡',
        score: work.song,
        start: review?.start ?? 0,
        end: review?.end ?? 16,
      },
    },
    range: review && { start: review.start, end: review.end, audition: true },
    heard: (track) => {
      const heard = heardPractice(work, lesson.id, track.start, track.end);
      if (heard !== work) save(heard);
    },
  });
  const remaining = milestone(lesson.id, work.song);
  const ready = entry?.heard && !remaining && (!final || title.trim().length > 0);
  const index = lessons.indexOf(lesson);
  const unit = lessonUnits.find((u) => u.id === lesson.unit)!;
  const done = completed.includes(lesson.id);
  const next = lessons[index + 1];
  const [stage, setStage] = useState(() => {
    if (fromLibrary && work.song.finished) return 4;
    if (initialStage !== undefined && initialStage >= 0 && initialStage <= 4)
      return initialStage <= 1 ? 1 : initialStage <= 3 ? 3 : 4;
    if (fromLibrary) return 3;
    if (done) return 1;
    if (entry?.heard && !remaining) return 4;
    return entry ? 3 : 1;
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const hints = useRef<HTMLDetailsElement>(null);
  const editLocation = useRef<PracticeLocation>(undefined);
  const updateLocation = useCallback((value: PracticeLocation) => {
    editLocation.current = value;
  }, []);
  useEffect(() => {
    if (initialStage !== stage) onFocus(stage);
  }, [stage, initialStage, onFocus]);
  const move = (i: number) => {
    if (i === stage) return;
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
    const copy = studioCopy(work.song, lesson, editLocation.current);
    save(copy);
    window.location.hash = 'edit/' + copy.song.id + '/' + lesson.id;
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
            {unit.title} · {index + 1}/{lessons.length}강 · {lesson.minutes}분
          </small>
        </div>
        <div className="mc-line">
          {stage === 3 && course && <small role="status">{status}</small>}
          {stage >= 3 && course && (
            <button className="mc-btn" onClick={openStudio}>
              내 곡으로 복사 <ArrowRight size={16} />
            </button>
          )}
          <a className="mc-mode" href={'#daily/' + lesson.id}>
            <Headphones size={16} />
            {task.practice ? training[task.practice] : '리듬 · 음감 연습'}
          </a>
        </div>
      </div>
      <div className="mc-stages" role="group" aria-label="수업 단계">
        {stages.map(({ id, label }) => (
          <button key={id} aria-pressed={stage === id} onClick={() => move(id)}>
            {label}
          </button>
        ))}
      </div>
      {session.message && (
        <p className="mc-note" role="status">
          {session.message}
        </p>
      )}
      <div className="mc-layout">
        <div hidden={stage !== 1} className="learn-edit">
          <section className="mc-panel">
            <h2>{lesson.prediction}</h2>
            <p className="lesson-goal">{mission.goal}</p>
            <SoundLab lesson={lesson} transport={transport} session={session} />
            <div className="mc-bottom">
              <button className="mc-primary" onClick={() => move(3)}>
                연습곡에 적용하기 <ArrowRight size={17} />
              </button>
            </div>
          </section>
        </div>
        <div hidden={stage !== 3} className="learn-edit">
          <Workshop
            key={work.versions[0]?.updatedAt}
            work={work}
            lesson={lesson}
            session={session}
            save={save}
            next={() => move(4)}
            transport={transport}
            onLocation={updateLocation}
            onHelp={() => {
              if (!hints.current) return;
              hints.current.open = true;
              hints.current.querySelector('summary')?.focus();
            }}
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
            {review && (
              <>
                <p>
                  <b>
                    {review.label} · {review.feedback.title}
                  </b>
                </p>
                {review.hasAfter && <LivePlayer player={player} step={transport.step} />}
              </>
            )}
            <p>{lesson.exercise.reflection}</p>
            <label>
              내가 고른 소리와 그 이유 · 선택
              <textarea
                className="learn-title"
                rows={3}
                maxLength={300}
                value={note}
                onChange={(e) => onNote(e.target.value)}
                placeholder="어디를 바꿨을 때 어떤 느낌이 들었나요?"
              />
            </label>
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
                미션으로 돌아가기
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
                  연습곡 · {insight.tool}
                </h3>
                {!course && <p>첫 편집부터 연습곡이 자동 저장돼요.</p>}
                <details id="mission-hints" ref={hints}>
                  <summary>실습 힌트</summary>
                  <ol className="workshop-steps">
                    {mission.hints.map((hint) => (
                      <li key={hint}>{hint}</li>
                    ))}
                  </ol>
                  <p>
                    <b>{insight.path}</b>
                  </p>
                  <p>{insight.tip}</p>
                </details>
              </>
            ) : (
              <>
                <h3>
                  <Lightbulb size={17} />
                  이론과 힌트
                </h3>
                <details>
                  <summary>왜 그렇게 들릴까요?</summary>
                  <p>{insight.feel}</p>
                  <p>{lesson.instruction}</p>
                  <p>{lesson.principle[0]}</p>
                  <p>{lesson.principle[1]}</p>
                  <p>{insight.why}</p>
                  <b>{insight.tryIt}</b>
                </details>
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
                onClick={() => (l.id === lesson.id ? move(1) : onSelect(l.id))}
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
