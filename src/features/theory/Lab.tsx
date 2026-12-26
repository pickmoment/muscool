import { useState } from 'react';
import { Minus, Plus, RotateCcw, Undo2 } from 'lucide-react';
import type { Example } from '../../content/theory/types';
import { pitchName, solfege } from '../../music/pitches';
import type { Transport } from '../../audio/useTransport';
import { channels, instrument, normalize, pitches, rows, sounds } from './score';

export const noteName = (midi: number) => solfege[midi % 12] + ' ' + pitchName(midi);
const tokenLabel = (token: string) =>
  token === '-'
    ? '쉼'
    : token === '_'
      ? '연장'
      : (token.startsWith('!') ? '› ' : '') +
        pitches(token)
          .map((n) => solfege[n % 12])
          .join('·');

function Keyboard({ notes, play }: { notes: number[]; play: (n: number) => void }) {
  const [base, shift] = useState(
    Math.min(72, Math.max(36, Math.floor((notes[0] ?? 60) / 12) * 12)),
  );
  const keys = Array.from({ length: 25 }, (_, i) => base + i);
  let whites = 0;
  return (
    <div className="th-keys">
      <button aria-label="한 옥타브 아래" disabled={base === 36} onClick={() => shift(base - 12)}>
        −
      </button>
      <div>
        {keys.map((n) => {
          const black = [1, 3, 6, 8, 10].includes(n % 12);
          const x = whites - (black ? 0.34 : 0);
          if (!black) whites++;
          return (
            <button
              title={noteName(n)}
              key={n}
              aria-label={noteName(n)}
              aria-pressed={notes.includes(n)}
              className={black ? 'black' : ''}
              onClick={() => play(n)}
              style={{ left: (x * 100) / 15 + '%' }}
            >
              {!black && (n % 12 === 0 ? pitchName(n) : solfege[n % 12])}
            </button>
          );
        })}
      </div>
      <button aria-label="한 옥타브 위" disabled={base === 72} onClick={() => shift(base + 12)}>
        +
      </button>
    </div>
  );
}
export function Roll({ ex, at }: { ex: Example; at: number }) {
  const lines = rows(ex);
  const values = lines.flatMap((line) => line.flatMap(pitches));
  const min = Math.min(60, ...values) - 1;
  const max = Math.max(67, ...values) + 1;
  const count = Math.max(...lines.map((line) => line.length));
  const w = 320 / count;
  const y = (n: number) => 55 - ((n - min) * 48) / (max - min);
  return (
    <svg viewBox="0 0 320 62" aria-hidden="true" className="th-roll" preserveAspectRatio="none">
      {[10, 24, 38, 52].map((p) => (
        <path key={p} d={'M0 ' + p + 'H320'} stroke="var(--line)" />
      ))}
      {lines.map((line, v) =>
        line.map((t, i) => {
          let len = 1;
          while (line[i + len] === '_') len++;
          return pitches(t).map((n) => (
            <rect
              key={n}
              x={w * i + 1}
              y={y(n) - 2}
              width={w * len - 2}
              height={t.startsWith('!') ? 6 : 3.7}
              rx="1.6"
              fill={v ? 'var(--violet)' : 'currentColor'}
            />
          ));
        }),
      )}
      {at >= 0 && <rect x={at * w} width={w} height="62" fill="currentColor" opacity=".25" />}
    </svg>
  );
}

// Treble staff for the introductory reading demonstrations. Horizontal spacing follows time.
export function Staff({ line, at }: { line: string[]; at: number }) {
  const pos = (n: number) =>
    7 * (Math.floor(n / 12) - 5) + [0, 0, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6][n % 12];
  const w = 65 + line.length * 42;
  return (
    <div className="th-staff">
      <svg
        viewBox={'0 0 ' + w + ' 114'}
        width={w}
        role="img"
        aria-label={'높은음자리표 음높이 · ' + line.map(tokenLabel).join(', ')}
      >
        {[0, 1, 2, 3, 4].map((k) => (
          <path key={k} stroke="var(--soft)" d={'M4 ' + (30 + k * 10) + 'H' + w} />
        ))}
        <text x="7" y="76" fontSize="61" fill="currentColor" fontFamily="Segoe UI Symbol, serif">
          𝄞
        </text>
        {line.map((t, i) =>
          pitches(t).map((n) => {
            const x = 64 + 42 * i,
              d = pos(n),
              y = 80 - 5 * d;
            return (
              <g key={n} fill={at === i ? 'var(--accent)' : 'currentColor'}>
                {Array.from(
                  { length: Math.max(0, 1 - Math.ceil(d / 2), Math.floor(d / 2) - 5) },
                  (_, j) => (
                    <rect
                      key={j}
                      x={x - 10}
                      y={d < 2 ? 80 + j * 10 : 20 - j * 10}
                      width="20"
                      height="1"
                    />
                  ),
                )}
                {solfege[n % 12].length > 1 && (
                  <text x={x - 18} y={y + 4}>
                    {solfege[n % 12].slice(1)}
                  </text>
                )}
                <ellipse
                  cx={x}
                  cy={y}
                  rx="6"
                  ry="4.5"
                  transform={'rotate(-20 ' + x + ' ' + y + ')'}
                />
                <text x={x} y="105" textAnchor="middle" fontSize="12">
                  {solfege[n % 12]}
                </text>
              </g>
            );
          }),
        )}
      </svg>
    </div>
  );
}

export function Lab({
  original,
  draft,
  setDraft,
  transport,
  at,
}: {
  original: Example;
  draft: Example;
  setDraft: (ex: Example) => void;
  transport: Transport;
  at: number;
}) {
  const [history, store] = useState<Example[]>([]);
  const [[v, i], focus] = useState([0, 0]);
  const lines = rows(draft);
  const line = lines[v] ?? lines[0];
  const index = Math.min(i, line.length - 1);
  const token = line[index];
  const notes = pitches(token);
  const [adding, add] = useState(false);
  const preview = (n: number) => transport.preview(n, instrument(draft, v));
  function change(next: Example) {
    store([...history.slice(-29), draft]);
    setDraft(next);
  }
  function write(t: string) {
    line[index] = t;
    if (channels(lines) > 5) return;
    change({ ...draft, score: lines.map(normalize).join(' | ') });
  }
  function replace(next: number[]) {
    write(
      next.length ? (token.startsWith('!') ? '!' : '') + next.sort((a, b) => a - b).join('+') : '-',
    );
  }
  function modify(n: number, delta: number) {
    replace(notes.map((p) => (p === n ? n + delta : p)));
    preview(n + delta);
  }
  const canAdd =
    channels(
      lines.map((l) =>
        l === line
          ? [
              ...l,
              Array(notes.length + 1)
                .fill(60)
                .join('+'),
            ]
          : l,
      ),
    ) <= 5;
  const updateLines = () => change({ ...draft, score: lines.map(normalize).join(' | ') });
  return (
    <div className="th-lab">
      <div className="th-flex">
        <label>
          빠르기 {draft.bpm ?? 96} BPM{' '}
          <input
            type="range"
            min={50}
            max={180}
            value={draft.bpm ?? 96}
            onChange={(e) => change({ ...draft, bpm: +e.target.value })}
          />
        </label>
        <label>
          한 박{' '}
          <select
            value={draft.division ?? 1}
            onChange={(e) => change({ ...draft, division: +e.target.value })}
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}칸
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={!history.length}
          onClick={() => {
            focus([0, 0]);
            setDraft(history.at(-1)!);
            store(history.slice(0, -1));
          }}
        >
          <Undo2 size={15} />
          되돌리기
        </button>
        <button
          onClick={() => {
            focus([0, 0]);
            change(original);
          }}
        >
          <RotateCcw size={14} />
          B로 초기화
        </button>
      </div>
      {lines.map((l, j) => (
        <div key={j} className="th-track">
          <div className="th-flex">
            <b>{j + 1}성부</b>
            <select
              aria-label={j + 1 + '성부 음색'}
              value={j ? (draft.second ?? 'strings') : (draft.sound ?? 'piano')}
              onChange={(e) => change({ ...draft, [j ? 'second' : 'sound']: e.target.value })}
            >
              {Object.entries(sounds).map(([id, name]) => (
                <option value={id} key={id}>
                  {name}
                </option>
              ))}
            </select>
            <button
              disabled={l.length >= 32}
              onClick={() => {
                l.push('-');
                focus([j, l.length - 1]);
                updateLines();
              }}
            >
              + 칸
            </button>
            <button
              disabled={l.length === 1}
              onClick={() => {
                l.pop();
                focus([j, l.length - 1]);
                updateLines();
              }}
            >
              끝 칸 삭제
            </button>
          </div>
          <div className="th-cells">
            {l.map((t, k) => (
              <button
                key={k}
                className={at === k ? 'playing' : ''}
                aria-pressed={v === j && index === k}
                onClick={() => {
                  focus([j, k]);
                  add(false);
                  pitches(t).forEach((n) => transport.preview(n, instrument(draft, j)));
                }}
              >
                <small>{k + 1}</small>
                {tokenLabel(t)}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="th-flex">
        {lines.length === 1 && channels(lines) < 5 && (
          <button
            onClick={() => {
              lines.push(line.map(() => '-'));
              focus([1, 0]);
              updateLines();
            }}
          >
            + 둘째 성부
          </button>
        )}
        <b>
          {v + 1}성부 · {index + 1}칸
        </b>
        <button aria-pressed={token === '-'} onClick={() => write('-')}>
          쉼
        </button>
        <button
          disabled={!index || line[index - 1] === '-'}
          aria-pressed={token === '_'}
          onClick={() => write('_')}
        >
          앞 음 연장
        </button>
        <button
          disabled={!notes.length}
          aria-pressed={token.startsWith('!')}
          onClick={() => write(token.startsWith('!') ? token.slice(1) : '!' + token)}
        >
          악센트
        </button>
      </div>
      <div className="th-flex">
        {notes.map((n) => (
          <div className="th-tone" key={n}>
            <button
              aria-label={noteName(n) + ' 반음 아래'}
              disabled={n === 36 || notes.includes(n - 1)}
              onClick={() => modify(n, -1)}
            >
              <Minus size={15} />
            </button>
            <button onClick={() => preview(n)}>{noteName(n)}</button>
            <button
              aria-label={noteName(n) + ' 반음 위'}
              disabled={n === 96 || notes.includes(n + 1)}
              onClick={() => modify(n, 1)}
            >
              <Plus size={15} />
            </button>
            <button
              aria-label={noteName(n) + ' 삭제'}
              onClick={() => replace(notes.filter((p) => p !== n))}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="th-flex">
        <button aria-pressed={!adding} onClick={() => add(false)}>
          건반으로 교체
        </button>
        <button aria-pressed={adding} onClick={() => add(true)}>
          음 추가
        </button>
        <small>
          {adding && !canAdd
            ? '모든 성부를 합쳐 다섯 음까지 쌓을 수 있어요.'
            : adding
              ? '누른 음을 이 칸에 더해요.'
              : '누른 음으로 이 칸 전체를 바꿔요.'}
        </small>
      </div>
      <Keyboard
        key={v + '-' + index}
        notes={notes}
        play={(n) => {
          if (!adding) replace([n]);
          else if (canAdd && !notes.includes(n)) replace([...notes, n]);
          preview(n);
        }}
      />
    </div>
  );
}
