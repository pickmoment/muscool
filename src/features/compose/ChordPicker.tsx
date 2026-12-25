import { CHORDS, type ChordId } from '../../music/chords';
import { roots } from '../../music/pitches';
import { chordInKey, keyName, triads, type Key } from '../../music/tonality';

const options = (ids: ChordId[]) =>
  ids.map((id) => (
    <option key={id} value={id}>
      {id} · {CHORDS[id].name}
    </option>
  ));
const all = Object.keys(CHORDS) as ChordId[];

type Props = {
  song: Key;
  chord: ChordId | null;
  guided: boolean;
  emptyLabel?: string;
  onPick: (id: ChordId | null) => void;
};
export default function ChordPicker({ song, chord, guided, onPick, emptyLabel = '쉼' }: Props) {
  const scale = triads(song);
  const sevenths = all.filter(
    (id) => (id.endsWith('7') || id.endsWith('m7b5')) && chordInKey(id, song),
  );
  const other = all.filter((id) => !scale.includes(id) && !sevenths.includes(id));
  const lessonIds: ChordId[] = ['C', 'Cm', 'F', 'G', 'Am'];
  if (chord && !lessonIds.includes(chord)) lessonIds.push(chord);
  return (
    <select
      value={chord ?? ''}
      onChange={(event) => onPick((event.target.value || null) as ChordId | null)}
    >
      <option value="">{emptyLabel}</option>
      {guided ? (
        options(lessonIds)
      ) : (
        <>
          <optgroup label={keyName(song) + ' · 3화음'}>{options(scale)}</optgroup>
          <optgroup label={keyName(song) + ' · 7화음'}>{options(sevenths)}</optgroup>
          {roots.map((name, i) => (
            <optgroup key={name} label={name + ' · 다른 화음'}>
              {options(other.filter((id) => CHORDS[id].root % 12 === i))}
            </optgroup>
          ))}
        </>
      )}
    </select>
  );
}
