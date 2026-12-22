import { roots } from '../../music/pitches';
export function KeySelect({
  tonic = 0,
  minor = false,
  change,
}: {
  tonic?: number;
  minor?: boolean;
  change: (tonic: number, minor: boolean) => void;
}) {
  return (
    <select
      aria-label="조성"
      value={tonic + (minor ? 12 : 0)}
      onChange={(e) => change(+e.target.value % 12, +e.target.value >= 12)}
    >
      {[false, true].map((m) => (
        <optgroup key={String(m)} label={m ? '단조' : '장조'}>
          {roots.map((n, i) => (
            <option value={i + (m ? 12 : 0)} key={n}>
              {n} {m ? '단조' : '장조'}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
