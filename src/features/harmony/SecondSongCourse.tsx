import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Headphones,
  Lightbulb,
  Play,
  RotateCcw,
  Save,
  Square,
  Trophy,
} from 'lucide-react';
import type { Project } from '../../music/model';
import type { Transport } from '../../audio/useTransport';
import { harmonySteps } from '../../content/harmony';
import {
  advanceSecondSong,
  harmonyReflections,
  secondSongAudition,
  secondSongKey,
  secondSongRange,
  secondSongStatus,
} from '../../music/secondSong';
import type { SecondSongSession } from '../../music/secondSong';
export function SecondSongCourse({
  session,
  project,
  onSession,
  onChange,
  transport,
  onSave,
  onLibrary,
}: {
  session: SecondSongSession;
  project: Project;
  onSession: Dispatch<SetStateAction<SecondSongSession | null>>;
  onChange: (p: Project) => void;
  transport: Transport;
  onSave: () => void;
  onLibrary: () => void;
}) {
  const [side, setSide] = useState<'before' | 'after' | null>(null);
  const status = secondSongStatus(session, project),
    step = harmonySteps[Math.min(session.step, 4)];
  useEffect(() => {
    document.getElementById('second-song-title')?.focus({ preventScroll: true });
  }, [session.step]);
  const pause = () => {
    transport.stop();
    onSession((s) => (s ? { ...s, paused: true } : s));
  };
  const play = (variant: 'before' | 'after') => {
    if (side === variant && transport.playing) {
      transport.stop();
      setSide(null);
      return;
    }
    setSide(variant);
    const key = secondSongKey(session, project, variant);
    void transport.start(
      secondSongAudition(session, project, variant),
      secondSongRange(session.step),
      () => {
        onSession((s) =>
          s && s.project.id === project.id && s.step === session.step
            ? { ...s, heard: [...new Set([...s.heard, key])].slice(-32) }
            : s,
        );
        setSide(null);
      },
    );
  };
  const reset = () => {
    transport.stop();
    onChange(structuredClone(session.baseline));
    onSession((s) =>
      s ? { ...s, step: s.step >= 3 ? 2 : s.step, heard: [], reflection: null } : s,
    );
  };
  if (session.step === 5)
    return (
      <section className="harmony-course harmony-complete" aria-labelledby="second-song-title">
        <span className="harmony-medal">
          <Trophy size={30} />
        </span>
        <div>
          <span className="section-kicker">YOUR SECOND SONG</span>
          <h2 id="second-song-title" tabIndex={-1}>
            내 멜로디에 반주가 생겼어요.
          </h2>
          <p>
            ‘{project.name}’을 저장했어요. 코드 두 개, 자동 베이스, 마지막 화음의 변화까지 직접
            만들었어요.
          </p>
          <div className="harmony-course-actions">
            <button className="primary-button" onClick={onLibrary}>
              음악 노트에서 보기 <ArrowRight size={15} />
            </button>
            <button className="text-button" onClick={pause}>
              자유롭게 더 만들어보기
            </button>
          </div>
        </div>
      </section>
    );
  return (
    <section className="harmony-course" aria-labelledby="second-song-title">
      <div className="harmony-course-top">
        <span className="eyebrow dark">MY SECOND SONG · 반주 만들기</span>
        <button className="text-button" onClick={pause}>
          안내 접기 <ChevronDown size={14} />
        </button>
      </div>
      <ol className="harmony-stepper" aria-label="두 번째 곡 코스 진행">
        {harmonySteps.map((s, i) => (
          <li
            key={s.label}
            className={i === session.step ? 'active' : i < session.step ? 'done' : ''}
            aria-current={i === session.step ? 'step' : undefined}
          >
            <span>{i < session.step ? <Check size={12} /> : i + 1}</span>
            {s.label}
          </li>
        ))}
      </ol>
      <div className="harmony-course-copy">
        <div>
          <h2 id="second-song-title" tabIndex={-1}>
            {step.title}
          </h2>
          <p>{step.instruction}</p>
        </div>
        <aside>
          <Lightbulb size={19} />
          <p>{step.principle}</p>
        </aside>
      </div>
      {session.step < 4 && (
        <>
          <div className="harmony-ab" role="group" aria-label="반주 변경 전후 비교 듣기">
            {(['before', 'after'] as const).map((variant, i) => {
              const heard = variant === 'before' ? status.heardBefore : status.heardAfter,
                active = side === variant && transport.playing;
              return (
                <button
                  key={variant}
                  className={`${heard ? 'heard' : ''} ${active ? 'active' : ''}`}
                  onClick={() => play(variant)}
                  aria-label={`${i === 0 ? 'A 반주 바꾸기 전' : 'B 내가 만든 반주'} ${active ? '정지' : '듣기'}`}
                >
                  <b>{i === 0 ? 'A' : 'B'}</b>
                  <span>
                    <strong>{i === 0 ? '바꾸기 전' : '내가 만든 반주'}</strong>
                    <small>
                      {active
                        ? '끝까지 들으면 체크돼요'
                        : heard
                          ? '끝까지 들었어요'
                          : session.step === 0
                            ? '첫 두 마디 듣기'
                            : session.step === 1
                              ? '첫 마디 듣기'
                              : session.step === 2
                                ? '마지막 마디 듣기'
                                : '네 마디 전체 듣기'}
                    </small>
                  </span>
                  {active ? <Square size={16} /> : heard ? <Check size={18} /> : <Play size={17} />}
                </button>
              );
            })}
          </div>
          <p className="harmony-listen-note">
            <Headphones size={13} /> 끝까지 들으면 자동으로 멈춰요. 다시 편집하면 바뀐 반주를 다시
            들어주세요.
          </p>
        </>
      )}
      <div className="harmony-goals" role="group" aria-label="반주 만들기 목표">
        <p className={status.edited ? 'done' : ''}>
          <span>{status.edited ? <Check size={12} /> : '1'}</span>
          {status.edited ? '이번 단계의 반주가 준비됐어요.' : status.detail}
        </p>
        <p className={status.heardBefore && status.heardAfter ? 'done' : ''}>
          <span>{status.heardBefore && status.heardAfter ? <Check size={12} /> : '2'}</span>A와 B를
          각각 끝까지 들어보세요.
        </p>
      </div>
      {session.step === 3 && (
        <fieldset className="harmony-reflection">
          <legend>
            마지막 화음이 바뀌니 어땠나요? <span>느낌에는 정답이 없어요.</span>
          </legend>
          {harmonyReflections.map((text) => (
            <button
              key={text}
              className={session.reflection === text ? 'selected' : ''}
              aria-pressed={session.reflection === text}
              onClick={() => onSession((s) => (s ? { ...s, reflection: text } : s))}
            >
              {text}
            </button>
          ))}
        </fieldset>
      )}
      <div className="harmony-course-actions">
        <button className="text-button" onClick={reset}>
          <RotateCcw size={13} />
          {session.step >= 3 ? '끝맺음부터 다시 만들기' : '이번 단계 되돌리기'}
        </button>
        {session.step === 4 && !status.ready ? (
          <button
            className="secondary-button"
            onClick={() => onSession((s) => (s ? { ...s, step: 3 } : s))}
          >
            비교 단계로 돌아가기
          </button>
        ) : (
          <button
            className="primary-button"
            disabled={!status.ready}
            onClick={() => {
              transport.stop();
              if (session.step === 4) onSave();
              else onSession(advanceSecondSong(session, project));
            }}
          >
            {step.next}
            {session.step === 4 ? <Save size={15} /> : <ArrowRight size={15} />}
          </button>
        )}
      </div>
    </section>
  );
}
