import { useEffect, useState } from 'react';
import {
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  Hand,
  Headphones,
  Keyboard,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Volume2,
} from 'lucide-react';
import type { Project } from '../../music/model';
import type { PracticeKind } from '../../music/rhythmPractice';
import { RHYTHM_PATTERNS } from '../../music/rhythmPractice';
import type { Transport } from '../../audio/useTransport';
import { useRhythmPractice } from './useRhythmPractice';
import { RhythmResult } from './RhythmResult';
import './rhythm-practice.css';
export default function RhythmPractice({
  kind,
  transport,
  onComplete,
  onImport,
}: {
  kind: PracticeKind;
  transport: Transport;
  onComplete: () => void;
  onImport: (p: Project) => Promise<boolean>;
}) {
  const training = useRhythmPractice(kind, onComplete);
  const [calibrating, setCalibrating] = useState(false),
    [pattern, setPattern] = useState('walk');
  const { profile, ready, running, frame, result, calibration, message, tapCount, flash, pad } =
    training;
  useEffect(() => () => transport.stop(), [transport.stop]);
  useEffect(() => {
    if (calibration && calibrating) {
      const heading = document.getElementById('calibration-result-title');
      heading?.focus({ preventScroll: true });
      heading?.closest('section')?.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      });
    }
  }, [calibration, calibrating]);
  const focusTraining = () =>
    requestAnimationFrame(() => {
      const heading = document.getElementById('rhythm-practice-title');
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      });
    });
  const calibrationNow = profile.calibrations[profile.input];
  const start = () => {
    transport.stop();
    void training.start(calibrating ? 'calibration' : kind, pattern);
  };
  const phaseLabel =
    frame.phase === 'reference'
      ? '먼저 귀로 들어보세요'
      : frame.phase === 'response'
        ? calibrating
          ? '클릭 소리에 맞춰 눌러주세요'
          : '지금, 박에 맞춰 눌러보세요'
        : frame.phase === 'settling'
          ? '마지막 입력을 정리하고 있어요'
          : frame.phase === 'recall-count-in'
            ? '이번에는 직접 두드려요 · 준비'
            : '준비 박을 들어보세요';
  const total = calibrating ? 12 : kind === 'pulse' ? 16 : 4;
  const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;
  const recent = [...training.history]
    .reverse()
    .filter((s) => s.kind === kind)
    .slice(0, 3);
  return (
    <>
      <section className="rhythm-intro">
        <div>
          <span className="eyebrow dark">FEEL THE PULSE, MAKE IT YOURS</span>
          <h2>
            {kind === 'pulse' ? (
              <>
                귀로 느낀 박을,
                <br />
                손끝으로 이어봐요.
              </>
            ) : (
              <>
                한 마디를 기억하고,
                <br />내 손으로 다시 들려줘요.
              </>
            )}
          </h2>
          <p>
            {kind === 'pulse'
              ? '네 번의 준비 박 뒤에, 열여섯 박을 일정하게 눌러보세요.'
              : '준비 네 박 → 리듬 듣기 → 다시 준비 네 박 → 따라 치기.'}
            <br />
            소리에 귀 기울이고, 화면의 박 표시는 참고해 주세요.
          </p>
        </div>
        <div className="rhythm-intro-art" aria-hidden="true">
          <span />
          <span />
          <span />
          <Hand size={48} strokeWidth={1.4} />
          <i>LISTEN. TAP. FEEL.</i>
        </div>
      </section>
      <div className="rhythm-workspace">
        <section className="rhythm-practice card" aria-labelledby="rhythm-practice-title">
          <header>
            <div>
              <span className="section-kicker">
                {calibrating
                  ? 'FIND YOUR INPUT TIMING'
                  : kind === 'pulse'
                    ? '16 BEATS, ONE STEADY PULSE'
                    : 'LISTEN, REMEMBER, REPRODUCE'}
              </span>
              <h2 id="rhythm-practice-title" tabIndex={-1}>
                {calibrating
                  ? '내 입력 시점 보정하기'
                  : kind === 'pulse'
                    ? '16박 따라 두드리기'
                    : '한 마디 리듬 따라 치기'}
              </h2>
            </div>
            <span className={`rhythm-calibration-badge ${calibrationNow ? 'applied' : ''}`}>
              {calibrationNow ? <Check size={12} /> : <Clock3 size={12} />}
              {calibrationNow ? `보정 ${signed(calibrationNow.offsetMs)}ms` : '보정 전'}
            </span>
          </header>
          <div className="rhythm-settings">
            <div className="rhythm-input-toggle" role="group" aria-label="입력 방법">
              <button
                aria-pressed={profile.input === 'pointer'}
                className={profile.input === 'pointer' ? 'selected' : ''}
                disabled={running || !ready}
                onClick={() => training.updateProfile({ ...profile, input: 'pointer' })}
              >
                <Hand size={15} /> 화면 누르기
              </button>
              <button
                aria-pressed={profile.input === 'keyboard'}
                className={profile.input === 'keyboard' ? 'selected' : ''}
                disabled={running || !ready}
                onClick={() => training.updateProfile({ ...profile, input: 'keyboard' })}
              >
                <Keyboard size={15} /> 스페이스바
              </button>
            </div>
            <label>
              빠르기{' '}
              <input
                aria-label="리듬 훈련 빠르기"
                type="range"
                min="60"
                max="120"
                step="5"
                value={calibrating ? 80 : profile.bpm}
                disabled={running || calibrating || !ready}
                onChange={(e) =>
                  training.updateProfile({ ...profile, bpm: Number(e.target.value) })
                }
              />
              <strong>
                {calibrating ? 80 : profile.bpm}
                <small> BPM</small>
              </strong>
            </label>
          </div>
          {!calibrating && kind === 'reproduce' && (
            <div className="rhythm-pattern-select" role="group" aria-label="따라 칠 리듬 선택">
              {RHYTHM_PATTERNS.map((p, i) => (
                <button
                  key={p.id}
                  className={pattern === p.id ? 'selected' : ''}
                  aria-pressed={pattern === p.id}
                  disabled={running}
                  onClick={() => setPattern(p.id)}
                >
                  <span>0{i + 1}</span>
                  <strong>{p.name}</strong>
                  <small>{p.description}</small>
                </button>
              ))}
            </div>
          )}
          {calibrating && (
            <div className="rhythm-calibration-help">
              <SlidersHorizontal size={20} />
              <p>
                준비 네 박 뒤에 클릭을 들으며 <strong>12번</strong> 눌러주세요. 처음 네 번은
                적응용으로 빼고, 다음 여덟 번으로 보정값을 추정해요. 기기 지연과 개인의 누르는
                습관이 함께 반영돼요.
              </p>
            </div>
          )}
          <div className="rhythm-stage">
            <div className="rhythm-phase" role="status" aria-live="polite">
              {running
                ? phaseLabel
                : calibration
                  ? calibration.reliable
                    ? '보정값을 확인하고 적용해 보세요'
                    : '조금 더 일정하게 다시 눌러볼까요?'
                  : '준비되면 연습을 시작하세요'}
            </div>
            <div className="rhythm-beat-counter" aria-hidden="true">
              {running ? (
                frame.phase === 'settling' ? (
                  <Check size={36} />
                ) : (
                  frame.beat || '·'
                )
              ) : (
                <Volume2 size={36} strokeWidth={1.5} />
              )}
              <small>
                {running
                  ? frame.phase === 'response'
                    ? calibrating && frame.beat <= 4
                      ? '적응하는 4박'
                      : calibrating
                        ? `보정 ${Math.max(0, frame.beat - 4)} / 8`
                        : `${frame.beat} / ${total}`
                    : frame.phase === 'reference'
                      ? '리듬 듣기'
                      : frame.phase === 'settling'
                        ? '잠시만요'
                        : '준비 4박'
                  : profile.input === 'keyboard'
                    ? 'SPACE TO TAP'
                    : 'TAP TO FEEL'}
              </small>
            </div>
            <div className="rhythm-beat-dots" aria-hidden="true">
              {Array.from(
                {
                  length:
                    running && frame.phase !== 'response' && frame.phase !== 'settling' ? 4 : total,
                },
                (_, i) => (
                  <span
                    key={i}
                    className={`${running && frame.phase === 'response' && frame.beat === i + 1 ? 'current' : ''} ${running && frame.phase !== 'response' && frame.phase !== 'settling' && frame.beat === i + 1 ? 'current' : ''} ${calibrating && i < 4 ? 'warmup' : ''}`}
                  />
                ),
              )}
            </div>
            <button
              ref={pad}
              className={`rhythm-pad ${running && frame.phase === 'response' ? 'responding' : ''}`}
              data-phase={running ? frame.phase : 'idle'}
              data-beat={frame.beat}
              aria-label="리듬 입력 패드"
              aria-disabled={!running || frame.phase === 'reference'}
              disabled={!running}
              onPointerDown={(e) => {
                if (!e.isPrimary || profile.input !== 'pointer') return;
                e.preventDefault();
                pad.current?.focus({ preventScroll: true });
                training.tap(e.timeStamp, 'pointer');
              }}
              onClick={(e) => {
                if (e.detail === 0) training.tap(e.timeStamp, profile.input);
              }}
            >
              <Hand size={28} strokeWidth={1.5} />
              <strong>
                {running
                  ? frame.phase === 'reference'
                    ? '지금은 듣는 시간'
                    : frame.phase === 'response'
                      ? profile.input === 'keyboard'
                        ? '스페이스바로 톡'
                        : '여기를 톡'
                      : '소리를 따라 준비해요'
                  : '준비된 손끝'}
              </strong>
              <small>
                {running ? `기록된 입력 ${tapCount}번` : '한 손가락 또는 스페이스바로 눌러요'}
              </small>
              {flash > 0 && <span className="rhythm-tap-flash" key={flash} />}
            </button>
            <div
              className="rhythm-progress"
              role="progressbar"
              aria-label="리듬 연습 진행"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(frame.progress * 100)}
            >
              <span style={{ width: `${frame.progress * 100}%` }} />
            </div>
            <p className="rhythm-stage-note">
              {running
                ? '중간 정지·창 이동·재생 지연이 있으면 이번 연습은 평가하지 않아요.'
                : calibrating
                  ? '화면과 키보드 보정은 따로 보관해요. 소리 출력이나 입력 기기가 바뀌면 다시 보정해 주세요.'
                  : kind === 'reproduce'
                    ? '따라 칠 때는 기준 리듬 대신 일정한 박 클릭만 들려요.'
                    : '화면·소리 출력과 개인의 반응 차이가 있어요. 보정을 하면 시점 비교에 도움이 돼요.'}
            </p>
          </div>
          <footer>
            <div>
              {running ? (
                <button
                  className="primary-button"
                  onClick={() =>
                    training.stop('연습을 중단했어요. 이번 입력은 평가하거나 저장하지 않아요.')
                  }
                >
                  <Square size={14} /> 연습 중단
                </button>
              ) : (
                <button className="primary-button" disabled={!ready} onClick={start}>
                  <Play size={15} fill="currentColor" />
                  {!ready
                    ? '설정 불러오는 중…'
                    : calibrating
                      ? '보정 시작 · 12번 누르기'
                      : '연습 시작'}
                </button>
              )}
              {!running && (
                <button
                  className="text-button"
                  onClick={() => {
                    transport.stop();
                    setCalibrating((v) => !v);
                    focusTraining();
                  }}
                >
                  {calibrating ? <ChevronRight size={14} /> : <SlidersHorizontal size={14} />}
                  {calibrating ? '연습으로 돌아가기' : '입력 지연 보정'}
                </button>
              )}
            </div>
            <span>
              {profile.input === 'keyboard' ? 'Space 입력 · Esc 중단' : '패드 누르기 · Esc 중단'}
            </span>
          </footer>
          {message && (
            <p className="rhythm-message" role="status">
              <CircleHelp size={15} />
              {message}
            </p>
          )}
        </section>
        <aside className="rhythm-aside">
          <div className="rhythm-tip">
            <span className="section-kicker">SMALL STEPS, STEADY HANDS</span>
            <h3>
              정확함보다 먼저,
              <br />
              일정함을 느껴요.
            </h3>
            <p>
              소리가 나기 직전에 다음 박을
              <br />
              예상하며 가볍게 눌러보세요.
            </p>
            <div>
              <Headphones size={17} />
              <p>
                소리를 기준으로 연습하세요.
                <br />
                화면 표시는 참고용이에요.
              </p>
            </div>
            <div>
              <Hand size={17} />
              <p>
                한 가지 입력 방법으로
                <br />
                편하게 반복해 보세요.
              </p>
            </div>
            <p className="rhythm-tip-note">
              같은 기기와 입력 방법으로 보정하고 연습하면 시점 차이를 비교하기 쉬워요.
            </p>
            {calibrationNow && (
              <button
                className="text-button"
                disabled={running}
                onClick={() =>
                  training.updateProfile({
                    ...profile,
                    calibrations: { ...profile.calibrations, [profile.input]: null },
                  })
                }
              >
                <RefreshCw size={12} /> 현재 입력 방법 보정 지우기
              </button>
            )}
          </div>
          {recent.length > 0 && (
            <div className="rhythm-history card">
              <h3>최근의 작은 연습</h3>
              {recent.map((item) => (
                <div key={item.id}>
                  <span>
                    {new Date(item.date).toLocaleDateString('ko-KR', {
                      month: 'numeric',
                      day: 'numeric',
                    })}{' '}
                    · {item.bpm} BPM
                    <small>
                      {item.input === 'keyboard'
                        ? '키보드'
                        : item.input === 'pointer'
                          ? '화면'
                          : '이전 기록'}{' '}
                      ·{' '}
                      {item.calibrated
                        ? item.offsetMs === undefined || item.offsetMs === null
                          ? '보정 적용'
                          : `보정 ${signed(item.offsetMs)}ms`
                        : '보정 전 참고'}
                    </small>
                  </span>
                  <strong>
                    {item.matched}
                    <small> / {item.total}</small>
                  </strong>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
      {calibrating && calibration && (
        <section
          className="rhythm-calibration-result card"
          aria-labelledby="calibration-result-title"
        >
          <span className="section-kicker">YOUR INPUT TIMING</span>
          <h2 id="calibration-result-title" tabIndex={-1}>
            {calibration.reliable
              ? '일정한 입력 시점을 찾았어요.'
              : '아직 보정값을 적용하기 어려워요.'}
          </h2>
          <p>
            {calibration.reliable
              ? '적용하면 이만큼의 시점 차이를 빼고 빠름·늦음을 비교해요. 실제 기기 지연만 따로 측정한 값은 아니에요.'
              : '측정 구간 여덟 번 중 여섯 번 이상을 일정하게 눌러주세요. 연타하지 말고 같은 방법으로 다시 시도해 보세요.'}
          </p>
          <div className="rhythm-calibration-numbers">
            <div>
              <span>{calibration.input === 'keyboard' ? '키보드' : '화면'} 보정값</span>
              <strong>
                {calibration.offsetMs === null ? '—' : signed(calibration.offsetMs)}
                <small> ms</small>
              </strong>
            </div>
            <div>
              <span>입력 흔들림</span>
              <strong>
                {calibration.spreadMs ?? '—'}
                <small> ms</small>
              </strong>
            </div>
            <div>
              <span>측정에 사용한 입력</span>
              <strong>
                {calibration.samples}
                <small> / 8</small>
              </strong>
            </div>
          </div>
          <div>
            <button className="secondary-button" onClick={start}>
              <RefreshCw size={14} /> 다시 보정하기
            </button>
            <button
              className="primary-button"
              disabled={!calibration.reliable}
              onClick={() => {
                training.applyCalibration();
                setCalibrating(false);
                focusTraining();
              }}
            >
              <Check size={14} /> 이 입력 방법에 보정 적용
            </button>
          </div>
        </section>
      )}
      {!calibrating && result && (
        <RhythmResult
          result={result}
          onRetry={start}
          onImport={onImport}
          onCalibrate={() => {
            transport.stop();
            setCalibrating(true);
            focusTraining();
          }}
          transport={transport}
        />
      )}
    </>
  );
}
