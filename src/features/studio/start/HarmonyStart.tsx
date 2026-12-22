import { useState } from 'react';
import { KeySelect } from '../KeySelect';
import ChordPicker from '../../compose/ChordPicker';
import { keyProgressions } from '../../../music/tonality';
import { rekey } from '../../../music/development';
import { type ChordId } from '../../../music/chords';
import { harmonyStart } from '../../../music/starts';
import { Launch, Tempo, type StartProps } from './Controls';

export default function HarmonyStart({ transport, start }: StartProps) {
  const [key, setKey] = useState({ tonic: 0, minor: false });
  const [bpm, setBpm] = useState(92);
  const [chords, setChords] = useState<(ChordId | null)[]>(() => keyProgressions(key)[0].chords);
  const song = harmonyStart(chords, bpm, key.tonic, key.minor);
  return (
    <div className="seed-controls">
      <div className="seed-line">
        <label>
          조성
          <KeySelect
            {...key}
            change={(tonic, minor) => {
              transport.stop();
              setChords(rekey(song, tonic, minor).parts[0].harmony.chords);
              setKey({ tonic, minor });
            }}
          />
        </label>
        <label>
          진행 예시
          <select
            value={keyProgressions(key).find((p) => p.chords.join() === chords.join())?.name ?? ''}
            onChange={(e) => {
              transport.stop();
              setChords(
                keyProgressions(key).find((p) => p.name === e.target.value)?.chords ??
                  Array(4).fill(null),
              );
            }}
          >
            <option value="">직접 구성</option>
            {keyProgressions(key).map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="seed-chords">
        {chords.map((chord, i) => (
          <label
            key={i}
            data-now={transport.playingId === 'seed' && Math.floor(transport.step / 16) === i}
          >
            <small>{i + 1}마디</small>
            <b>{chord ?? '쉼'}</b>
            <ChordPicker
              song={song}
              guided={false}
              chord={chord}
              onPick={(next) => {
                transport.stop();
                setChords(chords.map((c, j) => (i === j ? next : c)));
                if (next) transport.previewChord(next);
              }}
            />
          </label>
        ))}
      </div>
      <div className="seed-line seed-edit">
        <small>한 마디에 화음 하나</small>
        <button
          disabled={chords.length <= 1}
          onClick={() => {
            transport.stop();
            setChords(chords.slice(0, -1));
          }}
        >
          마디 빼기
        </button>
        <button
          disabled={chords.length >= 8}
          onClick={() => {
            transport.stop();
            setChords([...chords, null]);
          }}
        >
          마디 추가
        </button>
      </div>
      <Tempo
        value={bpm}
        set={(v) => {
          transport.stop();
          setBpm(v);
        }}
      />
      <Launch
        song={song}
        start={start}
        transport={transport}
        preview={chords.some(Boolean) ? song : undefined}
        tab="화음"
        label="화음 편집하기"
      />
    </div>
  );
}
