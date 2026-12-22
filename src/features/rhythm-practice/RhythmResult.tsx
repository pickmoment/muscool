import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Headphones,
  Pause,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { Project } from '../../music/model';
import { matchingWindow, RHYTHM_PATTERNS, rhythmProject } from '../../music/rhythmPractice';
import type { RhythmResult as Result } from '../../music/rhythmPractice';
import type { Transport } from '../../audio/useTransport';
import { isolatedKickGain } from '../../audio/engine';
export function RhythmResult({
  result,
  onRetry,
  onImport,
  onCalibrate,
  transport,
}: {
  result: Result;
  onRetry: () => void;
  onImport: (project: Project) => Promise<boolean>;
  onCalibrate: () => void;
  transport: Transport;
}) {
  const heading = useRef<HTMLHeadingElement>(null),
    [importing, setImporting] = useState(false);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest('section')?.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }, [result]);
  const matches = new Map(result.matches.map((m) => [m.targetIndex, m]));
  const expected =
    result.kind === 'pulse'
      ? Array.from({ length: 16 }, (_, i) => i * 4)
      : RHYTHM_PATTERNS.find((p) => p.id === result.patternId)!.steps;
  const noTaps = result.tapsMs.length === 0;
  const feedback = noTaps
    ? '아직 입력이 없어요. 큰 패드나 선택한 키로 다시 눌러보세요.'
    : !result.calibrated
      ? '시점 보정 전의 참고 결과예요. 기기와 평소 누르는 시점의 영향이 함께 들어 있어요. 같은 입력 방법으로 보정한 뒤 비교해 보세요.'
      : result.extra.length > 0
        ? `기준 밖의 입력이 ${result.extra.length}번 있었어요. 소리 사이의 쉼도 기다려보세요.`
        : result.missed.length > 0
          ? `${result.missed.length}개의 박을 놓쳤어요. 다음에는 빠르기를 낮춰 한 번 더 해보세요.`
          : result.late > result.early
            ? '조금 늦게 들어간 입력이 더 많았어요. 다음 박을 미리 느껴보세요.'
            : result.early > result.late
              ? '조금 빨리 들어간 입력이 더 많았어요. 다음 소리까지 여유를 두어보세요.'
              : '박의 위치를 잘 따라갔어요. 같은 빠르기로 한 번 더 익혀보세요.';
  const preview = () => {
    if (transport.playing) transport.stop();
    else
      void transport.start(rhythmProject(result), {
        start: 0,
        end: result.kind === 'pulse' ? 64 : 16,
        loop: false,
        kickGain: isolatedKickGain,
      });
  };
  return (
    <section className="rhythm-result card" aria-labelledby="rhythm-result-title">
      <div className="rhythm-result-top">
        <span className="section-kicker">NOTICE YOUR TIMING</span>
        <span>
          {result.bpm} BPM · {result.calibrated ? '입력 보정 적용' : '보정 전 참고 결과'}
        </span>
      </div>
      <h2 id="rhythm-result-title" tabIndex={-1} ref={heading}>
        {noTaps ? '다시 시작해도 괜찮아요.' : '내 손끝은 이렇게 움직였어요.'}
      </h2>
      <p>{feedback}</p>
      {!result.calibrated && (
        <button className="text-button rhythm-calibrate-link" onClick={onCalibrate}>
          <SlidersHorizontal size={14} /> 입력 시점 보정하러 가기
        </button>
      )}
      <div className="rhythm-metrics">
        <div>
          <span>맞춰 누른 박</span>
          <strong>
            {result.matches.length}
            <small> / {result.targetsMs.length}</small>
          </strong>
        </div>
        <div>
          <span>추가 입력</span>
          <strong>
            {result.extra.length}
            <small>번</small>
          </strong>
        </div>
        <div>
          <span>평균 시점 차이</span>
          <strong>
            {result.averageAbsoluteMs === null ? '—' : Math.round(result.averageAbsoluteMs)}
            <small> ms</small>
          </strong>
        </div>
        <div>
          <span>입력의 흔들림</span>
          <strong>
            {result.spreadMs === null ? '—' : Math.round(result.spreadMs)}
            <small> ms</small>
          </strong>
        </div>
      </div>
      <p className="rhythm-metric-note">
        맞춰 누른 박은 기준 ±{Math.round(matchingWindow(result.bpm))}ms 안에 연결된 입력이에요. 시점
        차이와 흔들림은 연결된 입력만 계산해요.
        {!result.calibrated && ' 보정 전 값에는 기기 지연과 평소 누르는 시점의 영향이 포함돼요.'}
      </p>
      <div className="rhythm-timing-heading">
        <h3>어느 박에서 달라졌을까요?</h3>
        <span>
          <i className="early" /> 빠름 <i className="on-time" /> ±60ms <i className="late" /> 늦음{' '}
          <i className="missed" /> 놓침
        </span>
      </div>
      <div className={`rhythm-timing-grid ${result.kind === 'reproduce' ? 'short' : ''}`}>
        {result.targetsMs.map((_, i) => {
          const m = matches.get(i),
            kind = !m ? 'missed' : m.errorMs < -60 ? 'early' : m.errorMs > 60 ? 'late' : 'on-time';
          const text = !m
            ? '놓침'
            : Math.abs(m.errorMs) <= 60
              ? `${Math.round(Math.abs(m.errorMs))}ms · 가운데`
              : `${Math.round(Math.abs(m.errorMs))}ms ${m.errorMs < 0 ? '빠름' : '늦음'}`;
          return (
            <div
              key={i}
              className={`rhythm-timing-cell ${kind}`}
              role="img"
              aria-label={`${result.kind === 'pulse' ? `${i + 1}번째 박` : `${expected[i] / 4 + 1}박 위치`}, ${text}`}
            >
              <strong>{result.kind === 'pulse' ? `${i + 1}박` : `${expected[i] / 4 + 1}박`}</strong>
              <div className="timing-track">
                <span className="timing-center" />
                {m ? (
                  <i
                    style={{
                      left: `${50 + Math.max(-1, Math.min(1, m.errorMs / matchingWindow(result.bpm))) * 43}%`,
                    }}
                  />
                ) : (
                  <X size={12} />
                )}
              </div>
              <small>{text}</small>
            </div>
          );
        })}
      </div>
      <div className="rhythm-counts">
        <span>
          빠름 <b>{result.early}</b>
        </span>
        <span>
          가운데 <b>{result.onTime}</b>
        </span>
        <span>
          늦음 <b>{result.late}</b>
        </span>
        <span>
          놓침 <b>{result.missed.length}</b>
        </span>
      </div>
      <div className="rhythm-quantized">
        <div>
          <h3>만들기 재료로 정리한 리듬</h3>
          <span>16분음표 칸에 맞춤 · {result.steps.length}칸</span>
        </div>
        {(['기준', '내 입력'] as const).map((label, row) => (
          <div className="rhythm-pattern-row" key={label}>
            <strong>{label}</strong>
            <div>
              {Array.from({ length: result.kind === 'pulse' ? 64 : 16 }, (_, s) => (
                <span
                  key={s}
                  className={`${s % 4 === 0 ? 'beat' : ''} ${(row === 0 ? (expected as readonly number[]).includes(s) : result.steps.includes(s)) ? 'on' : ''}`}
                  title={`${s + 1}번째 칸`}
                />
              ))}
            </div>
          </div>
        ))}
        <p>
          입력을 가장 가까운 칸으로 옮기고 같은 칸의 입력은 합쳐요. 한 마디 따라 치기는 네 번 반복해
          4마디로 가져와요.
        </p>
      </div>
      <div className="rhythm-result-actions">
        <button className="secondary-button" onClick={onRetry}>
          <RefreshCw size={14} /> 다시 연습하기
        </button>
        <button className="secondary-button" disabled={!result.steps.length} onClick={preview}>
          {transport.playing ? <Pause size={14} /> : <Headphones size={14} />}
          {transport.playing ? '미리 듣기 정지' : '내 입력 들어보기'}
        </button>
        <button
          className="primary-button"
          disabled={!result.steps.length || importing}
          onClick={async () => {
            setImporting(true);
            transport.stop();
            try {
              await onImport(rhythmProject(result));
            } finally {
              setImporting(false);
            }
          }}
        >
          {importing ? '보관하고 있어요…' : '두드린 리듬으로 만들기'}
          <ArrowRight size={15} />
        </button>
      </div>
      <p className="rhythm-import-note">
        <Check size={12} /> 현재 작품은 내 음악에 보관하고 새 리듬을 열어요.
      </p>
    </section>
  );
}
