import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Lightbulb, Play, Square } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { lessons, lessonUnits } from '../../content/lessons';
import type { Lesson } from '../../content/lessons';
import { lessonExample } from '../../content/examples';
import type { Project } from '../../music/model';
import { useLessonSession } from './useLessonSession';
import { ExperimentSummary } from './ExperimentSummary';

export function LessonDetail({
  lesson,
  onSelect,
  completed,
  onComplete,
  onApply,
  transport,
}: {
  lesson: Lesson;
  onSelect: (id: string | null) => void;
  completed: string[];
  onComplete: (id: string) => void;
  onApply: (p: Project) => void;
  transport: Transport;
}) {
  const session = useLessonSession(lesson, transport, onComplete);
  const [prediction, setPrediction] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const index = lessons.findIndex((l) => l.id === lesson.id);
  const unit = lessonUnits.find((u) => u.id === lesson.unit)!;
  const done = completed.includes(lesson.id);
  const next = lessons[index + 1];
  const current = useMemo(
    () => lessonExample(lesson.id, session.setting),
    [lesson.id, session.setting],
  );
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
  }, []);
  const conditions = [
    { done: session.heard.length === 2, label: 'A·B 끝까지 듣기' },
    { done: session.correct, label: '확인 문제 풀기' },
    { done: session.experimentHeard && session.setting === 'b', label: '설정 바꾸고 끝까지 듣기' },
  ];
  return (
    <div className="lesson-detail expanded-lesson">
      <button className="text-button back-link" onClick={() => onSelect(null)}>
        <ArrowLeft size={16} /> 모든 수업
      </button>
      <div className="lesson-detail-header">
        <span className="pill">
          {unit.title} · LESSON {lesson.number} · 약 {lesson.minutes}분
        </span>
        <h2 ref={heading} tabIndex={-1}>
          {lesson.title}
        </h2>
        <p>{lesson.description}</p>
      </div>
      <section className="lesson-objective card" aria-label="이번 수업의 목표">
        <strong>이번에 할 수 있게 되는 것</strong>
        <p>{lesson.objective}</p>
        <span>
          {index + 1} / {lessons.length} 수업 · {lesson.bars}마디씩 비교 듣기
        </span>
      </section>
      <section className="card lesson-content">
        <div className="lesson-stage">
          <span className="section-kicker">01 / MAKE A GUESS</span>
          <h3>먼저 예상해보세요.</h3>
          <p>{lesson.prediction}</p>
          <label className="lesson-prediction-label" htmlFor="lesson-prediction">
            내 예상 메모 <small>선택 · 정답 없이 떠올려보기</small>
          </label>
          <textarea
            id="lesson-prediction"
            rows={2}
            maxLength={300}
            value={prediction}
            onChange={(e) => setPrediction(e.target.value)}
            placeholder="어떤 차이가 날 것 같은가요?"
          />
          <p className="lesson-small-note">
            예상과 실습 설정은 이 화면에서만 유지돼요. 수업을 나가면 초기화돼요.
          </p>
        </div>
        <div className="lesson-stage">
          <span className="section-kicker">02 / LISTEN AND COMPARE</span>
          <h3>두 소리를 비교해보세요.</h3>
          <p>{lesson.instruction}</p>
          <div className="example-buttons">
            {(['a', 'b'] as const).map((v) => (
              <button
                key={v}
                className={session.playing === `example-${v}` ? 'active' : ''}
                onClick={() => void session.play(v)}
                aria-label={`예시 ${v.toUpperCase()} ${session.playing === `example-${v}` ? '정지' : '듣기'}`}
              >
                <span className="example-letter">{v.toUpperCase()}</span>
                <span>
                  {session.playing === `example-${v}` ? '듣는 중…' : `예시 ${v.toUpperCase()} 듣기`}
                  {session.heard.includes(v) && <small>끝까지 들었어요</small>}
                </span>
                {session.playing === `example-${v}` ? <Square size={17} /> : <Play size={17} />}
              </button>
            ))}
          </div>
          <p className="lesson-small-note">
            각 예시가 한 번 끝나면 자동으로 멈춰요. 중간 정지·화면 이탈은 듣기 완료에 포함되지
            않아요.
          </p>
        </div>
        <div className="lesson-stage">
          <span className="section-kicker">03 / NAME THE DISCOVERY</span>
          <h3>발견한 차이에 이름을 붙여요.</h3>
          {lesson.principle.map((text) => (
            <p key={text}>{text}</p>
          ))}
          <div className="lesson-principle">
            <Lightbulb size={20} />
            <div>
              <strong>헷갈리기 쉬운 점</strong>
              <p>{lesson.misconception}</p>
            </div>
          </div>
        </div>
        <div className="lesson-stage lesson-quiz">
          <span className="section-kicker">04 / CHECK WHAT YOU HEARD</span>
          <h3>{lesson.question}</h3>
          {session.heard.length < 2 && (
            <p className="muted">A와 B를 각각 끝까지 들은 뒤 답을 골라주세요.</p>
          )}
          <div className="answer-options">
            {lesson.choices.map((choice, i) => (
              <button
                key={choice}
                disabled={session.heard.length < 2 || session.playing !== null || session.correct}
                className={session.answer === i ? (session.correct ? 'correct' : 'incorrect') : ''}
                onClick={() => session.choose(i)}
              >
                <span>{i + 1}</span>
                {choice}
                {session.answer === i && session.correct && <Check size={18} />}
              </button>
            ))}
          </div>
          {session.answer !== null && (
            <div className={`answer-feedback ${session.correct ? 'correct' : ''}`} role="status">
              <strong>
                {session.correct ? '차이를 찾았어요!' : '바뀐 요소를 다시 들어볼까요?'}
              </strong>
              <p>
                {session.correct
                  ? lesson.explanation
                  : `${lesson.exercise.parameter}에 집중해서 두 예시를 다시 들어보세요. 틀린 답은 연습 기록에 불이익을 주지 않아요.`}
              </p>
            </div>
          )}
        </div>
        <section
          className="lesson-stage lesson-experiment"
          aria-labelledby="lesson-experiment-title"
        >
          <span className="section-kicker">05 / MAKE IT YOURS</span>
          <h3 id="lesson-experiment-title">직접 바꾸고 다시 들어요.</h3>
          <p>{lesson.exercise.task}</p>
          <fieldset className="lesson-setting">
            <legend>{lesson.exercise.parameter}</legend>
            {(['a', 'b'] as const).map((v, i) => (
              <label key={v}>
                <input
                  type="radio"
                  name="lesson-setting"
                  value={v}
                  checked={session.setting === v}
                  onChange={() => session.change(v)}
                />
                <span>
                  <small>{i === 0 ? '원래 설정' : '변경할 설정'}</small>
                  {lesson.exercise.settings[i]}
                </span>
              </label>
            ))}
          </fieldset>
          <ExperimentSummary project={current} />
          <button
            className="secondary-button lesson-experiment-play"
            onClick={() => void session.play(session.setting, true)}
            aria-label={`내 설정 ${session.playing?.startsWith('experiment') ? '정지' : '듣기'}`}
          >
            {session.playing?.startsWith('experiment') ? <Square size={16} /> : <Play size={16} />}{' '}
            내 설정 듣기
          </button>
          <p className="lesson-small-note" role="status">
            {session.experimentHeard
              ? '변경한 설정을 끝까지 들었어요. 원래 예시와 차이를 비교해보세요.'
              : '변경할 설정을 선택하고 소리를 끝까지 들어보세요.'}
          </p>
          <details className="lesson-transfer">
            <summary>전체 편집기에서 더 실험하는 방법</summary>
            <ol>
              {lesson.exercise.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </details>
          <div className="lesson-reflection">
            <strong>내 말로 돌아보기</strong>
            <p>{lesson.exercise.reflection}</p>
            <p>처음 예상한 것과 실제 들은 차이를 떠올려보세요. 느낌에는 정답이 없어요.</p>
          </div>
          <button
            className="primary-button apply-button"
            onClick={() => onApply({ ...current, name: `${lesson.title}에서 시작한 음악` })}
          >
            이 설정으로 더 만들어보기 <ArrowRight size={17} />
          </button>
          <p className="apply-note">
            현재 작품을 내 음악 노트에 보관한 뒤 이 실험 재료를 열어요.
            <br />이 화면의 실습은 초기화되므로 완료 기록을 남기려면 아래에서 먼저 완료해주세요.
          </p>
        </section>
        {session.message && (
          <p className="lesson-message" role="status">
            {session.message}
          </p>
        )}
        <div className="lesson-finish">
          <ul aria-label="이번 수업의 완료 조건">
            {conditions.map((item) => (
              <li key={item.label} className={item.done ? 'done' : ''}>
                {item.done && <Check size={14} />}
                {item.label}
              </li>
            ))}
          </ul>
          {done ? (
            <p className="lesson-recorded" role="status">
              <Check size={17} /> 완료 기록이 있는 수업이에요. 언제든 다시 실험할 수 있어요.
            </p>
          ) : (
            <button
              className="primary-button"
              disabled={!session.canComplete}
              onClick={session.finish}
            >
              발견을 기록하고 수업 완료 <Check size={16} />
            </button>
          )}
          {done && next && (
            <button className="secondary-button" onClick={() => onSelect(next.id)}>
              다음 수업 · {next.title} <ArrowRight size={16} />
            </button>
          )}
          {done && !next && <p>24개 수업의 마지막에 도착했어요. 내 음악을 계속 만들어보세요.</p>}
        </div>
      </section>
      <nav className="lesson-sequence" aria-label="앞뒤 수업 이동">
        <button
          className="text-button"
          disabled={index === 0}
          onClick={() => onSelect(lessons[index - 1].id)}
        >
          <ArrowLeft size={16} /> 이전 수업
        </button>
        <button className="text-button" disabled={!next} onClick={() => next && onSelect(next.id)}>
          다음 수업 <ArrowRight size={16} />
        </button>
      </nav>
    </div>
  );
}
