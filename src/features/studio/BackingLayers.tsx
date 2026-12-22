import type { GenreLayers } from '../../music/genre';

export default function BackingLayers({
  value,
  change,
}: {
  value: GenreLayers;
  change: (layers: GenreLayers) => void;
}) {
  return (
    <select
      aria-label="반주 적용 범위"
      value={value}
      onChange={(e) => change(e.target.value as GenreLayers)}
    >
      <option value="all">드럼과 화음 모두</option>
      <option value="rhythm">드럼만 변경</option>
      <option value="harmony">화음과 자동 베이스만 변경</option>
    </select>
  );
}
