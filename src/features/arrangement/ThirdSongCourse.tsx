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
import type { AuditionView } from './types';
import { arrangementSteps } from '../../content/arrangement';
import {
  advanceThirdSong,
  arrangementReflections,
  resetThirdSong,
  thirdSongAudition,
  thirdSongKey,
  thirdSongStatus,
} from '../../music/thirdSong';
import type { ThirdSongSession } from '../../music/thirdSong';
export function ThirdSongCourse({
  session,
  project,
  onSession,
  onChange,
  transport,
  onSave,
  onLibrary,
  onAudition,
}: {
  session: ThirdSongSession;
  project: Project;
  onSession: Dispatch<SetStateAction<ThirdSongSession | null>>;
  onChange: (p: Project) => void;
  transport: Transport;
  onSave: () => void;
  onLibrary: () => void;
  onAudition: (view: AuditionView) => void;
}) {
  const [side, setSide] = useState<'repeat' | 'contrast' | null>(null);
  const status = thirdSongStatus(session, project),
    step = arrangementSteps[Math.min(session.step, 3)];
  useEffect(() => {
    document.getElementById('third-song-title')?.focus({ preventScroll: true });
  }, [session.step]);
  const pause = () => {
    transport.stop();
    onSession((s) => (s ? { ...s, paused: true } : s));
  };
  const play = (variant: 'repeat' | 'contrast') => {
    if (side === variant && transport.playing) {
      transport.stop();
      setSide(null);
      return;
    }
    setSide(variant);
    const key = thirdSongKey(session, project, variant),
      audition = thirdSongAudition(session, project, variant);
    onAudition(
      session.step < 2
        ? {
            order: null,
            section: session.step === 0 ? 'A' : 'B',
            label: `${session.step === 0 ? 'A' : 'B'}구간 듣기`,
          }
        : {
            order: variant === 'repeat' ? ['A', 'A'] : ['A', 'B'],
            section: null,
            label: variant === 'repeat' ? 'A–A 비교 듣기' : 'A–B 비교 듣기',
          },
    );
    void transport.start(audition.project, audition.range, () => {
      onSession((s) =>
        s && s.project.id === project.id && s.step === session.step
          ? { ...s, heard: [...new Set([...s.heard, key])].slice(-16) }
          : s,
      );
      setSide(null);
    });
  };
  if (session.step === 4)
    return (
      <section className="arr-course arr-complete" aria-labelledby="third-song-title">
        <span className="arr-medal">
          <Trophy size={31} />
        </span>
        <div>
          <span className="section-kicker">YOUR THIRD SONG</span>
          <h2 id="third-song-title" tabIndex={-1}>
            8마디, 내 음악의 흐름을 만들었어요.
          </h2>
          <p>‘{project.name}’을 저장했어요. A의 반복과 B의 대비로 두 구간을 연결했어요.</p>
          <div className="arr-course-actions">
            <button className="primary-button" onClick={onLibrary}>
              음악 노트에서 보기 <ArrowRight size={15} />
            </button>
            <button className="text-button" onClick={pause}>
              자유롭게 더 편곡하기
            </button>
          </div>
        </div>
      </section>
    );
  return (
    <section className="arr-course" aria-labelledby="third-song-title">
      <div className="arr-course-top">
        <span className="eyebrow dark">MY THIRD SONG · 반복과 변화</span>
        <button className="text-button" onClick={pause}>
          안내 접기 <ChevronDown size={14} />
        </button>
      </div>
      <ol className="arr-stepper" aria-label="세 번째 곡 코스 진행">
        {arrangementSteps.map((s, i) => (
          <li
            key={s.label}
            className={session.step === i ? 'active' : i < session.step ? 'done' : ''}
            aria-current={i === session.step ? 'step' : undefined}
          >
            <span>{i < session.step ? <Check size={12} /> : i + 1}</span>
            {s.label}
          </li>
        ))}
      </ol>
      <div className="arr-course-copy">
        <div>
          <h2 id="third-song-title" tabIndex={-1}>
            {step.title}
          </h2>
          <p>{step.instruction}</p>
        </div>
        <aside>
          <Lightbulb size={19} />
          <p>{step.principle}</p>
        </aside>
      </div>
      {session.step < 3 && (
        <>
          <div className="arr-comparisons" role="group" aria-label="구간 비교 듣기">
            {(session.step < 2 ? (['repeat'] as const) : (['repeat', 'contrast'] as const)).map(
              (variant) => {
                const heard = variant === 'repeat' ? status.heardRepeat : status.heardContrast,
                  active = side === variant && transport.playing;
                const title =
                  session.step === 0
                    ? 'A구간 듣기'
                    : session.step === 1
                      ? '변형한 B구간 듣기'
                      : variant === 'repeat'
                        ? 'A–A 반복 듣기'
                        : 'A–B 대비 듣기';
                return (
                  <button
                    key={variant}
                    className={`${active ? 'active' : ''} ${heard ? 'heard' : ''}`}
                    aria-label={`${title}${active ? ' 정지' : ''}`}
                    onClick={() => play(variant)}
                  >
                    <b>
                      {session.step === 0
                        ? 'A'
                        : session.step === 1
                          ? 'B'
                          : variant === 'repeat'
                            ? 'AA'
                            : 'AB'}
                    </b>
                    <span>
                      <strong>{title}</strong>
                      <small>
                        {active
                          ? '끝까지 들으면 체크돼요'
                          : heard
                            ? '끝까지 들었어요'
                            : session.step < 2
                              ? '4마디 · 한 번 재생'
                              : '8마디 · 한 번 재생'}
                      </small>
                    </span>
                    {active ? (
                      <Square size={16} />
                    ) : heard ? (
                      <Check size={18} />
                    ) : (
                      <Play size={17} />
                    )}
                  </button>
                );
              },
            )}
          </div>
          <p className="arr-listen-note">
            <Headphones size={13} /> 구간 전환까지 끝까지 들어주세요. 다시 편집하면 바뀐 소리를 다시
            확인해요.
          </p>
        </>
      )}
      <div className="arr-goals" role="group" aria-label="편곡 미션">
        <p className={status.edited ? 'done' : ''}>
          <span>{status.edited ? <Check size={12} /> : '1'}</span>
          {status.detail}
        </p>
        <p
          className={status.heardRepeat && (session.step < 2 || status.heardContrast) ? 'done' : ''}
        >
          <span>
            {status.heardRepeat && (session.step < 2 || status.heardContrast) ? (
              <Check size={12} />
            ) : (
              '2'
            )}
          </span>
          {session.step < 2
            ? '현재 단계의 구간을 끝까지 듣기'
            : '두 가지 8마디 흐름을 각각 끝까지 듣기'}
        </p>
      </div>
      {session.step === 2 && (
        <fieldset className="arr-reflection">
          <legend>
            두 번째 구간에서 어떤 차이를 느꼈나요? <span>느낌에는 정답이 없어요.</span>
          </legend>
          {arrangementReflections.map((text) => (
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
      <div className="arr-course-actions">
        <button
          className="text-button"
          onClick={() => {
            transport.stop();
            const reset = resetThirdSong(session, project);
            onChange(reset.project);
            onSession(reset);
          }}
        >
          <RotateCcw size={13} /> 코스 처음 상태로
        </button>
        {session.step === 3 && !status.ready ? (
          <button
            className="secondary-button"
            onClick={() => onSession((s) => (s ? { ...s, step: 2 } : s))}
          >
            비교 단계로 돌아가기
          </button>
        ) : (
          <button
            className="primary-button"
            disabled={!status.ready}
            onClick={() => {
              transport.stop();
              if (session.step === 3) onSave();
              else {
                const next = advanceThirdSong(session, project);
                onChange(next.project);
                onSession(next.session);
              }
            }}
          >
            {step.next}
            {session.step === 3 ? <Save size={15} /> : <ArrowRight size={15} />}
          </button>
        )}
      </div>
    </section>
  );
}
