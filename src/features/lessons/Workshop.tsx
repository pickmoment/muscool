import { BarPicker, DrumGrid } from '../compose/Editors';
import { MelodyGrid } from '../compose/MelodyGrid';
import { useMemo, useState } from 'react';
import { Undo2, Redo2, ArrowRight, Check, Lightbulb } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { missions } from '../../content/missions';
import { missionFeedback } from '../../music/missionFeedback';
import { LivePlayer, useLivePlayer } from './LivePlayer';
import { tasks } from '../../content/workshop';
import type { Panel } from '../../content/workshop';
import type { Lesson } from '../../content/lessons';
import { hasAudibleMaterial } from '../../music/arrangement';
import {
  addSection,
  editCourse,
  repeatBar,
  comparePractice,
  heardPractice,
  milestone,
} from '../../music/course';
import { NOTE_NAMES, NOTE_ROWS } from '../../music/model';
import type { Instrument } from '../../music/model';
import { CHORDS, isChordId } from '../../music/chords';
import { lastNote, songLength, voices, type Part, type Song } from '../../music/song';
import type { Work } from '../../storage/database';
import type { useLessonSession } from './useLessonSession';
import './workshop.css';

export type CourseProps = {
  course?: Work;
  save: (work: Work) => void;
  status: string;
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
const common = ['C', 'Cm', 'F', 'G', 'Am'];
const chordChoices = (
  <>
    <option value="">쉼</option>
    <optgroup label="수업에서 자주 쓰는 코드">
      {common.map((c) => (
        <option key={c}>{c}</option>
      ))}
    </optgroup>
    <optgroup label="그 밖의 코드">
      {Object.keys(CHORDS)
        .filter((c) => !common.includes(c))
        .map((c) => (
          <option key={c}>{c}</option>
        ))}
    </optgroup>
  </>
);

// A pointer drag is one edit, even when the browser emits many input events.
function Slider({
  label,
  value,
  min = 0,
  max = 100,
  unit = '%',
  change,
  preview,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  unit?: string;
  change: (n: number) => void;
  preview: (n?: number) => void;
}) {
  const [draft, setDraft] = useState<number>();
  return (
    <label className="mc-slider">
      {label}
      <input
        type="range"
        aria-label={label}
        value={draft ?? value}
        min={min}
        max={max}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDraft(value);
        }}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          if (draft === undefined) change(n);
          else {
            setDraft(n);
            preview(n);
          }
        }}
        onPointerUp={(e) => {
          setDraft(undefined);
          preview();
          change(e.currentTarget.valueAsNumber);
        }}
        onLostPointerCapture={() => {
          setDraft(undefined);
          preview();
        }}
      />
      <b>
        {draft ?? value}
        {unit}
      </b>
    </label>
  );
}

export function Workshop({ work, save, next, lesson, session, transport }: Props) {
  const [draft, setDraft] = useState<Song>();
  const song = draft ?? work.song;
  const mission = missions[lesson.id];
  const [hints, reveal] = useState(0);
  const [scope, setScope] = useState<'bar' | 'passage' | 'song'>(
    lesson.id === 'complete-piece' ? 'song' : lesson.bars === 1 ? 'bar' : 'passage',
  );
  const task = tasks[lesson.id];
  const entry = work.course?.[lesson.id];
  const count = song.parts.length * 4;
  const [selectedBar, setBar] = useState(() =>
    Math.max(0, Math.min(count - 1, entry?.bar ?? (task.bar === -1 ? count - 1 : (task.bar ?? 0)))),
  );
  const [reference, setReference] = useState(song);
  const [fullKeys, setFullKeys] = useState(() =>
    song.parts.some((p) => p.melody.some((n) => n !== null && !NOTE_ROWS.some((row) => row === n))),
  );
  const [panel, setPanel] = useState(task.panel);
  const [future, setFuture] = useState<Work[]>([]);
  const [past, setPast] = useState<Work[]>([]);
  const bar = Math.min(count - 1, selectedBar);
  const index = Math.floor(bar / 4);
  const part = song.parts[index];
  const offset = index * 64;
  const last = lastNote(part, bar % 4);
  const chord = part.harmony.chords[bar % 4];
  const end = last < 0 ? null : part.melody[last];
  const guide = milestone(lesson.id, song);
  const feedback = useMemo(
    () => missionFeedback(lesson.id, reference, song, bar),
    [lesson.id, reference, song, bar],
  );
  const comparison = useMemo(
    () => comparePractice(lesson, reference, song, bar),
    [lesson, reference, song, bar],
  );
  const audible = song.parts.some(hasAudibleMaterial);
  const start = scope === 'song' ? 0 : scope === 'bar' ? bar * 16 : comparison.start;
  const limit = scope === 'song' ? songLength(song) : scope === 'bar' ? start + 16 : comparison.end;
  const beforeEnd = Math.min(limit, songLength(reference));
  const player = useLivePlayer({
    id: 'mission',
    session,
    range: { start, end: limit, audition: true },
    tracks: {
      before:
        beforeEnd > start && reference.parts.some(hasAudibleMaterial)
          ? { label: '수정 전', score: reference, start, end: beforeEnd }
          : undefined,
      after: { label: '내 곡', score: song, start, end: limit },
    },
    heard: (track) => {
      if (track.score !== work.song) return;
      if (!reference.parts.some(hasAudibleMaterial) && audible) setReference(song);
      const heard = heardPractice(work, lesson.id, track.start, track.end);
      if (heard !== work) save(heard);
    },
  });
  const tick = player.playing ? transport.step : -1;
  const playingBar = tick >= 0 ? Math.floor(tick / 16) : null;
  const preview = (n: number | undefined, apply: (s: Song, p: Part, n: number) => void) => {
    if (n === undefined) {
      setDraft(undefined);
      return;
    }
    player.choose('after');
    const copy = structuredClone(work.song);
    apply(copy, copy.parts[index], n);
    setDraft(copy);
  };
  const edit = (fn: Parameters<typeof editCourse>[3], target = bar) => {
    player.choose('after');
    const next = editCourse(work, lesson.id, target, fn);
    if (next === work) return;
    setBar(target);
    setPast([...past.slice(-29), work]);
    setFuture([]);
    save(next);
    return next;
  };
  const undo = (redo = false) => {
    const previous = (redo ? future : past).at(-1);
    if (!previous) return;
    player.choose('after');
    setPast(redo ? [...past, work] : past.slice(0, -1));
    setFuture(redo ? future.slice(0, -1) : [...future, work]);
    setBar(Math.min(bar, previous.song.parts.length * 4 - 1));
    save(previous);
  };
  const selectBar = (number: number) => {
    player.choose('after');
    setBar(index * 4 + number);
  };
  const controls = {
    song,
    part,
    bar: bar % 4,
    offset,
    playingBar,
    transport: { ...transport, step: tick },
    edit: (fn: (p: Part) => void) => edit((_, p) => fn(p)),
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
      <p className="workshop-task">{mission.goal}</p>
      <small>{mission.constraint}</small>
      <div className="workshop-tip">
        <button
          className="mc-link"
          onClick={() => reveal(hints === mission.hints.length ? 0 : hints + 1)}
        >
          <Lightbulb size={15} />
          {hints === mission.hints.length ? '힌트 접기' : hints ? '다음 힌트' : '힌트 보기'}
        </button>
        {hints > 0 && (
          <ol className="workshop-steps">
            {mission.hints.slice(0, hints).map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ol>
        )}
      </div>
      {lesson.id === 'pulse' &&
        !part.drums.kick.slice((bar % 4) * 16, (bar % 4) * 16 + 16).some(Boolean) && (
          <button
            className="mc-btn"
            onClick={() => {
              const result = edit((_, p) => {
                for (const beat of bars) p.drums.kick[(bar % 4) * 16 + beat * 4] = true;
              });
              if (result && !reference.parts.some(hasAudibleMaterial)) setReference(result.song);
            }}
          >
            네 박 채우기
          </button>
        )}
      <LivePlayer player={player} step={tick}>
        <select
          aria-label="재생 구간"
          value={scope}
          onChange={(e) => {
            player.choose('after');
            setScope(e.target.value as typeof scope);
          }}
        >
          <option value="bar">{bar + 1}마디만</option>
          {lesson.bars > 1 && <option value="passage">{comparison.label} 구간</option>}
          <option value="song">곡 전체</option>
        </select>
      </LivePlayer>
      <div className="mc-line">
        <small>
          {!audible
            ? '빈 마디예요. 재생을 켜고 칸을 눌러 보세요.'
            : player.source === 'before'
              ? '편집하면 내 곡으로 전환돼요.'
              : !comparison.hasAfter
                ? '이 구간은 쉬어요. 다른 마디도 들어 보세요.'
                : comparison.originalEnd < comparison.end
                  ? '수정 전에는 첫 구간만 있어요.'
                  : mission.listenFor}
        </small>
        {audible && reference !== song && (
          <button
            className="mc-link"
            onClick={() => {
              player.choose('after');
              setReference(work.song);
            }}
          >
            지금 소리를 비교 기준으로
          </button>
        )}
      </div>
      <div className="mc-chips workshop-tabs" role="group" aria-label="편집할 요소">
        {panels.map((tab) => (
          <button
            key={tab}
            aria-pressed={panel === tab}
            onClick={() => {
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
                player.choose('after');
                setBar(i * 4);
              }}
            >
              {i ? 'B' : 'A'}구간 · {p.role}
            </button>
          ))}
        </div>
      )}
      {((panel === '리듬' && lesson.id === 'tempo') || panel === '소리') && (
        <Slider
          label="빠르기"
          value={song.bpm}
          min={50}
          max={220}
          unit=" BPM"
          preview={(n) => preview(n, (s, _, value) => (s.bpm = value))}
          change={(value) => edit((s) => (s.bpm = value))}
        />
      )}
      {panel !== '구성' && (
        <>
          <div className="mc-line">
            <h3>
              {panel === '리듬'
                ? '드럼 편집'
                : panel === '반주'
                  ? '마디별 코드'
                  : panel === '멜로디'
                    ? '멜로디 편집'
                    : '음색과 음량'}
            </h3>
          </div>
          {panel !== '반주' && <BarPicker {...controls} />}
        </>
      )}
      {panel === '멜로디' && (
        <>
          <div className="mc-line">
            <small>빈 칸에 음을 놓고, 가운데를 끌어 옮겨요. 양 끝으로 길이를 바꿔요.</small>
            <button
              className="mc-btn"
              aria-pressed={fullKeys}
              onClick={() => setFullKeys(!fullKeys)}
            >
              전체 음역 보기
            </button>
          </div>
          <MelodyGrid key={bar} {...controls} guided={!fullKeys} />
          <div className="mc-line">
            <button
              className="mc-link"
              disabled={last < 0}
              onClick={() => edit((_, p) => repeatBar(p, bar % 4, true))}
            >
              이 멜로디를 구간 전체에 복사
            </button>
            <button
              className="mc-link"
              disabled={last < 0}
              onClick={() =>
                edit((_, p) => p.melody.fill(null, (bar % 4) * 16, ((bar % 4) + 1) * 16))
              }
            >
              이 마디 멜로디 비우기
            </button>
          </div>
        </>
      )}
      {panel === '리듬' && (
        <>
          <small>쿵은 킥, 짝은 스네어, 칫은 하이햇이에요. 네 칸이 한 박이에요.</small>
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
            이 리듬을 구간 전체에 복사
          </button>
        </>
      )}
      {panel === '반주' && (
        <>
          <div className="learn-chords">
            {bars.map((b) => (
              <label key={b} className={bar % 4 === b ? 'active' : undefined}>
                {index * 4 + b + 1}마디
                <select
                  onFocus={() => selectBar(b)}
                  value={part.harmony.chords[b] ?? ''}
                  onChange={(e) => {
                    const value = e.target.value;
                    const next = isChordId(value) ? value : null;
                    setBar(index * 4 + b);
                    edit((_, p) => (p.harmony.chords[b] = next), index * 4 + b);
                    if (next && !transport.playing)
                      transport.previewChord(next, part.harmony.bass ? 'with-bass' : 'chord');
                  }}
                >
                  {chordChoices}
                </select>
              </label>
            ))}
          </div>
          <p>
            {bar + 1}마디 ·{' '}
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
            자동 베이스 · 이 구간에서 코드가 있는 마디에 낮은 근음을 더해요.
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
                  player.choose('after');
                  setBar(i * 4);
                  setPanel('멜로디');
                }}
              >
                {i ? 'B' : 'A'}구간 · {p.role}{' '}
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
                    setBar(lesson.id === 'complete-piece' ? 7 : 4);
                    if (lesson.id !== 'sections') setPanel(task.panel);
                  }}
                >
                  {v ? '응답 더하기' : '그대로 복사하기'}
                </button>
              ))}
            </div>
          ) : (
            <p>구간을 골라 선율을 바꿔보세요. 곡 전체를 재생해 두 구간이 이어지는 곳을 확인해요.</p>
          )}
        </>
      )}
      {panel === '소리' && (
        <>
          <div className="mc-line">
            <label>
              멜로디 음색{' '}
              <select
                value={part.instrument}
                onChange={(e) => edit((_, p) => (p.instrument = e.target.value as Instrument))}
              >
                {Object.entries(voices)
                  .filter(([v]) => v !== 'custom' || part.instrument === 'custom')
                  .map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <div className="learn-mix">
            {(Object.keys(channels) as (keyof typeof channels)[]).map((c) => (
              <Slider
                key={c}
                label={channels[c] + ' 음량'}
                value={Math.round(part.volumes[c] * 100)}
                preview={(n) => preview(n, (_, p, value) => (p.volumes[c] = value / 100))}
                change={(value) => edit((_, p) => (p.volumes[c] = value / 100))}
              />
            ))}
          </div>
        </>
      )}
      <div className="workshop-feedback">
        <b>
          {bar + 1}마디 · {feedback.title}
        </b>
        <p>{feedback.detail}</p>
        <small>{feedback.next}</small>
      </div>
      <p className="mc-hint workshop-progress" role="status">
        {guide ||
          (!audible ? (
            '리듬이나 멜로디에 소리를 넣고 소리 탭에서 음량을 확인해 주세요.'
          ) : entry?.heard ? (
            <>
              <Check size={16} />
              수정한 곡을 들어봤어요. 이제 내 선택을 돌아보세요.
            </>
          ) : !entry ? (
            lesson.id === 'complete-piece' ? (
              '8마디에서 코드나 멜로디를 바꿔 주세요.'
            ) : (
              task.panel + ' 탭에서 바꿔 볼 요소 · ' + lesson.exercise.parameter
            )
          ) : lesson.id === 'complete-piece' ? (
            '곡 전체를 선택하고 처음부터 끝까지 들어 주세요.'
          ) : (
            `수정한 ${entry.bar + 1}마디 또는 곡 전체를 끝까지 들어 주세요.`
          ))}
      </p>
      <div className="mc-bottom">
        <button className="mc-btn" onClick={player.toggle}>
          {player.playing ? '정지' : '재생'}
        </button>
        <small>
          {tick >= 0
            ? Math.floor(tick / 16) + 1 + '마디 · ' + (Math.floor((tick % 16) / 4) + 1) + '박'
            : count + '마디 · ' + song.bpm + ' BPM'}
        </small>
        <button className="mc-primary" onClick={next}>
          발견 기록 <ArrowRight size={17} />
        </button>
      </div>
    </section>
  );
}
