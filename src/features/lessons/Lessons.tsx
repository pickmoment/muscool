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
import { isCourseWork } from '../../music/lessonTransfer';
import { reviewDue } from '../../music/journey';
import type { Progress, Work } from '../../storage/database';
import type { Transport } from '../../audio/useTransport';
import { ListeningDesk } from './ListeningDesk';
import './course.css';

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
    ? ((openingCourse.song.finished ? lessons.at(-1) : last) ??
      lessons.find((l) => l.id === Object.keys(openingCourse.course ?? {}).at(-1)) ??
      lessons[0])
    : lessons.find((l) => l.id === activeId);
  const upcoming = lessons.find((l) => !completed.includes(l.id));
  const pick = last && !completed.includes(last.id) ? last : (upcoming ?? last ?? lessons[0]);
  const [picked, setPicked] = useState<string>();
  const [query, search] = useState('');
  const unit = lessonUnits.find((u) => u.id === (picked ?? last?.unit ?? pick.unit))!;
  const term = query.trim().toLowerCase();
  const list = useMemo(
    () =>
      lessons.filter((l) => {
        if (!term) return l.unit === unit.id;
        const haystack = [
          l.title,
          l.description,
          missions[l.id].goal,
          missions[l.id].constraint,
          l.exercise.parameter,
          l.misconception,
          ...l.principle,
          ...Object.values(insights[l.id]),
        ]
          .join(' ')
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
  return (
    <div className="academy">
      <div className="ac-nav">
        <h1>배우기</h1>
        <div>
          <a href="#lessons" aria-current="page">
            <BookOpen size={17} />
            이론과 실습
          </a>
          <a href="#lessons/projects">
            <Layers3 size={17} />
            작품 만들기
          </a>
          <a href="#daily">
            <Headphones size={17} />
            리듬 · 음감 연습
          </a>
        </div>
      </div>
      {activeId && <p role="status">수업을 찾지 못했어요. 아래에서 원하는 주제를 골라 주세요.</p>}
      <section className="ac-intro">
        <div className="ac-start">
          <div className="ac-progress">
            <b>첫 곡 만들기</b>
            <span>
              <i style={{ width: (count / lessons.length) * 100 + '%' }} />
            </span>
            {count} / {lessons.length}강
          </div>
          <h2>
            {count === lessons.length ? '이제 내 이야기로 한 곡을' : '한 박에서 시작해 한 곡까지'}
          </h2>
          <p>
            드럼을 따라 박을 짚고, 가락에 화음을 얹어 보세요. 한 번에 한 가지씩 바꾸며 나만의 여덟
            마디를 만들어요.
          </p>
          <a className="mc-primary" href={'#lessons/' + pick.id}>
            {!upcoming
              ? '다시 듣기'
              : continuing
                ? '이어서 배우기'
                : count
                  ? '다음 수업'
                  : '첫 수업 시작'}{' '}
            · {pick.title} <ArrowRight size={17} />
          </a>
        </div>
        <ListeningDesk transport={transport} />
      </section>
      {(project || review) && (
        <div className="ac-return">
          {project && (
            <a className="mc-link" href={'#lessons/' + project.song.id}>
              작품 이어서 만들기 · {project.song.name}
              <ChevronRight size={16} />
            </a>
          )}
          {review && (
            <a className="mc-link" href="#lessons/projects">
              완성한 곡 복습하기 <ChevronRight size={16} />
            </a>
          )}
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
            onChange={(e) => {
              search(e.target.value);
            }}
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
                  search('');
                  setPicked(u.id);
                }}
              >
                <Icon size={19} />
                <b>
                  {i + 1}. {u.title}
                </b>
                <small>{n === u.lessons.length ? <Check size={16} /> : n + '/4'}</small>
              </button>
            );
          })}
        </div>
        <section className="ac-list">
          <div className="ac-lead" aria-live="polite">
            <h3>{term ? '검색 결과 · ' + list.length + '강' : unit.description}</h3>
            <p>
              {term
                ? list.length
                  ? '재생 버튼으로 수업에서 다룰 소리를 먼저 들어보세요.'
                  : '다른 단어나 짧은 표현을 입력해 보세요.'
                : unit.connection}
            </p>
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
      <a className="ac-project" href="#lessons/projects">
        <Layers3 />
        <div>
          <b>배운 원리로 작품 만들기</b>
          <p>
            4마디 음악 인사말부터 32마디 ‘창가 자리’까지 네 작품을 만들고, 독립 작곡에 도전해
            보세요.
          </p>
        </div>
        <ArrowRight size={20} />
      </a>
    </div>
  );
}
