import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, CircleCheck, Lightbulb, Play, Square } from 'lucide-react';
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
import { review, reviewDraft, type Finding } from '../../music/songReview';
import type { Editor } from '../compose/Composer';
import { useLivePreview } from '../compose/useLivePreview';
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

function findingKey(item: Finding) {
  return JSON.stringify([item.category, item.target, item.start, item.end, item.title]);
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
  const { song, transport, playing, change, notify } = editor;
  const { stop, levels } = transport;
  const findings = useMemo(() => review(song, levels), [song, levels]);
  const [filter, setFilter] = useState<(typeof filters)[number]>('전체');
  const [selectedKey, setSelectedKey] = useState('');
  const [folded, setFolded] = useState<string[]>([]);
  const [around, setAround] = useState<boolean | null>(null);
  const [loop, setLoop] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const open = findings.filter((item) => !folded.includes(findingKey(item)));
  const visible = filter === '전체' ? open : open.filter((item) => item.category === filter);
  const selected = visible.find((item) => findingKey(item) === selectedKey) ?? visible[0];
  const draft = useMemo(() => (selected ? reviewDraft(song, selected) : null), [song, selected]);
  const checks = findings.filter((item) => item.severity === '확인').length;
  const foldedCount = findings.length - open.length;
  const bars = songBars(song);
  const { steps } = barGrid(song.meter);
  const context = around ?? !!draft;
  const start = Math.max(0, (selected?.start ?? 0) - Number(context));
  const end = Math.min(bars - 1, (selected?.end ?? bars - 1) + Number(context));
  const original = playing === 'review-range';
  const candidate = playing === 'review-candidate';
  const listening = original || candidate;
  const current = listening && transport.step >= 0 ? Math.floor(transport.step / steps) : -1;
  useEffect(() => () => stop(), [stop]);

  const range = { start: start * steps, end: (end + 1) * steps, loop, audition: true };
  const listen = useLivePreview(transport, {
    'review-range': { score: song, range },
    'review-candidate': draft ? { score: draft, range } : null,
  });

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
      {(open.length > 0 || foldedCount > 0) && (
        <div className="sr-filters" role="group" aria-label="점검 분야">
          {filters.map((category) => {
            const count =
              category === '전체'
                ? open.length
                : open.filter((item) => item.category === category).length;
            return (
              <button
                key={category}
                aria-pressed={filter === category}
                disabled={!count}
                onClick={() => {
                  if (listening) stop();
                  setFilter(category);
                  setSelectedKey('');
                  setAround(null);
                  if (list.current) list.current.scrollTop = 0;
                }}
              >
                {category} <span>{count}</span>
              </button>
            );
          })}
          {foldedCount > 0 && (
            <button onClick={() => setFolded([])}>접은 제안 {foldedCount}개 펼치기</button>
          )}
        </div>
      )}
      {selected ? (
        <div className="sr-results">
          <div className="sr-list" ref={list} role="group" aria-label="점검 목록">
            {visible.map((item) => (
              <button
                key={findingKey(item)}
                aria-pressed={item === selected}
                onClick={() => {
                  if (listening) stop();
                  setSelectedKey(findingKey(item));
                  setAround(null);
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
            <div className="sr-actions">
              {draft && (
                <button
                  className="primary-button"
                  onClick={() => {
                    stop();
                    const position = barPosition(song, selected.drumRestBar!)!;
                    change(draft, position.idx, position.bar);
                    notify(
                      `${selected.drumRestBar! + 1}마디의 드럼만 쉬도록 적용했어요. 되돌리기로 원본을 다시 불러올 수 있어요.`,
                    );
                  }}
                >
                  <Check size={15} />
                  {selected.drumRestBar! + 1}마디 드럼만 쉬기 적용
                </button>
              )}
              <button
                className="secondary-button"
                onClick={() => {
                  stop();
                  go(selected);
                }}
              >
                {destinations[selected.target]} <ArrowRight size={15} />
              </button>
              {selected.severity === '제안' && (
                <button
                  className="secondary-button"
                  onClick={() => {
                    if (listening) stop();
                    setFolded([...folded, findingKey(selected)]);
                    setSelectedKey('');
                    setAround(null);
                    if (visible.length === 1) setFilter('전체');
                    if (selected.repeat) notify('이 반복을 유지했어요.');
                  }}
                >
                  {selected.repeat ? '이 반복은 유지' : '제안 접기'}
                </button>
              )}
            </div>
          </article>
        </div>
      ) : (
        <div className="sr-empty">
          <CircleCheck size={22} />
          {foldedCount
            ? '남은 점검 항목이 없어요.'
            : '현재 점검 기준에서 따로 확인할 항목이 없어요.'}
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
          <button
            className="primary-button"
            onClick={() => listen('review-range')}
            aria-pressed={original}
          >
            {original ? <Square size={14} /> : <Play size={14} />}
            {draft
              ? original
                ? '원본 정지'
                : '원본 듣기'
              : original
                ? current >= 0
                  ? current + 1 + '마디 · 정지'
                  : '정지'
                : barsLabel(start, end) + ' 듣기'}
          </button>
          {draft && (
            <button
              className="secondary-button sr-candidate"
              onClick={() => listen('review-candidate')}
              aria-pressed={candidate}
            >
              {candidate ? <Square size={14} /> : <Play size={14} />}
              {candidate ? '수정안 정지' : '수정안 듣기'}
            </button>
          )}
          {selected && (selected.start > 0 || selected.end < bars - 1) && (
            <label>
              <input
                type="checkbox"
                checked={context}
                onChange={(e) => setAround(e.target.checked)}
              />
              앞뒤 한 마디 포함
            </label>
          )}
          <label>
            <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
            반복 듣기
          </label>
          <button className="secondary-button sr-close" onClick={close}>
            점검 마치기
          </button>
        </div>
      </div>
    </div>
  );
}
