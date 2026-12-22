import { useLivePreview } from './useLivePreview';
import { useMemo, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { roots } from '../../music/pitches';
import { shiftChord } from '../../music/chords';
import { commonTriads, keyName, triads } from '../../music/tonality';
import { newSong, songLength } from '../../music/song';
import type { Editor } from './Composer';

const keys = [false, true].flatMap((minor) => roots.map((_, tonic) => ({ minor, tonic })));

export function PivotChords({ editor }: { editor: Editor }) {
  const { song, part, bar, edit, playing, transport } = editor;
  const [index, setIndex] = useState(((song.tonic ?? 0) + 7) % 12);
  const key = keys[index];
  const { pivots, cadence, choices } = useMemo(() => {
    const pivots = commonTriads(song, key);
    const cadence = [shiftChord('G7', key.tonic), triads(key)[0]];
    const choices = Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => {
        const chord = pivots[i];
        if (!chord) return ['pivot-' + i, null];
        const demo = newSong(-1, 3);
        demo.bpm = 120;
        demo.parts[0].harmony = { chords: [chord, ...cadence], bass: true };
        return [
          'pivot-' + i,
          { score: demo, range: { start: 0, end: songLength(demo), loop: false } },
        ];
      }),
    );
    return { pivots, cadence, choices };
  }, [song, key]);
  const preview = useLivePreview(transport, choices);
  return (
    <details
      className="mc-details"
      onToggle={(e) => {
        if (!e.currentTarget.open && playing.startsWith('pivot-')) transport.stop();
      }}
    >
      <summary>전조 연습 · 공통 화음 찾기</summary>
      <label>
        {keyName(song)}에서 옮겨 갈 조성{' '}
        <select
          value={index}
          onChange={(event) => {
            setIndex(+event.target.value);
          }}
        >
          {keys.map((k, i) => (
            <option key={i} value={i} disabled={keyName(k) === keyName(song)}>
              {keyName(k)}
            </option>
          ))}
        </select>
      </label>
      {pivots.length > 0 ? (
        <>
          <p>
            공통 화음에서 새 조성으로 이어지는 세 화음을 들어 보세요. 적용하면 이 마디의 코드만
            바뀌어요.
          </p>
          {pivots.map((chord, i) => (
            <div key={chord} className="mc-line">
              <button
                className="mc-btn"
                aria-pressed={playing === 'pivot-' + i}
                onClick={() => preview('pivot-' + i)}
              >
                {playing === 'pivot-' + i ? <Square size={13} /> : <Play size={13} />}
                {[chord, ...cadence].join(' → ')}
              </button>
              <button
                className="mc-link"
                disabled={part.harmony.chords[bar] === chord}
                onClick={() =>
                  edit((p) => {
                    p.harmony.chords[bar] = chord;
                  }, bar)
                }
              >
                {chord} 적용
              </button>
            </div>
          ))}
        </>
      ) : (
        <p>두 음계가 공유하는 3화음이 없어요. 다른 조성을 골라 보세요.</p>
      )}
    </details>
  );
}
