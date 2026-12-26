import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Play, Repeat2, Square } from 'lucide-react';
import type { Editor } from './Composer';
import { RangeFields, type LoopControls } from './CompositionListening';
import type { BarSpan } from '../../music/editorPlayback';
import { barGrid } from '../../music/meter';
import { rekey } from '../../music/development';
import { KeySelect } from '../studio/KeySelect';

export type ListenTarget = 'range' | 'measure' | 'section' | 'all';

type Props = {
  editor: Editor;
  barLoop: LoopControls;
  scope: '주제' | '구간' | null;
  target: ListenTarget;
  selectTarget: (next: ListenTarget) => void;
  listen: () => void;
  repeat: boolean;
  toggleRepeat: () => void;
  preview?: BarSpan;
  meter: ReactNode;
  context: ReactNode;
};

export default function TransportBar({
  editor,
  barLoop,
  scope,
  target,
  selectTarget,
  listen,
  repeat,
  toggleRepeat,
  preview,
  meter,
  context,
}: Props) {
  const { song, change, playingBar, transport, bar, offset } = editor;
  const [tempo, setTempo] = useState<string>();
  const grid = barGrid(song.meter);
  const current = bar + offset / grid.steps;
  const start =
    target === 'range'
      ? barLoop.span.first
      : target === 'measure'
        ? current
        : target === 'section'
          ? offset / grid.steps
          : 0;
  const beat =
    playingBar === null ? 1 : grid.starts.filter((i) => i <= transport.step % grid.steps).length;
  const number = String((playingBar ?? preview?.first ?? start) + 1).padStart(2, '0');
  const toolbar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function close(e: Event) {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      if (document.querySelector('[aria-modal="true"]')) return;
      for (const details of toolbar.current?.querySelectorAll('details[open]') ?? []) {
        if (e instanceof KeyboardEvent || !details.contains(e.target as Node)) {
          details.removeAttribute('open');
          if (e instanceof KeyboardEvent) details.querySelector('summary')?.focus();
        }
      }
    }
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, []);
  return (
    <div className="project-transport" ref={toolbar} role="group" aria-label="재생과 곡 설정">
      <div className="mc-bar-loop" role="group" aria-label="재생 범위" data-active={barLoop.active}>
        <button
          className="transport-play"
          title="재생 / 정지 (Space)"
          onClick={listen}
          aria-label={transport.playing ? '정지' : '재생'}
        >
          {transport.playing ? (
            <Square size={15} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
          <span>{transport.playing ? '정지' : '재생'}</span>
        </button>
        <span className="project-clock" aria-label={number + '마디 ' + beat + '박'}>
          {number}
          <span>.</span>
          {beat}
        </span>
        {preview ? (
          <strong className="project-audition">
            비교 중 · {preview.first + 1}
            {preview.first === preview.last ? '' : '–' + (preview.last + 1)}마디
          </strong>
        ) : (
          <>
            <button
              className="transport-repeat"
              aria-label="반복"
              title="선택 범위 반복"
              aria-pressed={repeat}
              onClick={toggleRepeat}
            >
              <Repeat2 size={17} />
            </button>
            <select
              aria-label="재생 대상"
              value={target}
              onChange={(e) => {
                const value = e.target.value;
                if (value === '2' || value === '4') {
                  barLoop.select({
                    first: current,
                    last: Math.min(current + Number(value) - 1, barLoop.totalBars - 1),
                  });
                  if (target !== 'range') selectTarget('range');
                } else selectTarget(value as ListenTarget);
              }}
            >
              <option value="range">범위</option>
              {scope && <option value="measure">이 마디</option>}
              <option value="section">{scope === '주제' ? '이 주제' : '이 구간'}</option>
              <option value="all">{scope === '주제' ? '모든 주제' : '곡 전체'}</option>
              {scope && barLoop.totalBars - current > 1 && (
                <optgroup label="여기부터 범위 지정">
                  <option value="2">2마디</option>
                  {barLoop.totalBars - current > 2 && <option value="4">최대 4마디</option>}
                </optgroup>
              )}
            </select>
            {target === 'range' && <RangeFields {...barLoop} />}
          </>
        )}
      </div>
      <div className="transport-context">{context}</div>
      <div className="transport-settings">
        <label>
          <input
            type="number"
            aria-label="빠르기"
            min={50}
            max={220}
            step={1}
            value={tempo ?? song.bpm}
            onChange={(e) => setTempo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') setTempo(undefined);
            }}
            onBlur={(e) => {
              const bpm = Math.min(
                220,
                Math.max(50, Math.round(e.target.valueAsNumber || song.bpm)),
              );
              setTempo(undefined);
              if (bpm !== song.bpm) change({ ...song, bpm });
            }}
          />{' '}
          BPM
        </label>
        {meter}
        <KeySelect
          tonic={song.tonic}
          minor={song.minor}
          change={(tonic, minor) => change(rekey(song, tonic, minor))}
        />
      </div>
    </div>
  );
}
