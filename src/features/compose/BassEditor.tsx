import { default808 } from '../../music/hiphop';
import { SubControls } from './HipHop';
import { defaultBass } from '../../music/instruments';
import { useState } from 'react';
import { Copy, Headphones, RotateCcw, Square } from 'lucide-react';
import { autoBassline, bassName } from '../../music/bassline';
import { barGrid } from '../../music/meter';
import { layerMode } from '../../music/texture';
import { toneRole } from '../../music/tonality';
import type { Editor } from './Composer';
import { BarGridHeader, GridScroll } from './GridScroll';
import './bass-editor.css';

export function BassEditor({ editor, original }: { editor: Editor; original?: Editor['part'] }) {
  const { song, part, bar, offset, edit, transport, play, playing } = editor;
  const grid = barGrid(song.meter);
  const start = bar * grid.steps;
  const row = part.bassline ?? autoBassline(part, grid);
  const notes = row.slice(start, start + grid.steps);
  const previous = original && (original.bassline ?? autoBassline(original, grid));
  const [pitch, setPitch] = useState(() => notes.find((n) => n !== null) ?? 36 + (song.tonic ?? 0));
  const active = transport.step - offset - start;
  const hasBass = notes.some(Boolean);
  const key = part.harmony.chords[bar];
  const later = part.harmony.secondChords?.[bar];
  const octaveBase = Math.min(48, 12 * Math.floor(pitch / 12));
  const selected = playing === 'bass-solo';
  function preview(n: number) {
    if (part.bassInstrument === 'bass808')
      transport.preview(n, 'bass808', {
        volume: 0.6,
        seconds: 0.8,
        sub: part.bass808 ?? default808,
      });
    else transport.preview(n, part.bassInstrument ?? defaultBass);
  }
  const choose = (n: number) => {
    setPitch(n);
    preview(n);
  };
  const write = (next: (number | null)[]) => {
    edit((p) => {
      p.bassline ??= [...row];
      p.bassline.splice(start, grid.steps, ...next);
    });
  };
  const solo = () => {
    play('bass-solo', song, offset + start, offset + start + grid.steps, false, 'bass');
  };
  return (
    <section className="bass-editor" aria-label="베이스라인 편집">
      <div className="mc-line">
        <h3>{part.bassline ? '직접 만든 베이스' : '코드에 맞춘 베이스'}</h3>
        <button className="mc-btn" disabled={!hasBass && !selected} onClick={solo}>
          {selected ? <Square size={14} /> : <Headphones size={15} />}
          {selected ? '정지' : '베이스만 듣기'}
        </button>
      </div>
      <SubControls
        {...editor}
        follow={
          part.drums.kick.slice(start, start + grid.steps).some(Boolean)
            ? () =>
                edit((p) => {
                  p.bassline ??= [...row];
                  p.bassline.splice(
                    start,
                    grid.steps,
                    ...p.drums.kick
                      .slice(start, start + grid.steps)
                      .map((hit) => (hit ? pitch : null)),
                  );
                }, bar)
            : undefined
        }
      />
      <p className="mc-hint">
        음을 고르고 아래 칸에 놓으세요. 같은 음을 다시 누르면 지워져요. 직접 편집하면 이 구간은
        코드와 별개로 연주돼요.
      </p>
      <div className="mc-line">
        <label>
          입력할 음{' '}
          <select value={pitch} onChange={(e) => choose(Number(e.target.value))}>
            {Array.from({ length: 37 }, (_, i) => i + 24).map((n) => (
              <option value={n} key={n}>
                {bassName(n)}
              </option>
            ))}
          </select>
        </label>
        <small>
          초록색 건반은{' '}
          {later ? (key ?? '쉼') + ' → ' + later + ' 코드' : key ? key + ' 코드' : '현재 음계'}에
          들어가는 음이에요.
        </small>
      </div>
      <div className="bass-keys" role="group" aria-label="베이스 건반">
        {Array.from({ length: 13 }, (_, i) => i + octaveBase).map((n) => {
          const role = toneRole(n, song, key);
          return (
            <button
              key={n}
              aria-pressed={n === pitch}
              data-tone={
                key || later
                  ? role === 'chord' || toneRole(n, song, later ?? null) === 'chord'
                  : role !== 'outside'
              }
              onClick={() => choose(n)}
            >
              {bassName(n)}
            </button>
          );
        })}
      </div>
      <GridScroll fine steps={grid.steps} meter={song.meter}>
        <div
          className="mc-grid fine mc-backing-grid bass-line"
          role="group"
          aria-label="베이스 리듬"
        >
          <BarGridHeader active={active} meter={song.meter} />
          <span className="mc-key">베이스</span>
          {notes.map((n, i) => (
            <button
              key={i}
              data-changed={previous && n !== previous[start + i]}
              tabIndex={i === 0 ? 0 : -1}
              className={'mc-cell' + (active === i ? ' now' : '')}
              aria-label={'베이스 ' + (i + 1) + '칸 ' + (n === null ? '쉼' : bassName(n))}
              aria-pressed={n !== null}
              onClick={() => {
                const next = n === pitch ? null : pitch;
                write(notes.map((v, j) => (i === j ? next : v)));
                if (next !== null && !transport.playing) preview(next);
              }}
            >
              {n !== null && bassName(n)}
            </button>
          ))}
        </div>
      </GridScroll>
      <div className="mc-chips">
        <button
          disabled={!hasBass || row.length === grid.steps}
          onClick={() => edit((p) => (p.bassline = row.map((_, i) => notes[i % grid.steps])))}
        >
          <Copy size={14} />
          구간 전체에 복사
        </button>
        <button disabled={!hasBass} onClick={() => write(Array(grid.steps).fill(null))}>
          이 마디 비우기
        </button>
        <button
          disabled={!part.bassline}
          onClick={() =>
            edit((p) => {
              delete p.bassline;
            })
          }
        >
          <RotateCcw size={14} />
          구간을 자동 베이스로
        </button>
      </div>
      {(layerMode(part, bar, 'bass') === 'off' || !part.volumes.bass) && (
        <small>합주에서 이 마디의 베이스가 쉬어요. 마디별 편성과 베이스 음량을 확인하세요.</small>
      )}
    </section>
  );
}
