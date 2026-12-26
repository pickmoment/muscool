import { useMemo, useState } from 'react';
import { Play, Repeat2, Square } from 'lucide-react';
import { previewBar, previewRange } from '../../shared/notePreview';
import { sounds } from '../../audio/score';
import { barGrid, defaultMeter } from '../../music/meter';
import {
  numberThemes,
  partBarSteps,
  partBars,
  partLabel,
  partRange,
  partStartBar,
  songLength,
  type Part,
  type Song,
} from '../../music/song';
import type { BarSpan } from '../../music/editorPlayback';
import type { Editor } from './Composer';

type Listening = Pick<Editor, 'song' | 'idx' | 'playing' | 'playingBar' | 'play'>;

export function MelodyBarNotes({ part, bar }: { part: Part; bar: number }) {
  const size = partBarSteps(part);
  const range = useMemo(() => previewRange(part), [part]);
  return previewBar(part, bar, range).map(({ level, from, to }, i) => (
    <i
      aria-hidden="true"
      className="mc-preview-note"
      key={i}
      style={{
        left: (from / size) * 100 + '%',
        bottom: 4 + level * 22,
        width: `calc(${((to - from) / size) * 100}% - 1px)`,
      }}
    />
  ));
}

export type LoopControls = {
  span: BarSpan;
  highlight?: BarSpan;
  totalBars: number;
  active: boolean;
  select: (span: BarSpan) => void;
  toggle: () => void;
};

export function RangeFields({
  span: { first, last },
  totalBars,
  select,
}: Pick<LoopControls, 'span' | 'totalBars' | 'select'>) {
  const bars = useMemo(
    () =>
      Array.from({ length: totalBars }, (_, i) => (
        <option key={i} value={i}>
          {i + 1}마디
        </option>
      )),
    [totalBars],
  );
  return (
    <>
      <select
        aria-label="반복 시작 마디"
        value={first}
        onChange={(e) => {
          const next = Number(e.target.value);
          select({ first: next, last: Math.max(last, next) });
        }}
      >
        {bars}
      </select>
      <span aria-hidden="true">–</span>
      <select
        aria-label="반복 끝 마디"
        value={last}
        onChange={(e) => {
          const next = Number(e.target.value);
          select({ first: Math.min(first, next), last: next });
        }}
      >
        {bars}
      </select>
    </>
  );
}

export function BarLoop({ active, toggle, ...range }: LoopControls) {
  return (
    <div className="mc-bar-loop" role="group" aria-label="마디 반복" data-active={active}>
      <Repeat2 size={16} aria-hidden="true" />
      <RangeFields {...range} />
      <button type="button" className="mc-listen" aria-pressed={active} onClick={toggle}>
        {active ? <Square size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
        {active ? '반복 정지' : '반복 재생'}
      </button>
    </div>
  );
}

export function SongTimeline({
  song,
  idx,
  playing,
  playingBar,
  play,
  title = '내 곡의 흐름',
  selectedBar,
  barLoop,
  editBar,
  openPart,
  openStructure,
}: Listening & {
  selectedBar: number;
  barLoop: LoopControls;
  editBar?: (bar: number) => void;
  title?: string;
  openPart: (idx: number) => void;
  openStructure: () => void;
}) {
  const [start, setStart] = useState<number>();
  const size = barGrid(song.meter).steps;
  const length = songLength(song);
  const totalBars = length / size;
  const selectedStart = Math.min(start ?? selectedBar, totalBars - 1);
  const editingLoop = barLoop.active && editBar;
  return (
    <div className="mc-timeline">
      <div className="mc-line">
        <h3>{title}</h3>
        <button onClick={openStructure}>구성 편집</button>
      </div>
      {numberThemes(song.parts).map((part, index) => (
        <div className="mc-flow" data-selected={idx === index} key={index}>
          <button
            className="mc-flow-label"
            onClick={() => openPart(index)}
            aria-pressed={idx === index}
          >
            {partLabel(part)} · {partRange(song, index)}
          </button>
          <div>
            {Array.from({ length: partBars(part) }, (_, bar) => {
              const absoluteBar = partStartBar(song, index) + bar;
              const id = `timeline-${absoluteBar}`;
              return (
                <button
                  className={playingBar === absoluteBar ? 'sounding' : undefined}
                  key={bar}
                  data-loop={
                    barLoop.active &&
                    absoluteBar >= barLoop.span.first &&
                    absoluteBar <= barLoop.span.last
                  }
                  aria-label={
                    editingLoop
                      ? String(absoluteBar + 1) + '마디 편집'
                      : `${absoluteBar + 1}마디부터 ${playing === id ? '정지' : '듣기'}`
                  }
                  aria-current={playingBar === absoluteBar ? 'step' : undefined}
                  data-start={(editingLoop ? selectedBar : selectedStart) === absoluteBar}
                  onClick={() => {
                    if (editingLoop) return editingLoop(absoluteBar);
                    setStart(absoluteBar);
                    play(id, song, absoluteBar * size, length);
                  }}
                >
                  <span aria-hidden="true">{absoluteBar + 1}</span>
                  <MelodyBarNotes part={part} bar={bar} />
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function changedBars(before: Song, after: Song) {
  const meter = after.meter ?? defaultMeter;
  const originalMeter = before.meter ?? defaultMeter;
  const size = barGrid(meter).steps;
  const length = songLength(after);
  const originalLength = songLength(before);
  if (
    length !== originalLength ||
    before.bpm !== after.bpm ||
    meter.signature !== originalMeter.signature ||
    meter.division !== originalMeter.division
  ) {
    return { start: 0, end: length, beforeEnd: originalLength, label: '전체 곡' };
  }
  let first = length;
  let last = -1;
  for (let step = 0; step < length; step++) {
    const oldSounds = sounds(before, step);
    const newSounds = sounds(after, step);
    if (JSON.stringify(oldSounds) === JSON.stringify(newSounds)) continue;
    first = Math.min(first, step);
    last = Math.max(
      last,
      ...[...oldSounds, ...newSounds].map(({ duration }) => step + duration - 1),
    );
  }
  if (last < 0) return null;
  const fromBar = Math.floor(first / size);
  const toBar = Math.min(length / size, Math.floor(last / size) + 1);
  const end = toBar * size;
  return {
    start: fromBar * size,
    end,
    beforeEnd: end,
    label: fromBar + 1 === toBar ? `${toBar}마디` : `${fromBar + 1}–${toBar}마디`,
  };
}

export function RecentComparison({
  before,
  song,
  play,
  playing,
}: Pick<Listening, 'song' | 'play' | 'playing'> & { before: Song }) {
  const range = useMemo(() => changedBars(before, song), [before, song]);
  if (!range) return null;
  return (
    <div className="mc-timeline">
      <h3>{range.label} 비교</h3>
      <div className="mc-chips">
        {(
          [
            ['before', '수정 전', before, range.beforeEnd],
            ['after', '수정 후', song, range.end],
          ] as const
        ).map(([key, label, score, end]) => {
          const id = 'compare-' + key;
          return (
            <button
              key={key}
              aria-pressed={playing === id}
              onClick={() => play(id, score, range.start, end)}
            >
              {playing === id ? <Square size={14} /> : <Play size={14} />}
              {playing === id ? label + ' 정지' : label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
