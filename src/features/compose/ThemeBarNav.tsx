import { useMemo } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { numberThemes, partBars, partLabel, songBars, type Song } from '../../music/song';

type Props = {
  song: Song;
  position: number;
  select: (position: number) => void;
};

export default function ThemeBarNav({ song, position, select }: Props) {
  const options = useMemo(() => {
    let index = 0;
    return numberThemes(song.parts).map((part, i) => (
      <optgroup key={i} label={partLabel(part)}>
        {Array.from({ length: partBars(part) }, () => {
          const value = index++;
          return (
            <option key={value} value={value}>
              {value + 1}마디
            </option>
          );
        })}
      </optgroup>
    ));
  }, [song.parts]);
  return (
    <div className="mc-theme-nav" role="group" aria-label="주제 보관함 마디 이동">
      <button
        className="mc-icon"
        aria-label="이전 마디로"
        disabled={position === 0}
        onClick={() => select(position - 1)}
      >
        <ChevronLeft size={18} />
      </button>
      <div className="mc-theme-jump">
        <h2>{position + 1}마디 편집</h2>
        <ChevronDown size={16} aria-hidden="true" />
        <select
          aria-label="편집할 마디로 이동"
          value={position}
          onChange={(e) => select(Number(e.target.value))}
        >
          {options}
        </select>
      </div>
      <button
        className="mc-icon"
        aria-label="다음 마디로"
        disabled={position + 1 === songBars(song)}
        onClick={() => select(position + 1)}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
