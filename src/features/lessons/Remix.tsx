import './remix.css';
import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Undo2, Headphones } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { sounds, type Sound } from '../../audio/score';
import { CHORDS } from '../../music/chords';
import { solfege } from '../../music/pitches';
import {
  eightBars,
  mixPattern,
  remixSource,
  renderMix,
  remixWork,
  stems,
  type Mix,
} from '../../music/remix';
import type { Work } from '../../storage/database';
import { LivePlayer, useLivePlayer } from './LivePlayer';
import { useLessonSession } from './useLessonSession';
import './remix.css';

const topics = [
  {
    title: '리듬',
    lesson: 'syncopation',
    ask: '같은 걸음인데 왜 후렴이 더 바쁠까요?',
    hint: '1마디와 5마디에서 칫 사이의 간격을 비교해요. 발은 같은 빠르기로 짚어 보세요.',
    action: '드럼과 베이스만',
    pattern: (r: number) => r >= 2,
  },
  {
    title: '선율',
    lesson: 'contour',
    ask: '후렴이 어디까지 올라가나요?',
    hint: '1마디와 5마디의 가장 높은 음을 따라 불러 보세요. 음이 높아질수록 그림 속 점도 올라가요.',
    action: '가락만 남기기',
    pattern: (r: number) => r === 0,
  },
  {
    title: '화성',
    lesson: 'chord-progression',
    ask: '같은 네 화음도 순서가 바뀌면 어떨까요?',
    hint: '2·3마디의 Am과 F가 후렴에서는 자리를 바꿔요. 베이스를 껐다 켜며 가장 낮은 음을 따라가세요.',
    action: '화음과 베이스만',
    pattern: (r: number) => r === 1 || r === 2,
  },
  {
    title: '구조',
    lesson: 'sections',
    ask: '후렴이 시작되는 순간을 더 또렷하게 만들려면?',
    hint: '4마디에서 한 파트만 남기고 5마디에 모두 불러 보세요. 앞뒤의 소리 수가 바뀌는 순간을 느껴 보세요.',
    action: '후렴 직전 비우기',
    pattern: (r: number, b: number) => b !== 3 || r === 0,
  },
  {
    title: '편곡',
    lesson: 'part-roles',
    ask: '어떤 순서로 악기가 들어오면 좋을까요?',
    hint: '한 파트로 시작해 한 마디씩 쌓아 보세요. 마지막 마디에는 기억에 남기고 싶은 소리만 남겨요.',
    action: '한 겹씩 쌓기',
    pattern: (r: number, b: number) => (b === 7 ? r === 0 : r <= b),
  },
];
const colors = ['var(--accent)', 'var(--violet)', 'var(--teal)', 'var(--amber)'];
function mini(events: Sound[][], row: number) {
  return (
    <svg viewBox="0 0 64 32" preserveAspectRatio="none" aria-hidden="true">
      {events.map((group, i) =>
        group
          .filter((n) => n.channel === stems[row].channel)
          .map((n, j) => (
            <rect
              key={i + '-' + j}
              rx={1.6}
              x={i * 4 + 1}
              y={
                row === 0
                  ? 26 - (n.midi - 60) * 1.9
                  : row === 3
                    ? n.drum === 'hat'
                      ? 3
                      : n.drum === 'snare'
                        ? 13
                        : 23
                    : row === 2
                      ? 22 - (n.midi - 36) * 1.5
                      : 22 - j * 9
              }
              width={row === 3 ? 5 : Math.max(4, n.duration * 4 - 2)}
              height={5}
              fill="currentColor"
            />
          )),
      )}
    </svg>
  );
}
export default function Remix({
  transport,
  save,
}: {
  transport: Transport;
  save: (w: Work) => void;
}) {
  const session = useLessonSession(transport);
  const original = useMemo(remixSource, []);
  const events = useMemo(
    () => eightBars.map((b) => Array.from({ length: 16 }, (_, i) => sounds(original, b * 16 + i))),
    [original],
  );
  const visuals = useMemo(
    () => stems.map((_, r) => events.map((group) => mini(group, r))),
    [events],
  );
  const [history, setHistory] = useState<Mix[]>(() => [mixPattern()]);
  const mix = history.at(-1)!;
  const [topic, pick] = useState(0);
  const focus = topics[topic];
  const [selected, inspect] = useState(0);
  const [scope, setScope] = useState(8);
  const song = useMemo(() => renderMix(original, mix), [original, mix]);
  const start = Math.floor(selected / scope) * scope * 16;
  const range = { start, end: start + scope * 16 };
  const player = useLivePlayer({
    id: 'remix',
    session,
    tracks: {
      before: { ...range, score: original, label: '원곡' },
      after: { ...range, score: song, label: '내 편곡' },
    },
  });
  const update = (pattern: Mix) => {
    player.choose('after');
    if (!pattern.every((row, r) => row.every((v, b) => mix[r][b] === v)))
      setHistory([...history.slice(-39), pattern]);
  };
  const step = player.playing ? transport.step : -1;
  const active = Math.floor(step / 16);
  const part = original.parts[Math.floor(selected / 4)];
  const chord = part.harmony.chords[selected % 4]!;
  const notes = events[selected].flat();
  const enabled = mix.map((row) => row[selected]);
  const describe = [
    enabled[3]
      ? ['kick', 'snare', 'hat']
          .map(
            (id, i) =>
              ['쿵', '짝', '칫'][i] + ' ' + notes.filter((n) => n.drum === id).length + '번',
          )
          .join(' · ')
      : '드럼이 쉬어요. 발로 네 박을 짚어 보세요.',
    enabled[0]
      ? notes
          .filter((n) => n.channel === 0)
          .map((n) => solfege[n.midi % 12] + (n.midi >= 72 ? '↑' : ''))
          .join(' → ')
      : '멜로디가 쉬어요. 빈 자리에 어울리는 가락을 흥얼거려 보세요.',
    (enabled[1] ? chord + ' · ' + CHORDS[chord].tones.join(' ') : '화음 쉼') +
      ' / ' +
      (enabled[2] ? '베이스 ' + solfege[CHORDS[chord].root % 12] : '베이스 쉼'),
    part.role +
      '의 ' +
      ((selected % 4) + 1) +
      '번째 마디 · ' +
      enabled.filter(Boolean).length +
      '개 파트' +
      (selected < 7
        ? ' → 다음 마디 ' + mix.filter((row) => row[selected + 1]).length + '개'
        : ' → 곡의 끝'),
    stems
      .filter((_, i) => enabled[i])
      .map((s) => s.name)
      .join(' + ') || '모두 쉬어요. 한 파트를 골라 보세요.',
  ][topic];
  return (
    <div className="academy remix">
      <div className="mc-head">
        <div className="mc-line">
          <a className="mc-icon" href="#lessons" aria-label="배우기로 돌아가기">
            <ArrowLeft size={18} />
          </a>
          <h1>8마디 분해하고 다시 쌓기</h1>
        </div>
        <small>
          {original.name} · {song.bpm} BPM
        </small>
      </div>
      <section className="mc-panel">
        <div className="mc-stages" role="group" aria-label="탐구할 요소">
          {topics.map((item, i) => (
            <button key={item.title} onClick={() => pick(i)} aria-pressed={topic === i}>
              {item.title}
            </button>
          ))}
        </div>
        <div className="mc-line">
          <h2>{focus.ask}</h2>
          <button className="mc-btn" onClick={() => update(mixPattern(focus.pattern))}>
            {focus.action}
          </button>
        </div>
        <p>{focus.hint}</p>
        <LivePlayer player={player} step={step}>
          <select aria-label="재생 구간" value={scope} onChange={(e) => setScope(+e.target.value)}>
            <option value={8}>8마디 전체</option>
            <option value={4}>{part.role} 4마디</option>
            <option value={1}>{selected + 1}마디만</option>
          </select>
        </LivePlayer>
        {session.message && <p role="status">{session.message}</p>}
        <div className="remix-board">
          <div className="remix-grid">
            <small>내 편곡</small>
            <b>주제</b>
            <b>후렴</b>
            <small>마디</small>
            {eightBars.map((b) => (
              <button
                key={b}
                aria-label={b + 1 + '마디 살펴보기'}
                aria-pressed={selected === b}
                aria-current={active === b ? 'step' : undefined}
                onClick={() => inspect(b)}
              >
                {b + 1}
              </button>
            ))}
            {stems.map((stem, r) => (
              <div className="remix-track" key={stem.name} style={{ color: colors[r] }}>
                <div>
                  <button
                    aria-label={stem.name + ' 전체 켜기 또는 끄기'}
                    aria-pressed={
                      mix[r].every(Boolean) ? true : mix[r].some(Boolean) ? 'mixed' : false
                    }
                    onClick={() =>
                      update(mixPattern((i, b) => (r === i ? !mix[r].every(Boolean) : mix[i][b])))
                    }
                  >
                    {stem.name}
                  </button>
                  <button
                    aria-label={stem.name + '만 남기기'}
                    title={stem.name + '만 남기기'}
                    onClick={() => update(mixPattern((i) => i === r))}
                  >
                    <Headphones size={14} />
                  </button>
                </div>
                {eightBars.map((b) => (
                  <button
                    className="remix-cell"
                    key={b}
                    aria-label={b + 1 + '마디 ' + stem.name}
                    aria-pressed={mix[r][b]}
                    aria-current={active === b ? 'step' : undefined}
                    onClick={() => {
                      inspect(b);
                      update(mixPattern((i, j) => (i === r && j === b ? !mix[r][b] : mix[i][j])));
                    }}
                  >
                    {visuals[r][b]}
                    {active === b && <i style={{ left: (step % 16) * 6.25 + '%' }} />}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="remix-readout">
            <b>
              {selected + 1}마디 · {focus.title}
            </b>{' '}
            {describe}
          </div>
        </div>
        <p>
          숫자로 마디를 살펴보고 칸을 눌러 소리를 빼거나 더해요. 이름은 한 줄 전체를 바꾸고,
          헤드폰은 그 파트만 남겨요.
        </p>
        <div className="mc-line">
          <div className="mc-line">
            <button
              className="mc-btn"
              disabled={history.length === 1}
              onClick={() => {
                player.choose('after');
                setHistory(history.slice(0, -1));
              }}
            >
              <Undo2 size={15} />
              되돌리기
            </button>
            <button className="mc-btn" onClick={() => update(mixPattern(() => false))}>
              모두 비우기
            </button>
            <button className="mc-btn" onClick={() => update(mixPattern())}>
              원곡으로 복원
            </button>
          </div>
          <a className="mc-link" href={'#lessons/' + focus.lesson}>
            {focus.title} 미션 보기 <ArrowRight size={15} />
          </a>
        </div>
        <div className="mc-bottom">
          <small>화면을 떠나기 전에 편곡을 별도 곡으로 저장할 수 있어요.</small>
          <button
            className="mc-primary"
            disabled={!mix.some((row) => row.some(Boolean))}
            onClick={() => {
              const work = remixWork(song);
              save(work);
              location.hash = 'edit/' + work.song.id;
            }}
          >
            저장하고 작곡하기 <ArrowRight size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}
