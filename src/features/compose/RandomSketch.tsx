import { useEffect, useMemo, useRef, useState } from 'react';
import { useLivePreview } from './useLivePreview';
import { Play, Square } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { hasAudibleMaterial } from '../../music/arrangement';
import {
  isTheme,
  maxSongBars,
  numberThemes,
  partBarSteps,
  partBars,
  partLabel,
  randomDirections,
  randomSong,
  randomTheme,
  songBars,
  songLength,
  type Part,
  type RandomSettings,
  type Song,
} from '../../music/song';
import { Modal } from '../../shared/Modal';
import { MelodyBarNotes } from './CompositionListening';

type Props = {
  transport: Transport;
  close: () => void;
  apply: (song: Song) => void;
  theme?: { song: Song; preferredSource: number; target?: number };
};
type Selection = RandomSettings & { source: number | null };

function MelodyFlow({ label, part, step }: { label: string; part: Part; step: number }) {
  const track = useRef<HTMLOListElement>(null);
  const size = partBarSteps(part);
  const activeBar = Math.floor(step / size);
  const bars = partBars(part);
  const active = activeBar >= 0 && activeBar < bars;

  useEffect(() => {
    const strip = track.current;
    const measure = strip?.children.item(activeBar);
    if (!strip || !(measure instanceof HTMLElement)) return;
    const left = measure.offsetLeft;
    const right = left + measure.offsetWidth;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (right > strip.scrollLeft + strip.clientWidth)
      strip.scrollLeft = right - strip.clientWidth;
  }, [activeBar]);

  return (
    <section className="mc-sketch-flow" aria-label={`${label} · ${bars}마디`} data-playing={active}>
      <div className="mc-sketch-flow-heading">
        <strong>{label}</strong>
        <span>{bars}마디</span>
        {active && <span className="mc-sketch-flow-status">{activeBar + 1}마디 재생 중</span>}
      </div>
      <ol className="mc-sketch-bars" aria-label={`${label}의 마디 흐름`} ref={track}>
        {Array.from({ length: bars }, (_, bar) => (
          <li
            className="mc-sketch-bar"
            key={bar}
            aria-current={bar === activeBar ? 'step' : undefined}
          >
            <span>{bar + 1}마디</span>
            <MelodyBarNotes part={part} bar={bar} />
            {bar === activeBar && (
              <i
                className="mc-sketch-playhead"
                aria-hidden="true"
                style={{ left: `${((step % size) / size) * 100}%` }}
              />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function RandomSketch({ transport, close, apply, theme }: Props) {
  const { stop, playingId } = transport;
  const replacing = theme?.target !== undefined;
  const target = theme?.target ?? theme?.song.parts.length ?? 0;
  const originalBars = replacing ? partBars(theme.song.parts[target]) : 0;
  const limit = theme ? maxSongBars - songBars(theme.song) + originalBars : maxSongBars;
  const namedParts = theme ? numberThemes(theme.song.parts) : [];
  const sources = namedParts.flatMap((part, i) =>
    isTheme(part) && i !== theme?.target ? [{ part, index: i }] : [],
  );
  const audibleSources = sources.filter(({ part }) => hasAudibleMaterial(part));
  const initialBasis =
    audibleSources.find(({ index }) => index === theme?.preferredSource) ?? audibleSources[0];
  const defaultBars =
    originalBars || Math.min(4, initialBasis ? partBars(initialBasis.part) : 4, limit);

  function generate({ source, bars, direction }: Selection) {
    return theme
      ? randomTheme(theme.song, source, { target: theme.target, bars, direction })
      : randomSong(Math.random, { bars, direction });
  }

  const [{ selection, candidate }, setSketch] = useState(() => {
    const selection: Selection = {
      source: initialBasis?.index ?? null,
      bars: defaultBars,
      direction: 'free',
    };
    return { selection, candidate: generate(selection) };
  });

  useEffect(() => () => stop(), [stop]);

  function change(changes: Partial<Selection> = {}, reroll = false) {
    const nextSelection = { ...selection, ...changes };
    let next = generate(nextSelection);
    if (reroll && next && candidate) {
      const previous = JSON.stringify(candidate.parts[target]);
      for (let retry = 0; retry < 3 && JSON.stringify(next.parts[target]) === previous; retry++) {
        next = generate(nextSelection) ?? next;
      }
    }
    setSketch({ selection: nextSelection, candidate: next });
  }

  const basis = selection.source === null ? undefined : theme?.song.parts[selection.source];
  const proposed = candidate?.parts[target];
  const joining = playingId === 'random-sketch-join';
  const playhead = joining || playingId === 'random-sketch' ? transport.step : -1;
  const basisSteps = joining ? (basis?.melody.length ?? 0) : 0;
  const single = useMemo(
    () => candidate && proposed && { ...candidate, parts: [proposed] },
    [candidate, proposed],
  );
  const joined = useMemo(
    () =>
      candidate &&
      proposed &&
      basis &&
      basis.volumes.melody > 0 &&
      basis.melody.some((note) => note !== null)
        ? { ...candidate, parts: [basis, proposed] }
        : null,
    [candidate, basis, proposed],
  );
  const preview = useLivePreview(transport, {
    'random-sketch': single && {
      score: single,
      range: { start: 0, end: songLength(single), loop: false },
    },
    'random-sketch-join': joined && {
      score: joined,
      range: { start: 0, end: songLength(joined), loop: false, solo: 'melody' },
    },
  });

  return (
    <Modal title={theme ? '무작위 주제 변주' : '무작위로 새 곡 만들기'} onClose={close}>
      <div className="mc-random-options">
        {theme && (
          <label className="mc-theme-source mc-random-basis">
            바탕 주제
            <select
              value={selection.source ?? ''}
              onChange={(event) => {
                const value = event.currentTarget.value;
                change({ source: value === '' ? null : Number(value) });
              }}
            >
              <option value="">없음</option>
              {sources.map(({ part, index }) => (
                <option key={index} value={index}>
                  {partLabel(part)} · {partBars(part)}마디
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="mc-theme-source">
          마디 수
          <select
            value={selection.bars}
            onChange={(event) => change({ bars: Number(event.currentTarget.value) })}
          >
            {Array.from({ length: limit }, (_, index) => index + 1).map((bars) => (
              <option key={bars} value={bars}>
                {bars}마디
              </option>
            ))}
          </select>
        </label>
        <label className="mc-theme-source">
          가락의 방향
          <select
            value={selection.direction}
            onChange={(event) =>
              change({ direction: event.currentTarget.value as Selection['direction'] })
            }
          >
            {(Object.keys(randomDirections) as Selection['direction'][]).map((direction) => (
              <option key={direction} value={direction}>
                {randomDirections[direction]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mc-sketch-flows">
        {basis && (
          <MelodyFlow label="바탕 주제" part={basis} step={playhead < basisSteps ? playhead : -1} />
        )}
        {proposed && (
          <MelodyFlow
            label="후보"
            part={proposed}
            step={playhead >= basisSteps ? playhead - basisSteps : -1}
          />
        )}
      </div>
      <div className="mc-chips" role="group" aria-label="후보 듣기">
        <button
          disabled={!candidate}
          aria-pressed={playingId === 'random-sketch'}
          onClick={() => preview('random-sketch')}
        >
          {playingId === 'random-sketch' ? <Square size={14} /> : <Play size={14} />}
          {playingId === 'random-sketch' ? '정지' : '후보 듣기'}
        </button>
        {joined && (
          <button
            disabled={!candidate}
            aria-pressed={playingId === 'random-sketch-join'}
            onClick={() => preview('random-sketch-join')}
          >
            {playingId === 'random-sketch-join' ? <Square size={14} /> : <Play size={14} />}
            {playingId === 'random-sketch-join' ? '이어 듣기 정지' : '바탕 주제와 이어 듣기'}
          </button>
        )}
      </div>
      <div className="modal-actions mc-theme-actions">
        <button className="secondary-button" onClick={close}>
          취소
        </button>
        <button className="secondary-button" onClick={() => change({}, true)}>
          다시 뽑기
        </button>
        <button
          className="primary-button"
          disabled={!candidate}
          onClick={() => candidate && apply(candidate)}
        >
          {replacing
            ? '이 후보로 주제 바꾸기'
            : theme
              ? '이 후보로 주제 추가'
              : '이 후보로 곡 만들기'}
        </button>
      </div>
    </Modal>
  );
}
