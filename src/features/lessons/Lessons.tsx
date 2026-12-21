import { ArrowRight, CheckCircle2, Clock3, Headphones } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { completedLessonCount, lessons, lessonUnits } from '../../content/lessons';
import type { Project } from '../../music/model';
import type { PracticeProps } from './LessonPractice';
import { LessonDetail } from './LessonDetail';
import './lessons.css';

export default function Lessons({
  activeId,
  onSelect,
  completed,
  onComplete,
  onApply,
  source,
  onPractice,
  transport,
}: PracticeProps & {
  activeId: string | null;
  onSelect: (id: string | null) => void;
  completed: string[];
  onComplete: (id: string) => void;
  onApply: (p: Project) => void;
  transport: Transport;
}) {
  const lesson = lessons.find((l) => l.id === activeId);
  const count = completedLessonCount(completed);
  if (lesson)
    return (
      <LessonDetail
        source={source}
        onPractice={onPractice}
        key={lesson.id}
        lesson={lesson}
        onSelect={onSelect}
        completed={completed}
        onComplete={onComplete}
        onApply={onApply}
        transport={transport}
      />
    );
  return (
    <div className="lesson-catalog">
      <div className="page-intro">
        <span className="eyebrow dark">LITTLE LESSONS, BIG DISCOVERIES</span>
        <h2>
          듣고 바꾸는 동안,
          <br />내 음악이 자라요.
        </h2>
        <p>
          6개 단원 · {lessons.length}개 수업. 박에서 시작해 멜로디·화음·구성을 익히고 여덟 마디로
          이어보세요.
          <br />
          순서대로 따라가거나 궁금한 수업부터 골라도 좋아요.
        </p>
      </div>
      {activeId && (
        <p role="status" className="lesson-message">
          찾는 수업이 없어요. 아래 목록에서 수업을 골라주세요.
        </p>
      )}
      <div className="course-progress card">
        <div>
          <span className="round-icon">
            <Headphones size={22} />
          </span>
          <div>
            <strong>나의 음악 감각 쌓기</strong>
            <p>예상하기 → 비교 듣기 → 원리 이해 → 바꿔보기</p>
          </div>
        </div>
        <span>
          <b>{count}</b> / {lessons.length} 완료
        </span>
        <div
          className="progress-track"
          role="progressbar"
          aria-label="작은 수업 완료"
          aria-valuemin={0}
          aria-valuemax={lessons.length}
          aria-valuenow={count}
        >
          <span style={{ width: `${(count / lessons.length) * 100}%` }} />
        </div>
      </div>
      <nav className="lesson-unit-nav" aria-label="수업 단원 바로가기">
        {lessonUnits.map((unit, i) => (
          <a
            href={`#lessons`}
            key={unit.id}
            onClick={(event) => {
              event.preventDefault();
              const target = document.getElementById(`unit-${unit.id}`);
              target?.focus({ preventScroll: true });
              target?.scrollIntoView({ block: 'start' });
            }}
          >
            {String(i + 1).padStart(2, '0')} {unit.title}
          </a>
        ))}
      </nav>
      {lessonUnits.map((unit, c) => {
        const items = lessons.filter((l) => l.unit === unit.id);
        const done = items.filter((l) => completed.includes(l.id)).length;
        return (
          <section className="course-section" key={unit.id} aria-labelledby={`unit-${unit.id}`}>
            <div className="section-heading">
              <h3 id={`unit-${unit.id}`} tabIndex={-1}>
                <span className="chapter-number">{String(c + 1).padStart(2, '0')}</span>
                {unit.title}
              </h3>
              <span>
                {done} / {items.length} 완료
              </span>
            </div>
            <p className="lesson-unit-description">{unit.description}</p>
            <div className="lesson-grid">
              {items.map((l, i) => (
                <button
                  key={l.id}
                  className={`course-card card course-${c % 2}`}
                  onClick={() => onSelect(l.id)}
                >
                  <div className="course-card-top">
                    <span>LESSON {l.number}</span>
                    {completed.includes(l.id) ? (
                      <span className="completed-label">
                        <CheckCircle2 size={14} /> 완료
                      </span>
                    ) : (
                      <Clock3 size={16} />
                    )}
                  </div>
                  <div className={`course-visual visual-${i % 3}`} aria-hidden="true">
                    {Array.from({ length: 12 }, (_, j) => (
                      <i key={j} style={{ height: `${18 + ((j * 7 + i * 13) % 6) * 11}px` }} />
                    ))}
                  </div>
                  <h4>{l.title}</h4>
                  <p>{l.description}</p>
                  <div className="course-card-bottom">
                    <span>약 {l.minutes}분 · 듣고 바꿔보기</span>
                    <ArrowRight size={18} />
                  </div>
                </button>
              ))}
            </div>
            <p className="lesson-unit-connection">{unit.connection}</p>
          </section>
        );
      })}
    </div>
  );
}
