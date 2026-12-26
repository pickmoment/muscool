import { backingStyles, chordModes, type BackingPattern } from '../../music/backing';
import { setBackingPattern } from '../../music/chords';
import { barGrid } from '../../music/meter';
import type { Editor } from './Composer';
import { BarGridHeader, GridScroll } from './GridScroll';

const rows = [
  { id: 'chords', label: '화음' },
  { id: 'bass', label: '베이스' },
] as const;

export function BackingGrid({ editor, pattern }: { editor: Editor; pattern: BackingPattern }) {
  const { song, bar, offset, edit, transport } = editor;
  const size = barGrid(song.meter).steps;
  const active = transport.step - offset - bar * size;
  const style = backingStyles[pattern.style];
  return (
    <>
      <div className="mc-line mc-backing-label">
        <small>
          {pattern.chordMode ? chordModes[pattern.chordMode] : style.genre + ' · ' + style.name}
        </small>
        <button
          className="mc-link"
          onClick={() => edit((p) => setBackingPattern(p.harmony, bar, null))}
        >
          기본 화음 연주로
        </button>
      </div>
      <GridScroll fine steps={size} meter={song.meter}>
        <div className="mc-grid fine mc-backing-grid" role="group" aria-label="화음과 베이스 배치">
          <BarGridHeader active={active} meter={song.meter} />
          {rows
            .filter(({ id }) => id !== 'bass' || !editor.part.bassline)
            .map(({ id, label }) => (
              <div key={id} className="mc-row">
                <span className="mc-key">{label}</span>
                {Array.from({ length: size }, (_, step) => {
                  const on = pattern[id].includes(step);
                  return (
                    <button
                      key={step}
                      className={'mc-cell' + (active === step ? ' now' : '')}
                      aria-pressed={on}
                      aria-label={`${label} ${step + 1}칸`}
                      onClick={() =>
                        edit((p) => {
                          const hits = on
                            ? pattern[id].filter((hit) => hit !== step)
                            : [...pattern[id], step].sort((a, b) => a - b);
                          setBackingPattern(p.harmony, bar, {
                            ...structuredClone(pattern),
                            [id]: hits,
                          });
                        })
                      }
                    >
                      {on && <i />}
                    </button>
                  );
                })}
              </div>
            ))}
        </div>
      </GridScroll>
    </>
  );
}
