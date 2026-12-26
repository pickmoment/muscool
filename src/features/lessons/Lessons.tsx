import { lazy, useMemo, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Check,
  ChevronRight,
  Drum,
  Headphones,
  Layers3,
  Music2,
  Piano,
  Play,
  Search,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { lessonExample, lessonRange } from '../../content/examples';
import { completedLessonCount, lessons, lessonUnits } from '../../content/lessons';
import { missions } from '../../content/missions';
import { insights } from '../../content/insights';
import { tasks, training } from '../../content/workshop';
import { isCourseWork } from '../../music/lessonTransfer';
import { reviewDue } from '../../music/journey';
import type { Progress, Work } from '../../storage/database';
import type { Transport } from '../../audio/useTransport';
import { ListeningDesk } from './ListeningDesk';
import { courseLesson, lessonStageLabel, workHref } from '../studio/workEntry';
import './course.css';
import './learning-layout.css';

const Remix = lazy(() => import('./Remix'));
const LessonDetail = lazy(() => import('./LessonDetail'));
const icons = [AudioLines, Drum, Music2, Piano, Layers3, SlidersHorizontal];
type Props = {
  openingCourse?: Work;
  activeId?: string;
  progress: Progress;
  record: (progress: Progress) => void;
  works: Work[];
  save: (work: Work) => void;
  transport: Transport;
  status: string;
};
export default function Lessons({
  activeId,
  openingCourse,
  progress,
  record,
  works,
  save,
  transport,
  status,
}: Props) {
  const course = openingCourse ?? works.find(isCourseWork);
  const { lessons: completed, focus } = progress;
  const count = completedLessonCount(completed);
  const last = lessons.find((l) => l.id === focus?.id);
  const lesson = openingCourse
    ? courseLesson(openingCourse, progress)
    : lessons.find((l) => l.id === activeId);
  const upcoming = lessons.find((l) => !completed.includes(l.id));
  const pick = last && !completed.includes(last.id) ? last : (upcoming ?? last ?? lessons[0]);
  const [picked, setPicked] = useState<string>();
  const [query, search] = useState('');
  const unit = lessonUnits.find((u) => u.id === (picked ?? last?.unit ?? pick.unit))!;
  const term = query.trim().normalize().toLowerCase();
  const list = useMemo(
    () =>
      lessons.filter((l) => {
        if (!term) return l.unit === unit.id;
        const haystack = [
          l.title,
          l.description,
          lessonUnits.find((u) => u.id === l.unit)?.title,
          missions[l.id].goal,
          missions[l.id].constraint,
          l.exercise.parameter,
          l.misconception,
          ...l.principle,
          ...Object.values(insights[l.id]),
        ]
          .join(' ')
          .normalize()
          .toLowerCase();
        return term.split(/\s+/).every((word) => haystack.includes(word));
      }),
    [term, unit],
  );
  const project = works.find((w) => w.study && !w.song.finished);
  const review = works.some(
    (w) =>
      w.song.finished &&
      w.study &&
      reviewDue(w.study) &&
      !works.some((other) => other.study?.reviewOf === w.song.id && !other.song.finished),
  );
  if (activeId === 'remix') return <Remix transport={transport} save={save} />;
  if (lesson)
    return (
      <LessonDetail
        key={lesson.id}
        lesson={lesson}
        initialStage={focus?.id === lesson.id ? focus.stage : undefined}
        fromLibrary={!!openingCourse}
        onFocus={(stage) => record({ ...progress, focus: { id: lesson.id, stage } })}
        course={course}
        save={save}
        transport={transport}
        status={status}
        note={progress.notes?.[lesson.id] ?? ''}
        onNote={(value) =>
          record({ ...progress, notes: { ...progress.notes, [lesson.id]: value } })
        }
        completed={completed}
        onComplete={(id) => record({ ...progress, lessons: [...new Set([...completed, id])] })}
        onSelect={(id) => {
          setPicked(id ? undefined : lesson.unit);
          search('');
          location.hash = id ? 'lessons/' + id : 'lessons';
        }}
      />
    );
  const continuing = last === pick || course?.course?.[pick.id];
  const practice = tasks[pick.id].practice;
  const next = continuing && upcoming?.id !== pick.id ? upcoming : undefined;
  const startLabel = !upcoming
    ? '복습'
    : continuing
      ? '이어서 배우기'
      : count
        ? '다음 수업'
        : '첫 수업 시작';
  const updateSearch = (value: string) => {
    if (transport.playingId?.startsWith('preview-')) transport.stop();
    search(value);
  };
  return (
    <div className="academy">
      <div className="ac-nav">
        <h1>배우기</h1>
        <nav aria-label="배우기 메뉴">
          <a href="#lessons" aria-current="page">
            <BookOpen size={17} />
            작곡 수업
          </a>
          <a href="#theory">
            <Piano size={17} />
            음악 이론
          </a>
          <a href="#lessons/projects">
            <Layers3 size={17} />
            작품 만들기
          </a>
          <a href="#daily">
            <Headphones size={17} />
            리듬 · 음감 연습
          </a>
        </nav>
      </div>
      {activeId && <p role="status">수업을 찾지 못했어요. 아래에서 원하는 주제를 골라 주세요.</p>}
      <section className="ac-intro" aria-label="수업과 연습 이어가기">
        <div className="ac-start">
          <div className="ac-progress">
            <b>{startLabel}</b>
            <progress value={count} max={lessons.length} aria-label="완료한 수업" />
            <small>
              {count}/{lessons.length}강
            </small>
          </div>
          <h2>{pick.title}</h2>
          <p>{missions[pick.id].goal}</p>
          <div className="ac-start-actions">
            <a className="mc-primary" href={'#lessons/' + pick.id}>
              {startLabel} <ArrowRight size={16} />
            </a>
            <small>
              {focus && last === pick ? lessonStageLabel(focus.stage) + ' · ' : ''}
              {pick.minutes}분
            </small>
          </div>
        </div>
        <div className="ac-practice">
          {next && (
            <a className="ac-next" href={'#lessons/' + next.id}>
              <BookOpen size={17} />
              <span>
                <small>다음 수업</small>
                <b>{next.title}</b>
              </span>
              <ChevronRight size={16} />
            </a>
          )}
          <a className="ac-next" href={practice ? '#daily/' + pick.id : '#daily'}>
            <Headphones size={17} />
            <span>
              <small>연습</small>
              <b>{practice ? training[practice] : '리듬 · 음감 연습'}</b>
            </span>
            <ChevronRight size={16} />
          </a>
          {project && (
            <a className="ac-next" href={workHref(project)}>
              <Layers3 size={17} />
              <span>
                <small>작품 이어하기</small>
                <b>{project.song.name}</b>
              </span>
              <ChevronRight size={16} />
            </a>
          )}
        </div>
      </section>
      {review && (
        <div className="ac-return">
          <a className="mc-link" href="#lessons/projects">
            완성한 곡 복습하기 <ChevronRight size={16} />
          </a>
        </div>
      )}
      <div className="ac-subhead">
        <h2>단원별 수업</h2>
        <label>
          <Search size={17} />
          <input
            type="search"
            aria-label="이론과 도구 검색"
            placeholder="당김음, 코드, 구간 설계…"
            value={query}
            onChange={(e) => updateSearch(e.target.value)}
          />
        </label>
      </div>
      <div className="ac-map">
        <div className="ac-units" role="group" aria-label="단원 선택">
          {lessonUnits.map((u, i) => {
            const Icon = icons[i];
            const n = u.lessons.filter((l) => completed.includes(l.id)).length;
            return (
              <button
                key={u.id}
                aria-pressed={!term && u === unit}
                onClick={() => {
                  updateSearch('');
                  setPicked(u.id);
                }}
              >
                <Icon size={19} />
                <b>{u.title}</b>
                <small>
                  {n}/{u.lessons.length}
                </small>
              </button>
            );
          })}
        </div>
        <section className="ac-list">
          <div className="ac-lead">
            <h3 aria-live="polite">{term ? '검색 결과 · ' + list.length + '강' : unit.title}</h3>
            {!term && <p>{unit.description}</p>}
            {term && !list.length && <p>다른 단어나 짧은 표현을 입력해 보세요.</p>}
          </div>
          {list.map((l) => {
            const on = transport.playingId === 'preview-' + l.id;
            const done = completed.includes(l.id);
            return (
              <div className="ac-row" key={l.id}>
                <button
                  aria-label={l.title + (on ? ' 정지' : ' 예시 듣기')}
                  aria-pressed={on}
                  onClick={() => {
                    if (on) transport.stop();
                    else
                      void transport.start(
                        lessonExample(l.id, 'b'),
                        lessonRange(l),
                        undefined,
                        'preview-' + l.id,
                      );
                  }}
                >
                  {on ? (
                    <Square size={14} fill="currentColor" />
                  ) : (
                    <Play size={15} fill="currentColor" />
                  )}
                </button>
                <a href={'#lessons/' + l.id}>
                  <div>
                    <b>
                      {term
                        ? lessonUnits.find((u) => u.id === l.unit)!.title + ' · '
                        : l.number + '　'}
                      {l.title}
                    </b>
                    <p>
                      {term
                        ? insights[l.id].tool + ' · ' + missions[l.id].goal
                        : missions[l.id].goal}
                    </p>
                  </div>
                  <small>
                    {done ? (
                      <>
                        <Check size={15} />
                        완료
                      </>
                    ) : (
                      l.minutes + '분'
                    )}
                  </small>
                  <ChevronRight size={17} />
                </a>
              </div>
            );
          })}
        </section>
      </div>
      <div className="ac-explore">
        <ListeningDesk transport={transport} />
        <a className="ac-project" href="#lessons/projects">
          <Layers3 />
          <div>
            <b>배운 원리로 작품 만들기</b>
            <p>4마디 음악 인사말부터 32마디 ‘창가 자리’까지 이어서 만들어 보세요.</p>
          </div>
          <ArrowRight size={18} />
        </a>
      </div>
    </div>
  );
}
