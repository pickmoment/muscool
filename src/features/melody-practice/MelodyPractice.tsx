import { useEffect, useRef } from 'react';
import { ArrowRight, Check, Headphones, Play, RefreshCw, Square } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { NOTE_NAMES } from '../../music/model';
import { describeContour, melodyExplanation, PITCH_RANGES } from '../../music/melodyPractice';
import type { MelodyKind } from '../../music/melodyPractice';
import { useMelodyPractice } from './useMelodyPractice';
import './melody-practice.css';

function Contour({ notes, absolute = false }: { notes: number[]; absolute?: boolean }) {
  const levels = absolute ? [60, 62, 64, 67, 69] : [...new Set(notes)].sort((a, b) => a - b);
  const points = notes.map((note, i) => ({
    x: 20 + (i * 160) / (notes.length - 1),
    y: levels.length === 1 ? 42 : 69 - (levels.indexOf(note) * 54) / (levels.length - 1),
  }));
  return (
    <svg viewBox="0 0 200 84" className="melody-contour" aria-hidden="true" focusable="false">
      {[15, 42, 69].map((y) => (
        <line key={y} x1="12" x2="188" y1={y} y2={y} className="contour-guide" />
      ))}
      <polyline points={points.map(({ x, y }) => `${x},${y}`).join(' ')} />
      {points.map(({ x, y }, i) => (
        <circle key={i} cx={x} cy={y} r="5" />
      ))}
    </svg>
  );
}
export default function MelodyPractice({
  kind,
  transport,
  onComplete,
}: {
  kind: MelodyKind;
  transport: Transport;
  onComplete: () => void;
}) {
  const training = useMelodyPractice(kind, transport, onComplete);
  const { range, questions, index, answers, heard, playing, message, finished } = training;
  const question = questions[index];
  const answer = answers[index];
  const selected = question.options.find((o) => o.id === answer);
  const correct = answer === question.answerId;
  const title = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLHeadingElement>(null);
  const initial = useRef(true);
  useEffect(() => {
    if (initial.current) {
      initial.current = false;
      return;
    }
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: 'nearest' });
  }, [index, questions, finished]);
  useEffect(() => {
    if (answer !== undefined) {
      feedback.current?.focus({ preventScroll: true });
      feedback.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [answer]);
  const playButton = (id: string, notes: number[], label: string, primary = false) => (
    <button
      className={primary ? 'primary-button' : 'secondary-button'}
      onClick={() => void training.play(id, notes)}
      aria-label={`${label}${playing === id ? ' 정지' : ''}`}
    >
      {playing === id ? <Square size={16} /> : <Play size={16} />} {label}
    </button>
  );
  const score = answers.filter((a, i) => a === questions[i].answerId).length;
  return (
    <div className="melody-practice">
      <section className="melody-intro">
        <div>
          <span className="section-kicker">LISTEN TO THE SHAPE</span>
          <h2>
            {kind === 'pitch'
              ? '두 음 사이의 높낮이를 느껴봐요.'
              : '멜로디가 그리는 길을 따라가요.'}
          </h2>
          <p>
            {kind === 'pitch'
              ? '두 번째 음이 더 높아졌나요? 낮아졌나요? 아니면 같은가요?'
              : '네 음을 듣고, 높낮이가 움직이는 순서와 같은 그림을 골라보세요.'}
          </p>
        </div>
        <Headphones size={52} strokeWidth={1.3} aria-hidden="true" />
      </section>
      <div className="melody-workspace">
        <section className="card melody-card" aria-labelledby="melody-question-title">
          <div className="melody-range" role="group" aria-label="멜로디 음 범위">
            <span>연습할 음</span>
            {(['three', 'five'] as const).map((value) => (
              <button
                key={value}
                aria-pressed={range === value}
                onClick={() => {
                  if (range !== value) training.reset(value);
                }}
              >
                {value === 'three' ? '도·레·미' : '도·레·미·솔·라'}
              </button>
            ))}
          </div>
          <p className="melody-range-hint">
            범위를 바꾸면 새 5문제로 시작해요. 첫 시도의 답을 기록해요.
          </p>
          {finished ? (
            <div className="melody-summary">
              <span className="pill">오늘의 연습 완료</span>
              <h3 ref={title} id="melody-question-title" tabIndex={-1}>
                다섯 번, 귀 기울였어요.
              </h3>
              <p>
                <strong>5문제 중 {score}문제</strong>의 흐름을 찾았어요. 헷갈린 소리를 다시 들으며
                차이를 익혀보세요.
              </p>
              <ol className="melody-review">
                {questions.map((q, i) => (
                  <li key={i}>
                    <div>
                      <strong>
                        {i + 1}번 · {answers[i] === q.answerId ? '맞혔어요' : '다시 들어봐요'}
                      </strong>
                      <span>{describeContour(q.notes)}</span>
                    </div>
                    {playButton(`review-${i}`, q.notes, `${i + 1}번 선율 듣기`)}
                  </li>
                ))}
              </ol>
              <button className="primary-button" onClick={() => training.reset()}>
                <RefreshCw size={16} /> 새 5문제 연습하기
              </button>
              <p className="melody-range-hint">
                오늘의 연습일은 이 브라우저에 저장돼요. 문제별 답은 현재 연습에서만 보여요.
              </p>
            </div>
          ) : (
            <>
              <header className="melody-question-header">
                <span className="section-kicker">
                  {kind === 'pitch' ? 'HEAR THE DIFFERENCE' : 'FOLLOW THE CONTOUR'}
                </span>
                <span>{index + 1} / 5</span>
              </header>
              <div
                className="melody-progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={5}
                aria-valuenow={answers.length}
                aria-label={`5문제 중 ${answers.length}문제 응답 완료`}
              >
                {questions.map((_, i) => (
                  <span
                    key={i}
                    className={i < answers.length ? 'done' : i === index ? 'current' : ''}
                  />
                ))}
              </div>
              <h3 ref={title} id="melody-question-title" tabIndex={-1}>
                {kind === 'pitch'
                  ? '두 번째 음은 어느 쪽인가요?'
                  : '방금 들은 선율은 어떤 흐름인가요?'}
              </h3>
              <p className="melody-instruction">
                {heard
                  ? '원하는 만큼 다시 듣고 골라도 좋아요.'
                  : '기준 선율을 끝까지 들으면 선택할 수 있어요.'}
              </p>
              <div className="melody-listen">
                {playButton('reference', question.notes, '기준 선율 듣기', true)}
                <span role="status">
                  {playing === 'reference'
                    ? '높낮이에 귀 기울여 보세요…'
                    : heard
                      ? '끝까지 들었어요'
                      : kind === 'pitch'
                        ? '두 음 · 같은 소리와 길이'
                        : '네 음 · 같은 빠르기와 길이'}
                </span>
              </div>
              <div className="melody-options" role="group" aria-label="높낮이 정답 선택">
                {question.options.map((option, i) => (
                  <button
                    key={option.id}
                    disabled={!heard || playing !== null || answer !== undefined}
                    className={`${answer !== undefined && option.id === question.answerId ? 'correct' : ''} ${answer === option.id && !correct ? 'chosen-wrong' : ''}`}
                    onClick={() => training.choose(option.id)}
                    aria-label={`${i + 1}번 ${option.label}`}
                  >
                    <span className="melody-option-number">
                      {answer !== undefined && option.id === question.answerId ? (
                        <Check size={16} />
                      ) : (
                        `0${i + 1}`
                      )}
                    </span>
                    <Contour notes={option.notes} />
                    <strong>{option.label}</strong>
                    {answer !== undefined && option.id === question.answerId && <small>정답</small>}
                    {answer === option.id && !correct && <small>내가 고른 답</small>}
                  </button>
                ))}
              </div>
              {answer !== undefined && selected && (
                <section className="melody-feedback" aria-labelledby="melody-feedback-title">
                  <h4 ref={feedback} id="melody-feedback-title" tabIndex={-1}>
                    {correct ? '음의 흐름을 찾았어요!' : '두 흐름을 나란히 들어볼까요?'}
                  </h4>
                  <p>{melodyExplanation(question.notes)}</p>
                  <div className="melody-comparison">
                    {[
                      { id: 'reference', notes: question.notes, label: '원래 선율' },
                      { id: 'chosen', notes: selected.notes, label: '내가 고른 흐름' },
                    ].map((item) => (
                      <div key={item.id}>
                        <strong>{item.label}</strong>
                        <Contour notes={item.notes} absolute />
                        <p>{item.notes.map((n) => NOTE_NAMES[n]).join(' → ')}</p>
                        {playButton(item.id, item.notes, `${item.label} 듣기`)}
                      </div>
                    ))}
                  </div>
                  <button className="primary-button" onClick={training.next}>
                    {index === 4 ? '연습 결과 보기' : '다음 문제'} <ArrowRight size={16} />
                  </button>
                </section>
              )}
            </>
          )}
          {message && (
            <p className="melody-message" role="status">
              {message}
            </p>
          )}
        </section>
        <aside className="melody-guide card" aria-label="멜로디 듣기 도움말">
          <span className="section-kicker">A LITTLE LISTENING TIP</span>
          <h3>
            {kind === 'pitch'
              ? '높낮이는 소리가\n움직이는 방향이에요.'
              : '멜로디에도\n모양이 있어요.'}
          </h3>
          <p>
            {kind === 'pitch'
              ? '두 번째 소리가 계단 위로 올라가는지, 아래로 내려가는지 떠올려보세요. 크고 작은 소리와는 달라요.'
              : '손으로 허공에 선을 그려보세요. 소리가 높아지면 위로, 낮아지면 아래로, 같으면 옆으로 이어보세요.'}
          </p>
          <div
            className="melody-scale"
            role="img"
            aria-label={`사용하는 음: ${PITCH_RANGES[range].map((n) => NOTE_NAMES[n]).join(', ')}`}
          >
            {PITCH_RANGES[range].map((note, i) => (
              <span key={note} style={{ paddingBottom: 10 + i * 9 }}>
                {NOTE_NAMES[note]}
              </span>
            ))}
          </div>
          <p>
            소리는 모두 같은 음색·음량·빠르기로 들려줘요. 틀린 답은 비교해서 들어볼 재료가 돼요.
          </p>
          <small>
            중간에 나가면 이번 문제의 진행은 초기화돼요. 5문제를 마치고 결과를 열면 오늘의 연습일로
            기록돼요.
          </small>
        </aside>
      </div>
    </div>
  );
}
