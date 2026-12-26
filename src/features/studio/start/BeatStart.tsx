import { useMemo, useState } from 'react';
import { setHat } from '../../../music/hiphop';
import { barGrid } from '../../../music/meter';
import { patterns as grooves, patternHits } from '../../../music/sectionRhythm/patterns';
import { bassStart, rhythmStart } from '../../../music/starts';
import { drumOrder, hasBeat, newSong, rhythms, setBeat, type Part } from '../../../music/song';
import { pitchName } from '../../../music/pitches';
import { Bars, Launch, Tempo, type StartProps } from './Controls';

const drumLabels = { kick: '킥', snare: '스네어', hat: '하이햇' };
function beat(i: number) {
  const p = newSong(-1, 1).parts[0];
  if (i >= 0) setBeat(p, i);
  return p.drums;
}
const trap = patternHits(
  grooves.find((p) => p.id === 'hiphop-trap')!,
  barGrid(),
);
function trapDrums() {
  const drums = beat(-1);
  for (const id of drumOrder) for (const step of trap[id]) drums[id][step] = true;
  return drums;
}

const patterns = [
  { name: '첫 박과 셋째 박', notes: [36, null, null, null, 43, null, null, null] },
  { name: '걸어가기', notes: [36, null, 38, null, 40, null, 43, null] },
  { name: '엇박', notes: [36, null, null, 43, null, 41, 40, null] },
  { name: '비우기', notes: Array<number | null>(8).fill(null) },
];
export default function BeatStart({
  transport,
  start,
  bass = false,
}: StartProps & { bass?: boolean }) {
  const [bpm, setBpm] = useState(96);
  const [bars, setBars] = useState(2);
  const [drums, setDrums] = useState<Part['drums']>(() => beat(1));
  const [notes, setNotes] = useState(patterns[0].notes);
  const [with808, set808] = useState(false);
  const song = useMemo(() => {
    const next = bass ? bassStart(notes, bars, bpm) : rhythmStart(drums, bars, bpm);
    if (!with808) return next;
    const part = next.parts[0];
    part.bassInstrument = 'bass808';
    if (!bass) {
      next.name = '트랩 + 808';
      part.drumKit = 'punch';
      // Keep the bass attached to the edited kick pattern during setup.
      const line = [36, 36, 31, 39];
      let hit = 0;
      part.bassline = part.drums.kick.map((on, i) => {
        if (i % 16 === 0) hit = 0;
        return on ? line[hit++ % line.length] : null;
      });
      for (let i = trap.hat.at(-1)!; i < part.melody.length; i += 16)
        if (part.drums.hat[i]) setHat(part, i, 3);
    }
    return next;
  }, [bass, notes, drums, bars, bpm, with808]);
  const audible = bass
    ? notes.some(Boolean)
    : Object.values(drums).some((row) => row.some(Boolean));
  const active = transport.playingId === 'seed' ? transport.step % 16 : -1;
  return (
    <div className="seed-controls">
      <div className="seed-line seed-options">
        {bass
          ? patterns.map((p) => (
              <button
                key={p.name}
                aria-pressed={notes.every((n, i) => n === p.notes[i])}
                onClick={() => setNotes(p.notes)}
              >
                {p.name}
              </button>
            ))
          : [...rhythms, '비우기'].map((name, i) => (
              <button
                key={name}
                aria-pressed={
                  !with808 && (i === rhythms.length ? !audible : hasBeat(song.parts[0], i))
                }
                onClick={() => {
                  set808(false);
                  setDrums(beat(i === rhythms.length ? -1 : i));
                }}
              >
                {name}
              </button>
            ))}
        {bass ? (
          <button aria-pressed={with808} onClick={() => set808(!with808)}>
            808 베이스
          </button>
        ) : (
          <button
            aria-pressed={with808}
            onClick={() => {
              setDrums(trapDrums());
              set808(true);
            }}
          >
            트랩 + 808
          </button>
        )}
      </div>
      {!bass && with808 && (
        <small>킥에 맞춰 808 베이스가 움직여요. 마지막 칸에 하이햇을 넣으면 세 번 울려요.</small>
      )}
      {bass ? (
        <div className="seed-bass">
          {notes.map((n, i) => (
            <label key={i} data-now={active >= 0 && Math.floor(active / 2) === i}>
              {i % 2 === 0 ? i / 2 + 1 : '&'}
              <select
                aria-label={'베이스 ' + (i + 1) + '번째 음'}
                value={n ?? ''}
                onChange={(e) => {
                  const pitch = e.target.value ? +e.target.value : null;
                  setNotes(notes.map((v, j) => (i === j ? pitch : v)));
                  if (pitch !== null && transport.playingId !== 'seed') {
                    const one = bassStart([pitch], 1, bpm);
                    if (with808) one.parts[0].bassInstrument = 'bass808';
                    void transport.start(
                      one,
                      { start: 0, end: 4, loop: false },
                      undefined,
                      'bass-key',
                    );
                  }
                }}
              >
                <option value="">쉼</option>
                {Array.from({ length: 37 }, (_, j) => (
                  <option key={j} value={j + 24}>
                    {pitchName(j + 24)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      ) : (
        <div className="seed-grid" role="group" aria-label="16칸 드럼">
          <div>
            <span />
            {[1, 2, 3, 4].map((n) => (
              <small key={n}>{n}박</small>
            ))}
          </div>
          {drumOrder.map((id) => (
            <div key={id} data-drum={id}>
              <span>{drumLabels[id]}</span>
              {drums[id].map((on, i) => (
                <button
                  key={i}
                  aria-label={drumLabels[id] + ' ' + (i + 1) + '칸'}
                  aria-pressed={on}
                  data-now={i === active}
                  onClick={() => {
                    setDrums({ ...drums, [id]: drums[id].map((v, j) => (j === i ? !v : v)) });
                    if (!on && !transport.playing) {
                      const hits = with808 && id === 'hat' && i === trap.hat.at(-1) ? 3 : 1;
                      transport.preview(id, undefined, undefined, {
                        kit: song.parts[0].drumKit,
                        hits,
                        interval: 15 / bpm / hits,
                      });
                    }
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="seed-line">
        <Bars title="반복 길이" value={bars} set={setBars} />
        <small>한 마디 패턴을 {bars}번 연주해요.</small>
      </div>
      <Tempo value={bpm} set={setBpm} />
      <Launch
        start={start}
        transport={transport}
        song={song}
        preview={audible ? song : undefined}
        label={bass ? '베이스 편집하기' : '드럼 편집하기'}
        tab={bass ? '베이스' : '리듬'}
      />
    </div>
  );
}
