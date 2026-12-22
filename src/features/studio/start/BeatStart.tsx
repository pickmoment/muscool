import { useState } from 'react';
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
  const song = bass ? bassStart(notes, bars, bpm) : rhythmStart(drums, bars, bpm);
  const audible = bass
    ? notes.some(Boolean)
    : Object.values(drums).some((row) => row.some(Boolean));
  const active = transport.playingId === 'seed' ? transport.step % 16 : -1;
  return (
    <div className="seed-controls" onChangeCapture={() => transport.stop()}>
      <div className="seed-line seed-options">
        {bass
          ? patterns.map((p) => (
              <button
                key={p.name}
                aria-pressed={notes.every((n, i) => n === p.notes[i])}
                onClick={() => {
                  transport.stop();
                  setNotes(p.notes);
                }}
              >
                {p.name}
              </button>
            ))
          : [...rhythms, '비우기'].map((name, i) => (
              <button
                key={name}
                aria-pressed={i === rhythms.length ? !audible : hasBeat(song.parts[0], i)}
                onClick={() => {
                  transport.stop();
                  setDrums(beat(i === rhythms.length ? -1 : i));
                }}
              >
                {name}
              </button>
            ))}
      </div>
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
                  transport.stop();
                  setNotes(notes.map((v, j) => (i === j ? pitch : v)));
                  if (pitch !== null) {
                    const one = bassStart([pitch], 1, bpm);
                    void transport.start(one, { start: 0, end: 4 }, undefined, 'bass-key');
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
                    transport.stop();
                    setDrums({ ...drums, [id]: drums[id].map((v, j) => (j === i ? !v : v)) });
                    if (!on) transport.preview(id);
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
