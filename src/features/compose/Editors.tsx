import { useRef, useState, type ReactNode } from 'react';
import { Check, Play, Square, ChevronDown } from 'lucide-react';
import { NOTE_NAMES, NOTE_ROWS } from '../../music/model';
import type { DrumId } from '../../music/model';
import { CHORDS } from '../../music/chords';
import type { ChordId } from '../../music/chords';
import {
  changePitch,
  drumNames,
  endingPitch,
  grooves,
  isSimple,
  lastNote,
  progressions,
  repeatPhrase,
  rhythms,
  setBeat,
} from '../../music/song';
import type { Editor } from './Composer';
import Hum from './Hum';

export function BarPicker({ bar, selectBar }: Pick<Editor, 'bar' | 'selectBar'>) {
  return (
    <div className="mc-chips">
      {[0, 1, 2, 3].map((i) => (
        <button key={i} onClick={() => selectBar(i)} aria-pressed={bar === i}>
          {i + 1}마디
        </button>
      ))}
    </div>
  );
}
function Listen({
  id,
  on,
  label,
  play,
}: {
  id: string;
  on: string;
  label: string;
  play: () => void;
}) {
  return (
    <button className="mc-btn" onClick={play}>
      {on === id ? (
        <Square size={13} fill="currentColor" />
      ) : (
        <Play size={13} fill="currentColor" />
      )}
      {on === id ? '정지' : label}
    </button>
  );
}
type NoteEditor = Pick<
  Editor,
  | 'song'
  | 'part'
  | 'edit'
  | 'bar'
  | 'free'
  | 'selectBar'
  | 'play'
  | 'playing'
  | 'offset'
  | 'transport'
>;
export function Melody(props: NoteEditor) {
  const { part, edit, bar, free, selectBar, play, playing, offset, transport } = props;
  const [detail, setDetail] = useState(!isSimple(part)),
    [selected, setSelected] = useState(0);
  const simple = !free && !detail && isSimple(part);
  const start = simple ? 0 : bar * 16;
  const which = selected + start;
  const pick = (i: number, n: number) => {
    const add = part.melody[i] !== n;
    setSelected(i - start);
    edit((p) => changePitch(p, i, add ? n : null, simple));
    if (add) transport.preview(n, part.instrument);
  };
  const end = lastNote(part, 0),
    ending = endingPitch(part);
  const active = transport.step - offset;
  const names = (n: number) => (n === 72 ? '높은 도' : NOTE_NAMES[n]);
  const rows = simple
    ? NOTE_ROWS.filter((n) => [60, 64, 67].includes(n) || part.melody.includes(n))
    : NOTE_ROWS;
  const cols = simple ? 4 : 16;
  return (
    <>
      <div className="mc-line">
        <h2>{simple ? '내 멜로디 만들기' : '멜로디 편집'}</h2>
        <Listen
          id="bar"
          label="한 마디 듣기"
          on={playing}
          play={() => play('bar', undefined, offset + start, offset + start + 16)}
        />
      </div>
      {!free && (
        <p>
          {simple
            ? '높은 칸일수록 높은 소리가 나요. 켜진 칸을 다시 누르면 쉬어요.'
            : '한 마디를 16칸으로 나눴어요. 한 칸씩 눌러 넣고 각 마디를 따로 바꿔보세요.'}
        </p>
      )}
      {!simple && <BarPicker {...props} />}
      <GridScroll fine={!simple}>
        <div
          className={'mc-grid ' + (simple ? 'simple' : 'fine')}
          role="group"
          aria-label="멜로디 음표 편집"
        >
          <span />
          {Array.from({ length: cols }, (_, i) => (
            <span key={i}>{simple ? i + 1 : i % 4 === 0 ? i / 4 + 1 : '·'}</span>
          ))}
          {rows.map((n) => (
            <div className="mc-row" key={n}>
              <button
                className="mc-key"
                aria-label={names(n) + ' 미리 듣기'}
                onClick={() => transport.preview(n, part.instrument)}
              >
                {n === 72 ? '도↑' : NOTE_NAMES[n]}
              </button>
              {Array.from({ length: cols }, (_, k) => {
                const i = start + k * (simple ? 4 : 1),
                  on = part.melody[i] === n;
                const now =
                  active >= 0 &&
                  active < 64 &&
                  (simple ? Math.floor((active % 16) / 4) === k : active === i);
                const hearingEnding =
                  simple && now && active >= 48 && part.melody[i + 48] !== part.melody[i];
                const sounding = hearingEnding && part.melody[i + 48] === n;
                return (
                  <button
                    className={
                      'mc-cell ' +
                      (sounding ? 'ending-note ' : '') +
                      (hearingEnding && on ? 'ending-rest ' : '') +
                      (now ? 'now ' : '') +
                      (!simple && i === which && on ? 'selected' : '')
                    }
                    key={k}
                    aria-pressed={on}
                    aria-label={
                      simple
                        ? k + 1 + '박 ' + names(n)
                        : bar + 1 + '마디 ' + (k + 1) + '번째 칸 ' + names(n)
                    }
                    onClick={() => pick(i, n)}
                  >
                    {(on || sounding) && (
                      <i
                        style={
                          simple
                            ? undefined
                            : {
                                width: Math.min(88, part.lengths[i] * 12 + 15) + '%',
                                opacity: 0.45 + part.strengths[i] / 230,
                              }
                        }
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </GridScroll>
      {simple ? (
        <>
          <div className="mc-line">
            <h3>마지막은 어떻게 끝낼까요?</h3>
            <small>네 번째 마디</small>
          </div>
          {end < 0 ? (
            <p>먼저 위에 한 음을 놓아보세요.</p>
          ) : (
            <>
              <div className="mc-chips mc-end">
                {[
                  null,
                  ...[...new Set([ending, 60, 64, 67])]
                    .filter((n) => n !== null && n !== part.melody[end])
                    .sort((a, b) => Number(a) - Number(b)),
                ].map((n) => (
                  <button
                    key={n ?? 'same'}
                    aria-pressed={ending === n}
                    onClick={() => edit((p) => repeatPhrase(p, 0, n), 3)}
                  >
                    {ending === n ? <Check size={15} /> : <Play size={13} />}
                    {n === null ? '그대로' : names(n) + '로 끝내기'}
                  </button>
                ))}
              </div>
              <p className="mc-hint">
                {ending === null
                  ? '같은 가락을 네 번 반복해요. 이렇게 반복하는 짧은 가락을 동기라고 해요.'
                  : ending === 60 && part.harmony.chords[3] === 'C'
                    ? '도 화음 위에서 도로 끝나면 제자리로 돌아온 느낌이 날 수 있어요.'
                    : '앞의 세 마디와 끝음만 달라요. 한 번 더 이어질 것 같나요, 여기서 끝내고 싶나요?'}
              </p>
            </>
          )}
        </>
      ) : (
        <>
          <div className="mc-line">
            <label className="mc-inline">
              편집할 음
              <select value={which} onChange={(e) => setSelected(+e.target.value - start)}>
                {Array.from({ length: 16 }, (_, k) => (
                  <option value={start + k} key={k}>
                    {k + 1}칸 ·{' '}
                    {part.melody[start + k] === null ? '쉼' : names(part.melody[start + k]!)}
                  </option>
                ))}
              </select>
            </label>
            <button className="mc-link" onClick={() => edit((p) => repeatPhrase(p, bar))}>
              이 멜로디를 네 마디에 복사
            </button>
          </div>
          {part.melody[which] !== null && (
            <>
              <label className="mc-slider">
                음 길이
                <input
                  type="range"
                  min={1}
                  max={16}
                  value={part.lengths[which]}
                  onChange={(e) => edit((p) => (p.lengths[which] = +e.target.value))}
                />
                <b>{part.lengths[which]}칸</b>
              </label>
              <label className="mc-slider">
                음 세기
                <input
                  type="range"
                  min="1"
                  max="127"
                  value={part.strengths[which]}
                  onChange={(e) => edit((p) => (p.strengths[which] = +e.target.value))}
                />
                <b>{part.strengths[which]}</b>
              </label>
              <small>다음 음이나 구간 끝에서 소리가 끊겨요.</small>
            </>
          )}
          <button
            className="mc-link"
            onClick={() => edit((p) => p.melody.fill(null, start, start + 16))}
          >
            이 마디 멜로디 비우기
          </button>
        </>
      )}
      <div className="mc-line mc-subtools">
        {!free && (simple || isSimple(part)) && (
          <button
            className="mc-link"
            onClick={() => {
              selectBar(0);
              setDetail(simple);
              setSelected(0);
            }}
          >
            {simple ? '마디별로 자세히 편집' : '한 마디 반복으로 돌아가기'}{' '}
            <ChevronDown size={14} />
          </button>
        )}
        <Hum {...props} simple={simple} />
      </div>
    </>
  );
}
export function Backing(props: Editor) {
  const { part, edit, bar, free, play, playing, offset, transport } = props;
  const ids = Object.keys(drumNames) as DrumId[];
  return (
    <>
      <div className="mc-line">
        <h2>리듬과 반주</h2>
        <Listen id="section" label="네 마디 듣기" on={playing} play={() => play('section')} />
      </div>
      {!free && (
        <p>
          같은 멜로디에 다른 반주를 입혀보세요. 버튼을 누르면 선택한 소리를 바로 들을 수 있어요.
        </p>
      )}
      <h3>어떤 리듬이 어울리나요?</h3>
      <div className="mc-chips">
        {rhythms.map((r, i) => (
          <button
            key={r}
            aria-pressed={ids.every((id, k) =>
              part.drums[id].every((v, t) => v === grooves[i][k].includes(t % 16)),
            )}
            onClick={() =>
              edit((p) => {
                setBeat(p, i);
                if (!p.volumes.drums) p.volumes.drums = 0.55;
              }, 0)
            }
          >
            {r}
          </button>
        ))}
        <button
          aria-pressed={!Object.values(part.drums).some((r) => r.some(Boolean))}
          onClick={() => edit((p) => Object.values(p.drums).forEach((row) => row.fill(false)), 0)}
        >
          드럼 없이
        </button>
      </div>
      <h3>반주로 분위기 바꾸기</h3>
      <div className="mc-chips">
        {progressions.map(({ name, chords }) => (
          <button
            key={name}
            aria-label={'반주 ' + name}
            aria-pressed={part.harmony.chords.join() === chords.join()}
            onClick={() => {
              const next = structuredClone(props.song);
              next.parts[props.idx].harmony.chords = [...chords];
              if (!next.parts[props.idx].volumes.chords) next.parts[props.idx].volumes.chords = 0.5;
              props.change(next);
              play('progression', next, offset, offset + 64);
            }}
          >
            {name}
          </button>
        ))}
        <button
          aria-pressed={!part.harmony.chords.some(Boolean)}
          onClick={() =>
            edit((p) => {
              p.harmony.chords.fill(null);
              p.harmony.bass = false;
            }, 0)
          }
        >
          화음 없이
        </button>
      </div>
      <label className="mc-check">
        <input
          type="checkbox"
          checked={part.harmony.bass}
          disabled={!part.harmony.chords.some(Boolean)}
          onChange={(e) =>
            edit((p) => {
              p.harmony.bass = e.target.checked;
              if (!p.volumes.bass) p.volumes.bass = 0.5;
            }, 0)
          }
        />
        낮은 베이스로 받쳐주기
      </label>
      <details className="mc-details" open={free || undefined}>
        <summary>마디별 드럼과 코드 편집</summary>
        <small>쿵은 킥, 짝은 스네어, 칫은 하이햇 소리예요. 왼쪽 이름을 눌러 들어보세요.</small>
        <BarPicker {...props} />
        <DrumGrid {...props} />
        <div className="mc-line">
          <label>
            {bar + 1}마디 코드{' '}
            <select
              value={part.harmony.chords[bar] ?? ''}
              onChange={(e) => {
                const chord = e.target.value as ChordId;
                edit((p) => (p.harmony.chords[bar] = chord || null));
                if (chord) transport.previewChord(chord, part.harmony.bass ? 'with-bass' : 'chord');
              }}
            >
              <option value="">쉼</option>
              {Object.entries(CHORDS).map(([id, c]) => (
                <option key={id} value={id}>
                  {id} · {c.name}
                </option>
              ))}
            </select>
          </label>
          <Listen
            id="beat"
            label="이 마디 듣기"
            on={playing}
            play={() => play('beat', undefined, offset + bar * 16, offset + bar * 16 + 16)}
          />
        </div>
        <button
          className="mc-link"
          onClick={() =>
            edit((p) =>
              Object.values(p.drums).forEach((row) => {
                const copy = row.slice(bar * 16, bar * 16 + 16);
                for (let j = 0; j < 64; j++) row[j] = copy[j % 16];
              }),
            )
          }
        >
          이 리듬을 네 마디에 복사
        </button>
      </details>
    </>
  );
}

export function DrumGrid({
  part,
  bar,
  offset,
  edit,
  transport,
}: Pick<Editor, 'part' | 'bar' | 'offset' | 'edit' | 'transport'>) {
  const ids = Object.keys(drumNames) as DrumId[];
  return (
    <GridScroll fine>
      <div className="mc-grid fine drum">
        <span />
        {Array.from({ length: 16 }, (_, i) => (
          <span key={i}>{i % 4 === 0 ? i / 4 + 1 : '·'}</span>
        ))}
        {ids.map((id) => (
          <div key={id} className="mc-row">
            <button className="mc-key" onClick={() => transport.preview(id)}>
              {drumNames[id]}
            </button>
            {part.drums[id].slice(bar * 16, bar * 16 + 16).map((on, i) => (
              <button
                key={i}
                className={'mc-cell ' + (transport.step === offset + bar * 16 + i ? 'now' : '')}
                aria-pressed={on}
                aria-label={drumNames[id] + ' ' + (i + 1) + '칸'}
                onClick={() => {
                  edit((p) => (p.drums[id][bar * 16 + i] = !on));
                  if (!on) transport.preview(id);
                }}
              >
                {on && <i />}
              </button>
            ))}
          </div>
        ))}
      </div>
    </GridScroll>
  );
}

function GridScroll({ children, fine }: { children: ReactNode; fine: boolean }) {
  const grid = useRef<HTMLDivElement>(null);
  return (
    <>
      {fine && (
        <div className="mc-grid-jump">
          <button onClick={() => grid.current?.scrollTo({ left: 0 })}>← 1–8칸</button>
          <button onClick={() => grid.current?.scrollTo({ left: grid.current.scrollWidth })}>
            9–16칸 →
          </button>
        </div>
      )}
      <div ref={grid} className="mc-scroll">
        {children}
      </div>
    </>
  );
}
