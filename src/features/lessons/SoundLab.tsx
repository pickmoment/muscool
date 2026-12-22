import { useMemo, useState } from 'react';
import { FlaskConical, Play, RotateCcw, Square } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { lessonExample, lessonRange } from '../../content/examples';
import type { Lesson } from '../../content/lessons';
import { playbackFrame } from '../../music/arrangement';
import { CHORDS } from '../../music/chords';
import type { Project } from '../../music/model';
import { solfege } from '../../music/pitches';
import { labScore, soundLabs, unpackChord } from '../../music/soundLab';
import type { useLessonSession } from './useLessonSession';
import './sound-lab.css';

const rows = [
  ['kick', '쿵'],
  ['snare', '짝'],
  ['hat', '칫'],
] as const;
const beats = [0, 1, 2, 3];

function LabBar({ score, bar, step }: { score: Project; bar: number; step: number }) {
  const { section, step: offset } = playbackFrame(score, bar * 16, true)!;
  const { harmony, melody, drums, bassline, volumes } = section;
  const chord = harmony.chords[offset / 16];
  const bass = bassline ? bassline[offset] : harmony.bass && chord ? CHORDS[chord].root : null;
  const notes = beats.map((i) => melody[offset + i * 4]);
  const sectionName = score.arrangement?.order[Math.floor(bar / 4)];
  const active = step >= 0 && Math.floor(step / 16) === bar;
  const withDrums = rows.filter(
    ([id]) => volumes.drums && drums[id].slice(offset, offset + 16).some(Boolean),
  );
  return (
    <div className="sl-bar" data-active={active}>
      <div className="sl-caption">
        <b>
          {sectionName && sectionName + ' · '}
          {bar + 1}마디
        </b>
        {chord && !!volumes.chords && (
          <span>
            {chord}
            {!sectionName && ' · ' + CHORDS[chord].tones.join(' ')}
          </span>
        )}
        {bass !== null && !!volumes.bass && <span>저음 {solfege[bass % 12]}</span>}
      </div>
      <div className="sl-grid" data-drums={!!withDrums.length}>
        <div className="sl-row">
          {beats.map((i) => {
            const n = notes[i];
            return (
              <div
                className="sl-beat"
                key={i}
                data-active={active && Math.floor((step % 16) / 4) === i}
              >
                {!sectionName && <span>{i + 1}박</span>}
                {notes.some(Boolean) && (
                  <div className="sl-pitch">
                    {n && (
                      <b style={{ bottom: (n - 60) * 2 }}>
                        {solfege[n % 12]}
                        {n >= 72 && '↑'}
                      </b>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {withDrums.map(([id, name]) => (
          <div
            className="sl-row"
            key={id}
            role="img"
            aria-label={
              name +
              '이 울리는 칸 ' +
              drums[id]
                .slice(offset, offset + 16)
                .flatMap((hit, i) => (hit ? [i + 1] : []))
                .join(', ')
            }
          >
            <span className="sl-drum">{name}</span>
            {beats.map((i) => (
              <div className="sl-ticks" key={i}>
                {beats.map((k) => {
                  const j = i * 4 + k;
                  return (
                    <i
                      key={j}
                      title={j + 1 + '칸 · ' + (drums[id][offset + j] ? name : '쉼')}
                      data-hit={drums[id][offset + j]}
                      data-active={active && step % 16 === j}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SoundLab({
  lesson,
  transport,
  session,
}: {
  lesson: Lesson;
  transport: Transport;
  session: ReturnType<typeof useLessonSession>;
}) {
  const { id, bars } = lesson;
  const { controls, prompt, focus } = soundLabs[id];
  const initial = controls.map((c) => c.initial);
  const [values, setValues] = useState(initial);
  const [loop, setLoop] = useState(false);
  const [short, setShort] = useState(!!focus);
  const original = useMemo(() => lessonExample(id, 'a'), [id]);
  const edited = useMemo(() => labScore(id, values), [id, values]);
  const reference = session.playing === 'lab-original';
  const playing = session.playing === 'lab-edited';
  const score = reference ? original : edited;
  const step = reference || playing ? transport.step : -1;
  const unpacking = session.playing === 'lab-tones';
  const [toneBar, selectToneBar] = useState(0);
  const chord = edited.harmony.chords[toneBar];
  const chordDemo = useMemo(
    () => (lesson.category === 'harmony' && chord ? unpackChord(chord, score.bpm) : null),
    [lesson.category, chord, score.bpm],
  );
  const toneStep = unpacking ? transport.step : -1;
  function play(source: 'original' | 'edited') {
    const range = focus && short ? { start: (focus[0] - 1) * 16, end: focus[1] * 16 } : undefined;
    void session.play(
      'lab-' + source,
      source === 'original' ? original : edited,
      { ...lessonRange(lesson, range), loop },
      () => {},
    );
  }
  function change(index: number, value: number) {
    session.cancel();
    setValues(values.map((n, i) => (i === index ? value : n)));
  }
  return (
    <section className="sound-lab" aria-label="소리 실험실">
      <div className="mc-line">
        <h3>
          <FlaskConical size={17} />
          소리 실험실
        </h3>
        <button
          className="mc-link"
          onClick={() => {
            session.cancel();
            setValues(initial);
          }}
        >
          <RotateCcw size={14} />
          A로 초기화
        </button>
      </div>
      <p>{prompt}</p>
      {controls.map((control, index) => (
        <div className="sl-control" role="group" aria-label={control.label} key={control.label}>
          <b>{control.label}</b>
          {'choices' in control ? (
            <div className="sl-options">
              {control.choices.map((name, i) => (
                <button
                  key={name}
                  aria-pressed={values[index] === i}
                  onClick={() => change(index, i)}
                >
                  {name}
                </button>
              ))}
            </div>
          ) : (
            <label>
              <input
                type="range"
                aria-label={control.label}
                min={control.min}
                max={control.max}
                value={values[index]}
                aria-valuetext={control.display(values[index])}
                onChange={(e) => change(index, +e.target.value)}
              />
              {control.display(values[index])}
            </label>
          )}
        </div>
      ))}
      <div className="sl-settings">
        <b>
          {reference ? '원본 A' : '내 설정'} · {score.bpm} BPM
        </b>
        {focus && (
          <label>
            <input
              type="checkbox"
              checked={short}
              onChange={(e) => {
                session.cancel();
                setShort(e.target.checked);
              }}
            />
            {focus.join('~')}마디만
          </label>
        )}
        <label>
          <input
            type="checkbox"
            checked={loop}
            onChange={(e) => {
              session.cancel();
              setLoop(e.target.checked);
            }}
          />
          반복 듣기
        </label>
      </div>
      <div className="sl-actions">
        <button className="mc-btn" aria-pressed={reference} onClick={() => play('original')}>
          {reference ? (
            <Square size={14} fill="currentColor" />
          ) : (
            <Play size={14} fill="currentColor" />
          )}
          원본 A {reference ? '정지' : '듣기'}
        </button>
        <button className="mc-primary" aria-pressed={playing} onClick={() => play('edited')}>
          {playing ? (
            <Square size={14} fill="currentColor" />
          ) : (
            <Play size={14} fill="currentColor" />
          )}
          내 설정 {playing ? '정지' : '듣기'}
        </button>
      </div>
      <div className={'sl-bars sl-count-' + bars}>
        {Array.from({ length: bars }, (_, i) => (
          <LabBar key={i} score={score} bar={i} step={step} />
        ))}
      </div>
      {chordDemo && chord && (
        <div className="sl-tones">
          {bars > 1 && (
            <select
              value={toneBar}
              aria-label="구성음을 들을 마디"
              onChange={(e) => {
                session.cancel();
                selectToneBar(+e.target.value);
              }}
            >
              {edited.harmony.chords.slice(0, bars).map((id, i) => (
                <option key={i} value={i}>
                  {i + 1}마디 · {id}
                </option>
              ))}
            </select>
          )}
          <button
            className="mc-btn"
            aria-pressed={unpacking}
            onClick={() => {
              void session.play('lab-tones', chordDemo.song, { start: 0, end: 24, loop }, () => {});
            }}
          >
            {unpacking ? <Square size={13} /> : <Play size={13} />}구성음{' '}
            {unpacking ? '정지' : '펼쳐 듣기'}
          </button>
          <div role="group" aria-label="내 설정의 구성음">
            {CHORDS[chord].tones.map((tone, i) => (
              <span
                key={tone}
                data-on={toneStep >= 16 || Math.floor(toneStep / chordDemo.stride) === i}
              >
                {tone}
              </span>
            ))}
            → <span data-on={toneStep >= 16}>{chord}</span>
          </div>
        </div>
      )}
    </section>
  );
}
