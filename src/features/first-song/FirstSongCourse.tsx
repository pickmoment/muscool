import './first-song.css';
import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Headphones,
  Lightbulb,
  Play,
  RotateCcw,
  Save,
  Square,
  Trophy,
} from 'lucide-react';
import { firstSongSteps } from '../../content/firstSong';
import {
  advanceFirstSong,
  auditionKey,
  auditionProject,
  auditionRange,
  hasHeard,
  missionStatus,
  reflections,
} from '../../music/firstSong';
import type { Audition, FirstSongSession } from '../../music/firstSong';
import type { Project } from '../../music/model';
import type { Transport } from '../../audio/useTransport';

export type CourseControls = {
  session: FirstSongSession;
  onSessionChange: Dispatch<SetStateAction<FirstSongSession | null>>;
  onChange: (project: Project) => void;
  onSave: () => void;
  onLibrary: () => void;
  transport: Transport;
};
export function FirstSongCourse({
  session,
  project,
  onSessionChange,
  onChange,
  onSave,
  onLibrary,
  transport,
}: CourseControls & { project: Project }) {
  const [side, setSide] = useState<Audition | null>(null);
  useEffect(() => {
    document.getElementById('first-song-title')?.focus({ preventScroll: true });
  }, [session.step]);
  const status = missionStatus(session, project);
  const step = firstSongSteps[Math.min(session.step, 4)];
  const pause = () => {
    transport.stop();
    onSessionChange((s) => (s ? { ...s, paused: true } : s));
  };
  const play = (variant: Audition) => {
    if (side === variant && transport.playing) {
      transport.stop();
      setSide(null);
      return;
    }
    setSide(variant);
    const key = auditionKey(session, project, variant);
    const snapshot = auditionProject(session, project, variant);
    void transport.start(snapshot, auditionRange(session.step), () => {
      onSessionChange((current) =>
        current && current.project.id === project.id && current.step === session.step
          ? { ...current, heard: [...new Set([...current.heard, key])].slice(-32) }
          : current,
      );
      setSide(null);
    });
  };
  const next = () => {
    if (!status.ready) return;
    transport.stop();
    const result = advanceFirstSong(session, project);
    onChange(result.project);
    onSessionChange(result.session);
  };
  const reset = () => {
    transport.stop();
    onChange(structuredClone(session.baseline));
    onSessionChange((current) =>
      current
        ? { ...current, step: current.step === 3 ? 2 : current.step, heard: [], reflection: null }
        : current,
    );
  };
  if (session.step === 5)
    return (
      <section className="first-song-complete" aria-labelledby="first-song-title">
        <span className="completion-medal">
          <Trophy size={32} strokeWidth={1.5} />
        </span>
        <div>
          <span className="section-kicker">YOUR FIRST SONG, MADE BY YOU</span>
          <h2 id="first-song-title" tabIndex={-1}>
            내가 만든 첫 곡, 완성했어요.
          </h2>
          <p>
            리듬의 여백, 멜로디의 반복, 끝음의 변화까지. ‘{project.name}’을 음악 노트에 담았어요.
          </p>
          <div className="completion-tags">
            <span>
              <Check size={12} /> 쉼 만들기
            </span>
            <span>
              <Check size={12} /> 동기 반복
            </span>
            <span>
              <Check size={12} /> 끝음 변형
            </span>
          </div>
          <div className="completion-actions">
            <button className="primary-button" onClick={onLibrary}>
              음악 노트에서 보기 <ArrowRight size={15} />
            </button>
            <button className="text-button" onClick={pause}>
              이어서 자유롭게 만들기
            </button>
          </div>
        </div>
      </section>
    );
  return (
    <section className="first-song-course" aria-labelledby="first-song-title">
      <div className="first-song-topline">
        <span className="eyebrow dark">
          MY FIRST SONG <span>· 약 10분</span>
        </span>
        <button className="text-button" onClick={pause}>
          안내 접기 <ChevronDown size={14} />
        </button>
      </div>
      <ol className="first-song-progress" aria-label="첫 곡 코스 진행">
        {firstSongSteps.map((s, i) => (
          <li
            key={s.label}
            className={session.step === i ? 'active' : i < session.step ? 'done' : ''}
            aria-current={session.step === i ? 'step' : undefined}
          >
            <span>{i < session.step ? <Check size={12} /> : i + 1}</span>
            <strong>{s.label}</strong>
          </li>
        ))}
      </ol>
      <div className="first-song-instruction">
        <div>
          <span className="section-kicker">STEP 0{session.step + 1} / 05</span>
          <h2 id="first-song-title" tabIndex={-1}>
            {step.title}
          </h2>
          <p>{step.instruction}</p>
          {session.step < 3 && (
            <button
              className="course-jump"
              onClick={() => {
                const editor = document.getElementById('music-editor');
                const target =
                  editor?.querySelector<HTMLElement>('.course-target') ??
                  editor?.querySelector<HTMLElement>('.step');
                target?.focus({ preventScroll: true });
                (target ?? editor)?.scrollIntoView({
                  behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 'instant'
                    : 'smooth',
                  block: 'center',
                  inline: 'center',
                });
              }}
            >
              편집기로 이동 <ChevronDown size={14} />
            </button>
          )}
        </div>
        <div className="first-song-principle">
          <Lightbulb size={18} />
          <p>{step.principle}</p>
        </div>
      </div>
      {session.step < 4 && (
        <>
          <div className="course-auditions" role="group" aria-label="변경 전후 비교 듣기">
            {(['before', 'after'] as const).map((variant, i) => {
              const active = side === variant && transport.playing;
              const heard = hasHeard(session, project, variant);
              return (
                <button
                  key={variant}
                  className={`${active ? 'active' : ''} ${heard ? 'heard' : ''}`}
                  onClick={() => play(variant)}
                  aria-label={`${variant === 'before' ? 'A 바꾸기 전' : 'B 내 음악'} ${active ? '정지' : '듣기'}`}
                >
                  <span className="audition-letter">{i === 0 ? 'A' : 'B'}</span>
                  <span>
                    <strong>{i === 0 ? '바꾸기 전' : '내 음악'}</strong>
                    <small>
                      {active
                        ? '끝까지 들으면 체크돼요'
                        : heard
                          ? '끝까지 들었어요'
                          : session.step >= 3
                            ? '네 마디 전체 듣기'
                            : '한 마디 듣기'}
                    </small>
                  </span>
                  {active ? (
                    <Square size={16} fill="currentColor" />
                  ) : heard ? (
                    <CheckCircle2 size={19} />
                  ) : (
                    <Play size={17} fill="currentColor" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="course-listening-note">
            <Headphones size={13} />
            <span>
              재생이 끝나면 자동으로 멈춰요. 중간에 멈추거나 다시 편집하면 내 음악을 끝까지 다시
              들어주세요.
            </span>
          </div>
        </>
      )}
      <div className="course-checklist" role="group" aria-label="이번 단계의 목표">
        <div className={status.edited ? 'done' : ''}>
          <span>{status.edited ? <Check size={12} /> : '1'}</span>
          <p>{status.detail}</p>
        </div>
        <div className={status.heardBefore && status.heardAfter ? 'done' : ''}>
          <span>{status.heardBefore && status.heardAfter ? <Check size={12} /> : '2'}</span>
          <p>
            {session.step >= 3
              ? '변경 전과 내 음악, 네 마디를 각각 끝까지 듣기'
              : '바꾸기 전과 내 음악을 각각 끝까지 듣기'}
          </p>
        </div>
      </div>
      {session.step === 3 && (
        <fieldset className="course-reflection">
          <legend>
            끝음이 바뀌니 어떤 느낌이었나요? <span>느낌에는 정답이 없어요.</span>
          </legend>
          <div>
            {reflections.map((text) => (
              <button
                key={text}
                className={session.reflection === text ? 'selected' : ''}
                aria-pressed={session.reflection === text}
                onClick={() =>
                  onSessionChange((current) =>
                    current ? { ...current, reflection: text } : current,
                  )
                }
              >
                {session.reflection === text && <Check size={13} />}
                {text}
              </button>
            ))}
          </div>
          {session.reflection === reflections[2] && (
            <p>
              괜찮아요. A와 B의 마지막 음을 번갈아 들어보세요. 차이를 알아차리는 데에도 시간이
              필요해요.
            </p>
          )}
        </fieldset>
      )}
      <div className="first-song-course-footer">
        <span role="status">
          {status.ready
            ? '준비됐어요. 다음으로 넘어가 볼까요?'
            : session.step === 4
              ? '다시 편집했다면 비교 단계에서 변화를 들어보세요.'
              : step.hint}
        </span>
        <div>
          {session.step <= 3 && (
            <button className="text-button" onClick={reset}>
              <RotateCcw size={13} />{' '}
              {session.step === 3 ? '끝음 다시 만들기' : '이번 단계 되돌리기'}
            </button>
          )}
          {session.step === 4 && !status.ready ? (
            <button
              className="secondary-button"
              onClick={() =>
                onSessionChange((current) => (current ? { ...current, step: 3 } : current))
              }
            >
              비교 단계로 돌아가기
            </button>
          ) : (
            <button
              className="primary-button"
              disabled={!status.ready}
              onClick={session.step === 4 ? onSave : next}
            >
              {step.next}
              {session.step === 4 ? <Save size={15} /> : <ArrowRight size={15} />}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
