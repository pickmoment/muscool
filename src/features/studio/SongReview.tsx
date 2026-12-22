import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CircleCheck, Lightbulb, Play, Square } from 'lucide-react';
import { barGrid } from '../../music/meter';
import {
  barPosition,
  partBars,
  partLabel,
  partRange,
  songBars,
  songDuration,
  type Song,
} from '../../music/song';
import { review, type Finding } from '../../music/songReview';
import type { Editor } from '../compose/Composer';
import './song-review.css';

const filters = ['전체', '구조', '멜로디', '화성', '리듬', '편성', '연결'] as const;
const destinations: Record<Finding['target'], string> = {
  mix: '믹스와 출력으로 이동',
  structure: '전체 구조 설계로 이동',
  notes: '마디 편집으로 이동',
  texture: '텍스처 설계로 이동',
  transition: '연결 설계로 이동',
  orchestra: '다중 악기 편곡으로 이동',
};

function barsLabel(start: number, end: number) {
  return (start === end ? start + 1 : start + 1 + '–' + (end + 1)) + '마디';
}

function location(song: Song, item: Finding) {
  const from = barPosition(song, item.start)!.idx;
  const to = barPosition(song, item.end)!.idx;
  const section = (idx: number) => idx + 1 + ' · ' + partLabel(song.parts[idx]);
  return from === to ? section(from) : section(from) + ' → ' + section(to);
}

export default function SongReview({
  editor,
  close,
  go,
}: {
  editor: Editor;
  close: () => void;
  go: (item: Finding) => void;
}) {
  const { song, transport, playing } = editor;
  const { stop, levels } = transport;
  const findings = useMemo(() => review(song, levels), [song, levels]);
  const [filter, setFilter] = useState<(typeof filters)[number]>('전체');
  const [index, setIndex] = useState(0);
  const [around, setAround] = useState(false);
  const [loop, setLoop] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const visible =
    filter === '전체' ? findings : findings.filter((item) => item.category === filter);
  const selected = visible[index];
  const checks = findings.filter((item) => item.severity === '확인').length;
  const bars = songBars(song);
  const { steps } = barGrid(song.meter);
  const start = Math.max(0, (selected?.start ?? 0) - Number(around));
  const end = Math.min(bars - 1, (selected?.end ?? bars - 1) + Number(around));
  const listening = playing === 'review-range';
  const current = listening && transport.step >= 0 ? Math.floor(transport.step / steps) : -1;
  useEffect(() => () => stop(), [stop]);

  function listen() {
    if (listening) return stop();
    void transport.start(
      song,
      {
        start: start * steps,
        end: (end + 1) * steps,
        loop,
        audition: true,
      },
      undefined,
      'review-range',
    );
  }

  return (
    <div className="sr-content">
      <div className="sr-summary">
        <span>
          {song.parts.length}개 구간 · {bars}마디 · {songDuration(song)}
        </span>
        <b>확인 {checks}건</b>
        <b>제안 {findings.length - checks}건</b>
      </div>
      <p className="sr-intro">
        곡을 바꾸기 전에 직접 들어 보세요. 의도한 반복이나 쉼은 그대로 두어도 좋아요.
      </p>
      {findings.length > 0 && (
        <div className="sr-filters" role="group" aria-label="점검 분야">
          {filters.map((category) => {
            const count =
              category === '전체'
                ? findings.length
                : findings.filter((item) => item.category === category).length;
            return (
              <button
                key={category}
                aria-pressed={filter === category}
                disabled={!count}
                onClick={() => {
                  stop();
                  setFilter(category);
                  setIndex(0);
                  if (list.current) list.current.scrollTop = 0;
                }}
              >
                {category} <span>{count}</span>
              </button>
            );
          })}
        </div>
      )}
      {selected ? (
        <div className="sr-results">
          <div className="sr-list" ref={list} role="group" aria-label="점검 목록">
            {visible.map((item, i) => (
              <button
                key={i}
                aria-pressed={i === index}
                onClick={() => {
                  stop();
                  setIndex(i);
                }}
              >
                <span>
                  <strong data-check={item.severity === '확인'}>{item.severity}</strong>
                  {item.category} · {barsLabel(item.start, item.end)}
                </span>
                <b>{item.title}</b>
              </button>
            ))}
          </div>
          <article className="sr-detail">
            <div aria-live="polite">
              <small>
                {location(song, selected)} · {barsLabel(selected.start, selected.end)}
              </small>
              <h3>{selected.title}</h3>
              <p>{selected.detail}</p>
              <div className="sr-advice">
                <Lightbulb size={16} />
                <p>{selected.advice}</p>
              </div>
            </div>
            <button
              className="secondary-button"
              onClick={() => {
                stop();
                go(selected);
              }}
            >
              {destinations[selected.target]} <ArrowRight size={15} />
            </button>
          </article>
        </div>
      ) : (
        <div className="sr-empty">
          <CircleCheck size={22} />
          현재 점검 기준에서 따로 확인할 항목이 없어요.
        </div>
      )}
      <div className="sr-player">
        <div className="sr-map" aria-hidden="true">
          {song.parts.map((part, i) => (
            <span
              key={i}
              style={{ flex: partBars(part) }}
              title={partLabel(part) + ' · ' + partRange(song, i)}
            />
          ))}
          <i
            style={{
              left: (start * 100) / bars + '%',
              width: ((end - start + 1) * 100) / bars + '%',
            }}
          />
          {current >= 0 && (
            <b style={{ left: (current * 100) / bars + '%', width: 100 / bars + '%' }} />
          )}
        </div>
        <div className="sr-controls">
          <button className="primary-button" onClick={listen} aria-pressed={listening}>
            {listening ? <Square size={14} /> : <Play size={14} />}
            {listening
              ? current >= 0
                ? current + 1 + '마디 · 정지'
                : '정지'
              : barsLabel(start, end) + ' 듣기'}
          </button>
          {selected && (selected.start > 0 || selected.end < bars - 1) && (
            <label>
              <input
                type="checkbox"
                checked={around}
                onChange={(e) => {
                  stop();
                  setAround(e.target.checked);
                }}
              />
              앞뒤 한 마디 포함
            </label>
          )}
          <label>
            <input
              type="checkbox"
              checked={loop}
              onChange={(e) => {
                stop();
                setLoop(e.target.checked);
              }}
            />
            반복 듣기
          </label>
          <button className="secondary-button" onClick={close}>
            점검 마치기
          </button>
        </div>
      </div>
    </div>
  );
}
