import { setHat, drumTiming } from '../../music/hiphop';
import { stepSeconds } from '../../audio/score';
import { DrumMachine } from './HipHop';
import type { BarSpan } from '../../music/editorPlayback';
import { barGrid, defaultMeter, isDefaultMeter } from '../../music/meter';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type BarLibrary, matchingVersion } from './BarVersions';
import { MelodyBarNotes } from './CompositionListening';
import { Check, Play, Square, ChevronDown } from 'lucide-react';
import { NOTE_NAMES, NOTE_ROWS } from '../../music/model';
import {
  changePitch,
  drumNames,
  drumOrder,
  endingPitch,
  isSimple,
  lastNote,
  partBars,
  repeatPhrase,
} from '../../music/song';
import type { Editor } from './Composer';
import Hum from './Hum';
import { BarGridHeader, GridScroll } from './GridScroll';
import { MelodyGrid } from './MelodyGrid';

export function BarPicker({
  bar,
  selectBar,
  offset = 0,
  playingBar,
  loopSpan,
  moveBar,
  song,
  part,
  library,
  step,
}: {
  loopSpan?: BarSpan;
  moveBar?: (from: number, to: number) => void;
  library?: BarLibrary;
  step?: number;
} & Pick<Editor, 'bar' | 'selectBar'> &
  Partial<Pick<Editor, 'offset' | 'playingBar' | 'song' | 'part'>>) {
  const { steps: size, starts } = barGrid(song?.meter);
  const count = part ? partBars(part) : 4;
  const versions = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const saved =
          library?.versionsAt?.(offset / size + i) ?? (i === bar ? library?.versions : []);
        return part && saved?.length
          ? matchingVersion(part, i, song?.meter ?? defaultMeter, saved)?.number
          : undefined;
      }),
    [count, part, size, offset, bar, song?.meter, library?.versions],
  );
  const picker = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ from: number; over?: number }>();
  useEffect(() => {
    const row = picker.current;
    const selected = row?.children.item(bar);
    if (!row || !selected || row.scrollWidth <= row.clientWidth) return;
    const bounds = row.getBoundingClientRect();
    const button = selected.getBoundingClientRect();
    if (button.left < bounds.left) row.scrollLeft -= bounds.left - button.left + 2;
    if (button.right > bounds.right) row.scrollLeft += button.right - bounds.right + 2;
  }, [bar, offset]);
  return (
    <div ref={picker} className="mc-chips mc-bar-picker" role="group" aria-label="편집할 마디">
      {Array.from({ length: count }, (_, i) => {
        const number = offset / size + i + 1;
        const chord = part?.harmony.chords[i];
        const later = part?.harmony.secondChords?.[i];
        const version = versions[i];
        const sounding = playingBar === number - 1;
        const detail = [
          chord,
          later,
          version && '버전 ' + version,
          sounding && '재생 중',
          loopSpan && number - 1 >= loopSpan.first && number - 1 <= loopSpan.last && '반복 범위',
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <button
            key={i}
            onClick={() => selectBar(i)}
            onKeyDown={(event) => {
              if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
              const target = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: count - 1 }[
                event.key
              ];
              if (target === undefined) return;
              event.preventDefault();
              if (target < 0 || target >= count || target === i) return;
              selectBar(target);
              picker.current?.querySelectorAll('button')[target]?.focus({ preventScroll: true });
            }}
            draggable={!!moveBar}
            title={moveBar ? '눌러서 편집 · 끌어서 순서 변경' : undefined}
            data-drop={drag?.over === i && drag.from !== i}
            onDragStart={(event) => {
              if (!moveBar) return;
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', number + '마디');
              setDrag({ from: i });
            }}
            onDragOver={(event) => {
              if (!drag) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              if (drag.over !== i) setDrag({ ...drag, over: i });
            }}
            onDragLeave={() => {
              if (drag?.over === i) setDrag({ from: drag.from });
            }}
            onDrop={(event) => {
              if (!drag) return;
              event.preventDefault();
              setDrag(undefined);
              moveBar?.(drag.from, i);
            }}
            onDragEnd={() => setDrag(undefined)}
            aria-pressed={bar === i}
            data-loop={loopSpan && number - 1 >= loopSpan.first && number - 1 <= loopSpan.last}
            aria-label={library ? number + '마디 편집' : undefined}
            aria-description={detail || undefined}
            aria-current={sounding ? 'step' : undefined}
          >
            {library && part ? (
              <>
                <span className="strip-caption">
                  <b>{String(number).padStart(2, '0')}</b>
                  <span>
                    {chord}
                    {later && ' → ' + later}
                  </span>
                  {version && <small>v{version}</small>}
                </span>
                <span className="strip-melody">
                  {starts.slice(1).map((start) => (
                    <span
                      key={start}
                      className="strip-beat"
                      aria-hidden="true"
                      style={{ left: (start * 100) / size + '%' }}
                    />
                  ))}
                  <MelodyBarNotes part={part} bar={i} />
                </span>
                {sounding && step !== undefined && step >= 0 && (
                  <span
                    className="strip-playhead"
                    style={{ left: ((step % size) * 100) / size + '%' }}
                    aria-hidden="true"
                  />
                )}
              </>
            ) : (
              <>{number}마디</>
            )}
          </button>
        );
      })}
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
  | 'playingBar'
  | 'offset'
  | 'transport'
>;
export function Melody(props: NoteEditor & { guided?: boolean }) {
  const { part, edit, bar, free, selectBar, play, playing, offset, transport } = props;
  const [detail, setDetail] = useState(!isSimple(part));
  const idx = Math.max(0, props.song.parts.indexOf(part));

  const standard = isDefaultMeter(props.song.meter);
  const size = barGrid(props.song.meter).steps;
  const simple = standard && !free && !detail && isSimple(part);
  const start = simple ? 0 : bar * size;

  const pick = (i: number, n: number) => {
    const add = part.melody[i] !== n;
    edit((p) => changePitch(p, i, add ? n : null, true));
    if (add && !transport.playing) transport.preview(n, part.instrument);
  };
  const end = lastNote(part, 0),
    ending = endingPitch(part);
  const active = transport.step - offset;
  const names = (n: number) => (n === 72 ? '높은 도' : NOTE_NAMES[n]);
  const rows = NOTE_ROWS.filter((n) => [60, 64, 67].includes(n) || part.melody.includes(n));
  return (
    <>
      <div className="mc-line">
        <h2>{simple ? '내 멜로디 만들기' : '멜로디 편집'}</h2>
        <Listen
          id="bar"
          label="한 마디 듣기"
          on={playing}
          play={() => play('bar', undefined, offset + start, offset + start + size)}
        />
      </div>
      {simple ? (
        <>
          <p>높은 칸일수록 높은 소리가 나요. 켜진 칸을 다시 누르면 쉬어요.</p>
          <GridScroll fine={false}>
            <div className="mc-grid simple" role="group" aria-label="멜로디 음표 편집">
              <span />
              {Array.from({ length: 4 }, (_, i) => (
                <span key={i}>{i + 1}</span>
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
                  {Array.from({ length: 4 }, (_, k) => {
                    const i = k * 4,
                      on = part.melody[i] === n;
                    const now = active >= 0 && active < 64 && Math.floor((active % 16) / 4) === k;
                    const hearingEnding =
                      now && active >= 48 && part.melody[i + 48] !== part.melody[i];
                    const sounding = hearingEnding && part.melody[i + 48] === n;
                    return (
                      <button
                        className={
                          'mc-cell ' +
                          (sounding ? 'ending-note ' : '') +
                          (hearingEnding && on ? 'ending-rest ' : '') +
                          (now ? 'now' : '')
                        }
                        key={k}
                        aria-pressed={on}
                        aria-label={k + 1 + '박 ' + names(n)}
                        onClick={() => pick(i, n)}
                      >
                        {(on || sounding) && <i />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </GridScroll>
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
          <BarPicker {...props} />
          <MelodyGrid key={bar} {...props} />
          <div className="mc-line">
            <button className="mc-link" onClick={() => edit((p) => repeatPhrase(p, bar))}>
              이 멜로디를 네 마디에 복사
            </button>
            <button
              className="mc-link"
              onClick={() => edit((p) => p.melody.fill(null, start, start + size))}
            >
              이 마디 멜로디 비우기
            </button>
          </div>
        </>
      )}
      {!props.guided && standard && (
        <div className="mc-line mc-subtools">
          {!free && (simple || isSimple(part)) && (
            <button
              className="mc-link"
              onClick={() => {
                selectBar(0);
                setDetail(simple);
              }}
            >
              {simple ? '마디별로 자세히 편집' : '한 마디 반복으로 돌아가기'}{' '}
              <ChevronDown size={14} />
            </button>
          )}
          <Hum
            {...props}
            idx={idx}
            bar={simple ? 0 : bar}
            availableBars={simple ? 1 : partBars(part) - bar}
            simple={simple}
            apply={(next, firstBar) => {
              const recorded = next.parts[idx];
              edit((p) => {
                p.melody = recorded.melody;
                p.lengths = recorded.lengths;
                p.strengths = recorded.strengths;
                if (simple) repeatPhrase(p, 0);
              }, firstBar);
            }}
          />
        </div>
      )}
    </>
  );
}
export function DrumGrid({
  machine,
  original,
  part,
  bar,
  offset,
  edit,
  transport,
  song,
}: Pick<Editor, 'part' | 'bar' | 'offset' | 'edit' | 'transport'> &
  Partial<Pick<Editor, 'song'>> & { original?: Editor['part']; machine?: boolean }) {
  const [roll, select] = useState(1);
  const grid = barGrid(song?.meter);
  const size = grid.steps;
  const active = transport.step - offset - bar * size;
  return (
    <>
      {machine && <DrumMachine {...{ part, bar, edit, grid, roll, select }} />}
      <GridScroll fine steps={size} meter={song?.meter}>
        <div className="mc-grid fine drum" role="group" aria-label="드럼 편집">
          <BarGridHeader active={active} meter={song?.meter} />
          {drumOrder.map((id) => (
            <div key={id} className="mc-row">
              <button
                className="mc-key"
                onClick={() => transport.preview(id, undefined, undefined, { kit: part.drumKit })}
              >
                {drumNames[id]}
              </button>
              {part.drums[id].slice(bar * size, (bar + 1) * size).map((on, i) => {
                const index = bar * size + i;
                const count = id === 'hat' ? (part.hatRolls?.[index] ?? 1) : 1;
                const hits = id === 'hat' ? roll : 1;
                return (
                  <button
                    key={i}
                    className={'mc-cell ' + (active === i ? 'now' : '')}
                    aria-pressed={on}
                    tabIndex={id === drumOrder[0] && i === 0 ? 0 : -1}
                    data-changed={
                      original &&
                      (original.drums[id][index] !== on ||
                        (id === 'hat' && on && (original.hatRolls?.[index] ?? 1) !== count))
                    }
                    aria-label={
                      drumNames[id] +
                      ' ' +
                      (i + 1) +
                      '칸' +
                      (on && count > 1 ? ' ' + count + '타' : '')
                    }
                    onClick={() => {
                      const remove = on && count === hits;
                      edit((p) => {
                        if (id === 'hat') setHat(p, index, remove ? 0 : hits);
                        else p.drums[id][index] = !on;
                      });
                      if (!remove && !transport.playing)
                        transport.preview(id, undefined, undefined, {
                          kit: part.drumKit,
                          hits,
                          interval: song
                            ? stepSeconds(song) *
                              drumTiming(grid, i, part.swing ?? 0, hits).duration
                            : 0,
                        });
                    }}
                  >
                    {on && (count > 1 ? <span className="hat-count">×{count}</span> : <i />)}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </GridScroll>
    </>
  );
}
