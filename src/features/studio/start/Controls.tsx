import { ArrowRight, Play, Square } from 'lucide-react';
import type { Transport } from '../../../audio/useTransport';
import { songLength, type Song } from '../../../music/song';
import type { Work } from '../../../storage/database';
export type StartProps = {
  transport: Transport;
  start: (s: Song, editorTab?: Work['editorTab']) => void;
};
export function Tempo({ value, set }: { value: number; set: (v: number) => void }) {
  return (
    <label className="seed-tempo">
      <span>빠르기</span>
      <input
        type="range"
        aria-label="빠르기"
        min="50"
        max="220"
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
      <b>{value} BPM</b>
    </label>
  );
}
export function Bars({
  value,
  set,
  title = '길이',
  choices = [1, 2, 4, 8],
}: {
  value: number;
  set: (n: number) => void;
  title?: string;
  choices?: number[];
}) {
  return (
    <label>
      {title}
      <select value={value} onChange={(e) => set(+e.target.value)}>
        {choices.map((n) => (
          <option key={n} value={n}>
            {n}마디
          </option>
        ))}
      </select>
    </label>
  );
}
export function Launch({
  song,
  start,
  label,
  transport,
  tab,
  preview,
  disabled = false,
}: StartProps & {
  song: Song;
  preview?: Song;
  label: string;
  tab?: Work['editorTab'];
  disabled?: boolean;
}) {
  const playing = transport.playingId === 'seed';
  return (
    <div className="seed-launch">
      {preview && (
        <button
          className="seed-play"
          onClick={() =>
            playing
              ? transport.stop()
              : void transport.start(
                  preview,
                  { start: 0, end: songLength(preview) },
                  undefined,
                  'seed',
                )
          }
        >
          {playing ? (
            <Square size={15} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
          {playing ? '정지' : '미리 듣기'}
        </button>
      )}
      <button className="seed-go" disabled={disabled} onClick={() => start(song, tab)}>
        {label}
        <ArrowRight size={17} />
      </button>
    </div>
  );
}
