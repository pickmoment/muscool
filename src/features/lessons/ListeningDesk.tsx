import { useMemo, useState, useRef } from 'react';
import { Play, Square } from 'lucide-react';
import { sounds } from '../../audio/score';
import type { Transport } from '../../audio/useTransport';
import { remixSource, renderMix, mixPattern } from '../../music/remix';

const tracks = [
  {
    name: '멜로디',
    color: 'var(--accent)',
    cue: '미에서 출발해 라까지 올라가는 가락을 따라 불러 보세요.',
  },
  { name: '화음', color: 'var(--violet)', cue: '첫 마디의 C가 둘째 마디에서 Am으로 바뀌어요.' },
  { name: '베이스', color: 'var(--teal)', cue: '낮은 도에서 라로 옮겨 가는 소리를 따라가세요.' },
  { name: '드럼', color: 'var(--amber)', cue: '쿵과 짝이 번갈아 나올 때마다 발로 박을 짚어요.' },
];
const channels = [0, 1, 2, 9];

export function ListeningDesk({ transport }: { transport: Transport }) {
  const [selected, select] = useState(-1);
  const score = useMemo(remixSource, []);
  const current = useRef(score);
  const events = useMemo(() => Array.from({ length: 32 }, (_, i) => sounds(score, i)), [score]);
  const playing = transport.playingId === 'desk';
  const play = (index: number) => {
    if (playing && index === selected) {
      transport.stop();
      return;
    }
    select(index);
    current.current =
      index < 0
        ? score
        : renderMix(
            score,
            mixPattern((row) => row === index),
          );
    if (!playing)
      void transport.start(
        () => current.current,
        { start: 0, end: 32, loop: true },
        undefined,
        'desk',
      );
  };
  return (
    <section className="ac-desk" aria-label="두 마디 파트별 듣기">
      <div className="mc-line">
        <b>한 곡 속 네 가지 소리</b>
        <button onClick={() => play(-1)} aria-pressed={playing && selected === -1}>
          {playing && selected === -1 ? (
            <Square size={12} fill="currentColor" />
          ) : (
            <Play size={12} fill="currentColor" />
          )}
          {playing && selected === -1 ? '정지' : '함께 듣기'}
        </button>
      </div>
      {tracks.map((track, index) => {
        const on = playing && index === selected;
        return (
          <button
            key={track.name}
            aria-pressed={on}
            aria-label={track.name + (on ? ' 정지' : '만 듣기')}
            onClick={() => play(index)}
          >
            {on ? <Square size={10} fill="currentColor" /> : <Play size={10} fill="currentColor" />}
            {track.name}
            <svg
              viewBox="0 0 320 32"
              preserveAspectRatio="none"
              aria-hidden="true"
              opacity={playing && selected >= 0 && !on ? 0.3 : 1}
            >
              {Array.from({ length: 8 }, (_, i) => (
                <rect
                  key={i}
                  x={i * 40}
                  y="0"
                  width="38"
                  height="32"
                  rx="4"
                  fill="var(--ink)"
                  opacity={i === Math.floor(transport.step / 4) && playing ? 0.22 : 0.05}
                />
              ))}
              <line
                x1="159"
                x2="159"
                y2="32"
                stroke="var(--bar-line)"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
              {events.map((group, t) =>
                group
                  .filter((n) => n.channel === channels[index])
                  .map((n, j) => (
                    <rect
                      key={t + '-' + j}
                      x={t * 10 + 2}
                      y={
                        index === 0
                          ? 23 - (n.midi - 60) * 2.2
                          : index === 1
                            ? 22 - j * 8
                            : index === 2
                              ? 21 - (n.midi - 36) * 1.5
                              : n.drum === 'hat'
                                ? 5
                                : n.drum === 'snare'
                                  ? 14
                                  : 22
                      }
                      width={index === 3 ? 6 : Math.max(6, n.duration * 10 - 5)}
                      height={index === 1 ? 4 : 6}
                      rx="2"
                      fill={track.color}
                    />
                  )),
              )}
              {playing && transport.step >= 0 && (
                <rect x={transport.step * 10} width={2} height={32} fill="var(--ink)" />
              )}
            </svg>
          </button>
        );
      })}
      <p aria-live="polite">
        {tracks[selected]?.cue ?? '파트를 하나씩 눌러 듣고, 함께 들을 때도 찾아보세요.'}
      </p>
      <a className="ac-remix" href="#lessons/remix">
        8마디 분해하고 다시 쌓기 →
      </a>{' '}
    </section>
  );
}
