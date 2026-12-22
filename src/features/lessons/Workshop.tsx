import { BarPicker, DrumGrid, Melody } from '../compose/Editors';
import type { Editor } from '../compose/Composer';
import { useEffect, useState } from 'react';
import { Play, Square, Undo2, Redo2, ArrowRight } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { tasks } from '../../content/workshop';
import type { Panel } from '../../content/workshop';
import type { Lesson } from '../../content/lessons';
import { lessonRange } from '../../content/examples';
import { hasAudibleMaterial } from '../../music/arrangement';
import { addSection, audibleBar, editCourse, repeatBar } from '../../music/course';
import { NOTE_NAMES } from '../../music/model';
import type { Instrument } from '../../music/model';
import { CHORDS, isChordId } from '../../music/chords';
import { lastNote, songLength, voices } from '../../music/song';
import type { Work } from '../../storage/database';
import type { useLessonSession } from './useLessonSession';

export type CourseProps = {
  course?: Work;
  save: (work: Work) => void;
  status: string;
  checked: string[];
  onCheck: (id: string) => void;
};
type Props = Pick<CourseProps, 'save'> & {
  next: () => void;
  work: Work;
  lesson: Lesson;
  session: ReturnType<typeof useLessonSession>;
  transport: Transport;
};
const panels: Panel[] = ['리듬', '멜로디', '반주', '구성', '소리'];

const channels = { melody: '멜로디', drums: '드럼', chords: '코드', bass: '베이스' };
const notes = (n: number) => (n === 72 ? '높은 도' : NOTE_NAMES[n]);

const bars = [0, 1, 2, 3];

export function Workshop({ work, save, next, lesson, session, transport }: Props) {
  const { song } = work;
  const task = tasks[lesson.id];
  const entry = work.course?.[lesson.id];
  const count = song.parts.length * 4;
  const [selectedBar, setBar] = useState(() =>
    Math.min(count - 1, entry?.bar ?? (task.bar === -1 ? count - 1 : (task.bar ?? 0))),
  );
  const [panel, setPanel] = useState(task.panel);
  const [future, setFuture] = useState<Work[]>([]);
  const [past, setPast] = useState<Work[]>([]);
  const playing = session.playing?.startsWith('course-');
  const tick = playing ? transport.step : -1;
  const playingBar = tick >= 0 ? Math.floor(tick / 16) : null;
  const bar = Math.min(count - 1, playingBar ?? selectedBar);
  useEffect(() => {
    if (playingBar !== null) setBar(playingBar);
  }, [playingBar]);

  const index = Math.floor(bar / 4);
  const part = song.parts[index];
  const offset = index * 64;
  const last = lastNote(part, bar % 4);
  const chord = part.harmony.chords[bar % 4];
  const end = last < 0 ? null : part.melody[last];
  const edit = (fn: Parameters<typeof editCourse>[3], target = bar) => {
    session.cancel();
    const next = editCourse(work, lesson.id, target, fn);
    if (next === work) return;
    setPast([...past.slice(-29), work]);
    setFuture([]);
    save(next);
    return next;
  };
  const undo = (redo = false) => {
    const previous = (redo ? future : past).at(-1);
    if (!previous) return;
    session.cancel();
    setPast(redo ? [...past, work] : past.slice(0, -1));
    setFuture(redo ? future.slice(0, -1) : [...future, work]);
    setBar(Math.min(bar, previous.song.parts.length * 4 - 1));
    save(previous);
  };
  const listen = (all: boolean, source = work) => {
    const record = source.course?.[lesson.id];
    const start = all ? 0 : bar * 16;
    void session.play(
      all ? 'course-all' : 'course-bar',
      source.song,
      lessonRange(lesson, { start, end: all ? songLength(source.song) : start + 16 }),
      () => {
        if (
          !record ||
          record.heard ||
          (!all && (record.bar !== bar || lesson.id === 'complete-piece'))
        )
          return;
        save({ ...source, course: { ...source.course, [lesson.id]: { ...record, heard: true } } });
      },
    );
  };
  const selectBar = (number: number) => {
    session.cancel();
    setBar(index * 4 + number);
  };
  const changePart: Editor['edit'] = (fn, preview) => {
    const result = edit((_, p) => fn(p));
    if (result && preview !== undefined) listen(false, result);
  };
  const controls = {
    part,
    bar: bar % 4,
    offset,
    playingBar,
    transport,
    edit: changePart,
    selectBar,
  };
  return (
    <section className="mc-panel workshop" aria-label="내 첫 곡 편집">
      <div className="mc-line">
        <h2>{lesson.exercise.parameter}</h2>
        <div className="mc-line">
          <button
            className="mc-icon"
            aria-label="되돌리기"
            disabled={!past.length}
            onClick={() => undo()}
          >
            <Undo2 size={18} />
          </button>
          <button
            className="mc-icon"
            aria-label="다시 실행"
            disabled={!future.length}
            onClick={() => undo(true)}
          >
            <Redo2 size={18} />
          </button>
        </div>
      </div>
      <p>{task.tip}</p>
      <div className="mc-chips" role="group" aria-label="편집할 요소">
        {panels.map((tab) => (
          <button
            key={tab}
            aria-pressed={panel === tab}
            onClick={() => {
              session.cancel();
              setPanel(tab);
            }}
          >
            {tab}
          </button>
        ))}
      </div>
      {song.parts.length > 1 && panel !== '구성' && (
        <div className="mc-chips part-switch" aria-label="편집 구간">
          {song.parts.map((p, i) => (
            <button
              key={i}
              aria-pressed={index === i}
              onClick={() => {
                session.cancel();
                setBar(i * 4);
              }}
            >
              {i + 1} · {p.role}
            </button>
          ))}
        </div>
      )}
      {((panel === '리듬' && lesson.id === 'tempo') || panel === '소리') && (
        <label className="mc-slider">
          빠르기
          <input
            type="range"
            value={song.bpm}
            min={50}
            max={160}
            onChange={(e) => edit((s) => (s.bpm = +e.target.value))}
          />
          <b>{song.bpm} BPM</b>
        </label>
      )}
      {panel === '멜로디' ? (
        <Melody
          key={index}
          {...controls}
          song={song}
          free
          play={() => listen(false)}
          playing={session.playing === 'course-bar' ? 'bar' : ''}
        />
      ) : (
        panel !== '구성' && (
          <>
            <div className="mc-line">
              <h3>
                {panel === '리듬' ? '드럼 편집' : panel === '반주' ? '마디별 코드' : '음색과 음량'}
              </h3>
              <button
                className="mc-btn"
                onClick={() => listen(false)}
                disabled={!audibleBar(song, bar)}
              >
                {session.playing === 'course-bar' ? (
                  <>
                    <Square size={13} /> 정지
                  </>
                ) : (
                  <>
                    <Play size={13} fill="currentColor" />한 마디 듣기
                  </>
                )}
              </button>
            </div>
            {panel !== '반주' && <BarPicker {...controls} />}
          </>
        )
      )}
      {panel === '리듬' && (
        <>
          {lesson.id !== 'pulse' && (
            <small>쿵은 킥, 짝은 스네어, 칫은 하이햇이에요. 네 칸이 한 박이에요.</small>
          )}
          <DrumGrid {...controls} />
          <button
            className="mc-link"
            disabled={
              !Object.values(part.drums).some((row) =>
                row.slice((bar % 4) * 16, (bar % 4) * 16 + 16).some(Boolean),
              )
            }
            onClick={() => edit((_, p) => repeatBar(p, bar % 4, false))}
          >
            이 리듬을 네 마디에 복사
          </button>
        </>
      )}
      {panel === '반주' && (
        <>
          <div className="learn-chords">
            {bars.map((b) => (
              <label key={b} className={bar % 4 === b ? 'active' : undefined}>
                {b + 1}마디
                <select
                  onFocus={() => selectBar(b)}
                  value={part.harmony.chords[b] ?? ''}
                  onChange={(e) => {
                    const value = e.target.value;
                    const next = isChordId(value) ? value : null;
                    setBar(index * 4 + b);
                    edit((_, p) => (p.harmony.chords[b] = next), index * 4 + b);
                    if (next)
                      transport.previewChord(next, part.harmony.bass ? 'with-bass' : 'chord');
                  }}
                >
                  <option value="">쉼</option>
                  {Object.keys(CHORDS).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <p>
            {(bar % 4) + 1}마디 ·{' '}
            {chord
              ? chord + '의 구성음은 ' + CHORDS[chord].tones.join('·') + '예요.'
              : '코드를 골라보세요.'}
            {end !== null &&
              chord &&
              ' 끝음 ' +
                notes(end) +
                (CHORDS[chord].notes.some((n) => n % 12 === end % 12)
                  ? ' · 이 화음 안에 있는 음이에요.'
                  : ' · 화음 밖의 음이에요. 어떤 긴장감이 들리나요?')}
          </p>
          <label className="mc-check">
            <input
              type="checkbox"
              checked={part.harmony.bass}
              onChange={() => edit((_, p) => (p.harmony.bass = !p.harmony.bass))}
            />{' '}
            이 구간에 베이스 넣기 · 코드가 있는 마디에서 연주해요.
          </label>
        </>
      )}
      {panel === '구성' && (
        <>
          <div className="mc-parts">
            {song.parts.map((p, i) => (
              <button
                key={i}
                aria-pressed={i === index}
                onClick={() => {
                  session.cancel();
                  setBar(i * 4);
                  setPanel('멜로디');
                }}
              >
                {i + 1}구간 · {p.role}{' '}
                <small>
                  {i * 4 + 1}–{i * 4 + 4}마디 편집
                </small>
              </button>
            ))}
          </div>
          {count === 4 ? (
            <div className="mc-line">
              {[false, true].map((v) => (
                <button
                  className="mc-btn"
                  key={String(v)}
                  onClick={() => {
                    edit((s) => addSection(s, v), 4);
                    setBar(4);
                  }}
                >
                  {v ? '끝을 바꾼 응답 더하기' : '그대로 복사하기'}
                </button>
              ))}
            </div>
          ) : (
            <p>구간을 골라 선율을 바꿔보세요. 내 곡 듣기로 두 구간이 이어지는 곳을 확인해요.</p>
          )}
        </>
      )}
      {panel === '소리' && (
        <>
          <div className="mc-line">
            <label>
              구간 음색{' '}
              <select
                value={part.instrument}
                onChange={(e) => edit((_, p) => (p.instrument = e.target.value as Instrument))}
              >
                {Object.entries(voices).map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="learn-mix">
            {(Object.keys(channels) as (keyof typeof channels)[]).map((c) => (
              <label key={c} className="mc-slider">
                {channels[c]}{' '}
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(part.volumes[c] * 100)}
                  onChange={(e) => edit((_, p) => (p.volumes[c] = +e.target.value / 100))}
                />
                <b>{Math.round(part.volumes[c] * 100)}%</b>
              </label>
            ))}
          </div>
        </>
      )}
      <p className="mc-hint" role="status">
        {!song.parts.some(hasAudibleMaterial)
          ? '먼저 리듬이나 멜로디에 소리를 넣어보세요.'
          : entry?.heard
            ? '수정한 곡을 들어봤어요.'
            : !entry
              ? '이번 실습에서 바꿔볼 요소 · ' + lesson.exercise.parameter
              : lesson.id === 'complete-piece'
                ? '내 곡 듣기로 마지막까지 들어주세요.'
                : `수정한 ${Math.floor(entry.bar / 4) + 1}구간 ${(entry.bar % 4) + 1}마디 또는 곡 전체를 끝까지 들어주세요.`}
      </p>
      <div className="mc-bottom">
        <button
          className="mc-listen"
          disabled={!song.parts.some(hasAudibleMaterial)}
          onClick={() => listen(true)}
        >
          {session.playing === 'course-all' ? (
            <>
              <Square size={16} fill="currentColor" />
              멈추기
            </>
          ) : (
            <>
              <Play size={16} fill="currentColor" />내 곡 듣기
            </>
          )}
        </button>
        <small>
          {tick >= 0
            ? Math.floor(tick / 16) + 1 + '마디 · ' + (Math.floor((tick % 16) / 4) + 1) + '박'
            : count + '마디 · ' + song.bpm + ' BPM'}
        </small>
        <button className="mc-primary" onClick={next}>
          마무리하기 <ArrowRight size={17} />
        </button>
      </div>
    </section>
  );
}
