import { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  Headphones,
  Library,
  Route,
  Search,
  History,
  Music2,
} from 'lucide-react';
import { catalog, courses, levels, paths, phases, type Entry } from '../../content/theory';
import type { Song } from '../../music/song';
import type { Transport } from '../../audio/useTransport';
import { label, reviewAt, type TheoryProgress, type StudyRecord } from './progress';
import Lesson from './Lesson';
import './theory.css';

export type Props = {
  id?: string;
  transport: Transport;
  progress: TheoryProgress;
  update: (value: TheoryProgress) => void;
  compose: (song: Song, id: string) => void;
};
const filters = ['전체 과정', '목표별 추천', '이론 사전', '북마크', '복습'];
const icons = [BookOpen, Route, Library, Bookmark, History];
export default function Theory(props: Props) {
  const { id, progress } = props;
  const item = catalog.find((l) => l.id === id);
  return (
    <div className="theory">
      <nav className="th-nav" aria-label="배우기 메뉴">
        <a href="#lessons">
          <BookOpen size={16} />
          배우기
        </a>
        <ChevronRight size={14} />
        <a href="#theory" aria-current={!item ? 'page' : undefined}>
          음악 이론
        </a>
        {item ? (
          <>
            <ChevronRight size={14} />
            <a href={'#theory/' + item.course}>{item.name}</a>
          </>
        ) : (
          <>
            <span />
            <a href="#lessons/remix">
              <Music2 size={16} />곡 분석
            </a>
            <a href="#daily">
              <Headphones size={16} />
              음감 연습
            </a>
          </>
        )}
      </nav>
      {item ? <Lesson {...props} item={item} /> : <Home id={id} progress={progress} />}
    </div>
  );
}
function Home({ id, progress }: { id?: string; progress: TheoryProgress }) {
  const entries = progress.entries ?? {};
  const [filter, setFilter] = useState(0);
  const [query, search] = useState('');
  const [selected, select] = useState(id ?? progress.last?.slice(0, 2));
  const course = courses.find((c) => c.id === selected) ?? courses[0];
  const last = catalog.find((l) => l.id === progress.last);
  const count = catalog.filter((l) => entries[l.id]?.finished).length;
  const start =
    last && (!entries[last.id]?.finished || entries[last.id]?.reviewing)
      ? last
      : (catalog.find((l) => !entries[l.id]?.finished) ?? last ?? catalog[0]);
  const due = (r?: StudyRecord) =>
    r && (r.earMiss || r.conceptMiss || r.reviewing || reviewAt(r) <= Date.now());
  const keywords = query.trim().normalize().toLowerCase().split(/\s+/);
  const matches = (l: Entry) =>
    keywords.every((q) =>
      [l.name, l.title, l.term, l.explain, l.mission, l.id, l.a.label, l.b.label]
        .join(' ')
        .normalize()
        .toLowerCase()
        .includes(q),
    );
  const results = catalog.filter(
    (l) =>
      matches(l) &&
      (filter !== 3 || entries[l.id]?.marked) &&
      (filter !== 4 || due(entries[l.id])) &&
      (filter !== 0 || query.trim() || l.course === course.id),
  );
  if (filter === 2) results.sort((a, b) => a.term.localeCompare(b.term, 'ko'));
  const list = (items: Entry[]) =>
    items.map((l) => {
      const r = entries[l.id];
      return (
        <a className="th-row" key={l.id} href={'#theory/' + l.id}>
          <small>{l.id}</small>
          <div>
            <strong>{filter === 2 ? l.term : l.title}</strong>
            <p>{filter === 2 ? l.explain : filter === 3 && r.note ? r.note : l.term}</p>
          </div>
          <span>
            {r?.marked && <Bookmark size={14} fill="currentColor" />}
            {r?.finished && <Check size={15} />}
            {filter === 4 ? '다시 풀기' : label(r)}
          </span>
          <ChevronRight size={17} />
        </a>
      );
    });
  return (
    <>
      <header className="th-hero">
        <div>
          <small>4단계 · 10개 과정 · {catalog.length}강</small>
          <h1>음악 이론</h1>
          <p>두 소리를 듣고 차이를 찾아보세요. 음을 직접 바꾸고 내 곡에 써 볼 수 있어요.</p>
        </div>
        <div className="th-resume">
          <div className="th-flex">
            <b>
              {count} / {catalog.length}강
            </b>
            <progress max={catalog.length} value={count} aria-label="이론 완료 강좌" />
          </div>
          <a className="th-solid" href={'#theory/' + start.id}>
            {last === start ? '이어서 배우기' : count ? '다음 강의' : '첫 강의 시작'}{' '}
            <ArrowRight size={16} />
          </a>
          <small>
            {start.id} · {start.term} · {phases[entries[start.id]?.step ?? 0]}
          </small>
        </div>
      </header>
      <div className="th-tabs">
        {filters.map((name, i) => {
          const Icon = icons[i];
          const n =
            i === 3
              ? catalog.filter((l) => entries[l.id]?.marked).length
              : catalog.filter((l) => due(entries[l.id])).length;
          return (
            <button
              key={name}
              aria-pressed={filter === i}
              onClick={() => {
                setFilter(i);
                search('');
              }}
            >
              <Icon size={16} />
              {name}
              {i >= 3 ? ' ' + n : ''}
            </button>
          );
        })}
        {filter !== 1 && (
          <label>
            <Search size={16} />
            <input
              type="search"
              aria-label="강의와 이론 검색"
              placeholder="코드, 당김음, 후렴…"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
      </div>
      {filter === 1 ? (
        <>
          <Placement />
          <div className="th-paths">
            {paths.map(([name, ...ids]) => (
              <section className="th-panel" key={name}>
                <h2>{name}</h2>
                {list(ids.map((key) => catalog.find((l) => l.id === key)!))}
              </section>
            ))}
          </div>
        </>
      ) : (
        <div className={filter === 0 && !query.trim() ? 'th-layout' : ''}>
          {filter === 0 && !query.trim() && (
            <aside aria-label="과정 선택">
              <select
                aria-label="학습 과정"
                value={course.id}
                onChange={(e) => select(e.target.value)}
              >
                {levels.map((level, i) => (
                  <optgroup key={level} label={i + 1 + '단계 · ' + level}>
                    {courses
                      .filter((c) => c.level === i)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id} · {c.name}　
                          {c.lessons.filter((l) => entries[l.id]?.finished).length}/10강
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              {levels.map((level, i) => (
                <div key={level}>
                  <small>
                    {i + 1}단계 · {level}
                  </small>
                  {courses
                    .filter((c) => c.level === i)
                    .map((c) => (
                      <button key={c.id} onClick={() => select(c.id)} aria-pressed={c === course}>
                        <span>{c.id}</span>
                        {c.name}
                        <small>{c.lessons.filter((l) => entries[l.id]?.finished).length}/10</small>
                      </button>
                    ))}
                </div>
              ))}
            </aside>
          )}
          <section className="th-panel">
            {query.trim() ? (
              <h2>검색 결과 · {results.length}강</h2>
            ) : filter === 0 ? (
              <>
                <h2>
                  {course.id}　{course.name}
                </h2>
                <p>{course.goal}</p>
              </>
            ) : (
              <>
                <h2>{filters[filter]}</h2>
                <p>
                  {filter === 2
                    ? '가나다순으로 정리했어요. 개념을 선택하면 예시를 들을 수 있어요.'
                    : filter === 3
                      ? '다시 보고 싶은 강의와 남겨 둔 메모예요.'
                      : '틀린 문제와 복습할 때가 된 강의를 모았어요. 완료 후 1일, 이후 복습할 때마다 3일, 7일, 30일 간격으로 만나요.'}
                </p>
              </>
            )}
            {list(results)}
            {!results.length && (
              <p className="th-empty">
                {query
                  ? '다른 낱말로 검색해 보세요.'
                  : filter === 3
                    ? '강의 제목 옆의 북마크를 눌러 보세요.'
                    : '오늘 복습할 강의가 없어요.'}
              </p>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function Placement() {
  const questions = ['01-06', '02-04', '03-05', '04-07', '05-06', '07-05', '08-04', '10-02'].map(
    (id) => catalog.find((l) => l.id === id)!,
  );
  const [answers, answer] = useState<boolean[]>([]);
  const question = questions[answers.length];
  const target = questions.find((_, i) => !answers[i]) ?? catalog.at(-1)!;
  return (
    <details className="th-panel th-placement">
      <summary>어디서 시작할까요?　·　8문항 진단</summary>
      {question ? (
        <>
          <p>
            {answers.length + 1} / {questions.length}　·　{question.name}
          </p>
          <h2>{question.question}</h2>
          <div className="th-flex">
            {(answers.length % 3 === 1
              ? [question.answer, question.distractor]
              : [question.distractor, question.answer]
            ).map((choice) => (
              <button key={choice} onClick={() => answer([...answers, choice === question.answer])}>
                {choice}
              </button>
            ))}
            <button onClick={() => answer([...answers, false])}>잘 모르겠어요</button>
          </div>
        </>
      ) : (
        <>
          <p>
            8문항 중 {answers.filter(Boolean).length}개를 맞혔어요.{' '}
            {answers.every(Boolean)
              ? '마지막 창작 과제에 도전해 보세요.'
              : '처음 헷갈렸던 원리부터 시작해 보세요.'}
          </p>
          <div className="th-flex">
            <a className="th-solid" href={'#theory/' + target.id}>
              {target.id} · {target.term} <ArrowRight size={15} />
            </a>
            <button onClick={() => answer([])}>다시 진단</button>
          </div>
        </>
      )}
    </details>
  );
}
