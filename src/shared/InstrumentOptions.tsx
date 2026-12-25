import { catalog, families } from '../music/instruments';

export default function InstrumentOptions() {
  return families.map(({ key, name, items }) => (
    <optgroup key={key} label={name}>
      {items.map((id) => (
        <option key={id} value={id}>
          {catalog[id].name}
        </option>
      ))}
    </optgroup>
  ));
}
